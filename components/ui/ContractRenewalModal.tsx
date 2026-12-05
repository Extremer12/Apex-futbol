import React, { useState, useMemo, useEffect } from 'react';
import { GameMode, Player, SquadRole, Team } from '../../types';
import { GameAction } from '../../state/reducer';
import { Modal } from './Modal';
import { Check, AlertCircle, DollarSign, PenTool, Shield } from 'lucide-react';
import { formatCurrency, formatWeeklyWage } from '../../utils';
import { getExpectedWage } from '../../utils/playerUtils';
import { generatePlayerContractNegotiationResponse } from '../../services/gameLogic';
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

const ROLE_OPTIONS: { id: SquadRole; label: string }[] = [
    { id: 'Key', label: 'Clave' },
    { id: 'FirstTeam', label: 'Titular' },
    { id: 'Rotation', label: 'Rotación' },
    { id: 'Prospect', label: 'Promesa' },
];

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
    const expectedWage = useMemo(
        () => getExpectedWage(player, team.tier, proposedRole, team.leagueId),
        [player, team.tier, proposedRole, team.leagueId]
    );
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
            const initExp = getExpectedWage(player, team.tier, initialRole, team.leagueId);
            setOfferedWage(Math.max(player.wage, initExp));
            setRenewalBonus(0);
            setFeedback({ status: 'idle', message: '' });
        }
    }, [open, player.id]);

    const committedWages = useMemo(() => team.squad.reduce((s, p) => s + (p.wage || 0), 0), [team.squad]);
    const wageDelta = isInFirstTeam ? (offeredWage - player.wage) : 0;
    const isFreeMode = gameMode === 'FREE';
    const exceedsWageCap = !isFreeMode && isInFirstTeam && wageBudget !== undefined && wageDelta > 0 && (committedWages + wageDelta > wageBudget);
    const exceedsBalance = renewalBonus > 0 && renewalBonus > balance;
    const canSubmit = !exceedsWageCap && !exceedsBalance && feedback.status !== 'rejected' && feedback.status !== 'accepted';

    const wageStep = expectedWage >= 40_000 ? 5_000 : expectedWage >= 10_000 ? 2_000 : 1_000;

    const finalizeRenewal = (finalWage: number, finalYears: number, finalBonus: number) => {
        dispatch({
            type: 'RENEW_PLAYER_CONTRACT',
            payload: {
                playerId: player.id,
                contractYearsBonus: finalYears,
                wageMultiplier: 1,
                newWage: finalWage,
                role: proposedRole,
                renewalBonus: finalBonus
            }
        });
        onRenewed(`Contrato de ${player.name} renovado (+${finalYears}a · ${formatWeeklyWage(finalWage)}).`);
        onClose();
    };

    const handleSendProposal = async () => {
        if (!canSubmit) return;
        setIsEvaluating(true);
        const res = await generatePlayerContractNegotiationResponse(
            player,
            offeredWage,
            yearsBonus,
            proposedRole,
            renewalBonus,
            team,
            gameMode === 'FREE' ? 'FREE' : 'REALISTIC',
            { isRenewal: true }
        );
        setIsEvaluating(false);

        if (res.decision === 'accepted') {
            setFeedback({ status: 'accepted', message: res.message });
            finalizeRenewal(offeredWage, yearsBonus, renewalBonus);
        } else if (res.decision === 'rejected') {
            setFeedback({ status: 'rejected', message: res.message });
        } else {
            setFeedback({
                status: 'counter',
                message: res.message,
                counterWage: res.counterOffer?.wage,
                counterBonus: res.counterOffer?.signingBonus
            });
        }
    };

    const handleAcceptCounter = () => {
        if (!feedback.counterWage) return;
        const cWage = feedback.counterWage;
        const cBonus = feedback.counterBonus ?? renewalBonus;
        const cDelta = isInFirstTeam ? (cWage - player.wage) : 0;
        if (!isFreeMode && isInFirstTeam && wageBudget !== undefined && committedWages + cDelta > wageBudget) {
            setFeedback({
                status: 'rejected',
                message: `La contraoferta (${formatWeeklyWage(cWage)}) supera tu Tope Salarial disponible. Libera margen en Finanzas.`
            });
            return;
        }
        if (cBonus > balance) {
            setFeedback({
                status: 'rejected',
                message: `No hay liquidez suficiente en caja (${formatCurrency(balance)}) para cubrir la prima de ${formatCurrency(cBonus)}.`
            });
            return;
        }
        finalizeRenewal(cWage, yearsBonus, cBonus);
    };

    if (!open) return null;

    return (
        <Modal isOpen={open} onClose={onClose} title={`Renovación · ${player.name}`} maxWidth="max-w-lg">
            <div className="space-y-4">
                {/* Player Header */}
                <div className="flex items-center gap-3 p-3 rounded-2xl bg-white/[0.03] border border-white/10">
                    <PlayerPhoto player={player} className="w-12 h-12 rounded-xl shrink-0" />
                    <div className="min-w-0 flex-1">
                        <div className="text-sm font-black text-white truncate">{player.name}</div>
                        <div className="text-[11px] text-slate-400">
                            {player.rating} OVR · Salario actual: <strong className="text-white">{formatWeeklyWage(player.wage)}</strong> · Queda {player.contractYears}a
                        </div>
                    </div>
                    {wageBudget !== undefined && isInFirstTeam && (
                        <div className="text-right shrink-0">
                            <span className="text-[9px] uppercase font-bold text-slate-400 block">Margen Salarial</span>
                            <span className={`text-xs font-black tabular-nums ${committedWages <= wageBudget ? 'text-emerald-400' : 'text-rose-400'}`}>
                                {formatWeeklyWage(Math.max(0, wageBudget - committedWages))}
                            </span>
                        </div>
                    )}
                </div>

                {/* Wage Offer */}
                <div className="p-3.5 rounded-2xl bg-black/40 border border-white/10 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                        <span className="font-bold text-slate-400 flex items-center gap-1.5">
                            <DollarSign className="w-3.5 h-3.5 text-emerald-400" />
                            Nuevo Salario Semanal
                        </span>
                        <span className="text-slate-400">
                            Pretensión: <strong className="text-white">{formatWeeklyWage(expectedWage)}</strong>
                        </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={() => setOfferedWage(w => Math.max(1_000, w - wageStep))}
                            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                        >
                            -{formatCurrency(wageStep)}
                        </button>
                        <span className={`text-lg font-black tabular-nums ${offeredWage >= expectedWage ? 'text-emerald-400' : 'text-[var(--apex-gold)]'}`}>
                            {formatWeeklyWage(offeredWage)}
                        </span>
                        <button
                            type="button"
                            onClick={() => setOfferedWage(w => w + wageStep)}
                            className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                        >
                            +{formatCurrency(wageStep)}
                        </button>
                    </div>
                </div>

                {/* Years & Role */}
                <div className="grid grid-cols-2 gap-3">
                    <div className="p-3 rounded-2xl bg-black/40 border border-white/10 space-y-2">
                        <span className="text-[11px] font-bold text-slate-400 block">Extensión</span>
                        <div className="grid grid-cols-4 gap-1">
                            {[1, 2, 3, 4].map(yr => (
                                <button
                                    key={yr}
                                    type="button"
                                    onClick={() => setYearsBonus(yr)}
                                    className={`py-1.5 rounded-lg text-xs font-black cursor-pointer ${yearsBonus === yr ? 'bg-[var(--apex-gold)] text-slate-950' : 'bg-white/5 text-slate-300'}`}
                                >
                                    +{yr}a
                                </button>
                            ))}
                        </div>
                    </div>
                    <div className="p-3 rounded-2xl bg-black/40 border border-white/10 space-y-2">
                        <span className="text-[11px] font-bold text-slate-400 block">Rol Comprometido</span>
                        <div className="grid grid-cols-2 gap-1">
                            {ROLE_OPTIONS.map(r => (
                                <button
                                    key={r.id}
                                    type="button"
                                    onClick={() => setProposedRole(r.id)}
                                    className={`py-1 rounded-lg text-[10px] font-bold cursor-pointer ${proposedRole === r.id ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'bg-white/5 text-slate-300'}`}
                                >
                                    {r.label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* Signing Bonus */}
                <div className="p-3 rounded-2xl bg-black/40 border border-white/10 space-y-2">
                    <div className="flex justify-between text-xs">
                        <span className="font-bold text-slate-400">Prima de Renovación</span>
                        <span className="font-black text-amber-400">{renewalBonus > 0 ? formatCurrency(renewalBonus) : 'Sin prima'}</span>
                    </div>
                    <div className="grid grid-cols-4 gap-1.5">
                        {[0, 100_000, 250_000, 500_000].map(b => (
                            <button
                                key={b}
                                type="button"
                                onClick={() => setRenewalBonus(b)}
                                className={`py-1 rounded-lg text-xs font-bold border cursor-pointer ${renewalBonus === b ? 'bg-amber-500/20 text-amber-300 border-amber-500/40' : 'bg-white/5 text-slate-400 border-white/5'}`}
                            >
                                {b === 0 ? '€0' : formatCurrency(b)}
                            </button>
                        ))}
                    </div>
                </div>

                {/* Agent Response */}
                {feedback.status === 'counter' && feedback.counterWage && (
                    <div className="p-3.5 rounded-2xl bg-yellow-500/10 border border-yellow-500/30 space-y-2">
                        <p className="text-xs text-yellow-200">{feedback.message}</p>
                        <button
                            type="button"
                            onClick={handleAcceptCounter}
                            className="w-full py-2 rounded-xl bg-[var(--apex-gold)] hover:bg-yellow-400 text-slate-950 font-black text-xs uppercase cursor-pointer"
                        >
                            Aceptar {formatWeeklyWage(feedback.counterWage)}
                            {feedback.counterBonus ? ` + ${formatCurrency(feedback.counterBonus)}` : ''}
                        </button>
                    </div>
                )}

                {feedback.status === 'rejected' && (
                    <div className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-300 font-semibold">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        <span>{feedback.message}</span>
                    </div>
                )}

                {(exceedsWageCap || exceedsBalance) && (
                    <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 flex items-center gap-2 text-xs text-rose-300 font-semibold">
                        <Shield className="w-4 h-4 shrink-0" />
                        <span>
                            {exceedsWageCap
                                ? 'Supera tu Tope Salarial semanal. Ajusta el reparto en Finanzas o baja el salario.'
                                : 'Saldo en tesorería insuficiente para abonar la prima de renovación.'}
                        </span>
                    </div>
                )}

                <button
                    type="button"
                    disabled={!canSubmit || isEvaluating}
                    onClick={handleSendProposal}
                    className="w-full h-11 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:bg-white/5 disabled:text-slate-500 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer"
                >
                    <PenTool className="w-4 h-4" />
                    <span>{isEvaluating ? 'Consultando al Agente…' : `Enviar Propuesta (+${yearsBonus}a)`}</span>
                </button>
            </div>
        </Modal>
    );
};
