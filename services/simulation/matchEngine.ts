import { Team, Match, LeagueTableRow, Morale, Player, MatchLiveStats, PlayerNationality, CwcCardEvent, AcademyFocus } from '../../types';
import { getCwcFairPlayPenalty } from './cwcFairPlayHelper';
import { simulateFifaPenaltyShootout } from './penaltyShootoutEngine';
import { getTacticalMatchup } from '../coaching';
import { getCoachEffect, getDoctorEffect, getFitnessEffect } from '../staffService';
import { getRegionalFinancialScale, getRegionalWageScale } from '../economy';
import { calculateIntrinsicPlayerValue } from '../marketValuation';
import { generateRandomName } from '../../utils';
import { generateNameByNationality } from '../nationalityService';
import { checkDerbyMatch } from './derbyRegistry';
import { getTeamStadium } from '../../data/stadiums';
import {
    FormationKey,
    FormationSlot,
    FORMATION_SLOTS,
    FORMATION_MODIFIERS,
    resolveFormationKey,
    getPlayerPosition,
    getPositionPenalty,
    getConditionMultiplier,
    getEffectivePlayerRating
} from '../tacticsService';

export const FORMATION_CONFIG: Record<string, Record<Player['position'], number>> = {
    '4-3-3': { 'POR': 1, 'DEF': 4, 'CEN': 3, 'DEL': 3 },
    '4-4-2': { 'POR': 1, 'DEF': 4, 'CEN': 4, 'DEL': 2 },
    '3-5-2': { 'POR': 1, 'DEF': 3, 'CEN': 5, 'DEL': 2 },
    '4-2-3-1': { 'POR': 1, 'DEF': 4, 'CEN': 5, 'DEL': 1 },
    '5-3-2': { 'POR': 1, 'DEF': 5, 'CEN': 3, 'DEL': 2 },
    '4-1-4-1': { 'POR': 1, 'DEF': 4, 'CEN': 5, 'DEL': 1 },
    '3-4-3': { 'POR': 1, 'DEF': 3, 'CEN': 4, 'DEL': 3 },
};

export const updateTeamMorale = (currentMorale: Morale, result: 'W' | 'D' | 'L'): Morale => {
    const moraleOrder: Morale[] = ['Enojado', 'Descontento', 'Normal', 'Contento', 'Feliz'];
    const currentIndex = moraleOrder.indexOf(currentMorale);
    if (result === 'W' && currentIndex < moraleOrder.length - 1) return moraleOrder[currentIndex + 1];
    if (result === 'L' && currentIndex > 0) return moraleOrder[currentIndex - 1];
    return currentMorale;
};

// Monotonic unique player ID counter
let lastPlayerId = Date.now();
export const generatePlayerId = (): number => {
    const now = Date.now();
    lastPlayerId = Math.max(now, lastPlayerId + 1);
    return lastPlayerId * 1000 + Math.floor(Math.random() * 1000);
};

export const generateYouthPlayer = (
    tier: Team['tier'] = 'Lower',
    youthCoachBonus: number = 0,
    nationality?: PlayerNationality,
    leagueId?: string,
    academyFacilityLevel: number = 2,
    academyFocus: AcademyFocus = 'BALANCED'
): Player => {
    const focusPools: Record<AcademyFocus, Player['position'][]> = {
        BALANCED: ['POR', 'DEF', 'CEN', 'DEL'],
        DEFENSE_GK: ['POR', 'DEF', 'DEF', 'DEF', 'CEN'],
        CREATIVE_MID: ['CEN', 'CEN', 'CEN', 'DEL', 'DEF'],
        FORWARDS: ['DEL', 'DEL', 'DEL', 'CEN'],
    };
    const positions = focusPools[academyFocus] || focusPools.BALANCED;
    const position = positions[Math.floor(Math.random() * positions.length)];

    let baseRating = 53;
    if (tier === 'Mid') baseRating = 57;
    if (tier === 'Top') baseRating = 61;

    // Calibrated academy development curve: youthCoach + Predio de Cantera (1..10)
    const facilityOvrBoost = Math.max(0, Math.floor((academyFacilityLevel - 2) * 0.5));
    const bonus = Math.max(0, Math.min(10, Math.round(youthCoachBonus * 0.55) + facilityOvrBoost));
    const variance = Math.floor(Math.random() * 9) - 4;
    const rating = Math.min(78, Math.max(46, baseRating + bonus + variance));

    // Realistic bell curve for potential; high-level Predio de Cantera boosts ceiling & wonderkid rate
    const baseCeiling = tier === 'Top' ? 76 : tier === 'Mid' ? 72 : 68;
    const coachCeilingBonus = Math.min(5, Math.floor(bonus / 2));
    const facilityGemBonus = Math.max(0, (academyFacilityLevel - 2) * 0.011);
    const wonderkidChance = (tier === 'Top' ? 0.06 : tier === 'Mid' ? 0.03 : 0.015) + facilityGemBonus;
    const gemRoll = Math.random();
    const gemBoost = gemRoll < wonderkidChance
        ? 8 + Math.floor(Math.random() * 6) // Rare wonderkid (86-93)
        : Math.floor(Math.random() * 9);
    const potential = Math.min(94, Math.max(rating + 4, baseCeiling + coachCeilingBonus + gemBoost));
    const age = 16 + Math.floor(Math.random() * 3);
    const value = calculateIntrinsicPlayerValue(
        { rating, potential, age, position, contractYears: 3, value: 300_000 },
        { leagueId, teamTier: tier, contractYears: 3 }
    );
    const wageScale = leagueId ? getRegionalWageScale(leagueId, tier) : 1.0;
    const wage = Math.max(1_000, Math.round(((value * 0.0028 * wageScale) + 500) / 500) * 500);
    const resolvedNat: PlayerNationality = nationality || 'ARG';

    return {
        id: generatePlayerId(),
        name: nationality ? generateNameByNationality(resolvedNat) : generateRandomName(),
        position,
        rating,
        potential,
        value,
        wage,
        morale: 'Contento',
        contractYears: 3,
        age,
        nationality: resolvedNat,
        isAcademyProduct: true,
        isTransferListed: false,
        stats: { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 },
        condition: 100,
        isInjured: false,
        isSuspended: false
    };
};

