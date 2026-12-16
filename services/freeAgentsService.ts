import { LeagueId, Player, PlayerNationality, Team } from '../types';
import { generateNameByNationality, getLeagueCountryCode } from './nationalityService';
import { generatePlayerId } from './simulation/matchEngine';
import { getRegionalFinancialScale, getRegionalWageScale } from './economy';

export const MAX_FREE_AGENTS_POOL = 50;

const FREE_AGENT_NATIONALITIES: PlayerNationality[] = [
    'ARG', 'BRA', 'ESP', 'ENG', 'FRA', 'ITA', 'GER', 'URU', 'COL', 'CHI', 'PAR', 'MEX', 'POR', 'NED', 'USA'
];

/**
 * Generates an initial realistic pool of unattached Free Agents scaled to the user's region.
 */
export function generateInitialFreeAgents(
    leagueId?: string,
    tier: Team['tier'] = 'Mid',
    count: number = 24
): Player[] {
    const positions: Player['position'][] = ['POR', 'DEF', 'CEN', 'DEL'];
    const homeCountry = getLeagueCountryCode(leagueId as LeagueId);
    const regionFactor = leagueId ? Math.max(0.32, getRegionalFinancialScale(leagueId)) : 1.0;
    const wageScale = leagueId ? getRegionalWageScale(leagueId, tier) : 1.0;

    const pool: Player[] = [];
    for (let i = 0; i < count; i++) {
        const position = positions[i % positions.length];
        // Mix of serviceable veterans, prime rotational squad players and a couple high-impact opportunities
        const ageBand = i % 5 === 0 ? 22 + (i % 4) : 26 + (i % 8);
        const rating = Math.min(82, Math.max(62, (tier === 'Top' ? 71 : tier === 'Mid' ? 67 : 63) + (i % 9) - 2));
        const potential = ageBand <= 24 ? Math.min(88, rating + 5 + (i % 4)) : rating;
        const nationality: PlayerNationality = i % 2 === 0
            ? homeCountry
            : FREE_AGENT_NATIONALITIES[i % FREE_AGENT_NATIONALITIES.length];

        const rawMillions = Math.max(0.25, Math.round((rating * rating * rating) / 8200) / 10);
        const value = Math.max(150_000, Math.round((rawMillions * 1_000_000 * regionFactor) / 50_000) * 50_000);
        const wage = Math.max(1_000, Math.round((value * 0.0024 * wageScale) / 500) * 500);

        pool.push({
            id: generatePlayerId(),
            name: generateNameByNationality(nationality),
            position,
            rating,
            potential,
            value,
            wage,
            morale: 'Normal',
            contractYears: 0,
            age: ageBand,
            nationality,
            isTransferListed: false,
            isUntouchable: false,
            preferredRole: rating >= 77 ? 'FirstTeam' : 'Rotation',
            condition: 94,
            isInjured: false,
            isSuspended: false,
            stats: { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 }
        });
    }

    return pool.sort((a, b) => b.rating - a.rating);
}

/**
 * Transitions expired contracts (`contractYears === 0`) after end-of-season aging.
 * - AI clubs renew ~65% of useful players or release expiring veterans/surplus into Free Agency.
 * - User squad & reserve players with `contractYears === 0` walk away cleanly as Free Agents
 *   (keeping a hard safety floor of 14 total players so the user club can never soft-lock).
 */
