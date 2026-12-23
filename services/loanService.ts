import { GameMode, GameState, Player, Team } from '../types';
import { formatCurrency, normalizeMonetaryValue } from '../utils';
import { isSouthAmericanClubLeague, getRegionalWageScale } from './economy';
import { calculateIntrinsicPlayerValue } from './marketValuation';
import { MAX_FIRST_TEAM_SIZE, getMaxReserveCapacity } from './squadRules';
import { evaluateTransferAttractiveness } from './transferAttractiveness';

export interface LoanTermsSuggestion {
    recommendedLoanFee: number;
    recommendedWageSharePct: number;
    recommendedOptionFee: number;
    isLoanEligible: boolean;
    reason?: string;
}

export interface LoanProposalDecision {
    decision: 'accepted' | 'counter' | 'rejected';
    message: string;
    counterLoanFee?: number;
    counterWageSharePct?: number;
    counterOptionFee?: number;
}

export interface LoanDestinationOption {
    team: Team;
    suggestedWageSharePct: number;
    suggestedLoanFee: number;
    projectedRole: string;
}

export function isPlayerOnLoan(player?: Player | null): boolean {
    return Boolean(player?.loan);
}

/**
 * Computes sensible 1-season loan parameters for borrowing a player from an AI club.
 */
export function computeSuggestedLoanTerms(
    player: Player,
    borrowerTeam: Team,
    lenderTeam?: Team
): LoanTermsSuggestion {
    const val = normalizeMonetaryValue(player.value, 500_000);
    const age = player.age ?? 24;
    const isStarterStar = lenderTeam
        ? (() => {
            const avgTop11 = lenderTeam.squad
                .slice()
                .sort((a, b) => b.rating - a.rating)
                .slice(0, 11)
                .reduce((s, p) => s + p.rating, 0) / Math.max(1, Math.min(11, lenderTeam.squad.length));
            return player.rating >= avgTop11 + 2 && age >= 23 && !player.isTransferListed;
        })()
        : false;

    const minSquadNeeded = lenderTeam && lenderTeam.squad.length <= 16;
    if (player.loan) {
        return {
            recommendedLoanFee: 0,
            recommendedWageSharePct: 100,
            recommendedOptionFee: val,
            isLoanEligible: false,
            reason: `${player.name} ya se encuentra cedido esta temporada.`
        };
    }
    if (minSquadNeeded) {
        return {
            recommendedLoanFee: 0,
            recommendedWageSharePct: 100,
            recommendedOptionFee: val,
            isLoanEligible: false,
            reason: `${lenderTeam?.name || 'El club'} no tiene profundidad suficiente para ceder jugadores.`
        };
    }
    if (isStarterStar && player.rating >= 82) {
        return {
            recommendedLoanFee: 0,
            recommendedWageSharePct: 100,
            recommendedOptionFee: Math.round((val * 1.25) / 50_000) * 50_000,
            isLoanEligible: false,
            reason: `${lenderTeam?.name || 'El club'} considera a ${player.name} titular indiscutible y solo negocia traspaso definitivo.`
        };
    }

    const baseFeePct = player.isTransferListed ? 0.04 : age <= 21 ? 0.05 : 0.08;
    const recommendedLoanFee = Math.max(
        50_000,
        Math.round((val * baseFeePct) / 50_000) * 50_000
    );
    const recommendedWageSharePct = age <= 21 && borrowerTeam.tier !== 'Top' ? 70 : 100;
    const optionPremium = age <= 21 && (player.potential ?? player.rating) >= 84 ? 1.35 : 1.15;
    const recommendedOptionFee = Math.max(
        250_000,
        Math.round((val * optionPremium) / 50_000) * 50_000
    );

    return {
        recommendedLoanFee,
        recommendedWageSharePct,
        recommendedOptionFee,
        isLoanEligible: true,
    };
}

/**
 * Evaluates user's loan proposal (fee + % wage share + optional buy clause) from lender club's perspective.
 */
