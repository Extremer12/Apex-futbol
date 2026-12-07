import React, { useMemo, useState } from 'react';
import { GameState, PendingSimulationResults, Team } from '../../types';
import { TeamLogo } from '../../data/teams/helpers';
import { ALL_COMPETITIONS } from '../screens/league/constants';
import { LeagueTable } from '../screens/league/LeagueTable';
import { CupView } from '../screens/league/CupView';
import { resolvePostMatchCompetitionView } from '../../services/matchdayHelpers';
import { resolveMatchColors } from './match/matchSimHelpers';
import { CalendarDays, ChevronRight, Table as TableIcon, Trophy } from 'lucide-react';

interface FullScreenPostMatchCompetitionProps {
    gameState: GameState;
    pendingResults: PendingSimulationResults;
    onFinishWeek: () => void;
}

const IMPACT_STYLES = {
    emerald: 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200',
    amber: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
    rose: 'bg-rose-500/15 border-rose-400/40 text-rose-200',
    cyan: 'bg-cyan-500/15 border-cyan-400/40 text-cyan-200',
};

export const FullScreenPostMatchCompetition: React.FC<FullScreenPostMatchCompetitionProps> = ({
    gameState,
    pendingResults,
    onFinishWeek
}) => {
    const [viewTab, setViewTab] = useState<'COMPETITION' | 'FIXTURES'>('COMPETITION');

    const postGameState = useMemo<GameState>(() => {
        const updatedUser = pendingResults.updatedAllTeams.find(t => t.id === gameState.team.id) || gameState.team;
        return {
            ...gameState,
            team: updatedUser,
            allTeams: pendingResults.updatedAllTeams,
            leagueTables: pendingResults.updatedLeagueTables,
            cups: pendingResults.updatedCups,
            schedule: pendingResults.updatedSchedule,
        };
    }, [gameState, pendingResults]);

    const teamsById = useMemo(
        () => new Map<number, Team>(postGameState.allTeams.map(t => [t.id, t])),
        [postGameState.allTeams]
    );

    const compContext = useMemo(
        () => resolvePostMatchCompetitionView(gameState, pendingResults),
        [gameState, pendingResults]
    );

    const finalResult = pendingResults.playerMatchResult;
    const homeTeam = (finalResult?.homeTeamId ? teamsById.get(finalResult.homeTeamId) : undefined) || postGameState.team;
    const awayTeam = (finalResult?.awayTeamId ? teamsById.get(finalResult.awayTeamId) : undefined) || postGameState.team;

    const { homeColor, awayColor } = useMemo(
        () => resolveMatchColors(homeTeam, awayTeam),
        [homeTeam, awayTeam]
    );

    const leagueDef = useMemo(
        () => (compContext.leagueId ? ALL_COMPETITIONS.find(c => c.id === compContext.leagueId) : undefined),
        [compContext.leagueId]
    );

    const targetCup = compContext.cupKey ? postGameState.cups?.[compContext.cupKey] : undefined;
    const isBracketMode = compContext.mode === 'CUP_BRACKET' || compContext.mode === 'ARG_PLAYOFF';

    return (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#04060E] text-white overflow-hidden select-none">
            {/* Ambient Dual-Team Stadium Glow */}
            <div aria-hidden className="fixed inset-0 pointer-events-none overflow-hidden">
                <div
                    className="absolute -top-28 left-0 w-1/2 h-80 opacity-25"
                    style={{ background: `radial-gradient(ellipse 65% 65% at 35% 30%, ${homeColor} 0%, transparent 72%)` }}
                />
                <div
                    className="absolute -top-28 right-0 w-1/2 h-80 opacity-25"
                    style={{ background: `radial-gradient(ellipse 65% 65% at 65% 30%, ${awayColor} 0%, transparent 72%)` }}
                />
            </div>

            {/* 1. POST-MATCH RESULT & STANDINGS IMPACT HEADER */}
            <header className="relative z-20 shrink-0 border-b border-white/10 bg-[#060913]/95 backdrop-blur-xl">
                <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 space-y-2.5">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                        {/* Final Result Pill */}
                        {finalResult && (
                            <div className="flex flex-wrap items-center gap-3">
                                <div className="flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-black/50 border border-white/10">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                        <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                                            <TeamLogo team={homeTeam} className="w-full h-full object-contain" />
                                        </div>
                                        <span className={`text-xs sm:text-sm font-black truncate max-w-[95px] sm:max-w-[140px] ${homeTeam.id === postGameState.team.id ? 'text-white' : 'text-slate-300'}`}>
                                            {homeTeam.shortName || homeTeam.name}
                                        </span>
                                    </div>

                                    <div className="px-2.5 py-0.5 rounded-lg bg-white/10 font-black text-sm sm:text-base text-white tabular-nums shrink-0">
                                        {finalResult.homeScore} - {finalResult.awayScore}
                                    </div>

                                    <div className="flex items-center gap-1.5 min-w-0">
                                        <span className={`text-xs sm:text-sm font-black truncate max-w-[95px] sm:max-w-[140px] ${awayTeam.id === postGameState.team.id ? 'text-white' : 'text-slate-300'}`}>
                                            {awayTeam.shortName || awayTeam.name}
                                        </span>
                                        <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                                            <TeamLogo team={awayTeam} className="w-full h-full object-contain" />
                                        </div>
                                    </div>

                                    {finalResult.penalties && (
                                        <span className="text-[10px] font-black uppercase text-amber-300 bg-amber-500/15 px-2 py-0.5 rounded border border-amber-400/30 tabular-nums">
                                            ({finalResult.penalties.home}-{finalResult.penalties.away} pen.)
                                        </span>
                                    )}
                                </div>

                                {/* Competition Impact Pill */}
                                <div className={`px-3 py-1.5 rounded-xl border text-xs ${IMPACT_STYLES[compContext.impactTone]}`}>
                                    <span className="font-black block leading-tight">{compContext.impactHeadline}</span>
                                    {compContext.impactDetail && (
                                        <span className="text-[10px] opacity-85 block mt-0.5">{compContext.impactDetail}</span>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* View Switcher (Table/Bracket vs Matchday Fixtures) */}
                        <div className="flex items-center gap-1.5 bg-slate-900/90 p-1 rounded-xl border border-white/10 self-start lg:self-auto shrink-0">
                            <button
                                type="button"
                                onClick={() => setViewTab('COMPETITION')}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer ${
                                    viewTab === 'COMPETITION'
                                        ? 'bg-[var(--apex-gold)] text-slate-950 shadow'
                                        : 'text-slate-300 hover:text-white hover:bg-white/5'
                                }`}
                            >
                                {isBracketMode ? <Trophy className="w-3.5 h-3.5" /> : <TableIcon className="w-3.5 h-3.5" />}
                                <span>{isBracketMode ? 'Cuadro y Llaves' : 'Tabla Actualizada'}</span>
                            </button>

                            {compContext.matchdayFixtures.length > 1 && (
                                <button
                                    type="button"
                                    onClick={() => setViewTab('FIXTURES')}
                                    className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-colors cursor-pointer ${
                                        viewTab === 'FIXTURES'
                                            ? 'bg-[var(--apex-gold)] text-slate-950 shadow'
                                            : 'text-slate-300 hover:text-white hover:bg-white/5'
                                    }`}
                                >
                                    <CalendarDays className="w-3.5 h-3.5" />
                                    <span>Resultados ({compContext.matchdayFixtures.length})</span>
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            {/* 2. FULLSCREEN COMPETITION VIEW */}
            <main className="relative z-10 flex-1 overflow-y-auto">
                <div className="max-w-6xl w-full mx-auto px-2 sm:px-6 py-4 sm:py-6 pb-10">
                    {viewTab === 'COMPETITION' ? (
                        (compContext.mode === 'LEAGUE' || compContext.mode === 'ARG_PLAYOFF') && compContext.leagueId ? (
                            <LeagueTable
                                table={postGameState.leagueTables[compContext.leagueId]}
                                title={leagueDef?.name || compContext.competitionName}
                                logoPath={leagueDef?.logo || ''}
                                isFirstDiv={leagueDef?.isFirstDiv ?? true}
                                leagueId={compContext.leagueId}
                                gameState={postGameState}
                                initialArgView={compContext.initialArgView}
                            />
                        ) : targetCup ? (
                            <CupView
                                cup={targetCup}
                                gameState={postGameState}
                                initialTab={compContext.cupInitialTab}
                                prioritizeUserGroup
                            />
                        ) : (
                            <div className="apex-card p-8 text-center text-sm text-slate-400">
                                Clasificación actualizada correctamente. Presioná Finalizar Jornada para continuar.
                            </div>
                        )
                    ) : (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between px-1">
                                <h2 className="text-sm sm:text-base font-black uppercase tracking-wider text-white">
                                    {compContext.competitionName} · {compContext.stageLabel}
                                </h2>
                                <span className="text-xs text-slate-400 font-semibold">
                                    {compContext.matchdayFixtures.length} partidos disputados
                                </span>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                {compContext.matchdayFixtures.map((m, idx) => {
                                    const h = teamsById.get(m.homeTeamId);
                                    const a = teamsById.get(m.awayTeamId);
                                    const isUserMatch = m.homeTeamId === postGameState.team.id || m.awayTeamId === postGameState.team.id;
                                    const pens = m.penalties || m.result?.penalties;

                                    return (
                                        <div
                                            key={m.id || idx}
                                            className={`p-3.5 rounded-2xl border flex items-center justify-between gap-2 ${
                                                isUserMatch
                                                    ? 'bg-[var(--apex-gold)]/10 border-[var(--apex-gold)]/45'
                                                    : 'bg-slate-900/75 border-white/10'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2 min-w-0 flex-1 justify-end text-right">
                                                <span className={`text-xs font-bold truncate ${m.homeTeamId === postGameState.team.id ? 'text-[var(--apex-gold)] font-black' : 'text-slate-200'}`}>
                                                    {h?.shortName || h?.name || 'Local'}
                                                </span>
                                                <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                                                    <TeamLogo team={h} className="w-full h-full object-contain" />
                                                </div>
                                            </div>

                                            <div className="px-3 py-1 rounded-xl bg-black/50 border border-white/10 text-center shrink-0 min-w-[64px]">
                                                <span className="text-sm font-black text-white tabular-nums block leading-none">
                                                    {m.result?.homeScore ?? 0} - {m.result?.awayScore ?? 0}
                                                </span>
                                                {pens && (
                                                    <span className="text-[9px] font-bold text-amber-300 block mt-0.5 tabular-nums">
                                                        ({pens.home}-{pens.away} p)
                                                    </span>
                                                )}
                                            </div>

                                            <div className="flex items-center gap-2 min-w-0 flex-1">
                                                <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                                                    <TeamLogo team={a} className="w-full h-full object-contain" />
                                                </div>
                                                <span className={`text-xs font-bold truncate ${m.awayTeamId === postGameState.team.id ? 'text-[var(--apex-gold)] font-black' : 'text-slate-200'}`}>
                                                    {a?.shortName || a?.name || 'Visitante'}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </div>
            </main>

            {/* 3. STICKY FINISH MATCHDAY FOOTER */}
            <footer className="relative z-20 shrink-0 pb-safe border-t border-white/10 bg-[#050814]/95 backdrop-blur-xl">
                <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <span className="text-[10px] font-black uppercase tracking-[0.18em] text-slate-400 block">
                            Panorama Actualizado
                        </span>
                        <p className="text-xs sm:text-sm font-bold text-white truncate">
                            {compContext.competitionName} · {compContext.stageLabel}
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={onFinishWeek}
                        className="apex-btn-gold apex-shine !w-auto !py-2.5 !px-5 sm:!px-7 !text-xs shrink-0 flex items-center gap-1.5 cursor-pointer"
                    >
                        <span>Finalizar Jornada</span>
                        <ChevronRight className="w-4 h-4" />
                    </button>
                </div>
            </footer>
        </div>
    );
};
