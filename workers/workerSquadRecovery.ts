import { Player, Team } from '../types';
import { getDoctorEffect, getFitnessEffect } from '../services/staffService';

export interface SquadRecoveryResult {
    updatedAllTeams: Team[];
    recoveredPlayersByTeam: Map<number, Set<number>>;
}

export interface TurnScout {
    id: string;
    name: string;
    specialty?: string;
    efficiency: number;
}

/**
 * Applies between-turn rest recovery, streak reset (for idle clubs), and weekly injury healing
 * across every club, recording modified team IDs and recovered player IDs for compact delta sync.
 */
export function applyTurnSquadRecovery(
    allTeams: Team[],
    isMidweek: boolean,
    officialMatchTeamIds: Set<number>,
    modifiedTeamIds: Set<number>
): SquadRecoveryResult {
    const recoveredPlayersByTeam = new Map<number, Set<number>>();
    const turnRecoveryShare = isMidweek ? (3 / 7) : (4 / 7);

    const updatedAllTeams = allTeams.map((t) => {
        const teamHasMatchThisTurn = officialMatchTeamIds.has(t.id);
        let teamChanged = false;
        const { recoveryBonusChance: baseDoctorRecovery } = getDoctorEffect(t.clubStaff?.doctor);
        const { weeklyRecoveryBonus: baseFitnessRecovery } = getFitnessEffect(t.clubStaff?.fitnessCoach);
        const medicalLevel = t.facilities?.medicalCenter?.level ?? 2;
        const trainingLevel = t.facilities?.trainingCenter?.level ?? 2;
        const recoveryBonusChance = baseDoctorRecovery + Math.max(0, medicalLevel - 1) * 4;
        const recoveryBonus = baseFitnessRecovery + Math.max(0, medicalLevel - 1) * 0.6 + Math.max(0, trainingLevel - 1) * 0.45;

        const updatedSquad = t.squad.map((p) => {
            const needsInjuryHeal = !isMidweek && Boolean(p.isInjured && p.injuryWeeksRemaining);
            const needsRecovery = !p.condition || p.condition < 100;
            const needsStats = !p.stats;
            const needsStreakReset = !teamHasMatchThisTurn && (p.consecutiveMatches ?? 0) > 0;

            if (!needsInjuryHeal && !needsRecovery && !needsStats && !needsStreakReset) {
                return p;
            }

            teamChanged = true;
            const newP = { ...p };

            if (needsStreakReset) {
                newP.consecutiveMatches = 0;
            }

            // Heal injuries once per weekly cycle (weekend turn)
            if (needsInjuryHeal && newP.injuryWeeksRemaining) {
                const weeksToHeal = Math.random() < (recoveryBonusChance / 100) ? 2 : 1;

                newP.injuryWeeksRemaining = Math.max(0, newP.injuryWeeksRemaining - weeksToHeal);
                if (newP.injuryWeeksRemaining <= 0) {
                    newP.isInjured = false;
                    newP.injuryWeeksRemaining = 0;
                }
            }

            // Recover condition proportionally to rest days between turns (harder to recover in midweek congestion)
            if (!newP.condition || newP.condition < 100) {
                const age = newP.age ?? 25;
                const agePenalty = age >= 34 ? 2.8 : age >= 31 ? 1.4 : 0;
                const consecutive = newP.consecutiveMatches ?? 0;
                const restBonus = consecutive === 0 ? 6 : 0;
                const effectiveBonus = consecutive >= 1 ? Math.min(7, recoveryBonus) : recoveryBonus;
                const minGain = isMidweek ? 4 : 7;
                const rawGain = Math.max(
                    minGain,
                    Math.round((20 + effectiveBonus - agePenalty) * turnRecoveryShare) + restBonus
                );
                // Midweek congestion ceiling: starters playing every 3 days cannot fully recover overnight
                const gain = isMidweek && consecutive >= 1 ? Math.min(11, rawGain) : rawGain;
                newP.condition = Math.round(Math.min(100, (newP.condition || 100) + gain));
            }

            // Ensure stats exists (avoid cloning stats when untouched during recovery)
            if (!newP.stats) {
                newP.stats = { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
            }

            let recSet = recoveredPlayersByTeam.get(t.id);
            if (!recSet) {
                recSet = new Set<number>();
                recoveredPlayersByTeam.set(t.id, recSet);
            }
            recSet.add(newP.id);

            return newP;
        });

        if (teamChanged) {
            modifiedTeamIds.add(t.id);
            return { ...t, squad: updatedSquad };
        }

        return t; // Return original reference if nothing changed
    });

    return { updatedAllTeams, recoveredPlayersByTeam };
}

/**
 * Decrements pre-existing suspensions by 1 ONLY for clubs that played an official match this turn.
 */
export function decrementServedSuspensions(
    teams: Team[],
    officialMatchTeamIds: Set<number>,
    preExistingSuspendedIds: Set<number>,
    modifiedTeamIds: Set<number>
): Team[] {
    if (officialMatchTeamIds.size === 0 || preExistingSuspendedIds.size === 0) {
        return teams;
    }

    return teams.map((t) => {
        if (!officialMatchTeamIds.has(t.id)) return t;
        let changed = false;
        const nextSquad = t.squad.map((p) => {
            if (!preExistingSuspendedIds.has(p.id) || !p.isSuspended || !p.suspensionWeeksRemaining) {
                return p;
            }
            changed = true;
            const rem = Math.max(0, p.suspensionWeeksRemaining - 1);
            return {
                ...p,
                suspensionWeeksRemaining: rem,
                isSuspended: rem > 0,
            };
        });
        if (!changed) return t;
        modifiedTeamIds.add(t.id);
        return { ...t, squad: nextSquad };
    });
}

/**
 * Advances specialized scouting reports across unscouted players using single-pass pool filtering.
 */
export function advanceScoutTargets(
    teams: Team[],
    scoutedPlayerIds: Record<number, number>,
    scouts: TurnScout[] | undefined
): Record<number, number> {
    const updatedScoutedPlayerIds = { ...scoutedPlayerIds };
    if (!scouts || scouts.length === 0) return updatedScoutedPlayerIds;

    // Single-pass candidate pool extraction (avoids allocating full 11,200-player array first)
    const baseCandidatePool: Player[] = [];
    for (let ti = 0; ti < teams.length; ti++) {
        const squad = teams[ti].squad;
        for (let pi = 0; pi < squad.length; pi++) {
            const p = squad[pi];
            if ((updatedScoutedPlayerIds[p.id] || 0) < 100) {
                baseCandidatePool.push(p);
            }
        }
    }

    scouts.forEach((scout) => {
        let candidatePool = baseCandidatePool.filter((p) => (updatedScoutedPlayerIds[p.id] || 0) < 100);
        if (scout.specialty) {
            if (scout.specialty === 'Youth') {
                const youthPool = candidatePool.filter((p) => (p.age || 20) <= 21);
                if (youthPool.length > 0) candidatePool = youthPool;
            } else {
                const posPool = candidatePool.filter((p) => p.position === scout.specialty);
                if (posPool.length > 0) candidatePool = posPool;
            }
        }

        if (candidatePool.length > 0) {
            // High efficiency scouts can scout up to 2 targets in parallel per week
            const countToScout = scout.efficiency >= 85 ? 2 : 1;
            for (let c = 0; c < countToScout && candidatePool.length > 0; c++) {
                const targetIdx = Math.floor(Math.random() * candidatePool.length);
                const target = candidatePool[targetIdx];
                candidatePool.splice(targetIdx, 1);
                const currentLevel = updatedScoutedPlayerIds[target.id] || 0;
                const increment = Math.round(scout.efficiency / 3 + Math.random() * 8 + 10);
                updatedScoutedPlayerIds[target.id] = Math.min(100, currentLevel + increment);
            }
        }
    });

    return updatedScoutedPlayerIds;
}