export function evaluateLoanProposal(
    player: Player,
    borrowerTeam: Team,
    lenderTeam: Team,
    proposal: {
        loanFee: number;
        wageSharePct: number;
        optionToBuyFee?: number;
    },
    gameMode: GameMode = 'REALISTIC',
    gameState?: GameState
): LoanProposalDecision {
    const isFreeMode = gameMode === 'FREE';
    const attractiveness = evaluateTransferAttractiveness({
        player,
        buyingTeam: borrowerTeam,
        sellingTeam: lenderTeam,
        gameState,
        gameMode,
    });
    if (attractiveness.status === 'rejected') {
        return {
            decision: 'rejected',
            message: attractiveness.reason
        };
    }

    const suggestion = computeSuggestedLoanTerms(player, borrowerTeam, lenderTeam);
    if (!isFreeMode && !suggestion.isLoanEligible) {
        return {
            decision: 'rejected',
            message: suggestion.reason || `${lenderTeam.name} solo acepta venta definitiva por ${player.name}.`
        };
    }

    const minWagePct = Math.max(50, suggestion.recommendedWageSharePct - 15);
    const minFee = Math.round((suggestion.recommendedLoanFee * 0.85) / 50_000) * 50_000;
    const hasBuyClause = typeof proposal.optionToBuyFee === 'number' && proposal.optionToBuyFee > 0;
    const minOption = Math.round((suggestion.recommendedOptionFee * 0.90) / 50_000) * 50_000;

    if (
        proposal.loanFee >= minFee &&
        proposal.wageSharePct >= minWagePct &&
        (!hasBuyClause || (proposal.optionToBuyFee || 0) >= minOption)
    ) {
        return {
            decision: 'accepted',
            message: `${lenderTeam.name} aceptó la cesión de ${player.name} (${proposal.wageSharePct}% del salario y cargo de ${formatCurrency(proposal.loanFee)}).`
        };
    }

    return {
        decision: 'counter',
        message: `${lenderTeam.name} exige cubrir al menos ${suggestion.recommendedWageSharePct}% del salario y ${formatCurrency(suggestion.recommendedLoanFee)} de cargo${hasBuyClause ? `, con opción de compra en ${formatCurrency(suggestion.recommendedOptionFee)}` : ''}.`,
        counterLoanFee: suggestion.recommendedLoanFee,
        counterWageSharePct: suggestion.recommendedWageSharePct,
        counterOptionFee: hasBuyClause ? suggestion.recommendedOptionFee : undefined,
    };
}

/**
 * Recommends AI clubs willing to take a user's youngster or rotational player on loan for guaranteed minutes.
 */
export function findLoanDestinationsForPlayer(
    player: Player,
    allTeams: Team[],
    myTeam: Team
): LoanDestinationOption[] {
    const pos = player.position;
    const candidates = allTeams
        .filter(t => t.id !== myTeam.id && t.squad.length < MAX_FIRST_TEAM_SIZE)
        .map(t => {
            const samePosPlayers = t.squad.filter(p => p.position === pos).sort((a, b) => b.rating - a.rating);
            const avgTeamOvr = t.squadPower?.overall ?? 72;
            const ratingFit = 10 - Math.abs(player.rating - avgTeamOvr);
            const needBonus = samePosPlayers.length < (pos === 'POR' ? 2 : 5) ? 6 : 0;
            const wouldStart = samePosPlayers.length === 0 || player.rating >= samePosPlayers[0].rating - 2;
            const score = ratingFit + needBonus + (wouldStart ? 8 : 0);
            const wageSharePct = wouldStart ? 100 : 75;
            const loanFee = player.rating >= 74 ? Math.max(50_000, Math.round((normalizeMonetaryValue(player.value, 500_000) * 0.04) / 50_000) * 50_000) : 0;
            return {
                team: t,
                score,
                suggestedWageSharePct: wageSharePct,
                suggestedLoanFee: loanFee,
                projectedRole: wouldStart ? 'Titular habitual (minutos garantizados)' : 'Rotación activa'
            };
        })
        .filter(x => x.score >= 4)
        .sort((a, b) => b.score - a.score)
        .slice(0, 6);

    return candidates.map(({ team, suggestedWageSharePct, suggestedLoanFee, projectedRole }) => ({
        team,
        suggestedWageSharePct,
        suggestedLoanFee,
        projectedRole,
    }));
}