export const selectMatchSquad = (
    team: Team
): { starters: Player[]; subs: Player[]; formation: FormationKey; slots: FormationSlot[] } => {
    const squad = team.squad || [];
    const squadMap = new Map(squad.map(p => [p.id, p]));

    // 1. Prioritize user custom lineup if set
    if (team.customLineup?.starterIds && team.customLineup.starterIds.length > 0) {
        const formation = resolveFormationKey(team.customLineup.formation || team.coach?.preferredFormation);
        const slots = FORMATION_SLOTS[formation];
        const autoRotate = Boolean(team.customLineup.autoRotateTired);
        const preferredBenchIds = team.customLineup.benchIds || [];

        const starters: (Player | null)[] = new Array(slots.length).fill(null);
        const usedIds = new Set<number>();

        // Place user-selected starters in their exact tactical slots (0..10)
        for (let idx = 0; idx < slots.length; idx++) {
            const id = team.customLineup.starterIds[idx];
            const p = id !== undefined ? squadMap.get(id) : undefined;
            if (!p || p.isInjured || p.isSuspended || usedIds.has(p.id)) continue;

            if (autoRotate && (p.condition ?? 100) < 65) {
                // Look for a fresh replacement (>=78%) of same natural position first
                const posTarget = slots[idx].positionType;
                const freshBenchCandidate = preferredBenchIds
                    .map(bid => squadMap.get(bid))
                    .find(bp =>
                        bp &&
                        !usedIds.has(bp.id) &&
                        !bp.isInjured &&
                        !bp.isSuspended &&
                        (bp.condition ?? 100) >= 78 &&
                        getPlayerPosition(bp) === posTarget
                    );
                const freshSquadCandidate = freshBenchCandidate || squad
                    .filter(sp =>
                        !usedIds.has(sp.id) &&
                        !sp.isInjured &&
                        !sp.isSuspended &&
                        (sp.condition ?? 100) >= 78 &&
                        getPlayerPosition(sp) === posTarget
                    )
                    .sort((a, b) => getEffectivePlayerRating(b, posTarget, true) - getEffectivePlayerRating(a, posTarget, true))[0];

                if (freshSquadCandidate) {
                    starters[idx] = freshSquadCandidate;
                    usedIds.add(freshSquadCandidate.id);
                    continue;
                }
            }

            starters[idx] = p;
            usedIds.add(p.id);
        }

        // Fill any missing/injured/suspended slots specifically from benchIds first, then squad
        for (let idx = 0; idx < slots.length; idx++) {
            if (starters[idx]) continue;
            const slotPos = slots[idx].positionType;

            const benchCandidates = preferredBenchIds
                .map(bid => squadMap.get(bid))
                .filter((bp): bp is Player => Boolean(bp && !usedIds.has(bp.id) && !bp.isInjured && !bp.isSuspended))
                .sort((a, b) => getEffectivePlayerRating(b, slotPos, true) - getEffectivePlayerRating(a, slotPos, true));

            const samePosBench = benchCandidates.find(bp => getPlayerPosition(bp) === slotPos);
            if (samePosBench) {
                starters[idx] = samePosBench;
                usedIds.add(samePosBench.id);
                continue;
            }

            const squadCandidates = squad
                .filter(sp => !usedIds.has(sp.id) && !sp.isInjured && !sp.isSuspended)
                .sort((a, b) => getEffectivePlayerRating(b, slotPos, true) - getEffectivePlayerRating(a, slotPos, true));

            if (squadCandidates.length > 0) {
                starters[idx] = squadCandidates[0];
                usedIds.add(squadCandidates[0].id);
            } else {
                const emergency = squad.filter(sp => !usedIds.has(sp.id))[0];
                if (emergency) {
                    starters[idx] = emergency;
                    usedIds.add(emergency.id);
                }
            }
        }

        const finalStarters = starters.filter((p): p is Player => Boolean(p));

        // Build up to 5 effective subs honoring user's benchIds order first
        const subs: Player[] = [];
        const subSet = new Set<number>();
        for (const bid of preferredBenchIds) {
            if (subs.length >= 5) break;
            const bp = squadMap.get(bid);
            if (bp && !usedIds.has(bp.id) && !subSet.has(bp.id) && !bp.isInjured && !bp.isSuspended) {
                subs.push(bp);
                subSet.add(bp.id);
            }
        }
        if (subs.length < 5) {
            const extraSubs = squad
                .filter(p => !usedIds.has(p.id) && !subSet.has(p.id) && !p.isInjured && !p.isSuspended)
                .sort((a, b) => getEffectivePlayerRating(b, getPlayerPosition(b), true) - getEffectivePlayerRating(a, getPlayerPosition(a), true));
            for (const p of extraSubs) {
                if (subs.length >= 5) break;
                subs.push(p);
                subSet.add(p.id);
            }
        }

        return { starters: finalStarters, subs, formation, slots };
    }

    // 2. Default Coach / AI auto-selection with fatigue-aware rotation
    const formation = resolveFormationKey(team.coach?.preferredFormation);
    const slots = FORMATION_SLOTS[formation];

    let availablePlayers = squad.filter(p => !p.isInjured && !p.isSuspended);
    if (availablePlayers.length < slots.length) {
        availablePlayers = squad.filter(p => !p.isSuspended);
    }
    if (availablePlayers.length < slots.length) {
        availablePlayers = [...squad];
    }

    const starters: Player[] = [];
    const availablePool = [...availablePlayers];

    const scoreCandidateForSlot = (p: Player, slotPos: Player['position']) => {
        const eff = getEffectivePlayerRating(p, slotPos, true);
        const fatiguePenalty = ((p.condition ?? 100) < 68 || (p.consecutiveMatches ?? 0) >= 3) ? 8 : 0;
        return eff - fatiguePenalty;
    };

    for (const slot of slots) {
        if (availablePool.length === 0) break;
        availablePool.sort((a, b) => scoreCandidateForSlot(b, slot.positionType) - scoreCandidateForSlot(a, slot.positionType));
        const picked = availablePool.shift()!;
        starters.push(picked);
    }

    const subs = availablePool
        .sort((a, b) => getEffectivePlayerRating(b, getPlayerPosition(b), true) - getEffectivePlayerRating(a, getPlayerPosition(a), true))
        .slice(0, 5);

    return { starters, subs, formation, slots };
};

