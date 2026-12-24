import { LeagueId, Player, Team, TrainingRegime } from '../types';
import { calculateIntrinsicPlayerValue } from './marketValuation';
import { getTrainingRegimeMeta } from './trainingRegimeEngine';
import { getExpectedWage } from '../utils/playerUtils';

export interface PlayerProgressionContext {
    teamTier?: Team['tier'];
    leagueId?: string;
    leaguePosition?: number;
    leagueSize?: number;
    coachYouthDevelopment?: number;
    youthCoachPower?: number;
    facilityLevel?: number;
    teamMorale?: Team['teamMorale'];
    inReserve?: boolean;
}

const ELITE_OR_STRONG_LEAGUES = new Set<string>([
    LeagueId.PREMIER_LEAGUE,
    LeagueId.LA_LIGA,
    LeagueId.BUNDESLIGA,
    LeagueId.SERIE_A,
    LeagueId.LIGUE_1,
    LeagueId.PRIMEIRA_LIGA,
    LeagueId.EREDIVISIE,
    LeagueId.BRASILEIRAO,
    LeagueId.LIGA_ARGENTINA,
]);

const LOWER_DIVISION_LEAGUES = new Set<string>([
    LeagueId.CHAMPIONSHIP,
    LeagueId.SEGUNDA_DIVISION_ESP,
    LeagueId.ZWEITE_BUNDESLIGA,
    LeagueId.SERIE_B_ITA,
    LeagueId.LIGUE_2,
    LeagueId.PRIMERA_NACIONAL,
    LeagueId.SERIE_B_BR,
    LeagueId.LIGA_EXPANSION_MX,
    LeagueId.PRIMERA_B_CHILE,
    LeagueId.PRIMERA_B_COLOMBIA,
    LeagueId.DIVISION_INTERMEDIA_PAR,
    LeagueId.SEGUNDA_DIVISION_URU,
    LeagueId.SERIE_B_ECU,
    LeagueId.LIGA_PORTUGAL_2,
    LeagueId.EERSTEDIVISIE,
]);

const MORALE_BONUS: Record<Player['morale'], number> = {
    Feliz: 0.10,
    Contento: 0.04,
    Normal: 0,
    Descontento: -0.10,
    Enojado: -0.22,
};

/**
 * Evaluates a player's seasonal output score (-0.4 to +1.35) adjusted for position,
 * playing time, discipline, club standing, coaching environment and morale.
 */
