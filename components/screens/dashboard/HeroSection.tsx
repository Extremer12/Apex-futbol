import React, { useEffect } from 'react';
import { GameState, MatchPhase } from '../../../types';
import { GameAction } from '../../../state/reducer';
import { Trophy } from 'lucide-react';
import { TeamLogo } from '../../../data/teams/helpers';
import { isSeasonCompleted, getSeasonSummaryData } from '../../../services/seasonUtils';
import { HERO_BANNERS } from '../../ui/ScreenBackdrop';
import { findNextUserMatch, resolveMatchStageDetails } from '../../../services/matchdayHelpers';
import { getOpponentContextSnapshot } from '../../../services/rivalryHistory';

export interface PendingSimulationResults {
    playerMatchResult: { homeScore: number; awayScore: number; events?: string[] } | null;
}

interface HeroSectionProps {
    gameState: GameState;
    onPlayMatch: () => void;
    onWeekComplete: () => void;
    matchPhase: MatchPhase;
    pendingResults: PendingSimulationResults | null;
    dispatch: React.Dispatch<GameAction>;
    isSimulating?: boolean;
    onStartNewSeason?: () => void;
    onOpenSeasonEndModal?: () => void;
}

const MiniFormDots: React.FC<{ form?: ('W' | 'D' | 'L')[] }> = ({ form }) => {
    const items = (form || []).slice(-5);
    if (items.length === 0) return <span className="text-xs text-slate-500">—</span>;
    return (
        <span className="inline-flex items-center gap-1" aria-label="Forma reciente">
            {items.map((f, i) => (
                <span
                    key={i}
                    className={`w-4 h-4 rounded text-[10px] font-black flex items-center justify-center ${
                        f === 'W'
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : f === 'D'
                                ? 'bg-amber-500/20 text-amber-300'
                                : 'bg-rose-500/20 text-rose-300'
                    }`}
                >
                    {f === 'W' ? 'G' : f === 'D' ? 'E' : 'P'}
                </span>
            ))}
        </span>
    );
};

