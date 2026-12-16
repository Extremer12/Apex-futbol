import React, { useState, useEffect, useRef } from 'react';
import { GameState, Team, PlayerMatchResult, MatchLiveStats } from '../../types';
import { GameAction } from '../../state/reducer';
import { getTeamStadium } from '../../data/stadiums';
import {
    playCardWhistle,
    playFullTimeWhistle,
    playGoalChime,
    playGoalMiss,
    playWhistle,
    startCrowdAmbient,
    stopCrowdAmbient,
} from '../../services/soundService';
import { motion } from 'framer-motion';
import { FastForward, ChevronRight } from 'lucide-react';
import {
    ParsedEvent,
    GoalPopupState,
    formatCompetitionName,
    resolveMatchColors,
    parseMatchEvent,
} from './match/matchSimHelpers';
import { MatchScoreboardHeader } from './match/MatchScoreboardHeader';
import { MatchCommentaryTab } from './match/MatchCommentaryTab';
import { MatchLiveStatsTab } from './match/MatchLiveStatsTab';
import { PenaltyShootoutStage } from './match/PenaltyShootoutStage';

interface FullScreenMatchSimulationProps {
    gameState: GameState;
    pendingResults: {
        updatedSchedule?: any[];
        playerMatchResult: PlayerMatchResult | null;
    };
    onMatchComplete: () => void;
    dispatch?: React.Dispatch<GameAction>;
}

