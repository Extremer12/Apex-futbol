import React, { useMemo, useState } from 'react';
import { GameMode, GameState, Player, SquadRole, Team } from '../../../types';
import { Modal } from '../../ui/Modal';
import { AlertCircle, Check, Minus, PenTool, Plus } from 'lucide-react';
import { PlayerPhoto, TeamLogo } from '../../../data/teams/helpers';
import { formatCurrency, formatTransferFee, formatWeeklyWage, normalizeMonetaryValue } from '../../../utils';
import { getExpectedWage, getPlayerAge, getPlayerPotential, getPlayerReleaseClause } from '../../../utils/playerUtils';
import { generatePlayerContractNegotiationResponse, generateTransferNegotiationResponse } from '../../../services/gameLogic';
import {
    RELEASE_CLAUSE_OPTIONS,
    SELL_ON_OPTIONS,
    type ReleaseClauseTier,
    type SellOnOption,
    computeAgentFee,
    computeReleaseClauseAmount,
    computeSellOnDiscountPct,
    getClubStanceInfo,
    getDynamicSigningBonusPresets,
    getEstimatedClubDemandV2,
} from '../../../services/negotiationEngine';
import { computeSuggestedLoanTerms, evaluateLoanProposal } from '../../../services/loanService';
import { evaluateTransferAttractiveness } from '../../../services/transferAttractiveness';

interface TransferNegotiationModalProps {
    negotiatingPlayer: Player;
    sellingTeam?: Team;
    myTeam: Team;
    gameState?: GameState;
    gameMode?: GameMode;
    transferBudget: number;
    clubBalance: number;
    wageBudget?: number;
    committedWages?: number;
    onFinalizeSigning: (payload: {
        player: Player;
        fee: number;
        wage: number;
        contractYears: number;
        role: SquadRole;
        signingBonus: number;
        agentFee?: number;
        releaseClause?: number;
        sellOnPct?: number;
    }) => void;
    onFinalizeLoan?: (payload: {
        player: Player;
        loanFee: number;
        wageSharePct: number;
        optionToBuyFee?: number;
    }) => void;
    onLockout?: (playerId: number, weeks?: number) => void;
    onClose: () => void;
}

const ROLE_LABELS: Array<{ id: SquadRole; label: string }> = [
    { id: 'Key', label: 'Clave' },
    { id: 'FirstTeam', label: 'Titular' },
    { id: 'Rotation', label: 'Rotación' },
    { id: 'Prospect', label: 'Promesa' },
];

const sliderStyle = (val: number, min: number, max: number, color = '#d4af37'): React.CSSProperties => ({
    ['--attr-min' as string]: min,
    ['--attr-max' as string]: max,
    ['--control-value' as string]: Math.min(max, Math.max(min, val)),
    ['--slider-fill-color' as string]: color,
});

