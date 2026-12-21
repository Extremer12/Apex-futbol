import React, { useMemo } from 'react';
import { ClubMembership, FinancialFairPlayState, FinancialLedgerEntry, MembershipPolicy, Player } from '../../../types';
import {
    FFP_WAGE_SEVERE_RATIO,
    FFP_WAGE_WARNING_RATIO,
    FinancialBreakdown,
    FinancialHealthEvaluation,
} from '../../../services/economy';
import { MEMBERSHIP_POLICY_META } from '../../../services/membership';
import { formatCurrencyShort, formatWeeklyWage } from '../../../utils';
import {
    ChevronRight,
    ChevronDown,
    Clock,
    PenTool,
    ShieldCheck,
    ShieldAlert,
    Users,
} from 'lucide-react';
import { BudgetAllocationSlider } from './BudgetAllocationSlider';
import { FinancialLedgerCard } from './FinancialLedgerCard';

interface FinancesOverviewTabProps {
    balance: number;
    transferBudget: number;
    wageBudget: number;
    committedWages: number;
    safetyReserve?: number;
    netIncome: number;
    netIncomeWithoutMatchday: number;
    totalDebt: number;
    activeLoansCount: number;
    breakdown: FinancialBreakdown;
    health: FinancialHealthEvaluation;
    ffp: FinancialFairPlayState;
    ledger: FinancialLedgerEntry[];
    expiringPlayers: Player[];
    balanceHistory: number[];
    membership?: ClubMembership;
    membershipPolicy?: MembershipPolicy;
    fanApprovalRating?: number;
    onSetBudgetAllocation: (transferBudget: number, wageBudget: number) => void;
    onInjectCashToBudget?: (amount: number, target: 'transfers' | 'wages') => void;
    onRenewPlayerContract: (player: Player) => void;
    onNavigateToStrategy: () => void;
    onNavigateToBanking: () => void;
}

const BreakdownBar: React.FC<{
    label: string;
    amount: number;
    total: number;
    barClass: string;
}> = ({ label, amount, total, barClass }) => {
    const pct = total > 0 ? Math.min(100, Math.round((amount / total) * 100)) : 0;
    return (
        <div className="space-y-1.5">
            <div className="flex justify-between items-center text-xs">
                <span className="text-slate-300 font-medium truncate pr-2">{label}</span>
                <span className="font-bold text-white shrink-0 tabular-nums">{formatCurrencyShort(amount)}</span>
            </div>
            <div className="w-full bg-white/5 h-1.5 rounded-full overflow-hidden">
                <div className={`${barClass} h-full rounded-full transition-all duration-500`} style={{ width: `${pct}%` }} />
            </div>
        </div>
    );
};