export const FullScreenMatchSimulation: React.FC<FullScreenMatchSimulationProps> = ({
    gameState,
    pendingResults,
    onMatchComplete,
}) => {
    const finalResult = pendingResults.playerMatchResult;

    const homeTeam: Team =
        (finalResult?.homeTeamId ? gameState.allTeams.find((t) => t.id === finalResult.homeTeamId) : null) ||
        gameState.team;

    const awayTeam: Team =
        (finalResult?.awayTeamId ? gameState.allTeams.find((t) => t.id === finalResult.awayTeamId) : null) ||
        gameState.allTeams.find((t) => t.id !== homeTeam.id) ||
        gameState.team;

    const isHome = homeTeam.id === gameState.team.id;
    const competitionName = formatCompetitionName(finalResult?.competition, gameState.currentTurn === 'midweek');
    const stadiumName = isHome
        ? gameState.stadium?.name || gameState.team.stadiumName || getTeamStadium(gameState.team).name
        : homeTeam.stadiumName || getTeamStadium(homeTeam).name;

    const { homeColor, awayColor } = React.useMemo(
        () => resolveMatchColors(homeTeam, awayTeam),
        [homeTeam, awayTeam]
    );

    const hasExtraTime = (finalResult?.events || []).some((e) => {
        const m = e.match(/^(\d+)'/);
        return m ? parseInt(m[1], 10) > 90 : false;
    });
    const totalMatchMinutes = hasExtraTime ? 120 : 90;

    const [minute, setMinute] = useState(0);
    const [displayScore, setDisplayScore] = useState({ home: 0, away: 0 });
    const [showPenalties, setShowPenalties] = useState(false);
    const [isFinished, setIsFinished] = useState(false);
    const hasPenalties = Boolean(
        finalResult?.penalties && finalResult.penalties.home !== finalResult.penalties.away
    );
    const [speedMultiplier, setSpeedMultiplier] = useState<1 | 2 | 4>(() => {
        try {
            const saved = localStorage.getItem('apex_match_speed');
            if (saved === '2') return 2;
            if (saved === '4') return 4;
            return 1;
        } catch {
            return 1;
        }
    });
    const speedMultiplierRef = useRef(speedMultiplier);
    speedMultiplierRef.current = speedMultiplier;

    const currentMinuteRef = useRef(0);
    const [activeTab, setActiveTab] = useState<'ticker' | 'stats'>('ticker');
    const [commentary, setCommentary] = useState<ParsedEvent[]>([]);

    const targetStats = React.useMemo<MatchLiveStats>(() => {
        if (finalResult?.stats) return finalResult.stats;
        return {
            homePossession: 50,
            awayPossession: 50,
            homeShots: 10,
            awayShots: 8,
            homeShotsOnTarget: 4,
            awayShotsOnTarget: 3,
            homeFouls: 9,
            awayFouls: 11,
            homeXg: 1.45,
            awayXg: 1.05,
            homeCorners: 5,
            awayCorners: 3,
            homeSaves: 2,
            awaySaves: 3,
            homeYellowCards: 1,
            awayYellowCards: 2,
            homeRedCards: 0,
            awayRedCards: 0,
        };
    }, [finalResult?.stats]);

    const [stats, setStats] = useState<MatchLiveStats>(() => ({
        homePossession: targetStats.homePossession,
        awayPossession: targetStats.awayPossession,
        homeShots: 0,
        awayShots: 0,
        homeShotsOnTarget: 0,
        awayShotsOnTarget: 0,
        homeFouls: 0,
        awayFouls: 0,
        homeXg: 0,
        awayXg: 0,
        homeCorners: 0,
        awayCorners: 0,
        homeSaves: 0,
        awaySaves: 0,
        homeYellowCards: 0,
        awayYellowCards: 0,
        homeRedCards: 0,
        awayRedCards: 0,
    }));
    const [momentum, setMomentum] = useState<number[]>([0]);
    const [isShaking, setIsShaking] = useState(false);
    const [goalPopup, setGoalPopup] = useState<GoalPopupState | null>(null);

    const isPausedForGoalRef = useRef(false);
    const stepRef = useRef(0);
    const tickerContainerRef = useRef<HTMLDivElement>(null);
    const processedEventsRef = useRef<Set<string>>(new Set());
    const intervalRef = useRef<any>(null);
    const goalTimeoutRef = useRef<any>(null);

    // Smoothly scroll only inside the ticker list container (never jerking the page viewport)
    useEffect(() => {
        const el = tickerContainerRef.current;
        if (!el) return;
        el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    }, [commentary]);

    const allParsedEvents = React.useMemo(() => {
        if (!finalResult?.events) return [];
        return finalResult.events.map((e) => parseMatchEvent(e, homeTeam, awayTeam, finalResult.scorers));
    }, [finalResult?.events, finalResult?.scorers, homeTeam, awayTeam]);

    const handleSetSpeed = React.useCallback((spd: 1 | 2 | 4) => {
        speedMultiplierRef.current = spd;
        setSpeedMultiplier(spd);
        try {
            localStorage.setItem('apex_match_speed', spd.toString());
        } catch {}
    }, []);

    const handleSkipToEnd = () => {
        if (intervalRef.current) clearInterval(intervalRef.current);
        if (goalTimeoutRef.current) clearTimeout(goalTimeoutRef.current);
        isPausedForGoalRef.current = false;
        setIsShaking(false);
        setGoalPopup(null);
        if (!finalResult) return;

        currentMinuteRef.current = totalMatchMinutes;
        setMinute(totalMatchMinutes);
        setDisplayScore({ home: finalResult.homeScore, away: finalResult.awayScore });
        setStats(targetStats);
        if (hasPenalties && !showPenalties) {
            setShowPenalties(true);
            playFullTimeWhistle();
        } else {
            setIsFinished(true);
            playFullTimeWhistle();
            stopCrowdAmbient();
        }

        const allRemaining = allParsedEvents.filter((e) => !processedEventsRef.current.has(e.rawText));
        allRemaining.forEach((e) => processedEventsRef.current.add(e.rawText));
        if (!processedEventsRef.current.has('__FT__')) {
            processedEventsRef.current.add('__FT__');
            setCommentary((prev) => [
                ...prev,
                ...allRemaining,
                {
                    minute: totalMatchMinutes,
                    type: 'whistle',
                    rawText: '__FT__',
                    cleanText: hasPenalties
                        ? `Fin del tiempo reglamentario · ${homeTeam.name} ${finalResult.homeScore} - ${finalResult.awayScore} ${awayTeam.name}. ¡Habrá definición por penales!`
                        : `Final del partido · ${homeTeam.name} ${finalResult.homeScore} - ${finalResult.awayScore} ${awayTeam.name}`,
                    isHome: false,
                },
            ]);
        }
    };

    useEffect(() => {
        if (!finalResult) {
            onMatchComplete();
            return;
        }

        const interval = 50;
        const totalBaseSteps = 10000 / interval;
        const baseMinuteIncrement = totalMatchMinutes / totalBaseSteps;
        stepRef.current = 0;
        currentMinuteRef.current = 0;
        isPausedForGoalRef.current = false;
        playWhistle();
        startCrowdAmbient();

        const startSimulationLoop = () => {
            if (intervalRef.current) clearInterval(intervalRef.current);

            intervalRef.current = setInterval(() => {
                if (isPausedForGoalRef.current) return;

                stepRef.current++;
                currentMinuteRef.current = Math.min(
                    totalMatchMinutes,
                    currentMinuteRef.current + baseMinuteIncrement * (speedMultiplierRef.current || 1)
                );
                const currentMinute = Math.floor(currentMinuteRef.current);
                setMinute(currentMinute);

                const pendingEvents = allParsedEvents.filter(
                    (ev) => ev.minute <= currentMinute && !processedEventsRef.current.has(ev.rawText)
                );

                if (pendingEvents.length > 0) {
                    for (let i = 0; i < pendingEvents.length; i++) {
                        const ev = pendingEvents[i];
                        processedEventsRef.current.add(ev.rawText);
                        setCommentary((prev) => [...prev, ev]);

                        if (ev.type === 'goal' || ev.type === 'save') {
                            setStats((prev) => ({
                                ...prev,
                                homeShots: ev.isHome ? Math.min(targetStats.homeShots, prev.homeShots + 1) : prev.homeShots,
                                awayShots: !ev.isHome ? Math.min(targetStats.awayShots, prev.awayShots + 1) : prev.awayShots,
                                homeShotsOnTarget: ev.isHome
                                    ? Math.min(targetStats.homeShotsOnTarget, prev.homeShotsOnTarget + 1)
                                    : prev.homeShotsOnTarget,
                                awayShotsOnTarget: !ev.isHome
                                    ? Math.min(targetStats.awayShotsOnTarget, prev.awayShotsOnTarget + 1)
                                    : prev.awayShotsOnTarget,
                            }));
                        } else if (ev.type === 'yellow_card' || ev.type === 'red_card') {
                            playCardWhistle();
                            setStats((prev) => ({
                                ...prev,
                                homeFouls: ev.isHome ? Math.min(targetStats.homeFouls, prev.homeFouls + 1) : prev.homeFouls,
                                awayFouls: !ev.isHome ? Math.min(targetStats.awayFouls, prev.awayFouls + 1) : prev.awayFouls,
                            }));
                        }

                        if (ev.type === 'goal') {
                            isPausedForGoalRef.current = true;
                            clearInterval(intervalRef.current);

                            currentMinuteRef.current = ev.minute;
                            setMinute(ev.minute);

                            const goalsUpToNow = allParsedEvents.filter(
                                (g) => g.type === 'goal' && processedEventsRef.current.has(g.rawText)
                            );
                            setDisplayScore({
                                home: goalsUpToNow.filter((g) => g.isHome).length,
                                away: goalsUpToNow.filter((g) => !g.isHome).length,
                            });

                            const isUserGoal = (ev.isHome && isHome) || (!ev.isHome && !isHome);
                            if (isUserGoal) {
                                playGoalChime();
                            } else {
                                playGoalMiss();
                            }
                            setIsShaking(true);
                            setGoalPopup({
                                team: ev.isHome ? homeTeam : awayTeam,
                                color: ev.isHome ? homeColor : awayColor,
                                minute: ev.minute,
                                scorer: ev.scorerName,
                                text: ev.cleanText,
                            });

                            const celebrationDuration = Math.max(1000, 1750 / (speedMultiplierRef.current === 4 ? 2 : 1));
                            goalTimeoutRef.current = setTimeout(() => {
                                setIsShaking(false);
                                setGoalPopup(null);
                                isPausedForGoalRef.current = false;
                                startSimulationLoop();
                            }, celebrationDuration);

                            return;
                        }
                    }

                    const goalsSoFar = allParsedEvents.filter(
                        (ev) => ev.type === 'goal' && processedEventsRef.current.has(ev.rawText)
                    );
                    setDisplayScore({
                        home: goalsSoFar.filter((g) => g.isHome).length,
                        away: goalsSoFar.filter((g) => !g.isHome).length,
                    });
                }

                if (stepRef.current % 4 === 0) {
                    const matchProgress = Math.min(1, currentMinute / totalMatchMinutes);
                    setStats((prev) => {
                        const shift = Math.random() * 4 - 2;
                        const currentTargetPoss = targetStats.homePossession;
                        const newHomePoss = Math.min(85, Math.max(15, Math.round(currentTargetPoss + shift)));

                        return {
                            homePossession: newHomePoss,
                            awayPossession: 100 - newHomePoss,
                            homeShots: Math.max(prev.homeShots, Math.round(targetStats.homeShots * matchProgress)),
                            awayShots: Math.max(prev.awayShots, Math.round(targetStats.awayShots * matchProgress)),
                            homeShotsOnTarget: Math.max(
                                prev.homeShotsOnTarget,
                                Math.round(targetStats.homeShotsOnTarget * matchProgress)
                            ),
                            awayShotsOnTarget: Math.max(
                                prev.awayShotsOnTarget,
                                Math.round(targetStats.awayShotsOnTarget * matchProgress)
                            ),
                            homeFouls: Math.max(prev.homeFouls, Math.round(targetStats.homeFouls * matchProgress)),
                            awayFouls: Math.max(prev.awayFouls, Math.round(targetStats.awayFouls * matchProgress)),
                            homeXg: Number(Math.max(prev.homeXg || 0, (targetStats.homeXg || 0) * matchProgress).toFixed(2)),
                            awayXg: Number(Math.max(prev.awayXg || 0, (targetStats.awayXg || 0) * matchProgress).toFixed(2)),
                            homeCorners: Math.max(prev.homeCorners || 0, Math.round((targetStats.homeCorners || 0) * matchProgress)),
                            awayCorners: Math.max(prev.awayCorners || 0, Math.round((targetStats.awayCorners || 0) * matchProgress)),
                            homeSaves: Math.max(prev.homeSaves || 0, Math.round((targetStats.homeSaves || 0) * matchProgress)),
                            awaySaves: Math.max(prev.awaySaves || 0, Math.round((targetStats.awaySaves || 0) * matchProgress)),
                            homeYellowCards: Math.max(prev.homeYellowCards || 0, Math.round((targetStats.homeYellowCards || 0) * matchProgress)),
                            awayYellowCards: Math.max(prev.awayYellowCards || 0, Math.round((targetStats.awayYellowCards || 0) * matchProgress)),
                            homeRedCards: Math.max(prev.homeRedCards || 0, Math.round((targetStats.homeRedCards || 0) * matchProgress)),
                            awayRedCards: Math.max(prev.awayRedCards || 0, Math.round((targetStats.awayRedCards || 0) * matchProgress)),
                        };
                    });

                    setMomentum((prev) => {
                        const last = prev[prev.length - 1] || 0;
                        const change = Math.random() * 20 - 10;
                        return [...prev.slice(-24), Math.max(-50, Math.min(50, last + change))];
                    });
                }

                if (currentMinuteRef.current >= totalMatchMinutes) {
                    clearInterval(intervalRef.current);
                    currentMinuteRef.current = totalMatchMinutes;
                    setMinute(totalMatchMinutes);
                    setDisplayScore({ home: finalResult.homeScore, away: finalResult.awayScore });
                    setStats(targetStats);
                    if (hasPenalties) {
                        setShowPenalties(true);
                    } else {
                        setIsFinished(true);
                        stopCrowdAmbient();
                    }
                    playFullTimeWhistle();

                    if (!processedEventsRef.current.has('__FT__')) {
                        processedEventsRef.current.add('__FT__');
                        setCommentary((prev) => [
                            ...prev,
                            {
                                minute: totalMatchMinutes,
                                type: 'whistle',
                                rawText: '__FT__',
                                cleanText: hasPenalties
                                    ? `Fin del tiempo reglamentario · ${homeTeam.name} ${finalResult.homeScore} - ${finalResult.awayScore} ${awayTeam.name}. ¡Habrá definición por penales!`
                                    : `Final del partido · ${homeTeam.name} ${finalResult.homeScore} - ${finalResult.awayScore} ${awayTeam.name}`,
                                isHome: false,
                            },
                        ]);
                    }
                }
            }, interval);
        };

        startSimulationLoop();

        return () => {
            if (intervalRef.current) clearInterval(intervalRef.current);
            if (goalTimeoutRef.current) clearTimeout(goalTimeoutRef.current);
            stopCrowdAmbient();
        };
    }, [finalResult, targetStats, allParsedEvents, totalMatchMinutes, homeTeam, awayTeam, homeColor, awayColor, onMatchComplete]);

    const playerWon =
        (isHome && displayScore.home > displayScore.away) || (!isHome && displayScore.away > displayScore.home);
    const isDraw = displayScore.home === displayScore.away;

    // Live goals scored up to current clock for scoreboard summary & timeline pins
    const { liveGoals, homeGoals, awayGoals, timelineEvents } = React.useMemo(() => {
        const goals: ParsedEvent[] = [];
        const homeG: ParsedEvent[] = [];
        const awayG: ParsedEvent[] = [];
        const timeline: ParsedEvent[] = [];

        for (let i = 0; i < commentary.length; i++) {
            const ev = commentary[i];
            if (ev.type === 'goal') {
                goals.push(ev);
                if (ev.isHome) homeG.push(ev);
                else awayG.push(ev);
                timeline.push(ev);
            } else if (ev.type === 'yellow_card' || ev.type === 'red_card') {
                timeline.push(ev);
            }
        }

        return { liveGoals: goals, homeGoals: homeG, awayGoals: awayG, timelineEvents: timeline };
    }, [commentary]);
    const progressPct = Math.min(100, Math.max(0, (minute / totalMatchMinutes) * 100));

    const liveAggregateScore = React.useMemo(() => {
        if (!finalResult?.aggregateScore) return undefined;
        if (isFinished) return finalResult.aggregateScore;
        const leg1Home = Math.max(0, finalResult.aggregateScore.home - finalResult.homeScore);
        const leg1Away = Math.max(0, finalResult.aggregateScore.away - finalResult.awayScore);
        return {
            home: leg1Home + displayScore.home,
            away: leg1Away + displayScore.away,
        };
    }, [finalResult, isFinished, displayScore.home, displayScore.away]);

    return (
        <div
            className={`fixed inset-0 z-50 flex flex-col bg-[#04060E] text-white overflow-hidden select-none ${
                isShaking ? 'animate-screen-shake' : ''
            }`}
        >
            {/* Stadium Pitch Backdrop + Dual Team Ambient Lights */}
            <div aria-hidden className="fixed inset-0 pointer-events-none overflow-hidden">
                <div
                    className="absolute inset-0 bg-cover bg-top opacity-55"
                    style={{ backgroundImage: 'url("/assets/bg/match.webp")' }}
                />
                <div
                    className="absolute inset-0"
                    style={{
                        background:
                            'linear-gradient(180deg, rgba(4,6,14,0.55) 0%, rgba(4,6,14,0.80) 32%, rgba(4,6,14,0.96) 65%, #04060E 100%)',
                    }}
                />
                <div
                    className="absolute -top-24 left-0 w-1/2 h-96 opacity-35"
                    style={{ background: `radial-gradient(ellipse 65% 65% at 35% 30%, ${homeColor} 0%, transparent 72%)` }}
                />
                <div
                    className="absolute -top-24 right-0 w-1/2 h-96 opacity-35"
                    style={{ background: `radial-gradient(ellipse 65% 65% at 65% 30%, ${awayColor} 0%, transparent 72%)` }}
                />
                <div className="apex-grain" />
            </div>

            <MatchScoreboardHeader
                goalPopup={goalPopup}
                isFinished={isFinished}
                minute={minute}
                totalMatchMinutes={totalMatchMinutes}
                competitionName={competitionName}
                leg={finalResult?.leg}
                stadiumName={stadiumName}
                speedMultiplier={speedMultiplier}
                onSetSpeed={handleSetSpeed}
                homeTeam={homeTeam}
                awayTeam={awayTeam}
                playerTeamId={gameState.team.id}
                homeColor={homeColor}
                awayColor={awayColor}
                displayScore={displayScore}
                playerWon={playerWon}
                isDraw={isDraw}
                aggregateScore={liveAggregateScore}
                penalties={finalResult?.penalties}
                liveGoals={liveGoals}
                homeGoals={homeGoals}
                awayGoals={awayGoals}
                timelineEvents={timelineEvents}
                progressPct={progressPct}
            />

            {/* 3. MAIN BODY (Commentary Ticker & Live Stats) */}
            <main className="relative z-10 flex-1 flex flex-col max-w-5xl w-full mx-auto px-4 sm:px-6 py-3 overflow-hidden min-h-0 gap-3">
                {showPenalties && finalResult?.penalties && (
                    <div className="shrink-0">
                        <PenaltyShootoutStage
                            homeTeam={homeTeam}
                            awayTeam={awayTeam}
                            homeColor={homeColor}
                            awayColor={awayColor}
                            playerTeamId={gameState.team.id}
                            finalPenalties={finalResult.penalties}
                            matchSeed={(finalResult.week || 1) * 31 + homeTeam.id + awayTeam.id}
                            onComplete={() => setIsFinished(true)}
                        />
                    </div>
                )}

                {/* Mobile Sliding Tab Switcher */}
                <div
                    className="grid md:hidden grid-cols-2 p-1 rounded-2xl border border-white/10 bg-[#080D1B]/90 backdrop-blur-md mb-3 shrink-0"
                    role="tablist"
                >
                    {[
                        { id: 'ticker' as const, label: `Minuto a Minuto (${commentary.length})` },
                        { id: 'stats' as const, label: 'Estadísticas' },
                    ].map((t) => {
                        const active = activeTab === t.id;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => setActiveTab(t.id)}
                                className="relative py-2 px-3 rounded-xl text-xs font-extrabold uppercase tracking-wider cursor-pointer transition-colors"
                            >
                                {active && (
                                    <motion.div
                                        layoutId="matchSimTab"
                                        transition={{ type: 'spring', damping: 26, stiffness: 320 }}
                                        className="absolute inset-0 rounded-xl"
                                        style={{
                                            background:
                                                'linear-gradient(180deg, rgba(45,212,255,0.20), rgba(61,123,255,0.08))',
                                            border: '1px solid rgba(45,212,255,0.40)',
                                        }}
                                    />
                                )}
                                <span
                                    className="relative z-10"
                                    style={{ color: active ? '#FFFFFF' : 'var(--apex-text-muted)' }}
                                >
                                    {t.label}
                                </span>
                            </button>
                        );
                    })}
                </div>

                <div className="flex-1 grid grid-cols-1 md:grid-cols-12 gap-4 min-h-0">
                    <MatchCommentaryTab
                        commentary={commentary}
                        activeTab={activeTab}
                        tickerContainerRef={tickerContainerRef}
                        homeTeam={homeTeam}
                        awayTeam={awayTeam}
                        homeColor={homeColor}
                        awayColor={awayColor}
                    />

                    <MatchLiveStatsTab
                        stats={stats}
                        momentum={momentum}
                        activeTab={activeTab}
                        homeTeam={homeTeam}
                        awayTeam={awayTeam}
                        homeColor={homeColor}
                        awayColor={awayColor}
                    />
                </div>
            </main>

            {/* 4. BOTTOM BROADCAST CONTROL BAR */}
            <footer className="relative z-10 pb-safe border-t border-white/[0.07] bg-[#050814]/85 backdrop-blur-xl">
                <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                        <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-[var(--apex-text-muted)]">
                            {isFinished
                                ? 'Tiempo Cumplido'
                                : showPenalties
                                ? 'Tanda de Penales'
                                : minute < 45
                                ? 'Primer Tiempo'
                                : minute === 45
                                ? 'Descanso'
                                : minute <= 90
                                ? 'Segundo Tiempo'
                                : 'Tiempo Suplementario'}
                        </p>
                        <p className="text-xs font-bold text-white truncate">
                            {isFinished
                                ? `${homeTeam.name} ${displayScore.home} - ${displayScore.away} ${awayTeam.name}`
                                : showPenalties
                                ? 'Definición por penales en directo'
                                : targetStats?.stadiumAttendance
                                ? `${ stadiumName } · ${targetStats.stadiumAttendance.toLocaleString()} espectadores`
                                : stadiumName}
                        </p>
                    </div>

                    {isFinished ? (
                        <button
                            type="button"
                            onClick={onMatchComplete}
                            className="apex-btn-gold apex-shine !w-auto !py-2.5 !px-5 !text-xs shrink-0"
                        >
                            <span>
                                {(finalResult?.leg || finalResult?.penalties || (finalResult?.competition || '').toLowerCase().includes('playoff') || (finalResult?.competition || '').toLowerCase().includes('copa_') || (finalResult?.competition || '').toLowerCase().includes('champions') || (finalResult?.competition || '').toLowerCase().includes('europa') || (finalResult?.competition || '').toLowerCase().includes('club_world'))
                                    ? 'Ver Situación en la Copa'
                                    : 'Ver Tabla de Posiciones'}
                            </span>
                            <ChevronRight className="w-4 h-4" />
                        </button>
                    ) : (
                        <button
                            type="button"
                            onClick={handleSkipToEnd}
                            className="px-4 py-2.5 rounded-xl bg-white/[0.07] hover:bg-white/[0.14] border border-white/15 text-white text-xs font-extrabold uppercase tracking-wider transition-all active:scale-95 flex items-center gap-2 cursor-pointer shrink-0"
                        >
                            <FastForward className="w-3.5 h-3.5 text-[var(--apex-brand)]" />
                            <span>Saltar al Final</span>
                        </button>
                    )}
                </div>
            </footer>
        </div>
    );
};
