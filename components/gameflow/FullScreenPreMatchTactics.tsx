import React, { useMemo, useState } from 'react';
import { GameState, Player } from '../../types';
import { GameAction } from '../../state/reducer';
import { TeamLogo } from '../../data/teams/helpers';
import { getTeamStadium } from '../../data/stadiums';
import { getMatchKickoffTime } from '../../services/seasonUtils';
import { findNextUserMatch, resolveMatchStageDetails } from '../../services/matchdayHelpers';
import { resolveMatchColors } from './match/matchSimHelpers';
import { FORMATION_SLOTS, FormationKey } from '../../services/tacticsService';
import { useTacticalLineup, PitchTheme } from '../../hooks/useTacticalLineup';
import { PitchBoard } from '../screens/squad/tactics/PitchBoard';
import { BenchSquadList } from '../screens/squad/tactics/BenchSquadList';
import { ArrowLeft, ArrowLeftRight, Play, SlidersHorizontal, X } from 'lucide-react';

interface FullScreenPreMatchTacticsProps {
    gameState: GameState;
    dispatch: React.Dispatch<GameAction>;
    isSimulating: boolean;
    onBack: () => void;
    onStartMatch: () => void;
}

const FORMATION_LIST = Object.keys(FORMATION_SLOTS) as FormationKey[];

const PITCH_THEME_OPTIONS: Array<{ id: PitchTheme; label: string }> = [
    { id: 'simple-svg', label: 'Césped' },
    { id: 'coach-table-svg', label: 'Pizarra' },
    { id: 'emerald-turf', label: 'Oscuro' },
];

