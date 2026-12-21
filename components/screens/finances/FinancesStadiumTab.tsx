import React from 'react';
import { Stadium, Team } from '../../../types';
import { formatCurrencyShort } from '../../../utils';
import {
    CLUB_COMPLEX_META,
    CLUB_COMPLEX_PROP,
    ClubFacilityKey,
    MAX_STADIUM_FACILITY_LEVEL,
    MAX_WORLD_STADIUM_CAPACITY,
    computeAllFacilitiesWeeklyMaintenance,
    computeCommercialComplexWeeklyRevenue,
    computeComplexWeeklyMaintenance,
    computeStadiumMaintenance,
    evaluateStadiumExpansionPlan,
    getComplexUpgradeBuildWeeks,
    getComplexUpgradeCost,
    getFacilityUpgradeBuildWeeks,
    getFacilityUpgradeCost,
    resolveClubFacilities,
} from '../../../services/economy';
import {
    Building2,
    Hammer,
    Award,
    Clock,
    CheckCircle2,
    Lock,
    Landmark,
    Dumbbell,
    GraduationCap,
    HeartPulse,
    Store,
} from 'lucide-react';
import { StatCell } from '../transfers/TransferUI';

interface FinancesStadiumTabProps {
    stadium: Stadium;
    team: Team;
    balance: number;
    activeMembers: number;
    prestigeScore: number;
    onRequestExpand: () => void;
    onRequestUpgradeFacility: (cost: number) => void;
    onRequestUnlockProject: (project: 'land_acquisition' | 'coliseum_project', cost: number, label: string) => void;
    onRequestUpgradeComplex: (complex: ClubFacilityKey, cost: number, nextLevel: number, buildWeeks: number) => void;
}

const COMPLEX_CARDS: Array<{
    key: ClubFacilityKey;
    accentText: string;
    accentBg: string;
    accentBorder: string;
    barBg: string;
    btnClass: string;
    Icon: React.ComponentType<{ className?: string }>;
}> = [
    {
        key: 'training_center',
        accentText: 'text-sky-400',
        accentBg: 'bg-sky-500/20',
        accentBorder: 'border-sky-400/50',
        barBg: 'bg-sky-400',
        btnClass: 'bg-sky-500 hover:bg-sky-400 text-slate-950',
        Icon: Dumbbell,
    },
    {
        key: 'youth_academy',
        accentText: 'text-emerald-400',
        accentBg: 'bg-emerald-500/20',
        accentBorder: 'border-emerald-400/50',
        barBg: 'bg-emerald-400',
        btnClass: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
        Icon: GraduationCap,
    },
    {
        key: 'medical_center',
        accentText: 'text-rose-400',
        accentBg: 'bg-rose-500/20',
        accentBorder: 'border-rose-400/50',
        barBg: 'bg-rose-400',
        btnClass: 'bg-rose-500 hover:bg-rose-400 text-white',
        Icon: HeartPulse,
    },
    {
        key: 'commercial_complex',
        accentText: 'text-amber-400',
        accentBg: 'bg-amber-500/20',
        accentBorder: 'border-amber-400/50',
        barBg: 'bg-amber-400',
        btnClass: 'bg-amber-400 hover:bg-amber-300 text-slate-950',
        Icon: Store,
    },
];

