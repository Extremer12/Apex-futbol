import React, { useState, useEffect, useId } from 'react';
import { formatCurrencyShort, formatWeeklyWage } from '../../../utils';
import { ArrowRightLeft, Info, Wallet } from 'lucide-react';

interface BudgetAllocationSliderProps {
    balance: number;
    transferBudget: number;
    wageBudget: number;
    committedWages: number;
    safetyReserve?: number;
    onSetBudgetAllocation: (transferBudget: number, wageBudget: number) => void;
    onInjectCashToBudget?: (amount: number, target: 'transfers' | 'wages') => void;
    compact?: boolean;
}

export const BudgetAllocationSlider: React.FC<BudgetAllocationSliderProps> = React.memo(({
    balance,
    transferBudget,
    wageBudget,
    committedWages,
    safetyReserve = 0,
    onSetBudgetAllocation,
    onInjectCashToBudget,
    compact = false,
}) => {
    const sliderId = useId();
    const totalPool = Math.max(committedWages * 52, transferBudget + (wageBudget * 52));
    const minWageCap = committedWages;
    const maxWageCap = Math.max(minWageCap, Math.floor(totalPool / 52));
    const [draftWageBudget, setDraftWageBudget] = useState<number>(wageBudget);

    useEffect(() => {
        setDraftWageBudget(wageBudget);
    }, [wageBudget]);

    const clampedDraftWage = Math.max(minWageCap, Math.min(maxWageCap, Math.round(draftWageBudget)));
    const projectedTransferBudget = Math.max(0, Math.round(totalPool - (clampedDraftWage * 52)));
    const hasChanges =
        Math.abs(clampedDraftWage - wageBudget) >= 500 ||
        Math.abs(projectedTransferBudget - transferBudget) >= 25_000;

    const span = Math.max(1, maxWageCap - minWageCap);
    const progressPct = maxWageCap > minWageCap
        ? Math.min(100, Math.max(0, ((clampedDraftWage - minWageCap) / span) * 100))
        : 0;

    const handleApply = () => {
        if (!hasChanges) return;
        onSetBudgetAllocation(projectedTransferBudget, clampedDraftWage);
    };

    return (
        <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3.5">
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                <div className="flex items-center gap-2 min-w-0">
                    <ArrowRightLeft className="w-4 h-4 text-[var(--apex-gold)] shrink-0" />
                    <h3 className="text-xs font-black uppercase tracking-wider text-white truncate">
                        Reparto Ejecutivo: Fichajes ↔ Masa Salarial
                    </h3>
                </div>
                <span className="text-[10px] font-bold text-slate-400 shrink-0 tabular-nums">
                    Comprometido: <strong className="text-white">{formatWeeklyWage(committedWages)}</strong>
                </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Presupuesto Fichajes
                    </span>
                    <span className="text-base font-black text-[var(--apex-gold)] tabular-nums">
                        {formatCurrencyShort(projectedTransferBudget)}
                    </span>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                        Tope Salarial/sem
                    </span>
                    <span className="text-base font-black text-emerald-400 tabular-nums">
                        {formatWeeklyWage(clampedDraftWage)}
                    </span>
                </div>
            </div>

            <div className="space-y-1.5">
                <label htmlFor={sliderId} className="sr-only">
                    Deslizador de reparto entre presupuesto de fichajes y tope salarial semanal
                </label>
                <input
                    id={sliderId}
                    type="range"
                    min={minWageCap}
                    max={maxWageCap}
                    step={Math.max(500, Math.round(span / 40) || 500)}
                    value={clampedDraftWage}
                    onChange={(e) => setDraftWageBudget(Number(e.target.value))}
                    disabled={maxWageCap <= minWageCap}
                    aria-valuetext={`Tope salarial ${formatWeeklyWage(clampedDraftWage)}, presupuesto fichajes ${formatCurrencyShort(projectedTransferBudget)}`}
                    style={{ '--slider-progress': `${progressPct.toFixed(1)}%` } as React.CSSProperties}
                    className="apex-budget-slider"
                />
                <div className="flex justify-between text-[10px] font-bold text-slate-400 gap-2">
                    <span>← Priorizar Fichajes</span>
                    <span className="tabular-nums text-emerald-300">
                        Margen libre: {formatWeeklyWage(Math.max(0, clampedDraftWage - committedWages))}
                    </span>
                    <span>Priorizar Salarios →</span>
                </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
                {[
                    { label: 'Máx. Fichajes', val: minWageCap },
                    { label: 'Equilibrado', val: Math.round(minWageCap + span * 0.5) },
                    { label: 'Máx. Salarios', val: maxWageCap },
                ].map(opt => (
                    <button
                        key={opt.label}
                        type="button"
                        onClick={() => setDraftWageBudget(opt.val)}
                        disabled={maxWageCap <= minWageCap}
                        className="py-1.5 rounded-xl text-[11px] font-bold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        {opt.label}
                    </button>
                ))}
            </div>

            <button
                type="button"
                onClick={handleApply}
                disabled={!hasChanges}
                className={`w-full h-11 rounded-xl font-black text-xs uppercase tracking-wider transition-colors ${
                    hasChanges
                        ? 'bg-[var(--apex-gold)] hover:bg-[var(--apex-gold-light)] text-slate-950 cursor-pointer'
                        : 'bg-white/5 text-slate-500 cursor-not-allowed'
                }`}
            >
                {hasChanges ? 'Aplicar Nuevo Reparto' : 'Reparto Actual Vigente'}
            </button>

            {!compact && onInjectCashToBudget && (() => {
                const maxInjectable = Math.max(0, balance - safetyReserve);
                const currentPool = transferBudget + Math.max(0, (wageBudget - committedWages) * 52);
                const headroom = Math.max(0, maxInjectable - currentPool);
                if (headroom < 100_000) return null;
                const stepQuarter = Math.floor(headroom * 0.25);
                const stepHalf = Math.floor(headroom * 0.50);
                return (
                    <div className="p-3.5 rounded-2xl bg-emerald-500/[0.06] border border-emerald-500/25 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-black uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                                <Wallet className="w-3.5 h-3.5" /> Liberar Reservas de Tesorería al Presupuesto
                            </span>
                            <span className="text-[11px] font-black text-white tabular-nums">
                                Disponible: {formatCurrencyShort(headroom)}
                            </span>
                        </div>
                        <p className="text-[10px] text-slate-400">
                            Reserva mínima protegida por la Junta: <strong className="text-slate-200">{formatCurrencyShort(safetyReserve)}</strong>.
                        </p>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            <button
                                type="button"
                                onClick={() => onInjectCashToBudget(stepQuarter, 'transfers')}
                                className="py-2 px-2.5 rounded-xl text-[11px] font-black bg-white/5 hover:bg-white/10 text-[var(--apex-gold)] border border-white/10 cursor-pointer"
                            >
                                +{formatCurrencyShort(stepQuarter)} Fichajes
                            </button>
                            <button
                                type="button"
                                onClick={() => onInjectCashToBudget(stepHalf, 'transfers')}
                                className="py-2 px-2.5 rounded-xl text-[11px] font-black bg-white/5 hover:bg-white/10 text-[var(--apex-gold)] border border-white/10 cursor-pointer"
                            >
                                +{formatCurrencyShort(stepHalf)} Fichajes
                            </button>
                            <button
                                type="button"
                                onClick={() => onInjectCashToBudget(stepQuarter, 'wages')}
                                className="py-2 px-2.5 rounded-xl text-[11px] font-black bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 cursor-pointer"
                            >
                                +{formatCurrencyShort(Math.floor(stepQuarter / 52))}/sem Salarios
                            </button>
                            <button
                                type="button"
                                onClick={() => onInjectCashToBudget(stepHalf, 'wages')}
                                className="py-2 px-2.5 rounded-xl text-[11px] font-black bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-300 border border-emerald-500/30 cursor-pointer"
                            >
                                +{formatCurrencyShort(Math.floor(stepHalf / 52))}/sem Salarios
                            </button>
                        </div>
                    </div>
                );
            })()}

            {!compact && (
                <div className="flex items-start gap-2 text-[11px] text-slate-400 bg-white/[0.03] p-3 rounded-xl border border-white/5">
                    <Info className="w-4 h-4 text-[var(--apex-gold)] shrink-0 mt-0.5" />
                    <span>
                        Tesorería real: <strong className="text-white">{formatCurrencyShort(balance)}</strong>. Mover techos entre fichajes y salarios nunca crea dinero ficticio en caja.
                    </span>
                </div>
            )}
        </div>
    );
});
