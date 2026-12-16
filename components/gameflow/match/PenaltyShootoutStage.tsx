import React, { useEffect, useMemo, useState } from 'react';
import { FastForward, ShieldAlert, Target } from 'lucide-react';
import { Team } from '../../../types';
import { TeamLogo } from '../../../data/teams/helpers';
import {
    playFullTimeWhistle,
    playGoalChime,
    playGoalMiss,
    playPenaltyKick,
    playTrophyFanfare,
} from '../../../services/soundService';
import { buildPenaltyShootoutSequence, ShootoutKick } from './penaltyShootoutHelpers';

export type { ShootoutKick };
export { buildPenaltyShootoutSequence };

interface PenaltyShootoutStageProps {
    homeTeam: Team;
    awayTeam: Team;
    homeColor: string;
    awayColor: string;
    playerTeamId: number;
    finalPenalties: { home: number; away: number };
    matchSeed?: number;
    onComplete: () => void;
}

export const PenaltyShootoutStage: React.FC<PenaltyShootoutStageProps> = ({
    homeTeam,
    awayTeam,
    homeColor,
    awayColor,
    playerTeamId,
    finalPenalties,
    matchSeed = 1,
    onComplete,
}) => {
    const kicks = useMemo(
        () => buildPenaltyShootoutSequence(finalPenalties.home, finalPenalties.away, homeTeam, awayTeam, matchSeed),
        [finalPenalties.home, finalPenalties.away, homeTeam, awayTeam, matchSeed]
    );

    const prefersReducedMotion = useMemo(() => {
        if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
        return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    }, []);

    const [revealedCount, setRevealedCount] = useState<number>(() => (prefersReducedMotion ? kicks.length : 0));
    const [doneTriggered, setDoneTriggered] = useState(false);

    useEffect(() => {
        if (prefersReducedMotion) {
            setRevealedCount(kicks.length);
            return;
        }
        if (revealedCount >= kicks.length) return;

        const timer = setTimeout(() => {
            const nextIdx = revealedCount;
            const nextKick = kicks[nextIdx];
            setRevealedCount(nextIdx + 1);
            playPenaltyKick();
            if (nextKick?.scored) {
                setTimeout(() => playGoalChime(), 160);
            } else {
                setTimeout(() => playGoalMiss(), 160);
            }
        }, revealedCount === 0 ? 550 : 750);

        return () => clearTimeout(timer);
    }, [revealedCount, kicks, prefersReducedMotion]);

    const isComplete = revealedCount >= kicks.length;

    useEffect(() => {
        if (!isComplete || doneTriggered) return;
        setDoneTriggered(true);
        const userIsHome = homeTeam.id === playerTeamId;
        const userWon = userIsHome
            ? finalPenalties.home > finalPenalties.away
            : finalPenalties.away > finalPenalties.home;
        if (userWon) {
            playTrophyFanfare();
        } else {
            playFullTimeWhistle();
        }
        const t = setTimeout(() => onComplete(), prefersReducedMotion ? 150 : 650);
        return () => clearTimeout(t);
    }, [isComplete, doneTriggered, homeTeam.id, playerTeamId, finalPenalties.home, finalPenalties.away, onComplete, prefersReducedMotion]);

    const latestKick = revealedCount > 0 ? kicks[revealedCount - 1] : null;
    const currentHomePens = latestKick ? latestKick.homeScoreAfter : 0;
    const currentAwayPens = latestKick ? latestKick.awayScoreAfter : 0;

    const homeKicks = kicks.filter(k => k.side === 'home');
    const awayKicks = kicks.filter(k => k.side === 'away');
    const revealedHomeCount = homeKicks.filter(k => k.index < revealedCount).length;
    const revealedAwayCount = awayKicks.filter(k => k.index < revealedCount).length;
    const nextActiveSlot = revealedCount < kicks.length
        ? (kicks[revealedCount].side === 'home' ? revealedHomeCount + 1 : revealedAwayCount + 1)
        : Math.max(revealedHomeCount, revealedAwayCount);
    const totalSlots = Math.max(5, revealedHomeCount, revealedAwayCount, nextActiveSlot);

    const winnerTeam = finalPenalties.home > finalPenalties.away ? homeTeam : awayTeam;

    return (
        <section className="rounded-2xl border border-[var(--apex-gold)]/35 bg-[#070B17]/95 backdrop-blur-xl p-4 sm:p-5 shadow-2xl space-y-4">
            {/* Header + Skip action */}
            <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                    <span className="w-7 h-7 rounded-lg bg-[var(--apex-gold)]/15 border border-[var(--apex-gold)]/35 flex items-center justify-center text-[var(--apex-gold)]">
                        <Target className="w-4 h-4" />
                    </span>
                    <div>
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-[var(--apex-gold)] block leading-none">
                            Definición desde los 12 pasos
                        </span>
                        <h3 className="text-sm sm:text-base font-black text-white leading-tight mt-0.5">
                            {isComplete ? `Ganador por penales: ${winnerTeam.name}` : 'Tanda de Penales en curso'}
                        </h3>
                    </div>
                </div>

                {!isComplete && (
                    <button
                        type="button"
                        onClick={() => setRevealedCount(kicks.length)}
                        className="px-3 py-1.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5 cursor-pointer shrink-0"
                    >
                        <FastForward className="w-3.5 h-3.5 text-[var(--apex-brand)]" />
                        <span>Saltar Penales</span>
                    </button>
                )}
            </div>

            {/* Live Penalty Scoreboard & Kick Dots */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* Home row */}
                <div className="rounded-xl bg-black/40 border border-white/10 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                            <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                                <TeamLogo team={homeTeam} className="w-full h-full object-contain" />
                            </div>
                            <span className={`text-xs font-black truncate ${homeTeam.id === playerTeamId ? 'text-[var(--apex-gold)]' : 'text-white'}`}>
                                {homeTeam.shortName || homeTeam.name}
                            </span>
                        </div>
                        <span className="text-xl font-black text-white tabular-nums">{currentHomePens}</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                        {Array.from({ length: totalSlots }).map((_, idx) => {
                            const k = homeKicks[idx];
                            const revealed = k && k.index < revealedCount;
                            return (
                                <span
                                    key={`h_${idx}`}
                                    title={revealed ? `${k.takerName}: ${k.scored ? 'Gol' : 'Fallado'}` : `Penal ${idx + 1}`}
                                    className={`w-6 h-6 rounded-full border text-[10px] font-black flex items-center justify-center transition-colors ${
                                        !revealed
                                            ? 'bg-white/[0.04] border-white/15 text-slate-500'
                                            : k.scored
                                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                            : 'bg-rose-500/20 border-rose-400 text-rose-300'
                                    }`}
                                    style={revealed && k.scored ? { boxShadow: `0 0 10px ${homeColor}40` } : undefined}
                                >
                                    {!revealed ? idx + 1 : k.scored ? '✓' : '✕'}
                                </span>
                            );
                        })}
                    </div>
                </div>

                {/* Away row */}
                <div className="rounded-xl bg-black/40 border border-white/10 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                            <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                                <TeamLogo team={awayTeam} className="w-full h-full object-contain" />
                            </div>
                            <span className={`text-xs font-black truncate ${awayTeam.id === playerTeamId ? 'text-[var(--apex-gold)]' : 'text-white'}`}>
                                {awayTeam.shortName || awayTeam.name}
                            </span>
                        </div>
                        <span className="text-xl font-black text-white tabular-nums">{currentAwayPens}</span>
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                        {Array.from({ length: totalSlots }).map((_, idx) => {
                            const k = awayKicks[idx];
                            const revealed = k && k.index < revealedCount;
                            return (
                                <span
                                    key={`a_${idx}`}
                                    title={revealed ? `${k.takerName}: ${k.scored ? 'Gol' : 'Fallado'}` : `Penal ${idx + 1}`}
                                    className={`w-6 h-6 rounded-full border text-[10px] font-black flex items-center justify-center transition-colors ${
                                        !revealed
                                            ? 'bg-white/[0.04] border-white/15 text-slate-500'
                                            : k.scored
                                            ? 'bg-emerald-500/20 border-emerald-400 text-emerald-300'
                                            : 'bg-rose-500/20 border-rose-400 text-rose-300'
                                    }`}
                                    style={revealed && k.scored ? { boxShadow: `0 0 10px ${awayColor}40` } : undefined}
                                >
                                    {!revealed ? idx + 1 : k.scored ? '✓' : '✕'}
                                </span>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* Single accessible polite live status announcement for latest kick */}
            <div
                aria-live="polite"
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/[0.04] border border-white/10 text-xs"
            >
                {latestKick ? (
                    <span className="text-slate-200 font-semibold">
                        <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 mr-2">
                            Serie {latestKick.round}
                        </span>
                        <strong className={latestKick.scored ? 'text-emerald-300' : 'text-rose-300'}>
                            {latestKick.scored ? 'GOL DE PENAL' : 'ATAJADO / DESVIADO'}
                        </strong>
                        {' · '}
                        {latestKick.takerName} ({latestKick.side === 'home' ? (homeTeam.shortName || homeTeam.name) : (awayTeam.shortName || awayTeam.name)})
                    </span>
                ) : (
                    <span className="text-slate-300 flex items-center gap-1.5">
                        <ShieldAlert className="w-3.5 h-3.5 text-[var(--apex-gold)] shrink-0" />
                        Los ejecutantes se preparan desde el punto penal...
                    </span>
                )}
                <span className="font-black text-[var(--apex-gold)] tabular-nums shrink-0">
                    {currentHomePens} - {currentAwayPens}
                </span>
            </div>
        </section>
    );
};
