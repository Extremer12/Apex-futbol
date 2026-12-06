import { Team, Player, SquadPower, CountryCode, PlayerNationality } from '../types';
import { generateYouthPlayer, generatePlayerId } from './simulation';
import { isTransferWindowOpen, normalizeMonetaryValue } from '../utils';
import { getRegionalFinancialScale, getRegionalWageScale } from './economy';
import {
    ensureSquadNationalities,
    generateNameByNationality,
    getLeagueCountryCode,
    getRegenDestinationCountries,
    resolvePlayerNationality
} from './nationalityService';
import { MAX_FIRST_TEAM_SIZE, MAX_RESERVE_SIZE } from './squadRules';

export { isTransferWindowOpen };

export interface NotableTransferRecord {
    playerName: string;
    fromTeam: string;
    toTeam: string;
    fee: number;
    rating: number;
    position?: string;
    season?: number;
}

/**
 * Calculates a team's actual competitive strength from its squad members.
 * Weights Starting XI (top players for each positional line) at 80% and bench depth at 20%.
 */
export function calculateSquadPower(team: Team): SquadPower {
    if (!team.squad || team.squad.length === 0) {
        const fallback = team.tier === 'Top' ? 80 : team.tier === 'Mid' ? 73 : 66;
        return { overall: fallback, attack: fallback, midfield: fallback, defense: fallback };
    }

    // Separate by position and sort each group by rating descending
    const gks = team.squad.filter(p => p.position === 'POR').sort((a, b) => b.rating - a.rating);
    const defs = team.squad.filter(p => p.position === 'DEF').sort((a, b) => b.rating - a.rating);
    const mids = team.squad.filter(p => p.position === 'CEN').sort((a, b) => b.rating - a.rating);
    const fwds = team.squad.filter(p => p.position === 'DEL').sort((a, b) => b.rating - a.rating);

    // Pick top Starting XI components: 1 GK, top 4 DEF, top 3-4 CEN, top 2-3 DEL
    const topGk = gks.slice(0, 1);
    const topDefs = defs.slice(0, 4);
    const topMids = mids.slice(0, 4);
    const topFwds = fwds.slice(0, 2);

    // Defense line power: average of top defenders + goalkeeper
    const defPool = [...topDefs, ...topGk];
    const defense = defPool.length > 0
        ? Math.round(defPool.reduce((acc, p) => acc + p.rating, 0) / defPool.length)
        : Math.round(team.squad.slice(0, 5).reduce((acc, p) => acc + p.rating, 0) / Math.min(5, team.squad.length));

    // Midfield line power
    const midfield = topMids.length > 0
        ? Math.round(topMids.reduce((acc, p) => acc + p.rating, 0) / topMids.length)
        : Math.round(team.squad.slice(0, 4).reduce((acc, p) => acc + p.rating, 0) / Math.min(4, team.squad.length));

    // Attack line power: top forwards + highest rated attacking midfielder if available
    const attPool = [...topFwds];
    if (topMids.length > 0) attPool.push(topMids[0]);
    const attack = attPool.length > 0
        ? Math.round(attPool.reduce((acc, p) => acc + p.rating, 0) / attPool.length)
        : Math.round(team.squad.slice(0, 3).reduce((acc, p) => acc + p.rating, 0) / Math.min(3, team.squad.length));

    // Overall Starting XI (11 players)
    const startingXI = [...topGk, ...topDefs, ...topMids, ...topFwds];
    const xiRating = startingXI.length > 0
        ? startingXI.reduce((acc, p) => acc + p.rating, 0) / startingXI.length
        : 70;

    // Remaining bench players (up to 7 subs)
    const usedIds = new Set(startingXI.map(p => p.id));
    const bench = team.squad.filter(p => !usedIds.has(p.id)).sort((a, b) => b.rating - a.rating).slice(0, 7);
    const benchRating = bench.length > 0
        ? bench.reduce((acc, p) => acc + p.rating, 0) / bench.length
        : xiRating - 4;

    const overall = Math.round((xiRating * 0.8) + (benchRating * 0.2));

    return {
        overall: Math.max(45, Math.min(99, overall)),
        attack: Math.max(45, Math.min(99, attack)),
        midfield: Math.max(45, Math.min(99, midfield)),
        defense: Math.max(45, Math.min(99, defense))
    };
}

