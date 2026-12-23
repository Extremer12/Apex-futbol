import { Team, Player, SquadPower, CountryCode, PlayerNationality, LeagueTableRow } from '../types';
import { generateYouthPlayer, generatePlayerId, isSecondDivisionLeague } from './simulation';
import { isTransferWindowOpen, normalizeMonetaryValue } from '../utils';
import { getBaseWeeklyIncome, getRegionalFinancialScale, getRegionalWageScale } from './economy';
import { calculateIntrinsicPlayerValue } from './marketValuation';
import { processSeasonLoans } from './loanService';
import {
    ensureSquadNationalities,
    generateNameByNationality,
    getClubCountryCode,
    getLeagueCountryCode,
    getRegenDestinationCountries,
    resolvePlayerNationality
} from './nationalityService';
import { evolvePlayerSeason, PlayerProgressionContext } from './playerProgressionEngine';
import { MAX_FIRST_TEAM_SIZE, MAX_RESERVE_SIZE } from './squadRules';

export { isTransferWindowOpen };

export interface NotableTransferRecord {
    playerId?: number;
    playerName: string;
    playerPhoto?: string;
    fromTeamId?: number;
    fromTeam: string;
    toTeamId?: number;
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
/**
 * Evolves a player's age, OVR, market value and dynamic potential across one season
 * based on minutes played, positional output, staff, facilities and morale.
 */
export function processPlayerAgingAndProgression(
    player: Player,
    context?: PlayerProgressionContext
): {
    updatedPlayer: Player;
    retired: boolean;
} {
    return evolvePlayerSeason(player, context);
}

/**
 * Creates a 1:1 Reborn ("Renacido") or Academy regen for a retiring player.
 * Preserves position, nationality, historical peak OVR potential, and for catalog/reborn players
 * carries forward their real name, portrait reference, and rebirth counter (`rebornCount`).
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

    // Historical career maximum OVR (never diluted by late-30s physical decline)
    const prevMaxOvr = Math.max(
        retiredPlayer.peakRating ?? 0,
        retiredPlayer.rating,
        retiredPlayer.potential ?? 0
    );

    const rawName = (retiredPlayer.name || '').trim();
    const isAbbreviated = /^[A-ZÁÉÍÓÚÑÜ]\.\s+/.test(rawName);
    const isAuthenticReborn =
        !retiredPlayer.isAcademyProduct &&
        Boolean(rawName) &&
        !isAbbreviated &&
        ((retiredPlayer.id > 0 && retiredPlayer.id < 1_000_000_000) ||
            (retiredPlayer.rebornCount ?? 0) > 0 ||
            Boolean(retiredPlayer.originalPlayerId));

    // Initial rating starts modest (55-70) scaled by previous legacy so Reborns earn minutes
    const rawStart = prevMaxOvr >= 88 ? 67 : prevMaxOvr >= 82 ? 64 : prevMaxOvr >= 76 ? 61 : 58;
    const tierAdj = teamTier === 'Top' ? 1 : teamTier === 'Lower' ? -1 : 0;
    const startVariance = Math.floor(Math.random() * 5) - 2;
    const maxStart = retiredPlayer.rating > 58 ? Math.min(70, retiredPlayer.rating - 1) : 57;
    const rating = Math.max(55, Math.min(maxStart, rawStart + tierAdj + startVariance));

    // Potential reflects previous maximum OVR (+/-2 natural variance)
    const tierCap = teamTier === 'Top' ? 94 : teamTier === 'Mid' ? 90 : 86;
    const potCap = Math.max(tierCap, Math.min(94, prevMaxOvr));
    const potVariance = Math.floor(Math.random() * 5) - 2;
    const rawPot = Math.max(72, prevMaxOvr + potVariance);
    const potential = Math.max(rating + 6, Math.min(potCap, rawPot));

    const age = 17 + Math.floor(Math.random() * 3); // 17, 18, or 19
    const value = calculateIntrinsicPlayerValue(
        { rating, potential, age, position, contractYears: 4, value: 300_000 },
        { leagueId, teamTier, contractYears: 4 }
    );
    const wageScale = leagueId ? getRegionalWageScale(leagueId, teamTier) : 1.0;
    const wage = Math.max(1_000, Math.round(((value * 0.0028 * wageScale) + 400) / 500) * 500);

    return {
        id: generatePlayerId(),
        name: isAuthenticReborn ? rawName : generateNameByNationality(nationality),
        position,
        rating,
        potential,
        peakRating: rating,
        value,
        wage,
        morale: 'Contento',
        contractYears: 3 + Math.floor(Math.random() * 2), // 3-4 years
        age,
        nationality,
        isAcademyProduct: !isAuthenticReborn,
        ...(isAuthenticReborn ? {
            rebornCount: (retiredPlayer.rebornCount || 0) + 1,
            previousPeakRating: prevMaxOvr,
            originalPlayerId: retiredPlayer.originalPlayerId
                ?? (retiredPlayer.id > 0 && retiredPlayer.id < 1_000_000_000 ? retiredPlayer.id : undefined),
            ...(retiredPlayer.photo ? { photo: retiredPlayer.photo } : {}),
        } : {}),
        isTransferListed: false,
        isUntouchable: false,
        condition: 100,
        isInjured: false,
        isSuspended: false,
        stats: { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 }
    };
}

/**
 * Replenishes annual budgets for AI clubs based on league broadcast rights, tier & final table standing
 * so AI teams remain competitive buyers across 10+ seasons without deadlocking or hoarding billions.
 */
export function replenishAIClubBudgets(
    teams: Team[],
    userTeamId: number,
    standingsMap?: Map<number, { position: number; total: number }>
): Team[] {
    return teams.map(team => {
        if (team.id === userTeamId) return team;

        const isSecondDiv = isSecondDivisionLeague(team.leagueId);
        const weeklyBase = getBaseWeeklyIncome(team.leagueId || '') * (isSecondDiv ? 0.38 : 1.0);
        const tierMult = team.tier === 'Top' ? (isSecondDiv ? 1.05 : 1.45) : team.tier === 'Mid' ? 0.85 : 0.48;
        const standing = standingsMap?.get(team.id);
        const prizeMult = standing
            ? (standing.position === 1 ? 1.42 : standing.position <= 4 ? 1.20 : 1.0)
            : 1.0;

        const annualPool = Math.round(weeklyBase * 18 * tierMult * prizeMult);
        const minFloor = Math.max(400_000, Math.round(weeklyBase * 3.5));
        const maxCap = Math.round(weeklyBase * (team.tier === 'Top' ? 120 : team.tier === 'Mid' ? 75 : 42));

        const curBudget = normalizeMonetaryValue(team.budget, minFloor);
        const nextBudget = Math.min(maxCap, Math.max(minFloor, Math.round(curBudget * 0.65 + annualPool)));
        const nextTransferBudget = Math.min(
            Math.round(nextBudget * 0.65),
            Math.max(Math.round(minFloor * 0.45), Math.round(annualPool * 0.62))
        );

        return {
            ...team,
            budget: nextBudget,
            transferBudget: nextTransferBudget,
        };
    });
}

export interface NotableTransferRecord {
    playerId?: number;
    playerName: string;
    playerPhoto?: string;
    fromTeamId?: number;
    fromTeam: string;
    toTeamId?: number;
    toTeam: string;
    fee: number;
    rating: number;
    position?: string;
    season?: number;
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

