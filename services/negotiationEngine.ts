import {
    ContractNegotiationResult,
    GameMode,
    GameState,
    Player,
    SquadRole,
    Team,
} from '../types';
import { formatCurrency, formatWeeklyWage, normalizeMonetaryValue } from '../utils';
import { getExpectedWage, getPlayerAge, getPlayerReleaseClause } from '../utils/playerUtils';
import { getSportingDirectorEffect } from './staffService';
import { evaluateTransferAttractiveness } from './transferAttractiveness';

export type ClubStance = 'BLINDADO' | 'FIRME' | 'ABIERTO' | 'DESCARTADO';
export type SellOnOption = 0 | 10 | 15 | 20;
export type ReleaseClauseTier = 'low' | 'standard' | 'high' | 'locked';

export const SELL_ON_OPTIONS: ReadonlyArray<{ pct: SellOnOption; label: string; cashDiscountPct: number }> = [
    { pct: 0, label: '0%', cashDiscountPct: 0 },
    { pct: 10, label: '10%', cashDiscountPct: 7 },
    { pct: 15, label: '15%', cashDiscountPct: 11 },
    { pct: 20, label: '20%', cashDiscountPct: 15 },
];

export const RELEASE_CLAUSE_OPTIONS: ReadonlyArray<{
    id: ReleaseClauseTier;
    label: string;
    multiplier: number;
    wageImpactPct: number;
    hint: string;
}> = [
    { id: 'low', label: '1.35×', multiplier: 1.35, wageImpactPct: -0.08, hint: '-8% sal.' },
    { id: 'standard', label: '1.85×', multiplier: 1.85, wageImpactPct: 0, hint: 'Base' },
    { id: 'high', label: '2.60×', multiplier: 2.60, wageImpactPct: 0.08, hint: '+8% sal.' },
    { id: 'locked', label: '3.50×', multiplier: 3.50, wageImpactPct: 0.16, hint: '+16% sal.' },
];

export const NEGOTIATION_LOCKOUT_WEEKS = 4;

export interface ClubTransferOfferResponse {
    decision: 'accepted' | 'rejected' | 'counter';
    message: string;
    counterOffer?: number;
    counterSellOnPct?: SellOnOption;
    patienceRemaining: number;
    stance: ClubStance;
    stanceLabel: string;
    clauseTriggered?: boolean;
}

export interface CounterRiskEvaluation {
    ratioToValue: number;
    budgetRatio: number;
    acceptanceScore: number; // 0..100
    level: 'safe' | 'tense' | 'danger';
    label: string;
}

export function getClubStanceInfo(
    player: Player,
    buyingTeam: Team,
    sellingTeam?: Team
): { stance: ClubStance; label: string; startingPatience: number; sameLeagueRival: boolean } {
    const age = getPlayerAge(player);
    const potential = Math.max(player.rating, player.potential ?? player.rating);
    const contractYears = player.contractYears ?? 3;
    const sameLeagueRival = Boolean(sellingTeam && buyingTeam.leagueId === sellingTeam.leagueId && sellingTeam.id !== buyingTeam.id);

    if (player.isTransferListed || player.requestedTransfer) {
        return { stance: 'DESCARTADO', label: 'Transferible', startingPatience: 100, sameLeagueRival };
    }
    if (contractYears <= 1) {
        return { stance: 'ABIERTO', label: 'Fin de contrato', startingPatience: 95, sameLeagueRival };
    }
    if (
        player.isUntouchable ||
        (age <= 22 && potential >= 87 && contractYears >= 2) ||
        (sameLeagueRival && player.rating >= 82)
    ) {
        return { stance: 'BLINDADO', label: 'Blindado', startingPatience: 65, sameLeagueRival };
    }
    if (age <= 24 && potential >= 83 && contractYears >= 2) {
        return { stance: 'FIRME', label: 'Firme', startingPatience: 80, sameLeagueRival };
    }
    return { stance: 'ABIERTO', label: 'Abierto', startingPatience: 90, sameLeagueRival };
}

