import React from 'react';
import { TicketPolicy, MembershipPolicy, ClubDirectives, Stadium, ClubMembership, PreseasonTourKey } from '../../../types';
import { formatCurrencyShort } from '../../../utils';
import {
    PRESEASON_TOURS,
    computePreseasonTourPayout,
    computeStadiumEventPayout,
    getDirectiveCosts,
} from '../../../services/economy';
import { calculateMembershipRevenue, MEMBERSHIP_POLICY_META } from '../../../services/membership';
import {
    ApexDirectivesIcon,
    ApexLockIcon,
    ApexMembersIcon,
    ApexTicketIcon,
    ApexTourIcon,
} from './FinancesIcons';

interface FinancesStrategyTabProps {
    stadium: Stadium;
    membership?: ClubMembership;
    currentPolicy: TicketPolicy;
    currentMembershipPolicy?: MembershipPolicy;
    directives: ClubDirectives | undefined;
    balance: number;
    transferBudget: number;
    wageBudget: number;
    committedWages: number;
    safetyReserve?: number;
    leagueId: string;
    season?: number;
    prestigeScore?: number;
    preseasonTourDone?: boolean;
    stadiumEventDone?: boolean;
    onSetTicketPolicy: (policy: TicketPolicy) => void;
    onSetMembershipPolicy?: (policy: MembershipPolicy) => void;
    onSetBudgetAllocation: (transferBudget: number, wageBudget: number) => void;
    onInjectCashToBudget?: (amount: number, target: 'transfers' | 'wages') => void;
    onUpdateDirectives: (directives: Partial<ClubDirectives>) => void;
    onRunPreseasonTour?: (tour: PreseasonTourKey, payout: number, title: string) => void;
    onHostStadiumEvent?: (payout: number) => void;
}