export const getTeamStatsFromSquad = (
    starters: Player[],
    coach: Team['coach'],
    formation?: string
) => {
    const fKey = resolveFormationKey(formation || coach?.preferredFormation);
    const slots = FORMATION_SLOTS[fKey];
    const mods = FORMATION_MODIFIERS[fKey];
    const { lineRatingBonus: powerBonus } = getCoachEffect(coach);
    const satisfactionDelta = Math.max(-2.0, Math.min(1.8, ((coach?.satisfactionLevel ?? 75) - 70) * 0.06));

    const attRatings: number[] = [];
    const midRatings: number[] = [];
    const defRatings: number[] = [];
    const gkRatings: number[] = [];

    starters.forEach((p, idx) => {
        const slot = slots[idx];
        const slotPos = slot ? slot.positionType : getPlayerPosition(p);
        const playerPos = getPlayerPosition(p);
        const posPenalty = getPositionPenalty(playerPos, slotPos);
        const baseFit = Math.max(25, p.rating - posPenalty);
        const condMult = getConditionMultiplier(p.condition ?? 100);
        const consecutive = p.consecutiveMatches ?? 0;
        const overloadPenalty = consecutive >= 5 ? 3.2 : consecutive >= 3 ? 1.5 : 0;
        const egoPenalty = p.morale === 'Enojado' ? 3.8 : p.morale === 'Descontento' ? 1.8 : 0;
        const pEff = Math.max(25, baseFit * condMult - overloadPenalty - egoPenalty);

        if (slotPos === 'DEL') attRatings.push(pEff);
        else if (slotPos === 'CEN') midRatings.push(pEff);
        else if (slotPos === 'POR') gkRatings.push(pEff);
        else defRatings.push(pEff);
    });

    const avgOr = (arr: number[], fallback: number) =>
        arr.length > 0 ? arr.reduce((sum, v) => sum + v, 0) / arr.length : fallback;

    const attackRaw = avgOr(attRatings, 45);
    const midfieldRaw = avgOr(midRatings, 45);
    const defAvg = avgOr(defRatings, 45);
    const gkAvg = avgOr(gkRatings, defAvg);
    const defenseRaw = defRatings.length > 0 && gkRatings.length > 0
        ? (defAvg * 0.7) + (gkAvg * 0.3)
        : (defRatings.length > 0 ? defAvg : gkAvg);

    return {
        attack: Math.max(30, attackRaw + powerBonus + satisfactionDelta + mods.attackBonus),
        midfield: Math.max(30, midfieldRaw + powerBonus + satisfactionDelta + mods.midfieldBonus),
        defense: Math.max(30, defenseRaw + powerBonus + satisfactionDelta + mods.defenseBonus)
    };
};

const SCORER_POSITION_WEIGHT: Record<Player['position'], number> = {
    DEL: 4.5,
    CEN: 1.0,
    DEF: 0.22,
    POR: 0,
};

const ASSISTER_POSITION_WEIGHT: Record<Player['position'], number> = {
    CEN: 2.6,
    DEL: 1.5,
    DEF: 0.65,
    POR: 0,
};

/**
 * Selects a goal scorer from players who actually played the match using realistic positional weights.
 */
export function pickWeightedScorer(playedPlayers: Player[]): Player {
    const outfield = playedPlayers.filter(p => p.position !== 'POR');
    const pool = outfield.length > 0 ? outfield : playedPlayers;
    const weights = pool.map(p => {
        const posWeight = SCORER_POSITION_WEIGHT[p.position] ?? 0.5;
        const ratingWeight = Math.pow(Math.max(45, p.rating) - 40, 1.8);
        return Math.max(0.01, posWeight * ratingWeight);
    });
    const total = weights.reduce((sum, w) => sum + w, 0);
    let rand = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
        rand -= weights[i];
        if (rand <= 0) return pool[i];
    }
    return pool[0];
}

/**
 * Selects an assister from players who actually played the match (excluding the scorer).
 */
export function pickWeightedAssister(playedPlayers: Player[], scorerId: number): Player | null {
    const candidates = playedPlayers.filter(p => p.id !== scorerId && p.position !== 'POR');
    if (candidates.length === 0) return null;
    const weights = candidates.map(p => {
        const posWeight = ASSISTER_POSITION_WEIGHT[p.position] ?? 0.5;
        const ratingWeight = Math.pow(Math.max(45, p.rating) - 40, 1.5);
        return Math.max(0.01, posWeight * ratingWeight);
    });
    const total = weights.reduce((sum, w) => sum + w, 0);
    let rand = Math.random() * total;
    for (let i = 0; i < candidates.length; i++) {
        rand -= weights[i];
        if (rand <= 0) return candidates[i];
    }
    return candidates[0];
}

