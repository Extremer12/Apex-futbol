import { LeagueId, Team } from '../types';
import { isSecondDivisionLeague } from './simulation/promotionRelegation';
import { isSouthAmericanClubLeague } from './economy';

export type ReputationExitReason = 'DISMISSED' | 'RESIGN_MIDSEASON' | 'RESIGN_END' | 'ELECTORAL_DEFEAT';

export interface MarketClubOffer {
    club: Team;
    requiredRep: number;
    access: 'DIRECT' | 'DEBATE' | 'LOCKED';
    region: 'AMERICA' | 'EUROPA' | 'OTROS';
    reasonTag: string;
}

const MAJOR_TOP_LEAGUES = new Set<string>([
    LeagueId.PREMIER_LEAGUE,
    LeagueId.LA_LIGA,
    LeagueId.SERIE_A,
    LeagueId.BUNDESLIGA,
    LeagueId.LIGUE_1,
    LeagueId.BRASILEIRAO,
    LeagueId.LIGA_ARGENTINA,
]);

export function getInitialCareerReputation(team: Team): number {
    if (isSecondDivisionLeague(team.leagueId) || team.tier === 'Lower') return 35;
    if (team.tier === 'Top') return 68;
    return 52;
}

export function getCareerReputationLabel(rep: number): string {
    if (rep >= 82) return 'Leyenda Dirigencial';
    if (rep >= 65) return 'Candidato de Élite';
    if (rep >= 45) return 'Referente Consolidado';
    if (rep >= 25) return 'Dirigente Emergente';
    return 'En Reconstrucción';
}

export function evolveCareerReputationForSeason(params: {
    currentRep: number;
    wonLeague: boolean;
    wonCup: boolean;
    wonContinental: boolean;
    wasPromoted: boolean;
    wasRelegated: boolean;
    fulfilledPromisesCount: number;
    netBalancePositive: boolean;
}): number {
    const {
        currentRep,
        wonLeague,
        wonCup,
        wonContinental,
        wasPromoted,
        wasRelegated,
        fulfilledPromisesCount,
        netBalancePositive,
    } = params;

    let delta = 0;
    if (wonContinental) delta += 10;
    if (wonLeague) delta += 6;
    if (wonCup) delta += 4;
    if (wasPromoted) delta += 8;
    if (wasRelegated) delta -= 12;
    delta += Math.min(6, Math.max(0, fulfilledPromisesCount) * 2);
    delta += netBalancePositive ? 2 : -3;

    return Math.max(0, Math.min(100, Math.round(currentRep + delta)));
}

export function getExitReputationDelta(
    reason: ReputationExitReason,
    options?: { inCrisis?: boolean }
): number {
    switch (reason) {
        case 'DISMISSED':
            return -18;
        case 'RESIGN_MIDSEASON':
            return options?.inCrisis ? -12 : -8;
        case 'ELECTORAL_DEFEAT':
            return -6;
        case 'RESIGN_END':
            return options?.inCrisis ? -3 : 2;
    }
}

export function applyCareerReputationExitPenalty(
    currentRep: number,
    reason: ReputationExitReason,
    options?: { inCrisis?: boolean }
): number {
    const delta = getExitReputationDelta(reason, options);
    return Math.max(0, Math.min(100, Math.round(currentRep + delta)));
}

export function getClubPresidentialRequirement(club: Team): number {
    if (isSecondDivisionLeague(club.leagueId) || club.tier === 'Lower') return 0;
    if (club.tier === 'Mid') return 35;
    return MAJOR_TOP_LEAGUES.has(club.leagueId) ? 62 : 52;
}

export function getClubRegion(club: Team): 'AMERICA' | 'EUROPA' | 'OTROS' {
    if (isSouthAmericanClubLeague(club.leagueId) || club.leagueId === LeagueId.LIGA_MX || club.leagueId === LeagueId.LIGA_EXPANSION_MX || club.leagueId === LeagueId.MLS) {
        return 'AMERICA';
    }
    return 'EUROPA';
}

/**
 * Builds a worldwide, multi-league Presidency Market filtered by careerReputation,
 * ALWAYS guaranteeing at least 6 accessible rebuilding/humble clubs even at 0 reputation.
 */
export function buildWorldPresidencyMarket(
    allTeams: Team[],
    currentTeamId: number,
    careerReputation: number
): MarketClubOffer[] {
    const rep = Math.max(0, Math.min(100, Math.round(careerReputation)));
    const others = allTeams.filter(t => t.id !== currentTeamId);

    const classify = (club: Team): MarketClubOffer => {
        const requiredRep = getClubPresidentialRequirement(club);
        const region = getClubRegion(club);
        if (requiredRep === 0 || rep >= requiredRep + 6) {
            return {
                club,
                requiredRep,
                access: 'DIRECT',
                region,
                reasonTag: requiredRep === 0 ? 'Proyecto en reconstrucción' : 'Aceptación directa',
            };
        }
        if (rep >= Math.max(0, requiredRep - 10)) {
            return {
                club,
                requiredRep,
                access: 'DEBATE',
                region,
                reasonTag: 'Exige ganar elección',
            };
        }
        return {
            club,
            requiredRep,
            access: 'LOCKED',
            region,
            reasonTag: `Requiere Rep. ${Math.max(1, requiredRep - 10)}+`,
        };
    };

    const classified = others.map(classify);

    // 1. Guarantee at least 6 accessible rebuilding/lower clubs across America & Europe
    const accessibleLow = classified
        .filter(o => o.requiredRep <= 25 && o.access !== 'LOCKED')
        .sort((a, b) => (b.club.budget || 0) - (a.club.budget || 0));
    const guaranteedLow: MarketClubOffer[] = [];
    const lowAmerica = accessibleLow.filter(o => o.region === 'AMERICA').slice(0, 4);
    const lowEurope = accessibleLow.filter(o => o.region === 'EUROPA').slice(0, 4);
    guaranteedLow.push(...lowAmerica, ...lowEurope);
    for (const o of accessibleLow) {
        if (guaranteedLow.length >= 8) break;
        if (!guaranteedLow.some(x => x.club.id === o.club.id)) guaranteedLow.push(o);
    }

    // 2. Diverse Mid & Top clubs eligible (DIRECT / DEBATE) across leagues
    const midTopEligible = classified
        .filter(o => o.requiredRep > 25 && o.access !== 'LOCKED')
        .sort((a, b) => b.requiredRep - a.requiredRep || (b.club.budget || 0) - (a.club.budget || 0));

    // Pick diverse leagues so user isn't stuck in just 1 country
    const seenLeagues = new Map<string, number>();
    const pickedMidTop: MarketClubOffer[] = [];
    for (const item of midTopEligible) {
        const lid = String(item.club.leagueId);
        const cnt = seenLeagues.get(lid) || 0;
        if (cnt >= 2) continue;
        seenLeagues.set(lid, cnt + 1);
        pickedMidTop.push(item);
        if (pickedMidTop.length >= 12) break;
    }

    // 3. Include up to 3 aspirational LOCKED clubs so the player sees next prestige milestones
    const lockedSample = classified
        .filter(o => o.access === 'LOCKED')
        .sort((a, b) => a.requiredRep - b.requiredRep || (b.club.budget || 0) - (a.club.budget || 0))
        .slice(0, 3);

    const combinedMap = new Map<number, MarketClubOffer>();
    for (const item of [...pickedMidTop, ...guaranteedLow, ...lockedSample]) {
        if (!combinedMap.has(item.club.id)) {
            combinedMap.set(item.club.id, item);
        }
    }

    return Array.from(combinedMap.values());
}
