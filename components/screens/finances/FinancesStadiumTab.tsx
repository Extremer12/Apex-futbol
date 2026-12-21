import React from 'react';
import { Stadium, Team } from '../../../types';
import { formatCurrencyShort } from '../../../utils';
import {
    MAX_STADIUM_FACILITY_LEVEL,
    MAX_WORLD_STADIUM_CAPACITY,
    computeStadiumMaintenance,
    evaluateStadiumExpansionPlan,
    getFacilityUpgradeBuildWeeks,
    getFacilityUpgradeCost,
} from '../../../services/economy';
import { Building2, Hammer, Award, Clock, CheckCircle2, Lock, Landmark } from 'lucide-react';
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
}

export const FinancesStadiumTab: React.FC<FinancesStadiumTabProps> = React.memo(({
    stadium,
    team,
    balance,
    activeMembers,
    prestigeScore,
    onRequestExpand,
    onRequestUpgradeFacility,
    onRequestUnlockProject,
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

    const vipBonusPct = Math.floor((Math.max(1, stadium.facilityLevel) - 1) * 8);
    const maxMatchdayRevenue = Math.floor(stadium.capacity * stadium.ticketPrice * (1 + (Math.max(1, stadium.facilityLevel) - 1) * 0.08));
    const isExpanding = (stadium.constructionWeeksRemaining || 0) > 0;
    const isUpgradingVip = (stadium.facilityConstructionWeeks || 0) > 0;
    const totalExpWeeks = stadium.constructionTotalWeeks || plan.buildWeeks || 10;
    const totalFacWeeks = stadium.facilityTotalWeeks || facilityWeeks || 6;
    const projectedFacilityMaint = computeStadiumMaintenance(stadium.capacity, team.leagueId, nextFacilityLevel);

    return (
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
                        <StatCell label="Mantenimiento" value={`${formatCurrencyShort(stadium.maintenanceCost)}/sem`} accent="text-rose-400" />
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

            {/* Stadium Level & Hospitality (1..10) */}
            <div className="apex-card p-4 sm:p-5 rounded-2xl flex flex-col justify-between space-y-4">
                <div className="space-y-3.5">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                        <div className="flex items-center gap-2">
                            <Award className="w-4 h-4 text-purple-400" />
                            <h3 className="text-xs font-black uppercase tracking-wider text-white">Categoría y Hospitalidad VIP</h3>
                        </div>
                        <span className="text-xs font-black text-purple-400 tabular-nums">Nivel {stadium.facilityLevel}/{MAX_STADIUM_FACILITY_LEVEL}</span>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed">
                        Refleja la calidad arquitectónica, accesos y palcos VIP del estadio (+8% de taquilla por nivel). Bonus actual: <strong className="text-emerald-400">+{vipBonusPct}%</strong>.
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
                                <span className="text-slate-400">Estadio Nivel {nextFacilityLevel}/{MAX_STADIUM_FACILITY_LEVEL} ({facilityWeeks} sem)</span>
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
                                Estadio Élite Nivel 10/10 completado
                            </span>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
});
