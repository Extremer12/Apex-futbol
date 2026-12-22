import {
    Player,
    Scout,
    ScoutMissionType,
    ScoutRecommendation,
    StaffMember,
    Team,
} from '../types';
import { getGlobalScoutDirectorEffect } from './staffEffects';

export const SCOUT_MISSION_LABELS: Record<ScoutMissionType, string> = {
    WONDERKIDS: 'Joyas Sub-21',
    EXPIRING_CONTRACTS: 'Contrato ≤1 año',
    FIRST_TEAM: 'Refuerzos Titulares',
    UNDERVALUED: 'Oportunidades',
};

export function computeManualScoutGain(
    scouts: Scout[],
    globalScoutDirector?: StaffMember
): number {
    const bestEfficiency = (scouts || []).reduce((mx, s) => Math.max(mx, s.efficiency || 0), 0);
    const scoutBonus = bestEfficiency > 0 ? Math.round(bestEfficiency / 4) : 0;
    const { scoutingSpeedBonusPct } = getGlobalScoutDirectorEffect(globalScoutDirector);
    const baseGain = Math.max(25, 25 + scoutBonus);
    return Math.min(100, Math.round(baseGain * (1 + scoutingSpeedBonusPct / 100)));
}

function resolveMissionFilter(
    player: Player,
    mission: ScoutMissionType,
    userAvgOvr: number
): { matches: boolean; score: number } {
    const age = player.age ?? 25;
    const pot = Math.max(player.rating, player.potential ?? player.rating);
    const contract = player.contractYears ?? 3;

    switch (mission) {
        case 'WONDERKIDS': {
            if (age > 21 || pot < 78) return { matches: false, score: 0 };
            return { matches: true, score: pot * 2 + (22 - age) * 3 };
        }
        case 'EXPIRING_CONTRACTS': {
            if (contract > 1 || player.rating < Math.max(66, userAvgOvr - 6)) return { matches: false, score: 0 };
            return { matches: true, score: player.rating * 2 + pot * 0.5 };
        }
        case 'FIRST_TEAM': {
            if (player.rating < Math.max(68, userAvgOvr - 2)) return { matches: false, score: 0 };
            return { matches: true, score: player.rating * 2.2 + (28 - Math.min(28, age)) };
        }
        case 'UNDERVALUED': {
            const gap = pot - player.rating;
            if (gap < 5 && !player.isTransferListed) return { matches: false, score: 0 };
            return { matches: true, score: gap * 5 + pot + (player.isTransferListed ? 12 : 0) };
        }
    }
}

export function generateScoutRecommendations(params: {
    scouts: Scout[];
    allTeams: Team[];
    userTeam: Team;
    globalScoutDirector?: StaffMember;
    currentWeek: number;
    existingRecommendations?: ScoutRecommendation[];
}): ScoutRecommendation[] {
    const {
        scouts,
        allTeams,
        userTeam,
        globalScoutDirector,
        currentWeek,
        existingRecommendations = [],
    } = params;

    if (!scouts || scouts.length === 0) return existingRecommendations;

    const { scoutingSpeedBonusPct } = getGlobalScoutDirectorEffect(globalScoutDirector);
    const intervalWeeks = scoutingSpeedBonusPct >= 18 ? 1 : 2;
    if (currentWeek > 1 && currentWeek % intervalWeeks !== 0 && existingRecommendations.length > 0) {
        return existingRecommendations;
    }

    const userSquad = userTeam.squad || [];
    const userAvgOvr = userSquad.length > 0
        ? userSquad.reduce((s, p) => s + p.rating, 0) / userSquad.length
        : 72;

    const seenPlayerIds = new Set<number>();
    const results: ScoutRecommendation[] = [];

    for (const scout of scouts) {
        const mission: ScoutMissionType = scout.mission || (scout.specialty === 'Youth' ? 'WONDERKIDS' : 'FIRST_TEAM');
        const posFilter = scout.targetPosition || (scout.specialty && scout.specialty !== 'Youth' ? scout.specialty : undefined);
        const maxPerScout = scout.efficiency >= 82 ? 3 : 2;

        const candidates: Array<{ player: Player; teamId: number; score: number }> = [];
        for (const team of allTeams) {
            if (team.id === userTeam.id) continue;
            for (const p of team.squad || []) {
                if (seenPlayerIds.has(p.id)) continue;
                if (posFilter && p.position !== posFilter) continue;
                const evalRes = resolveMissionFilter(p, mission, userAvgOvr);
                if (evalRes.matches) {
                    candidates.push({ player: p, teamId: team.id, score: evalRes.score });
                }
            }
        }

        candidates.sort((a, b) => b.score - a.score);
        // Pick from top slice with slight variety
        const topSlice = candidates.slice(0, Math.min(candidates.length, 15));
        for (let i = 0; i < Math.min(maxPerScout, topSlice.length); i++) {
            const pickIdx = topSlice.length > maxPerScout ? Math.floor(Math.random() * Math.min(6, topSlice.length)) : i;
            const picked = topSlice.splice(pickIdx, 1)[0];
            if (!picked || seenPlayerIds.has(picked.player.id)) continue;

            seenPlayerIds.add(picked.player.id);
            const truePot = Math.max(picked.player.rating, picked.player.potential ?? picked.player.rating);
            const spread = scout.accuracy >= 90 ? 1 : scout.accuracy >= 78 ? 3 : 5;
            const minEst = Math.max(picked.player.rating, truePot - spread);
            const maxEst = Math.min(99, truePot + spread);

            results.push({
                id: `rec_${currentWeek}_${scout.id}_${picked.player.id}`,
                playerId: picked.player.id,
                teamId: picked.teamId,
                scoutId: scout.id,
                scoutName: scout.name,
                mission,
                accuracy: scout.accuracy,
                estimatedPotentialRange: [minEst, maxEst],
                foundWeek: currentWeek,
            });
        }
    }

    return results.slice(0, 12);
}