export const FullScreenPreMatchTactics: React.FC<FullScreenPreMatchTacticsProps> = ({
    gameState,
    dispatch,
    isSimulating,
    onBack,
    onStartMatch
}) => {
    const [mobileBenchOpen, setMobileBenchOpen] = useState(false);
    const [mobileControlsOpen, setMobileControlsOpen] = useState(false);
    const [mobileScoutOpen, setMobileScoutOpen] = useState(false);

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

    const {
        coach,
        defaultFormation,
        selectedFormation,
        pitchTheme,
        setPitchTheme,
        selectedPlayerForSwap,
        setSelectedPlayerForSwap,
        autoRotateTired,
        hasCustomEdits,
        slots,
        starters,
        substitutes,
        uncalled,
        xiMetrics,
        draggedPlayer,
        dragOverSlotIndex,
        setDragOverSlotIndex,
        dragOverPlayerId,
        setDragOverPlayerId,
        isDragOverBenchZone,
        setIsDragOverBenchZone,
        handleDragStart,
        handleDragEnd,
        handleDropOnSlot,
        handleDropOnPlayer,
        handleDropOnBenchZone,
        handlePlayerClick: baseHandlePlayerClick,
        handleStartSwap,
        handleResetToCoachXI,
        handleFormationChange,
        handleBestXI,
        handleRotateTired,
        handleAlternativeXI,
        handleToggleAutoRotateTired,
    } = useTacticalLineup(gameState, dispatch, {
        onSwapCompleted: () => setMobileBenchOpen(false),
        onSelectForSwap: () => setMobileBenchOpen(false),
    });

    const handlePitchPlayerTap = (player: Player) => {
        if (selectedPlayerForSwap) {
            baseHandlePlayerClick(player);
            return;
        }
        if (typeof window !== 'undefined' && window.innerWidth < 1024) {
            setSelectedPlayerForSwap(player);
            setMobileBenchOpen(true);
            return;
        }
        baseHandlePlayerClick(player);
    };

    const opponentIntel = useMemo(() => {
        if (!opponent) return null;
        const oppTable = gameState.leagueTables?.[opponent.leagueId] || [];
        const sorted = [...oppTable].sort(
            (a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
        );
        const posIdx = sorted.findIndex(r => r.teamId === opponent.id);
        const row = posIdx >= 0 ? sorted[posIdx] : undefined;
        const atk = Math.round(opponent.squadPower?.attack || 74);
        const mid = Math.round(opponent.squadPower?.midfield || 74);
        const def = Math.round(opponent.squadPower?.defense || 74);
        const ovr = Math.round(
            opponent.squadPower?.overall || ((atk + mid + def) / 3)
        );

        return {
            ovr,
            attack: atk,
            midfield: mid,
            defense: def,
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
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold uppercase tracking-wider cursor-pointer"
                >
                    Volver al Panel
                </button>
            </div>
        );
    }

    const stadiumName = isHome
        ? (gameState.stadium?.name || gameState.team.stadiumName || getTeamStadium(gameState.team).name)
        : (opponent?.stadiumName || (opponent ? getTeamStadium(opponent).name : 'Estadio Visitante'));
    const kickoffTime = getMatchKickoffTime(nextMatch);

    const startLabel = stageInfo.isFinal
        ? 'Iniciar Gran Final'
        : stageInfo.isSemi
            ? 'Iniciar Semifinal'
            : stageInfo.isPlayoffOrCup
                ? 'Iniciar Copa'
                : 'Iniciar Partido';

    const comparisonRows = [
        { label: 'ATA', user: xiMetrics.attack, rival: opponentIntel?.attack ?? 74 },
        { label: 'MED', user: xiMetrics.midfield, rival: opponentIntel?.midfield ?? 74 },
        { label: 'DEF', user: xiMetrics.defense, rival: opponentIntel?.defense ?? 74 },
    ];

    const hasAlert = xiMetrics.unavailableCount > 0 || xiMetrics.fatiguedCount > 0;

    return (
        <div className="fixed inset-0 z-50 h-[100dvh] flex flex-col bg-[#04060E] text-white overflow-hidden select-none">
            {/* Ambient Broadcast Backdrop */}
            <div aria-hidden className="fixed inset-0 pointer-events-none overflow-hidden">
                <div
                    className="absolute inset-0 bg-cover bg-top opacity-25"
                    style={{ backgroundImage: 'url("/assets/bg/match.webp")' }}
                />
                <div
                    className="absolute inset-0"
                    style={{
                        background:
                            'linear-gradient(180deg, rgba(4,6,14,0.82) 0%, rgba(4,6,14,0.94) 30%, #04060E 100%)',
                    }}
                />
                <div
                    className="absolute -top-24 left-0 w-1/2 h-72 opacity-25"
                    style={{ background: `radial-gradient(ellipse 65% 65% at 35% 30%, ${homeColor} 0%, transparent 72%)` }}
                />
                <div
                    className="absolute -top-24 right-0 w-1/2 h-72 opacity-25"
                    style={{ background: `radial-gradient(ellipse 65% 65% at 65% 30%, ${awayColor} 0%, transparent 72%)` }}
                />
            </div>

            {/* 1. RESPONSIVE BROADCAST HEADER */}
            <header className="relative z-20 shrink-0 border-b border-white/10 bg-[#060913]/92 backdrop-blur-xl">
                {/* Mobile / Tablet (<1024px): 2 clean non-colliding rows */}
                <div className="lg:hidden px-3 sm:px-5 py-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                        <button
                            type="button"
                            onClick={onBack}
                            disabled={isSimulating}
                            aria-label="Volver"
                            className="min-h-[36px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Volver</span>
                        </button>

                        <div className="flex items-center justify-center gap-1.5 min-w-0">
                            <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                                stageInfo.isPlayoffOrCup
                                    ? 'bg-[var(--apex-gold)]/15 border-[var(--apex-gold)]/35 text-[var(--apex-gold)]'
                                    : 'bg-white/5 border-white/10 text-slate-300'
                            }`}>
                                {stageInfo.competition} · {stageInfo.stage}
                            </span>
                            {stageInfo.isDerby && (
                                <span className="px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-black uppercase tracking-wider shrink-0">
                                    Clásico
                                </span>
                            )}
                        </div>

                        {opponentIntel ? (
                            <button
                                type="button"
                                onClick={() => setMobileScoutOpen(prev => !prev)}
                                className="min-h-[36px] px-2.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] font-black tabular-nums flex items-center gap-1 cursor-pointer shrink-0"
                                title="Ver comparativa frente al rival"
                            >
                                <span className="text-[var(--apex-gold)]">{xiMetrics.avgRating}</span>
                                <span className="text-slate-500">vs</span>
                                <span className="text-slate-200">{opponentIntel.ovr}</span>
                            </button>
                        ) : (
                            <div className="w-12" />
                        )}
                    </div>

                    <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 pt-0.5">
                        <div className="flex items-center justify-end gap-2 min-w-0">
                            <span className={`text-xs sm:text-sm font-black uppercase tracking-wide leading-tight [text-wrap:balance] break-words text-right ${
                                homeTeam?.id === gameState.team.id ? 'text-white' : 'text-slate-300'
                            }`}>
                                {homeTeam?.name}
                            </span>
                            <div className="w-7 h-7 sm:w-8 sm:h-8 shrink-0 flex items-center justify-center">
                                {homeTeam && <TeamLogo team={homeTeam} priority className="w-full h-full object-contain drop-shadow" />}
                            </div>
                        </div>

                        <span className="font-display text-xs sm:text-sm font-black italic text-[var(--apex-gold)] px-1 shrink-0">
                            VS
                        </span>

                        <div className="flex items-center justify-start gap-2 min-w-0">
                            <div className="w-7 h-7 sm:w-8 sm:h-8 shrink-0 flex items-center justify-center">
                                {awayTeam && <TeamLogo team={awayTeam} priority className="w-full h-full object-contain drop-shadow" />}
                            </div>
                            <span className={`text-xs sm:text-sm font-black uppercase tracking-wide leading-tight [text-wrap:balance] break-words text-left ${
                                awayTeam?.id === gameState.team.id ? 'text-white' : 'text-slate-300'
                            }`}>
                                {awayTeam?.name}
                            </span>
                        </div>
                    </div>
                </div>

                {/* Desktop (>=1024px): Wide symmetric broadcast row */}
                <div className="hidden lg:grid max-w-[1320px] mx-auto px-5 py-2 min-h-[3.75rem] grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-4">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <button
                            type="button"
                            onClick={onBack}
                            disabled={isSimulating}
                            aria-label="Volver"
                            className="min-h-[40px] px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" />
                            <span>Volver</span>
                        </button>
                        <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                            <span className={`px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider border ${
                                stageInfo.isPlayoffOrCup
                                    ? 'bg-[var(--apex-gold)]/15 border-[var(--apex-gold)]/35 text-[var(--apex-gold)]'
                                    : 'bg-white/5 border-white/10 text-slate-300'
                            }`}>
                                {stageInfo.competition} · {stageInfo.stage}
                            </span>
                            {stageInfo.isDerby && (
                                <span className="px-2 py-1 rounded-full bg-amber-500/15 border border-amber-400/35 text-amber-300 text-[10px] font-black uppercase tracking-wider shrink-0">
                                    Clásico
                                </span>
                            )}
                            {stageInfo.leg1ScoreText && (
                                <span className="px-2 py-1 rounded-full bg-cyan-500/15 border border-cyan-400/35 text-cyan-300 text-[10px] font-black uppercase tracking-wider shrink-0">
                                    {stageInfo.leg1ScoreText}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="flex items-center justify-center gap-3.5">
                        <div className="flex items-center justify-end gap-2.5">
                            <span className={`text-sm font-black uppercase tracking-wide leading-tight [text-wrap:balance] text-right ${
                                homeTeam?.id === gameState.team.id ? 'text-white' : 'text-slate-300'
                            }`}>
                                {homeTeam?.name}
                            </span>
                            <div className="w-8 h-8 shrink-0 flex items-center justify-center">
                                {homeTeam && <TeamLogo team={homeTeam} priority className="w-full h-full object-contain drop-shadow" />}
                            </div>
                        </div>

                        <span className="font-display text-sm font-black italic text-[var(--apex-gold)] px-1 shrink-0">
                            VS
                        </span>

                        <div className="flex items-center justify-start gap-2.5">
                            <div className="w-8 h-8 shrink-0 flex items-center justify-center">
                                {awayTeam && <TeamLogo team={awayTeam} priority className="w-full h-full object-contain drop-shadow" />}
                            </div>
                            <span className={`text-sm font-black uppercase tracking-wide leading-tight [text-wrap:balance] text-left ${
                                awayTeam?.id === gameState.team.id ? 'text-white' : 'text-slate-300'
                            }`}>
                                {awayTeam?.name}
                            </span>
                        </div>
                    </div>

                    <div className="flex items-center justify-end gap-2 min-w-0">
                        <div className="text-right min-w-0">
                            <span className="text-[11px] font-bold text-slate-300 block leading-tight [text-wrap:balance]">
                                {stadiumName}
                            </span>
                            <span className="text-[10px] font-semibold text-slate-500 tabular-nums">
                                {kickoffTime} hs · {isHome ? 'Localía propia' : 'Visitante'}
                            </span>
                        </div>
                    </div>
                </div>
            </header>

            {/* Mobile Quick Scout Popover */}
            {mobileScoutOpen && opponentIntel && (
                <div className="lg:hidden relative z-30 border-b border-white/10 bg-[#0A1020]/98 backdrop-blur-xl px-4 py-3 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px]">
                        <span className="font-bold text-slate-300 uppercase tracking-wider">
                            {stageInfo.competition} · {stageInfo.stage}
                        </span>
                        <span className="text-slate-400 truncate max-w-[180px]">{stadiumName} · {kickoffTime}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                        {comparisonRows.map(row => (
                            <div key={row.label} className="rounded-xl bg-white/[0.04] border border-white/10 py-1.5 px-2">
                                <span className="text-[9px] font-bold text-slate-500 uppercase block">{row.label}</span>
                                <span className="text-xs font-black tabular-nums text-white">
                                    <span className={row.user >= row.rival ? 'text-emerald-400' : 'text-amber-300'}>{row.user}</span>
                                    <span className="text-slate-600 mx-1">/</span>
                                    <span className="text-slate-300">{row.rival}</span>
                                </span>
                            </div>
                        ))}
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                        <span>Rival: <strong className="text-white">{opponentIntel.formation}</strong>{opponentIntel.position ? ` · ${opponentIntel.position}º` : ''}</span>
                        {opponentIntel.form.length > 0 && (
                            <div className="flex items-center gap-1">
                                {opponentIntel.form.map((res, idx) => (
                                    <span
                                        key={idx}
                                        className={`w-4 h-4 rounded text-[9px] font-black flex items-center justify-center ${
                                            res === 'W' ? 'bg-emerald-500/20 text-emerald-300' : res === 'D' ? 'bg-amber-500/20 text-amber-300' : 'bg-rose-500/20 text-rose-300'
                                        }`}
                                    >
                                        {res === 'W' ? 'G' : res === 'D' ? 'E' : 'P'}
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Mobile Compact Tactical Strip (1 Row) */}
            <div className="lg:hidden relative z-20 shrink-0 border-b border-white/10 bg-[#070B16]/90 px-3 py-2 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-0.5">
                    {FORMATION_LIST.map(form => {
                        const active = selectedFormation === form;
                        return (
                            <button
                                key={form}
                                type="button"
                                onClick={() => handleFormationChange(form)}
                                className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-black tabular-nums shrink-0 transition-colors cursor-pointer ${
                                    active
                                        ? 'bg-[var(--apex-gold)] text-slate-950'
                                        : 'bg-white/[0.05] text-slate-300 hover:bg-white/10'
                                }`}
                            >
                                {form}
                            </button>
                        );
                    })}
                </div>

                <button
                    type="button"
                    onClick={() => setMobileControlsOpen(prev => !prev)}
                    className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold flex items-center gap-1.5 shrink-0 cursor-pointer ${
                        mobileControlsOpen
                            ? 'bg-white text-slate-950 border-white'
                            : 'bg-white/[0.06] border-white/10 text-slate-200'
                    }`}
                >
                    <SlidersHorizontal className="w-3.5 h-3.5" />
                    <span>XI</span>
                </button>
            </div>

            {/* Mobile Quick Controls Popover */}
            {mobileControlsOpen && (
                <div className="lg:hidden relative z-30 border-b border-white/10 bg-[#0A1020]/98 backdrop-blur-xl px-3.5 py-3 space-y-3">
                    <div className="grid grid-cols-2 gap-2">
                        <button type="button" onClick={() => { handleBestXI(); setMobileControlsOpen(false); }} className="min-h-[40px] rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-bold text-white cursor-pointer">Mejor XI</button>
                        <button type="button" onClick={() => { handleRotateTired(); setMobileControlsOpen(false); }} className="min-h-[40px] rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-xs font-bold text-emerald-300 cursor-pointer">Rotar Fatigados</button>
                        <button type="button" onClick={() => { handleAlternativeXI(); setMobileControlsOpen(false); }} className="min-h-[40px] rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer">XI Alternativo</button>
                        <button type="button" onClick={() => { handleResetToCoachXI(); setMobileControlsOpen(false); }} className="min-h-[40px] rounded-xl bg-white/[0.06] hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer">Restaurar DT</button>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                        <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl">
                            {PITCH_THEME_OPTIONS.map(opt => (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setPitchTheme(opt.id)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold cursor-pointer ${
                                        pitchTheme === opt.id ? 'bg-white text-slate-950' : 'text-slate-400'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                        <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-300 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={autoRotateTired}
                                onChange={(e) => handleToggleAutoRotateTired(e.target.checked)}
                                className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                            />
                            <span>Auto-rotar (&lt;65%)</span>
                        </label>
                    </div>
                </div>
            )}

            {/* 2. SYMMETRIC BROADCAST COCKPIT */}
            <main className="relative z-10 flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">
                <div className="max-w-[1320px] h-full mx-auto px-3 sm:px-5 py-2.5 lg:py-3 grid grid-cols-1 lg:grid-cols-[300px_minmax(360px,1fr)_300px] gap-4 items-stretch justify-center">
                    {/* LEFT PANEL (Desktop): DT Scheme, Mirror Comparison & Quick Actions */}
                    <aside className="hidden lg:flex flex-col justify-between gap-3 min-h-0 overflow-y-auto pr-0.5">
                        {/* Card 1: Esquema y DT */}
                        <section className="rounded-2xl bg-[#080D1A]/90 border border-white/10 p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                    <h2 className="text-xs font-black uppercase tracking-wider text-white truncate">
                                        {coach?.name || 'Director Técnico'}
                                    </h2>
                                    <p className="text-[10px] font-semibold text-slate-400 mt-0.5">
                                        Estilo {coach?.style || 'Equilibrado'} · Preferido {defaultFormation}
                                    </p>
                                </div>
                                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${
                                    selectedFormation === defaultFormation
                                        ? 'bg-emerald-500/15 text-emerald-300'
                                        : 'bg-amber-500/15 text-amber-300'
                                }`}>
                                    {selectedFormation === defaultFormation ? 'Base DT' : 'Ajustado'}
                                </span>
                            </div>

                            <div className="grid grid-cols-4 gap-1.5">
                                {FORMATION_LIST.map(form => {
                                    const active = selectedFormation === form;
                                    const isDt = form === defaultFormation;
                                    return (
                                        <button
                                            key={form}
                                            type="button"
                                            onClick={() => handleFormationChange(form)}
                                            className={`h-9 rounded-xl text-[11px] font-black tabular-nums transition-all border cursor-pointer relative ${
                                                active
                                                    ? 'bg-[var(--apex-gold)] text-slate-950 border-[var(--apex-gold)] shadow-sm'
                                                    : 'bg-white/[0.04] text-slate-200 border-white/10 hover:bg-white/[0.09]'
                                            }`}
                                        >
                                            {form}
                                            {isDt && !active && (
                                                <span className="block text-[8px] font-bold text-emerald-400 leading-none">DT</span>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>
                        </section>

                        {/* Card 2: Mirror Comparison TU XI vs RIVAL */}
                        <section className="rounded-2xl bg-[#080D1A]/90 border border-white/10 p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between pb-2 border-b border-white/10">
                                <div>
                                    <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">Tu XI</span>
                                    <span className="text-lg font-black text-[var(--apex-gold)] tabular-nums leading-none">{xiMetrics.avgRating}</span>
                                </div>
                                <span className="text-[10px] font-black uppercase tracking-widest text-slate-500">Comparativa</span>
                                <div className="text-right">
                                    <span className="text-[9px] font-bold uppercase tracking-wider text-slate-400 block">
                                        Rival {opponentIntel?.position ? `· ${opponentIntel.position}º` : ''}
                                    </span>
                                    <span className="text-lg font-black text-white tabular-nums leading-none">{opponentIntel?.ovr ?? '-'}</span>
                                </div>
                            </div>

                            <div className="space-y-2">
                                {comparisonRows.map(row => {
                                    const total = Math.max(1, row.user + row.rival);
                                    const userPct = Math.round((row.user / total) * 100);
                                    return (
                                        <div key={row.label} className="space-y-1">
                                            <div className="flex items-center justify-between text-[11px] font-black tabular-nums">
                                                <span className={row.user >= row.rival ? 'text-emerald-400' : 'text-slate-200'}>{row.user}</span>
                                                <span className="text-[9px] font-bold text-slate-500 uppercase tracking-wider">{row.label}</span>
                                                <span className={row.rival > row.user ? 'text-rose-400' : 'text-slate-300'}>{row.rival}</span>
                                            </div>
                                            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden flex">
                                                <div className="h-full bg-[var(--apex-gold)] transition-all duration-300" style={{ width: `${userPct}%` }} />
                                                <div className="h-full bg-slate-500/60 flex-1" />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[11px]">
                                <span className="text-slate-400 font-semibold">
                                    Rival: <strong className="text-white">{opponentIntel?.formation || '4-4-2'}</strong>
                                </span>
                                {opponentIntel && opponentIntel.form.length > 0 && (
                                    <div className="flex items-center gap-0.5">
                                        {opponentIntel.form.map((res, idx) => (
                                            <span
                                                key={idx}
                                                className={`w-4 h-4 rounded text-[9px] font-black flex items-center justify-center ${
                                                    res === 'W' ? 'bg-emerald-500/20 text-emerald-300' : res === 'D' ? 'bg-amber-500/20 text-amber-300' : 'bg-rose-500/20 text-rose-300'
                                                }`}
                                            >
                                                {res === 'W' ? 'G' : res === 'D' ? 'E' : 'P'}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </section>

                        {/* Card 3: Quick Actions & Auto-Rotate */}
                        <section className="rounded-2xl bg-[#080D1A]/90 border border-white/10 p-3.5 space-y-2.5">
                            <div className="grid grid-cols-2 gap-1.5">
                                <button
                                    type="button"
                                    onClick={handleBestXI}
                                    className="h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-[11px] font-bold text-white transition-colors cursor-pointer"
                                >
                                    Mejor XI
                                </button>
                                <button
                                    type="button"
                                    onClick={handleRotateTired}
                                    className="h-9 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[11px] font-bold text-emerald-300 transition-colors cursor-pointer"
                                >
                                    Rotar Fatigados
                                </button>
                                <button
                                    type="button"
                                    onClick={handleAlternativeXI}
                                    className="h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-[11px] font-bold text-slate-200 transition-colors cursor-pointer"
                                >
                                    XI Alternativo
                                </button>
                                <button
                                    type="button"
                                    onClick={handleResetToCoachXI}
                                    disabled={!hasCustomEdits && selectedFormation === defaultFormation}
                                    className="h-9 rounded-xl bg-white/[0.05] hover:bg-white/[0.11] border border-white/10 text-[11px] font-bold text-slate-200 transition-colors cursor-pointer disabled:opacity-40"
                                >
                                    Restaurar DT
                                </button>
                            </div>

                            <label className="flex items-center justify-between gap-2 pt-1 text-[11px] font-semibold text-slate-300 cursor-pointer">
                                <span>Auto-rotar agotados (&lt;65%)</span>
                                <input
                                    type="checkbox"
                                    checked={autoRotateTired}
                                    onChange={(e) => handleToggleAutoRotateTired(e.target.checked)}
                                    className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                                />
                            </label>
                        </section>
                    </aside>

                    {/* CENTER AXIS: PROTAGONIST PITCH */}
                    <section className="flex flex-col items-center justify-center min-h-0 space-y-2">
                        {/* Subtle Surface Switcher + Swap Banner */}
                        <div className="hidden lg:flex items-center justify-between w-full max-w-[440px]">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 tabular-nums">
                                Esquema {selectedFormation} · Edad {xiMetrics.avgAge}a
                            </span>
                            <div className="flex items-center gap-0.5 p-0.5 rounded-lg bg-white/[0.05] border border-white/10">
                                {PITCH_THEME_OPTIONS.map(opt => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setPitchTheme(opt.id)}
                                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition-colors cursor-pointer ${
                                            pitchTheme === opt.id ? 'bg-white text-slate-950' : 'text-slate-400 hover:text-white'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {selectedPlayerForSwap && (
                            <div className="w-full max-w-[440px] bg-[var(--apex-gold)]/15 border border-[var(--apex-gold)]/50 rounded-xl px-3 py-2 flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0">
                                    <ArrowLeftRight className="w-3.5 h-3.5 text-[var(--apex-gold)] shrink-0" />
                                    <p className="text-[11px] text-slate-100 truncate">
                                        Cambiar con <strong className="font-black text-white">{selectedPlayerForSwap.name}</strong> · Toca un jugador en cancha
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setSelectedPlayerForSwap(null)}
                                    className="min-h-[28px] px-2.5 py-0.5 rounded-md bg-white/10 hover:bg-white/20 text-[10px] font-bold text-white shrink-0 cursor-pointer"
                                >
                                    Cancelar
                                </button>
                            </div>
                        )}

                        <div className="w-full flex-1 min-h-0 flex items-center justify-center">
                            <PitchBoard
                                slots={slots}
                                starters={starters}
                                pitchTheme={pitchTheme}
                                compact={true}
                                className="w-full h-full flex items-center justify-center"
                                selectedPlayerForSwap={selectedPlayerForSwap}
                                draggedPlayer={draggedPlayer}
                                dragOverSlotIndex={dragOverSlotIndex}
                                onDragStart={handleDragStart}
                                onDragEnd={handleDragEnd}
                                onDragOverSlot={(e, idx) => setDragOverSlotIndex(idx)}
                                onDragLeaveSlot={() => setDragOverSlotIndex(null)}
                                onDropOnSlot={handleDropOnSlot}
                                onPlayerClick={handlePitchPlayerTap}
                            />
                        </div>
                    </section>

                    {/* RIGHT PANEL (Desktop): Symmetric Bench & Reserves */}
                    <aside className="hidden lg:flex flex-col min-h-0 overflow-hidden">
                        <BenchSquadList
                            substitutes={substitutes}
                            uncalled={uncalled}
                            selectedPlayerForSwap={selectedPlayerForSwap}
                            draggedPlayer={draggedPlayer}
                            dragOverPlayerId={dragOverPlayerId}
                            isDragOverBenchZone={isDragOverBenchZone}
                            onDragStart={(e, player, source) => handleDragStart(e, player, source)}
                            onDragEnd={handleDragEnd}
                            onDragOverPlayer={(e, id) => setDragOverPlayerId(id)}
                            onDragLeavePlayer={() => setDragOverPlayerId(null)}
                            onDropOnPlayer={handleDropOnPlayer}
                            onDragOverBenchZone={(e) => {
                                e.preventDefault();
                                e.dataTransfer.dropEffect = 'move';
                                setIsDragOverBenchZone(true);
                            }}
                            onDragLeaveBenchZone={() => setIsDragOverBenchZone(false)}
                            onDropOnBenchZone={handleDropOnBenchZone}
                            onPlayerClick={baseHandlePlayerClick}
                            onStartSwap={handleStartSwap}
                        />
                    </aside>
                </div>
            </main>

            {/* Mobile Bench Dock Button */}
            <div className="lg:hidden relative z-20 shrink-0 px-3 py-1.5 bg-[#060A16]/95 border-t border-white/10">
                <button
                    type="button"
                    onClick={() => setMobileBenchOpen(true)}
                    className="w-full min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.09] border border-white/10 px-3 flex items-center justify-between text-xs font-bold text-slate-200 cursor-pointer"
                >
                    <span>Suplentes ({substitutes.length}/7) · No convocados ({uncalled.length})</span>
                    <span className="text-[11px] font-black text-[var(--apex-gold)]">Abrir Banco</span>
                </button>
            </div>

            {/* Mobile Slide-Up Substitutes Drawer */}
            {mobileBenchOpen && (
                <div className="lg:hidden fixed inset-0 z-40 flex flex-col justify-end bg-black/70 backdrop-blur-sm">
                    <div
                        className="flex-1"
                        onClick={() => setMobileBenchOpen(false)}
                    />
                    <div className="max-h-[68dvh] bg-[#080D1A] border-t border-white/15 rounded-t-3xl p-4 flex flex-col gap-3 overflow-hidden shadow-2xl">
                        <div className="flex items-center justify-between gap-2 shrink-0">
                            <div className="min-w-0">
                                <h3 className="text-xs font-black uppercase tracking-wider text-white">
                                    {selectedPlayerForSwap
                                        ? `Reemplazar a ${selectedPlayerForSwap.name}`
                                        : 'Banco y Convocatoria'}
                                </h3>
                                <p className="text-[10px] text-slate-400">
                                    {selectedPlayerForSwap
                                        ? 'Toca un jugador de la lista para completar el cambio'
                                        : 'Toca un jugador para seleccionarlo y luego toca a quién sale en cancha'}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setMobileBenchOpen(false)}
                                aria-label="Cerrar banco"
                                className="w-9 h-9 rounded-xl bg-white/10 flex items-center justify-center text-white shrink-0 cursor-pointer"
                            >
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="overflow-y-auto flex-1 pr-0.5">
                            <BenchSquadList
                                substitutes={substitutes}
                                uncalled={uncalled}
                                selectedPlayerForSwap={selectedPlayerForSwap}
                                draggedPlayer={draggedPlayer}
                                dragOverPlayerId={dragOverPlayerId}
                                isDragOverBenchZone={isDragOverBenchZone}
                                onDragStart={(e, player, source) => handleDragStart(e, player, source)}
                                onDragEnd={handleDragEnd}
                                onDragOverPlayer={(e, id) => setDragOverPlayerId(id)}
                                onDragLeavePlayer={() => setDragOverPlayerId(null)}
                                onDropOnPlayer={handleDropOnPlayer}
                                onDragOverBenchZone={(e) => {
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'move';
                                    setIsDragOverBenchZone(true);
                                }}
                                onDragLeaveBenchZone={() => setIsDragOverBenchZone(false)}
                                onDropOnBenchZone={handleDropOnBenchZone}
                                onPlayerClick={baseHandlePlayerClick}
                                onStartSwap={handleStartSwap}
                                swapOnRowClick={true}
                            />
                        </div>
                    </div>
                </div>
            )}

            {/* 3. STICKY MATCHDAY KICKOFF FOOTER */}
            <footer className="relative z-20 shrink-0 pb-safe border-t border-white/10 bg-[#050814]/96 backdrop-blur-xl">
                <div className="max-w-[1320px] mx-auto px-3 sm:px-5 py-2.5 flex items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2 min-w-0 text-xs">
                        {hasAlert ? (
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="px-2 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-[10px] font-black uppercase tracking-wider text-amber-300 shrink-0">
                                    Alerta
                                </span>
                                <span className="text-[11px] font-semibold text-amber-200 truncate">
                                    {xiMetrics.unavailableCount > 0
                                        ? `${xiMetrics.unavailableCount} no disponible(s) en el XI`
                                        : `${xiMetrics.fatiguedCount} ${xiMetrics.fatiguedCount === 1 ? 'titular fatigado' : 'titulares fatigados'} (<70%)`}
                                </span>
                                <button
                                    type="button"
                                    onClick={handleRotateTired}
                                    className="hidden sm:inline-flex px-2.5 py-1 rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-[10px] font-black text-emerald-300 cursor-pointer shrink-0"
                                >
                                    Rotar ahora
                                </button>
                            </div>
                        ) : (
                            <div className="flex items-center gap-2.5 min-w-0">
                                <span className="px-2 py-0.5 rounded-md bg-white/10 text-white font-black tabular-nums">
                                    {selectedFormation}
                                </span>
                                <span className="text-slate-300 font-bold tabular-nums">
                                    XI <strong className="text-[var(--apex-gold)]">{xiMetrics.avgRating} OVR</strong>
                                </span>
                                <span className="text-slate-600 hidden sm:inline">·</span>
                                <span className={`font-bold tabular-nums ${
                                    xiMetrics.avgCondition >= 78
                                        ? 'text-emerald-400'
                                        : xiMetrics.avgCondition >= 65
                                            ? 'text-amber-300'
                                            : 'text-rose-400'
                                }`}>
                                    {xiMetrics.avgCondition}% físico
                                </span>
                            </div>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={onStartMatch}
                        disabled={isSimulating}
                        className="apex-btn-gold apex-shine !w-auto min-h-[44px] !py-2.5 !px-5 sm:!px-7 !text-xs shrink-0 flex items-center gap-2 cursor-pointer disabled:opacity-60"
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
