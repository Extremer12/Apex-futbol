import React, { useEffect, useMemo, useState } from 'react';
import { GameMode, Player, SquadRole, Team } from '../../types';
import { GameAction } from '../../state/reducer';
import { Modal } from './Modal';
import { AlertCircle, Minus, PenTool, Plus } from 'lucide-react';
import { formatCurrency, formatTransferFee, formatWeeklyWage } from '../../utils';
import { getExpectedWage } from '../../utils/playerUtils';
import { generatePlayerContractNegotiationResponse } from '../../services/gameLogic';
import {
    RELEASE_CLAUSE_OPTIONS,
    type ReleaseClauseTier,
    computeAgentFee,
    computeReleaseClauseAmount,
    getDynamicSigningBonusPresets,
} from '../../services/negotiationEngine';
import { PlayerPhoto } from '../../data/teams/helpers';

interface ContractRenewalModalProps {
    open: boolean;
    player: Player;
    team: Team;
    balance: number;
    wageBudget?: number;
    isInFirstTeam: boolean;
    gameMode?: GameMode;
    dispatch: React.Dispatch<GameAction>;
    onRenewed: (message: string) => void;
    onClose: () => void;
}

const ROLE_OPTIONS: Array<{ id: SquadRole; label: string }> = [
    { id: 'Key', label: 'Clave' },
    { id: 'FirstTeam', label: 'Titular' },
    { id: 'Rotation', label: 'Rotación' },
    { id: 'Prospect', label: 'Promesa' },
];

const sliderStyle = (val: number, min: number, max: number, color = '#34d399'): React.CSSProperties => ({
    ['--attr-min' as string]: min,
    ['--attr-max' as string]: max,
    ['--control-value' as string]: Math.min(max, Math.max(min, val)),
    ['--slider-fill-color' as string]: color,
});

