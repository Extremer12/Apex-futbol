import React, { useMemo } from 'react';
import { ClubMembership, FinancialFairPlayState, FinancialLedgerEntry, MembershipPolicy, Player } from '../../../types';
import {
    FFP_WAGE_SEVERE_RATIO,
    FFP_WAGE_WARNING_RATIO,
    FinancialBreakdown,
    FinancialHealthEvaluation,
    getTransferRetentionRate
} from '../../../services/economy';
import { MEMBERSHIP_POLICY_META } from '../../../services/membership';
import { formatCurrencyShort, formatWeeklyWage } from '../../../utils';
import {
    Coins,
    CreditCard,
    TrendingUp,
    TrendingDown,
    Landmark,
    ArrowRightLeft,
    ChevronRight,
    Users,
    ShieldCheck,
    ShieldAlert,
    Clock,
    PenTool
} from 'lucide-react';
import { BudgetAllocationSlider } from './BudgetAllocationSlider';
import { FinancialLedgerCard } from './FinancialLedgerCard';

interface FinancesOverviewTabProps {
    balance: number;
    transferBudget: number;
    wageBudget: number;
    committedWages: number;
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
        const height = 28;
        return pts
            .map((val, idx) => {
                const x = (idx / (pts.length - 1)) * width;
                const y = height - ((val - min) / range) * (height - 6) - 3;
                return `${x.toFixed(1)},${y.toFixed(1)}`;
            })
            .join(' ');
    }, [balanceHistory]);

    return (
        <div className="space-y-4">
            {/* 4 Compact KPI Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="apex-card p-3.5 rounded-2xl border-t-2 border-emerald-500 flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">Tesorería</span>
                        <Coins className="w-3.5 h-3.5 text-emerald-400 opacity-80" />
                    </div>
                    <div className="text-lg sm:text-xl font-black text-white tracking-tight tabular-nums">
                        {formatCurrencyShort(balance)}
                    </div>
                    {sparklinePath ? (
                        <svg className="w-full h-6 mt-2 overflow-visible" viewBox="0 0 220 28">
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
                        <span className="text-[10px] text-slate-500 mt-1">Liquidez en caja</span>
                    )}
                </div>

                <div className="apex-card p-3.5 rounded-2xl border-t-2 border-[var(--apex-gold)] flex flex-col justify-between">
                    <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-[var(--apex-gold)]">Fichajes</span>
                        <CreditCard className="w-3.5 h-3.5 text-[var(--apex-gold)] opacity-80" />
                    </div>
                    <div className="text-lg sm:text-xl font-black text-white tracking-tight tabular-nums">
                        {formatCurrencyShort(transferBudget)}
                    </div>
                    <button
                        onClick={onNavigateToStrategy}
                        className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-[var(--apex-gold)] hover:underline cursor-pointer"
                    >
                        <span>Reasignar</span>
                        <ArrowRightLeft className="w-2.5 h-2.5" />
                    </button>
                </div>

                <div className={`apex-card p-3.5 rounded-2xl border-t-2 ${netIncome >= 0 ? 'border-emerald-500' : 'border-rose-500'} flex flex-col justify-between`}>
                    <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Flujo/sem</span>
                        {netIncome >= 0 ? (
                            <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                            <TrendingDown className="w-3.5 h-3.5 text-rose-400" />
                        )}
                    </div>
                    <div className={`text-lg sm:text-xl font-black tracking-tight tabular-nums ${netIncome >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                        {netIncome >= 0 ? '+' : ''}{formatCurrencyShort(netIncome)}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-2 truncate">
                        Base: <strong className={netIncomeWithoutMatchday >= 0 ? 'text-slate-200' : 'text-rose-400'}>
                            {netIncomeWithoutMatchday >= 0 ? '+' : ''}{formatCurrencyShort(netIncomeWithoutMatchday)}
                        </strong>
                    </div>
                </div>

                <div className={`apex-card p-3.5 rounded-2xl border-t-2 ${totalDebt > 0 ? 'border-amber-500' : 'border-emerald-500'} flex flex-col justify-between`}>
                    <div className="flex items-center justify-between mb-1.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Deuda</span>
                        <Landmark className="w-3.5 h-3.5 text-slate-400 opacity-80" />
                    </div>
                    <div className={`text-lg sm:text-xl font-black tracking-tight tabular-nums ${totalDebt > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                        {totalDebt > 0 ? formatCurrencyShort(totalDebt) : 'Sin deuda'}
                    </div>
                    <button
                        onClick={onNavigateToBanking}
                        className="mt-2 inline-flex items-center gap-0.5 text-[10px] font-bold text-sky-400 hover:underline cursor-pointer"
                    >
                        <span>{activeLoansCount > 0 ? `${activeLoansCount} activos` : 'Ver banca'}</span>
                        <ChevronRight className="w-3 h-3" />
                    </button>
                </div>
            </div>

            {/* Solvency & Active Fair Play Wage Ratio Meter */}
            {(() => {
                const ratioPct = Math.round((ffp.wageToRevenueRatio || 0) * 100);
                const limitPct = Math.round(FFP_WAGE_WARNING_RATIO * 100);
                const criticalPct = Math.round(FFP_WAGE_SEVERE_RATIO * 100);
                const meterWidth = Math.min(100, Math.max(4, ratioPct));
                const stageOrder: Array<{ id: FinancialFairPlayState['status']; label: string }> = [
                    { id: 'compliant', label: 'En Regla' },
                    { id: 'warning', label: 'Advertencia' },
                    { id: 'embargo', label: 'Embargo' },
                    { id: 'ultimatum', label: 'Ultimátum' },
                ];
                const barTone = ffp.status === 'ultimatum' || ffp.status === 'embargo'
                    ? 'bg-rose-500'
                    : ffp.status === 'warning' || ratioPct > limitPct
                        ? 'bg-amber-400'
                        : 'bg-emerald-400';

                return (
                    <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3.5">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                                <div
                                    className="w-10 h-10 rounded-xl flex items-center justify-center font-black text-sm shrink-0"
                                    style={{ backgroundColor: `${health.color}20`, color: health.color, border: `1px solid ${health.color}40` }}
                                >
                                    {health.grade}
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-xs font-black text-white">Solvencia {health.label}</span>
                                        <span className="text-[10px] font-bold text-slate-400">
                                            · Reinversión ventas: <strong className="text-[var(--apex-gold)]">{Math.round(getTransferRetentionRate(health.grade) * 100)}%</strong>
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                        {ffp.reason || 'Balance salarial dentro de los parámetros del Fair Play.'}
                                    </p>
                                </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                                {ffp.status === 'compliant' ? (
                                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border bg-emerald-500/10 text-emerald-400 border-emerald-500/25">
                                        <ShieldCheck className="w-3.5 h-3.5" /> FFP En Regla
                                    </span>
                                ) : (
                                    <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[10px] font-black uppercase tracking-wider border ${
                                        ffp.status === 'warning'
                                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                                            : 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                                    }`}>
                                        <ShieldAlert className="w-3.5 h-3.5" />
                                        {ffp.status === 'warning'
                                            ? `Advertencia (${ffp.consecutiveViolationWeeks} sem)`
                                            : ffp.status === 'embargo'
                                                ? 'Embargo Activo'
                                                : `Ultimátum (${ffp.ultimatumWeeksLeft ?? 3} sem)`}
                                    </span>
                                )}
                            </div>
                        </div>

                        {/* Wage-to-Revenue FFP Progress Bar */}
                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                                <span className="font-bold text-slate-300">
                                    Masa Salarial vs. Ingresos Recurrentes
                                </span>
                                <span className="font-black tabular-nums text-white">
                                    <span className={ratioPct > limitPct ? 'text-rose-400' : 'text-emerald-400'}>{ratioPct}%</span>
                                    <span className="text-slate-500 font-semibold"> / Tope FFP {limitPct}%</span>
                                </span>
                            </div>
                            <div className="relative w-full h-2.5 rounded-full bg-white/10 overflow-hidden">
                                <div
                                    className={`h-full rounded-full transition-all duration-500 ${barTone}`}
                                    style={{ width: `${meterWidth}%` }}
                                />
                                {/* 72% Warning Marker & 85% Critical Marker */}
                                <span
                                    className="absolute inset-y-0 w-0.5 bg-amber-300/80"
                                    style={{ left: `${limitPct}%` }}
                                    title={`Límite Fair Play (${limitPct}%)`}
                                />
                                <span
                                    className="absolute inset-y-0 w-0.5 bg-rose-400/90"
                                    style={{ left: `${criticalPct}%` }}
                                    title={`Zona Crítica (${criticalPct}%)`}
                                />
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-400">
                                <span>Comprometido: <strong className="text-white tabular-nums">{formatWeeklyWage(committedWages)}</strong> / Tope: <strong className="text-slate-200 tabular-nums">{formatWeeklyWage(wageBudget)}</strong></span>
                                <div className="hidden sm:flex items-center gap-1">
                                    {stageOrder.map(step => (
                                        <span
                                            key={step.id}
                                            className={`px-1.5 py-0.5 rounded text-[9px] font-black uppercase ${
                                                ffp.status === step.id
                                                    ? step.id === 'compliant'
                                                        ? 'bg-emerald-500/20 text-emerald-300'
                                                        : step.id === 'warning'
                                                            ? 'bg-amber-500/20 text-amber-300'
                                                            : 'bg-rose-500/20 text-rose-300'
                                                    : 'text-slate-500'
                                            }`}
                                        >
                                            {step.label}
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })()}

            {/* Interactive Transfer ↔ Wage Cap Allocation Slider */}
            <BudgetAllocationSlider
                compact
                balance={balance}
                transferBudget={transferBudget}
                wageBudget={wageBudget}
                committedWages={committedWages}
                onSetBudgetAllocation={onSetBudgetAllocation}
            />

            {/* Expiring Contracts Radar */}
            <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3">
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                    <div className="flex items-center gap-2">
                        <Clock className="w-4 h-4 text-amber-400 shrink-0" />
                        <div>
                            <h3 className="text-xs font-black uppercase tracking-wider text-white">
                                Radar de Contratos por Vencer
                            </h3>
                            <p className="text-[10px] text-slate-400">
                                Futbolistas con 1 año o menos para quedar libres a coste €0 (Ley Bosman)
                            </p>
                        </div>
                    </div>
                    <span className={`px-2 py-0.5 rounded-lg text-[10px] font-black tabular-nums border ${
                        expiringPlayers.length > 0
                            ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                    }`}>
                        {expiringPlayers.length} en riesgo
                    </span>
                </div>

                {expiringPlayers.length === 0 ? (
                    <div className="py-3 text-xs text-slate-400 flex items-center justify-between">
                        <span>No hay futbolistas entrando en su último año contractual.</span>
                        <span className="text-emerald-400 font-bold">Plantel blindado</span>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {expiringPlayers.slice(0, 6).map(p => (
                            <div
                                key={p.id}
                                className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 flex items-center justify-between gap-2.5"
                            >
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <span className="px-1.5 py-0.5 rounded bg-white/10 text-[9px] font-black text-white shrink-0">
                                            {p.rating}
                                        </span>
                                        <span className="text-xs font-black text-white truncate">{p.name}</span>
                                    </div>
                                    <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-2">
                                        <span className={(p.contractYears || 0) <= 0 ? 'text-rose-400 font-bold' : 'text-amber-300 font-bold'}>
                                            {(p.contractYears || 0) <= 0 ? 'Vence este fin de año' : '1 año restante'}
                                        </span>
                                        <span>· {formatWeeklyWage(p.wage)}</span>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => onRenewPlayerContract(p)}
                                    className="px-2.5 py-1.5 rounded-lg bg-[var(--apex-gold)]/15 hover:bg-[var(--apex-gold)]/25 border border-[var(--apex-gold)]/35 text-[var(--apex-gold)] text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0 cursor-pointer"
                                >
                                    <PenTool className="w-3 h-3" />
                                    <span>Renovar</span>
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Club Membership (Socios) Strip */}
            {membership && (
                <div className="apex-card p-3.5 sm:p-4 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-l-2 border-emerald-400">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-400 shrink-0">
                            <Users className="w-5 h-5" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-black text-white tabular-nums">
                                    {membership.activeMembers.toLocaleString()} Socios Activos
                                </span>
                                {membership.lastWeeklyDelta !== 0 && (
                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-black tabular-nums border ${
                                        membership.lastWeeklyDelta > 0
                                            ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                                            : 'bg-rose-500/10 text-rose-400 border-rose-500/20'
                                    }`}>
                                        {membership.lastWeeklyDelta > 0 ? '+' : ''}{membership.lastWeeklyDelta.toLocaleString()} esta sem.
                                    </span>
                                )}
                            </div>
                            <p className="text-[11px] text-slate-400 truncate mt-0.5">
                                {membership.lastDeltaReason || 'Padrón al día'} · Humor social: <strong className={fanApprovalRating >= 60 ? 'text-emerald-400' : fanApprovalRating >= 45 ? 'text-amber-400' : 'text-rose-400'}>{fanApprovalRating}%</strong>
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/5 shrink-0">
                        <div className="text-left sm:text-right">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                {MEMBERSHIP_POLICY_META[membershipPolicy]?.label}
                            </span>
                            <span className="text-sm font-black text-emerald-400 tabular-nums">
                                +{formatCurrencyShort(breakdown.membershipRevenue || 0)}/sem
                            </span>
                        </div>
                        <button
                            onClick={onNavigateToStrategy}
                            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] font-bold text-white transition-colors cursor-pointer"
                        >
                            Ajustar cuota
                        </button>
                    </div>
                </div>
            )}

            {/* Income vs Expenses */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3.5">
                    <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
                        <h3 className="text-xs font-black uppercase tracking-wider text-emerald-400">Ingresos Semanales</h3>
                        <span className="text-sm font-black text-emerald-400 tabular-nums">{formatCurrencyShort(totalIncome)}/sem</span>
                    </div>
                    <div className="space-y-3">
                        <BreakdownBar label="Cuota de Socios y Abonos" amount={breakdown.membershipRevenue || 0} total={totalIncome} barClass="bg-teal-400" />
                        <BreakdownBar label="Taquilla (Día de partido)" amount={breakdown.matchdayRevenue} total={totalIncome} barClass="bg-emerald-400" />
                        <BreakdownBar label="Patrocinios comerciales" amount={breakdown.sponsorshipRevenue} total={totalIncome} barClass="bg-[var(--apex-gold)]" />
                        <BreakdownBar label="Derechos de TV" amount={breakdown.tvRevenue} total={totalIncome} barClass="bg-sky-400" />
                        {(breakdown.prizeMoneyRevenue || 0) > 0 && (
                            <BreakdownBar label="Premios de Copas y Rondas" amount={breakdown.prizeMoneyRevenue || 0} total={totalIncome} barClass="bg-amber-400" />
                        )}
                        {(breakdown.merchandisingRevenue || 0) > 0 && (
                            <BreakdownBar label="Merchandising y camisetas" amount={breakdown.merchandisingRevenue || 0} total={totalIncome} barClass="bg-purple-400" />
                        )}
                    </div>
                </div>

                <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3.5">
                    <div className="flex items-center justify-between pb-2.5 border-b border-white/10">
                        <h3 className="text-xs font-black uppercase tracking-wider text-rose-400">Gastos Semanales</h3>
                        <span className="text-sm font-black text-rose-400 tabular-nums">{formatCurrencyShort(totalExpenses)}/sem</span>
                    </div>
                    <div className="space-y-3">
                        <BreakdownBar label="Salarios del plantel" amount={breakdown.wageExpenses} total={totalExpenses} barClass="bg-rose-500" />
                        <BreakdownBar label="Cuerpo técnico y ojeo" amount={breakdown.coachExpenses} total={totalExpenses} barClass="bg-orange-400" />
                        <BreakdownBar label="Mantenimiento estadio" amount={breakdown.stadiumExpenses} total={totalExpenses} barClass="bg-amber-400" />
                        <BreakdownBar label="Operativos y logística" amount={breakdown.operationalExpenses} total={totalExpenses} barClass="bg-slate-400" />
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

            {/* Audited Club Financial Ledger */}
            <FinancialLedgerCard ledger={ledger} />
        </div>
    );
});