export function getEstimatedClubDemandV2(
    player: Player,
    buyingTeam: Team,
    sellingTeam?: Team
): number {
    const value = normalizeMonetaryValue(player.value);
    const { transferDiscountPct: discountPct } = getSportingDirectorEffect(buyingTeam.clubStaff?.sportingDirector);
    const discountMultiplier = 1 - discountPct / 100;

    const age = getPlayerAge(player);
    const potential = Math.max(player.rating, player.potential ?? player.rating);
    const contractYears = player.contractYears ?? 3;
    const sameLeagueRival = Boolean(sellingTeam && buyingTeam.leagueId === sellingTeam.leagueId && sellingTeam.id !== buyingTeam.id);

    let demandMultiplier = 1.15;
    if (player.isTransferListed) demandMultiplier -= 0.18;
    if (player.requestedTransfer) demandMultiplier -= 0.10;
    if (contractYears <= 1) demandMultiplier -= 0.22;

    if (age >= 34) demandMultiplier -= 0.22;
    else if (age >= 32) demandMultiplier -= 0.14;

    if (age <= 22 && potential >= 85 && contractYears >= 2 && !player.isTransferListed) {
        if (player.rating >= 84 && potential >= 90) {
            demandMultiplier += 0.45;
        } else if (player.rating >= 80) {
            demandMultiplier += 0.30;
        } else if (player.rating >= 73) {
            demandMultiplier += 0.20;
        } else {
            demandMultiplier += 0.12;
        }
    }

    if (sameLeagueRival && !player.isTransferListed) {
        demandMultiplier += 0.15;
    }

    demandMultiplier = Math.max(0.65, demandMultiplier * discountMultiplier);
    return Math.round((value * demandMultiplier) / 100_000) * 100_000;
}

export function computeSellOnDiscountPct(player: Player, sellOnPct: SellOnOption): number {
    if (sellOnPct <= 0) return 0;
    const opt = SELL_ON_OPTIONS.find(o => o.pct === sellOnPct);
    if (!opt) return 0;
    const age = getPlayerAge(player);
    // Sell-on value matters most on young players with resale upside
    const ageWeight = age <= 22 ? 1.0 : age <= 25 ? 0.78 : age <= 28 ? 0.45 : 0.15;
    return Number((opt.cashDiscountPct * ageWeight).toFixed(1));
}

export function computeSellOnEffectiveOffer(
    player: Player,
    cashOffer: number,
    sellOnPct: SellOnOption
): number {
    const discountPct = computeSellOnDiscountPct(player, sellOnPct);
    return Math.round(normalizeMonetaryValue(cashOffer) * (1 + discountPct / 100));
}

export function computeReleaseClauseAmount(player: Player, tier: ReleaseClauseTier): number {
    const opt = RELEASE_CLAUSE_OPTIONS.find(o => o.id === tier) || RELEASE_CLAUSE_OPTIONS[1];
    const value = Math.max(250_000, normalizeMonetaryValue(player.value));
    return Math.round((value * opt.multiplier) / 100_000) * 100_000;
}

export function getDynamicSigningBonusPresets(expectedWage: number): ReadonlyArray<{ label: string; weeks: number; value: number }> {
    const roundClean = (n: number) => {
        if (n <= 0) return 0;
        if (n < 100_000) return Math.round(n / 5_000) * 5_000;
        if (n < 1_000_000) return Math.round(n / 25_000) * 25_000;
        return Math.round(n / 100_000) * 100_000;
    };
    const fmt = (v: number) => {
        if (v === 0) return '€0';
        if (v >= 1_000_000) return `€${(v / 1_000_000).toFixed(v % 1_000_000 === 0 ? 0 : 1)}M`;
        return `€${Math.round(v / 1_000)}K`;
    };
    return [0, 4, 8, 14].map(weeks => {
        const value = roundClean(expectedWage * weeks);
        return { label: fmt(value), weeks, value };
    });
}

export function computeAgentFee(params: {
    player: Player;
    wage: number;
    signingBonus: number;
    isFreeAgent?: boolean;
    isRenewal?: boolean;
}): number {
    const { player, wage, signingBonus, isFreeAgent = false, isRenewal = false } = params;
    const annualPackage = Math.max(0, wage) * 52 + Math.max(0, signingBonus);
    const age = getPlayerAge(player);
    const potential = Math.max(player.rating, player.potential ?? player.rating);
    let pct = isRenewal ? 0.05 : isFreeAgent ? 0.10 : 0.07;
    if (age <= 21 && potential >= 85) pct += 0.02;
    const raw = Math.round((annualPackage * pct) / 5_000) * 5_000;
    return Math.max(isRenewal ? 5_000 : 10_000, raw);
}