export const FinancesOverviewTab: React.FC<FinancesOverviewTabProps> = React.memo(({
    balance,
    transferBudget,
    wageBudget,
    committedWages,
    safetyReserve = 0,
    netIncome,
    netIncomeWithoutMatchday,
    totalDebt,
    activeLoansCount,
    breakdown,
    health,
    ffp,
    ledger,
    expiringPlayers,
    balanceHistory,
    membership,
    membershipPolicy = 'standard',
    fanApprovalRating = 60,
    onSetBudgetAllocation,
    onInjectCashToBudget,
    onRenewPlayerContract,
    onNavigateToStrategy,
    onNavigateToBanking
}) => {
    const totalIncome =
        breakdown.matchdayRevenue +
        breakdown.sponsorshipRevenue +
        breakdown.tvRevenue +
        (breakdown.membershipRevenue || 0) +
        (breakdown.prizeMoneyRevenue || 0) +
        (breakdown.merchandisingRevenue || 0) +
        (breakdown.transferRevenue || 0);

    const totalExpenses =
        breakdown.wageExpenses +
        breakdown.coachExpenses +
        breakdown.stadiumExpenses +
        (breakdown.facilitiesExpenses || 0) +
        breakdown.operationalExpenses +
        (breakdown.loanExpenses || 0) +
        (breakdown.youthAcademyExpenses || 0) +
        (breakdown.merchandisingExpenses || 0) +
        (breakdown.winBonusExpenses || 0);

    const sparklinePath = useMemo(() => {
        if (!balanceHistory || balanceHistory.length < 2) return null;
        const pts = balanceHistory.slice(-20);
        const min = Math.min(...pts);
        const max = Math.max(...pts);
        const range = max - min || 1;
        const width = 220;
        const height = 24;
        return pts
            .map((val, idx) => {
                const x = (idx / (pts.length - 1)) * width;
                const y = height - ((val - min) / range) * (height - 4) - 2;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
    }, [balanceHistory]);

    const ratioPct = Math.round((ffp.wageToRevenueRatio || 0) * 100);
    const limitPct = Math.round(FFP_WAGE_WARNING_RATIO * 100);
    const criticalPct = Math.round(FFP_WAGE_SEVERE_RATIO * 100);
    const meterWidth = Math.min(100, Math.max(4, ratioPct));
    const barTone = ffp.status === 'ultimatum' || ffp.status === 'embargo'
        ? 'bg-rose-500'
        : ffp.status === 'warning' || ratioPct > limitPct
            ? 'bg-amber-400'
            : 'bg-emerald-400';

    const freeWageRoom = Math.max(0, wageBudget - committedWages);

    return (
        <div className="space-y-4">
            {/* 1. HERO 3-KPI STRIP: Caja · Flujo Semanal · Salud FFP */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Caja */}
                <div className="apex-card p-4 rounded-2xl border-t-2 border-emerald-500 flex flex-col justify-between">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Caja</span>
                        <span className="text-xs font-bold text-slate-400">
                            {totalDebt > 0 ? `Deuda ${formatCurrencyShort(totalDebt)}` : 'Sin deuda'}
                        </span>
                    </div>
                    <div className="text-2xl font-black text-white tracking-tight tabular-nums mt-1">
                        {formatCurrencyShort(balance)}
                    </div>
                    {sparklinePath ? (
                        <svg className="w-full h-5 mt-2 overflow-visible" viewBox="0 0 220 24" aria-hidden="true">
                            <polyline
                                fill="none"
                                stroke={balance >= 0 ? '#10B981' : '#F43F5E'}
                                strokeWidth="2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                points={sparklinePath}
                            />
                        </svg>
                    ) : (
                        <span className="text-xs text-slate-400 mt-1">Liquidez disponible</span>
                    )}
                </div>

                {/* Flujo Semanal */}
                <div className={`apex-card p-4 rounded-2xl border-t-2 ${netIncome >= 0 ? 'border-sky-400' : 'border-rose-500'} flex flex-col justify-between`}>
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black uppercase tracking-wider text-slate-300">Flujo Semanal</span>
                        <button
                            type="button"
                            onClick={onNavigateToBanking}
                            className="inline-flex items-center gap-0.5 text-xs font-bold text-sky-400 hover:underline cursor-pointer"
                        >
                            <span>{activeLoansCount > 0 ? `${activeLoansCount} créditos` : 'Banca'}</span>
                            <ChevronRight className="w-3.5 h-3.5" />
                        </button>
                    </div>
                    <div className={`text-2xl font-black tracking-tight tabular-nums mt-1 ${netIncome >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {netIncome >= 0 ? '+' : ''}{formatCurrencyShort(netIncome)}
                    </div>
                    <div className="text-xs text-slate-400 mt-1">
                        Sin taquilla:{' '}
                        <strong className={netIncomeWithoutMatchday >= 0 ? 'text-slate-200' : 'text-rose-400'}>
                            {netIncomeWithoutMatchday >= 0 ? '+' : ''}{formatCurrencyShort(netIncomeWithoutMatchday)}
                        </strong>
                    </div>
                </div>

                {/* Salud + Semáforo FFP */}
                <div className="apex-card p-4 rounded-2xl border-t-2 border-[var(--apex-gold)] flex flex-col justify-between">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <span
                                className="px-2 py-0.5 rounded-lg font-black text-xs"
                                style={{ backgroundColor: `${health.color}20`, color: health.color, border: `1px solid ${health.color}40` }}
                            >
                                {health.grade}
                            </span>
                            <span className="text-xs font-black uppercase tracking-wider text-slate-300">Salud FFP</span>
                        </div>
                        {ffp.status === 'compliant' ? (
                            <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-400">
                                <ShieldCheck className="w-3.5 h-3.5" /> En Regla
                            </span>
                        ) : (
                            <span className={`inline-flex items-center gap-1 text-xs font-black ${ffp.status === 'warning' ? 'text-amber-300' : 'text-rose-400'}`}>
                                <ShieldAlert className="w-3.5 h-3.5" />
                                {ffp.status === 'warning' ? 'Alerta' : ffp.status === 'embargo' ? 'Embargo' : `Ultimátum ${ffp.ultimatumWeeksLeft ?? 3}s`}
                            </span>
                        )}
                    </div>

                    <div className="mt-2 space-y-1.5">
                        <div className="flex items-baseline justify-between text-xs">
                            <span className="text-slate-400">Masa salarial</span>
                            <span className="font-black tabular-nums text-white">
                                <span className={ratioPct > limitPct ? 'text-rose-400' : 'text-emerald-400'}>{ratioPct}%</span>
                                <span className="text-slate-500 font-semibold"> / {limitPct}%</span>
                            </span>
                        </div>
                        <div className="relative w-full h-2 rounded-full bg-white/10 overflow-hidden">
                            <div className={`h-full rounded-full transition-all duration-500 ${barTone}`} style={{ width: `${meterWidth}%` }} />
                            <span className="absolute inset-y-0 w-0.5 bg-amber-300/80" style={{ left: `${limitPct}%` }} />
                            <span className="absolute inset-y-0 w-0.5 bg-rose-400/90" style={{ left: `${criticalPct}%` }} />
                        </div>
                    </div>
                </div>
            </div>

            {/* 2. TARJETA ÚNICA: ¿QUÉ PUEDO GASTAR? (Presupuesto + Reparto + Liberar Reservas) */}
            <section className="space-y-2">
                <div className="grid grid-cols-2 gap-2.5">
                    <div className="apex-card p-3.5 rounded-2xl flex items-center justify-between gap-2">
                        <div>
                            <span className="text-xs font-bold text-slate-400 block">Para Fichajes</span>
                            <span className="text-lg sm:text-xl font-black text-[var(--apex-gold)] tabular-nums">
                                {formatCurrencyShort(transferBudget)}
                            </span>
                        </div>
                    </div>
                    <div className="apex-card p-3.5 rounded-2xl flex items-center justify-between gap-2">
                        <div>
                            <span className="text-xs font-bold text-slate-400 block">Margen Salarial/sem</span>
                            <span className="text-lg sm:text-xl font-black text-emerald-400 tabular-nums">
                                +{formatWeeklyWage(freeWageRoom)}
                            </span>
                        </div>
                    </div>
                </div>

                <BudgetAllocationSlider
                    balance={balance}
                    transferBudget={transferBudget}
                    wageBudget={wageBudget}
                    committedWages={committedWages}
                    safetyReserve={safetyReserve}
                    onSetBudgetAllocation={onSetBudgetAllocation}
                    onInjectCashToBudget={onInjectCashToBudget}
                />
            </section>

            {/* 3. ACCIÓN RÁPIDA: SOCIOS + CONTRATOS POR VENCER */}
            {membership && (
                <div className="apex-card p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-2 border-emerald-400">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
                            <Users className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-sm font-black text-white tabular-nums">
                                    {membership.activeMembers.toLocaleString()} Socios
                                </span>
                                {membership.lastWeeklyDelta !== 0 && (
                                    <span className={`px-2 py-0.5 rounded-md text-xs font-black tabular-nums ${
                                        membership.lastWeeklyDelta > 0 ? 'bg-emerald-500/10 text-emerald-400' : 'bg-rose-500/10 text-rose-400'
                                    }`}>
                                        {membership.lastWeeklyDelta > 0 ? '+' : ''}{membership.lastWeeklyDelta.toLocaleString()}
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-slate-400 truncate mt-0.5">
                                {MEMBERSHIP_POLICY_META[membershipPolicy]?.label} · Aprobación {fanApprovalRating}%
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <span className="text-sm font-black text-emerald-400 tabular-nums">
                            +{formatCurrencyShort(breakdown.membershipRevenue || 0)}/sem
                        </span>
                        <button
                            type="button"
                            onClick={onNavigateToStrategy}
                            className="min-h-[44px] px-3.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-white transition-colors cursor-pointer"
                        >
                            Ajustar cuota
                        </button>
                    </div>
                </div>
            )}

            {expiringPlayers.length > 0 && (
                <div className="apex-card p-4 rounded-2xl space-y-3 border-l-2 border-amber-400">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                            <span className="text-xs font-black uppercase tracking-wider text-white">
                                Contratos por Vencer ({expiringPlayers.length})
                            </span>
                        </div>
                        <span className="text-xs text-slate-400">1 año o menos</span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {expiringPlayers.slice(0, 6).map(p => (
                            <div
                                key={p.id}
                                className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-2.5"
                            >
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-xs font-black text-white shrink-0">
                                            {p.rating}
                                        </span>
                                        <span className="text-xs font-black text-white truncate">{p.name}</span>
                                    </div>
                                    <div className="text-xs text-slate-400 mt-0.5">
                                        <span className={(p.contractYears || 0) <= 0 ? 'text-rose-400 font-bold' : 'text-amber-300 font-bold'}>
                                            {(p.contractYears || 0) <= 0 ? 'Vence ya' : '1 año'}
                                        </span>
                                        <span> · {formatWeeklyWage(p.wage)}</span>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => onRenewPlayerContract(p)}
                                    className="min-h-[40px] px-3 rounded-xl bg-[var(--apex-gold)]/15 hover:bg-[var(--apex-gold)]/25 border border-[var(--apex-gold)]/35 text-[var(--apex-gold)] text-xs font-black uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer"
                                >
                                    <PenTool className="w-3.5 h-3.5" />
                                    <span>Renovar</span>
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {/* 4. DETALLE SEMANAL PLEGABLE (<details> nativo accesible) */}
            <details className="group apex-card rounded-2xl overflow-hidden">
                <summary className="list-none cursor-pointer p-4 flex items-center justify-between gap-3 hover:bg-white/[0.03] transition-colors select-none">
                    <div className="flex items-center gap-2 min-w-0">
                        <ChevronDown className="w-4 h-4 text-[var(--apex-gold)] shrink-0 transition-transform duration-200 -rotate-90 group-open:rotate-0" />
                        <span className="text-xs font-black uppercase tracking-wider text-white">
                            Ver detalle semanal y movimientos
                        </span>
                    </div>
                    <span className="text-xs font-bold tabular-nums text-slate-400 shrink-0">
                        <span className="text-emerald-400">+{formatCurrencyShort(totalIncome)}</span>
                        {' / '}
                        <span className="text-rose-400">-{formatCurrencyShort(totalExpenses)}</span>
                    </span>
                </summary>

                <div className="p-4 pt-0 space-y-4 border-t border-white/10">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-3">
                        <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                            <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                <span className="text-xs font-black uppercase tracking-wider text-emerald-400">Ingresos Semanales</span>
                                <span className="text-sm font-black text-emerald-400 tabular-nums">{formatCurrencyShort(totalIncome)}/sem</span>
                            </div>
                            <div className="space-y-2.5">
                                <BreakdownBar label="Socios y Abonos" amount={breakdown.membershipRevenue || 0} total={totalIncome} barClass="bg-teal-400" />
                                <BreakdownBar label="Taquilla" amount={breakdown.matchdayRevenue} total={totalIncome} barClass="bg-emerald-400" />
                                <BreakdownBar label="Patrocinios" amount={breakdown.sponsorshipRevenue} total={totalIncome} barClass="bg-[var(--apex-gold)]" />
                                <BreakdownBar label="Derechos de TV" amount={breakdown.tvRevenue} total={totalIncome} barClass="bg-sky-400" />
                                {(breakdown.merchandisingRevenue || 0) > 0 && (
                                    <BreakdownBar label="Museo, Tienda y Marketing" amount={breakdown.merchandisingRevenue || 0} total={totalIncome} barClass="bg-purple-400" />
                                )}
                                {(breakdown.prizeMoneyRevenue || 0) > 0 && (
                                    <BreakdownBar label="Premios de Copa" amount={breakdown.prizeMoneyRevenue || 0} total={totalIncome} barClass="bg-amber-400" />
                                )}
                            </div>
                        </div>

                        <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
                            <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                <span className="text-xs font-black uppercase tracking-wider text-rose-400">Gastos Semanales</span>
                                <span className="text-sm font-black text-rose-400 tabular-nums">{formatCurrencyShort(totalExpenses)}/sem</span>
                            </div>
                            <div className="space-y-2.5">
                                <BreakdownBar label="Salarios del plantel" amount={breakdown.wageExpenses} total={totalExpenses} barClass="bg-rose-500" />
                                <BreakdownBar label="Cuerpo técnico y ojeo" amount={breakdown.coachExpenses} total={totalExpenses} barClass="bg-orange-400" />
                                <BreakdownBar label="Mantenimiento estadio" amount={breakdown.stadiumExpenses} total={totalExpenses} barClass="bg-amber-400" />
                                {(breakdown.facilitiesExpenses || 0) > 0 && (
                                    <BreakdownBar label="Complejos del club" amount={breakdown.facilitiesExpenses || 0} total={totalExpenses} barClass="bg-indigo-400" />
                                )}
                                <BreakdownBar label="Operativos y socios" amount={breakdown.operationalExpenses} total={totalExpenses} barClass="bg-slate-400" />
                                {(breakdown.loanExpenses || 0) > 0 && (
                                    <BreakdownBar label="Cuotas de préstamos" amount={breakdown.loanExpenses || 0} total={totalExpenses} barClass="bg-rose-400" />
                                )}
                                {(breakdown.youthAcademyExpenses || 0) > 0 && (
                                    <BreakdownBar label="Inversión en cantera" amount={breakdown.youthAcademyExpenses || 0} total={totalExpenses} barClass="bg-sky-400" />
                                )}
                                {(breakdown.merchandisingExpenses || 0) > 0 && (
                                    <BreakdownBar label="Campañas comerciales" amount={breakdown.merchandisingExpenses || 0} total={totalExpenses} barClass="bg-purple-400" />
                                )}
                                {(breakdown.winBonusExpenses || 0) > 0 && (
                                    <BreakdownBar label="Primas por victoria" amount={breakdown.winBonusExpenses || 0} total={totalExpenses} barClass="bg-emerald-400" />
                                )}
                            </div>
                        </div>
                    </div>

                    <FinancialLedgerCard ledger={ledger} />
                </div>
            </details>
        </div>
    );
});
