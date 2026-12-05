import React from 'react';
import { Team, PlayerMatchResult } from '../../../types';
import { TeamLogo } from '../../../data/teams/helpers';
import { GoalPopupState, ParsedEvent } from './matchSimHelpers';

interface MatchScoreboardHeaderProps {
    goalPopup: GoalPopupState | null;
    isFinished: boolean;
    minute: number;
    totalMatchMinutes: number;
    competitionName: string;
    leg?: PlayerMatchResult['leg'];
    stadiumName: string;
    speedMultiplier: 1 | 2 | 4;
    onSetSpeed: (spd: 1 | 2 | 4) => void;
    homeTeam: Team;
    awayTeam: Team;
    playerTeamId: number;
    homeColor: string;
    awayColor: string;
    displayScore: { home: number; away: number };
    playerWon: boolean;
    isDraw: boolean;
    aggregateScore?: PlayerMatchResult['aggregateScore'];
    penalties?: PlayerMatchResult['penalties'];
    liveGoals: ParsedEvent[];
    homeGoals: ParsedEvent[];
    awayGoals: ParsedEvent[];
    timelineEvents: ParsedEvent[];
    progressPct: number;
}

export const MatchScoreboardHeader: React.FC<MatchScoreboardHeaderProps> = React.memo(({
    goalPopup,
    isFinished,
    minute,
    totalMatchMinutes,
    competitionName,
    leg,
    stadiumName,
    speedMultiplier,
    onSetSpeed,
    homeTeam,
    awayTeam,
    playerTeamId,
    homeColor,
    awayColor,
    displayScore,
    playerWon,
    isDraw,
    aggregateScore,
    penalties,
    liveGoals,
    homeGoals,
    awayGoals,
    timelineEvents,
    progressPct,
}) => {
    return (
        <>
            {/* Broadcast Goal Overlay */}
            {goalPopup && (
                <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-[#03050C]/85 backdrop-blur-md animate-fade-in pointer-events-none px-5">
                    <div
                        aria-hidden
                        className="absolute w-96 h-96 rounded-full blur-3xl opacity-45"
                        style={{
                            background: `radial-gradient(circle, ${goalPopup.color}, rgba(255,201,64,0.35), transparent 70%)`,
                        }}
                    />
                    <div className="relative text-center space-y-3 animate-scale-in max-w-md">
                        <div className="w-20 h-20 sm:w-24 sm:h-24 mx-auto flex items-center justify-center drop-shadow-[0_12px_28px_rgba(0,0,0,0.85)]">
                            <TeamLogo team={goalPopup.team} className="w-full h-full object-contain" />
                        </div>
                        <p className="text-[10px] font-extrabold tracking-[0.38em] uppercase text-[var(--apex-gold)]">
                            Minuto {goalPopup.minute}&apos; · Gol Oficial
                        </p>
                        <h1 className="font-display text-6xl sm:text-8xl font-extrabold italic uppercase tracking-wide text-premium-gradient leading-none drop-shadow-[0_6px_30px_rgba(255,201,64,0.45)]">
                            ¡Gooool!
                        </h1>
                        <p className="font-display text-2xl sm:text-3xl font-extrabold uppercase tracking-wide text-white">
                            {goalPopup.team.name}
                        </p>
                        {goalPopup.scorer && (
                            <p className="text-sm font-extrabold text-[var(--apex-gold-light)] uppercase tracking-wider">
                                {goalPopup.scorer}
                            </p>
                        )}
                        <p className="text-xs text-[var(--apex-text-secondary)] max-w-sm mx-auto leading-relaxed">
                            {goalPopup.text}
                        </p>
                    </div>
                </div>
            )}

            {/* 1. TOP BROADCAST HEADER */}
            <header className="relative z-10 pt-safe border-b border-white/[0.07] bg-[#050814]/75 backdrop-blur-xl">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <span
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[10px] font-extrabold uppercase tracking-widest border shrink-0 ${
                                isFinished
                                    ? 'bg-white/10 border-white/20 text-white'
                                    : 'bg-[var(--apex-red)]/15 border-[var(--apex-red)]/40 text-[#FF8CA8]'
                            }`}
                        >
                            {!isFinished && <span className="w-1.5 h-1.5 rounded-full bg-[var(--apex-red)] animate-pulse" />}
                            <span>{isFinished ? 'Finalizado' : minute === 45 ? 'Entretiempo' : 'En Vivo'}</span>
                        </span>

                        <div className="flex items-center gap-2 min-w-0 truncate">
                            <span className="font-display text-sm sm:text-base font-extrabold uppercase tracking-wide text-[var(--apex-gold)] truncate">
                                {competitionName}
                            </span>
                            {leg && (
                                <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-[var(--apex-brand)]/15 text-[#9BEFFF] border border-[var(--apex-brand)]/30 shrink-0">
                                    {leg === 1 ? 'Ida' : 'Vuelta'}
                                </span>
                            )}
                            <span className="text-white/20 hidden sm:inline">•</span>
                            <span className="text-xs text-[var(--apex-text-secondary)] hidden sm:inline truncate">
                                {stadiumName}
                            </span>
                        </div>
                    </div>

                    {/* Speed Selector */}
                    {!isFinished && (
                        <div className="flex items-center gap-1 bg-[#0A1022] border border-white/10 rounded-xl p-1 shrink-0">
                            {([1, 2, 4] as const).map((spd) => {
                                const active = speedMultiplier === spd;
                                return (
                                    <button
                                        key={spd}
                                        type="button"
                                        onClick={() => onSetSpeed(spd)}
                                        className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold tabular transition-all cursor-pointer ${
                                            active
                                                ? 'bg-[var(--apex-gold)] text-[#1A1204] shadow-[0_0_12px_rgba(255,201,64,0.4)]'
                                                : 'text-[var(--apex-text-secondary)] hover:text-white'
                                        }`}
                                        title={`Velocidad ${spd}x`}
                                    >
                                        {spd}x
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            </header>

            {/* 2. TV SCOREBUG HERO */}
            <section className="relative z-10 px-4 sm:px-6 pt-4 pb-3 border-b border-white/[0.07]">
                <div className="max-w-3xl mx-auto space-y-3">
                    <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-6">
                        {/* Home Team */}
                        <div className="min-w-0 flex flex-col items-center sm:items-end text-center sm:text-right">
                            <div
                                className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl p-2 flex items-center justify-center mb-1.5"
                                style={{
                                    background: `radial-gradient(closest-side, color-mix(in srgb, ${homeColor} 32%, transparent), transparent)`,
                                }}
                            >
                                <TeamLogo
                                    team={homeTeam}
                                    priority
                                    className="w-full h-full object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.8)]"
                                />
                            </div>
                            <h2 className="font-display text-lg sm:text-2xl font-extrabold uppercase tracking-wide text-white truncate max-w-full leading-tight">
                                {homeTeam.name}
                            </h2>
                            {homeTeam.id === playerTeamId ? (
                                <span className="mt-1 px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase tracking-widest bg-[var(--apex-gold)]/15 text-[var(--apex-gold-light)] border border-[var(--apex-gold)]/35">
                                    Tu Club
                                </span>
                            ) : (
                                <span className="mt-1 text-[10px] font-bold uppercase tracking-wider text-[var(--apex-text-muted)]">
                                    Local
                                </span>
                            )}
                        </div>

                        {/* Center Score Housing */}
                        <div className="flex flex-col items-center shrink-0">
                            <div
                                className="relative flex items-center gap-3 sm:gap-5 px-4 sm:px-7 py-2 sm:py-3 rounded-2xl overflow-hidden"
                                style={{
                                    background: 'linear-gradient(180deg, rgba(16, 24, 48, 0.92), rgba(7, 11, 22, 0.96))',
                                    border: '1px solid rgba(140, 180, 255, 0.18)',
                                    boxShadow: '0 16px 36px -12px rgba(0,0,0,0.85), inset 0 1px 0 rgba(255,255,255,0.08)',
                                }}
                            >
                                {/* Left & Right Team Color Bars */}
                                <span
                                    aria-hidden
                                    className="absolute left-0 top-2 bottom-2 w-1 rounded-r-full"
                                    style={{ background: homeColor, boxShadow: `0 0 10px ${homeColor}` }}
                                />
                                <span
                                    aria-hidden
                                    className="absolute right-0 top-2 bottom-2 w-1 rounded-l-full"
                                    style={{ background: awayColor, boxShadow: `0 0 10px ${awayColor}` }}
                                />

                                <span
                                    className={`font-display tabular text-4xl sm:text-6xl font-extrabold leading-none ${
                                        isFinished && displayScore.home > displayScore.away
                                            ? 'text-[var(--apex-gold-light)]'
                                            : 'text-white'
                                    }`}
                                >
                                    {displayScore.home}
                                </span>
                                <span className="font-display text-xl sm:text-3xl font-bold text-white/30">:</span>
                                <span
                                    className={`font-display tabular text-4xl sm:text-6xl font-extrabold leading-none ${
                                        isFinished && displayScore.away > displayScore.home
                                            ? 'text-[var(--apex-gold-light)]'
                                            : 'text-white'
                                    }`}
                                >
                                    {displayScore.away}
                                </span>
                            </div>

                            {/* Live Clock / Final Outcome Pill */}
                            <div className="mt-2">
                                {isFinished ? (
                                    <span
                                        className={`inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[10px] font-extrabold uppercase tracking-widest border ${
                                            playerWon
                                                ? 'bg-[var(--apex-green)]/15 text-[var(--apex-green-light)] border-[var(--apex-green)]/40'
                                                : isDraw
                                                ? 'bg-[var(--apex-gold)]/15 text-[var(--apex-gold-light)] border-[var(--apex-gold)]/40'
                                                : 'bg-[var(--apex-red)]/15 text-[#FF8CA8] border-[var(--apex-red)]/40'
                                        }`}
                                    >
                                        {playerWon ? '¡Victoria!' : isDraw ? 'Empate' : 'Derrota'} · {totalMatchMinutes}&apos;
                                    </span>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full bg-[#0D1428] border border-[var(--apex-brand)]/35 text-xs font-display tabular font-extrabold text-[#9BEFFF]">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--apex-brand)] animate-ping" />
                                        <span>{minute === 45 ? 'ET' : `${minute}'`}</span>
                                    </span>
                                )}
                            </div>

                            {aggregateScore && (
                                <span className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-[#9BEFFF]">
                                    Global: {aggregateScore.home} - {aggregateScore.away}
                                </span>
                            )}
                            {isFinished && penalties && (
                                <span className="mt-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[var(--apex-gold)]">
                                    Penales: {penalties.home} - {penalties.away}
                                </span>
                            )}
                        </div>

                        {/* Away Team */}
                        <div className="min-w-0 flex flex-col items-center sm:items-start text-center sm:text-left">
                            <div
                                className="w-14 h-14 sm:w-20 sm:h-20 rounded-2xl p-2 flex items-center justify-center mb-1.5"
                                style={{
                                    background: `radial-gradient(closest-side, color-mix(in srgb, ${awayColor} 32%, transparent), transparent)`,
                                }}
                            >
                                <TeamLogo
                                    team={awayTeam}
                                    priority
                                    className="w-full h-full object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.8)]"
                                />
                            </div>
                            <h2 className="font-display text-lg sm:text-2xl font-extrabold uppercase tracking-wide text-white truncate max-w-full leading-tight">
                                {awayTeam.name}
                            </h2>
                            {awayTeam.id === playerTeamId ? (
                                <span className="mt-1 px-2 py-0.5 rounded-full text-[8px] font-extrabold uppercase tracking-widest bg-[var(--apex-gold)]/15 text-[var(--apex-gold-light)] border border-[var(--apex-gold)]/35">
                                    Tu Club
                                </span>
                            ) : (
                                <span className="mt-1 text-[10px] font-bold uppercase tracking-wider text-[var(--apex-text-muted)]">
                                    Visitante
                                </span>
                            )}
                        </div>
                    </div>

                    {/* Live Goal Scorers Summary under Scoreboard */}
                    {liveGoals.length > 0 && (
                        <div className="grid grid-cols-2 gap-4 pt-1.5 border-t border-white/[0.06] text-[11px]">
                            <div className="flex flex-wrap items-center justify-center sm:justify-end gap-x-2.5 gap-y-0.5 text-right">
                                {homeGoals.map((g, i) => (
                                    <span key={i} className="text-slate-300 font-semibold">
                                        {g.scorerName || 'Gol'}{' '}
                                        <strong className="text-[var(--apex-gold)] tabular">{g.minute}&apos;</strong>
                                    </span>
                                ))}
                            </div>
                            <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-2.5 gap-y-0.5 text-left">
                                {awayGoals.map((g, i) => (
                                    <span key={i} className="text-slate-300 font-semibold">
                                        {g.scorerName || 'Gol'}{' '}
                                        <strong className="text-[var(--apex-gold)] tabular">{g.minute}&apos;</strong>
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Match Timeline Progress Bar (0' — 45' — 90') */}
                    <div className="pt-1">
                        <div className="relative h-1.5 rounded-full bg-white/[0.07] overflow-visible">
                            {/* Half-time marker */}
                            <span
                                aria-hidden
                                className="absolute top-0 bottom-0 w-px bg-white/20"
                                style={{ left: `${(45 / totalMatchMinutes) * 100}%` }}
                            />
                            {/* Active progress fill */}
                            <div
                                className="h-full rounded-full transition-all duration-150"
                                style={{
                                    width: `${progressPct}%`,
                                    background: 'linear-gradient(90deg, var(--apex-brand), var(--apex-gold))',
                                }}
                            />
                            {/* Event pins */}
                            {timelineEvents.map((ev, i) => {
                                const leftPct = Math.min(99, Math.max(1, (ev.minute / totalMatchMinutes) * 100));
                                const pinColor =
                                    ev.type === 'goal'
                                        ? '#FFC940'
                                        : ev.type === 'red_card'
                                        ? '#FF3D6E'
                                        : '#FACC15';
                                return (
                                    <span
                                        key={i}
                                        title={`${ev.minute}'`}
                                        className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-2 h-2 rounded-full border border-[#04060E]"
                                        style={{ left: `${leftPct}%`, background: pinColor }}
                                    />
                                );
                            })}
                        </div>
                    </div>
                </div>
            </section>
        </>
    );
});
