import React, { useEffect, useMemo } from 'react';
import { GameState } from '../../types';
import { GameAction } from '../../state/reducer';
import { TeamLogo } from '../../data/teams/helpers';
import { getTeamStadium } from '../../data/stadiums';
import { getMatchKickoffTime } from '../../services/seasonUtils';
import { findNextUserMatch, resolveMatchStageDetails } from '../../services/matchdayHelpers';
import { selectMatchSquad, getTeamStatsFromSquad } from '../../services/simulation/matchEngine';
import { resolveMatchColors } from './match/matchSimHelpers';
import { TacticalLineupView } from '../screens/squad/TacticalLineupView';
import { ArrowLeft, Play } from 'lucide-react';
import { playMatchTunnelStinger, stopMatchTunnelStinger } from '../../services/soundService';

interface FullScreenPreMatchTacticsProps {
    gameState: GameState;
    dispatch: React.Dispatch<GameAction>;
    isSimulating: boolean;
    onBack: () => void;
    onStartMatch: () => void;
}

export const FullScreenPreMatchTactics: React.FC<FullScreenPreMatchTacticsProps> = ({
    gameState,
    dispatch,
    isSimulating,
    onBack,
    onStartMatch
}) => {
    useEffect(() => {
        playMatchTunnelStinger();
        return () => stopMatchTunnelStinger();
    }, []);

    const nextMatch = useMemo(() => findNextUserMatch(gameState), [gameState]);

    const opponent = useMemo(() => {
        if (!nextMatch) return undefined;
        const isHome = nextMatch.homeTeamId === gameState.team.id;
        const oppId = isHome ? nextMatch.awayTeamId : nextMatch.homeTeamId;
        return gameState.allTeams.find(t => t.id === oppId);
    }, [nextMatch, gameState.allTeams, gameState.team.id]);

    const isHome = nextMatch ? nextMatch.homeTeamId === gameState.team.id : true;
    const homeTeam = isHome ? gameState.team : opponent;
    const awayTeam = !isHome ? gameState.team : opponent;

    const stageInfo = useMemo(
        () => (nextMatch ? resolveMatchStageDetails(nextMatch, gameState) : null),
        [nextMatch, gameState]
    );

    const { homeColor, awayColor } = useMemo(
        () => resolveMatchColors(homeTeam || gameState.team, awayTeam || gameState.team),
        [homeTeam, awayTeam, gameState.team]
    );

    const userLiveXI = useMemo(() => {
        const selected = selectMatchSquad(gameState.team);
        const stats = getTeamStatsFromSquad(selected.starters, gameState.team.coach, selected.formation);
        const effRating = Math.round((stats.attack + stats.midfield + stats.defense) / 3);
        const avgCondition = selected.starters.length > 0
            ? Math.round(selected.starters.reduce((sum, p) => sum + (p.condition ?? 100), 0) / selected.starters.length)
            : 100;
        const fatiguedCount = selected.starters.filter(
            p => (p.condition ?? 100) < 70 || (p.consecutiveMatches ?? 0) >= 3
        ).length;
        const unavailableCount = selected.starters.filter(p => p.isInjured || p.isSuspended).length;

        return {
            formation: selected.formation,
            effRating,
            attack: Math.round(stats.attack),
            midfield: Math.round(stats.midfield),
            defense: Math.round(stats.defense),
            avgCondition,
            fatiguedCount,
            unavailableCount,
        };
    }, [gameState.team]);

    const opponentIntel = useMemo(() => {
        if (!opponent) return null;
        const oppTable = gameState.leagueTables?.[opponent.leagueId] || [];
        const sorted = [...oppTable].sort(
            (a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
        );
        const posIdx = sorted.findIndex(r => r.teamId === opponent.id);
        const row = posIdx >= 0 ? sorted[posIdx] : undefined;
        const rawOvr = opponent.squadPower?.overall
            || (opponent.squad?.length
                ? opponent.squad.slice(0, 11).reduce((s, p) => s + p.rating, 0) / Math.min(11, opponent.squad.length)
                : 74);
        const ovr = Math.round(rawOvr);

        return {
            ovr,
            formation: opponent.coach?.preferredFormation || '4-4-2',
            position: posIdx >= 0 ? posIdx + 1 : undefined,
            form: row?.form?.slice(0, 5) || [],
        };
    }, [opponent, gameState.leagueTables]);

    if (!nextMatch || !stageInfo) {
        return (
            <div className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#04060E] text-white p-6">
                <p className="text-sm text-slate-300 mb-4">No hay partido pendiente en este turno.</p>
                <button
                    type="button"
                    onClick={onBack}
                    className="px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                    Volver al Panel
                </button>
            </div>
        );
    }

    const stadiumName = isHome
        ? (gameState.stadium?.name || gameState.team.stadiumName || getTeamStadium(gameState.team).name)
        : (opponent?.stadiumName || (opponent ? getTeamStadium(opponent).name : 'Estadio Visitante'));

    const startLabel = stageInfo.isFinal
        ? 'Iniciar Gran Final'
        : stageInfo.isSemi
            ? 'Iniciar Semifinal'
            : stageInfo.isPlayoffOrCup
                ? 'Iniciar Partido de Copa'
                : 'Iniciar Partido';

    return (
        <div className="fixed inset-0 z-50 flex flex-col bg-[#04060E] text-white overflow-hidden select-none">
            {/* Stadium Ambient Backdrop */}
            <div aria-hidden className="fixed inset-0 pointer-events-none overflow-hidden">
                <div
                    className="absolute inset-0 bg-cover bg-top opacity-35"
                    style={{ backgroundImage: 'url("/assets/bg/match.webp")' }}
                />
                <div
                    className="absolute inset-0"
                    style={{
                        background:
                            'linear-gradient(180deg, rgba(4,6,14,0.72) 0%, rgba(4,6,14,0.92) 28%, #04060E 100%)',
                    }}
                />
                <div
                    className="absolute -top-24 left-0 w-1/2 h-80 opacity-30"
                    style={{ background: `radial-gradient(ellipse 65% 65% at 35% 30%, ${homeColor} 0%, transparent 72%)` }}
                />
                <div
                    className="absolute -top-24 right-0 w-1/2 h-80 opacity-30"
                    style={{ background: `radial-gradient(ellipse 65% 65% at 65% 30%, ${awayColor} 0%, transparent 72%)` }}
                />
            </div>

            {/* 1. TOP BROADCAST PRE-MATCH HEADER */}
            <header className="relative z-20 shrink-0 border-b border-white/10 bg-[#060913]/90 backdrop-blur-xl">
                <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 space-y-2.5">
                    {/* Controls & Competition Badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={onBack}
                            disabled={isSimulating}
                            className="h-9 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Volver</span>
                        </button>

                        <div className="flex flex-wrap items-center justify-end gap-1.5 min-w-0">
                            {stageInfo.isDerby && (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase tracking-wider">
                                    {stageInfo.derbyName || 'Clásico'}
                                </span>
                            )}
                            {stageInfo.leg1ScoreText && (
                                <span className="px-2.5 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-[10px] font-black uppercase tracking-wider">
                                    {stageInfo.leg1ScoreText}
                                </span>
                            )}
                            <span className={`inline-flex items-center px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${stageInfo.isPlayoffOrCup ? 'bg-[var(--apex-gold)]/15 border-[var(--apex-gold)]/40 text-[var(--apex-gold)]' : 'bg-white/5 border-white/15 text-slate-200'}`}>
                                <span className="truncate max-w-[220px] sm:max-w-none">
                                    {stageInfo.competition} · {stageInfo.stage}
                                </span>
                            </span>
                        </div>
                    </div>

                    {/* Compact Matchup Comparison Strip */}
                    <div className="rounded-2xl bg-black/40 border border-white/10 px-3 sm:px-5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                        {/* Matchup Teams */}
                        <div className="flex items-center justify-between sm:justify-start gap-3 sm:gap-5 min-w-0">
                            {/* Home */}
                            <div className="flex items-center gap-2 min-w-0">
                                <div className="w-9 h-9 sm:w-11 sm:h-11 shrink-0 flex items-center justify-center">
                                    {homeTeam && <TeamLogo team={homeTeam} priority className="w-full h-full object-contain drop-shadow" />}
                                </div>
                                <div className="min-w-0">
                                    <span className="text-xs sm:text-sm font-black uppercase text-white truncate block max-w-[110px] sm:max-w-[155px]">
                                        {homeTeam?.shortName || homeTeam?.name}
                                    </span>
                                    <span className={`text-[9px] font-bold uppercase tracking-wider ${homeTeam?.id === gameState.team.id ? 'text-[var(--apex-brand)]' : 'text-slate-400'}`}>
                                        {homeTeam?.id === gameState.team.id ? 'Local · Tu Club' : 'Local'}
                                    </span>
                                </div>
                            </div>

                            <div className="text-center shrink-0 px-1">
                                <span className="font-display text-sm sm:text-base font-black italic text-[var(--apex-gold)] block leading-none">
                                    VS
                                </span>
                                <span className="text-[9px] font-semibold text-slate-400 block mt-0.5 truncate max-w-[120px] sm:max-w-[180px]">
                                    {stadiumName} · {getMatchKickoffTime(nextMatch)}
                                </span>
                            </div>

                            {/* Away */}
                            <div className="flex items-center gap-2 min-w-0">
                                <div className="min-w-0 text-right">
                                    <span className="text-xs sm:text-sm font-black uppercase text-white truncate block max-w-[110px] sm:max-w-[155px]">
                                        {awayTeam?.shortName || awayTeam?.name}
                                    </span>
                                    <span className={`text-[9px] font-bold uppercase tracking-wider ${awayTeam?.id === gameState.team.id ? 'text-[var(--apex-brand)]' : 'text-slate-400'}`}>
                                        {awayTeam?.id === gameState.team.id ? 'Visitante · Tu Club' : 'Visitante'}
                                    </span>
                                </div>
                                <div className="w-9 h-9 sm:w-11 sm:h-11 shrink-0 flex items-center justify-center">
                                    {awayTeam && <TeamLogo team={awayTeam} priority className="w-full h-full object-contain drop-shadow" />}
                                </div>
                            </div>
                        </div>

                        {/* Live XI vs Opponent Scout Pill */}
                        <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-white/5 text-[11px]">
                            <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/[0.04] border border-white/10">
                                <span className="text-slate-400 font-semibold">Tu XI:</span>
                                <strong className="text-white font-black tabular-nums">{userLiveXI.effRating} OVR</strong>
                                <span className="text-slate-400 hidden md:inline tabular-nums">({userLiveXI.attack}/{userLiveXI.midfield}/{userLiveXI.defense})</span>
                            </div>

                            {opponentIntel && (
                                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white/[0.04] border border-white/10">
                                    <span className="text-slate-400 font-semibold">Rival:</span>
                                    <strong className="text-white font-black tabular-nums">{opponentIntel.ovr} OVR</strong>
                                    <span className="text-slate-400 font-bold">· {opponentIntel.formation}</span>
                                    {opponentIntel.position && (
                                        <span className="text-slate-400 font-bold">· {opponentIntel.position}º</span>
                                    )}
                                    {opponentIntel.form.length > 0 && (
                                        <div className="hidden md:flex items-center gap-0.5 ml-1">
                                            {opponentIntel.form.map((res, idx) => (
                                                <span
                                                    key={idx}
                                                    className={`w-4 h-4 rounded text-[9px] font-black flex items-center justify-center ${
                                                        res === 'W'
                                                            ? 'bg-emerald-500/20 text-emerald-300'
                                                            : res === 'D'
                                                                ? 'bg-amber-500/20 text-amber-300'
                                                                : 'bg-rose-500/20 text-rose-300'
                                                    }`}
                                                >
                                                    {res === 'W' ? 'G' : res === 'D' ? 'E' : 'P'}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            {/* 2. FULLSCREEN SCROLLABLE TACTICAL BOARD */}
            <main className="relative z-10 flex-1 overflow-y-auto">
                <div className="max-w-6xl w-full mx-auto px-3 sm:px-6 py-4 pb-8 space-y-3">
                    {(userLiveXI.fatiguedCount > 0 || userLiveXI.unavailableCount > 0) && (
                        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 font-semibold">
                            <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-[10px] font-black uppercase tracking-wider text-amber-300 shrink-0">
                                Aviso
                            </span>
                            <span>
                                {userLiveXI.unavailableCount > 0
                                    ? `Tenés ${userLiveXI.unavailableCount} jugador(es) sancionado(s)/lesionado(s) y ${userLiveXI.fatiguedCount} con fatiga.`
                                    : `${userLiveXI.fatiguedCount} ${userLiveXI.fatiguedCount === 1 ? 'titular llega' : 'titulares llegan'} fatigado (<70% o 3+ partidos al hilo). Podés usar "Rotar Cansados" o cambiarlo en la cancha.`}
                            </span>
                        </div>
                    )}

                    <TacticalLineupView gameState={gameState} dispatch={dispatch} />
                </div>
            </main>

            {/* 3. STICKY MATCHDAY KICKOFF BAR */}
            <footer className="relative z-20 shrink-0 pb-safe border-t border-white/10 bg-[#050814]/95 backdrop-blur-xl">
                <div className="max-w-6xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0 text-xs">
                        <span className="px-2.5 py-1 rounded-lg bg-white/10 text-white font-black">
                            {userLiveXI.formation}
                        </span>
                        <span className="text-slate-300 font-bold">
                            XI <strong className="text-[var(--apex-gold)] tabular-nums">{userLiveXI.effRating} OVR</strong>
                        </span>
                        <span className="text-slate-600 hidden sm:inline">•</span>
                        <span className={`font-bold tabular-nums ${
                            userLiveXI.avgCondition >= 78
                                ? 'text-emerald-400'
                                : userLiveXI.avgCondition >= 65
                                    ? 'text-amber-300'
                                    : 'text-rose-400'
                        }`}>
                            {userLiveXI.avgCondition}% físico
                        </span>
                    </div>

                    <button
                        type="button"
                        onClick={onStartMatch}
                        disabled={isSimulating}
                        className="apex-btn-gold apex-shine !w-auto !py-2.5 !px-5 sm:!px-7 !text-xs shrink-0 flex items-center gap-2 cursor-pointer disabled:opacity-60"
                    >
                        {isSimulating ? (
                            <>
                                <div className="w-4 h-4 border-2 border-black/25 border-t-black rounded-full animate-spin" />
                                <span>Iniciando...</span>
                            </>
                        ) : (
                            <>
                                <Play className="w-3.5 h-3.5 fill-current" />
                                <span>{startLabel}</span>
                            </>
                        )}
                    </button>
                </div>
            </footer>
        </div>
    );
};
