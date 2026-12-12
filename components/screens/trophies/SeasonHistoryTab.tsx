import React, { useMemo, useState, useCallback } from 'react';
import { GameState, SeasonHistoryRecord, Team } from '../../../types';
import { Trophy, BarChart3, LayoutGrid, List, Star } from 'lucide-react';
import { formatCurrencyShort } from '../../../utils';
import { TeamLogo } from '../../../data/teams/helpers';
import { PlayerAvatar } from '../../ui/PlayerAvatar';
import { findTeamByClubName, resolveAwardPlayerAvatar } from '../../../services/livePalmaresService';
import { SeasonYearbookPanels } from './SeasonYearbookPanels';
import { EmptyState } from '../transfers/TransferUI';

interface SeasonHistoryTabProps {
    gameState: GameState;
}

export const SeasonHistoryTab: React.FC<SeasonHistoryTabProps> = ({ gameState }) => {
    const seasonHistory = gameState.seasonHistory || [];
    const [viewMode, setViewMode] = useState<'YEARBOOK' | 'TABLE'>('YEARBOOK');
    const [onlyTitleSeasons, setOnlyTitleSeasons] = useState(false);

    const teamsById = useMemo(
        () => new Map<number, Team>((gameState.allTeams || []).map(t => [t.id, t])),
        [gameState.allTeams]
    );

    const resolveClub = useCallback(
        (name?: string) => findTeamByClubName(name, gameState.allTeams || []),
        [gameState.allTeams]
    );

    // Reverse chronological order: newest seasons appear first
    const orderedHistory = useMemo(() => {
        const list = [...seasonHistory].sort((a, b) => b.season - a.season);
        if (!onlyTitleSeasons) return list;
        return list.filter(rec => {
            const wonLeague = rec.userPosition === 1;
            const wonCup = (rec.cupWinners || []).some(
                c => c.winnerName.toLowerCase() === rec.userTeamName.toLowerCase()
            );
            return wonLeague || wonCup;
        });
    }, [seasonHistory, onlyTitleSeasons]);

    const [selectedSeason, setSelectedSeason] = useState<number>(() =>
        orderedHistory[0]?.season ?? seasonHistory[seasonHistory.length - 1]?.season ?? 0
    );

    const activeRecord: SeasonHistoryRecord | undefined = useMemo(
        () => orderedHistory.find(r => r.season === selectedSeason) || orderedHistory[0],
        [orderedHistory, selectedSeason]
    );

    const userWonSeasonTrophy = useCallback((rec: SeasonHistoryRecord) => {
        if (rec.userPosition === 1) return true;
        return (rec.cupWinners || []).some(
            c => c.winnerName.toLowerCase() === rec.userTeamName.toLowerCase()
        );
    }, []);

    if (seasonHistory.length === 0) {
        return (
            <div className="apex-card rounded-2xl">
                <EmptyState
                    icon={<BarChart3 className="w-6 h-6 text-sky-400" />}
                    title="Primera temporada en curso"
                    text="Al finalizar el campeonato, las posiciones, copas, premios individuales con rostro y balances quedarán archivados aquí."
                />
            </div>
        );
    }

    return (
        <div className="space-y-4">
            {/* 1. CONTROL BAR: FILTER, VIEW SWITCHER & SEASON STRIP */}
            <div className="apex-card p-3 sm:p-4 rounded-2xl space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <div className="grid grid-cols-2 sm:flex items-center gap-1.5">
                        <button
                            type="button"
                            onClick={() => setOnlyTitleSeasons(false)}
                            className={`h-10 sm:h-9 px-3 rounded-lg text-[11px] font-black uppercase tracking-wider cursor-pointer transition-colors ${
                                !onlyTitleSeasons
                                    ? 'bg-white/15 text-white'
                                    : 'bg-white/5 text-slate-400 hover:text-white'
                            }`}
                        >
                            Todas ({seasonHistory.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setOnlyTitleSeasons(true)}
                            className={`h-10 sm:h-9 px-3 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                                onlyTitleSeasons
                                    ? 'bg-[var(--apex-gold)] text-slate-950'
                                    : 'bg-white/5 text-slate-400 hover:text-white'
                            }`}
                        >
                            <Trophy className="w-3 h-3" />
                            <span>Con Títulos</span>
                        </button>
                    </div>

                    <div className="grid grid-cols-2 sm:flex items-center gap-1 bg-white/5 p-1 rounded-xl">
                        <button
                            type="button"
                            onClick={() => setViewMode('YEARBOOK')}
                            className={`h-9 px-3 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                viewMode === 'YEARBOOK'
                                    ? 'bg-[var(--apex-gold)] text-slate-950'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            <LayoutGrid className="w-3.5 h-3.5" />
                            <span>Anuario</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('TABLE')}
                            className={`h-9 px-3 rounded-lg text-[11px] font-black uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                viewMode === 'TABLE'
                                    ? 'bg-[var(--apex-gold)] text-slate-950'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            <List className="w-3.5 h-3.5" />
                            <span>Tabla</span>
                        </button>
                    </div>
                </div>

                {/* Horizontal Season Selector Strip */}
                {viewMode === 'YEARBOOK' && orderedHistory.length > 0 && (
                    <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pt-2 border-t border-white/10">
                        {orderedHistory.map(rec => {
                            const isSelected = activeRecord?.season === rec.season;
                            const hasTitle = userWonSeasonTrophy(rec);
                            const club = teamsById.get(rec.userTeamId) || resolveClub(rec.userTeamName);
                            return (
                                <button
                                    key={rec.season}
                                    type="button"
                                    onClick={() => setSelectedSeason(rec.season)}
                                    className={`px-3 py-2 rounded-xl border text-left transition-all flex items-center gap-2 shrink-0 cursor-pointer ${
                                        isSelected
                                            ? 'bg-[var(--apex-gold)]/15 border-[var(--apex-gold)]/60 text-white shadow'
                                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                                    }`}
                                >
                                    <div className="w-5 h-5 shrink-0 flex items-center justify-center">
                                        <TeamLogo team={club || { name: rec.userTeamName }} className="w-full h-full object-contain" />
                                    </div>
                                    <span className={`text-xs font-black tabular-nums ${isSelected ? 'text-[var(--apex-gold)]' : 'text-white'}`}>
                                        T.{rec.season}
                                    </span>
                                    <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                                        {rec.userPosition}.º
                                    </span>
                                    {hasTitle && <Trophy className="w-3 h-3 text-[var(--apex-gold)] shrink-0" />}
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>

            {orderedHistory.length === 0 ? (
                <div className="apex-card p-6 rounded-2xl text-center text-xs text-slate-400">
                    No hay temporadas archivadas con títulos todavía.
                </div>
            ) : viewMode === 'YEARBOOK' && activeRecord ? (
                <SeasonYearbookPanels
                    record={activeRecord}
                    gameState={gameState}
                    teamsById={teamsById}
                    resolveClub={resolveClub}
                />
            ) : (
                /* COMPACT EXECUTIVE TABLE VIEW (Scalable for 20+ seasons) */
                <div className="apex-card rounded-2xl overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="bg-white/[0.04] text-slate-400 uppercase text-[10px] font-black tracking-wider border-b border-white/10">
                                    <th className="px-3 py-3 text-left">Temp.</th>
                                    <th className="px-3 py-3 text-left">Tu Club</th>
                                    <th className="px-2 py-3 text-center">Pos</th>
                                    <th className="px-2 py-3 text-center">Pts</th>
                                    <th className="px-2 py-3 text-center hidden sm:table-cell">G-E-P</th>
                                    <th className="px-3 py-3 text-left hidden md:table-cell">Campeón Liga</th>
                                    <th className="px-3 py-3 text-left hidden lg:table-cell">Balón de Oro</th>
                                    <th className="px-3 py-3 text-right">Tesorería</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5">
                                {orderedHistory.map(rec => {
                                    const club = teamsById.get(rec.userTeamId) || resolveClub(rec.userTeamName);
                                    const champ = resolveClub(rec.leagueChampion);
                                    const bdAvatar = rec.ballonDorWinner
                                        ? resolveAwardPlayerAvatar(rec.ballonDorWinner, gameState.allTeams || [])
                                        : null;
                                    const hasTitle = userWonSeasonTrophy(rec);

                                    return (
                                        <tr
                                            key={rec.season}
                                            onClick={() => {
                                                setSelectedSeason(rec.season);
                                                setViewMode('YEARBOOK');
                                            }}
                                            className="hover:bg-white/[0.04] transition-colors cursor-pointer"
                                        >
                                            <td className="px-3 py-2.5 font-black text-white tabular-nums whitespace-nowrap">
                                                <div className="flex items-center gap-1.5">
                                                    <span>{rec.season}</span>
                                                    {hasTitle && <Trophy className="w-3 h-3 text-[var(--apex-gold)]" />}
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <div className="w-5 h-5 shrink-0 flex items-center justify-center">
                                                        <TeamLogo team={club || { name: rec.userTeamName }} className="w-full h-full object-contain" />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <span className="font-bold text-white break-words leading-snug block max-w-[160px] sm:max-w-[220px]">{rec.userTeamName}</span>
                                                        <span className="text-[10px] text-slate-400 break-words leading-snug block max-w-[160px] sm:max-w-[220px]">{rec.leagueName}</span>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-2 py-2.5 text-center font-black tabular-nums">
                                                <span className={rec.userPosition === 1 ? 'text-[var(--apex-gold)]' : rec.userPosition <= 3 ? 'text-sky-300' : 'text-slate-200'}>
                                                    {rec.userPosition}.º
                                                </span>
                                            </td>
                                            <td className="px-2 py-2.5 text-center font-black text-white tabular-nums">
                                                {rec.userPoints}
                                            </td>
                                            <td className="px-2 py-2.5 text-center tabular-nums hidden sm:table-cell whitespace-nowrap">
                                                <span className="text-emerald-400">{rec.userWon}</span>-
                                                <span className="text-slate-400">{rec.userDrawn}</span>-
                                                <span className="text-rose-400">{rec.userLost}</span>
                                            </td>
                                            <td className="px-3 py-2.5 hidden md:table-cell">
                                                <div className="flex items-center gap-1.5 min-w-0">
                                                    <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                                                        <TeamLogo team={champ || { name: rec.leagueChampion }} className="w-full h-full object-contain" />
                                                    </div>
                                                    <span className="text-slate-200 font-semibold break-words leading-snug max-w-[160px] sm:max-w-[220px]">{rec.leagueChampion}</span>
                                                </div>
                                            </td>
                                            <td className="px-3 py-2.5 hidden lg:table-cell">
                                                {rec.ballonDorWinner && bdAvatar ? (
                                                    <div className="flex items-center gap-2 min-w-0">
                                                        <PlayerAvatar player={bdAvatar} className="w-6 h-6 shrink-0" />
                                                        <span className="text-amber-200 font-semibold break-words leading-snug max-w-[160px] sm:max-w-[220px] flex items-center gap-1">
                                                            <Star className="w-2.5 h-2.5 text-amber-400 fill-amber-400 shrink-0" />
                                                            {rec.ballonDorWinner.name}
                                                        </span>
                                                    </div>
                                                ) : (
                                                    <span className="text-slate-500">—</span>
                                                )}
                                            </td>
                                            <td className="px-3 py-2.5 text-right font-black tabular-nums whitespace-nowrap">
                                                <span className={(rec.endBalance || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                                                    {formatCurrencyShort(rec.endBalance || 0)}
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
};