function evaluateSeasonMerit(
    player: Player,
    context?: PlayerProgressionContext
): {
    hasTrackedStats: boolean;
    minutes: number;
    appearances: number;
    minutesRatio: number;
    perfScore: number;
    envScore: number;
    meritScore: number;
} {
    const stats = player.stats;
    const hasTrackedStats = stats !== undefined;
    const minutes = stats?.minutes ?? 0;
    const appearances = stats?.appearances ?? 0;
    const goals = stats?.goals ?? 0;
    const assists = stats?.assists ?? 0;
    const cleanSheets = stats?.cleanSheets ?? 0;
    const redCards = stats?.redCards ?? 0;

    // Fallback baseline when unit tests invoke processPlayerAgingAndProgression(mock) without season stats
    const baselineMinutes = context?.inReserve ? 1150 : 1850;
    const effectiveMinutes = hasTrackedStats ? minutes : 1550;
    const effectiveApps = hasTrackedStats ? appearances : 20;
    const minutesRatio = Math.max(0, Math.min(1.25, effectiveMinutes / baselineMinutes));

    let posPerformance = 0;
    if (effectiveApps >= 5) {
        const appDenom = Math.max(8, effectiveApps);
        if (player.position === 'DEL') {
            const contribPerMatch = (goals + assists * 0.65) / appDenom;
            if (contribPerMatch >= 0.72) posPerformance = 0.55;
            else if (contribPerMatch >= 0.50) posPerformance = 0.38;
            else if (contribPerMatch >= 0.30) posPerformance = 0.18;
            else if (contribPerMatch < 0.14 && effectiveApps >= 16) posPerformance = -0.14;
        } else if (player.position === 'CEN') {
            const contribPerMatch = (goals * 0.9 + assists * 1.15) / appDenom;
            if (contribPerMatch >= 0.52) posPerformance = 0.50;
            else if (contribPerMatch >= 0.34) posPerformance = 0.32;
            else if (contribPerMatch >= 0.18) posPerformance = 0.16;
            else if (minutesRatio >= 0.85) posPerformance = 0.10;
        } else if (player.position === 'DEF') {
            const csRate = cleanSheets / appDenom;
            const attackBonus = Math.min(0.18, (goals + assists) * 0.035);
            if (csRate >= 0.42) posPerformance = 0.42 + attackBonus;
            else if (csRate >= 0.28) posPerformance = 0.24 + attackBonus;
            else if (minutesRatio >= 0.85) posPerformance = 0.12 + attackBonus;
        } else {
            // POR
            const csRate = cleanSheets / appDenom;
            if (csRate >= 0.44) posPerformance = 0.48;
            else if (csRate >= 0.30) posPerformance = 0.28;
            else if (minutesRatio >= 0.90) posPerformance = 0.14;
        }
    }

    // Club placement bonus (chasing titles / promotion; scaled down in 2nd divisions)
    let standingBonus = 0;
    if (context?.leaguePosition && context?.leagueSize && effectiveApps >= 10) {
        const topCut = Math.max(2, Math.ceil(context.leagueSize * 0.30));
        const divScale = context?.leagueId && LOWER_DIVISION_LEAGUES.has(context.leagueId) ? 0.5 : 1.0;
        if (context.leaguePosition === 1) standingBonus = 0.14 * divScale;
        else if (context.leaguePosition <= topCut) standingBonus = 0.08 * divScale;
        else if (context.leaguePosition > Math.floor(context.leagueSize * 0.85)) standingBonus = -0.06;
    }

    const redCardPenalty = redCards >= 2 ? Math.min(0.25, (redCards - 1) * 0.10) : 0;
    const perfScore = Math.max(-0.40, Math.min(0.85, posPerformance + standingBonus - redCardPenalty));

    // Staff, coach, facilities & morale environment
    const youthCoachPower = context?.youthCoachPower ?? 62;
    const coachYouth = context?.coachYouthDevelopment ?? 62;
    const facilityLevel = context?.facilityLevel ?? (context?.teamTier === 'Top' ? 4 : context?.teamTier === 'Mid' ? 3 : 2);
    const youthBoost = ((youthCoachPower - 55) / 110) + ((coachYouth - 55) / 140);
    const facilityBonus = (facilityLevel - 2) * 0.07;
    const moraleAdj = MORALE_BONUS[player.morale] ?? 0;
    const leagueBonus = context?.leagueId
        ? (ELITE_OR_STRONG_LEAGUES.has(context.leagueId) ? 0.08 : LOWER_DIVISION_LEAGUES.has(context.leagueId) ? -0.08 : 0)
        : 0;

    const envScore = Math.max(-0.30, Math.min(0.60, youthBoost * 0.55 + facilityBonus + moraleAdj + leagueBonus));
    const meritScore = minutesRatio * 0.65 + perfScore + envScore;

    return {
        hasTrackedStats,
        minutes: effectiveMinutes,
        appearances: effectiveApps,
        minutesRatio,
        perfScore,
        envScore,
        meritScore,
    };
}

/**
 * Evolves a single player by one full season using minutes played, positional output,
 * staff/facilities, morale, age curve & positional longevity, plus Dynamic Potential.
 */