export const HeroSection: React.FC<HeroSectionProps> = ({
    gameState,
    onPlayMatch,
    onWeekComplete,
    matchPhase,
    pendingResults,
    isSimulating = false,
    onStartNewSeason,
    onOpenSeasonEndModal,
}) => {
    const isSeasonEnd = isSeasonCompleted(gameState);

    useEffect(() => {
        if (!isSeasonEnd && matchPhase === 'LIVE' && pendingResults && !pendingResults.playerMatchResult) {
            onWeekComplete();
        }
    }, [matchPhase, pendingResults, onWeekComplete, isSeasonEnd]);

    const handlePrimaryTap = () => {
        if (isSimulating) return;
        if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
            navigator.vibrate(12);
        }
        onPlayMatch();
    };

    if (isSeasonEnd) {
        const summary = getSeasonSummaryData(gameState);
        const champ = summary.isArgentina ? (summary.clausuraChampion || summary.aperturaChampion) : summary.leagueChampion;
        return (
            <div
                className="rounded-2xl bg-[#0D1322] border border-[var(--apex-gold)]/30 p-4 sm:p-5 flex flex-col justify-between gap-4 bg-cover bg-center"
                style={{ backgroundImage: `linear-gradient(180deg, rgba(8,12,22,0.82), rgba(8,12,22,0.96)), url("${HERO_BANNERS.trophies}")` }}
            >
                <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <span className="text-xs font-black uppercase tracking-wider text-[var(--apex-gold)] block">
                            Temporada {summary.season} Finalizada
                        </span>
                        <h2 className="text-lg font-black text-white truncate mt-0.5">
                            {summary.userPosition}º Puesto · {summary.userPoints} pts
                        </h2>
                    </div>
                    {champ && (
                        <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 shrink-0">
                            <Trophy className="w-4 h-4 text-[var(--apex-gold)] shrink-0" />
                            <span className="text-xs font-bold text-white truncate max-w-[110px]">{champ.shortName || champ.name}</span>
                        </div>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                        type="button"
                        onClick={onStartNewSeason}
                        disabled={isSimulating}
                        className="h-[52px] rounded-xl bg-[var(--apex-gold)] hover:brightness-105 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer disabled:opacity-50 active:scale-[0.98] transition-transform"
                    >
                        {isSimulating ? `Iniciando ${summary.season + 1}...` : `Nueva Temporada ${summary.season + 1}`}
                    </button>
                    {onOpenSeasonEndModal && (
                        <button
                            type="button"
                            onClick={onOpenSeasonEndModal}
                            className="h-[52px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/15 text-white font-bold text-xs uppercase tracking-wider cursor-pointer"
                        >
                            Ver Resumen
                        </button>
                    )}
                </div>
            </div>
        );
    }

    const nextMatch = findNextUserMatch(gameState);

    if (!nextMatch) {
        return (
            <div className="rounded-2xl bg-[#0D1322] border border-white/10 p-5 flex flex-col justify-between gap-4">
                <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-bold uppercase tracking-wider text-slate-400">
                        Semana {gameState.currentWeek}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-white/5 border border-white/10 text-slate-300 font-bold">
                        Sin partido oficial
                    </span>
                </div>
                <div className="text-center py-2">
                    <h2 className="text-lg font-black text-white">Semana de Entrenamiento</h2>
                    <p className="text-xs text-slate-400 mt-1">El plantel trabaja en la preparación física y táctica.</p>
                </div>
                <button
                    type="button"
                    onClick={handlePrimaryTap}
                    disabled={isSimulating}
                    className="w-full h-[52px] rounded-xl bg-[var(--apex-gold)] hover:brightness-105 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer disabled:opacity-60 active:scale-[0.98] transition-transform"
                >
                    {isSimulating ? 'Simulando semana...' : 'Avanzar Semana'}
                </button>
            </div>
        );
    }

    const isHome = nextMatch.homeTeamId === gameState.team.id;
    const opponentId = isHome ? nextMatch.awayTeamId : nextMatch.homeTeamId;
    const opponent = gameState.allTeams.find(t => t.id === opponentId);

    const homeTeam = isHome ? gameState.team : opponent;
    const awayTeam = !isHome ? gameState.team : opponent;

    const leagueTable = gameState.leagueTables[gameState.team.leagueId] || [];
    const userRow = leagueTable.find(r => r.teamId === gameState.team.id);
    const homeRow = homeTeam ? leagueTable.find(r => r.teamId === homeTeam.id) : undefined;
    const awayRow = awayTeam ? leagueTable.find(r => r.teamId === awayTeam.id) : undefined;

    const stageInfo = resolveMatchStageDetails(nextMatch, gameState);
    const opponentCtx = getOpponentContextSnapshot(gameState, opponent);

    let playButtonText = 'Jugar Partido';
    if (stageInfo.isFinal) playButtonText = 'Jugar Gran Final';
    else if (stageInfo.isSemi) playButtonText = 'Jugar Semifinal';
    else if (stageInfo.isQuarter) playButtonText = 'Jugar Cuartos';
    else if (stageInfo.isOctavos) playButtonText = 'Jugar Octavos';
    else if (stageInfo.isPlayoffOrCup) playButtonText = `Jugar ${stageInfo.stage}`;

    const specialTag = stageInfo.isFinal
        ? 'Final'
        : opponentCtx.isDerby
            ? (opponentCtx.derbyName || 'Clásico')
            : null;

    return (
        <div
            className="rounded-2xl bg-[#0D1322] border border-white/10 p-4 sm:p-5 flex flex-col justify-between gap-3.5 bg-cover bg-center"
            style={{ backgroundImage: `linear-gradient(180deg, rgba(11,16,29,0.78), rgba(11,16,29,0.95)), url("${stageInfo.isPlayoffOrCup ? HERO_BANNERS.tournaments : HERO_BANNERS.nextMatch}")` }}
        >
            {/* 1-Line Context Header */}
            <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-300 truncate">
                    {stageInfo.competition} · {stageInfo.isPlayoffOrCup ? stageInfo.stage : `Fecha ${nextMatch.week}`} · {isHome ? 'Local' : 'Visitante'}
                </span>
                {specialTag && (
                    <span className="px-2 py-0.5 rounded bg-amber-500/20 border border-amber-400/40 text-amber-300 font-black uppercase text-xs shrink-0">
                        {specialTag}
                    </span>
                )}
            </div>

            {/* Symmetrical Matchup */}
            <div className="grid grid-cols-11 items-center gap-1 py-1">
                {/* Home */}
                <div className="col-span-5 flex flex-col items-center text-center min-w-0">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center mb-1.5">
                        {homeTeam && <TeamLogo team={homeTeam} priority className="w-full h-full object-contain" />}
                    </div>
                    <span className={`text-sm sm:text-base font-black uppercase truncate w-full ${homeTeam?.id === gameState.team.id ? 'text-[var(--apex-gold)]' : 'text-white'}`}>
                        {homeTeam?.shortName || homeTeam?.name || 'Local'}
                    </span>
                    <div className="mt-1 flex items-center gap-1.5">
                        <MiniFormDots form={homeRow?.form} />
                    </div>
                </div>

                {/* Center VS */}
                <div className="col-span-1 flex flex-col items-center justify-center">
                    <span className="text-base sm:text-lg font-black italic text-slate-400">VS</span>
                </div>

                {/* Away */}
                <div className="col-span-5 flex flex-col items-center text-center min-w-0">
                    <div className="w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center mb-1.5">
                        {awayTeam && <TeamLogo team={awayTeam} priority className="w-full h-full object-contain" />}
                    </div>
                    <span className={`text-sm sm:text-base font-black uppercase truncate w-full ${awayTeam?.id === gameState.team.id ? 'text-[var(--apex-gold)]' : 'text-white'}`}>
                        {awayTeam?.shortName || awayTeam?.name || 'Visitante'}
                    </span>
                    <div className="mt-1 flex items-center gap-1.5">
                        <MiniFormDots form={awayRow?.form} />
                    </div>
                </div>
            </div>

            {/* Subtle Position Summary */}
            <div className="flex items-center justify-between text-xs text-slate-400 px-1">
                <span>Tu club: <strong className="text-white tabular-nums">{userRow ? `${userRow.position}º (${userRow.points} pts)` : '—'}</strong></span>
                <span>Rival: <strong className="text-white tabular-nums">{opponentCtx.position !== null ? `${opponentCtx.position}º (${opponentCtx.points} pts)` : '—'}</strong></span>
            </div>

            {/* Single Gold Action Button (transforms cleanly in-place during simulation) */}
            <button
                type="button"
                onClick={handlePrimaryTap}
                disabled={isSimulating}
                className="relative overflow-hidden w-full h-[52px] rounded-xl bg-[var(--apex-gold)] hover:brightness-105 text-slate-950 font-black text-sm uppercase tracking-wider cursor-pointer disabled:opacity-90 disabled:cursor-not-allowed active:scale-[0.98] transition-transform flex items-center justify-center"
            >
                {isSimulating ? (
                    <div className="w-full px-5 flex flex-col items-center gap-1.5">
                        <span className="text-xs font-black uppercase tracking-wider text-slate-950">Simulando jornada...</span>
                        <div className="w-full h-1.5 rounded-full bg-slate-950/20 overflow-hidden">
                            <div className="h-full w-2/3 rounded-full bg-slate-950 animate-pulse" />
                        </div>
                    </div>
                ) : (
                    <span>{playButtonText}</span>
                )}
            </button>
        </div>
    );
};