const PatienceMeter: React.FC<{ value: number; label: string }> = ({ value, label }) => {
    const tone = value >= 65 ? 'bg-emerald-400' : value >= 35 ? 'bg-amber-400' : 'bg-rose-500';
    const textTone = value >= 65 ? 'text-emerald-300' : value >= 35 ? 'text-amber-300' : 'text-rose-300';
    return (
        <div className="flex flex-col items-end gap-1 shrink-0 min-w-[96px]">
            <div className="flex items-center justify-between w-full gap-2 text-xs font-bold leading-none">
                <span className="text-slate-400">{label}</span>
                <span className={`tabular-nums font-black ${textTone}`}>{value}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div className={`h-full rounded-full transition-all duration-300 ${tone}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
            </div>
        </div>
    );
};

export const TransferNegotiationModal: React.FC<TransferNegotiationModalProps> = React.memo(({
    negotiatingPlayer,
    sellingTeam,
    myTeam,
    gameState,
    gameMode = 'REALISTIC' as GameMode,
    transferBudget,
    clubBalance,
    wageBudget,
    committedWages = 0,
    onFinalizeSigning,
    onFinalizeLoan,
    onLockout,
    onClose,
}) => {
    const normPlayerValue = useMemo(() => normalizeMonetaryValue(negotiatingPlayer.value, 1_000_000), [negotiatingPlayer.value]);
    const normBudget = useMemo(() => normalizeMonetaryValue(transferBudget, 0), [transferBudget]);
    const normBalance = useMemo(() => normalizeMonetaryValue(clubBalance, 0), [clubBalance]);
    const isFreeMode = gameMode === 'FREE';
    const maxAvailableCash = isFreeMode ? normBalance : Math.min(normBudget, normBalance);
    const isFreeAgent = !sellingTeam;

    const releaseClauseValue = useMemo(() => normalizeMonetaryValue(getPlayerReleaseClause(negotiatingPlayer)), [negotiatingPlayer]);
    const stanceInfo = useMemo(() => getClubStanceInfo(negotiatingPlayer, myTeam, sellingTeam), [negotiatingPlayer, myTeam, sellingTeam]);
    const estimatedDemand = useMemo(() => (isFreeAgent ? 0 : getEstimatedClubDemandV2(negotiatingPlayer, myTeam, sellingTeam)), [negotiatingPlayer, myTeam, sellingTeam, isFreeAgent]);

    const attractiveness = useMemo(() => evaluateTransferAttractiveness({
        player: negotiatingPlayer,
        buyingTeam: myTeam,
        sellingTeam,
        gameState,
        gameMode,
    }), [negotiatingPlayer, myTeam, sellingTeam, gameState, gameMode]);

    const [dealMode, setDealMode] = useState<'transfer' | 'loan'>('transfer');
    const [step, setStep] = useState<1 | 2 | 3>(() => (isFreeAgent ? 2 : 1));

    // Step 1: Club transfer
    const [offerFee, setOfferFee] = useState<number>(() => (isFreeAgent ? 0 : Math.min(Math.max(100_000, maxAvailableCash), estimatedDemand)));
    const [sellOnPct, setSellOnPct] = useState<SellOnOption>(0);
    const [clubPatience, setClubPatience] = useState<number>(stanceInfo.startingPatience);
    const [clubAttempts, setClubAttempts] = useState(0);
    const [isClubEvaluating, setIsClubEvaluating] = useState(false);
    const [agreedFee, setAgreedFee] = useState<number | null>(() => (isFreeAgent ? 0 : null));
    const [clubFeedback, setClubFeedback] = useState<{
        status: 'idle' | 'accepted' | 'counter' | 'rejected';
        message: string;
        counterFee?: number;
        counterSellOnPct?: SellOnOption;
    }>({ status: isFreeAgent ? 'accepted' : 'idle', message: '' });

    // Step 1 (Loan)
    const loanTerms = useMemo(() => computeSuggestedLoanTerms(negotiatingPlayer, myTeam, sellingTeam), [negotiatingPlayer, myTeam, sellingTeam]);
    const [loanFee, setLoanFee] = useState<number>(() => loanTerms.recommendedLoanFee);
    const [wageSharePct, setWageSharePct] = useState<number>(() => loanTerms.recommendedWageSharePct);
    const [includeOptionClause, setIncludeOptionClause] = useState(false);
    const [optionBuyFee, setOptionBuyFee] = useState<number>(() => loanTerms.recommendedOptionFee);
    const [loanFeedback, setLoanFeedback] = useState<{
        status: 'idle' | 'accepted' | 'counter' | 'rejected';
        message: string;
        counterLoanFee?: number;
        counterWageSharePct?: number;
        counterOptionFee?: number;
    }>({ status: 'idle', message: '' });

    // Step 2: Contract terms
    const [offeredYears, setOfferedYears] = useState<number>(3);
    const [offeredRole, setOfferedRole] = useState<SquadRole>(attractiveness.requiresKeyRole ? 'FirstTeam' : 'FirstTeam');
    const [releaseClauseTier, setReleaseClauseTier] = useState<ReleaseClauseTier>('standard');

    const clauseOption = RELEASE_CLAUSE_OPTIONS.find(o => o.id === releaseClauseTier) || RELEASE_CLAUSE_OPTIONS[1];
    const expectedWage = useMemo(() => {
        const base = getExpectedWage(negotiatingPlayer, myTeam.tier, offeredRole, myTeam.leagueId);
        return Math.max(1_000, Math.round((base * attractiveness.wageMultiplier * (1 + clauseOption.wageImpactPct)) / 500) * 500);
    }, [negotiatingPlayer, myTeam.tier, myTeam.leagueId, offeredRole, attractiveness.wageMultiplier, clauseOption.wageImpactPct]);

    const [offeredWage, setOfferedWage] = useState<number>(() => {
        const base = getExpectedWage(negotiatingPlayer, myTeam.tier, 'FirstTeam', myTeam.leagueId);
        return Math.max(1_000, Math.round((base * attractiveness.wageMultiplier) / 500) * 500);
    });
    const bonusPresets = useMemo(() => getDynamicSigningBonusPresets(expectedWage), [expectedWage]);
    const [offeredBonus, setOfferedBonus] = useState<number>(0);
    const [agentPatience, setAgentPatience] = useState<number>(100);
    const [agentAttempts, setAgentAttempts] = useState(0);
    const [isAgentEvaluating, setIsAgentEvaluating] = useState(false);
    const [isContractAgreed, setIsContractAgreed] = useState(false);
    const [agentFeedback, setAgentFeedback] = useState<{
        status: 'idle' | 'accepted' | 'counter' | 'rejected';
        message: string;
        counterWage?: number;
        counterYears?: number;
        counterBonus?: number;
    }>({ status: 'idle', message: '' });

    const sellOnDiscountPct = computeSellOnDiscountPct(negotiatingPlayer, sellOnPct);
    const discountedDemand = Math.round((estimatedDemand * (1 - sellOnDiscountPct / 100)) / 100_000) * 100_000;
    const feeStep = normPlayerValue < 2_000_000 ? 100_000 : normPlayerValue < 15_000_000 ? 250_000 : 1_000_000;
    const feeMin = Math.max(100_000, Math.round((normPlayerValue * 0.45) / 100_000) * 100_000);
    const feeMax = Math.max(feeMin + feeStep * 2, Math.round(Math.max(maxAvailableCash, releaseClauseValue, estimatedDemand * 1.35) / 100_000) * 100_000);

    const wageStep = expectedWage >= 50_000 ? 5_000 : expectedWage >= 12_000 ? 2_000 : 1_000;
    const wageMin = Math.max(1_000, Math.round((expectedWage * 0.55) / 500) * 500);
    const wageMax = Math.max(wageMin + wageStep * 4, Math.round((expectedWage * 1.65) / 500) * 500);
    const wageMargin = wageBudget !== undefined ? Math.max(0, wageBudget - committedWages) : undefined;

    const agentFee = useMemo(() => computeAgentFee({
        player: negotiatingPlayer,
        wage: offeredWage,
        signingBonus: offeredBonus,
        isFreeAgent,
        isRenewal: false,
    }), [negotiatingPlayer, offeredWage, offeredBonus, isFreeAgent]);

    const releaseClauseAmount = useMemo(
        () => computeReleaseClauseAmount(negotiatingPlayer, releaseClauseTier),
        [negotiatingPlayer, releaseClauseTier]
    );

    const totalOutlay = (agreedFee ?? offerFee) + offeredBonus + agentFee;
    const withinTransferCap = isFreeMode || totalOutlay <= normBudget;
    const withinWageCap = isFreeMode || wageBudget === undefined || committedWages + offeredWage <= wageBudget;
    const canAffordFee = offerFee <= normBalance && (isFreeMode || offerFee <= normBudget);
    const canAffordTotal = totalOutlay <= normBalance && withinTransferCap && withinWageCap;

    const activePatience = step === 1 ? clubPatience : agentPatience;
    const activePatienceLabel = step === 1 ? 'Club' : 'Agente';

    const handleSendClubOffer = async () => {
        if (!sellingTeam) return;
        setIsClubEvaluating(true);
        const nextAttempts = clubAttempts + 1;
        setClubAttempts(nextAttempts);

        const res = await generateTransferNegotiationResponse(
            negotiatingPlayer,
            offerFee,
            myTeam,
            sellingTeam,
            nextAttempts,
            gameMode,
            gameState,
            { sellOnPct, currentPatience: clubPatience }
        );
        setIsClubEvaluating(false);
        const nextP = res.patienceRemaining ?? clubPatience;
        setClubPatience(nextP);

        if (res.decision === 'accepted') {
            setAgreedFee(offerFee);
            setClubFeedback({ status: 'accepted', message: res.message });
            setStep(2);
        } else if (res.decision === 'rejected') {
            setClubFeedback({ status: 'rejected', message: res.message });
            if (nextP <= 0) onLockout?.(negotiatingPlayer.id, 4);
        } else {
            setClubFeedback({
                status: 'counter',
                message: res.message,
                counterFee: res.counterOffer ?? discountedDemand,
                counterSellOnPct: res.counterSellOnPct,
            });
        }
    };

    const handleAcceptClubCounter = () => {
        if (!clubFeedback.counterFee) return;
        const cFee = clubFeedback.counterFee;
        setOfferFee(cFee);
        if (clubFeedback.counterSellOnPct !== undefined) setSellOnPct(clubFeedback.counterSellOnPct);
        setAgreedFee(cFee);
        setClubFeedback({ status: 'accepted', message: `Acuerdo por ${formatCurrency(cFee)}.` });
        setStep(2);
    };

    const handleSendAgentOffer = async () => {
        setIsAgentEvaluating(true);
        const nextAttempts = agentAttempts + 1;
        setAgentAttempts(nextAttempts);

        const res = await generatePlayerContractNegotiationResponse(
            negotiatingPlayer,
            offeredWage,
            offeredYears,
            offeredRole,
            offeredBonus,
            myTeam,
            gameMode,
            {
                gameState,
                releaseClauseTier,
                currentPatience: agentPatience,
                attempts: nextAttempts,
            }
        );
        setIsAgentEvaluating(false);
        const nextP = res.patienceRemaining ?? agentPatience;
        setAgentPatience(nextP);

        if (res.decision === 'accepted') {
            setIsContractAgreed(true);
            setAgentFeedback({ status: 'accepted', message: res.message });
            setStep(3);
        } else if (res.decision === 'rejected') {
            setAgentFeedback({ status: 'rejected', message: res.message });
            if (nextP <= 0) onLockout?.(negotiatingPlayer.id, 4);
        } else {
            setAgentFeedback({
                status: 'counter',
                message: res.message,
                counterWage: res.counterOffer?.wage,
                counterYears: res.counterOffer?.contractYears,
                counterBonus: res.counterOffer?.signingBonus,
            });
        }
    };

    const handleAcceptAgentCounter = () => {
        if (!agentFeedback.counterWage) return;
        setOfferedWage(agentFeedback.counterWage);
        if (agentFeedback.counterYears) setOfferedYears(agentFeedback.counterYears);
        if (agentFeedback.counterBonus !== undefined) setOfferedBonus(agentFeedback.counterBonus);
        setIsContractAgreed(true);
        setAgentFeedback({ status: 'accepted', message: 'Condiciones aceptadas.' });
        setStep(3);
    };

    const handleSendLoanOffer = () => {
        if (!sellingTeam) return;
        const res = evaluateLoanProposal(
            negotiatingPlayer,
            myTeam,
            sellingTeam,
            { loanFee, wageSharePct, optionToBuyFee: includeOptionClause ? optionBuyFee : undefined },
            gameMode,
            gameState
        );
        setLoanFeedback({
            status: res.decision,
            message: res.message,
            counterLoanFee: res.counterLoanFee,
            counterWageSharePct: res.counterWageSharePct,
            counterOptionFee: res.counterOptionFee,
        });
    };

    const handleConfirmLoan = (feeVal = loanFee, shareVal = wageSharePct, optVal = includeOptionClause ? optionBuyFee : undefined) => {
        onFinalizeLoan?.({ player: negotiatingPlayer, loanFee: feeVal, wageSharePct: shareVal, optionToBuyFee: optVal });
    };

    const handleExecuteSigning = () => {
        if (agreedFee === null) return;
        onFinalizeSigning({
            player: negotiatingPlayer,
            fee: agreedFee,
            wage: offeredWage,
            contractYears: offeredYears,
            role: offeredRole,
            signingBonus: offeredBonus,
            agentFee,
            releaseClause: releaseClauseAmount,
            sellOnPct,
        });
    };

    const statusBadgeClass = attractiveness.status === 'interested'
        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
        : attractiveness.status === 'convincible'
            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
            : 'bg-rose-500/15 text-rose-300 border-rose-500/30';

    return (
        <Modal isOpen onClose={onClose} title={`Negociación: ${negotiatingPlayer.name}`} maxWidth="max-w-xl" hideHeader>
            <div className="w-full bg-[#0B0F19] text-white select-none">
                {/* 1. Broadcast Scoreboard Header */}
                <div className="px-4 sm:px-5 pt-4 pb-3.5 pr-12 border-b border-white/10 bg-[#0F1523] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <PlayerPhoto player={negotiatingPlayer} className="w-12 h-12 rounded-xl border border-white/15 shrink-0" />
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h2 className="text-base font-black text-white truncate">{negotiatingPlayer.name}</h2>
                                <span className="px-1.5 py-0.5 rounded bg-[var(--apex-gold)]/20 text-[var(--apex-gold)] border border-[var(--apex-gold)]/30 text-xs font-black tabular-nums shrink-0">
                                    {negotiatingPlayer.rating}
                                </span>
                            </div>
                            <div className="flex items-center gap-1.5 text-xs text-slate-300 mt-0.5 truncate">
                                <span className="font-bold">{negotiatingPlayer.position}</span>
                                <span className="text-slate-600">·</span>
                                <span className="tabular-nums">{getPlayerAge(negotiatingPlayer)}a</span>
                                <span className="text-slate-600">·</span>
                                <span className="tabular-nums text-sky-300 font-bold">POT {getPlayerPotential(negotiatingPlayer)}</span>
                                {sellingTeam && (
                                    <>
                                        <span className="text-slate-600">·</span>
                                        <span className="w-3.5 h-3.5 inline-flex shrink-0"><TeamLogo team={sellingTeam} /></span>
                                        <span className="truncate">{sellingTeam.shortName || sellingTeam.name}</span>
                                    </>
                                )}
                            </div>
                        </div>
                    </div>

                    {dealMode === 'transfer' && (
                        <PatienceMeter value={activePatience} label={activePatienceLabel} />
                    )}
                </div>

                {/* 2. Symmetrical 3-Step Bar */}
                <div className="grid grid-cols-3 border-b border-white/10 bg-black/30 text-xs font-bold">
                    {([
                        { id: 1 as const, label: isFreeAgent ? 'Libre' : '1. Club', done: agreedFee !== null, disabled: isFreeAgent },
                        { id: 2 as const, label: '2. Contrato', done: isContractAgreed, disabled: agreedFee === null },
                        { id: 3 as const, label: '3. Cierre', done: false, disabled: !isContractAgreed },
                    ]).map(item => {
                        const active = step === item.id;
                        return (
                            <button
                                key={item.id}
                                type="button"
                                disabled={item.disabled}
                                onClick={() => !item.disabled && setStep(item.id)}
                                className={`h-10 flex items-center justify-center gap-1.5 border-b-2 transition-colors ${
                                    active
                                        ? 'border-[var(--apex-gold)] text-[var(--apex-gold)] font-black'
                                        : item.done
                                            ? 'border-emerald-500/60 text-emerald-300 cursor-pointer'
                                            : 'border-transparent text-slate-400 disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed'
                                }`}
                            >
                                {item.done && !active && <Check className="w-3.5 h-3.5 shrink-0" />}
                                <span>{item.label}</span>
                            </button>
                        );
                    })}
                </div>

                {/* 3. Body */}
                <div className="p-4 sm:p-5 space-y-4">
                    {/* Compact Status Strip */}
                    <div className="flex items-center justify-between gap-2 text-xs">
                        <span className={`px-2.5 py-1 rounded-lg border font-bold ${statusBadgeClass}`}>
                            {attractiveness.badgeLabel} · {attractiveness.projectAppeal}/100
                        </span>
                        <span className="px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-300 font-bold">
                            {isFreeAgent ? 'Agente libre' : stanceInfo.label}
                        </span>
                    </div>

                    {/* Deal Mode Switch (Transfer vs Loan) */}
                    {!isFreeAgent && onFinalizeLoan && step === 1 && (
                        <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-white/5 border border-white/10">
                            <button
                                type="button"
                                onClick={() => setDealMode('transfer')}
                                className={`h-9 rounded-lg text-xs font-black uppercase tracking-wider cursor-pointer transition-colors ${
                                    dealMode === 'transfer' ? 'bg-white text-slate-950' : 'text-slate-300 hover:text-white'
                                }`}
                            >
                                Traspaso
                            </button>
                            <button
                                type="button"
                                onClick={() => setDealMode('loan')}
                                className={`h-9 rounded-lg text-xs font-black uppercase tracking-wider cursor-pointer transition-colors ${
                                    dealMode === 'loan' ? 'bg-[var(--apex-gold)] text-slate-950' : 'text-slate-300 hover:text-white'
                                }`}
                            >
                                Cesión (1 año)
                            </button>
                        </div>
                    )}

                    {/* LOAN VIEW */}
                    {!isFreeAgent && dealMode === 'loan' && step === 1 ? (
                        <div className="space-y-4">
                            {!loanTerms.isLoanEligible ? (
                                <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center gap-2.5 text-xs text-amber-200 font-semibold">
                                    <AlertCircle className="w-4 h-4 shrink-0 text-amber-400" />
                                    <span>{loanTerms.reason}</span>
                                </div>
                            ) : (
                                <>
                                    <div className="grid grid-cols-3 gap-2 text-center">
                                        <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                            <span className="text-xs text-slate-400 block">Cargo sug.</span>
                                            <span className="text-sm font-black text-white tabular-nums">{formatTransferFee(loanTerms.recommendedLoanFee)}</span>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                            <span className="text-xs text-slate-400 block">Salario</span>
                                            <span className="text-sm font-black text-emerald-300 tabular-nums">{wageSharePct}%</span>
                                        </div>
                                        <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                            <span className="text-xs text-slate-400 block">Opción</span>
                                            <span className="text-sm font-black text-[var(--apex-gold)] tabular-nums">
                                                {includeOptionClause ? formatTransferFee(optionBuyFee) : 'Sin opción'}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                                        <div>
                                            <div className="flex items-center justify-between text-xs mb-1">
                                                <label htmlFor="neg-loan-fee" className="font-bold text-slate-300">Cargo por cesión</label>
                                                <span className="text-sm font-black text-[var(--apex-gold)] tabular-nums">{formatCurrency(loanFee)}</span>
                                            </div>
                                            <input
                                                id="neg-loan-fee"
                                                type="range"
                                                min={0}
                                                max={Math.max(1_000_000, loanTerms.recommendedLoanFee * 3)}
                                                step={50_000}
                                                value={loanFee}
                                                aria-valuetext={formatCurrency(loanFee)}
                                                onChange={e => setLoanFee(Number(e.target.value))}
                                                style={sliderStyle(loanFee, 0, Math.max(1_000_000, loanTerms.recommendedLoanFee * 3))}
                                                className="apex-range"
                                            />
                                        </div>

                                        <div className="grid grid-cols-3 gap-2">
                                            {[50, 75, 100].map(pct => (
                                                <button
                                                    key={pct}
                                                    type="button"
                                                    onClick={() => setWageSharePct(pct)}
                                                    className={`h-9 rounded-lg text-xs font-black border cursor-pointer tabular-nums ${
                                                        wageSharePct === pct
                                                            ? 'bg-[var(--apex-gold)]/20 border-[var(--apex-gold)] text-[var(--apex-gold)]'
                                                            : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                                                    }`}
                                                >
                                                    {pct}% sal.
                                                </button>
                                            ))}
                                        </div>

                                        <div className="pt-2 border-t border-white/10 space-y-2">
                                            <label htmlFor="neg-loan-opt-toggle" className="flex items-center justify-between gap-2 text-xs font-bold text-slate-200 cursor-pointer">
                                                <span className="flex items-center gap-2">
                                                    <input
                                                        id="neg-loan-opt-toggle"
                                                        type="checkbox"
                                                        checked={includeOptionClause}
                                                        onChange={e => setIncludeOptionClause(e.target.checked)}
                                                        className="w-4 h-4 accent-[var(--apex-gold)] cursor-pointer"
                                                    />
                                                    Opción de compra
                                                </span>
                                                {includeOptionClause && <span className="font-black text-emerald-300 tabular-nums">{formatTransferFee(optionBuyFee)}</span>}
                                            </label>
                                            {includeOptionClause && (
                                                <input
                                                    aria-label="Monto opción de compra"
                                                    type="range"
                                                    min={Math.max(250_000, Math.round(normPlayerValue * 0.7))}
                                                    max={Math.max(2_000_000, Math.round(normPlayerValue * 1.8))}
                                                    step={100_000}
                                                    value={optionBuyFee}
                                                    aria-valuetext={formatTransferFee(optionBuyFee)}
                                                    onChange={e => setOptionBuyFee(Number(e.target.value))}
                                                    style={sliderStyle(optionBuyFee, Math.max(250_000, Math.round(normPlayerValue * 0.7)), Math.max(2_000_000, Math.round(normPlayerValue * 1.8)), '#34d399')}
                                                    className="apex-range"
                                                />
                                            )}
                                        </div>
                                    </div>

                                    {loanFeedback.status !== 'idle' && (
                                        <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                                            loanFeedback.status === 'accepted' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                                : loanFeedback.status === 'counter' ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                                                    : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                                        }`}>
                                            <span className="font-semibold">{loanFeedback.message}</span>
                                            {loanFeedback.status === 'accepted' && (
                                                <button type="button" onClick={() => handleConfirmLoan()} className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-black uppercase text-xs shrink-0 cursor-pointer">
                                                    Confirmar
                                                </button>
                                            )}
                                            {loanFeedback.status === 'counter' && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const cFee = loanFeedback.counterLoanFee ?? loanFee;
                                                        const cWage = loanFeedback.counterWageSharePct ?? wageSharePct;
                                                        const cOpt = loanFeedback.counterOptionFee;
                                                        handleConfirmLoan(cFee, cWage, cOpt);
                                                    }}
                                                    className="px-3 py-1.5 rounded-lg bg-[var(--apex-gold)] text-slate-950 font-black uppercase text-xs shrink-0 cursor-pointer"
                                                >
                                                    Aceptar
                                                </button>
                                            )}
                                        </div>
                                    )}

                                    {loanFeedback.status !== 'accepted' && (
                                        <button
                                            type="button"
                                            onClick={handleSendLoanOffer}
                                            disabled={!isFreeMode && (loanFee > normBalance || loanFee > normBudget)}
                                            className="w-full h-11 rounded-xl bg-[var(--apex-gold)] hover:brightness-105 text-slate-950 font-black text-xs uppercase tracking-wider disabled:opacity-40 cursor-pointer"
                                        >
                                            Solicitar Cesión
                                        </button>
                                    )}
                                </>
                            )}
                        </div>
                    ) : step === 1 ? (
                        /* STEP 1: CLUB TRANSFER */
                        <div className="space-y-4">
                            <div className="grid grid-cols-3 gap-2 text-center">
                                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Tasación</span>
                                    <span className="text-sm font-black text-white tabular-nums">{formatTransferFee(normPlayerValue)}</span>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Pretensión</span>
                                    <span className="text-sm font-black text-[var(--apex-gold)] tabular-nums">{formatTransferFee(discountedDemand)}</span>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Disponible</span>
                                    <span className="text-sm font-black text-emerald-300 tabular-nums">{formatTransferFee(maxAvailableCash)}</span>
                                </div>
                            </div>

                            <div className="p-4 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <label htmlFor="neg-club-fee" className="text-xs font-bold text-slate-300">Oferta inicial</label>
                                    <span className="text-xl font-black text-[var(--apex-gold)] tabular-nums">{formatCurrency(offerFee)}</span>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        aria-label="Reducir oferta"
                                        onClick={() => setOfferFee(prev => Math.max(feeMin, prev - feeStep))}
                                        className="w-10 h-10 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                                    >
                                        <Minus className="w-4 h-4" />
                                    </button>
                                    <input
                                        id="neg-club-fee"
                                        type="range"
                                        min={feeMin}
                                        max={feeMax}
                                        step={feeStep}
                                        value={Math.min(feeMax, Math.max(feeMin, offerFee))}
                                        aria-valuetext={formatCurrency(offerFee)}
                                        onChange={e => setOfferFee(Number(e.target.value))}
                                        style={sliderStyle(offerFee, feeMin, feeMax)}
                                        className="apex-range flex-1"
                                    />
                                    <button
                                        type="button"
                                        aria-label="Aumentar oferta"
                                        onClick={() => setOfferFee(prev => Math.min(feeMax, prev + feeStep))}
                                        className="w-10 h-10 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                                    >
                                        <Plus className="w-4 h-4" />
                                    </button>
                                </div>

                                <div className="grid grid-cols-3 gap-2">
                                    <button type="button" onClick={() => setOfferFee(normPlayerValue)} className="h-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer">
                                        Valor
                                    </button>
                                    <button type="button" onClick={() => setOfferFee(discountedDemand)} className="h-9 rounded-lg bg-[var(--apex-gold)]/15 hover:bg-[var(--apex-gold)]/25 border border-[var(--apex-gold)]/35 text-xs font-black text-[var(--apex-gold)] cursor-pointer">
                                        Pretensión
                                    </button>
                                    <button type="button" onClick={() => setOfferFee(releaseClauseValue)} className="h-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-sky-300 cursor-pointer">
                                        Cláusula
                                    </button>
                                </div>

                                {/* Future Sell-On Clause */}
                                <div className="pt-2.5 border-t border-white/10 space-y-2">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-slate-300">Plusvalía futura al club vendedor</span>
                                        <span className="font-black text-emerald-300 tabular-nums">
                                            {sellOnDiscountPct > 0 ? `-${sellOnDiscountPct}% efectivo hoy` : 'Sin cláusula'}
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-4 gap-1.5">
                                        {SELL_ON_OPTIONS.map(opt => (
                                            <button
                                                key={opt.pct}
                                                type="button"
                                                onClick={() => setSellOnPct(opt.pct)}
                                                className={`h-9 rounded-lg text-xs font-black border cursor-pointer transition-colors ${
                                                    sellOnPct === opt.pct
                                                        ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-300'
                                                        : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Concise 1-line feedback */}
                            {clubFeedback.status !== 'idle' && (
                                <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                                    clubFeedback.status === 'accepted' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                        : clubFeedback.status === 'counter' ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                                            : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                                }`}>
                                    <span className="font-semibold">{clubFeedback.message}</span>
                                    {clubFeedback.status === 'counter' && clubFeedback.counterFee && (
                                        <button
                                            type="button"
                                            onClick={handleAcceptClubCounter}
                                            className="px-3 py-1.5 rounded-lg bg-[var(--apex-gold)] text-slate-950 font-black text-xs uppercase shrink-0 cursor-pointer"
                                        >
                                            Aceptar {formatTransferFee(clubFeedback.counterFee)}
                                        </button>
                                    )}
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-2.5">
                                <button type="button" onClick={onClose} className="h-11 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-bold text-xs uppercase tracking-wider cursor-pointer">
                                    Salir
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSendClubOffer}
                                    disabled={isClubEvaluating || !canAffordFee || clubFeedback.status === 'rejected'}
                                    className="h-11 rounded-xl bg-[var(--apex-gold)] hover:brightness-105 text-slate-950 font-black text-xs uppercase tracking-wider disabled:opacity-40 cursor-pointer"
                                >
                                    {isClubEvaluating ? 'Evaluando...' : !canAffordFee ? 'Sin fondos' : 'Enviar oferta'}
                                </button>
                            </div>
                        </div>
                    ) : step === 2 ? (
                        /* STEP 2: CONTRACT TERMS */
                        <div className="space-y-4">
                            <div className="grid grid-cols-3 gap-2 text-center">
                                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Esperado</span>
                                    <span className="text-sm font-black text-white tabular-nums">{formatWeeklyWage(expectedWage)}</span>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Margen sal.</span>
                                    <span className={`text-sm font-black tabular-nums ${wageMargin === undefined || wageMargin >= offeredWage ? 'text-emerald-300' : 'text-rose-300'}`}>
                                        {wageMargin !== undefined ? formatWeeklyWage(wageMargin) : 'Libre'}
                                    </span>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Com. agente</span>
                                    <span className="text-sm font-black text-amber-300 tabular-nums">{formatTransferFee(agentFee)}</span>
                                </div>
                            </div>

                            {/* Wage Slider */}
                            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                    <label htmlFor="neg-wage" className="text-xs font-bold text-slate-300">Salario semanal</label>
                                    <div className="flex items-center gap-2">
                                        <button type="button" onClick={() => setOfferedWage(expectedWage)} className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-xs font-black cursor-pointer">
                                            Ideal
                                        </button>
                                        <span className="text-base font-black text-emerald-300 tabular-nums">{formatWeeklyWage(offeredWage)}</span>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        aria-label="Reducir salario"
                                        onClick={() => setOfferedWage(prev => Math.max(wageMin, prev - wageStep))}
                                        className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                                    >
                                        <Minus className="w-4 h-4" />
                                    </button>
                                    <input
                                        id="neg-wage"
                                        type="range"
                                        min={wageMin}
                                        max={wageMax}
                                        step={wageStep}
                                        value={Math.min(wageMax, Math.max(wageMin, offeredWage))}
                                        aria-valuetext={formatWeeklyWage(offeredWage)}
                                        onChange={e => setOfferedWage(Number(e.target.value))}
                                        style={sliderStyle(offeredWage, wageMin, wageMax, '#34d399')}
                                        className="apex-range flex-1"
                                    />
                                    <button
                                        type="button"
                                        aria-label="Aumentar salario"
                                        onClick={() => setOfferedWage(prev => Math.min(wageMax, prev + wageStep))}
                                        className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                                    >
                                        <Plus className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            {/* Symmetrical 2x2 Term Matrix */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                                    <span className="text-xs font-bold text-slate-300 block">Duración</span>
                                    <div className="grid grid-cols-5 gap-1">
                                        {[1, 2, 3, 4, 5].map(yrs => (
                                            <button
                                                key={yrs}
                                                type="button"
                                                onClick={() => setOfferedYears(yrs)}
                                                className={`h-9 rounded-lg text-xs font-black cursor-pointer ${
                                                    offeredYears === yrs ? 'bg-[var(--apex-gold)] text-slate-950' : 'bg-white/5 text-slate-300 hover:text-white'
                                                }`}
                                            >
                                                {yrs}a
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                                    <span className="text-xs font-bold text-slate-300 block">Rol</span>
                                    <div className="grid grid-cols-2 gap-1">
                                        {ROLE_LABELS.map(r => (
                                            <button
                                                key={r.id}
                                                type="button"
                                                onClick={() => setOfferedRole(r.id)}
                                                className={`h-8 rounded-lg text-xs font-bold cursor-pointer ${
                                                    offeredRole === r.id ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'bg-white/5 text-slate-300 hover:text-white'
                                                }`}
                                            >
                                                {r.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                                    <span className="text-xs font-bold text-slate-300 block">Prima de firma</span>
                                    <div className="grid grid-cols-4 gap-1">
                                        {bonusPresets.map(b => (
                                            <button
                                                key={b.weeks}
                                                type="button"
                                                onClick={() => setOfferedBonus(b.value)}
                                                className={`h-9 rounded-lg text-xs font-bold border cursor-pointer tabular-nums ${
                                                    offeredBonus === b.value
                                                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200 font-black'
                                                        : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                                                }`}
                                            >
                                                {b.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                                    <div className="flex items-center justify-between text-xs">
                                        <span className="font-bold text-slate-300">Cláusula</span>
                                        <span className="text-slate-400 tabular-nums">{formatTransferFee(releaseClauseAmount)}</span>
                                    </div>
                                    <div className="grid grid-cols-4 gap-1">
                                        {RELEASE_CLAUSE_OPTIONS.map(opt => (
                                            <button
                                                key={opt.id}
                                                type="button"
                                                title={opt.hint}
                                                onClick={() => setReleaseClauseTier(opt.id)}
                                                className={`h-9 rounded-lg text-xs font-bold border cursor-pointer tabular-nums ${
                                                    releaseClauseTier === opt.id
                                                        ? 'bg-sky-500/20 border-sky-400/50 text-sky-200 font-black'
                                                        : 'bg-white/5 border-white/10 text-slate-300 hover:text-white'
                                                }`}
                                            >
                                                {opt.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {agentFeedback.status !== 'idle' && (
                                <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                                    agentFeedback.status === 'accepted' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                        : agentFeedback.status === 'counter' ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                                            : 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                                }`}>
                                    <span className="font-semibold">{agentFeedback.message}</span>
                                    {agentFeedback.status === 'counter' && agentFeedback.counterWage && (
                                        <button
                                            type="button"
                                            onClick={handleAcceptAgentCounter}
                                            className="px-3 py-1.5 rounded-lg bg-[var(--apex-gold)] text-slate-950 font-black text-xs uppercase shrink-0 cursor-pointer"
                                        >
                                            Aceptar
                                        </button>
                                    )}
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-2.5">
                                <button type="button" onClick={onClose} className="h-11 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-bold text-xs uppercase tracking-wider cursor-pointer">
                                    Salir
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSendAgentOffer}
                                    disabled={isAgentEvaluating || agentFeedback.status === 'rejected'}
                                    className="h-11 rounded-xl bg-[var(--apex-gold)] hover:brightness-105 text-slate-950 font-black text-xs uppercase tracking-wider disabled:opacity-40 cursor-pointer"
                                >
                                    {isAgentEvaluating ? 'Negociando...' : 'Proponer contrato'}
                                </button>
                            </div>
                        </div>
                    ) : (
                        /* STEP 3: EXECUTIVE CLOSING SHEET */
                        <div className="space-y-4">
                            <div className="rounded-xl bg-white/[0.03] border border-white/10 divide-y divide-white/5 text-xs">
                                {[
                                    ['Traspaso', isFreeAgent ? '€0 (Libre)' : formatCurrency(agreedFee ?? offerFee)],
                                    ['Plusvalía futura', sellOnPct > 0 ? `${sellOnPct}% club origen` : 'Ninguna'],
                                    ['Prima + Comisión agente', `${formatCurrency(offeredBonus)} + ${formatCurrency(agentFee)}`],
                                    ['Salario × Duración', `${formatWeeklyWage(offeredWage)} · ${offeredYears} años`],
                                    ['Cláusula de rescisión', formatCurrency(releaseClauseAmount)],
                                    ['Rol acordado', ROLE_LABELS.find(r => r.id === offeredRole)?.label || offeredRole],
                                ].map(([k, v]) => (
                                    <div key={k} className="flex items-center justify-between px-4 py-2.5">
                                        <span className="text-slate-400 font-semibold">{k}</span>
                                        <span className="text-white font-black tabular-nums">{v}</span>
                                    </div>
                                ))}
                                <div className="flex items-center justify-between px-4 py-3 bg-emerald-500/10">
                                    <span className="text-emerald-200 font-black uppercase tracking-wider">Desembolso inicial</span>
                                    <span className="text-base text-emerald-300 font-black tabular-nums">{formatCurrency(totalOutlay)}</span>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2.5">
                                <button type="button" onClick={() => setStep(2)} className="h-11 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-bold text-xs uppercase tracking-wider cursor-pointer">
                                    Volver
                                </button>
                                <button
                                    type="button"
                                    onClick={handleExecuteSigning}
                                    disabled={!canAffordTotal}
                                    className="h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
                                >
                                    <PenTool className="w-4 h-4" />
                                    <span>{canAffordTotal ? 'Firmar jugador' : !withinWageCap ? 'Tope salarial' : 'Sin presupuesto'}</span>
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </Modal>
    );
});
