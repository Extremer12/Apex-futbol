import React, { useState } from 'react';
import { Coach, StaffMember, StaffRole } from '../../../types';
import { formatCurrencyShort } from '../../../utils';
import { CountryFlag } from '../../common/CountryFlag';
import { StaffMonogramBadge, StaffRoleEmblem } from './StaffCrestIcons';
import { BottomSheet, StatCell } from '../transfers/TransferUI';
import { ModalFireState, STYLE_ES } from './staffUiTypes';
import { MarketRoleType } from './StaffCandidateModal';
import { MessageSquare, RefreshCw, UserMinus, UserPlus } from 'lucide-react';

export interface AreaChiefItem {
    role: StaffRole;
    title: string;
    subtitle: string;
    member?: StaffMember;
    power: number;
    impactChip: string;
    description: string;
    synergyLabel?: string;
    accentText: string;
    accentBg: string;
}

interface StaffCommandTabProps {
    coach?: Coach;
    coachPower: number;
    coachImpactChip: string;
    coachSynergyLabel?: string;
    areaChiefs: AreaChiefItem[];
    onOpenMarket: (role: MarketRoleType) => void;
    onOpenCoachMeeting: () => void;
    onRenewCoach: () => void;
    onRenewStaff: (role: StaffRole) => void;
    onRequestFire: (fire: ModalFireState) => void;
}