export const ContractRenewalModal: React.FC<ContractRenewalModalProps> = ({
    open,
    player,
    team,
    balance,
    wageBudget,
    isInFirstTeam,
    gameMode = 'REALISTIC',
    dispatch,
    onRenewed,
    onClose,
}) => {
    const initialRole: SquadRole = player.preferredRole || (player.rating >= 82 ? 'Key' : player.rating >= 74 ? 'FirstTeam' : 'Rotation');
    const [proposedRole, setProposedRole] = useState<SquadRole>(initialRole);
    const [yearsBonus, setYearsBonus] = useState<number>(2);
    const [releaseClauseTier, setReleaseClauseTier] = useState<ReleaseClauseTier>('standard');
    const [patience, setPatience] = useState<number>(100);
    const [attempts, setAttempts] = useState<number>(0);

    const isFreeMode = gameMode === 'FREE';
    const moraleBlocked = !isFreeMode && (player.morale === 'Enojado' || Boolean(player.requestedTransfer));
    const unhappyPremium = !isFreeMode && player.morale === 'Descontento' ? 1.22 : 1.0;
    const clauseOption = RELEASE_CLAUSE_OPTIONS.find(o => o.id === releaseClauseTier) || RELEASE_CLAUSE_OPTIONS[1];

    const expectedWage = useMemo(() => {
        const base = getExpectedWage(player, team.tier, proposedRole, team.leagueId);
        return Math.max(1_000, Math.round((base * unhappyPremium * (1 + clauseOption.wageImpactPct)) / 500) * 500);
    }, [player, team.tier, proposedRole, team.leagueId, unhappyPremium, clauseOption.wageImpactPct]);

    const bonusPresets = useMemo(() => getDynamicSigningBonusPresets(expectedWage), [expectedWage]);
    const [offeredWage, setOfferedWage] = useState<number>(() => Math.max(player.wage, expectedWage));
    const [renewalBonus, setRenewalBonus] = useState<number>(0);
    const [isEvaluating, setIsEvaluating] = useState(false);
    const [feedback, setFeedback] = useState<{
        status: 'idle' | 'accepted' | 'counter' | 'rejected';
        message: string;
        counterWage?: number;
        counterBonus?: number;
    }>({ status: 'idle', message: '' });

    useEffect(() => {
        if (open) {
            setProposedRole(initialRole);
            setYearsBonus(2);
            setReleaseClauseTier('standard');
            setPatience(100);
            setAttempts(0);
            const initExp = getExpectedWage(player, team.tier, initialRole, team.leagueId);
            setOfferedWage(Math.max(player.wage, Math.round(initExp * unhappyPremium / 500) * 500));
            setRenewalBonus(0);
            setFeedback({ status: 'idle', message: '' });
        }
    }, [open, player.id]);

    const agentFee = useMemo(() => computeAgentFee({
        player,
        wage: offeredWage,
        signingBonus: renewalBonus,
        isRenewal: true,
    }), [player, offeredWage, renewalBonus]);

    const releaseClauseAmount = useMemo(
        () => computeReleaseClauseAmount(player, releaseClauseTier),
        [player, releaseClauseTier]
    );

    const committedWages = useMemo(() => team.squad.reduce((s, p) => s + (p.wage || 0), 0), [team.squad]);
    const wageDelta = isInFirstTeam ? (offeredWage - player.wage) : 0;
    const wageMargin = wageBudget !== undefined ? Math.max(0, wageBudget - committedWages) : undefined;
    const exceedsWageCap = !isFreeMode && isInFirstTeam && wageBudget !== undefined && wageDelta > 0 && committedWages + wageDelta > wageBudget;
    const totalUpfront = renewalBonus + agentFee;
    const exceedsBalance = totalUpfront > balance;
    const canSubmit = !moraleBlocked && !exceedsWageCap && !exceedsBalance && feedback.status !== 'rejected' && feedback.status !== 'accepted';

    const wageStep = expectedWage >= 40_000 ? 5_000 : expectedWage >= 10_000 ? 2_000 : 1_000;
    const wageMin = Math.max(1_000, Math.round(Math.min(player.wage, expectedWage) * 0.7 / 500) * 500);
    const wageMax = Math.max(wageMin + wageStep * 4, Math.round(expectedWage * 1.65 / 500) * 500);

    const finalizeRenewal = (finalWage: number, finalYears: number, finalBonus: number, finalAgentFee: number) => {
        dispatch({
            type: 'RENEW_PLAYER_CONTRACT',
            payload: {
                playerId: player.id,
                contractYearsBonus: finalYears,
                wageMultiplier: 1,
                newWage: finalWage,
                role: proposedRole,
                renewalBonus: finalBonus,
                agentFee: finalAgentFee,
                releaseClause: releaseClauseAmount,
            },
        });
        onRenewed(`Contrato renovado: ${player.name} (+${finalYears}a · ${formatWeeklyWage(finalWage)}).`);
        onClose();
    };

    const handleSendProposal = async () => {
        if (!canSubmit) return;
        setIsEvaluating(true);
        const nextAttempts = attempts + 1;
        setAttempts(nextAttempts);

        const res = await generatePlayerContractNegotiationResponse(
            player,
            offeredWage,
            yearsBonus,
            proposedRole,
            renewalBonus,
            team,
            gameMode === 'FREE' ? 'FREE' : 'REALISTIC',
            {
                isRenewal: true,
                releaseClauseTier,
                currentPatience: patience,
                attempts: nextAttempts,
            }
        );
        setIsEvaluating(false);
        setPatience(res.patienceRemaining ?? patience);

        if (res.decision === 'accepted') {
            setFeedback({ status: 'accepted', message: res.message });
            finalizeRenewal(offeredWage, yearsBonus, renewalBonus, res.agentFee ?? agentFee);
        } else if (res.decision === 'rejected') {
            setFeedback({ status: 'rejected', message: res.message });
        } else {
            setFeedback({
                status: 'counter',
                message: res.message,
                counterWage: res.counterOffer?.wage,
                counterBonus: res.counterOffer?.signingBonus,
            });
        }
    };

    const handleAcceptCounter = () => {
        const cWage = feedback.counterWage ?? offeredWage;
        const cBonus = feedback.counterBonus ?? renewalBonus;
        const cAgentFee = computeAgentFee({ player, wage: cWage, signingBonus: cBonus, isRenewal: true });
        if ((!isFreeMode && isInFirstTeam && wageBudget !== undefined && (committedWages + (cWage - player.wage) > wageBudget)) || (cBonus + cAgentFee) > balance) {
            setFeedback({ status: 'rejected', message: 'La contraoferta supera el presupuesto disponible.' });
            return;
        }
        finalizeRenewal(cWage, yearsBonus, cBonus, cAgentFee);
    };

    if (!open) return null;

    const patienceTone = patience >= 65 ? 'bg-emerald-400' : patience >= 35 ? 'bg-amber-400' : 'bg-rose-500';
    const moraleClass = player.morale === 'Enojado' ? 'text-rose-300 bg-rose-500/15 border-rose-500/30'
        : player.morale === 'Descontento' ? 'text-amber-300 bg-amber-500/15 border-amber-500/30'
            : 'text-emerald-300 bg-emerald-500/15 border-emerald-500/30';

    return (
        <Modal isOpen={open} onClose={onClose} title={`Renovar: ${player.name}`} maxWidth="max-w-lg" hideHeader>
            <div className="bg-[#0B0F19] text-white">
                {/* Header */}
                <div className="px-4 sm:px-5 pt-4 pb-3.5 pr-12 border-b border-white/10 bg-[#0F1523] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <PlayerPhoto player={player} className="w-11 h-11 rounded-xl border border-white/15 shrink-0" />
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h2 className="text-base font-black text-white truncate">{player.name}</h2>
                                <span className="px-1.5 py-0.5 rounded bg-[var(--apex-gold)]/20 text-[var(--apex-gold)] border border-[var(--apex-gold)]/30 text-xs font-black tabular-nums shrink-0">
                                    {player.rating}
                                </span>
                            </div>
                            <div className="flex items-center gap-2 text-xs mt-0.5">
                                <span className="text-slate-300 font-semibold">{player.contractYears}a restantes</span>
                                <span className={`px-2 py-0.5 rounded border text-xs font-bold ${moraleClass}`}>{player.morale}</span>
                            </div>
                        </div>
                    </div>
                    {!moraleBlocked && (
                        <div className="flex flex-col items-end gap-1 min-w-[84px] shrink-0">
                            <span className="text-xs font-bold text-slate-400 tabular-nums">Agente {patience}%</span>
                            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                                <div className={`h-full rounded-full transition-all ${patienceTone}`} style={{ width: `${patience}%` }} />
                            </div>
                        </div>
                    )}
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                    {moraleBlocked ? (
                        <div className="space-y-4">
                            <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-start gap-3">
                                <AlertCircle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
                                <div className="space-y-1 text-xs">
                                    <p className="font-black text-rose-200 uppercase tracking-wider">Renovación bloqueada</p>
                                    <p className="text-slate-200 leading-relaxed">
                                        {player.name} se niega a negociar mientras esté en conflicto con el club. Dale minutos y mejora su ánimo antes de reabrir charlas.
                                    </p>
                                </div>
                            </div>
                            <button type="button" onClick={onClose} className="w-full h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white font-black text-xs uppercase tracking-wider cursor-pointer">
                                Entendido
                            </button>
                        </div>
                    ) : (
                        <>
                            {/* 3-Column Metrics */}
                            <div className="grid grid-cols-3 gap-2 text-center">
                                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Actual</span>
                                    <span className="text-sm font-black text-white tabular-nums">{formatWeeklyWage(player.wage)}</span>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Pretensión</span>
                                    <span className="text-sm font-black text-[var(--apex-gold)] tabular-nums">{formatWeeklyWage(expectedWage)}</span>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Margen sal.</span>
                                    <span className={`text-sm font-black tabular-nums ${exceedsWageCap ? 'text-rose-300' : 'text-emerald-300'}`}>
                                        {wageMargin !== undefined ? formatWeeklyWage(wageMargin) : 'Libre'}
                                    </span>
                                </div>
                            </div>

                            {/* Wage Slider */}
                            <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                    <label htmlFor="ren-wage" className="font-bold text-slate-300">Nuevo salario semanal</label>
                                    <span className="text-base font-black text-emerald-300 tabular-nums">{formatWeeklyWage(offeredWage)}</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        aria-label="Reducir salario"
                                        onClick={() => setOfferedWage(v => Math.max(wageMin, v - wageStep))}
                                        className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                                    >
                                        <Minus className="w-4 h-4" />
                                    </button>
                                    <input
                                        id="ren-wage"
                                        type="range"
                                        min={wageMin}
                                        max={wageMax}
                                        step={wageStep}
                                        value={Math.min(wageMax, Math.max(wageMin, offeredWage))}
                                        aria-valuetext={formatWeeklyWage(offeredWage)}
                                        onChange={e => setOfferedWage(Number(e.target.value))}
                                        style={sliderStyle(offeredWage, wageMin, wageMax)}
                                        className="apex-range flex-1"
                                    />
                                    <button
                                        type="button"
                                        aria-label="Aumentar salario"
                                        onClick={() => setOfferedWage(v => Math.min(wageMax, v + wageStep))}
                                        className="w-9 h-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                                    >
                                        <Plus className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>

                            {/* Symmetrical 2x2 Matrix */}
                            <div className="grid grid-cols-2 gap-3">
                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                                    <span className="text-xs font-bold text-slate-300 block">Extensión</span>
                                    <div className="grid grid-cols-4 gap-1">
                                        {[1, 2, 3, 4].map(y => (
                                            <button
                                                key={y}
                                                type="button"
                                                onClick={() => setYearsBonus(y)}
                                                className={`h-9 rounded-lg text-xs font-black cursor-pointer ${
                                                    yearsBonus === y ? 'bg-[var(--apex-gold)] text-slate-950' : 'bg-white/5 text-slate-300 hover:text-white'
                                                }`}
                                            >
                                                +{y}a
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                                    <span className="text-xs font-bold text-slate-300 block">Rol</span>
                                    <div className="grid grid-cols-2 gap-1">
                                        {ROLE_OPTIONS.map(r => (
                                            <button
                                                key={r.id}
                                                type="button"
                                                onClick={() => setProposedRole(r.id)}
                                                className={`h-8 rounded-lg text-xs font-bold cursor-pointer ${
                                                    proposedRole === r.id ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'bg-white/5 text-slate-300 hover:text-white'
                                                }`}
                                            >
                                                {r.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-2">
                                    <span className="text-xs font-bold text-slate-300 block">Prima</span>
                                    <div className="grid grid-cols-4 gap-1">
                                        {bonusPresets.map(b => (
                                            <button
                                                key={b.weeks}
                                                type="button"
                                                onClick={() => setRenewalBonus(b.value)}
                                                className={`h-9 rounded-lg text-xs font-bold border cursor-pointer tabular-nums ${
                                                    renewalBonus === b.value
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

                            <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.02] border border-white/10 text-xs">
                                <span className="text-slate-400 font-semibold">Desembolso hoy (Prima + Agente)</span>
                                <span className={`font-black tabular-nums ${exceedsBalance ? 'text-rose-300' : 'text-white'}`}>
                                    {formatCurrency(totalUpfront)}
                                </span>
                            </div>

                            {feedback.status !== 'idle' && (
                                <div className={`p-3 rounded-xl border flex items-center justify-between gap-3 text-xs ${
                                    feedback.status === 'counter' ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                                        : feedback.status === 'rejected' ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                                            : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                                }`}>
                                    <span className="font-semibold">{feedback.message}</span>
                                    {feedback.status === 'counter' && (
                                        <button type="button" onClick={handleAcceptCounter} className="px-3 py-1.5 rounded-lg bg-[var(--apex-gold)] text-slate-950 font-black uppercase text-xs shrink-0 cursor-pointer">
                                            Aceptar
                                        </button>
                                    )}
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-2.5">
                                <button type="button" onClick={onClose} className="h-11 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-bold text-xs uppercase tracking-wider cursor-pointer">
                                    Cancelar
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSendProposal}
                                    disabled={!canSubmit || isEvaluating}
                                    className="h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs uppercase tracking-wider disabled:opacity-40 cursor-pointer flex items-center justify-center gap-2"
                                >
                                    <PenTool className="w-4 h-4" />
                                    <span>{isEvaluating ? 'Evaluando...' : exceedsWageCap ? 'Tope salarial' : exceedsBalance ? 'Sin caja' : 'Proponer'}</span>
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </Modal>
    );
};