/**
 * Finds all players currently loaned OUT by the user's club so Squad tab can display loan progress.
 */
export function getUserLoanedOutPlayers(
    allTeams: Team[],
    userTeamId: number
): Array<{ player: Player; borrowerTeam: Team }> {
    const loaned: Array<{ player: Player; borrowerTeam: Team }> = [];
    for (const team of allTeams) {
        if (team.id === userTeamId) continue;
        for (const p of team.squad) {
            if (p.loan && p.loan.parentTeamId === userTeamId) {
                loaned.push({ player: p, borrowerTeam: team });
            }
        }
    }
    return loaned;
}

/**
 * Resolves end-of-season loan expiries across all teams and user Reserve.
 * Restores original wage & re-prices player under parent club's league market scale.
 */
export function processSeasonLoans(
    teams: Team[],
    userTeamId: number,
    userReserve: Player[]
): {
    updatedTeams: Team[];
    updatedUserReserve: Player[];
    returnedCount: number;
} {
    const teamsMap = new Map<number, Team>(teams.map(t => [t.id, { ...t, squad: [...t.squad] }]));
    let nextReserve = [...userReserve];
    let returnedCount = 0;

    // 1. Extract expiring loans out of AI / user squads
    for (const team of teamsMap.values()) {
        const staying: Player[] = [];
        for (const p of team.squad) {
            if (!p.loan) {
                staying.push(p);
                continue;
            }
            const remaining = (p.loan.seasonsRemaining || 1) - 1;
            if (remaining > 0) {
                staying.push({ ...p, loan: { ...p.loan, seasonsRemaining: remaining } });
                continue;
            }

            // Loan expired -> restore rights back to parent club
            const parentTeam = teamsMap.get(p.loan.parentTeamId);
            const restoredBase: Player = {
                ...p,
                wage: p.loan.originalWage || Math.max(1000, Math.round(p.wage * getRegionalWageScale(parentTeam?.leagueId))),
                isTransferListed: false,
                loan: undefined,
            };
            const restored: Player = parentTeam
                ? {
                    ...restoredBase,
                    value: calculateIntrinsicPlayerValue(restoredBase, {
                        leagueId: parentTeam.leagueId,
                        teamTier: parentTeam.tier,
                        contractYears: restoredBase.contractYears,
                    }),
                }
                : restoredBase;

            if (!parentTeam) {
                staying.push(restored);
                continue;
            }

            returnedCount++;
            if (parentTeam.id === userTeamId) {
                const reserveCapacity = getMaxReserveCapacity(parentTeam.facilities?.youthAcademy?.level ?? 2);
                if (parentTeam.squad.length < MAX_FIRST_TEAM_SIZE) {
                    parentTeam.squad.push(restored);
                } else if (nextReserve.length < reserveCapacity) {
                    nextReserve.push(restored);
                } else {
                    parentTeam.squad.push(restored);
                }
            } else {
                parentTeam.squad.push(restored);
            }
        }
        team.squad = staying;
    }

    // 2. Clean any expired loans inside user Reserve as well
    nextReserve = nextReserve.map(p => {
        if (!p.loan) return p;
        const remaining = (p.loan.seasonsRemaining || 1) - 1;
        if (remaining > 0) return { ...p, loan: { ...p.loan, seasonsRemaining: remaining } };
        const parentTeam = teamsMap.get(p.loan.parentTeamId);
        returnedCount++;
        return {
            ...p,
            wage: p.loan.originalWage || p.wage,
            value: parentTeam
                ? calculateIntrinsicPlayerValue(p, { leagueId: parentTeam.leagueId, teamTier: parentTeam.tier })
                : p.value,
            loan: undefined,
        };
    });

    return {
        updatedTeams: Array.from(teamsMap.values()),
        updatedUserReserve: nextReserve,
        returnedCount,
    };
}