export function evolvePlayerSeason(
    player: Player,
    context?: PlayerProgressionContext
): { updatedPlayer: Player; retired: boolean } {
    const oldRating = player.rating;
    const careerPeakBefore = Math.max(player.peakRating ?? 0, oldRating);
    const age = (player.age || 24) + 1;
    let rating = player.rating;
    const inferredPotential = rating + (
        age <= 21
            ? (rating >= 80 ? 3 : rating >= 74 ? 5 : 7)
            : age <= 25
                ? (rating >= 82 ? 1 : 2)
                : 0
    );
    let potential = player.potential || Math.min(95, inferredPotential);
    const oldPotential = potential;
    let retired = false;

    const {
        hasTrackedStats,
        minutes,
        appearances,
        minutesRatio,
        perfScore,
        envScore,
        meritScore,
    } = evaluateSeasonMerit(player, context);

    const headroom = Math.max(0, potential - rating);
    const inReserve = Boolean(context?.inReserve);
    const benchStagnant = hasTrackedStats && minutes < 240 && appearances < 4;
    const alreadyEarnedInSeason = Math.max(0, player.inSeasonOvrGain ?? 0);

    // -------------------------------------------------------------------------
    // 1. Dynamic Potential evolution (EA FC / Football Manager style)
    // -------------------------------------------------------------------------
    const isLowerDiv = Boolean(context?.leagueId && LOWER_DIVISION_LEAGUES.has(context.leagueId));
    const dynCap = isLowerDiv ? 83 : ELITE_OR_STRONG_LEAGUES.has(context?.leagueId || '') ? 95 : 89;
    let potentialDelta = 0;
    if (age <= 25) {
        const eliteBreakout =
            !inReserve &&
            hasTrackedStats &&
            minutes >= 1950 &&
            appearances >= 22 &&
            perfScore >= 0.45 &&
            meritScore >= 1.32;

        if (eliteBreakout && potential < dynCap) {
            const upgradeChance = age <= 22 ? 0.55 : 0.30;
            if (Math.random() < upgradeChance) {
                const topGemRoll = age <= 22 && meritScore >= 1.50 && Math.random() < 0.25;
                const extraordinaryRoll = age <= 21 && meritScore >= 1.70 && Math.random() < 0.12;
                const bump = extraordinaryRoll ? 3 : topGemRoll ? 2 : 1;
                potential = Math.min(dynCap, potential + bump);
                potentialDelta = potential - oldPotential;
            }
        } else if (
            hasTrackedStats &&
            age >= 20 &&
            ((inReserve && age >= 21) || (minutes < 360 && appearances < 6)) &&
            potential > rating + 2
        ) {
            // Unplayed prospects lose ceiling over wasted years
            const drop = (age >= 22 || appearances <= 1) ? 2 : 1;
            potential = Math.max(rating + 1, potential - drop);
            potentialDelta = potential - oldPotential;
        }
    } else if (potential < rating) {
        potential = rating;
    }

    // Competition-level growth brake: lower divisions rarely develop players past 80 OVR
    const compSoftCeiling = isLowerDiv ? 80 : 99;
    const effectiveCap = Math.min(potential, Math.max(rating, compSoftCeiling));

    // -------------------------------------------------------------------------
    // 2. Merit-based OVR growth / stability / decline by age & position
    // -------------------------------------------------------------------------
    if (age <= 21) {
        if (inReserve && age <= 19) {
            // U19 academy prospects develop under youth coach & facilities without forcing senior minutes
            const academyChance = Math.min(0.95, 0.55 + Math.max(0, envScore));
            let gain = 0;
            if (headroom > 0) {
                gain = Math.random() < academyChance ? (headroom >= 12 && envScore >= 0.25 ? 2 : 1) : 0;
            }
            rating = Math.min(potential, rating + gain);
        } else if (benchStagnant) {
            // Benchwarmers with <240 mins do NOT magically grow +1..+4
            const teenTrickle = age <= 18 && headroom >= 8 && envScore >= 0.28 && Math.random() < 0.35 ? 1 : 0;
            rating = Math.min(potential, rating + teenTrickle);
        } else {
            // Played minutes: scale +1 to +4 (up to +5 for U19 prodigies) strictly by merit & headroom
            const isTeen = age <= 20;
            let baseGrowth = 0;
            if (minutesRatio >= 0.90 && meritScore >= 1.30 && headroom >= 10) {
                baseGrowth = isTeen && headroom >= 14 && Math.random() < 0.35 ? 5 : (Math.random() < 0.55 ? 4 : 3);
            } else if (minutesRatio >= 0.65 && meritScore >= 0.85 && headroom >= 6) {
                baseGrowth = isTeen && Math.random() < 0.35 ? 4 : (Math.random() < 0.60 ? 3 : 2);
            } else if (minutesRatio >= 0.35 || !hasTrackedStats) {
                baseGrowth = headroom >= 4
                    ? (isTeen && meritScore >= 0.80 ? 3 : meritScore >= 0.65 ? 2 : 1)
                    : (headroom > 0 ? 1 : 0);
            } else if (minutes >= 360 && headroom > 0) {
                baseGrowth = isTeen && headroom >= 5 && Math.random() < 0.45 ? 2 : 1;
            } else if (headroom > 0 && Math.random() < 0.40) {
                baseGrowth = 1;
            }
            const remainingAnnualGrowth = Math.max(0, baseGrowth - alreadyEarnedInSeason);
            rating = Math.min(effectiveCap, rating + remainingAnnualGrowth);
        }
    } else if (age <= 25) {
        if (benchStagnant && !inReserve) {
            // Frozen on bench at 22-25: stagnates or dips if angry
            const angryDip = player.morale === 'Enojado' && Math.random() < 0.35 ? -1 : 0;
            rating = Math.max(50, rating + angryDip);
        } else if (rating < effectiveCap) {
            let growth = 0;
            if (minutesRatio >= 0.85 && perfScore >= 0.40 && headroom >= 4) {
                growth = meritScore >= 1.35 && Math.random() < 0.35 ? 2 : 1;
            } else if (minutesRatio >= 0.45 || !hasTrackedStats) {
                growth = meritScore >= 0.65 ? (Math.random() < 0.20 && headroom >= 4 ? 2 : 1) : (Math.random() < 0.55 ? 1 : 0);
            } else if (Math.random() < 0.25) {
                growth = 1;
            }
            const remainingAnnualGrowth = Math.max(0, growth - alreadyEarnedInSeason);
            rating = Math.min(effectiveCap, rating + remainingAnnualGrowth);
        } else if (rating === potential && potentialDelta > 0) {
            // Dynamic potential unlocked extra OVR room from a breakout campaign
            rating = Math.min(effectiveCap, rating + 1);
        }
    } else if (age <= 29) {
        // Peak Prime years
        if (hasTrackedStats && benchStagnant) {
            const rustDrop = Math.random() < 0.45 ? -1 : 0;
            rating = Math.max(55, rating + rustDrop);
        } else if (minutesRatio >= 0.85 && perfScore >= 0.42 && (rating < potential || (!isLowerDiv && age <= 28 && rating <= 82)) && Math.random() < 0.16) {
            // Selective late bloomer / peak form bump
            potential = Math.max(potential, Math.min(90, rating + 1));
            rating = Math.min(potential, rating + 1);
        }
    } else if (age <= 32) {
        // Maturity with positional longevity: POR and DEF hold peak longer than DEL
        const isLongevityPos = player.position === 'POR' || player.position === 'DEF';
        const activeKeeperOrDef = isLongevityPos && age <= 31 && minutesRatio >= 0.70 && perfScore >= 0.15;
        if (!activeKeeperOrDef) {
            const dropProb = player.position === 'DEL'
                ? (benchStagnant ? 0.90 : 0.65)
                : (isLongevityPos ? (benchStagnant ? 0.65 : 0.35) : (benchStagnant ? 0.80 : 0.50));
            if (Math.random() < dropProb) {
                rating = Math.max(48, rating - 1);
            }
        }
    } else if (age <= 35) {
        // Veteran years
        let decline = 0;
        if (player.position === 'POR') {
            decline = (minutesRatio >= 0.70 && perfScore >= 0.20) ? (Math.random() < 0.35 ? 1 : 0) : 1;
        } else if (player.position === 'DEF') {
            decline = (minutesRatio >= 0.75 && perfScore >= 0.20) ? 1 : (Math.random() < 0.45 ? 2 : 1);
        } else if (player.position === 'CEN') {
            decline = (minutesRatio >= 0.75 && perfScore >= 0.25) ? 1 : (Math.random() < 0.60 ? 2 : 1);
        } else {
            // DEL drops faster without pace-compensation form
            decline = (minutesRatio >= 0.75 && perfScore >= 0.35) ? 1 : (Math.floor(Math.random() * 2) + 1);
        }
        rating = Math.max(42, rating - decline);

        const baseRetireProb = player.position === 'POR'
            ? (age === 35 ? 0.05 : 0.01)
            : (age === 33 ? 0.06 : age === 34 ? 0.14 : 0.26);
        const keyStarterShield = rating >= 80 && appearances >= 22 ? 0.5 : 1.0;
        if (Math.random() < baseRetireProb * keyStarterShield) {
            retired = true;
        }
    } else {
        // 36+: Elder twilight
        const isGK = player.position === 'POR';
        const decline = isGK
            ? (Math.random() < 0.55 ? 1 : 2)
            : (Math.floor(Math.random() * 2) + 2);
        rating = Math.max(38, rating - decline);

        let retireProb = isGK
            ? (age >= 41 ? 0.96 : age === 40 ? 0.72 : age === 39 ? 0.48 : age === 38 ? 0.28 : 0.14)
            : (age >= 39 ? 0.96 : age === 38 ? 0.75 : age === 37 ? 0.50 : 0.28);

        if (rating >= 81 && appearances >= 20 && age <= 38) {
            retireProb *= 0.65;
        }
        if (Math.random() < retireProb || rating < 66) {
            retired = true;
        }
    }

    const ratingDelta = (rating - oldRating) + alreadyEarnedInSeason;
    potentialDelta = potential - oldPotential;

    // -------------------------------------------------------------------------
    // 3. Recompute intrinsic Transfermarkt-style market value from new OVR, age, potential & league
    // -------------------------------------------------------------------------
    const nextContractYears = Math.max(0, player.contractYears - 1);
    const value = calculateIntrinsicPlayerValue(
        {
            rating,
            potential,
            age,
            position: player.position,
            contractYears: nextContractYears,
            stats: player.stats,
            value: player.value,
        },
        {
            leagueId: context?.leagueId,
            teamTier: context?.teamTier,
            contractYears: nextContractYears,
        }
    );

    const updatedPlayer: Player = {
        ...player,
        age,
        rating,
        potential,
        value,
        lastSeasonDelta: ratingDelta,
        lastPotentialDelta: potentialDelta,
        inSeasonOvrGain: 0,
        peakRating: Math.max(careerPeakBefore, rating),
        contractYears: nextContractYears,
        condition: 100,
        isInjured: false,
        isSuspended: false,
        injuryWeeksRemaining: 0,
        suspensionWeeksRemaining: 0,
        stats: player.stats
            ? { ...player.stats }
            : { goals: 0, assists: 0, minutes: 0, appearances: 0, cleanSheets: 0, yellowCards: 0, redCards: 0 }
    };

    return { updatedPlayer, retired };
}