export const simulateMatch = (
    homeTeam: Team,
    awayTeam: Team,
    homeTableRow: LeagueTableRow,
    awayTableRow: LeagueTableRow,
    isCupMatch: boolean = false,
    isUserMatch: boolean = false,
    aggregateContext?: { firstLegHomeScore: number; firstLegAwayScore: number },
    options?: { isNeutralVenue?: boolean; skipExtraTime?: boolean }
): { 
    homeScore: number; 
    awayScore: number; 
    ninetyMinScore: { home: number; away: number };
    events: string[]; 
    scorers: { playerId: number; playerName: string; minute: number }[]; 
    penalties?: { home: number; away: number };
    cardEvents: CwcCardEvent[];
    fairPlayDelta: { home: number; away: number };
    stats?: MatchLiveStats;
} => {
    
    // Select squads
    const homeSquad = selectMatchSquad(homeTeam);
    const awaySquad = selectMatchSquad(awayTeam);

    const homeStats = getTeamStatsFromSquad(homeSquad.starters, homeTeam.coach, homeSquad.formation);
    const awayStats = getTeamStatsFromSquad(awaySquad.starters, awayTeam.coach, awaySquad.formation);

    // Snapshot entry condition & streak BEFORE match drain so injury rolls & stats reflect actual pre-match fatigue
    const capturePreMatch = (squad: { starters: Player[]; subs: Player[] }) => {
        const preMap = new Map<number, { condition: number; streak: number }>();
        [...squad.starters, ...squad.subs].forEach(p => {
            preMap.set(p.id, {
                condition: p.condition ?? 100,
                streak: p.consecutiveMatches ?? 0
            });
        });
        return preMap;
    };

    const homePreMatch = capturePreMatch(homeSquad);
    const awayPreMatch = capturePreMatch(awaySquad);

    // Apply match effects with realistic substitutions, age factor & consecutive match accumulation
    const processMatchParticipation = (
        squad: { starters: Player[]; subs: Player[]; slots: FormationSlot[] },
        team: Team
    ) => {
        const { fatigueResistancePct } = getFitnessEffect(team.clubStaff?.fitnessCoach, team.facilities?.trainingCenter?.level ?? 1);
        const fatigueMitigation = fatigueResistancePct / 100;

        // Pick up to 5 outfield starters to be substituted around 68' (prioritizing lowest condition / highest streak)
        const starterSubPairs: Array<{ starter: Player; sub: Player }> = [];
        const availableSubs = [...squad.subs];
        const subbedStarterIds = new Set<number>();

        const outfieldStarters = squad.starters
            .map((p, idx) => ({ p, idx, slotPos: squad.slots[idx]?.positionType || getPlayerPosition(p) }))
            .filter(item => item.slotPos !== 'POR')
            .sort((a, b) => {
                const scoreA = (a.p.condition ?? 100) - ((a.p.consecutiveMatches ?? 0) * 6);
                const scoreB = (b.p.condition ?? 100) - ((b.p.consecutiveMatches ?? 0) * 6);
                return scoreA - scoreB;
            });

        const maxSubsToUse = Math.min(5, availableSubs.length, outfieldStarters.length);
        for (const item of outfieldStarters) {
            if (starterSubPairs.length >= maxSubsToUse) break;
            const compatSubIdx = availableSubs.findIndex(s => getPlayerPosition(s) === item.slotPos);
            const fallbackSubIdx = compatSubIdx >= 0
                ? compatSubIdx
                : availableSubs.findIndex(s => getPlayerPosition(s) !== 'POR');
            if (fallbackSubIdx >= 0) {
                const sub = availableSubs.splice(fallbackSubIdx, 1)[0];
                starterSubPairs.push({ starter: item.p, sub });
                subbedStarterIds.add(item.p.id);
            }
        }

        const starterIdSet = new Set(squad.starters.map(p => p.id));
        const usedSubIds = new Set(starterSubPairs.map(pair => pair.sub.id));

        squad.starters.forEach(p => {
            p.stats = p.stats ? { ...p.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
            p.stats.appearances += 1;

            const wasSubbed = subbedStarterIds.has(p.id);
            p.stats.minutes += wasSubbed ? 68 : 90;

            const prevConsecutive = p.consecutiveMatches ?? 0;
            const age = p.age ?? 25;
            const agePenalty = age >= 34 ? 3.5 : age >= 31 ? 1.8 : age <= 20 ? 1.0 : 0;
            const streakPenalty = prevConsecutive >= 1 ? Math.min(9, prevConsecutive * 2.2) : 0;
            const baseDrain = wasSubbed ? (11 + Math.random() * 4) : (16 + Math.random() * 5);
            const totalDrain = (baseDrain + agePenalty + streakPenalty) * (1 - fatigueMitigation);

            p.condition = Math.round(Math.max(25, (p.condition ?? 100) - totalDrain));
            p.consecutiveMatches = prevConsecutive + 1;
        });

        starterSubPairs.forEach(({ sub }) => {
            sub.stats = sub.stats ? { ...sub.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
            sub.stats.appearances += 1;
            sub.stats.minutes += 22;
            const drain = (6 + Math.random() * 4) * (1 - fatigueMitigation);
            sub.condition = Math.round(Math.max(10, (sub.condition ?? 100) - drain));
            sub.consecutiveMatches = 0;
        });

        // Reset consecutive matches streak for every player who rested (not in starting XI)
        team.squad.forEach(p => {
            if (!starterIdSet.has(p.id) && !usedSubIds.has(p.id)) {
                p.consecutiveMatches = 0;
            }
        });

        return usedSubIds;
    };

    const homeUsedSubIds = processMatchParticipation(homeSquad, homeTeam);
    const awayUsedSubIds = processMatchParticipation(awaySquad, awayTeam);

    // Tactical Influence & Predictability
    const homeStyle = homeTeam.coach?.style || 'Balanced';
    const awayStyle = awayTeam.coach?.style || 'Balanced';

    const trackPredictability = (team: Team, formation: FormationKey, style: string): number => {
        const sig = `${formation}|${style}`;
        if (team.lastTacticalSignature === sig) {
            team.tacticalStaleCount = (team.tacticalStaleCount || 1) + 1;
        } else {
            team.lastTacticalSignature = sig;
            team.tacticalStaleCount = 1;
        }
        return team.tacticalStaleCount >= 8
            ? Math.min(0.95, (team.tacticalStaleCount - 7) * 0.22)
            : 0;
    };

    const homePredictabilityPenalty = trackPredictability(homeTeam, homeSquad.formation, homeStyle);
    const awayPredictabilityPenalty = trackPredictability(awayTeam, awaySquad.formation, awayStyle);

    // Adaptive AI Tactics: inferior AI clubs adopt a compact low-block & counter plan against giants
    const homeOverallEst = (homeStats.attack + homeStats.midfield + homeStats.defense) / 3;
    const awayOverallEst = (awayStats.attack + awayStats.midfield + awayStats.defense) / 3;
    const aiAwayUnderdogParkBus = awayOverallEst + 4.5 <= homeOverallEst;
    const aiHomeUnderdogParkBus = homeOverallEst + 4.5 <= awayOverallEst;

    const effectiveHomeStyle = aiHomeUnderdogParkBus && homeStyle === 'Attacking' ? 'Counter' : homeStyle;
    const effectiveAwayStyle = aiAwayUnderdogParkBus && awayStyle === 'Attacking' ? 'Counter' : awayStyle;

    const tacticalMatchup = getTacticalMatchup(effectiveHomeStyle, effectiveAwayStyle);
    const homeTacticalBonus = tacticalMatchup.homeAdvantage;
    const awayTacticalBonus = -tacticalMatchup.homeAdvantage;

    // Derby & Rivalry detection
    const derbyInfo = checkDerbyMatch(homeTeam, awayTeam);
    const isDerby = derbyInfo.isDerby;

    // Stadium & Attendance Calculation
    const defaultStadium = getTeamStadium(homeTeam);
    const stadiumCapacity = homeTeam.stadiumCapacity || defaultStadium.capacity || 38000;
    
    // Occupancy calculation based on team tier, position & derby
    let baseOccupancy = 0.72;
    if (homeTableRow && homeTableRow.position <= 4) baseOccupancy = 0.90;
    else if (homeTableRow && homeTableRow.position <= 10) baseOccupancy = 0.80;
    if (isDerby) baseOccupancy = Math.min(1.0, baseOccupancy + 0.22);
    if (isCupMatch) baseOccupancy = Math.min(1.0, baseOccupancy + 0.10);

    const stadiumOccupancyPct = Math.min(100, Math.round(baseOccupancy * 100));
    const attendance = Math.round(stadiumCapacity * (stadiumOccupancyPct / 100));

    // Attendance & Derby Atmosphere Effects:
    // High attendance (>85%) boosts home midfield control and creates pressure (disabled on neutral-site finals)
    const isNeutralVenue = Boolean(options?.isNeutralVenue);
    const attendanceAtmosphereBonus = isNeutralVenue ? 0 : ((stadiumOccupancyPct >= 85 ? 2.2 : 0) + (stadiumCapacity > 50000 ? 0.8 : 0));

    // Diminishing returns curve (tanh) prevents extreme 99-vs-70 OVR snowballs while preserving hierarchy
    const compressPowerDiff = (diff: number, scale = 11.0, maxOut = 9.2) => maxOut * Math.tanh(diff / scale);

    // In derbies, raw quality gap narrows by 25% (underdogs step up with intense grit)
    const rawQualityDiff = (homeStats.midfield - awayStats.midfield);
    const effectiveQualityDiff = compressPowerDiff(isDerby ? rawQualityDiff * 0.75 : rawQualityDiff, 10.5, 8.2);
    const derbyHomeBonus = (!isNeutralVenue && isDerby) ? 1.5 : 0;

    const homeFormShift = FORMATION_MODIFIERS[homeSquad.formation].possessionShift;
    const awayFormShift = FORMATION_MODIFIERS[awaySquad.formation].possessionShift;

    const midControlWeight = isCupMatch ? 0.34 : 0.30;
    const homeControl = Math.max(15, homeStats.midfield + effectiveQualityDiff * midControlWeight + (Math.random() * 8) + homeTacticalBonus + attendanceAtmosphereBonus + derbyHomeBonus - homePredictabilityPenalty * 1.2);
    const awayControl = Math.max(15, awayStats.midfield + (Math.random() * 8) + awayTacticalBonus - awayPredictabilityPenalty * 1.2);
    const totalControl = homeControl + awayControl;
    const homePossession = Math.max(0.26, Math.min(0.74, (homeControl / totalControl) + homeFormShift - awayFormShift));

    const getMoralBonus = (m: Morale) => ({ 'Feliz': 2.4, 'Contento': 0.9, 'Normal': 0, 'Descontento': -1.8, 'Enojado': -4.0 }[m]);
    const getFormBonus = (f: string[]) => f.slice(0, 3).reduce((acc, v) => acc + (v === 'W' ? 1.5 : v === 'L' ? -0.9 : 0), 0);

    const homeMomentum = getMoralBonus(homeTeam.teamMorale) + getFormBonus(homeTableRow?.form || []);
    const awayMomentum = getMoralBonus(awayTeam.teamMorale) + getFormBonus(awayTableRow?.form || []);

    const rawAttVsDefHome = homeStats.attack - awayStats.defense;
    const rawAttVsDefAway = awayStats.attack - homeStats.defense;
    const attVsDefHome = compressPowerDiff(rawAttVsDefHome, 11.0, 9.2);
    const attVsDefAway = compressPowerDiff(rawAttVsDefAway, 11.0, 9.2);

    const homeChanceBase = isNeutralVenue ? 3.25 : 3.45;
    const awayChanceBase = isNeutralVenue ? 3.25 : 3.00;
    let homeChances = homeChanceBase + (homePossession * (isNeutralVenue ? 4.3 : 4.5)) + (attVsDefHome * (isCupMatch ? 0.27 : 0.25)) + (homeMomentum * 0.22) - homePredictabilityPenalty;
    let awayChances = awayChanceBase + ((1 - homePossession) * (isNeutralVenue ? 4.3 : 4.0)) + (attVsDefAway * (isCupMatch ? 0.27 : 0.25)) + (awayMomentum * 0.22) - awayPredictabilityPenalty;

    if (effectiveHomeStyle === 'Attacking') { homeChances += 1.0; awayChances += 0.65; }
    if (effectiveHomeStyle === 'Defensive') { homeChances -= 1.1; awayChances -= 1.0; }
    if (effectiveHomeStyle === 'Possession') { homeChances += 0.6; awayChances -= 0.5; }
    if (effectiveHomeStyle === 'Counter') { homeChances += 0.55; awayChances += 0.45; }

    if (effectiveAwayStyle === 'Attacking') { awayChances += 1.0; homeChances += 0.65; }
    if (effectiveAwayStyle === 'Defensive') { awayChances -= 1.1; homeChances -= 1.0; }
    if (effectiveAwayStyle === 'Possession') { awayChances += 0.6; homeChances -= 0.5; }
    if (effectiveAwayStyle === 'Counter') { awayChances += 0.55; homeChances += 0.45; }

    // Underdog low-block discipline: tightens favorite's space and creates counter-attacking danger
    if (aiAwayUnderdogParkBus) {
        homeChances -= 0.45;
        awayChances += 0.20;
    }
    if (aiHomeUnderdogParkBus) {
        awayChances -= 0.45;
        homeChances += 0.20;
    }

    // Coach riskTolerance subtly opens or tightens match tempo
    const homeRisk = ((homeTeam.coach?.riskTolerance ?? 50) - 50) / 50;
    const awayRisk = ((awayTeam.coach?.riskTolerance ?? 50) - 50) / 50;
    homeChances += homeRisk * 0.40 + awayRisk * 0.25;
    awayChances += awayRisk * 0.40 + homeRisk * 0.25;

    let homeScore = 0;
    let awayScore = 0;
    const events: string[] = [];
    const scorers: { playerId: number, playerName: string, minute: number }[] = [];

    let homeShotsOnTarget = 0;
    let awayShotsOnTarget = 0;
    let homeFouls = Math.floor((Math.random() * 5 + 4) * (isDerby ? derbyInfo.tensionFactor : 1.0));
    let awayFouls = Math.floor((Math.random() * 5 + 4) * (isDerby ? derbyInfo.tensionFactor : 1.0));

    if (isUserMatch) {
        if (isDerby) {
            events.push(`0' 🔥 ¡CLÁSICO! Se disputa ${derbyInfo.derbyName}. Tensión máxima en el campo.`);
        }
        if (stadiumOccupancyPct >= 88) {
            events.push(`0' 🏟️ ¡Estadio repleto! ${attendance.toLocaleString()} espectadores empujan a ${homeTeam.name}.`);
        }
        if ((homeTeam.tacticalStaleCount || 0) >= 8 || (awayTeam.tacticalStaleCount || 0) >= 8) {
            events.push(`0' 📋 Los rivales ya conocen de memoria los esquemas repetidos; habrá margen reducido por sorpresa táctica.`);
        }
    }

    // Match-day goalkeeper & finishing variance (heroic keeper day vs clinical counter day)
    const rollMatchDayFactor = () => {
        const r = Math.random();
        if (r < 0.12) return 0.72; // Goalkeeper in inspired form
        if (r > 0.86) return 1.18; // Clinical finishing / set-piece edge
        return 1.0;
    };
    const homeConversionRate = Math.max(
        0.062,
        Math.min(0.235, (0.118 + Math.tanh((homeStats.attack - 74) / 13) * 0.045 + Math.tanh(rawAttVsDefHome / 11) * 0.052) * rollMatchDayFactor())
    );
    const awayConversionRate = Math.max(
        0.065,
        Math.min(0.225, (0.112 + Math.tanh((awayStats.attack - 74) / 13) * 0.045 + Math.tanh(rawAttVsDefAway / 11) * 0.052) * rollMatchDayFactor())
    );

    const getScorer = (squad: { starters: Player[], subs: Player[] }): Player => {
        const pool = squad.starters.length > 0 ? squad.starters : squad.subs;
        return pickWeightedScorer(pool);
    };

    const getAssister = (squad: { starters: Player[], subs: Player[] }, scorer: Player): Player | null => {
        if (Math.random() > 0.7) return null;
        const pool = squad.starters.length > 0 ? squad.starters : squad.subs;
        return pickWeightedAssister(pool, scorer.id);
    };

    const cardEvents: CwcCardEvent[] = [];
    const fairPlayDelta = { home: 0, away: 0 };

    const processRandomEvents = (
        squad: { starters: Player[]; subs: Player[] },
        preMatch: Map<number, { condition: number; streak: number }>,
        teamName: string,
        team: Team,
        side: 'home' | 'away'
    ): number => {
        const doctor = team.clubStaff?.doctor;
        const medicalLevel = team.facilities?.medicalCenter?.level ?? 2;
        const { injuryFactor: doctorFactor } = getDoctorEffect(doctor, medicalLevel);
        const doctorPower = doctor?.power ?? 40;
        const medicalFacilityFactor = Math.max(0.65, 1 - Math.max(0, medicalLevel - 1) * 0.038);
        let redCardsCount = 0;

        squad.starters.forEach(p => {
            const snap = preMatch.get(p.id) || { condition: p.condition ?? 100, streak: p.consecutiveMatches ?? 0 };
            const cond = snap.condition;
            const streak = snap.streak;

            let baseInjuryChance = 0.008;
            if (cond < 50) baseInjuryChance = 0.130;
            else if (cond < 65) baseInjuryChance = 0.060;
            else if (cond < 80) baseInjuryChance = 0.022;

            if (streak >= 3) {
                baseInjuryChance += 0.015 * (streak - 2);
            }

            const injuryChance = baseInjuryChance * doctorFactor * medicalFacilityFactor;

            if (Math.random() < injuryChance && !p.isInjured) {
                p.isInjured = true;
                const baseWeeks = (cond < 60 ? 2 : 1) + Math.floor(Math.random() * 4);
                // Top doctors & Centro de Ciencias Médicas reduce severity of injury
                const severityReduction = (doctorPower >= 85 ? 1 : 0) + (medicalLevel >= 7 ? 1 : 0);
                p.injuryWeeksRemaining = Math.max(1, baseWeeks - severityReduction);
                if (isUserMatch) {
                    const overloadTag = cond < 65 ? ' por sobrecarga física' : '';
                    events.push(`🚑 ¡Malas noticias para ${teamName}! ${p.name} ha sufrido una lesión muscular${overloadTag} y estará fuera ${p.injuryWeeksRemaining} semanas.`);
                }
            }

            const redCardChance = 0.005;
            if (Math.random() < redCardChance && !p.isSuspended) {
                const cardRoll = Math.random();
                const cardType: CwcCardEvent['type'] = cardRoll < 0.45 ? 'SECOND_YELLOW' : cardRoll < 0.85 ? 'DIRECT_RED' : 'YELLOW_AND_DIRECT_RED';
                p.isSuspended = true;
                p.suspensionWeeksRemaining = 1;
                redCardsCount += 1;
                p.stats = p.stats ? { ...p.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
                p.stats.redCards += 1;
                if (cardType !== 'DIRECT_RED') p.stats.yellowCards += 1;
                cardEvents.push({ teamId: team.id, playerId: p.id, week: 0, type: cardType });
                fairPlayDelta[side] += getCwcFairPlayPenalty(cardType);
                if (isUserMatch) {
                    const label = cardType === 'SECOND_YELLOW' ? 'DOBLE AMARILLA' : 'ROJA DIRECTA';
                    events.push(`🟥 ¡${label}! ${p.name} (${teamName}) es expulsado del partido.`);
                }
            } else if (Math.random() < 0.12) {
                p.stats = p.stats ? { ...p.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
                p.stats.yellowCards += 1;
                cardEvents.push({ teamId: team.id, playerId: p.id, week: 0, type: 'YELLOW' });
                fairPlayDelta[side] += getCwcFairPlayPenalty('YELLOW');
            }
        });

        return redCardsCount;
    };

    const homeRedInMatch = processRandomEvents(homeSquad, homePreMatch, homeTeam.name, homeTeam, 'home');
    const awayRedInMatch = processRandomEvents(awaySquad, awayPreMatch, awayTeam.name, awayTeam, 'away');

    // In-match tactical impact of expulsions + realistic chance floor/ceiling
    homeChances += awayRedInMatch * 1.15 - homeRedInMatch * 1.35;
    awayChances += homeRedInMatch * 1.15 - awayRedInMatch * 1.35;
    homeChances = Math.max(1.8, Math.min(11.0, homeChances + (Math.random() * 2.2) - 1.1));
    awayChances = Math.max(1.8, Math.min(10.5, awayChances + (Math.random() * 2.2) - 1.1));

    // Simulate Home Chances
    for (let i = 0; i < Math.round(homeChances); i++) {
        const minute = Math.floor(Math.random() * 90) + 1;
        const rand = Math.random();
        // Realistic game-management taper when already comfortably ahead
        const lead = homeScore - awayScore;
        const effectiveConv = lead >= 3
            ? homeConversionRate * 0.48
            : lead >= 2
                ? homeConversionRate * 0.72
                : homeConversionRate;
        if (rand < effectiveConv) {
            homeScore++;
            homeShotsOnTarget++;
            const scorer = getScorer(homeSquad);
            const assister = getAssister(homeSquad, scorer);
            
            scorer.stats = scorer.stats ? { ...scorer.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
            scorer.stats.goals++;
            if (assister) {
                assister.stats = assister.stats ? { ...assister.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
                assister.stats.assists++;
            }

            scorers.push({ playerId: scorer.id, playerName: scorer.name, minute });
            if (isUserMatch) {
                let msg = `${minute}' ⚽ GOOOOL de ${homeTeam.name}! ${scorer.name} anota tras una gran jugada.`;
                if (assister) msg += ` (Asistencia de ${assister.name})`;
                events.push(msg);
            }
        } else if (isUserMatch) {
            if (rand < 0.4) {
                homeShotsOnTarget++;
                events.push(`${minute}' 🧤 ¡Gran parada! El portero de ${awayTeam.name} evita el gol tras un disparo de ${getScorer(homeSquad).name}.`);
            } else if (rand < 0.5) {
                awayFouls++;
                events.push(`${minute}' 🟨 Tarjeta amarilla para un jugador de ${homeTeam.name} por falta táctica.`);
            } else {
                events.push(`${minute}' 🏟️ Ocasión para ${homeTeam.name}, pero el balón se va fuera.`);
            }
        } else if (rand < 0.4) {
            homeShotsOnTarget++;
        }
    }

    // Simulate Away Chances
    for (let i = 0; i < Math.round(awayChances); i++) {
        const minute = Math.floor(Math.random() * 90) + 1;
        const rand = Math.random();
        const lead = awayScore - homeScore;
        const effectiveConv = lead >= 3
            ? awayConversionRate * 0.48
            : lead >= 2
                ? awayConversionRate * 0.72
                : awayConversionRate;
        if (rand < effectiveConv) {
            awayScore++;
            awayShotsOnTarget++;
            const scorer = getScorer(awaySquad);
            const assister = getAssister(awaySquad, scorer);
            
            scorer.stats = scorer.stats ? { ...scorer.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
            scorer.stats.goals++;
            if (assister) {
                assister.stats = assister.stats ? { ...assister.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
                assister.stats.assists++;
            }

            scorers.push({ playerId: scorer.id, playerName: scorer.name, minute });
            if (isUserMatch) {
                let msg = `${minute}' ⚽ GOOOOL de ${awayTeam.name}! ${scorer.name} anota para la visita.`;
                if (assister) msg += ` (Asistencia de ${assister.name})`;
                events.push(msg);
            }
        } else if (isUserMatch) {
            if (rand < 0.4) {
                awayShotsOnTarget++;
                events.push(`${minute}' 🧤 ¡Increíble reflejo! El portero de ${homeTeam.name} desvía el balón al córner.`);
            } else if (rand < 0.5) {
                homeFouls++;
                events.push(`${minute}' 🟨 Tarjeta amarilla para un jugador de ${awayTeam.name}.`);
            } else {
                events.push(`${minute}' 🏟️ ${awayTeam.name} presiona, pero el remate sale desviado.`);
            }
        } else if (rand < 0.4) {
            awayShotsOnTarget++;
        }
    }

    if (isUserMatch && events.length > 0) {
        events.sort((a, b) => {
            const minA = parseInt(a.split("'")[0]);
            const minB = parseInt(b.split("'")[0]);
            return minA - minB;
        });
    }

    const trimGoals = (score: number, teamName: string, teamSquad: Player[]) => {
        if (score > 8) {
            let goalsToRemove = score - 8;
            if (isUserMatch) {
                for (let i = events.length - 1; i >= 0 && goalsToRemove > 0; i--) {
                    if (events[i].includes('⚽') && events[i].includes(teamName)) {
                        events.splice(i, 1);
                        goalsToRemove--;
                    }
                }
            }
            let scorersToRemove = score - 8;
            for (let i = scorers.length - 1; i >= 0 && scorersToRemove > 0; i--) {
                const scorer = teamSquad.find(p => p.id === scorers[i].playerId);
                if (scorer) {
                    if (scorer.stats && scorer.stats.goals > 0) scorer.stats.goals--;
                    scorers.splice(i, 1);
                    scorersToRemove--;
                }
            }
            return 8;
        }
        return score;
    };

    homeScore = trimGoals(homeScore, homeTeam.name, homeTeam.squad);
    awayScore = trimGoals(awayScore, awayTeam.name, awayTeam.squad);
    const ninetyMinScore = { home: homeScore, away: awayScore };

    let penaltiesResult;
    // For two-legged matches: check if aggregate score is tied after 90' of 2nd leg
    // For single matches: check if 90' match score is tied
    const isTied = aggregateContext
        ? (aggregateContext.firstLegAwayScore + homeScore === aggregateContext.firstLegHomeScore + awayScore)
        : (homeScore === awayScore);

    if (isCupMatch && isTied) {
        if (!options?.skipExtraTime) {
            if (isUserMatch) {
                const extraTimeNotice = aggregateContext
                    ? `90' ⏱️ ¡Empate en el marcador global (${aggregateContext.firstLegAwayScore + homeScore}-${aggregateContext.firstLegHomeScore + awayScore})! Nos vamos a la prórroga.`
                    : `90' ⏱️ Final del tiempo reglamentario. ¡Nos vamos a la prórroga!`;
                events.push(extraTimeNotice);
            }

            // Extra-time physical drain (+7% for players on pitch) and 30 extra minutes
            const applyExtraTimeDrain = (squad: { starters: Player[]; subs: Player[] }, usedSubs: Set<number>) => {
                squad.starters.forEach(p => {
                    p.condition = Math.round(Math.max(10, (p.condition ?? 100) - 7));
                    if (p.stats) p.stats.minutes += 30;
                });
                squad.subs.forEach(p => {
                    if (usedSubs.has(p.id)) {
                        p.condition = Math.round(Math.max(10, (p.condition ?? 100) - 5));
                        if (p.stats) p.stats.minutes += 30;
                    }
                });
            };
            applyExtraTimeDrain(homeSquad, homeUsedSubIds);
            applyExtraTimeDrain(awaySquad, awayUsedSubIds);

            const etHomeChances = Math.max(1, homeChances / 4);
            const etAwayChances = Math.max(1, awayChances / 4);

            for (let i = 0; i < Math.round(etHomeChances); i++) {
                if (Math.random() < homeConversionRate) {
                    homeScore++;
                    const minute = 90 + Math.floor(Math.random() * 30);
                    const scorer = getScorer(homeSquad);
                    if (scorer.stats) scorer.stats.goals++;
                    scorers.push({ playerId: scorer.id, playerName: scorer.name, minute });
                    if (isUserMatch) events.push(`${minute}' ⚽ ¡GOL EN PRÓRROGA! ${homeTeam.name} se pone en ventaja con un tanto de ${scorer.name}.`);
                }
            }
            for (let i = 0; i < Math.round(etAwayChances); i++) {
                if (Math.random() < awayConversionRate) {
                    awayScore++;
                    const minute = 90 + Math.floor(Math.random() * 30);
                    const scorer = getScorer(awaySquad);
                    if (scorer.stats) scorer.stats.goals++;
                    scorers.push({ playerId: scorer.id, playerName: scorer.name, minute });
                    if (isUserMatch) events.push(`${minute}' ⚽ ¡GOL EN PRÓRROGA! ${awayTeam.name} empata el partido con un tanto de ${scorer.name}.`);
                }
            }
        }

        const isStillTied = aggregateContext
            ? (aggregateContext.firstLegAwayScore + homeScore === aggregateContext.firstLegHomeScore + awayScore)
            : (homeScore === awayScore);

        if (isStillTied) {
            if (isUserMatch) {
                events.push(
                    options?.skipExtraTime
                        ? `90' ⏱️ Empate en el tiempo reglamentario. ¡Definición directa por penales!`
                        : `120' ⏱️ Final de la prórroga. ¡La serie se decidirá en los penales!`
                );
            }
            const homeAvgOvr = homeSquad.starters.reduce((s, p) => s + p.rating, 0) / Math.max(1, homeSquad.starters.length);
            const awayAvgOvr = awaySquad.starters.reduce((s, p) => s + p.rating, 0) / Math.max(1, awaySquad.starters.length);
            const homeGkRating = (homeSquad.starters[0]?.rating ?? 74);
            const awayGkRating = (awaySquad.starters[0]?.rating ?? 74);
            const homePenProb = Math.max(0.62, Math.min(0.86, 0.74 + (homeAvgOvr - awayGkRating) * 0.006));
            const awayPenProb = Math.max(0.60, Math.min(0.85, 0.72 + (awayAvgOvr - homeGkRating) * 0.006));

            penaltiesResult = simulateFifaPenaltyShootout(homePenProb, awayPenProb);
            if (isUserMatch) events.push(`🏁 Penales: ${homeTeam.name} ${penaltiesResult.home} - ${penaltiesResult.away} ${awayTeam.name}`);
        } else if (isUserMatch) {
            events.push(`120' 🏁 Final de la prórroga.`);
        }
    }

    // Award clean sheets to starting goalkeepers
    if (awayScore === 0) {
        const homeGk = homeSquad.starters.find(p => p.position === 'POR') || homeSquad.starters[0];
        if (homeGk) {
            homeGk.stats = homeGk.stats ? { ...homeGk.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
            homeGk.stats.cleanSheets = (homeGk.stats.cleanSheets || 0) + 1;
        }
    }
    if (homeScore === 0) {
        const awayGk = awaySquad.starters.find(p => p.position === 'POR') || awaySquad.starters[0];
        if (awayGk) {
            awayGk.stats = awayGk.stats ? { ...awayGk.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
            awayGk.stats.cleanSheets = (awayGk.stats.cleanSheets || 0) + 1;
        }
    }

    const homePossessionPct = Math.round(homePossession * 100);
    const awayPossessionPct = 100 - homePossessionPct;
    const finalHomeShots = Math.max(homeScore, Math.max(homeShotsOnTarget, Math.round(homeChances)));
    const finalAwayShots = Math.max(awayScore, Math.max(awayShotsOnTarget, Math.round(awayChances)));
    const finalHomeTarget = Math.min(finalHomeShots, Math.max(homeScore, homeShotsOnTarget));
    const finalAwayTarget = Math.min(finalAwayShots, Math.max(awayScore, awayShotsOnTarget));

    const homeSaves = Math.max(0, finalAwayTarget - awayScore);
    const awaySaves = Math.max(0, finalHomeTarget - homeScore);
    const homeCorners = Math.max(1, Math.round(finalHomeShots * 0.42 + (homePossessionPct - 50) * 0.05));
    const awayCorners = Math.max(1, Math.round(finalAwayShots * 0.42 + (awayPossessionPct - 50) * 0.05));
    const homeXg = Number((finalHomeTarget * 0.28 + Math.max(0, finalHomeShots - finalHomeTarget) * 0.06 + homeScore * 0.14).toFixed(2));
    const awayXg = Number((finalAwayTarget * 0.28 + Math.max(0, finalAwayShots - finalAwayTarget) * 0.06 + awayScore * 0.14).toFixed(2));
    const homeYellowCards = cardEvents.filter(c => c.teamId === homeTeam.id && (c.type === 'YELLOW' || c.type === 'SECOND_YELLOW' || c.type === 'YELLOW_AND_DIRECT_RED')).length;
    const awayYellowCards = cardEvents.filter(c => c.teamId === awayTeam.id && (c.type === 'YELLOW' || c.type === 'SECOND_YELLOW' || c.type === 'YELLOW_AND_DIRECT_RED')).length;
    const homeRedCards = cardEvents.filter(c => c.teamId === homeTeam.id && (c.type === 'SECOND_YELLOW' || c.type === 'DIRECT_RED' || c.type === 'YELLOW_AND_DIRECT_RED')).length;
    const awayRedCards = cardEvents.filter(c => c.teamId === awayTeam.id && (c.type === 'SECOND_YELLOW' || c.type === 'DIRECT_RED' || c.type === 'YELLOW_AND_DIRECT_RED')).length;

    return { 
        homeScore, 
        awayScore, 
        ninetyMinScore,
        events, 
        scorers, 
        penalties: penaltiesResult,
        cardEvents,
        fairPlayDelta,
        stats: {
            homePossession: homePossessionPct,
            awayPossession: awayPossessionPct,
            homeShots: finalHomeShots,
            awayShots: finalAwayShots,
            homeShotsOnTarget: finalHomeTarget,
            awayShotsOnTarget: finalAwayTarget,
            homeFouls,
            awayFouls,
            homeXg,
            awayXg,
            homeCorners,
            awayCorners,
            homeSaves,
            awaySaves,
            homeYellowCards,
            awayYellowCards,
            homeRedCards,
            awayRedCards,
            stadiumAttendance: attendance,
            stadiumOccupancyPct,
            isDerby,
            derbyName: derbyInfo.derbyName
        }
    };
};

export { simulateMacroMatch } from './macroMatchEngine';