/**
 * Realistic player aging, progression, and retirement curve.
 * Youngsters grow towards potential; prime players consolidate; veterans experience gradual, then accelerated decline.
 */
export function processPlayerAgingAndProgression(player: Player): {
    updatedPlayer: Player;
    retired: boolean;
} {
    const age = (player.age || 24) + 1;
    let rating = player.rating;
    let value = normalizeMonetaryValue(player.value, 300_000);
    const potential = player.potential || Math.min(99, rating + (age <= 21 ? 8 : age <= 25 ? 4 : 1));

    let retired = false;

    if (age <= 21) {
        // High Youth Growth: +1 to +4 OVR per year (bounded by potential)
        const growth = Math.floor(Math.random() * 4) + 1;
        rating = Math.min(potential, rating + growth);
        value = Math.max(150_000, Math.round((value * 1.35 + 250_000) / 50_000) * 50_000);
    } else if (age <= 25) {
        // Developing Prime: +1 to +2 OVR per year towards potential
        if (rating < potential) {
            const growth = Math.floor(Math.random() * 2) + 1;
            rating = Math.min(potential, rating + growth);
        }
        value = Math.max(150_000, Math.round((value * 1.15 + 150_000) / 50_000) * 50_000);
    } else if (age <= 29) {
        // Absolute Peak / Prime: stability, +/- 1 fluctuation
        const delta = Math.floor(Math.random() * 3) - 1; // -1, 0, or +1
        rating = Math.max(50, Math.min(potential, rating + delta));
    } else if (age <= 32) {
        // Early Veteran: slight plateau/minor decline (-0 to -1 OVR)
        const decline = Math.random() < 0.65 ? 1 : 0;
        rating = Math.max(45, rating - decline);
        value = Math.max(150_000, Math.round((value * 0.80) / 50_000) * 50_000);
    } else if (age <= 35) {
        // Veteran Decline: -1 to -3 OVR per year, lower market value
        const decline = Math.floor(Math.random() * 3) + 1;
        rating = Math.max(40, rating - decline);
        value = Math.max(100_000, Math.round((value * 0.60) / 50_000) * 50_000);

        // Retirement chance starts (10% at 33, 20% at 34, 30% at 35)
        const retireProb = age === 33 ? 0.10 : age === 34 ? 0.20 : 0.30;
        if (Math.random() < retireProb) {
            retired = true;
        }
    } else {
        // Elder Decline (36+): -2 to -5 OVR per year, high retirement rate
        const decline = Math.floor(Math.random() * 4) + 2;
        rating = Math.max(38, rating - decline);
        value = Math.max(100_000, Math.round((value * 0.40) / 50_000) * 50_000);

        // Escalating retirement chance
        const retireProb = age === 36 ? 0.45 : age === 37 ? 0.65 : age === 38 ? 0.85 : 0.98;
        if (Math.random() < retireProb || rating < 68) {
            retired = true;
        }
    }

    const updatedPlayer: Player = {
        ...player,
        age,
        rating,
        potential,
        value,
        contractYears: Math.max(0, player.contractYears - 1),
        condition: 100,
        isInjured: false,
        isSuspended: false,
        injuryWeeksRemaining: 0,
        suspensionWeeksRemaining: 0,
        stats: player.stats ? { ...player.stats } : { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 }
    };

    return { updatedPlayer, retired };
}

/**
 * Creates a 1:1 "Regen" for a retiring veteran or star.
 * Preserves position and nationality so the global ecosystem renews in a closed loop
 * and places youth talent in clubs matching their national football culture.
 */