export interface MonthlyBreakoutNotice {
    playerId: number;
    playerName: string;
    teamId: number;
    teamName: string;
    oldRating: number;
    newRating: number;
    newValue: number;
    delta: number;
}

/**
 * Periodic (every 4 weeks) in-season player development & market revaluation:
 * - Youth (<=22) getting real match minutes & performing can earn +1 OVR mid-season (capped at +2/season for <=20, +1 for 21-22).
 * - Veterans (>=32) sitting unused for months can dip -1 OVR mid-season.
 * - Recomputes intrinsic market value (`player.value`) from current OVR, age, potential, contract & stats.
 */
export interface MonthlyBreakoutNotice {
    playerId: number;
    playerName: string;
    teamId: number;
    teamName: string;
    oldRating: number;
    newRating: number;
    newValue: number;
    delta: number;
}

export interface MonthlyBenchComplaintNotice {
    playerId: number;
    playerName: string;
    rating: number;
    morale: Player['morale'];
    requestedTransfer: boolean;
}

const MORALE_STEPS: Player['morale'][] = ['Enojado', 'Descontento', 'Normal', 'Contento', 'Feliz'];

export function processMonthlySquadDevelopment(
    teams: Team[],
    userTeamId: number,
    currentWeek: number,
    userTrainingRegime?: TrainingRegime
): {
    updatedTeams: Team[];
    userBreakouts: MonthlyBreakoutNotice[];
    userBenchComplaints: MonthlyBenchComplaintNotice[];
    modifiedTeamIds: number[];
} {
    const userBreakouts: MonthlyBreakoutNotice[] = [];
    const userBenchComplaints: MonthlyBenchComplaintNotice[] = [];
    const modifiedTeamIds: number[] = [];
    const userRegimeBonus = getTrainingRegimeMeta(userTrainingRegime).ovrGrowthBonus;

    const updatedTeams = teams.map(team => {
        const isLowerDiv = LOWER_DIVISION_LEAGUES.has(team.leagueId);
        const compSoftCeiling = isLowerDiv ? 80 : 99;
        const coachYouthDevBonus = ((team.coach?.youthDevelopment ?? 60) - 55) / 300;
        const youthCoachBonus = (((team.clubStaff?.youthCoach?.power ?? 60) - 55) / 250) + coachYouthDevBonus;
        const trainingLevel = team.facilities?.trainingCenter?.level ?? (team.tier === 'Top' ? 6 : team.tier === 'Mid' ? 4 : 2);
        const trainingBreakoutBonus = Math.max(0, (trainingLevel - 2) * 0.025);
        let teamChanged = false;

        const nextSquad = team.squad.map(player => {
            const age = player.age ?? 25;
            const potential = Math.max(player.rating, player.potential ?? player.rating);
            const effectiveCap = Math.min(potential, Math.max(player.rating, compSoftCeiling));
            const stats = player.stats;
            const mins = stats?.minutes ?? 0;
            const apps = stats?.appearances ?? 0;
            const inSeasonGain = player.inSeasonOvrGain ?? 0;

            let nextRating = player.rating;
            let nextInSeasonGain = inSeasonGain;

            // 1. Youth & Training Center in-season OVR breakthrough based on real playing time & output
            const maxInSeasonGain = age <= 20 ? 2 : age <= 22 ? 1 : (age <= 25 && trainingLevel >= 6 ? 1 : 0);
            if (
                maxInSeasonGain > 0 &&
                nextInSeasonGain < maxInSeasonGain &&
                nextRating < effectiveCap &&
                mins >= currentWeek * 30 &&
                apps >= Math.max(4, Math.floor(currentWeek * 0.45))
            ) {
                const contrib = player.position === 'DEL' || player.position === 'CEN'
                    ? ((stats?.goals ?? 0) + (stats?.assists ?? 0) * 0.75) / Math.max(4, apps)
                    : ((stats?.cleanSheets ?? 0) / Math.max(4, apps));
                const formBoost = contrib >= 0.45 ? 0.22 : contrib >= 0.22 ? 0.12 : 0;
                const ageBoost = age <= 19 ? 0.22 : age <= 20 ? 0.16 : age <= 22 ? 0.08 : 0.03;
                const regimeAdj = team.id === userTeamId ? userRegimeBonus : 0;
                const chance = Math.min(0.80, Math.max(0.05, 0.18 + ageBoost + formBoost + Math.max(0, youthCoachBonus) + trainingBreakoutBonus + regimeAdj));

                if (Math.random() < chance) {
                    nextRating = Math.min(effectiveCap, nextRating + 1);
                    if (nextRating > player.rating) {
                        nextInSeasonGain += 1;
                    }
                }
            } else if (
                age >= 32 &&
                currentWeek >= 16 &&
                mins < currentWeek * 10 &&
                apps <= 3 &&
                nextRating > 55 &&
                inSeasonGain >= 0
            ) {
                // Veterans rotting unused on the bench can lose sharpness mid-season
                const rustChance = age >= 35 ? 0.25 : 0.14;
                if (Math.random() < rustChance) {
                    nextRating -= 1;
                    nextInSeasonGain -= 1;
                }
            }

            const nextValue = calculateIntrinsicPlayerValue(
                {
                    rating: nextRating,
                    potential,
                    age,
                    position: player.position,
                    contractYears: player.contractYears,
                    stats,
                    value: player.value,
                },
                {
                    leagueId: team.leagueId,
                    teamTier: team.tier,
                    contractYears: player.contractYears,
                }
            );

            let nextMorale = player.morale;
            let nextTransferListed = player.isTransferListed;
            let nextRequestedTransfer = player.requestedTransfer;

            // Squad Ego, Wage Lag & Playing-Time Pressure
            if (team.id === userTeamId && currentWeek >= 8 && !player.isInjured && !player.isSuspended && age <= 33) {
                const curIdx = Math.max(0, MORALE_STEPS.indexOf(player.morale));
                const isKeyEgo = player.preferredRole === 'Key' || player.rating >= 83;
                const isStarterEgo = player.preferredRole === 'FirstTeam' || player.rating >= 79;

                if (isKeyEgo || isStarterEgo) {
                    const expectedMins = currentWeek * (isKeyEgo ? 46 : 34);
                    if (mins < expectedMins * 0.55) {
                        const dropSteps = mins < expectedMins * 0.30 ? 2 : 1;
                        nextMorale = MORALE_STEPS[Math.max(0, curIdx - dropSteps)];
                        const wantsOut = (nextMorale === 'Enojado' || nextMorale === 'Descontento') && mins < expectedMins * 0.40;
                        if (wantsOut) {
                            if (!player.isTransferListed) nextTransferListed = true;
                            if (nextMorale === 'Enojado' || mins < expectedMins * 0.25) {
                                nextRequestedTransfer = true;
                            }
                        }
                        if (nextMorale === 'Descontento' || nextMorale === 'Enojado') {
                            userBenchComplaints.push({
                                playerId: player.id,
                                playerName: player.name,
                                rating: nextRating,
                                morale: nextMorale,
                                requestedTransfer: Boolean(nextRequestedTransfer && !player.requestedTransfer),
                            });
                        }
                    } else if (mins >= expectedMins * 0.85) {
                        if (curIdx < 3) nextMorale = MORALE_STEPS[Math.min(3, curIdx + 1)];
                        if (nextMorale === 'Normal' || nextMorale === 'Contento' || nextMorale === 'Feliz') {
                            nextRequestedTransfer = false;
                        }
                    }
                }

                // Underpaid star friction (rating >= 80 paid < 58% of fair market wage)
                if (nextRating >= 80) {
                    const fairWage = getExpectedWage(player, team.tier, player.preferredRole || 'FirstTeam', team.leagueId);
                    if ((player.wage || 0) < fairWage * 0.58) {
                        const wageCurIdx = Math.max(0, MORALE_STEPS.indexOf(nextMorale));
                        nextMorale = MORALE_STEPS[Math.max(0, wageCurIdx - 1)];
                        if (nextMorale === 'Enojado') {
                            nextRequestedTransfer = true;
                            nextTransferListed = true;
                        }
                        if (!userBenchComplaints.some(c => c.playerId === player.id) && (nextMorale === 'Descontento' || nextMorale === 'Enojado')) {
                            userBenchComplaints.push({
                                playerId: player.id,
                                playerName: player.name,
                                rating: nextRating,
                                morale: nextMorale,
                                requestedTransfer: Boolean(nextRequestedTransfer && !player.requestedTransfer),
                            });
                        }
                    }
                }
            }

            if (
                nextRating !== player.rating ||
                nextValue !== player.value ||
                nextInSeasonGain !== inSeasonGain ||
                nextMorale !== player.morale ||
                nextTransferListed !== player.isTransferListed ||
                nextRequestedTransfer !== player.requestedTransfer
            ) {
                teamChanged = true;
                if (team.id === userTeamId && nextRating > player.rating) {
                    userBreakouts.push({
                        playerId: player.id,
                        playerName: player.name,
                        teamId: team.id,
                        teamName: team.name,
                        oldRating: player.rating,
                        newRating: nextRating,
                        newValue: nextValue,
                        delta: nextRating - player.rating,
                    });
                }
                return {
                    ...player,
                    rating: nextRating,
                    value: nextValue,
                    inSeasonOvrGain: nextInSeasonGain,
                    morale: nextMorale,
                    isTransferListed: nextTransferListed,
                    requestedTransfer: nextRequestedTransfer,
                    peakRating: Math.max(player.peakRating ?? 0, nextRating),
                };
            }
            return player;
        });

        // Dressing room contagion: >= 2 angry players or 1 angry leader (Key / 82+) lowers teammates & team morale
        let finalSquad = nextSquad;
        let finalTeamMorale = team.teamMorale;
        if (team.id === userTeamId) {
            const angryPlayers = nextSquad.filter(p => p.morale === 'Enojado');
            const hasAngryLeader = angryPlayers.some(p => p.preferredRole === 'Key' || p.rating >= 82);
            if (angryPlayers.length >= 2 || hasAngryLeader) {
                let impacted = 0;
                finalSquad = nextSquad.map(p => {
                    if (impacted >= 2) return p;
                    if (p.morale === 'Feliz' || p.morale === 'Contento') {
                        impacted++;
                        teamChanged = true;
                        const idx = MORALE_STEPS.indexOf(p.morale);
                        return { ...p, morale: MORALE_STEPS[Math.max(0, idx - 1)] };
                    }
                    return p;
                });
                const teamIdx = MORALE_STEPS.indexOf(team.teamMorale);
                if (teamIdx >= 3) {
                    finalTeamMorale = MORALE_STEPS[teamIdx - 1];
                    teamChanged = true;
                }
            }
        }

        if (teamChanged) {
            modifiedTeamIds.push(team.id);
            return { ...team, squad: finalSquad, teamMorale: finalTeamMorale };
        }
        return team;
    });

    return { updatedTeams, userBreakouts, userBenchComplaints, modifiedTeamIds };
}