export function evaluateClubTransferOffer(params: {
    player: Player;
    offer: number;
    buyingTeam: Team;
    sellingTeam: Team;
    attempts?: number;
    currentPatience?: number;
    sellOnPct?: SellOnOption;
    gameMode?: GameMode;
    gameState?: GameState;
}): ClubTransferOfferResponse {
    const {
        player,
        offer,
        buyingTeam,
        sellingTeam,
        attempts = 0,
        currentPatience,
        sellOnPct = 0,
        gameMode = 'REALISTIC',
        gameState,
    } = params;

    const stanceInfo = getClubStanceInfo(player, buyingTeam, sellingTeam);
    const patience = typeof currentPatience === 'number' ? currentPatience : stanceInfo.startingPatience;

    const attractiveness = evaluateTransferAttractiveness({
        player,
        buyingTeam,
        sellingTeam,
        gameState,
        gameMode,
    });

    if (attractiveness.status === 'rejected') {
        return {
            decision: 'rejected',
            message: attractiveness.reason,
            patienceRemaining: 0,
            stance: stanceInfo.stance,
            stanceLabel: stanceInfo.label,
        };
    }

    const normOffer = normalizeMonetaryValue(offer);
    const releaseClause = normalizeMonetaryValue(getPlayerReleaseClause(player));

    // Paying the official release clause forces the selling club to accept immediately
    if (releaseClause > 0 && normOffer >= releaseClause) {
        return {
            decision: 'accepted',
            message: `Cláusula de rescisión ejecutada (${formatCurrency(normOffer)}). ${sellingTeam.name} libera a ${player.name} de inmediato.`,
            patienceRemaining: patience,
            stance: stanceInfo.stance,
            stanceLabel: stanceInfo.label,
            clauseTriggered: true,
        };
    }

    const targetFee = getEstimatedClubDemandV2(player, buyingTeam, sellingTeam);
    const effectiveOffer = computeSellOnEffectiveOffer(player, normOffer, sellOnPct);
    const ratio = effectiveOffer / Math.max(100_000, targetFee);
    const minAcceptFee = Math.round((targetFee * 0.95) / 100_000) * 100_000;

    if (effectiveOffer >= minAcceptFee) {
        const clauseNote = sellOnPct > 0 ? ` + ${sellOnPct}% de plusvalía futura` : '';
        return {
            decision: 'accepted',
            message: `${sellingTeam.name} acepta ${formatCurrency(normOffer)}${clauseNote}.`,
            patienceRemaining: patience,
            stance: stanceInfo.stance,
            stanceLabel: stanceInfo.label,
        };
    }

    if (attempts >= 3 || ratio < 0.60) {
        return {
            decision: 'rejected',
            message: ratio < 0.60
                ? `${sellingTeam.name} considera insuficiente ${formatCurrency(normOffer)} y cierra las charlas.`
                : `${sellingTeam.name} agotó su paciencia y dio por terminada la negociación.`,
            patienceRemaining: 0,
            stance: stanceInfo.stance,
            stanceLabel: stanceInfo.label,
        };
    }

    const drain = ratio < 0.72 ? 45 : ratio < 0.84 ? 30 : 20;
    const nextPatience = Math.max(0, patience - drain);
    if (nextPatience <= 0) {
        return {
            decision: 'rejected',
            message: `${sellingTeam.name} perdió la paciencia tras ofertas por debajo de su tasación.`,
            patienceRemaining: 0,
            stance: stanceInfo.stance,
            stanceLabel: stanceInfo.label,
        };
    }

    const discountPct = computeSellOnDiscountPct(player, sellOnPct);
    const suggestedSellOn: SellOnOption =
        sellOnPct === 0 && getPlayerAge(player) <= 24 ? 10 : sellOnPct;
    const cashTarget = Math.max(
        Math.round((targetFee * (1 - discountPct / 100)) / 100_000) * 100_000,
        Math.round((normOffer * 1.08) / 100_000) * 100_000
    );
    const adjustedCounter = attempts >= 2
        ? Math.round((cashTarget * 0.96) / 100_000) * 100_000
        : cashTarget;
    const counterHint = suggestedSellOn > sellOnPct
        ? ` (${formatCurrency(adjustedCounter)} + ${suggestedSellOn}% plusvalía)`
        : '';

    return {
        decision: 'counter',
        message: `${sellingTeam.name} pide ${formatCurrency(adjustedCounter)}${counterHint} para liberar a ${player.name}.`,
        counterOffer: adjustedCounter,
        counterSellOnPct: suggestedSellOn,
        patienceRemaining: nextPatience,
        stance: stanceInfo.stance,
        stanceLabel: stanceInfo.label,
    };
}

