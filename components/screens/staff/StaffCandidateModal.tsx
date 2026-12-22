import React, { useMemo, useState } from 'react';
import { Coach, StaffMember, Scout, Team, GameMode, Stadium, GameState, LeagueId, LeagueTableRow } from '../../../types';
import { formatCurrencyShort } from '../../../utils';
import { ArrowUpRight, ArrowDownRight, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { BottomSheet, StatCell } from '../transfers/TransferUI';
import { STYLE_ES } from './staffUiTypes';
import { evaluateStaffAttractiveness } from '../../../services/staffAttractiveness';
import { CountryFlag } from '../../common/CountryFlag';
import { StaffRoleEmblem } from './StaffCrestIcons';

export type MarketRoleType =
    | 'coach'
    | 'doctor'
    | 'fitness_coach'
    | 'sporting_director'
    | 'youth_coach'
    | 'commercial_director'
    | 'global_scout_director'
    | 'scout';

interface StaffCandidateModalProps {
    isOpen: boolean;
    roleType: MarketRoleType | null;
    roleTitle: string;
    balance: number;
    team?: Team;
    gameMode?: GameMode;
    stadium?: Stadium;
    seasonHistory?: GameState['seasonHistory'];
    leagueTables?: Partial<Record<LeagueId, LeagueTableRow[]>>;
    currentCoach?: Coach;
    currentStaff?: StaffMember;
    coachCandidates: Coach[];
    staffCandidates: StaffMember[];
    scoutCandidates: Scout[];
    hiredScoutIds: Set<string>;
    canRefreshMarket: boolean;
    onRefreshMarket: () => void;
    onClose: () => void;
    onHireCoach: (coach: Coach) => void;
    onHireStaff: (staff: StaffMember) => void;
    onHireScout: (scout: Scout) => void;
}

type MarketFilter = 'ALL' | 'WILLING' | 'UPGRADE';

const renderDelta = (diff: number, suffix = '', invertColor = false) => {
    if (diff === 0) return <span className="text-slate-400 text-xs">Igual</span>;
    const isPositive = diff > 0;
    const isGood = invertColor ? !isPositive : isPositive;
    return (
        <span className={`inline-flex items-center gap-0.5 text-xs font-bold tabular-nums ${isGood ? 'text-emerald-300' : 'text-rose-300'}`}>
            {isPositive ? <ArrowUpRight className="w-3.5 h-3.5" /> : <ArrowDownRight className="w-3.5 h-3.5" />}
            {isPositive ? `+${diff}${suffix}` : `${diff}${suffix}`}
        </span>
    );
};

export const StaffCandidateModal: React.FC<StaffCandidateModalProps> = React.memo(({
    isOpen,
    roleType,
    roleTitle,
    balance,
    team,
    gameMode,
    stadium,
    seasonHistory,
    leagueTables,
    currentCoach,
    currentStaff,
    coachCandidates,
    staffCandidates,
    scoutCandidates,
    hiredScoutIds,
    canRefreshMarket,
    onRefreshMarket,
    onClose,
    onHireCoach,
    onHireStaff,
    onHireScout,
}) => {
    const [filter, setFilter] = useState<MarketFilter>('ALL');

    const currentPower = roleType === 'coach'
        ? (currentCoach?.prestige ?? 40)
        : roleType === 'scout'
        ? 0
        : (currentStaff?.power ?? 40);

    const currentSalary = roleType === 'coach'
        ? (currentCoach?.salary ?? 0)
        : roleType === 'scout'
        ? 0
        : (currentStaff?.salary ?? 0);

    const sortedCoaches = useMemo(() => {
        const list = [...coachCandidates].sort((a, b) => b.prestige - a.prestige);
        return list.filter((c) => {
            if (filter === 'UPGRADE' && c.prestige <= currentPower) return false;
            if (filter === 'WILLING' && team) {
                const attr = evaluateStaffAttractiveness({
                    candidatePower: c.prestige,
                    team,
                    gameMode,
                    stadium,
                    seasonHistory,
                    leagueTables,
                    treasuryBalance: balance,
                });
                if (!attr.willing || balance < Math.round(c.signingBonus * attr.feeMultiplier)) return false;
            }
            return true;
        });
    }, [coachCandidates, filter, currentPower, team, gameMode, stadium, seasonHistory, leagueTables, balance]);

    const sortedStaff = useMemo(() => {
        const list = [...staffCandidates].sort((a, b) => b.power - a.power);
        return list.filter((s) => {
            if (filter === 'UPGRADE' && s.power <= currentPower) return false;
            if (filter === 'WILLING' && team) {
                const attr = evaluateStaffAttractiveness({
                    candidatePower: s.power,
                    team,
                    gameMode,
                    stadium,
                    seasonHistory,
                    leagueTables,
                    treasuryBalance: balance,
                });
                if (!attr.willing || balance < Math.round(s.hiringFee * attr.feeMultiplier)) return false;
            }
            return true;
        });
    }, [staffCandidates, filter, currentPower, team, gameMode, stadium, seasonHistory, leagueTables, balance]);

    const availableScouts = useMemo(
        () => scoutCandidates.filter(s => !hiredScoutIds.has(s.id)).sort((a, b) => (b.efficiency + b.accuracy) - (a.efficiency + a.accuracy)),
        [scoutCandidates, hiredScoutIds]
    );

    const currentHolderLabel = roleType === 'coach'
        ? (currentCoach ? `${currentCoach.name} (${currentCoach.prestige})` : 'Vacante (40)')
        : (currentStaff ? `${currentStaff.name} (${currentStaff.power})` : 'Vacante (40)');

    return (
        <BottomSheet
            open={isOpen && roleType !== null}
            onClose={onClose}
            size="lg"
            title={roleType ? `Mercado · ${roleTitle}` : undefined}
            footer={
                <div className="flex items-center justify-between gap-2">
                    <button
                        type="button"
                        disabled={!canRefreshMarket}
                        onClick={onRefreshMarket}
                        className={`min-h-[44px] px-3.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border transition-colors ${
                            canRefreshMarket
                                ? 'bg-white/5 hover:bg-white/10 border-white/10 text-white cursor-pointer'
                                : 'bg-white/[0.02] border-white/5 text-slate-500 cursor-not-allowed'
                        }`}
                    >
                        <RefreshCw className="w-4 h-4" />
                        <span>{canRefreshMarket ? 'Renovar cartera' : 'Renovado esta semana'}</span>
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="min-h-[44px] px-5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold cursor-pointer"
                    >
                        Cerrar
                    </button>
                </div>
            }
        >
            {roleType && (
                <div className="space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                        <StatCell
                            label="Disponible"
                            value={formatCurrencyShort(balance)}
                            accent="text-emerald-300"
                        />
                        {roleType !== 'scout' ? (
                            <StatCell
                                label="Titular actual"
                                value={<span className="truncate block text-xs font-bold text-white">{currentHolderLabel}</span>}
                            />
                        ) : (
                            <StatCell
                                label="Modalidad"
                                value="Red de ojeo"
                                accent="text-sky-300"
                            />
                        )}
                    </div>

                    {roleType !== 'scout' && (
                        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                            {([
                                { id: 'ALL' as MarketFilter, label: 'Todos' },
                                { id: 'WILLING' as MarketFilter, label: 'Fichables ahora' },
                                { id: 'UPGRADE' as MarketFilter, label: 'Mejora +PTS' },
                            ]).map((f) => {
                                const active = filter === f.id;
                                return (
                                    <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => setFilter(f.id)}
                                        className={`min-h-[38px] px-3 rounded-xl text-xs font-bold border whitespace-nowrap cursor-pointer transition-colors ${
                                            active
                                                ? 'bg-[var(--apex-gold)]/20 border-amber-400/50 text-amber-200'
                                                : 'bg-white/[0.03] border-white/10 text-slate-300 hover:text-white'
                                        }`}
                                    >
                                        {f.label}
                                    </button>
                                );
                            })}
                        </div>
                    )}

                    <div className="space-y-2.5">
                        {roleType === 'coach' && sortedCoaches.map(c => {
                            const attr = team ? evaluateStaffAttractiveness({
                                candidatePower: c.prestige,
                                team,
                                gameMode,
                                stadium,
                                seasonHistory,
                                leagueTables,
                                treasuryBalance: balance,
                            }) : { willing: true, feeMultiplier: 1, salaryMultiplier: 1, badgeLabel: 'Disponible' };
                            const effectiveFee = Math.round(c.signingBonus * attr.feeMultiplier);
                            const effectiveSalary = Math.round(c.salary * attr.salaryMultiplier);
                            const canAfford = attr.willing && balance >= effectiveFee;
                            const powerDiff = c.prestige - currentPower;
                            const salaryDiff = effectiveSalary - currentSalary;

                            return (
                                <div key={c.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-white/10 bg-white/[0.02]">
                                    <div className="flex items-start gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-xl bg-emerald-500/10 border border-emerald-400/25 flex items-center justify-center text-emerald-300 shrink-0">
                                            <StaffRoleEmblem role="coach" className="w-5 h-5" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="font-bold text-sm text-white truncate">{c.name}</span>
                                                <CountryFlag country={c.nationality} size="xs" />
                                                <span className="text-xs px-2 py-0.5 rounded-md bg-white/10 text-slate-200 font-semibold">
                                                    {STYLE_ES[c.style] || c.style} · {c.preferredFormation}
                                                </span>
                                                <span className={`text-xs px-2 py-0.5 rounded-md font-bold ${
                                                    !attr.willing
                                                        ? 'bg-rose-500/15 text-rose-300'
                                                        : attr.feeMultiplier > 1
                                                            ? 'bg-amber-500/15 text-amber-200'
                                                            : 'bg-emerald-500/15 text-emerald-300'
                                                }`}>
                                                    {attr.badgeLabel}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-slate-300 tabular-nums">
                                                <span>Nivel: <strong className="text-white">{currentPower} → {c.prestige}</strong> ({renderDelta(powerDiff, ' PTS')})</span>
                                                <span>Salario: <strong className="text-white">{formatCurrencyShort(effectiveSalary)}</strong>/s ({renderDelta(Math.round(salaryDiff / 1000), 'K', true)})</span>
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={!canAfford}
                                        onClick={() => { onHireCoach(c); onClose(); }}
                                        className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl text-xs font-black transition-colors ${
                                            canAfford
                                                ? 'bg-[var(--apex-gold)] hover:brightness-110 text-slate-950 cursor-pointer'
                                                : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                                        }`}
                                    >
                                        {canAfford ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                                        <span>{attr.willing ? `Fichar · ${formatCurrencyShort(effectiveFee)}` : 'No disponible'}</span>
                                    </button>
                                </div>
                            );
                        })}

                        {roleType !== 'coach' && roleType !== 'scout' && sortedStaff.map(s => {
                            const attr = team ? evaluateStaffAttractiveness({
                                candidatePower: s.power,
                                team,
                                gameMode,
                                stadium,
                                seasonHistory,
                                leagueTables,
                                treasuryBalance: balance,
                            }) : { willing: true, feeMultiplier: 1, salaryMultiplier: 1, badgeLabel: 'Disponible' };
                            const effectiveFee = Math.round(s.hiringFee * attr.feeMultiplier);
                            const effectiveSalary = Math.round(s.salary * attr.salaryMultiplier);
                            const canAfford = attr.willing && balance >= effectiveFee;
                            const powerDiff = s.power - currentPower;
                            const salaryDiff = effectiveSalary - currentSalary;

                            return (
                                <div key={s.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-white/10 bg-white/[0.02]">
                                    <div className="flex items-start gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-xl bg-amber-500/10 border border-amber-400/25 flex items-center justify-center text-amber-300 shrink-0">
                                            <StaffRoleEmblem role={roleType} className="w-5 h-5" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="font-bold text-sm text-white truncate">{s.name}</span>
                                                {s.nationality && <CountryFlag country={s.nationality} size="xs" />}
                                                <span className={`text-xs px-2 py-0.5 rounded-md font-bold ${
                                                    !attr.willing
                                                        ? 'bg-rose-500/15 text-rose-300'
                                                        : attr.feeMultiplier > 1
                                                            ? 'bg-amber-500/15 text-amber-200'
                                                            : 'bg-emerald-500/15 text-emerald-300'
                                                }`}>
                                                    {attr.badgeLabel}
                                                </span>
                                            </div>
                                            {s.specialty && (
                                                <div className="text-xs text-slate-300 truncate mt-0.5">{s.specialty}</div>
                                            )}
                                            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-slate-300 tabular-nums">
                                                <span>Nivel: <strong className="text-white">{currentPower} → {s.power}</strong> ({renderDelta(powerDiff, ' PTS')})</span>
                                                <span>Salario: <strong className="text-white">{formatCurrencyShort(effectiveSalary)}</strong>/s ({renderDelta(Math.round(salaryDiff / 1000), 'K', true)})</span>
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={!canAfford}
                                        onClick={() => { onHireStaff(s); onClose(); }}
                                        className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl text-xs font-black transition-colors ${
                                            canAfford
                                                ? 'bg-[var(--apex-gold)] hover:brightness-110 text-slate-950 cursor-pointer'
                                                : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                                        }`}
                                    >
                                        {canAfford ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                                        <span>{attr.willing ? `Contratar · ${formatCurrencyShort(effectiveFee)}` : 'No disponible'}</span>
                                    </button>
                                </div>
                            );
                        })}

                        {roleType === 'scout' && availableScouts.map(sc => {
                            const canAfford = balance >= sc.hiringFee;
                            return (
                                <div key={sc.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3.5 rounded-2xl border border-white/10 bg-white/[0.02]">
                                    <div className="flex items-start gap-3 min-w-0">
                                        <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-400/25 flex items-center justify-center text-sky-300 shrink-0">
                                            <StaffRoleEmblem role="scout" className="w-5 h-5" />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="font-bold text-sm text-white truncate">{sc.name}</span>
                                                <span className="text-xs px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-200 font-semibold">
                                                    Especialidad: {sc.specialty || 'General'}
                                                </span>
                                            </div>
                                            <div className="flex flex-wrap items-center gap-3 mt-1.5 text-xs text-slate-300 tabular-nums">
                                                <span>Eficiencia: <strong className="text-white">{sc.efficiency}%</strong></span>
                                                <span>Precisión: <strong className="text-white">{sc.accuracy}%</strong></span>
                                                <span>Salario: <strong className="text-white">{formatCurrencyShort(sc.salary)}</strong>/s</span>
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        type="button"
                                        disabled={!canAfford}
                                        onClick={() => { onHireScout(sc); onClose(); }}
                                        className={`shrink-0 inline-flex items-center justify-center gap-1.5 min-h-[44px] px-4 rounded-xl text-xs font-black transition-colors ${
                                            canAfford
                                                ? 'bg-[var(--apex-gold)] hover:brightness-110 text-slate-950 cursor-pointer'
                                                : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                                        }`}
                                    >
                                        {canAfford ? <Check className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
                                        <span>Contratar · {formatCurrencyShort(sc.hiringFee)}</span>
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </BottomSheet>
    );
});