export function generateRegenPlayer(
    retiredPlayer: Player,
    teamTier: Team['tier'] = 'Mid',
    fallbackNationality: PlayerNationality = 'ARG',
    leagueId?: string
): Player {
    const positions: Player['position'][] = ['POR', 'DEF', 'CEN', 'DEL'];
    const position = positions.includes(retiredPlayer.position)
        ? retiredPlayer.position
        : positions[Math.floor(Math.random() * positions.length)];

    const nationality: PlayerNationality = retiredPlayer.nationality || fallbackNationality;

    // Initial rating is modest (60-73), so they must develop over seasons
    const baseInitial = teamTier === 'Top' ? 67 : teamTier === 'Mid' ? 63 : 59;
    const rating = Math.max(55, Math.min(73, baseInitial + Math.floor(Math.random() * 9) - 4));

    // Potential is proportional to the retired player's legacy (up to 88-94 for superstars)
    const retiredLegacy = retiredPlayer.potential || (retiredPlayer.rating + 10);
    const potential = Math.max(rating + 8, Math.min(94, Math.round(retiredLegacy * 0.95 + (Math.random() * 6 - 3))));

    const age = 17 + Math.floor(Math.random() * 3); // 17, 18, or 19
    const rawMillions = Math.max(0.3, Math.round((rating * rating * rating) / 7500) / 10);
    const regionFactor = leagueId ? Math.max(0.30, getRegionalFinancialScale(leagueId)) : 1.0;
    const value = Math.max(150_000, Math.round((rawMillions * 1_000_000 * regionFactor) / 50_000) * 50_000);
    const wageScale = leagueId ? getRegionalWageScale(leagueId, teamTier) : 1.0;
    const wage = Math.max(1_000, Math.round(((value * 0.0028 * wageScale) + 400) / 500) * 500);

    return {
        id: generatePlayerId(),
        name: generateNameByNationality(nationality),
        position,
        rating,
        potential,
        value,
        wage,
        morale: 'Contento',
        contractYears: 3 + Math.floor(Math.random() * 2), // 3-4 years
        age,
        nationality,
        isAcademyProduct: true,
        isTransferListed: false,
        condition: 100,
        isInjured: false,
        isSuspended: false,
        stats: { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 }
    };
}

export interface NotableTransferRecord {
    playerName: string;
    fromTeam: string;
    toTeam: string;
    fee: number;
    rating: number;
}

/**
 * Simulates active transfers between AI clubs:
 * Top clubs buy rising stars; lower/mid clubs cash in and reinvest; clubs balance deficits.
 * User's squad is completely protected from unapproved sales.
 */
