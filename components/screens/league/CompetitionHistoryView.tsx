import React from 'react';
import { GameState } from '../../../types';
import { CompetitionItem } from './constants';
import { customPacksService } from '../../../services/customPacks/packService';
import { Trophy, History, Shield, Calendar } from 'lucide-react';
import { TeamLogo, GenericTeamShield, usePacksVersion } from '../../../data/teams/helpers';
import { getCompetitionHistoricalRecord } from '../../../data/historicalHonours';
import { TrophyLaurelWatermark, PodiumRankBadge } from '../../ui/GameCardDecorations';
import { buildCompetitionLivePalmares, findTeamByClubName } from '../../../services/livePalmaresService';
import { normalizeClubKey } from '../../../services/newsHistoryAnalyzer';

interface CompetitionHistoryViewProps {
    competition: CompetitionItem;
    gameState: GameState;
}

export const CompetitionHistoryView: React.FC<CompetitionHistoryViewProps> = ({
    competition,
    gameState
}) => {
    const packsVersion = usePacksVersion();
    const [activeSection, setActiveSection] = React.useState<'PALMARES' | 'EDITIONS'>('PALMARES');
    const isCup = competition.type === 'CUP';
    const logo = React.useMemo(
        () => customPacksService.resolveCompetitionLogo(competition.id, competition.name, competition.logo),
        [competition.id, competition.name, competition.logo, packsVersion]
    );
    const historicalData = React.useMemo(
        () => getCompetitionHistoricalRecord(competition.id),
        [competition.id]
    );

    const { titleTally, inGameCupEditions, inGameLeagueEditions } = React.useMemo(
        () => buildCompetitionLivePalmares({ competition, gameState, historicalData }),
        [competition, gameState, historicalData]
    );

    const renderClubBadge = (teamName: string, className = 'w-6 h-6') => {
        if (!teamName) return <GenericTeamShield name="Club" className={className} />;
        const matched = findTeamByClubName(teamName, gameState.allTeams || []);
        return <TeamLogo team={matched || { name: teamName }} className={className} />;
    };

    const totalEditionsCount = (historicalData?.recentEditions?.length || 0) +
        (isCup ? inGameCupEditions.length : inGameLeagueEditions.length);

    const userNormKey = normalizeClubKey(gameState.team.name);

    return (
        <div className="space-y-4 animate-fade-in">
            {/* Header Banner - Compact, Broadcast Style */}
            <div className="rounded-2xl bg-gradient-to-r from-slate-900 via-[#0E1524] to-slate-900 border border-white/10 p-4 sm:p-5 relative overflow-hidden shadow-2xl">
                <div className="absolute right-0 top-0 bottom-0 w-1/3 bg-gradient-to-l from-[var(--apex-gold)]/10 to-transparent pointer-events-none" />
                <TrophyLaurelWatermark opacity={0.12} accentColor="#F59E0B" />

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 relative z-10">
                    <div className="flex items-center gap-3.5 sm:gap-4">
                        <div className="w-14 h-14 sm:w-16 sm:h-16 flex items-center justify-center p-2 rounded-2xl bg-black/60 border border-white/15 shrink-0 shadow-[0_0_20px_rgba(0,0,0,0.6)] backdrop-blur-sm">
                            <img src={logo} alt={competition.name} className="w-full h-full object-contain drop-shadow-md" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2 flex-wrap">
                                <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded bg-[var(--apex-gold)]/15 text-[var(--apex-gold)] border border-[var(--apex-gold)]/30">
                                    {competition.country || 'Internacional'} • {isCup ? 'Copa Oficial' : 'Liga Oficial'}
                                </span>
                                <span className="text-slate-400 text-[11px] font-mono">Temporada {gameState.season}</span>
                            </div>
                            <h2 className="text-lg sm:text-2xl font-black text-white uppercase tracking-tight mt-0.5">
                                Palmarés: {competition.name}
                            </h2>
                        </div>
                    </div>

                    <div className="flex items-center gap-2 self-start sm:self-auto shrink-0">
                        <div className="px-3.5 py-2 rounded-xl bg-black/50 border border-white/10 text-center shadow-inner">
                            <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Campeones</div>
                            <div className="text-xs sm:text-sm font-black text-amber-400 font-mono">{titleTally.length} Clubes</div>
                        </div>
                        <div className="px-3.5 py-2 rounded-xl bg-black/50 border border-white/10 text-center shadow-inner">
                            <div className="text-[9px] font-bold text-slate-400 uppercase tracking-wider">Registros</div>
                            <div className="text-xs sm:text-sm font-black text-white font-mono">{totalEditionsCount} Ediciones</div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Section Switcher: Separated & Visual */}
            <div className="flex items-center gap-2 p-1 rounded-xl bg-[#0B0F19] border border-white/10 w-full sm:w-fit">
                <button
                    type="button"
                    onClick={() => setActiveSection('PALMARES')}
                    className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
                        activeSection === 'PALMARES'
                            ? 'bg-[var(--apex-gold)] text-slate-950 shadow-md'
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                    }`}
                >
                    <Trophy className="w-3.5 h-3.5" />
                    <span>Títulos Registrados</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${activeSection === 'PALMARES' ? 'bg-black/20 text-slate-950' : 'bg-white/10 text-slate-300'}`}>
                        {titleTally.length}
                    </span>
                </button>
                <button
                    type="button"
                    onClick={() => setActiveSection('EDITIONS')}
                    className={`flex-1 sm:flex-initial px-4 py-2 rounded-lg text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer ${
                        activeSection === 'EDITIONS'
                            ? 'bg-cyan-400 text-slate-950 shadow-md'
                            : 'text-slate-400 hover:text-white hover:bg-white/5'
                    }`}
                >
                    <History className="w-3.5 h-3.5" />
                    <span>Historial de Ediciones</span>
                    <span className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${activeSection === 'EDITIONS' ? 'bg-black/20 text-slate-950' : 'bg-white/10 text-slate-300'}`}>
                        {totalEditionsCount}
                    </span>
                </button>
            </div>

            {activeSection === 'PALMARES' ? (
                <div className="rounded-2xl bg-[#0B0F19] border border-white/10 p-4 sm:p-5 shadow-xl relative overflow-hidden">
                    {titleTally.length === 0 ? (
                        <div className="text-center py-14 text-slate-500 space-y-2.5">
                            <Shield className="w-10 h-10 mx-auto opacity-30 text-slate-400" />
                            <p className="text-sm font-black uppercase tracking-wider text-slate-300">Sin títulos archivados</p>
                            <p className="text-xs text-slate-500">Se registrarán al culminar la temporada en curso.</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                            {titleTally.map((t, idx) => {
                                const isUserTeam = normalizeClubKey(t.matchedTeam?.name || t.name) === userNormKey;
                                const maxCount = Math.max(1, titleTally[0]?.count || 1);
                                const barPct = Math.max(12, Math.round((t.count / maxCount) * 100));

                                return (
                                    <div
                                        key={`${t.name}-${idx}`}
                                        className={`p-3.5 sm:p-4 rounded-2xl border transition-all relative overflow-hidden flex flex-col justify-between gap-3 ${
                                            isUserTeam
                                                ? 'bg-amber-500/10 border-amber-500/50 shadow-[0_0_16px_rgba(245,158,11,0.16)]'
                                                : idx === 0
                                                    ? 'bg-gradient-to-br from-amber-500/12 via-slate-900/70 to-slate-950 border-amber-500/35'
                                                    : 'bg-white/[0.025] border-white/10 hover:border-white/20'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <PodiumRankBadge rank={idx + 1} />
                                                <div className="w-10 h-10 shrink-0 flex items-center justify-center rounded-xl bg-black/40 border border-white/10 p-1">
                                                    {t.matchedTeam ? (
                                                        <TeamLogo team={t.matchedTeam} className="w-full h-full object-contain" />
                                                    ) : (
                                                        renderClubBadge(t.name, 'w-full h-full object-contain')
                                                    )}
                                                </div>
                                                <div className="min-w-0">
                                                    <div className={`text-sm font-black truncate ${
                                                        isUserTeam ? 'text-amber-300' : 'text-white'
                                                    }`}>
                                                        {t.name}
                                                    </div>
                                                    {isUserTeam && (
                                                        <span className="inline-block mt-0.5 text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-amber-400 text-slate-950">
                                                            Tu Club
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-1.5 shrink-0">
                                                {t.addedInSave > 0 && (
                                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-black text-emerald-300 tabular-nums">
                                                        +{t.addedInSave}
                                                    </span>
                                                )}
                                                <div className="flex items-center gap-1.5 text-base font-black text-amber-400 font-mono bg-black/60 px-2.5 py-1 rounded-xl border border-amber-500/25 tabular-nums">
                                                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                                                    <span>{t.count}</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div className="w-full h-1.5 rounded-full bg-black/50 overflow-hidden">
                                            <div
                                                className={`h-full rounded-full ${idx === 0 || isUserTeam ? 'bg-amber-400' : 'bg-slate-500/70'}`}
                                                style={{ width: `${barPct}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            ) : (
                <div className="rounded-2xl bg-[#0B0F19] border border-white/10 p-4 sm:p-5 shadow-xl space-y-5">
                    {isCup ? (
                        inGameCupEditions.length > 0 && (
                            <div className="space-y-3">
                                <div className="text-[11px] font-black uppercase text-[var(--apex-gold)] tracking-wider flex items-center gap-2">
                                    <Trophy className="w-3.5 h-3.5" />
                                    <span>Ediciones en tu Partida</span>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                    {inGameCupEditions.map((c, i) => (
                                        <div key={i} className="flex items-center justify-between p-3.5 rounded-2xl bg-gradient-to-r from-amber-950/30 to-slate-900/70 border border-amber-500/30 gap-3">
                                            <div className="flex items-center gap-3 min-w-0">
                                                <span className="px-2.5 py-1 rounded-lg bg-[var(--apex-gold)]/15 text-[var(--apex-gold)] text-xs font-black font-mono shrink-0">
                                                    T{c.season}
                                                </span>
                                                <div className="w-9 h-9 shrink-0 flex items-center justify-center rounded-xl bg-black/40 border border-white/10 p-1">
                                                    {renderClubBadge(c.winnerName, 'w-full h-full object-contain')}
                                                </div>
                                                <div className="text-sm font-black text-white truncate">{c.winnerName}</div>
                                            </div>
                                            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )
                    ) : (
                        inGameLeagueEditions.length > 0 && (
                            <div className="space-y-3">
                                <div className="text-[11px] font-black uppercase text-[var(--apex-gold)] tracking-wider flex items-center gap-2">
                                    <Calendar className="w-3.5 h-3.5" />
                                    <span>Temporadas en tu Partida</span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {inGameLeagueEditions.map((ed, idx) => (
                                        <div key={idx} className="p-4 rounded-2xl bg-slate-900/80 border border-amber-500/30 space-y-3">
                                            <div className="flex items-center justify-between border-b border-white/10 pb-2">
                                                <span className="text-xs font-black text-amber-400 uppercase font-mono">
                                                    Temporada {ed.season}
                                                </span>
                                                {ed.userPosition !== undefined ? (
                                                    <span className="text-xs text-slate-300 font-semibold tabular-nums">
                                                        {ed.userTeamName}: <strong className="text-white">{ed.userPosition}º ({ed.userPoints} pts)</strong>
                                                    </span>
                                                ) : ed.points !== undefined ? (
                                                    <span className="text-xs font-black text-amber-300 tabular-nums">
                                                        {ed.points} pts
                                                    </span>
                                                ) : null}
                                            </div>
                                            <div className="flex items-center justify-between gap-3">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-9 h-9 shrink-0 flex items-center justify-center rounded-xl bg-black/40 border border-white/10 p-1">
                                                        {renderClubBadge(ed.champion || '', 'w-full h-full object-contain')}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                                                            {competition.id === 'LIGA_ARGENTINA' ? 'Tabla Anual' : 'Campeón'}
                                                        </span>
                                                        <span className="text-sm font-black text-white truncate block">{ed.champion || 'N/A'}</span>
                                                    </div>
                                                </div>
                                                {ed.runnerUp && (
                                                    <div className="flex items-center gap-2 text-xs text-slate-300 shrink-0">
                                                        <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                                                            {renderClubBadge(ed.runnerUp, 'w-full h-full object-contain')}
                                                        </div>
                                                        <span className="truncate max-w-[110px]">{ed.runnerUp}</span>
                                                    </div>
                                                )}
                                            </div>

                                            {ed.subWinners && ed.subWinners.length > 0 && (
                                                <div className="pt-2 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    {ed.subWinners.map((cw, ci) => (
                                                        <div key={ci} className="flex items-center gap-2 bg-black/35 px-2.5 py-1.5 rounded-lg">
                                                            <div className="w-5 h-5 shrink-0 flex items-center justify-center">
                                                                {renderClubBadge(cw.winnerName, 'w-full h-full object-contain')}
                                                            </div>
                                                            <div className="text-[11px] text-white truncate">
                                                                <span className="text-slate-400 font-bold">{cw.cupName}: </span>
                                                                <span className="text-amber-300 font-black">{cw.winnerName}</span>
                                                            </div>
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )
                    )}

                    {/* Historial Oficial Reciente con Logos Reales */}
                    {historicalData?.recentEditions && historicalData.recentEditions.length > 0 ? (
                        <div className="space-y-3">
                            <div className="text-[11px] font-black uppercase text-slate-400 tracking-wider">
                                Ediciones Oficiales Recientes
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {historicalData.recentEditions.map((ed, idx) => (
                                    <div
                                        key={idx}
                                        className="p-3.5 rounded-2xl bg-slate-900/60 border border-white/10 hover:border-white/20 transition-all flex flex-col justify-between gap-2.5"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="px-2 py-0.5 rounded-md bg-black/60 text-slate-200 font-mono text-xs font-bold border border-white/10 shrink-0">
                                                {ed.season}
                                            </span>
                                            {ed.score && (
                                                <span className="font-mono text-xs text-amber-300 font-black shrink-0">
                                                    {ed.score}
                                                </span>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-3 min-w-0">
                                            <div className="w-9 h-9 shrink-0 flex items-center justify-center rounded-xl bg-black/40 border border-white/10 p-1">
                                                {renderClubBadge(ed.winnerName, 'w-full h-full object-contain')}
                                            </div>
                                            <span className="text-sm font-black text-white truncate">
                                                {ed.winnerName}
                                            </span>
                                        </div>

                                        {ed.runnerUp && (
                                            <div className="flex items-center gap-2 text-xs text-slate-400 pt-2 border-t border-white/5 min-w-0">
                                                <span className="text-slate-500 text-[10px] uppercase font-bold shrink-0">2º</span>
                                                <div className="w-5 h-5 shrink-0 flex items-center justify-center">
                                                    {renderClubBadge(ed.runnerUp, 'w-full h-full object-contain')}
                                                </div>
                                                <span className="truncate">{ed.runnerUp}</span>
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    ) : (
                        inGameCupEditions.length === 0 && inGameLeagueEditions.length === 0 && (
                            <div className="text-center py-14 text-slate-500 space-y-2.5">
                                <Trophy className="w-10 h-10 mx-auto opacity-25 text-slate-400" />
                                <p className="text-sm font-black text-slate-300 uppercase tracking-wider">Edición en Disputa</p>
                                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                                    Al consagrarse el nuevo campeón, los registros se archivarán automáticamente.
                                </p>
                            </div>
                        )
                    )}
                </div>
            )}
        </div>
    );
};