export const FinancesStadiumTab: React.FC<FinancesStadiumTabProps> = React.memo(({
    stadium,
    team,
    balance,
    activeMembers,
    prestigeScore,
    onRequestExpand,
    onRequestUpgradeFacility,
    onRequestUnlockProject,
    onRequestUpgradeComplex,
}) => {
    const nextFacilityLevel = stadium.facilityLevel + 1;
    const facilityCost = getFacilityUpgradeCost(nextFacilityLevel, team.tier, team.leagueId);
    const facilityWeeks = getFacilityUpgradeBuildWeeks(nextFacilityLevel);
    const plan = evaluateStadiumExpansionPlan({
        stadium,
        team,
        activeMembers,
        prestigeScore,
    });

    const facilities = resolveClubFacilities(team, stadium);
    const totalComplexesUpkeep = computeAllFacilitiesWeeklyMaintenance(team, stadium);
    const commercialWeeklyIncome = computeCommercialComplexWeeklyRevenue({
        level: facilities.commercialComplex.level,
        team,
        activeMembers,
    });

    const vipBonusPct = Math.floor((Math.max(1, stadium.facilityLevel) - 1) * 8);
    const maxMatchdayRevenue = Math.floor(stadium.capacity * stadium.ticketPrice * (1 + (Math.max(1, stadium.facilityLevel) - 1) * 0.08));
    const isExpanding = (stadium.constructionWeeksRemaining || 0) > 0;
    const isUpgradingVip = (stadium.facilityConstructionWeeks || 0) > 0;
    const totalExpWeeks = stadium.constructionTotalWeeks || plan.buildWeeks || 10;
    const totalFacWeeks = stadium.facilityTotalWeeks || facilityWeeks || 6;
    const projectedFacilityMaint = computeStadiumMaintenance(stadium.capacity, team.leagueId, nextFacilityLevel);

    return (
        <div className="space-y-4">
            {/* Top Row: Stadium Expansion (120k) + VIP Hospitality (1..10) */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {/* Stadium Info & 5-Tranche Expansion up to 120,000 */}
                <div className="apex-card p-4 sm:p-5 rounded-2xl flex flex-col justify-between space-y-4">
                    <div className="space-y-3.5">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                            <div className="flex items-center gap-2 min-w-0">
                                <Building2 className="w-4 h-4 text-[var(--apex-gold)] shrink-0" />
                                <h3 className="text-xs font-black uppercase tracking-wider text-white truncate">{stadium.name}</h3>
                            </div>
                            <span className="text-[11px] font-semibold text-slate-400 shrink-0">{stadium.city || 'Sede oficial'}</span>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <StatCell label="Aforo total" value={`${stadium.capacity.toLocaleString()} / ${(MAX_WORLD_STADIUM_CAPACITY / 1000).toFixed(0)}k`} accent="text-[var(--apex-gold)]" />
                            <StatCell label="Entrada base" value={formatCurrencyShort(stadium.ticketPrice)} accent="text-emerald-400" />
                            <StatCell label="Mant. estadio" value={`${formatCurrencyShort(stadium.maintenanceCost)}/sem`} accent="text-rose-400" />
                            <StatCell label="Taquilla llena" value={formatCurrencyShort(maxMatchdayRevenue)} />
                        </div>
                    </div>

                    <div className="pt-3 border-t border-white/10">
                        {isExpanding ? (
                            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-black text-amber-300 flex items-center gap-1.5">
                                        <Clock className="w-3.5 h-3.5" /> Obra en curso → {(stadium.pendingExpansionCapacity || plan.nextCapacity).toLocaleString()}
                                    </span>
                                    <span className="font-black text-white tabular-nums">{stadium.constructionWeeksRemaining} sem</span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-black/40 overflow-hidden">
                                    <div
                                        className="h-full bg-amber-400 transition-all duration-300"
                                        style={{ width: `${Math.min(100, Math.max(8, Math.round(((totalExpWeeks - (stadium.constructionWeeksRemaining || 0)) / totalExpWeeks) * 100)))}%` }}
                                    />
                                </div>
                            </div>
                        ) : !plan.isMaxReached ? (
                            <div className="space-y-2.5">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-black uppercase tracking-wider text-slate-300">{plan.trancheName}</span>
                                    <span className="text-[11px] font-black text-[var(--apex-gold)] shrink-0">+{plan.seatsAdded.toLocaleString()} butacas</span>
                                </div>
                                <div className="flex justify-between items-center text-xs text-slate-400">
                                    <span>Objetivo: <strong className="text-white">{plan.nextCapacity.toLocaleString()}</strong> ({plan.buildWeeks} sem)</span>
                                    <span>Mant. post-obra: <strong className="text-rose-300">{formatCurrencyShort(plan.projectedMaintenance)}/sem</strong></span>
                                </div>

                                {plan.requirements.length > 0 && (
                                    <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">Requisitos institucionales</div>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                            {plan.requirements.map(req => (
                                                <div key={req.label} className={`flex items-center gap-1.5 text-[11px] font-semibold ${req.met ? 'text-emerald-400' : 'text-slate-400'}`}>
                                                    {req.met ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> : <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                                                    <span className="truncate">{req.label}</span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {plan.requiredProject && !plan.projectPurchased && plan.projectCost && plan.projectLabel && (
                                    <button
                                        onClick={() => onRequestUnlockProject(plan.requiredProject!, plan.projectCost!, plan.projectLabel!)}
                                        disabled={balance < plan.projectCost}
                                        className={`w-full h-10 rounded-xl font-black uppercase tracking-wider text-[11px] transition-colors flex items-center justify-center gap-2 ${
                                            balance >= plan.projectCost
                                                ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer'
                                                : 'bg-white/5 text-slate-500 border border-white/5 cursor-not-allowed'
                                        }`}
                                    >
                                        <Landmark className="w-3.5 h-3.5" />
                                        <span>Aprobar {plan.projectLabel} ({formatCurrencyShort(plan.projectCost)})</span>
                                    </button>
                                )}

                                <button
                                    onClick={onRequestExpand}
                                    disabled={!plan.canStart || balance < plan.cost}
                                    className={`w-full h-11 rounded-xl font-black uppercase tracking-wider text-xs transition-colors flex items-center justify-center gap-2 ${
                                        plan.canStart && balance >= plan.cost
                                            ? 'bg-[var(--apex-gold)] hover:bg-[var(--apex-gold-light)] text-slate-950 cursor-pointer'
                                            : 'bg-white/5 text-slate-500 border border-white/5 cursor-not-allowed'
                                    }`}
                                >
                                    <Hammer className="w-3.5 h-3.5" />
                                    <span>
                                        {plan.canStart
                                            ? `Iniciar Obras (${formatCurrencyShort(plan.cost)})`
                                            : `Requisitos Pendientes (${formatCurrencyShort(plan.cost)})`}
                                    </span>
                                </button>
                            </div>
                        ) : (
                            <div className="bg-emerald-500/10 p-3 rounded-xl text-center border border-emerald-500/20">
                                <span className="text-xs font-bold text-emerald-300 uppercase tracking-wider">
                                    Coliseo Mundial de 120.000 localidades completado
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Complex 1: Stadium Level & VIP Hospitality (1..10) */}
                <div className="apex-card p-4 sm:p-5 rounded-2xl flex flex-col justify-between space-y-4">
                    <div className="space-y-3.5">
                        <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                            <div className="flex items-center gap-2">
                                <Award className="w-4 h-4 text-purple-400" />
                                <h3 className="text-xs font-black uppercase tracking-wider text-white">Hospitalidad y Palcos VIP</h3>
                            </div>
                            <span className="text-xs font-black text-purple-400 tabular-nums">Nivel {stadium.facilityLevel}/{MAX_STADIUM_FACILITY_LEVEL}</span>
                        </div>

                        <p className="text-xs text-slate-400 leading-relaxed">
                            Multiplica la recaudación de taquilla y abonos corporativos (+8% por nivel). Bonus actual: <strong className="text-emerald-400">+{vipBonusPct}%</strong>.
                        </p>

                        <div className="grid grid-cols-10 gap-1.5 bg-white/[0.03] p-3 rounded-xl border border-white/5">
                            {Array.from({ length: MAX_STADIUM_FACILITY_LEVEL }, (_, i) => i + 1).map(lvl => {
                                const filled = lvl <= stadium.facilityLevel;
                                return (
                                    <div
                                        key={lvl}
                                        className={`h-8 rounded-lg flex items-center justify-center border text-[11px] font-black tabular-nums transition-colors ${
                                            filled
                                                ? 'bg-purple-500/25 text-purple-200 border-purple-400/50'
                                                : 'bg-white/5 text-slate-600 border-white/5'
                                        }`}
                                    >
                                        {lvl}
                                    </div>
                                );
                            })}
                        </div>
                    </div>

                    <div className="pt-3 border-t border-white/10">
                        {isUpgradingVip ? (
                            <div className="p-3 rounded-xl bg-purple-500/10 border border-purple-500/30 space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-black text-purple-300 flex items-center gap-1.5">
                                        <Clock className="w-3.5 h-3.5" /> Modernización Nivel {stadium.pendingFacilityLevel || nextFacilityLevel}/{MAX_STADIUM_FACILITY_LEVEL}
                                    </span>
                                    <span className="font-black text-white tabular-nums">{stadium.facilityConstructionWeeks} sem</span>
                                </div>
                                <div className="w-full h-1.5 rounded-full bg-black/40 overflow-hidden">
                                    <div
                                        className="h-full bg-purple-400 transition-all duration-300"
                                        style={{ width: `${Math.min(100, Math.max(10, Math.round(((totalFacWeeks - (stadium.facilityConstructionWeeks || 0)) / totalFacWeeks) * 100)))}%` }}
                                    />
                                </div>
                            </div>
                        ) : stadium.facilityLevel < MAX_STADIUM_FACILITY_LEVEL ? (
                            <div className="space-y-2.5">
                                <div className="flex justify-between items-center text-xs">
                                    <span className="text-slate-400">Palcos Nivel {nextFacilityLevel}/{MAX_STADIUM_FACILITY_LEVEL} ({facilityWeeks} sem)</span>
                                    <span className="text-emerald-400 font-black">+8% recaudación</span>
                                </div>
                                <div className="text-[10px] text-slate-400">
                                    Mantenimiento tras mejora: <strong className="text-rose-300">{formatCurrencyShort(projectedFacilityMaint)}/sem</strong>
                                </div>
                                <button
                                    onClick={() => onRequestUpgradeFacility(facilityCost)}
                                    disabled={balance < facilityCost}
                                    className={`w-full h-11 rounded-xl font-black text-xs uppercase tracking-wider transition-colors ${
                                        balance >= facilityCost
                                            ? 'bg-purple-600 hover:bg-purple-500 text-white cursor-pointer'
                                            : 'bg-white/5 text-slate-500 border border-white/5 cursor-not-allowed'
                                    }`}
                                >
                                    Mejorar a Nivel {nextFacilityLevel} ({formatCurrencyShort(facilityCost)})
                                </button>
                            </div>
                        ) : (
                            <div className="bg-purple-600/10 p-3 rounded-xl text-center border border-purple-500/20">
                                <span className="text-xs font-bold text-purple-300 uppercase tracking-wider">
                                    Hospitalidad Élite Nivel 10/10 completada
                                </span>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Section Header: 4 Club Complexes */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-1 pt-1">
                <div>
                    <h2 className="text-xs font-black uppercase tracking-wider text-white">Ciudad Deportiva y Complejos del Club</h2>
                    <p className="text-[11px] text-slate-400">Cada complejo evoluciona de Nivel 1 a 10 con impacto directo en plantilla, cantera, lesiones y finanzas.</p>
                </div>
                <div className="flex items-center gap-3 text-[11px] font-bold shrink-0">
                    <span className="text-rose-300">Mant. complejos: {formatCurrencyShort(totalComplexesUpkeep)}/sem</span>
                    <span className="text-emerald-400">Ingreso Museo/Tienda: +{formatCurrencyShort(commercialWeeklyIncome)}/sem</span>
                </div>
            </div>

            {/* 2x2 Grid for Training, Youth, Medical, Commercial */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {COMPLEX_CARDS.map(({ key, accentText, accentBg, accentBorder, barBg, btnClass, Icon }) => {
                    const propKey = CLUB_COMPLEX_PROP[key];
                    const slot = facilities[propKey];
                    const meta = CLUB_COMPLEX_META[key];
                    const nextLvl = slot.level + 1;
                    const cost = getComplexUpgradeCost(key, nextLvl, team.tier, team.leagueId);
                    const buildWeeks = getComplexUpgradeBuildWeeks(nextLvl);
                    const currentMaint = computeComplexWeeklyMaintenance(key, slot.level, team.leagueId);
                    const nextMaint = computeComplexWeeklyMaintenance(key, nextLvl, team.leagueId);
                    const isBuilding = (slot.constructionWeeksRemaining || 0) > 0;
                    const totalW = slot.constructionTotalWeeks || buildWeeks;

                    let metricBadge = '';
                    if (key === 'training_center') {
                        metricBadge = `+${Math.max(0, (slot.level - 2) * 2.5).toFixed(1)}% progreso OVR`;
                    } else if (key === 'youth_academy') {
                        metricBadge = `+${Math.max(0, Math.floor((slot.level - 2) * 0.5))} OVR base · +${((slot.level - 2) * 1.1).toFixed(1)}% wonderkid`;
                    } else if (key === 'medical_center') {
                        metricBadge = `-${Math.round((1 - Math.max(0.65, 1 - (slot.level - 1) * 0.038)) * 100)}% riesgo lesión`;
                    } else {
                        metricBadge = `+${formatCurrencyShort(commercialWeeklyIncome)}/sem fijos`;
                    }

                    return (
                        <div key={key} className="apex-card p-4 sm:p-5 rounded-2xl flex flex-col justify-between space-y-3.5">
                            <div className="space-y-3">
                                <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <Icon className={`w-4 h-4 ${accentText} shrink-0`} />
                                        <div className="min-w-0">
                                            <h3 className="text-xs font-black uppercase tracking-wider text-white truncate">{meta.title}</h3>
                                            <span className="text-[10px] text-slate-400 block truncate">{meta.subtitle}</span>
                                        </div>
                                    </div>
                                    <span className={`text-xs font-black ${accentText} tabular-nums shrink-0`}>
                                        Nv. {slot.level}/{MAX_STADIUM_FACILITY_LEVEL}
                                    </span>
                                </div>

                                <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-bold text-slate-300">{metricBadge}</span>
                                    <span className="text-rose-300 font-semibold tabular-nums">Mant: {formatCurrencyShort(currentMaint)}/sem</span>
                                </div>

                                <div className="grid grid-cols-10 gap-1 bg-white/[0.03] p-2.5 rounded-xl border border-white/5">
                                    {Array.from({ length: MAX_STADIUM_FACILITY_LEVEL }, (_, i) => i + 1).map(lvl => {
                                        const filled = lvl <= slot.level;
                                        return (
                                            <div
                                                key={lvl}
                                                className={`h-7 rounded-md flex items-center justify-center border text-[10px] font-black tabular-nums ${
                                                    filled
                                                        ? `${accentBg} text-white ${accentBorder}`
                                                        : 'bg-white/5 text-slate-600 border-white/5'
                                                }`}
                                            >
                                                {lvl}
                                            </div>
                                        );
                                    })}
                                </div>

                                <p className="text-[11px] text-slate-400 leading-snug">{meta.effectLabel}.</p>
                            </div>

                            <div className="pt-2.5 border-t border-white/10">
                                {isBuilding ? (
                                    <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/15 space-y-1.5">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className={`font-black ${accentText} flex items-center gap-1.5`}>
                                                <Clock className="w-3.5 h-3.5" /> En obra → Nv. {slot.pendingLevel || nextLvl}
                                            </span>
                                            <span className="font-black text-white tabular-nums">{slot.constructionWeeksRemaining} sem</span>
                                        </div>
                                        <div className="w-full h-1.5 rounded-full bg-black/40 overflow-hidden">
                                            <div
                                                className={`h-full ${barBg} transition-all duration-300`}
                                                style={{ width: `${Math.min(100, Math.max(10, Math.round(((totalW - (slot.constructionWeeksRemaining || 0)) / totalW) * 100)))}%` }}
                                            />
                                        </div>
                                    </div>
                                ) : slot.level < MAX_STADIUM_FACILITY_LEVEL ? (
                                    <div className="space-y-2">
                                        <div className="flex justify-between items-center text-[11px] text-slate-400">
                                            <span>Obra a Nv. {nextLvl} ({buildWeeks} sem)</span>
                                            <span>Mant. Nv. {nextLvl}: <strong className="text-rose-300">{formatCurrencyShort(nextMaint)}/sem</strong></span>
                                        </div>
                                        <button
                                            onClick={() => onRequestUpgradeComplex(key, cost, nextLvl, buildWeeks)}
                                            disabled={balance < cost}
                                            className={`w-full h-10 rounded-xl font-black text-xs uppercase tracking-wider transition-colors ${
                                                balance >= cost
                                                    ? `${btnClass} cursor-pointer`
                                                    : 'bg-white/5 text-slate-500 border border-white/5 cursor-not-allowed'
                                            }`}
                                        >
                                            Ampliar a Nivel {nextLvl} ({formatCurrencyShort(cost)})
                                        </button>
                                    </div>
                                ) : (
                                    <div className="bg-white/5 p-2.5 rounded-xl text-center border border-white/10">
                                        <span className={`text-[11px] font-bold uppercase tracking-wider ${accentText}`}>
                                            Complejo Nivel 10/10 al máximo
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
});
