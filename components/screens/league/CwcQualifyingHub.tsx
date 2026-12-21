import React, { useMemo, useState } from 'react';
import { ConfederationCode, GameState } from '../../../types';
import {
    CWC_CONFEDERATION_QUOTAS,
    getCwcHostConfig,
    isClubWorldCupSeason,
} from '../../../services/cwcCalendar';
import {
    createInitialCwcCycleState,
    resolveCwc32Qualifiers,
    CwcConfederationProjectionRow,
    QualifiedCwcSlot,
} from '../../../services/cwcCycleTracker';
import { getTeamConfederationAndCountry } from '../../../data/teams/worldCwcClubs';
import { TeamLogo, usePacksVersion } from '../../../data/teams/helpers';
import { Trophy, Lock, Home, TrendingUp, Info, Sparkles, ShieldCheck } from 'lucide-react';

interface CwcQualifyingHubProps {
    gameState: GameState;
}

type HubFilterTab = 'ALL' | ConfederationCode;

const CONFED_META: Record<ConfederationCode, { label: string; quota: number; color: string; competition: string }> = {
    UEFA: { label: 'UEFA', quota: CWC_CONFEDERATION_QUOTAS.UEFA, color: 'text-sky-300 border-sky-400/30 bg-sky-500/10', competition: 'Champions League' },
    CONMEBOL: { label: 'CONMEBOL', quota: CWC_CONFEDERATION_QUOTAS.CONMEBOL, color: 'text-amber-300 border-amber-400/30 bg-amber-500/10', competition: 'Copa Libertadores' },
    CONCACAF: { label: 'CONCACAF', quota: CWC_CONFEDERATION_QUOTAS.CONCACAF, color: 'text-emerald-300 border-emerald-400/30 bg-emerald-500/10', competition: 'Concachampions' },
    AFC: { label: 'AFC', quota: CWC_CONFEDERATION_QUOTAS.AFC, color: 'text-purple-300 border-purple-400/30 bg-purple-500/10', competition: 'AFC Champions' },
    CAF: { label: 'CAF', quota: CWC_CONFEDERATION_QUOTAS.CAF, color: 'text-orange-300 border-orange-400/30 bg-orange-500/10', competition: 'CAF Champions' },
    OFC: { label: 'OFC', quota: CWC_CONFEDERATION_QUOTAS.OFC, color: 'text-teal-300 border-teal-400/30 bg-teal-500/10', competition: 'OFC Champions' },
};

const TABS: Array<{ id: HubFilterTab; label: string }> = [
    { id: 'ALL', label: 'Todos los 32' },
    { id: 'UEFA', label: 'UEFA · 12' },
    { id: 'CONMEBOL', label: 'CONMEBOL · 6' },
    { id: 'CONCACAF', label: 'CONCACAF · 4' },
    { id: 'AFC', label: 'AFC · 4' },
    { id: 'CAF', label: 'CAF · 4' },
    { id: 'OFC', label: 'OFC · 1' },
];