export function evaluateAgentContractOffer(params: {
    player: Player;
    wageOffer: number;
    contractYears: number;
    role: SquadRole;
    signingBonus: number;
    buyingTeam: Team;
    gameMode?: GameMode;
    isRenewal?: boolean;
    gameState?: GameState;
    releaseClauseTier?: ReleaseClauseTier;
    currentPatience?: number;
    attempts?: number;
}): ContractNegotiationResult {
    const {
        player,
        wageOffer,
        contractYears,
        role,
        signingBonus,
        buyingTeam,
        gameMode = 'REALISTIC',
        isRenewal = false,
        gameState,
        releaseClauseTier = 'standard',
        currentPatience = 100,
        attempts = 0,
    } = params;

    const isFreeMode = gameMode === 'FREE';

    // Real consequences for unhappy players on contract renewal
    if (isRenewal && !isFreeMode) {
        if (player.morale === 'Enojado' || player.requestedTransfer) {
            return {
                decision: 'rejected',
                patienceRemaining: 0,
                message: `${player.name} se niega a negociar su renovación mientras siga en conflicto con el club. Recuperá su moral con minutos y resultados antes de ofrecerle contrato.`,
            };
        }
    }

    const attractiveness = !isRenewal
        ? evaluateTransferAttractiveness({
            player,
            buyingTeam,
            gameState,
            gameMode,
        })
        : null;

    if (attractiveness?.status === 'rejected') {
        return {
            decision: 'rejected',
            patienceRemaining: 0,
            message: attractiveness.reason,
        };
    }

    const unhappyRenewal = isRenewal && !isFreeMode && player.morale === 'Descontento';
    const unhappyWageMult = unhappyRenewal ? 1.22 : 1.0;

    const clauseOption = RELEASE_CLAUSE_OPTIONS.find(o => o.id === releaseClauseTier) || RELEASE_CLAUSE_OPTIONS[1];
    const clauseWageMult = 1 + clauseOption.wageImpactPct;

    const baseExpectedWage = getExpectedWage(player, buyingTeam.tier, role, buyingTeam.leagueId);
    const expectedWage = Math.max(
        1_000,
        Math.round((baseExpectedWage * (attractiveness?.wageMultiplier ?? 1) * unhappyWageMult * clauseWageMult) / 500) * 500
    );
    const normWage = Math.max(1, wageOffer);
    const normBonus = normalizeMonetaryValue(signingBonus, 0);
    const wageRatio = normWage / Math.max(1, expectedWage);

    const agentFee = computeAgentFee({
        player,
        wage: normWage,
        signingBonus: normBonus,
        isFreeAgent: !isRenewal && !gameState?.allTeams?.some(t => t.squad.some(p => p.id === player.id)),
        isRenewal,
    });

    // Role checks
    if (unhappyRenewal && (player.preferredRole === 'Key' || player.preferredRole === 'FirstTeam') && role !== 'Key' && role !== 'FirstTeam') {
        const nextPatience = Math.max(0, currentPatience - 35);
        return {
            decision: 'rejected',
            patienceRemaining: nextPatience,
            message: `${player.name} está descontento y no aceptará bajar su rol actual en la plantilla.`,
        };
    }
    if (attractiveness?.requiresKeyRole && role !== 'Key' && role !== 'FirstTeam') {
        return {
            decision: 'rejected',
            patienceRemaining: Math.max(0, currentPatience - 30),
            message: `${player.name} solo aceptará este desafío con rol de Titular o Jugador Clave.`,
        };
    }
    if (player.rating >= 82 && (role === 'Prospect' || (player.rating >= 86 && role === 'Rotation'))) {
        return {
            decision: 'rejected',
            patienceRemaining: Math.max(0, currentPatience - 40),
            message: `${player.name} es un futbolista consagrado y no acepta un rol secundario.`,
        };
    }

    const sportingDirector = buyingTeam.clubStaff?.sportingDirector;
    const directorWageHelp = sportingDirector && sportingDirector.power >= 75 ? 0.05 : 0;
    const requiredBonusWeeks = unhappyRenewal ? 12 : (attractiveness?.signingBonusWeeks ?? 10);
    const hasGoodBonus = normBonus >= expectedWage * requiredBonusWeeks;

    const acceptedByWage = unhappyRenewal
        ? (wageRatio >= (1.0 - directorWageHelp) && hasGoodBonus)
        : (wageRatio >= (1.0 - directorWageHelp) || (wageRatio >= (0.90 - directorWageHelp) && hasGoodBonus));

    if (acceptedByWage) {
        return {
            decision: 'accepted',
            patienceRemaining: currentPatience,
            agentFee,
            message: `Acuerdo cerrado: ${formatWeeklyWage(normWage)}/sem por ${contractYears} año${contractYears > 1 ? 's' : ''}.`,
        };
    }

    if (wageRatio < 0.70 || attempts >= 3) {
        return {
            decision: 'rejected',
            patienceRemaining: 0,
            message: wageRatio < 0.70
                ? `${formatWeeklyWage(normWage)}/sem está muy lejos de las pretensiones de ${player.name}.`
                : `El representante de ${player.name} dio por terminadas las negociaciones.`,
        };
    }

    const drain = wageRatio < 0.84 ? 35 : 22;
    const nextPatience = Math.max(0, currentPatience - drain);
    if (nextPatience <= 0) {
        return {
            decision: 'rejected',
            patienceRemaining: 0,
            message: `El representante de ${player.name} perdió la paciencia y retiró al jugador de la mesa.`,
        };
    }

    const targetWage = Math.round((expectedWage * 1.05) / 500) * 500;
    const targetYears = contractYears < 2 ? 3 : contractYears;
    const targetBonus = Math.round((expectedWage * (unhappyRenewal ? 12 : 8)) / 5_000) * 5_000;
    const targetClause = computeReleaseClauseAmount(player, releaseClauseTier);
    const targetAgentFee = computeAgentFee({
        player,
        wage: targetWage,
        signingBonus: targetBonus,
        isRenewal,
    });

    return {
        decision: 'counter',
        patienceRemaining: nextPatience,
        agentFee: targetAgentFee,
        message: unhappyRenewal
            ? `${player.name} exige ${formatWeeklyWage(targetWage)}/sem y prima de ${formatCurrency(targetBonus)} para recomponer el vínculo.`
            : `Contrapropuesta: ${formatWeeklyWage(targetWage)}/sem y prima de ${formatCurrency(targetBonus)}.`,
        counterOffer: {
            wage: targetWage,
            contractYears: targetYears,
            role: role === 'Prospect' && player.rating >= 75 ? 'Rotation' : role,
            signingBonus: targetBonus,
            releaseClause: targetClause,
            agentFee: targetAgentFee,
        },
    };
}