export function simulateAITransferWindow(
    allTeams: Team[],
    userTeamId: number,
    transfersCount?: number,
    season?: number
): {
    updatedTeams: Team[];
    notableTransfers: NotableTransferRecord[];
} {
    const teamsCopy = allTeams.map(t => ({
        ...t,
        squad: [...t.squad]
    }));

    const notableTransfers: NotableTransferRecord[] = [];
    const aiTeams = teamsCopy.filter(t => t.id !== userTeamId);

    if (aiTeams.length < 2) return { updatedTeams: teamsCopy, notableTransfers };

    // Conduct transfers across AI clubs (default 18-28 for full window, or custom count e.g. 4-7 weekly)
    const targetTransfers = transfersCount !== undefined
        ? transfersCount
        : (18 + Math.floor(Math.random() * 11));

    for (let i = 0; i < targetTransfers; i++) {
        // Dedicate ~35% of window operations to blockbuster / marquee deals between Top & selling clubs
        const isMarqueeSlot = i % 3 === 0;

        let potentialBuyers = aiTeams.filter(t => {
            const budget = normalizeMonetaryValue(t.budget, 0);
            if (isMarqueeSlot) {
                return t.tier === 'Top' && budget >= 25_000_000 && t.squad.length <= 29;
            }
            const minReq = Math.max(600_000, Math.round(2_500_000 * getRegionalFinancialScale(t.leagueId)));
            return budget >= minReq && t.squad.length <= 28;
        });

        if (potentialBuyers.length === 0 && isMarqueeSlot) {
            potentialBuyers = aiTeams.filter(t => {
                const minReq = Math.max(600_000, Math.round(2_500_000 * getRegionalFinancialScale(t.leagueId)));
                return normalizeMonetaryValue(t.budget, 0) >= minReq && t.squad.length <= 28;
            });
        }
        if (potentialBuyers.length === 0) break;

        const buyer = potentialBuyers[Math.floor(Math.random() * potentialBuyers.length)];
        const buyerBudget = normalizeMonetaryValue(buyer.budget, 0);

        // Find positions buyer might need
        const posCounts = {
            POR: buyer.squad.filter(p => p.position === 'POR').length,
            DEF: buyer.squad.filter(p => p.position === 'DEF').length,
            CEN: buyer.squad.filter(p => p.position === 'CEN').length,
            DEL: buyer.squad.filter(p => p.position === 'DEL').length,
        };

        const targetPos: Player['position'] = isMarqueeSlot
            ? (['DEL', 'CEN', 'DEF'] as Player['position'][])[Math.floor(Math.random() * 3)]
            : (posCounts.POR < 2 ? 'POR' :
                posCounts.DEL < 4 ? 'DEL' :
                    posCounts.DEF < 6 ? 'DEF' :
                        posCounts.CEN < 6 ? 'CEN' :
                            (['DEF', 'CEN', 'DEL'] as Player['position'][])[Math.floor(Math.random() * 3)]);

        const maxOfferCap = isMarqueeSlot ? buyerBudget * 0.92 : buyerBudget * 0.80;

        // Safe floor >= 17 unlocks Benfica/Ajax/Feyenoord/Chelsea/PSG while protecting 16-player clubs
        const isEligibleCandidate = (p: Player, seller: Team): boolean => {
            if (p.position !== targetPos) return false;
            if (p.position === 'POR' && seller.squad.filter(x => x.position === 'POR').length <= 2) return false;
            const age = p.age || 25;
            const val = normalizeMonetaryValue(p.value, 250_000);
            if (val > maxOfferCap) return false;
            if (isMarqueeSlot) {
                const isEliteStar = p.rating >= 79 && age <= 28;
                const isWonderkid = p.rating >= 75 && age <= 22;
                return isEliteStar || isWonderkid;
            }
            return p.rating >= 69 && age <= 30;
        };

        let sellers = aiTeams.filter(t =>
            t.id !== buyer.id &&
            t.squad.length >= 17 &&
            t.squad.some(p => isEligibleCandidate(p, t))
        );

        if (sellers.length === 0 && isMarqueeSlot) {
            sellers = aiTeams.filter(t =>
                t.id !== buyer.id &&
                t.squad.length >= 17 &&
                t.squad.some(p =>
                    p.position === targetPos &&
                    p.rating >= 74 &&
                    (p.age || 25) <= 29 &&
                    normalizeMonetaryValue(p.value, 250_000) <= buyerBudget * 0.85
                )
            );
        }

        if (sellers.length === 0) continue;

        const seller = sellers[Math.floor(Math.random() * sellers.length)];

        let candidates = seller.squad.filter(p => isEligibleCandidate(p, seller));
        if (candidates.length === 0 && isMarqueeSlot) {
            candidates = seller.squad.filter(p =>
                p.position === targetPos &&
                p.rating >= 74 &&
                (p.age || 25) <= 29 &&
                normalizeMonetaryValue(p.value, 250_000) <= buyerBudget * 0.85
            );
        }

        if (candidates.length === 0) continue;

        // Choose marquee target by market value / rating; standard deals pick top position fits
        candidates.sort((a, b) =>
            isMarqueeSlot
                ? (normalizeMonetaryValue(b.value, 250_000) - normalizeMonetaryValue(a.value, 250_000) || b.rating - a.rating)
                : (b.rating - a.rating)
        );
        const playerToBuy = candidates[Math.floor(Math.random() * Math.min(2, candidates.length))];

        // Transfer fee calculation in normalized EUR integers: market value + competitive premium
        const normalizedVal = normalizeMonetaryValue(playerToBuy.value, 250_000);
        const premium = isMarqueeSlot ? (1.15 + Math.random() * 0.35) : (1.05 + Math.random() * 0.25);
        const rawFee = Math.round((normalizedVal * premium) / 50_000) * 50_000;
        const fee = Math.min(buyerBudget, Math.max(normalizedVal, rawFee));

        if (buyerBudget < fee) continue;

        // Execute transfer
        const buyerMinFloor = Math.max(250_000, Math.round(500_000 * getRegionalFinancialScale(buyer.leagueId)));
        buyer.budget = Math.max(buyerMinFloor, buyerBudget - fee);
        buyer.transferBudget = Math.max(0, normalizeMonetaryValue(buyer.transferBudget, buyerBudget) - fee);
        const sellerBudget = normalizeMonetaryValue(seller.budget, 0);
        seller.budget = sellerBudget + fee;
        seller.transferBudget = normalizeMonetaryValue(seller.transferBudget, 0) + Math.round(fee * 0.75);

        // Move player
        seller.squad = seller.squad.filter(p => p.id !== playerToBuy.id);
        const playerInNewClub: Player = {
            ...playerToBuy,
            value: normalizedVal,
            contractYears: 3 + Math.floor(Math.random() * 2),
            morale: 'Contento',
            isTransferListed: false
        };
        buyer.squad.push(playerInNewClub);

        // Recalculate squad power for both clubs
        buyer.squadPower = calculateSquadPower(buyer);
        seller.squadPower = calculateSquadPower(seller);

        // Record significant & blockbuster transfers for news and world records
        if (playerToBuy.rating >= 76 || fee >= 4_000_000) {
            notableTransfers.push({
                playerName: playerToBuy.name,
                fromTeam: seller.name,
                toTeam: buyer.name,
                fee,
                rating: playerToBuy.rating,
                position: playerToBuy.position,
                season
            });
        }
    }

    return { updatedTeams: teamsCopy, notableTransfers };
}