export function processSeasonContractExpirations(params: {
    allTeams: Team[];
    userTeamId: number;
    userReserve: Player[];
    existingFreeAgents: Player[];
    userLeagueId?: string;
    userTier?: Team['tier'];
}): {
    updatedTeams: Team[];
    updatedUserReserve: Player[];
    updatedFreeAgents: Player[];
    expiredUserPlayers: Player[];
    expiringNextYearUserPlayers: Player[];
    retiredFreeAgents: Player[];
} {
    const {
        allTeams,
        userTeamId,
        userReserve,
        existingFreeAgents,
        userLeagueId,
        userTier = 'Mid'
    } = params;

    const newlyReleased: Player[] = [];
    const expiredUserPlayers: Player[] = [];

    // 1. Age existing free agents cleanly and capture 37+ veterans for 1:1 rebirth
    const survivingFreeAgents: Player[] = [];
    const retiredFreeAgents: Player[] = [];
    for (const fa of existingFreeAgents) {
        const nextAge = (fa.age || 27) + 1;
        if (nextAge >= 37) {
            retiredFreeAgents.push(fa);
            continue;
        }
        const nextRating = nextAge >= 33 ? Math.max(52, fa.rating - 1) : fa.rating;
        const nextVal = Math.max(100_000, Math.round((fa.value * (nextAge >= 31 ? 0.75 : 0.92)) / 50_000) * 50_000);
        survivingFreeAgents.push({
            ...fa,
            age: nextAge,
            rating: nextRating,
            value: nextVal,
            contractYears: 0,
            isTransferListed: false,
            isUntouchable: false,
            condition: 100
        });
    }

    // 2. Process teams for contract renewals & Bosman exits
    const updatedTeams = allTeams.map(team => {
        if (team.id === userTeamId) {
            const retained: Player[] = [];
            const sortedByNeed = [...team.squad];
            // Never allow user club to drop below 14 players by sheer expiration to prevent match soft-lock
            const safetyFloor = 14;
            const nonExpired = sortedByNeed.filter(p => (p.contractYears || 0) > 0);
            const expired = sortedByNeed.filter(p => (p.contractYears || 0) <= 0);

            for (const p of nonExpired) retained.push(p);

            for (const p of expired) {
                if (retained.length < safetyFloor) {
                    retained.push({
                        ...p,
                        contractYears: 1,
                        morale: 'Descontento'
                    });
                } else {
                    const freeAgentCopy: Player = {
                        ...p,
                        contractYears: 0,
                        isTransferListed: false,
                        isUntouchable: false,
                        condition: 100
                    };
                    expiredUserPlayers.push(freeAgentCopy);
                    newlyReleased.push(freeAgentCopy);
                }
            }

            return {
                ...team,
                squad: retained
            };
        }

        // AI club: retain core or release expired if squad stays >= 18
        const aiRetained: Player[] = [];
        const aiReleased: Player[] = [];
        for (const p of team.squad) {
            if ((p.contractYears || 0) > 0) {
                aiRetained.push(p);
                continue;
            }
            const mustKeep = aiRetained.length < 18;
            const wantsRenewal = p.rating >= 68 && (p.age || 25) <= 33 && Math.random() < 0.65;
            if (mustKeep || wantsRenewal) {
                aiRetained.push({
                    ...p,
                    contractYears: 2 + Math.floor(Math.random() * 2),
                    wage: Math.round((p.wage * 1.08) / 500) * 500
                });
            } else {
                aiReleased.push({
                    ...p,
                    contractYears: 0,
                    isTransferListed: false,
                    isUntouchable: false,
                    condition: 100
                });
            }
        }

        // Guarantee minimum 18 AI players using ONLY this club's own expiring players
        while (aiRetained.length < 18 && aiReleased.length > 0) {
            const rescued = aiReleased.pop()!;
            aiRetained.push({ ...rescued, contractYears: 2 });
        }
        newlyReleased.push(...aiReleased);

        return {
            ...team,
            squad: aiRetained
        };
    });

    // 3. Process User Reserve expiring contracts
    const updatedUserReserve: Player[] = [];
    for (const rp of userReserve) {
        if ((rp.contractYears || 0) <= 0) {
            const freeAgentCopy: Player = {
                ...rp,
                contractYears: 0,
                isTransferListed: false,
                isUntouchable: false,
                condition: 100
            };
            expiredUserPlayers.push(freeAgentCopy);
            newlyReleased.push(freeAgentCopy);
        } else {
            updatedUserReserve.push(rp);
        }
    }

    // 4. Merge free agents, deduplicate IDs, ensure minimum vibrant market & cap pool size
    const seenIds = new Set<number>();
    for (const t of updatedTeams) {
        for (const p of t.squad) seenIds.add(p.id);
    }
    for (const p of updatedUserReserve) seenIds.add(p.id);

    const mergedPool: Player[] = [];
    for (const p of [...newlyReleased, ...survivingFreeAgents]) {
        if (seenIds.has(p.id)) continue;
        seenIds.add(p.id);
        mergedPool.push(p);
    }

    if (mergedPool.length < 18) {
        const refill = generateInitialFreeAgents(userLeagueId, userTier, 20 - mergedPool.length);
        for (const fa of refill) {
            if (!seenIds.has(fa.id)) {
                seenIds.add(fa.id);
                mergedPool.push(fa);
            }
        }
    }

    mergedPool.sort((a, b) => b.rating - a.rating);
    const updatedFreeAgents = mergedPool.slice(0, MAX_FREE_AGENTS_POOL);

    const updatedUserTeam = updatedTeams.find(t => t.id === userTeamId);
    const expiringNextYearUserPlayers = [
        ...(updatedUserTeam?.squad || []),
        ...updatedUserReserve
    ].filter(p => (p.contractYears || 0) === 1);

    return {
        updatedTeams,
        updatedUserReserve,
        updatedFreeAgents,
        expiredUserPlayers,
        expiringNextYearUserPlayers,
        retiredFreeAgents
    };
}