export const FinancesStrategyTab: React.FC<FinancesStrategyTabProps> = React.memo(({
    stadium,
    membership,
    currentPolicy,
    currentMembershipPolicy = 'standard',
    directives,
    leagueId,
    prestigeScore = 50,
    preseasonTourDone = false,
    stadiumEventDone = false,
    onSetTicketPolicy,
    onSetMembershipPolicy,
    onUpdateDirectives,
    onRunPreseasonTour,
    onHostStadiumEvent,
}) => {
    const directiveCosts = getDirectiveCosts(directives, leagueId);
    const activeTicket = currentPolicy || 'standard';

    return (
        <div className="space-y-4">
            {/* 1. TARJETAS CON SELECTORES SEGMENTADOS: Entradas + Cuota Social */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Entradas */}
                <div className="apex-card p-4 rounded-2xl space-y-3">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <ApexTicketIcon className="w-4 h-4 text-[var(--apex-gold)] shrink-0" />
                            <h3 className="text-xs font-black uppercase tracking-wider text-white">Entradas</h3>
                        </div>
                        <span className="text-xs font-bold text-slate-300 tabular-nums">
                            Base {formatCurrencyShort(stadium.ticketPrice)}
                        </span>
                    </div>

                    <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/5" role="group" aria-label="Política de entradas">
                        {([
                            { id: 'cheap' as TicketPolicy, label: 'Popular', price: Math.floor(stadium.ticketPrice * 0.75) },
                            { id: 'standard' as TicketPolicy, label: 'Estándar', price: stadium.ticketPrice },
                            { id: 'premium' as TicketPolicy, label: 'Prémium', price: Math.floor(stadium.ticketPrice * 1.35) },
                        ]).map(opt => {
                            const selected = activeTicket === opt.id;
                            return (
                                <button
                                    key={opt.id}
                                    type="button"
                                    aria-pressed={selected}
                                    onClick={() => onSetTicketPolicy(opt.id)}
                                    className={`min-h-[48px] px-2 py-1.5 rounded-lg text-center transition-colors cursor-pointer ${
                                        selected
                                            ? 'bg-[var(--apex-gold)] text-slate-950 font-black'
                                            : 'text-slate-300 hover:text-white font-bold'
                                    }`}
                                >
                                    <span className="text-xs block">{opt.label}</span>
                                    <span className={`text-xs tabular-nums block ${selected ? 'text-slate-900' : 'text-emerald-400'}`}>
                                        {formatCurrencyShort(opt.price)}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <p className="text-xs text-slate-400">
                        {activeTicket === 'cheap'
                            ? 'Llena la cancha (95–100%) y suma +3 aprobación social.'
                            : activeTicket === 'premium'
                                ? 'Maximiza el ingreso por asiento (-3 aprobación social).'
                                : 'Equilibrio estándar entre asistencia y recaudación.'}
                    </p>
                </div>

                {/* Cuota Social */}
                {membership && onSetMembershipPolicy && (
                    <div className="apex-card p-4 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <ApexMembersIcon className="w-4 h-4 text-emerald-400 shrink-0" />
                                <h3 className="text-xs font-black uppercase tracking-wider text-white">Cuota Social</h3>
                            </div>
                            <span className="text-xs font-bold text-slate-300 tabular-nums">
                                {membership.activeMembers.toLocaleString()} socios
                            </span>
                        </div>

                        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/5" role="group" aria-label="Política de cuota social">
                            {(['popular', 'standard', 'exclusive'] as MembershipPolicy[]).map(policyKey => {
                                const meta = MEMBERSHIP_POLICY_META[policyKey];
                                const projectedWeekly = calculateMembershipRevenue(membership, policyKey);
                                const selected = currentMembershipPolicy === policyKey;
                                return (
                                    <button
                                        key={policyKey}
                                        type="button"
                                        aria-pressed={selected}
                                        onClick={() => onSetMembershipPolicy(policyKey)}
                                        className={`min-h-[48px] px-2 py-1.5 rounded-lg text-center transition-colors cursor-pointer ${
                                            selected
                                                ? 'bg-emerald-400 text-slate-950 font-black'
                                                : 'text-slate-300 hover:text-white font-bold'
                                        }`}
                                    >
                                        <span className="text-xs block truncate">{meta.label}</span>
                                        <span className={`text-xs tabular-nums block ${selected ? 'text-slate-900' : 'text-emerald-400'}`}>
                                            {formatCurrencyShort(projectedWeekly)}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <p className="text-xs text-slate-400">
                            {MEMBERSHIP_POLICY_META[currentMembershipPolicy]?.shortDesc}
                        </p>
                    </div>
                )}
            </div>

            {/* 2. SECCIÓN "TEMPORADA": Giras y Eventos con estado Hecho / Pendiente */}
            {(onRunPreseasonTour || onHostStadiumEvent) && (
                <section className="apex-card p-4 sm:p-5 rounded-2xl space-y-4">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                        <div className="flex items-center gap-2">
                            <ApexTourIcon className="w-4 h-4 text-sky-400 shrink-0" />
                            <h3 className="text-xs font-black uppercase tracking-wider text-white">Temporada</h3>
                        </div>
                        <span className="text-xs font-bold text-slate-300 tabular-nums">
                            Prestigio {prestigeScore}/100
                        </span>
                    </div>

                    {onRunPreseasonTour && (
                        <div className="space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-xs font-bold text-slate-200">Gira de Pretemporada</span>
                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                                    preseasonTourDone
                                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                        : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                }`}>
                                    {preseasonTourDone ? 'Hecho' : 'Pendiente'}
                                </span>
                            </div>

                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
                                {PRESEASON_TOURS.map(tour => {
                                    const unlocked = prestigeScore >= tour.minPrestige;
                                    const payout = computePreseasonTourPayout(tour.key, leagueId, prestigeScore);
                                    return (
                                        <button
                                            key={tour.key}
                                            type="button"
                                            disabled={!unlocked || preseasonTourDone}
                                            onClick={() => onRunPreseasonTour(tour.key, payout, tour.title)}
                                            className={`min-h-[64px] p-3 rounded-xl border text-left transition-colors flex flex-col justify-between gap-1 ${
                                                unlocked && !preseasonTourDone
                                                    ? 'bg-sky-500/10 border-sky-500/35 hover:bg-sky-500/20 cursor-pointer'
                                                    : 'bg-white/[0.02] border-white/10 opacity-70 cursor-not-allowed'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-1">
                                                <span className="text-xs font-black text-white truncate">{tour.title}</span>
                                                {!unlocked && <ApexLockIcon className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                            </div>
                                            <div className="flex items-center justify-between gap-1 text-xs">
                                                <span className="text-emerald-400 font-black tabular-nums">+{formatCurrencyShort(payout)}</span>
                                                {!unlocked && <span className="text-slate-400">Nv.{tour.minPrestige}</span>}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {onHostStadiumEvent && (() => {
                        const unlocked = stadium.facilityLevel >= 6;
                        const eventPayout = computeStadiumEventPayout(stadium, leagueId, prestigeScore);
                        return (
                            <div className="pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="space-y-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-slate-200">Eventos en {stadium.name}</span>
                                        <span className={`px-2.5 py-0.5 rounded-full text-xs font-black ${
                                            stadiumEventDone
                                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                                                : unlocked
                                                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                                                    : 'bg-white/5 text-slate-400 border border-white/10'
                                        }`}>
                                            {stadiumEventDone ? 'Hecho' : unlocked ? 'Pendiente' : 'Estadio Nv. 6+'}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-400">
                                        Conciertos y megaeventos · +{formatCurrencyShort(eventPayout)} netos
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    disabled={!unlocked || stadiumEventDone}
                                    onClick={() => onHostStadiumEvent(eventPayout)}
                                    className={`min-h-[44px] px-4 rounded-xl font-black text-xs uppercase tracking-wider shrink-0 transition-colors ${
                                        unlocked && !stadiumEventDone
                                            ? 'bg-purple-600 hover:bg-purple-500 text-white cursor-pointer'
                                            : 'bg-white/5 text-slate-400 border border-white/10 cursor-not-allowed'
                                    }`}
                                >
                                    {stadiumEventDone ? 'Hecho' : unlocked ? `Organizar (+${formatCurrencyShort(eventPayout)})` : 'Bloqueado'}
                                </button>
                            </div>
                        );
                    })()}
                </section>
            )}

            {/* 3. DIRECTIVAS INSTITUCIONALES (Segmentadas) */}
            <section className="apex-card p-4 sm:p-5 rounded-2xl space-y-3.5">
                <div className="flex items-center gap-2 pb-2.5 border-b border-white/10">
                    <ApexDirectivesIcon className="w-4 h-4 text-[var(--apex-gold)] shrink-0" />
                    <h3 className="text-xs font-black uppercase tracking-wider text-white">Directivas</h3>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    {/* Cantera */}
                    <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-black text-white">Cantera</span>
                            <span className="text-slate-400 tabular-nums">
                                {directives?.youthInvestment === 'high'
                                    ? `-${formatCurrencyShort(Math.floor(65_000 * directiveCosts.scale))}/sem`
                                    : directives?.youthInvestment === 'medium'
                                        ? `-${formatCurrencyShort(Math.floor(22_000 * directiveCosts.scale))}/sem`
                                        : '€0/sem'}
                            </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-white/5">
                            {[
                                { key: 'low', label: 'Austera' },
                                { key: 'medium', label: 'Media' },
                                { key: 'high', label: 'Élite' },
                            ].map(opt => {
                                const selected = (directives?.youthInvestment || 'low') === opt.key;
                                return (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        aria-pressed={selected}
                                        onClick={() => onUpdateDirectives({ youthInvestment: opt.key as any })}
                                        className={`min-h-[38px] rounded-md text-xs transition-colors cursor-pointer ${
                                            selected ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'text-slate-300 hover:text-white font-bold'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Marketing Global */}
                    <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-black text-white">Marketing Global</span>
                            <span className="text-slate-400 tabular-nums">
                                -{formatCurrencyShort(Math.floor(25_000 * directiveCosts.scale))}/sem
                            </span>
                        </div>
                        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-white/5">
                            {[
                                { val: false, label: 'Inactivo' },
                                { val: true, label: 'Activo' },
                            ].map(opt => {
                                const selected = Boolean(directives?.globalMarketing) === opt.val;
                                return (
                                    <button
                                        key={String(opt.val)}
                                        type="button"
                                        aria-pressed={selected}
                                        onClick={() => onUpdateDirectives({ globalMarketing: opt.val })}
                                        className={`min-h-[38px] rounded-md text-xs transition-colors cursor-pointer ${
                                            selected ? 'bg-emerald-400 text-slate-950 font-black' : 'text-slate-300 hover:text-white font-bold'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Primas por Victoria */}
                    <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-black text-white">Primas Victoria</span>
                            <span className="text-slate-400 tabular-nums">
                                {directives?.winBonuses === 'high'
                                    ? `-${formatCurrencyShort(Math.floor(40_000 * directiveCosts.scale))}`
                                    : directives?.winBonuses === 'normal'
                                        ? `-${formatCurrencyShort(Math.floor(15_000 * directiveCosts.scale))}`
                                        : '€0'}
                            </span>
                        </div>
                        <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-white/5">
                            {[
                                { key: 'none', label: 'Sin' },
                                { key: 'normal', label: 'Normal' },
                                { key: 'high', label: 'Alta' },
                            ].map(opt => {
                                const selected = (directives?.winBonuses || 'none') === opt.key;
                                return (
                                    <button
                                        key={opt.key}
                                        type="button"
                                        aria-pressed={selected}
                                        onClick={() => onUpdateDirectives({ winBonuses: opt.key as any })}
                                        className={`min-h-[38px] rounded-md text-xs transition-colors cursor-pointer ${
                                            selected ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'text-slate-300 hover:text-white font-bold'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </section>
        </div>
    );
});