    // Targeted Rival Response: Top AI contenders in the user's league reinforce their weakest line
    if (transfersCount === undefined) {
        const userClub = teamsCopy.find(t => t.id === userTeamId);
        if (userClub) {
            const leagueRivals = aiTeams
                .filter(t => t.leagueId === userClub.leagueId && normalizeMonetaryValue(t.budget, 0) >= 3_000_000 && t.squad.length <= 29)
                .sort((a, b) => ((b.squadPower?.overall || 70) + normalizeMonetaryValue(b.budget, 0) / 10_000_000) - ((a.squadPower?.overall || 70) + normalizeMonetaryValue(a.budget, 0) / 10_000_000))
                .slice(0, 4);

            for (const rival of leagueRivals) {
                const rivalBudget = normalizeMonetaryValue(rival.budget, 0);
                const rivalSpend = Math.min(rivalBudget, Math.max(normalizeMonetaryValue(rival.transferBudget, rivalBudget), Math.round(rivalBudget * 0.65)));
                const lineRatings: Array<{ pos: Player['position']; avg: number }> = (['POR', 'DEF', 'CEN', 'DEL'] as const).map(pos => {
                    const best = rival.squad.filter(p => p.position === pos).sort((a, b) => b.rating - a.rating).slice(0, pos === 'POR' ? 1 : 2);
                    const avg = best.length > 0 ? best.reduce((s, p) => s + p.rating, 0) / best.length : 60;
                    return { pos, avg };
                }).sort((a, b) => a.avg - b.avg);

                const weakPos = lineRatings[0].pos;
                const weakAvg = lineRatings[0].avg;
                const cap = Math.round(rivalSpend * 0.65);

                const rivalSellers = aiTeams.filter(t =>
                    t.id !== rival.id &&
                    t.leagueId !== userClub.leagueId &&
                    t.squad.length >= 18 &&
                    t.squad.some(p => !p.loan && p.position === weakPos && p.rating >= Math.max(72, Math.round(weakAvg + 1)) && (p.age || 25) <= 29 && normalizeMonetaryValue(p.value, 250_000) <= cap)
                );
                if (rivalSellers.length === 0) continue;

                const seller = rivalSellers[Math.floor(Math.random() * rivalSellers.length)];
                const targets = seller.squad
                    .filter(p => !p.loan && p.position === weakPos && p.rating >= Math.max(72, Math.round(weakAvg + 1)) && (p.age || 25) <= 29 && normalizeMonetaryValue(p.value, 250_000) <= cap)
                    .sort((a, b) => b.rating - a.rating);
                const target = targets[0];
                if (!target) continue;

                const fee = Math.min(rivalBudget, cap, Math.max(250_000, Math.round(normalizeMonetaryValue(target.value, 500_000) * 1.05)));
                rival.budget = Math.max(250_000, rivalBudget - fee);
                rival.transferBudget = Math.max(0, normalizeMonetaryValue(rival.transferBudget, rivalBudget) - fee);
                seller.budget = normalizeMonetaryValue(seller.budget, 0) + fee;
                seller.squad = seller.squad.filter(p => p.id !== target.id);
                rival.squad.push({
                    ...target,
                    contractYears: 4,
                    morale: 'Contento',
                    isTransferListed: false,
                });
                rival.squadPower = calculateSquadPower(rival);
                seller.squadPower = calculateSquadPower(seller);

                if (target.rating >= 75 || fee >= 3_000_000) {
                    notableTransfers.push({
                        playerId: target.id,
                        playerName: target.name,
                        playerPhoto: target.photo,
                        fromTeamId: seller.id,
                        fromTeam: seller.name,
                        toTeamId: rival.id,
                        toTeam: rival.name,
                        fee,
                        rating: target.rating,
                        position: target.position,
                        season
                    });
                }
            }
        }
    }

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
                return t.tier === 'Top' && !isSecondDivisionLeague(t.leagueId) && budget >= 25_000_000 && t.squad.length <= 29;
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
        const buyerTransferBudget = normalizeMonetaryValue(buyer.transferBudget, buyerBudget);
        const availableSpend = Math.min(buyerBudget, Math.max(buyerTransferBudget, Math.round(buyerBudget * 0.60)));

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