export const StaffCommandTab: React.FC<StaffCommandTabProps> = React.memo(({
    coach,
    coachPower,
    coachImpactChip,
    coachSynergyLabel,
    areaChiefs,
    onOpenMarket,
    onOpenCoachMeeting,
    onRenewCoach,
    onRenewStaff,
    onRequestFire,
}) => {
    const [selectedRole, setSelectedRole] = useState<StaffRole | null>(null);
    const inspectedChief = selectedRole ? areaChiefs.find((c) => c.role === selectedRole) || null : null;

    const coachSat = Math.max(0, Math.min(100, coach?.satisfactionLevel ?? 0));
    const satColor = coachSat >= 70 ? 'bg-emerald-400' : coachSat >= 45 ? 'bg-amber-400' : 'bg-rose-400';

    return (
        <div className="space-y-4">
            {/* Tarjeta Hero del Director Técnico */}
            <div className="relative rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-[#121C2D] via-[#0D1422] to-[#080C15] p-4 sm:p-5 overflow-hidden">
                <div aria-hidden="true" className="h-[2px] absolute top-0 inset-x-0 bg-gradient-to-r from-transparent via-emerald-400/70 to-transparent" />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="flex items-center gap-3.5 min-w-0">
                        <StaffMonogramBadge name={coach?.name || 'DT'} power={coachPower} size="lg" />
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-xs font-extrabold uppercase tracking-wider text-emerald-300">
                                    Director Técnico
                                </span>
                                {coach?.nationality && <CountryFlag country={coach.nationality} size="xs" />}
                                {coach && (
                                    <span className={`text-xs font-bold px-2 py-0.5 rounded-md ${
                                        (coach.contractYears ?? 2) <= 1
                                            ? 'bg-amber-500/20 text-amber-200 border border-amber-400/35'
                                            : 'bg-white/5 text-slate-300 border border-white/10'
                                    }`}>
                                        {(coach.contractYears ?? 2) === 0 ? 'Vencido' : `${coach.contractYears ?? 2} años`}
                                    </span>
                                )}
                            </div>
                            <h2 className="font-display text-lg sm:text-xl font-black text-white truncate mt-0.5">
                                {coach ? coach.name : 'Puesto Vacante'}
                            </h2>
                            <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                {coach ? (
                                    <>
                                        <span className="text-xs font-bold text-slate-200 bg-white/5 border border-white/10 px-2 py-0.5 rounded-md">
                                            {STYLE_ES[coach.style] || coach.style} · {coach.preferredFormation}
                                        </span>
                                        <span className="text-xs font-bold text-emerald-200 bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 rounded-md">
                                            {coachImpactChip}
                                        </span>
                                        {coachSynergyLabel && (
                                            <span className="text-xs font-bold text-sky-200 bg-sky-500/15 border border-sky-400/30 px-2 py-0.5 rounded-md">
                                                {coachSynergyLabel}
                                            </span>
                                        )}
                                    </>
                                ) : (
                                    <span className="text-xs font-semibold text-rose-300">
                                        Sin estratega titular (penalización táctica activa)
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                        <div className="rounded-xl bg-black/35 border border-white/10 px-3 py-2 text-right">
                            <span className="text-xs text-slate-400 block leading-none mb-1">Prestigio</span>
                            <span className="font-display text-xl font-black text-[var(--apex-gold)] tabular-nums leading-none">
                                {coachPower}
                            </span>
                        </div>
                        {coach && (
                            <div className="rounded-xl bg-black/35 border border-white/10 px-3 py-2 text-right">
                                <span className="text-xs text-slate-400 block leading-none mb-1">Salario</span>
                                <span className="text-sm font-black text-white tabular-nums leading-none">
                                    {formatCurrencyShort(coach.salary)}/s
                                </span>
                            </div>
                        )}
                    </div>
                </div>

                {/* Satisfaction & Actions */}
                <div className="mt-4 pt-3 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    {coach ? (
                        <div className="flex-1 min-w-0 space-y-1">
                            <div className="flex items-center justify-between text-xs">
                                <span className="text-slate-300 font-semibold">Satisfacción del DT</span>
                                <span className="font-black text-white tabular-nums">{coachSat}%</span>
                            </div>
                            <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                                <div className={`h-full rounded-full transition-all ${satColor}`} style={{ width: `${coachSat}%` }} />
                            </div>
                        </div>
                    ) : (
                        <div className="text-xs text-rose-300 font-semibold">
                            Contratá un Director Técnico para liderar el plantel.
                        </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {coach && (
                            <button
                                type="button"
                                onClick={onOpenCoachMeeting}
                                className="min-h-[44px] px-3.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-extrabold text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer"
                            >
                                <MessageSquare className="w-4 h-4" />
                                <span>Reunión</span>
                            </button>
                        )}
                        {coach && (coach.contractYears ?? 2) <= 1 && (
                            <button
                                type="button"
                                onClick={onRenewCoach}
                                className="min-h-[44px] px-3.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-xs font-extrabold text-amber-200 cursor-pointer"
                            >
                                Renovar
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={() => onOpenMarket('coach')}
                            className={`min-h-[44px] px-3.5 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                                coach
                                    ? 'bg-white/10 hover:bg-white/15 text-white'
                                    : 'bg-[var(--apex-gold)] hover:brightness-110 text-slate-950'
                            }`}
                        >
                            {coach ? <RefreshCw className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                            <span>{coach ? 'Cambiar' : 'Contratar DT'}</span>
                        </button>
                        {coach && (
                            <button
                                type="button"
                                onClick={() => onRequestFire({
                                    type: 'coach',
                                    name: coach.name,
                                    roleLabel: 'Director Técnico',
                                    weeklySalary: coach.salary,
                                    severanceCost: coach.salary * (2 + Math.max(1, coach.contractYears ?? 2) * 2),
                                })}
                                aria-label="Despedir Director Técnico"
                                className="min-w-[44px] min-h-[44px] rounded-xl border border-white/10 text-slate-300 hover:text-rose-300 hover:border-rose-400/40 hover:bg-rose-500/10 flex items-center justify-center cursor-pointer"
                            >
                                <UserMinus className="w-4 h-4" />
                            </button>
                        )}
                    </div>
                </div>
            </div>

            {/* Cuadrícula 2x3 de Jefes de Área */}
            <div className="space-y-2">
                <div className="flex items-center justify-between px-1">
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-300">
                        Jefes de Área
                    </h3>
                    <span className="text-xs text-slate-400">Tocá un mosaico para gestionar</span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {areaChiefs.map((item) => {
                        const isVacant = !item.member;
                        const barColor = isVacant
                            ? 'bg-rose-500/60'
                            : item.power >= 85
                                ? 'bg-emerald-400'
                                : item.power >= 70
                                    ? 'bg-sky-400'
                                    : 'bg-amber-400';

                        return (
                            <button
                                key={item.role}
                                type="button"
                                onClick={() => setSelectedRole(item.role)}
                                className={`min-h-[124px] p-3.5 rounded-2xl border text-left transition-all flex flex-col justify-between gap-2.5 cursor-pointer ${
                                    isVacant
                                        ? 'border-rose-500/35 bg-rose-950/15 hover:border-rose-400/60'
                                        : 'border-white/10 bg-[#0D1322] hover:border-amber-400/40'
                                }`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${item.accentBg} ${item.accentText}`}>
                                        <StaffRoleEmblem role={item.role} className="w-5 h-5" />
                                    </div>
                                    <span className="font-display text-lg font-black text-white tabular-nums leading-none">
                                        {item.power}
                                    </span>
                                </div>

                                <div className="min-w-0">
                                    <span className="text-xs font-extrabold text-white block truncate">{item.title}</span>
                                    <span className={`text-xs block truncate mt-0.5 ${isVacant ? 'text-rose-300 font-semibold' : 'text-slate-300'}`}>
                                        {item.member ? item.member.name : 'Vacante'}
                                    </span>
                                </div>

                                <div className="space-y-1.5">
                                    <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                                        <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.min(100, Math.max(8, item.power))}%` }} />
                                    </div>
                                    <div className="flex items-center justify-between gap-1 text-xs">
                                        <span className={`truncate font-bold ${item.synergyLabel ? 'text-emerald-300' : 'text-slate-400'}`}>
                                            {item.synergyLabel ? 'Sinergia +' : item.impactChip}
                                        </span>
                                        {item.member && (
                                            <span className={`shrink-0 font-bold tabular-nums ${(item.member.contractYears ?? 2) <= 1 ? 'text-amber-300' : 'text-slate-400'}`}>
                                                {(item.member.contractYears ?? 2) === 0 ? 'Venc.' : `${item.member.contractYears ?? 2}a`}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Hoja Inferior del Jefe de Área seleccionado */}
            {inspectedChief && (
                <BottomSheet
                    open
                    onClose={() => setSelectedRole(null)}
                    size="md"
                    title={inspectedChief.title}
                    footer={
                        <div className="flex flex-wrap items-center gap-2">
                            {inspectedChief.member && (inspectedChief.member.contractYears ?? 2) <= 1 && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        onRenewStaff(inspectedChief.role);
                                        setSelectedRole(null);
                                    }}
                                    className="min-h-[44px] px-4 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-xs font-extrabold text-amber-200 cursor-pointer"
                                >
                                    Renovar 3 años
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    const roleToOpen = inspectedChief.role;
                                    setSelectedRole(null);
                                    onOpenMarket(roleToOpen);
                                }}
                                className="flex-1 min-h-[44px] px-4 rounded-xl bg-[var(--apex-gold)] hover:brightness-110 text-slate-950 text-xs font-black uppercase tracking-wider cursor-pointer"
                            >
                                {inspectedChief.member ? 'Buscar Reemplazo' : 'Contratar Especialista'}
                            </button>
                            {inspectedChief.member && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        const m = inspectedChief.member!;
                                        setSelectedRole(null);
                                        onRequestFire({
                                            type: 'staff',
                                            role: inspectedChief.role,
                                            name: m.name,
                                            roleLabel: inspectedChief.title,
                                            weeklySalary: m.salary,
                                            severanceCost: m.salary * (1 + Math.max(1, m.contractYears ?? 2)),
                                        });
                                    }}
                                    className="min-h-[44px] px-4 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-xs font-bold text-rose-200 cursor-pointer"
                                >
                                    Desvincular
                                </button>
                            )}
                        </div>
                    }
                >
                    <div className="space-y-4">
                        <div className="flex items-center gap-3.5 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
                            <StaffMonogramBadge
                                name={inspectedChief.member?.name || 'VC'}
                                power={inspectedChief.power}
                                size="md"
                            />
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                    <span className="text-base font-black text-white truncate">
                                        {inspectedChief.member?.name || 'Puesto Vacante'}
                                    </span>
                                    {inspectedChief.member?.nationality && (
                                        <CountryFlag country={inspectedChief.member.nationality} size="xs" />
                                    )}
                                </div>
                                <p className="text-xs text-slate-300 mt-0.5">
                                    {inspectedChief.member?.specialty || inspectedChief.subtitle}
                                </p>
                            </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2">
                            <StatCell label="Nivel" value={`${inspectedChief.power}/100`} accent="text-[var(--apex-gold)]" />
                            <StatCell
                                label="Salario/sem"
                                value={inspectedChief.member ? formatCurrencyShort(inspectedChief.member.salary) : '€0'}
                            />
                            <StatCell
                                label="Contrato"
                                value={inspectedChief.member ? `${inspectedChief.member.contractYears ?? 2} años` : 'Vacante'}
                                accent={inspectedChief.member && (inspectedChief.member.contractYears ?? 2) <= 1 ? 'text-amber-300' : 'text-white'}
                            />
                        </div>

                        <div className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-200 block">
                                Impacto en el Club
                            </span>
                            <p className="text-xs text-slate-300 leading-relaxed">{inspectedChief.description}</p>
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200">
                                    {inspectedChief.impactChip}
                                </span>
                                {inspectedChief.synergyLabel && (
                                    <span className="text-xs font-bold px-2.5 py-1 rounded-lg bg-emerald-500/15 border border-emerald-400/30 text-emerald-300">
                                        Sinergia: {inspectedChief.synergyLabel}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </BottomSheet>
            )}
        </div>
    );
});