export const CwcQualifyingHub: React.FC<CwcQualifyingHubProps> = ({ gameState }) => {
    usePacksVersion();
    const [activeTab, setActiveTab] = useState<HubFilterTab>('ALL');

    const cycle = useMemo(
        () => gameState.cwcCycle || createInitialCwcCycleState(gameState.allTeams, Math.max(2025, gameState.season)),
        [gameState.cwcCycle, gameState.allTeams, gameState.season]
    );

    const breakdown = useMemo(
        () => resolveCwc32Qualifiers(cycle, gameState.allTeams, gameState.tables, cycle.targetTournamentSeason),
        [cycle, gameState.allTeams, gameState.tables]
    );

    const hostConfig = useMemo(() => getCwcHostConfig(breakdown.editionSeason), [breakdown.editionSeason]);
    const cycleYears = useMemo(() => {
        const years: number[] = [];
        for (let y = cycle.cycleStartSeason; y <= cycle.cycleEndSeason; y++) years.push(y);
        return years;
    }, [cycle.cycleStartSeason, cycle.cycleEndSeason]);

    const userMeta = useMemo(() => getTeamConfederationAndCountry(gameState.team), [gameState.team]);
    const userQualifiedSlot = useMemo(
        () => breakdown.qualifiers.find(q => q.team.id === gameState.team.id),
        [breakdown.qualifiers, gameState.team.id]
    );
    const userConfedRow = useMemo(
        () => breakdown.byConfederation[userMeta.confederation]?.find(r => r.entry.teamId === gameState.team.id),
        [breakdown.byConfederation, userMeta.confederation, gameState.team.id]
    );
    const userCountryCount = breakdown.countryCounts[userMeta.country] || 0;
    const isEditionYear = isClubWorldCupSeason(gameState.season);

    const teamsById = useMemo(() => {
        const map = new Map<number, GameState['allTeams'][number]>();
        for (const t of gameState.allTeams) map.set(t.id, t);
        return map;
    }, [gameState.allTeams]);

    const sortedQualifiers32 = useMemo(() => {
        const routeOrder: Record<QualifiedCwcSlot['route'], number> = { HOST: 0, CHAMPION: 1, RANKING: 2 };
        return [...breakdown.qualifiers].sort((a, b) => {
            if (routeOrder[a.route] !== routeOrder[b.route]) return routeOrder[a.route] - routeOrder[b.route];
            if (b.cyclePoints !== a.cyclePoints) return b.cyclePoints - a.cyclePoints;
            return b.team.rating - a.team.rating;
        });
    }, [breakdown.qualifiers]);

    const renderStatusBadge = (
        status: CwcConfederationProjectionRow['status'] | 'QUALIFIED_HOST' | 'QUALIFIED_CHAMPION' | 'QUALIFIED_RANKING',
        countryCount: number
    ) => {
        switch (status) {
            case 'QUALIFIED_CHAMPION':
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-500/20 text-amber-300 border border-amber-400/40 whitespace-nowrap">
                        <Trophy className="w-3 h-3 text-amber-400" /> Campeón
                    </span>
                );
            case 'QUALIFIED_RANKING':
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-emerald-500/20 text-emerald-300 border border-emerald-400/40 whitespace-nowrap">
                        <TrendingUp className="w-3 h-3 text-emerald-400" /> Ranking
                    </span>
                );
            case 'QUALIFIED_HOST':
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-sky-500/20 text-sky-300 border border-sky-400/40 whitespace-nowrap">
                        <Home className="w-3 h-3 text-sky-400" /> Anfitrión
                    </span>
                );
            case 'BLOCKED_COUNTRY_CAP':
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-rose-500/15 text-rose-300 border border-rose-400/35 whitespace-nowrap">
                        <Lock className="w-3 h-3 text-rose-400" /> Tope País ({Math.max(2, countryCount)}/2)
                    </span>
                );
            default:
                return (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-white/5 text-slate-400 border border-white/10 whitespace-nowrap">
                        Fuera de corte
                    </span>
                );
        }
    };

    const routeToStatus = (route: QualifiedCwcSlot['route']): CwcConfederationProjectionRow['status'] => {
        if (route === 'HOST') return 'QUALIFIED_HOST';
        if (route === 'CHAMPION') return 'QUALIFIED_CHAMPION';
        return 'QUALIFIED_RANKING';
    };

    const handleTabKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
        const idx = TABS.findIndex(t => t.id === activeTab);
        if (idx < 0) return;
        let nextIdx = -1;
        if (e.key === 'ArrowRight') nextIdx = (idx + 1) % TABS.length;
        else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + TABS.length) % TABS.length;
        else if (e.key === 'Home') nextIdx = 0;
        else if (e.key === 'End') nextIdx = TABS.length - 1;
        if (nextIdx >= 0) {
            e.preventDefault();
            setActiveTab(TABS[nextIdx].id);
        }
    };

    return (
        <div className="space-y-5">
            {/* TOP BANNER: 4-YEAR CYCLE & HOST NATION */}
            <div className="rounded-2xl border border-amber-500/25 bg-gradient-to-br from-slate-900/90 via-[#0d1424] to-amber-950/20 p-4 sm:p-5 space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-widest bg-amber-400/15 text-amber-300 border border-amber-400/30">
                                <Sparkles className="w-3 h-3" /> Camino al Mundial de Clubes FIFA
                            </span>
                            <span className="text-[11px] font-bold text-slate-400">
                                Ciclo {cycle.cycleStartSeason}–{cycle.cycleEndSeason} · {isEditionYear ? 'Año de Edición' : 'Temporada Clasificatoria'}
                            </span>
                        </div>
                        <h3 id="cwc-qualifying-heading" className="text-lg sm:text-xl font-black text-white tracking-tight">
                            Mundial de Clubes FIFA {breakdown.editionSeason} · Sede: {hostConfig.countryName} ({hostConfig.countryCode})
                        </h3>
                        <p className="text-xs text-slate-400 max-w-2xl">
                            32 cupos oficiales (12 UEFA, 6 CONMEBOL, 4 CONCACAF, 4 AFC, 4 CAF, 1 OFC y 1 Anfitrión). Solo suman partidos de Champions/Libertadores desde Fase de Grupos en 90 minutos.
                        </p>
                    </div>

                    {/* USER CLUB QUALIFICATION STATUS CARD */}
                    <div className={`rounded-xl border px-4 py-3 min-w-[260px] shrink-0 ${
                        userQualifiedSlot
                            ? 'bg-emerald-950/30 border-emerald-400/40'
                            : userConfedRow?.status === 'BLOCKED_COUNTRY_CAP'
                                ? 'bg-rose-950/25 border-rose-400/40'
                                : 'bg-slate-950/70 border-white/10'
                    }`}>
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                            <span className="text-[10px] font-black uppercase tracking-wider text-slate-400">Tu Club</span>
                            {userQualifiedSlot
                                ? renderStatusBadge(routeToStatus(userQualifiedSlot.route), userCountryCount)
                                : userConfedRow
                                    ? renderStatusBadge(userConfedRow.status, userCountryCount)
                                    : renderStatusBadge('OUTSIDE_CUTOFF', userCountryCount)}
                        </div>
                        <div className="flex items-center gap-2.5">
                            <TeamLogo team={gameState.team} className="w-8 h-8 object-contain shrink-0" />
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-black text-white truncate">{gameState.team.name}</p>
                                <p className="text-[11px] text-slate-400">
                                    {userMeta.confederation} (#{userConfedRow?.rankInConfederation || '—'}) · {userConfedRow?.entry.totalPoints ?? 0} pts ciclo · País {userCountryCount}/2
                                </p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* ANNUAL CONTINENTAL CHAMPIONS STRIP */}
                <div className="border-t border-white/5 pt-3.5">
                    <div className="flex items-center justify-between gap-2 mb-2.5">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
                            Campeones Continentales del Ciclo ({cycle.cycleStartSeason}–{cycle.cycleEndSeason})
                        </span>
                        <span className="text-[10px] text-slate-500 font-semibold">
                            Si repite campeón, el cupo pasa al Ranking de 4 Años (nunca al subcampeón)
                        </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {cycleYears.map(yr => {
                            const yearChamps = cycle.champions.filter(c => c.season === yr);
                            return (
                                <div key={yr} className="rounded-xl bg-black/30 border border-white/5 p-2.5 space-y-1.5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[11px] font-black text-amber-400">{yr}</span>
                                        <span className="text-[10px] text-slate-500 font-bold">
                                            {yearChamps.length > 0 ? `${yearChamps.length} campeones` : 'Por definir'}
                                        </span>
                                    </div>
                                    {yearChamps.length === 0 ? (
                                        <p className="text-[11px] text-slate-500 italic py-1">Temporada aún en disputa</p>
                                    ) : (
                                        <div className="space-y-1 max-h-28 overflow-y-auto pr-1">
                                            {yearChamps.map((rec, idx) => {
                                                const t = teamsById.get(rec.teamId);
                                                return (
                                                    <div key={`${yr}-${rec.confederation}-${idx}`} className="flex items-center justify-between gap-1.5 text-[11px]">
                                                        <div className="flex items-center gap-1.5 min-w-0">
                                                            <span className="text-[9px] font-black px-1 py-0.2 rounded bg-white/5 text-slate-400 shrink-0">
                                                                {rec.confederation.slice(0, 4)}
                                                            </span>
                                                            {t && <TeamLogo team={t} className="w-4 h-4 object-contain shrink-0" />}
                                                            <span className="text-slate-200 font-semibold truncate">{rec.teamName}</span>
                                                        </div>
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* FILTER TABS (WAI-ARIA SINGLE SCROLLABLE ROW) */}
            <div
                role="tablist"
                aria-label="Filtrar clasificación al Mundial de Clubes por confederación"
                onKeyDown={handleTabKeyDown}
                className="flex flex-nowrap overflow-x-auto gap-1.5 p-1.5 rounded-2xl bg-black/40 border border-white/10 scrollbar-none"
            >
                {TABS.map(tab => {
                    const selected = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            id={`cwc-tab-${tab.id}`}
                            aria-selected={selected}
                            tabIndex={selected ? 0 : -1}
                            onClick={() => setActiveTab(tab.id)}
                            className={`relative shrink-0 px-3.5 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-colors whitespace-nowrap ${
                                selected
                                    ? 'bg-amber-400/15 text-amber-300 border-b-2 border-amber-400'
                                    : 'text-slate-400 hover:text-white hover:bg-white/5 border-b-2 border-transparent'
                            }`}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* QUALIFICATION TABLE PANEL */}
            <div
                role="tabpanel"
                aria-labelledby={`cwc-tab-${activeTab}`}
                className="rounded-2xl bg-[#0c111d] border border-white/10 overflow-hidden shadow-xl"
            >
                <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby="cwc-qualifying-heading"
                    className="overflow-x-auto focus:outline-none focus:ring-2 focus:ring-amber-400/40"
                >
                    {activeTab === 'ALL' ? (
                        <table className="w-full text-left border-collapse min-w-[680px]">
                            <thead>
                                <tr className="bg-black/40 text-[10px] font-black uppercase tracking-wider text-slate-400 border-b border-white/10">
                                    <th scope="col" className="px-3 py-3 w-12 text-center">#</th>
                                    <th scope="col" className="px-3 py-3">Club Clasificado</th>
                                    <th scope="col" className="px-3 py-3 text-center">Confederación</th>
                                    <th scope="col" className="px-3 py-3 text-center">País</th>
                                    <th scope="col" className="px-3 py-3 text-center">Vía de Acceso</th>
                                    <th scope="col" className="px-3 py-3 text-center">Títulos Ciclo</th>
                                    <th scope="col" className="px-3 py-3 text-right text-amber-400">Pts 4 Años</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 text-xs">
                                {sortedQualifiers32.map((slot, idx) => {
                                    const isUser = slot.team.id === gameState.team.id;
                                    const meta = CONFED_META[slot.confederation];
                                    return (
                                        <tr
                                            key={`${slot.team.id}-${slot.route}`}
                                            className={`transition-colors ${isUser ? 'bg-amber-500/10' : 'hover:bg-white/[0.03]'}`}
                                        >
                                            <td className="px-3 py-2.5 text-center font-black text-slate-400">{idx + 1}</td>
                                            <th scope="row" className="px-3 py-2.5 font-normal">
                                                <div className="flex items-center gap-2.5">
                                                    <TeamLogo team={slot.team} className="w-5 h-5 object-contain shrink-0" />
                                                    <span className={`font-bold whitespace-nowrap ${isUser ? 'text-amber-300 font-black' : 'text-white'}`}>
                                                        {slot.team.name}
                                                    </span>
                                                </div>
                                            </th>
                                            <td className="px-3 py-2.5 text-center">
                                                <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-black border whitespace-nowrap ${meta.color}`}>
                                                    {meta.label}
                                                </span>
                                            </td>
                                            <td className="px-3 py-2.5 text-center font-bold text-slate-300 whitespace-nowrap">{slot.country}</td>
                                            <td className="px-3 py-2.5 text-center">
                                                {renderStatusBadge(routeToStatus(slot.route), breakdown.countryCounts[slot.country] || 0)}
                                            </td>
                                            <td className="px-3 py-2.5 text-center font-bold text-slate-300">
                                                {slot.continentalTitlesCount > 0 ? (
                                                    <span className="inline-flex items-center justify-center gap-1">
                                                        <Trophy className="w-3.5 h-3.5 text-amber-400" />
                                                        {slot.continentalTitlesCount}
                                                    </span>
                                                ) : '—'}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-black text-white tabular-nums">{slot.cyclePoints}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    ) : (
                        <table className="w-full text-left border-collapse min-w-[740px]">
                            <thead>
                                <tr className="bg-black/40 text-[10px] font-black uppercase tracking-wider text-slate-400 border-b border-white/10">
                                    <th scope="col" className="px-3 py-3 w-12 text-center">#</th>
                                    <th scope="col" className="px-3 py-3">Club ({CONFED_META[activeTab].label} · Cupo {CONFED_META[activeTab].quota})</th>
                                    <th scope="col" className="px-3 py-3 text-center">País</th>
                                    {cycleYears.map(yr => (
                                        <th key={yr} scope="col" className="px-2 py-3 text-center">{yr}</th>
                                    ))}
                                    <th scope="col" className="px-2 py-3 text-center">DG</th>
                                    <th scope="col" className="px-3 py-3 text-right text-amber-400">Pts 4A</th>
                                    <th scope="col" className="px-3 py-3 text-right">Estado Mundial</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 text-xs">
                                {(breakdown.byConfederation[activeTab] || []).slice(0, 32).map((row) => {
                                    const isUser = row.entry.teamId === gameState.team.id;
                                    const clubTeam = row.team || teamsById.get(row.entry.teamId);
                                    const cCount = breakdown.countryCounts[row.entry.country] || 0;
                                    return (
                                        <tr
                                            key={row.entry.teamId}
                                            className={`transition-colors ${
                                                isUser
                                                    ? 'bg-amber-500/10'
                                                    : row.status === 'BLOCKED_COUNTRY_CAP'
                                                        ? 'opacity-70 hover:bg-rose-950/15'
                                                        : 'hover:bg-white/[0.03]'
                                            }`}
                                        >
                                            <td className="px-3 py-2.5 text-center font-black text-slate-400">{row.rankInConfederation}</td>
                                            <th scope="row" className="px-3 py-2.5 font-normal">
                                                <div className="flex items-center gap-2.5">
                                                    {clubTeam && <TeamLogo team={clubTeam} className="w-5 h-5 object-contain shrink-0" />}
                                                    <span className={`font-bold whitespace-nowrap ${isUser ? 'text-amber-300 font-black' : 'text-white'}`}>
                                                        {row.entry.teamName}
                                                    </span>
                                                </div>
                                            </th>
                                            <td className="px-3 py-2.5 text-center font-bold text-slate-300 whitespace-nowrap">{row.entry.country}</td>
                                            {cycleYears.map(yr => (
                                                <td key={yr} className="px-2 py-2.5 text-center text-slate-400 tabular-nums">
                                                    {row.entry.seasonPoints[yr] || 0}
                                                </td>
                                            ))}
                                            <td className={`px-2 py-2.5 text-center font-bold tabular-nums ${
                                                row.entry.goalDifference > 0 ? 'text-emerald-400' : row.entry.goalDifference < 0 ? 'text-rose-400' : 'text-slate-400'
                                            }`}>
                                                {row.entry.goalDifference > 0 ? `+${row.entry.goalDifference}` : row.entry.goalDifference}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-black text-white tabular-nums">{row.entry.totalPoints}</td>
                                            <td className="px-3 py-2.5 text-right">{renderStatusBadge(row.status, cCount)}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    )}
                </div>

                {/* CRITERIA FOOTER */}
                <div className="px-4 py-3 bg-black/30 border-t border-white/5 flex items-start gap-2 text-[11px] text-slate-400">
                    <Info className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                        <strong className="text-slate-200">Regla FIFA Oficial:</strong> Tope de <strong className="text-white">2 clubes por país</strong> (única excepción: 3 o 4 campeones continentales distintos de una misma federación). Coeficiente en 90': <strong className="text-sky-300">UEFA</strong> (+2V / +1E / +4 Grupos / +5 Octavos / +1 Cuartos-Final) · <strong className="text-amber-300">FIFA Estándar</strong> (+3V / +1E / +3 Grupos / +3 cada ronda KO). Europa League y Sudamericana suman 0 pts.
                    </span>
                </div>
            </div>
        </div>
    );
};