        const maxOfferCap = Math.round(availableSpend * (isMarqueeSlot ? 0.66 : 0.50));

        // Safe floor >= 17 unlocks Benfica/Ajax/Feyenoord/Chelsea/PSG while protecting 16-player clubs
        const isEligibleCandidate = (p: Player, seller: Team): boolean => {
            if (p.loan) return false;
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
                    normalizeMonetaryValue(p.value, 250_000) <= Math.round(availableSpend * 0.55)
                )
            );
        }

        if (sellers.length === 0) continue;

        const seller = sellers[Math.floor(Math.random() * sellers.length)];

        let candidates = seller.squad.filter(p => isEligibleCandidate(p, seller));
        if (candidates.length === 0 && isMarqueeSlot) {
            candidates = seller.squad.filter(p =>
                !p.loan &&
                p.position === targetPos &&
                p.rating >= 74 &&
                (p.age || 25) <= 29 &&
                normalizeMonetaryValue(p.value, 250_000) <= Math.round(availableSpend * 0.55)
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

        // Audited transfer fee based on:
        // 1) Age, Potential, Contract, Recent Performance & League Scale (calculateIntrinsicPlayerValue)
        // 2) Buyer competition (number of other wealthy clubs able to bid for this profile)
        // 3) Seller contract leverage
        // 4) Buyer's real single-deal financial capacity
        const contractYears = playerToBuy.contractYears ?? 3;
        const age = playerToBuy.age || 25;
        const potential = Math.max(playerToBuy.rating, playerToBuy.potential ?? playerToBuy.rating);
        const intrinsicVal = calculateIntrinsicPlayerValue(
            { ...playerToBuy, contractYears },
            { leagueId: seller.leagueId, teamTier: seller.tier, contractYears }
        );

        const rivalDemandCount = aiTeams.filter(t =>
            t.id !== buyer.id &&
            t.id !== seller.id &&
            !isSecondDivisionLeague(t.leagueId) &&
            t.tier === 'Top' &&
            normalizeMonetaryValue(t.budget, 0) >= intrinsicVal * 1.4
        ).length;

        const isEliteMarketTarget =
            (playerToBuy.rating >= 84 && age <= 27) ||
            (potential >= 87 && age <= 22);

        const demandMult = !isEliteMarketTarget
            ? (rivalDemandCount >= 3 ? 1.05 : 1.00)
            : rivalDemandCount >= 4
                ? 1.16
                : rivalDemandCount >= 2
                    ? 1.09
                    : 1.02;

        const sellerLeverage = contractYears <= 1
            ? 0.88
            : (seller.tier === 'Top' && playerToBuy.rating >= 82 && contractYears >= 3)
                ? 1.12
                : contractYears >= 4
                    ? 1.06
                    : 1.00;

        const isGenerationalDeal =
            ((playerToBuy.rating >= 85 && age <= 26) || (potential >= 88 && age <= 23)) &&
            contractYears >= 2;
        const dealCap = Math.round(availableSpend * (isGenerationalDeal ? 0.66 : 0.52));

        const marketVariance = 0.97 + Math.random() * 0.06;
        const computedFee = Math.round((intrinsicVal * demandMult * sellerLeverage * marketVariance) / 50_000) * 50_000;
        const fee = Math.min(buyerBudget, dealCap, Math.max(150_000, computedFee));

        if (buyerBudget < fee || fee <= 0) continue;

        // Execute transfer
        const buyerMinFloor = Math.max(250_000, Math.round(500_000 * getRegionalFinancialScale(buyer.leagueId)));
        buyer.budget = Math.max(buyerMinFloor, buyerBudget - fee);
        buyer.transferBudget = Math.max(0, normalizeMonetaryValue(buyer.transferBudget, buyerBudget) - fee);
        const sellerBudget = normalizeMonetaryValue(seller.budget, 0);
        seller.budget = sellerBudget + fee;
        seller.transferBudget = normalizeMonetaryValue(seller.transferBudget, 0) + Math.round(fee * 0.75);

        // Move player & re-value according to the buyer's league market scale
        seller.squad = seller.squad.filter(p => p.id !== playerToBuy.id);
        const nextContract = 3 + Math.floor(Math.random() * 2);
        const revaluedAtBuyer = calculateIntrinsicPlayerValue(
            { ...playerToBuy, contractYears: nextContract },
            { leagueId: buyer.leagueId, teamTier: buyer.tier, contractYears: nextContract }
        );
        const buyerWageScale = getRegionalWageScale(buyer.leagueId, buyer.tier);
        const sellerWageScale = Math.max(0.15, getRegionalWageScale(seller.leagueId, seller.tier));
        const adjustedWage = Math.max(
            1_000,
            Math.round(((playerToBuy.wage || 10_000) * (buyerWageScale / sellerWageScale)) / 500) * 500
        );
        const playerInNewClub: Player = {
            ...playerToBuy,
            value: revaluedAtBuyer,
            wage: adjustedWage,
            contractYears: nextContract,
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
                playerId: playerToBuy.id,
                playerName: playerToBuy.name,
                playerPhoto: playerToBuy.photo,
                fromTeamId: seller.id,
                fromTeam: seller.name,
                toTeamId: buyer.id,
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
    userReserve: Player[] = [],
    options?: {
        leagueTables?: Record<string, LeagueTableRow[]>;
        userFacilityLevel?: number;
    }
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

    // Precompute club league placement lookup
    const standingsMap = new Map<number, { position: number; total: number }>();
    if (options?.leagueTables) {
        Object.values(options.leagueTables).forEach(entries => {
            if (!Array.isArray(entries)) return;
            entries.forEach((entry, idx) => {
                standingsMap.set(entry.teamId, { position: idx + 1, total: entries.length });
            });
        });
    }

    const buildTeamProgressionCtx = (team: Team, inReserve: boolean = false): PlayerProgressionContext => {
        const standing = standingsMap.get(team.id);
        const coachYouthDev = team.coach?.youthDevelopment ?? team.coach?.prestige ?? 62;
        const youthCoachPower = team.clubStaff?.youthCoach?.power ?? (team.tier === 'Top' ? 76 : team.tier === 'Mid' ? 65 : 55);
        const isSecondDiv = isSecondDivisionLeague(team.leagueId);
        const defaultAiLevel = isSecondDiv ? (team.tier === 'Top' ? 3 : 2) : (team.tier === 'Top' ? 7 : team.tier === 'Mid' ? 4 : 2);
        const realAiLevel = inReserve
            ? (team.facilities?.youthAcademy?.level ?? defaultAiLevel)
            : Math.round(((team.facilities?.trainingCenter?.level ?? defaultAiLevel) + (team.facilities?.youthAcademy?.level ?? defaultAiLevel)) / 2);
        const facilityLevel = team.id === userTeamId
            ? (options?.userFacilityLevel ?? 2)
            : realAiLevel;
        return {
            teamTier: team.tier,
            leagueId: team.leagueId,
            leaguePosition: standing?.position,
            leagueSize: standing?.total,
            coachYouthDevelopment: coachYouthDev,
            youthCoachPower,
            facilityLevel,
            teamMorale: team.teamMorale,
            inReserve
        };
    };

    // 1. Process aging, merit growth, dynamic potential, decline and retirements across ALL teams
    const teamsAfterAging = allTeams.map(team => {
        const homeCountry = getClubCountryCode(team);
        const squadWithNats = ensureSquadNationalities(team.squad, team.leagueId, { clubCountry: homeCountry });
        const remainingSquad: Player[] = [];
        const ctx = buildTeamProgressionCtx(team, false);

        for (const player of squadWithNats) {
            const { updatedPlayer, retired } = processPlayerAgingAndProgression(player, ctx);
            if (retired) {
                const nat = resolvePlayerNationality(player, team.leagueId, { clubCountry: homeCountry });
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
    const userHomeCountry = userTeamRef ? getClubCountryCode(userTeamRef) : getLeagueCountryCode(undefined);
    const userReserveCtx = userTeamRef ? buildTeamProgressionCtx(userTeamRef, true) : { inReserve: true };
    const updatedUserReserve: Player[] = [];

    for (const rPlayer of ensureSquadNationalities(userReserve, userTeamRef?.leagueId, { clubCountry: userHomeCountry })) {
        const { updatedPlayer, retired } = processPlayerAgingAndProgression(rPlayer, userReserveCtx);
        if (retired) {
            const nat = resolvePlayerNationality(rPlayer, userTeamRef?.leagueId, { clubCountry: userHomeCountry });
            const regen = generateRegenPlayer({ ...rPlayer, nationality: nat }, userTeamRef?.tier || 'Mid', userHomeCountry, userTeamRef?.leagueId);
            regensPool.push({ regen, sourceTeamId: userTeamId });
            regensCount++;
        } else {
            updatedUserReserve.push(updatedPlayer);
        }
    }

    // 2. Route 1:1 Regens to clubs matching their nationality without overflowing any squad
    const teamsByExactCountry = new Map<PlayerNationality, Team[]>();
    const teamsByPlayableLeagueCountry = new Map<CountryCode, Team[]>();
    for (const team of teamsAfterAging) {
        const exact = getClubCountryCode(team);
        const exactList = teamsByExactCountry.get(exact) || [];
        exactList.push(team);
        teamsByExactCountry.set(exact, exactList);

        const leagueC = getLeagueCountryCode(team.leagueId);
        const leagueList = teamsByPlayableLeagueCountry.get(leagueC) || [];
        leagueList.push(team);
        teamsByPlayableLeagueCountry.set(leagueC, leagueList);
    }

    let rebornToUserReserveCount = 0;

    for (const { regen, sourceTeamId } of regensPool) {
        const nat = regen.nationality || 'ARG';
        const candidateCountries = getRegenDestinationCountries(nat);

        // If user's club matches regen nation (exact or league) and Reserve has room, route domestic talent to user academy
        const userMatches = nat === userHomeCountry || candidateCountries.includes(userHomeCountry as CountryCode);
        const userFirstTeamFull = (userTeamRef?.squad.length || 0) >= MAX_FIRST_TEAM_SIZE;
        const userReserveHasRoom = updatedUserReserve.length < MAX_RESERVE_SIZE;
        const isReborn = (regen.rebornCount ?? 0) > 0;

        if (userMatches && userReserveHasRoom && !(userFirstTeamFull && !userReserveHasRoom)) {
            const isFromUserClub = sourceTeamId === userTeamId;
            const entryChance = isReborn ? 0.35 : 0.20;
            const underUserRebornCap = !isReborn || rebornToUserReserveCount < 3;
            if (isFromUserClub || (underUserRebornCap && Math.random() < entryChance)) {
                updatedUserReserve.push(regen);
                if (isReborn && !isFromUserClub) rebornToUserReserveCount++;
                continue;
            }
        }

        // Prefer exact member association match first (keeps TUN/JPN/WAL/CAN regens local!)
        let matchingClubs: Team[] = (teamsByExactCountry.get(nat) || [])
            .filter(t => t.id !== userTeamId && t.squad.length < MAX_FIRST_TEAM_SIZE);

        if (matchingClubs.length === 0) {
            for (const c of candidateCountries) {
                const cTeams = teamsByPlayableLeagueCountry.get(c) || [];
                matchingClubs.push(...cTeams.filter(t => t.id !== userTeamId && t.squad.length < MAX_FIRST_TEAM_SIZE));
            }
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
        const homeCountry = getClubCountryCode(team);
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

    // 3b. Settle expired loans (return loaned players back to parent club after evolving on loan)
    const { updatedTeams: teamsAfterLoans, updatedUserReserve: reserveAfterLoans } = processSeasonLoans(
        teamsAfterAging,
        userTeamId,
        updatedUserReserve
    );

    // 3c. Replenish AI club budgets & simulate active AI-to-AI transfer market
    const teamsWithReplenishedBudgets = replenishAIClubBudgets(teamsAfterLoans, userTeamId, standingsMap);
    const { updatedTeams: teamsAfterTransfers, notableTransfers } = simulateAITransferWindow(teamsWithReplenishedBudgets, userTeamId);

    // 5. Recalculate dynamic squad power for every club
    const finalTeams = teamsAfterTransfers.map(team => ({
        ...team,
        squadPower: calculateSquadPower(team)
    }));

    return {
        updatedTeams: finalTeams,
        updatedUserReserve: reserveAfterLoans,
        retiredLegends,
        notableTransfers,
        regensCount
    };
}