export function evaluateIncomingCounterOfferRisk(params: {
    player: Player;
    counterValue: number;
    originalOffer: number;
    buyerTeam: Team;
}): CounterRiskEvaluation {
    const { player, counterValue, buyerTeam } = params;
    const pVal = Math.max(100_000, normalizeMonetaryValue(player.value));
    const normCounter = Math.max(0, normalizeMonetaryValue(counterValue));
    const buyerBudget = Math.max(pVal, normalizeMonetaryValue(buyerTeam.transferBudget));
    const ratioToValue = normCounter / pVal;
    const budgetRatio = normCounter / buyerBudget;

    // Unhappy / expiring players reduce leverage to demand steep overpays
    const leveragePenalty = (player.requestedTransfer ? 0.14 : 0) + ((player.contractYears ?? 3) <= 1 ? 0.12 : 0);
    const effectiveRatio = ratioToValue + leveragePenalty;

    let acceptanceScore = 95;
    if (effectiveRatio > 1.0) {
        acceptanceScore -= Math.round((effectiveRatio - 1.0) * 115);
    }
    if (budgetRatio > 0.95) {
        acceptanceScore -= Math.round((budgetRatio - 0.95) * 90);
    }
    acceptanceScore = Math.max(5, Math.min(98, acceptanceScore));

    if (acceptanceScore >= 65) {
        return { ratioToValue, budgetRatio, acceptanceScore, level: 'safe', label: 'Alta probabilidad' };
    }
    if (acceptanceScore >= 35) {
        return { ratioToValue, budgetRatio, acceptanceScore, level: 'tense', label: 'Negociación tensa' };
    }
    return { ratioToValue, budgetRatio, acceptanceScore, level: 'danger', label: 'Riesgo de ruptura' };
}