/**
 * Executes a weekly mini-round of AI transfers during an open transfer window.
 */
export function simulateWeeklyAITransfers(
    allTeams: Team[],
    userTeamId: number,
    count: number = 4 + Math.floor(Math.random() * 4),
    season?: number
): {
    updatedTeams: Team[];
    notableTransfers: NotableTransferRecord[];
} {
    return simulateAITransferWindow(allTeams, userTeamId, count, season);
}

/**
 * Master multi-season progression handler.
 * Executed at season end to refresh player ages across both first teams and user reserve,
 * process retirements, spawn 1:1 national regens into clubs matching their nationality
 * (closed-loop population without bloat), execute AI transfers, and recalculate squad powers.
 */
export function processFullSeasonSquadProgression(
    allTeams: Team[],
    userTeamId: number,
    userReserve: Player[] = []
): {
    updatedTeams: Team[];
    updatedUserReserve: Player[];
    retiredLegends: { name: string; formerClub: string; teamName: string; rating: number; age: number; nationality?: PlayerNationality }[];
    notableTransfers: NotableTransferRecord[];
    regensCount: number;
} {
    const retiredLegends: { name: string; formerClub: string; teamName: string; rating: number; age: number; nationality?: PlayerNationality }[] = [];
    const regensPool: { regen: Player; sourceTeamId: number }[] = [];
    let regensCount = 0;

    // 1. Process aging, growth, decline and retirements across ALL teams
    const teamsAfterAging = allTeams.map(team => {
        const homeCountry = getLeagueCountryCode(team.leagueId);
        const squadWithNats = ensureSquadNationalities(team.squad, team.leagueId);
        const remainingSquad: Player[] = [];

        for (const player of squadWithNats) {
            const { updatedPlayer, retired } = processPlayerAgingAndProgression(player);
            if (retired) {
                const nat = resolvePlayerNationality(player, team.leagueId);
                if (player.rating >= 76) {
                    retiredLegends.push({
                        name: player.name,
                        formerClub: team.name,
                        teamName: team.name,
                        rating: player.rating,
                        age: player.age || 36,
                        nationality: nat
                    });
                }
                // 1:1 Closed-loop Rebirth: every retiring player births 1 youth regen of matching nationality
                const regen = generateRegenPlayer({ ...player, nationality: nat }, team.tier, homeCountry, team.leagueId);
                regensPool.push({ regen, sourceTeamId: team.id });
                regensCount++;
            } else {
                remainingSquad.push(updatedPlayer);
            }
        }

        return {
            ...team,
            squad: remainingSquad
        };
    });

    // 1b. Also age and develop players in User's Reserve/Cantera
    const userTeamRef = teamsAfterAging.find(t => t.id === userTeamId);
    const userHomeCountry = getLeagueCountryCode(userTeamRef?.leagueId);
    const updatedUserReserve: Player[] = [];

    for (const rPlayer of ensureSquadNationalities(userReserve, userTeamRef?.leagueId)) {
        const { updatedPlayer, retired } = processPlayerAgingAndProgression(rPlayer);
        if (retired) {
            const nat = resolvePlayerNationality(rPlayer, userTeamRef?.leagueId);
            const regen = generateRegenPlayer({ ...rPlayer, nationality: nat }, userTeamRef?.tier || 'Mid', userHomeCountry, userTeamRef?.leagueId);
            regensPool.push({ regen, sourceTeamId: userTeamId });
            regensCount++;
        } else {
            updatedUserReserve.push(updatedPlayer);
        }
    }

    // 2. Route 1:1 Regens to clubs matching their nationality without overflowing any squad
    const teamsByCountry = new Map<CountryCode, Team[]>();
    for (const team of teamsAfterAging) {
        const c = getLeagueCountryCode(team.leagueId);
        const list = teamsByCountry.get(c) || [];
        list.push(team);
        teamsByCountry.set(c, list);
    }

    for (const { regen, sourceTeamId } of regensPool) {
        const nat = regen.nationality || 'ARG';
        const candidateCountries = getRegenDestinationCountries(nat);

        // If user's club is from the regen's country and Reserve has room, prioritize routing some domestic regens to user academy
        const userInCountry = candidateCountries.includes(userHomeCountry);
        const userFirstTeamFull = (userTeamRef?.squad.length || 0) >= MAX_FIRST_TEAM_SIZE;
        const userReserveHasRoom = updatedUserReserve.length < MAX_RESERVE_SIZE;

        if (userInCountry && userReserveHasRoom && !(userFirstTeamFull && !userReserveHasRoom)) {
            const isFromUserClub = sourceTeamId === userTeamId;
            if (isFromUserClub || Math.random() < 0.20) {
                updatedUserReserve.push(regen);
                continue;
            }
        }

        // Gather AI clubs matching the nationality country (prefer clubs below 28 players, max 31)
        let matchingClubs: Team[] = [];
        for (const c of candidateCountries) {
            const cTeams = teamsByCountry.get(c) || [];
            matchingClubs.push(...cTeams.filter(t => t.id !== userTeamId && t.squad.length < MAX_FIRST_TEAM_SIZE));
        }

        if (matchingClubs.length === 0) {
            matchingClubs = teamsAfterAging.filter(t => t.id !== userTeamId && t.squad.length < MAX_FIRST_TEAM_SIZE);
        }

        if (matchingClubs.length > 0) {
            // Sort by smallest squad first to keep league squads naturally balanced
            matchingClubs.sort((a, b) => a.squad.length - b.squad.length);
            const topBucketSize = Math.min(matchingClubs.length, 6);
            const destClub = matchingClubs[Math.floor(Math.random() * topBucketSize)];
            destClub.squad.push(regen);
        }
    }

    // 3. Safety floor for AI clubs only (minimum 18 players so every club can field an XI)
    for (const team of teamsAfterAging) {
        const isUserTeam = team.id === userTeamId;
        const homeCountry = getLeagueCountryCode(team.leagueId);
        if (!isUserTeam) {
            const youthCoach = team.clubStaff?.youthCoach;
            const youthBonus = youthCoach ? Math.max(0, Math.min(12, Math.round(((youthCoach.power - 50) / 50) * 10))) : 0;
            while (team.squad.length < 18) {
                team.squad.push(generateYouthPlayer(team.tier, youthBonus, homeCountry, team.leagueId));
            }
            if (team.squad.length > MAX_FIRST_TEAM_SIZE) {
                team.squad.sort((a, b) => b.rating - a.rating);
                team.squad = team.squad.slice(0, MAX_FIRST_TEAM_SIZE);
            }
        }
    }

    // 4. Simulate AI-to-AI transfer market
    const { updatedTeams: teamsAfterTransfers, notableTransfers } = simulateAITransferWindow(teamsAfterAging, userTeamId);

    // 5. Recalculate dynamic squad power for every club
    const finalTeams = teamsAfterTransfers.map(team => ({
        ...team,
        squadPower: calculateSquadPower(team)
    }));

    return {
        updatedTeams: finalTeams,
        updatedUserReserve,
        retiredLegends,
        notableTransfers,
        regensCount
    };
}
