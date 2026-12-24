import React, { useState } from 'react';
import { GameMode, ClubComplexKey, Stadium, Team } from '../../../types';
import { formatCurrencyShort } from '../../../utils';
import {
    CLUB_COMPLEX_META,
    CLUB_COMPLEX_PROP,
    ClubFacilityKey,
    MAX_CONCURRENT_COMPLEX_WORKS,
    MAX_STADIUM_FACILITY_LEVEL,
    MAX_WORLD_STADIUM_CAPACITY,
    computeAllFacilitiesWeeklyMaintenance,
    computeCommercialComplexWeeklyRevenue,
    computeComplexWeeklyMaintenance,
    computeStadiumMaintenance,
    countActiveComplexConstructions,
    evaluateStadiumExpansionPlan,
    getComplexPrestigeRequirement,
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
import { BottomSheet, StatCell } from '../transfers/TransferUI';

interface FinancesStadiumTabProps {
    stadium: Stadium;
    team: Team;
    balance: number;
    activeMembers: number;
    prestigeScore: number;
    gameMode?: GameMode;
    onRequestExpand: () => void;
    onRequestUpgradeFacility: (cost: number) => void;
    onRequestUnlockProject: (project: 'land_acquisition' | 'coliseum_project', cost: number, label: string) => void;
    onRequestUpgradeComplex: (complex: ClubFacilityKey, cost: number, nextLevel: number, buildWeeks: number) => void;
}

const STADIUM_TRANCHES = [
    { tranche: 1, capLabel: '25k', cap: 25_000, title: 'Tribunas' },
    { tranche: 2, capLabel: '50k', cap: 50_000, title: 'Cabeceras' },
    { tranche: 3, capLabel: '75k', cap: 75_000, title: 'Anillo Sup.' },
    { tranche: 4, capLabel: '95k', cap: 95_000, title: 'Reforma Mayor' },
    { tranche: 5, capLabel: '120k', cap: 120_000, title: 'Coliseo' },
] as const;

interface TileConfig {
    key: ClubComplexKey;
    shortTitle: string;
    fullTitle: string;
    subtitle: string;
    accentText: string;
    barBg: string;
    btnClass: string;
    Icon: React.ComponentType<{ className?: string }>;
}

const COMPLEX_TILES: TileConfig[] = [
    {
        key: 'stadium_vip',
        shortTitle: 'Palcos VIP',
        fullTitle: 'Hospitalidad y Palcos VIP',
        subtitle: 'Taquilla y abonos corporativos',
        accentText: 'text-purple-400',
        barBg: 'bg-purple-400',
        btnClass: 'bg-purple-600 hover:bg-purple-500 text-white',
        Icon: Award,
    },
    {
        key: 'training_center',
        shortTitle: 'Ciudad Deportiva',
        fullTitle: 'Ciudad Deportiva',
        subtitle: 'Entrenamiento y progreso OVR',
        accentText: 'text-sky-400',
        barBg: 'bg-sky-400',
        btnClass: 'bg-sky-500 hover:bg-sky-400 text-slate-950',
        Icon: Dumbbell,
    },
    {
        key: 'youth_academy',
        shortTitle: 'Cantera',
        fullTitle: 'Predio de Cantera',
        subtitle: 'Juveniles y wonderkids',
        accentText: 'text-emerald-400',
        barBg: 'bg-emerald-400',
        btnClass: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
        Icon: GraduationCap,
    },
    {
        key: 'medical_center',
        shortTitle: 'Centro Médico',
        fullTitle: 'Centro de Ciencias Médicas',
        subtitle: 'Prevención y recuperación',
        accentText: 'text-rose-400',
        barBg: 'bg-rose-400',
        btnClass: 'bg-rose-500 hover:bg-rose-400 text-white',
        Icon: HeartPulse,
    },
    {
        key: 'commercial_complex',
        shortTitle: 'Museo y Tienda',
        fullTitle: 'Complejo Comercial y Museo',
        subtitle: 'Ingresos fijos todo el año',
        accentText: 'text-amber-400',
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
    gameMode = 'REALISTIC',
    onRequestExpand,
    onRequestUpgradeFacility,
    onRequestUnlockProject,
    onRequestUpgradeComplex,
}) => {
    const [selectedComplex, setSelectedComplex] = useState<ClubComplexKey | null>(null);

    const plan = evaluateStadiumExpansionPlan({
        stadium,
        team,
        activeMembers,
        prestigeScore,
    });

    const facilities = resolveClubFacilities(team, stadium);
    const activeComplexWorks = countActiveComplexConstructions(stadium, facilities);
    const engineeringBusy = gameMode !== 'FREE' && activeComplexWorks >= MAX_CONCURRENT_COMPLEX_WORKS;
    const totalComplexesUpkeep = computeAllFacilitiesWeeklyMaintenance(team, stadium);
    const totalMaintenance = stadium.maintenanceCost + totalComplexesUpkeep;

    const commercialWeeklyIncome = computeCommercialComplexWeeklyRevenue({
        level: facilities.commercialComplex.level,
        team,
        activeMembers,
    });
    const maxMatchdayRevenue = Math.floor(
        stadium.capacity * stadium.ticketPrice * (1 + (Math.max(1, stadium.facilityLevel) - 1) * 0.08)
    );
    const estimatedWeeklyReturn = commercialWeeklyIncome + Math.round(maxMatchdayRevenue * 0.5);

    const isExpanding = (stadium.constructionWeeksRemaining || 0) > 0;
    const totalExpWeeks = stadium.constructionTotalWeeks || plan.buildWeeks || 10;

    const getComplexDetails = (key: ClubComplexKey) => {
        if (key === 'stadium_vip') {
            const level = stadium.facilityLevel;
            const nextLevel = Math.min(MAX_STADIUM_FACILITY_LEVEL, level + 1);
            const isMax = level >= MAX_STADIUM_FACILITY_LEVEL;
            const isBuilding = (stadium.facilityConstructionWeeks || 0) > 0;
            const weeksLeft = stadium.facilityConstructionWeeks || 0;
            const buildWeeks = getFacilityUpgradeBuildWeeks(nextLevel);
            const totalW = stadium.facilityTotalWeeks || buildWeeks;
            const cost = getFacilityUpgradeCost(nextLevel, team.tier, team.leagueId);
            const currentMaint = stadium.maintenanceCost;
            const nextMaint = computeStadiumMaintenance(stadium.capacity, team.leagueId, nextLevel);
            const curBonus = (Math.max(1, level) - 1) * 8;
            const nextBonus = (nextLevel - 1) * 8;

            return {
                level,
                nextLevel,
                isMax,
                isBuilding,
                weeksLeft,
                totalW,
                buildWeeks,
                cost,
                currentMaint,
                nextMaint,
                shortMetric: `+${curBonus}% taquilla`,
                effectSummary: `Taquilla: +${curBonus}% → +${nextBonus}%`,
                description: 'Mejora palcos corporativos, accesos y hospitalidad del estadio, multiplicando la recaudación en cada partido de local.',
            };
        }

        const propKey = CLUB_COMPLEX_PROP[key];
        const slot = facilities[propKey];
        const level = slot.level;
        const nextLevel = Math.min(MAX_STADIUM_FACILITY_LEVEL, level + 1);
        const isMax = level >= MAX_STADIUM_FACILITY_LEVEL;
        const isBuilding = (slot.constructionWeeksRemaining || 0) > 0;
        const weeksLeft = slot.constructionWeeksRemaining || 0;
        const buildWeeks = getComplexUpgradeBuildWeeks(nextLevel);
        const totalW = slot.constructionTotalWeeks || buildWeeks;
        const cost = getComplexUpgradeCost(key, nextLevel, team.tier, team.leagueId);
        const currentMaint = computeComplexWeeklyMaintenance(key, level, team.leagueId);
        const nextMaint = computeComplexWeeklyMaintenance(key, nextLevel, team.leagueId);
        const meta = CLUB_COMPLEX_META[key];

        let shortMetric = '';
        let effectSummary = '';
        if (key === 'training_center') {
            const cur = Math.max(0, (level - 2) * 2.5);
            const nxt = Math.max(0, (nextLevel - 2) * 2.5);
            shortMetric = `+${cur.toFixed(0)}% progreso`;
            effectSummary = `Progreso OVR: +${cur.toFixed(1)}% → +${nxt.toFixed(1)}%`;
        } else if (key === 'youth_academy') {
            const cur = ((level - 2) * 1.1).toFixed(1);
            const nxt = ((nextLevel - 2) * 1.1).toFixed(1);
            shortMetric = `+${cur}% wonderkid`;
            effectSummary = `Tasa wonderkid: +${cur}% → +${nxt}%`;
        } else if (key === 'medical_center') {
            const cur = Math.round((1 - Math.max(0.65, 1 - (level - 1) * 0.038)) * 100);
            const nxt = Math.round((1 - Math.max(0.65, 1 - (nextLevel - 1) * 0.038)) * 100);
            shortMetric = `-${cur}% lesiones`;
            effectSummary = `Riesgo lesión: -${cur}% → -${nxt}%`;
        } else {
            const nextComm = computeCommercialComplexWeeklyRevenue({ level: nextLevel, team, activeMembers });
            shortMetric = `+${formatCurrencyShort(commercialWeeklyIncome)}/sem`;
            effectSummary = `Ingreso fijo: ${formatCurrencyShort(commercialWeeklyIncome)} → ${formatCurrencyShort(nextComm)}/sem`;
        }

        return {
            level,
            nextLevel,
            isMax,
            isBuilding,
            weeksLeft,
            totalW,
            buildWeeks,
            cost,
            currentMaint,
            nextMaint,
            shortMetric,
            effectSummary,
            description: meta.effectLabel + '.',
        };
    };

    const selectedTile = selectedComplex ? COMPLEX_TILES.find(t => t.key === selectedComplex) : null;
    const selectedDetails = selectedComplex ? getComplexDetails(selectedComplex) : null;
    const selectedRequiredPrestige = selectedDetails && !selectedDetails.isMax ? getComplexPrestigeRequirement(selectedDetails.nextLevel) : 0;
    const selectedPrestigeLocked = gameMode !== 'FREE' && selectedRequiredPrestige > 0 && prestigeScore < selectedRequiredPrestige;
    const selectedEngineeringLocked = Boolean(selectedDetails && !selectedDetails.isBuilding && engineeringBusy);
    const canStartSelectedUpgrade = Boolean(selectedDetails && !selectedDetails.isMax && !selectedDetails.isBuilding && !selectedPrestigeLocked && !selectedEngineeringLocked && balance >= selectedDetails.cost);

    const triggerUpgradeFromSheet = () => {
        if (!selectedComplex || !selectedDetails || !canStartSelectedUpgrade) return;
        const cost = selectedDetails.cost;
        const nextLevel = selectedDetails.nextLevel;
        const buildWeeks = selectedDetails.buildWeeks;
        setSelectedComplex(null);
        if (selectedComplex === 'stadium_vip') {
            onRequestUpgradeFacility(cost);
        } else {
            onRequestUpgradeComplex(selectedComplex, cost, nextLevel, buildWeeks);
        }
    };

    return (
        <div className="space-y-4">
            {/* 1. BARRA RESUMEN: Aforo · Retorno Semanal · Mantenimiento Total */}
            <div className="apex-card p-4 rounded-2xl grid grid-cols-3 gap-2 sm:gap-4">
                <div>
                    <span className="text-xs font-bold text-slate-400 block">Aforo</span>
                    <span className="text-base sm:text-xl font-black text-[var(--apex-gold)] tabular-nums">
                        {stadium.capacity.toLocaleString()}
                    </span>
                    <span className="text-xs text-slate-500 block">Meta {(MAX_WORLD_STADIUM_CAPACITY / 1000).toFixed(0)}k</span>
                </div>
                <div>
                    <span className="text-xs font-bold text-slate-400 block">Retorno/sem</span>
                    <span className="text-base sm:text-xl font-black text-emerald-400 tabular-nums">
                        +{formatCurrencyShort(estimatedWeeklyReturn)}
                    </span>
                    <span className="text-xs text-slate-500 block">Museo + Taquilla</span>
                </div>
                <div>
                    <span className="text-xs font-bold text-slate-400 block">Mantenimiento</span>
                    <span className="text-base sm:text-xl font-black text-rose-400 tabular-nums">
                        -{formatCurrencyShort(totalMaintenance)}
                    </span>
                    <span className="text-xs text-slate-500 block">Estadio + 4 áreas</span>
                </div>
            </div>

            {/* 2. MAPA DE 5 TRAMOS DEL ESTADIO */}
            <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-4">
                <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                        <Building2 className="w-4 h-4 text-[var(--apex-gold)] shrink-0" />
                        <h3 className="text-xs font-black uppercase tracking-wider text-white truncate">{stadium.name}</h3>
                    </div>
                    <span className="text-xs font-bold text-slate-400 shrink-0">{stadium.city || 'Sede oficial'}</span>
                </div>

                {/* 5-Tranche Roadmap */}
                <div className="grid grid-cols-5 gap-1.5">
                    {STADIUM_TRANCHES.map(step => {
                        const completed = stadium.capacity >= step.cap;
                        const active = !completed && plan.tranche === step.tranche;
                        const locked = !completed && !active;

                        return (
                            <div
                                key={step.tranche}
                                className={`p-2 rounded-xl border text-center transition-colors ${
                                    completed
                                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                                        : active
                                            ? 'bg-[var(--apex-gold)]/15 border-[var(--apex-gold)] text-white'
                                            : 'bg-white/[0.02] border-white/10 text-slate-500'
                                }`}
                            >
                                <div className="flex items-center justify-center gap-1 text-xs font-black tabular-nums">
                                    {completed ? (
                                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                    ) : locked || (active && !plan.canStart) ? (
                                        <Lock className="w-3 h-3 text-amber-400 shrink-0" />
                                    ) : null}
                                    <span>{step.capLabel}</span>
                                </div>
                                <span className="text-[11px] font-semibold block truncate mt-0.5">
                                    {step.title}
                                </span>
                            </div>
                        );
                    })}
                </div>

                {/* Active Tranche Action / Construction Progress */}
                {isExpanding ? (
                    <div className="p-3.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-black text-amber-300 flex items-center gap-1.5">
                                <Clock className="w-4 h-4" /> Ampliando a {(stadium.pendingExpansionCapacity || plan.nextCapacity).toLocaleString()}
                            </span>
                            <span className="font-black text-white tabular-nums">{stadium.constructionWeeksRemaining} sem</span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-black/40 overflow-hidden">
                            <div
                                className="h-full bg-amber-400 transition-all duration-300"
                                style={{ width: `${Math.min(100, Math.max(8, Math.round(((totalExpWeeks - (stadium.constructionWeeksRemaining || 0)) / totalExpWeeks) * 100)))}%` }}
                            />
                        </div>
                    </div>
                ) : !plan.isMaxReached ? (
                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-slate-300">
                                Siguiente: <strong className="text-white">{plan.nextCapacity.toLocaleString()}</strong> (+{plan.seatsAdded.toLocaleString()}) · {plan.buildWeeks} sem
                            </span>
                            {plan.requirements.length > 0 && (
                                <div className="flex flex-wrap gap-1.5">
                                    {plan.requirements.map(req => (
                                        <span
                                            key={req.label}
                                            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-bold border ${
                                                req.met
                                                    ? 'bg-emerald-500/10 text-emerald-300 border-emerald-500/25'
                                                    : 'bg-amber-500/10 text-amber-300 border-amber-500/25'
                                            }`}
                                        >
                                            {req.met ? <CheckCircle2 className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
                                            {req.label}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>

                        {plan.requiredProject && !plan.projectPurchased && plan.projectCost && plan.projectLabel ? (
                            <button
                                type="button"
                                onClick={() => onRequestUnlockProject(plan.requiredProject!, plan.projectCost!, plan.projectLabel!)}
                                disabled={balance < plan.projectCost}
                                className={`w-full min-h-[48px] rounded-xl font-black uppercase tracking-wider text-xs transition-colors flex items-center justify-center gap-2 ${
                                    balance >= plan.projectCost
                                        ? 'bg-sky-500 hover:bg-sky-400 text-slate-950 cursor-pointer'
                                        : 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
                                }`}
                            >
                                <Landmark className="w-4 h-4" />
                                <span>Desbloquear {plan.projectLabel} ({formatCurrencyShort(plan.projectCost)})</span>
                            </button>
                        ) : (
                            <button
                                type="button"
                                onClick={onRequestExpand}
                                disabled={!plan.canStart || balance < plan.cost}
                                className={`w-full min-h-[48px] rounded-xl font-black uppercase tracking-wider text-xs transition-colors flex items-center justify-center gap-2 ${
                                    plan.canStart && balance >= plan.cost
                                        ? 'bg-[var(--apex-gold)] hover:bg-[var(--apex-gold-light)] text-slate-950 cursor-pointer'
                                        : 'bg-white/5 text-slate-500 border border-white/10 cursor-not-allowed'
                                }`}
                            >
                                <Hammer className="w-4 h-4" />
                                <span>
                                    {plan.canStart
                                        ? `Ampliar a ${plan.nextCapacity.toLocaleString()} (${formatCurrencyShort(plan.cost)})`
                                        : `Bloqueado · Requisitos pendientes`}
                                </span>
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="bg-emerald-500/10 p-3 rounded-xl text-center border border-emerald-500/20">
                        <span className="text-xs font-black text-emerald-300 uppercase tracking-wider">
                            Coliseo Mundial de 120.000 completado
                        </span>
                    </div>
                )}
            </div>

            {/* 3. CUADRÍCULA DE 5 MOSAICOS (Palcos VIP + 4 Complejos) */}
            <section className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                    <h2 className="text-xs font-black uppercase tracking-wider text-white">Complejos del Club</h2>
                    <span className="text-xs text-slate-400">
                        {engineeringBusy ? '1 obra activa · máx. 1 simultánea' : 'Toca un mosaico para ver impacto'}
                    </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
                    {COMPLEX_TILES.map(tile => {
                        const info = getComplexDetails(tile.key);
                        const pct = Math.round((info.level / MAX_STADIUM_FACILITY_LEVEL) * 100);
                        const Icon = tile.Icon;

                        return (
                            <div
                                key={tile.key}
                                className="apex-card p-3.5 rounded-2xl flex flex-col justify-between gap-3 border border-white/10 hover:border-white/25 transition-colors"
                            >
                                <button
                                    type="button"
                                    onClick={() => setSelectedComplex(tile.key)}
                                    className="text-left space-y-2.5 cursor-pointer w-full"
                                >
                                    <div className="flex items-center justify-between gap-1.5">
                                        <Icon className={`w-4 h-4 ${tile.accentText} shrink-0`} />
                                        <span className={`text-xs font-black tabular-nums ${tile.accentText}`}>
                                            Nv. {info.level}/{MAX_STADIUM_FACILITY_LEVEL}
                                        </span>
                                    </div>

                                    <div>
                                        <div className="text-xs font-black text-white truncate">{tile.shortTitle}</div>
                                        <div className="text-xs text-slate-400 truncate mt-0.5">
                                            {info.isBuilding ? `En obra · ${info.weeksLeft} sem` : info.shortMetric}
                                        </div>
                                    </div>

                                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                                        <div
                                            className={`h-full rounded-full transition-all duration-300 ${tile.barBg}`}
                                            style={{ width: `${pct}%` }}
                                        />
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setSelectedComplex(tile.key)}
                                    className={`w-full min-h-[40px] rounded-xl font-black text-xs uppercase tracking-wider transition-colors cursor-pointer ${
                                        info.isBuilding
                                            ? 'bg-white/10 text-white'
                                            : info.isMax
                                                ? 'bg-white/5 text-slate-400'
                                                : balance >= info.cost
                                                    ? tile.btnClass
                                                    : 'bg-white/5 text-slate-400 border border-white/10'
                                    }`}
                                >
                                    {info.isBuilding ? `${info.weeksLeft} sem` : info.isMax ? 'Máximo' : 'Mejorar'}
                                </button>
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* 4. HOJA INFERIOR DE DETALLE DE COMPLEJO */}
            <BottomSheet
                open={Boolean(selectedComplex && selectedTile && selectedDetails)}
                onClose={() => setSelectedComplex(null)}
                title={selectedTile ? `${selectedTile.fullTitle} · Nv. ${selectedDetails?.level}/10` : undefined}
                footer={
                    selectedDetails && selectedTile ? (
                        selectedDetails.isBuilding ? (
                            <div className="p-3 rounded-xl bg-white/5 border border-white/10 space-y-2">
                                <div className="flex justify-between text-xs font-black">
                                    <span className={selectedTile.accentText}>Obra hacia Nivel {selectedDetails.nextLevel}</span>
                                    <span className="text-white tabular-nums">{selectedDetails.weeksLeft} semanas</span>
                                </div>
                                <div className="w-full h-2 rounded-full bg-black/40 overflow-hidden">
                                    <div
                                        className={`h-full ${selectedTile.barBg}`}
                                        style={{ width: `${Math.min(100, Math.max(10, Math.round(((selectedDetails.totalW - selectedDetails.weeksLeft) / selectedDetails.totalW) * 100)))}%` }}
                                    />
                                </div>
                            </div>
                        ) : selectedDetails.isMax ? (
                            <div className="text-center py-2 text-xs font-black uppercase tracking-wider text-emerald-400">
                                Complejo al nivel máximo (10/10)
                            </div>
                        ) : (
                            <div className="space-y-2">
                                {(selectedPrestigeLocked || selectedEngineeringLocked) && (
                                    <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-xs font-bold text-amber-200">
                                        <Lock className="w-4 h-4 shrink-0 text-amber-400" />
                                        <span>
                                            {selectedEngineeringLocked
                                                ? 'Capacidad de ingeniería ocupada (máx. 1 complejo en obra simultánea)'
                                                : `Requiere Prestigio Institucional ≥ ${selectedRequiredPrestige} (actual: ${prestigeScore})`}
                                        </span>
                                    </div>
                                )}
                                <button
                                    type="button"
                                    onClick={triggerUpgradeFromSheet}
                                    disabled={!canStartSelectedUpgrade}
                                    className={`w-full min-h-[48px] rounded-xl font-black text-xs uppercase tracking-wider transition-colors ${
                                        canStartSelectedUpgrade
                                            ? `${selectedTile.btnClass} cursor-pointer`
                                            : 'bg-white/5 text-slate-400 border border-white/10 cursor-not-allowed'
                                    }`}
                                >
                                    {selectedEngineeringLocked
                                        ? 'Obra en curso'
                                        : selectedPrestigeLocked
                                            ? `Bloqueado · Prestigio ${selectedRequiredPrestige}+`
                                            : `Mejorar a Nivel ${selectedDetails.nextLevel} (${formatCurrencyShort(selectedDetails.cost)})`}
                                </button>
                            </div>
                        )
                    ) : undefined
                }
            >
                {selectedDetails && selectedTile && (
                    <div className="space-y-4">
                        <p className="text-sm text-slate-300 leading-relaxed">{selectedDetails.description}</p>

                        <div className="grid grid-cols-2 gap-2.5">
                            <StatCell
                                label="Costo de obra"
                                value={selectedDetails.isMax ? 'Máximo' : formatCurrencyShort(selectedDetails.cost)}
                                accent="text-[var(--apex-gold)]"
                            />
                            <StatCell
                                label="Duración"
                                value={selectedDetails.isMax ? '—' : `${selectedDetails.buildWeeks} semanas`}
                            />
                            <StatCell
                                label="Impacto"
                                value={selectedDetails.isMax ? selectedDetails.shortMetric : selectedDetails.effectSummary}
                                accent="text-emerald-400"
                            />
                            <StatCell
                                label="Mantenimiento/sem"
                                value={
                                    selectedDetails.isMax
                                        ? formatCurrencyShort(selectedDetails.currentMaint)
                                        : `${formatCurrencyShort(selectedDetails.currentMaint)} → ${formatCurrencyShort(selectedDetails.nextMaint)}`
                                }
                                accent="text-rose-400"
                            />
                        </div>
                    </div>
                )}
            </BottomSheet>
        </div>
    );
});
