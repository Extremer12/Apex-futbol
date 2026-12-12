import React, { useMemo, useState } from 'react';
import { GameState } from '../../../types';
import { Trophy, Star, Sparkles } from 'lucide-react';
import { getClubHistoricalHonours, ClubHonours } from '../../../data/historicalHonours';
import { TeamLogo } from '../../../data/teams/helpers';
import { buildLiveClubHonours, TrophyBucket } from '../../../services/livePalmaresService';
import { TrophyImage } from './TrophyImage';
import { EmptyState } from '../transfers/TransferUI';

interface TrophyCabinetTabProps {
    gameState: GameState;
}

type CabinetFilter = 'ALL' | 'LEAGUE' | 'DOMESTIC_CUP' | 'INTERNATIONAL';

const BUCKET_META: Record<TrophyBucket, { label: string; accent: string }> = {
    intercontinental: { label: 'Mundiales / Intercont.', accent: 'text-purple-300' },
    continental: { label: 'Continentales', accent: 'text-sky-300' },
    league: { label: 'Ligas Nacionales', accent: 'text-amber-300' },
    domesticCup: { label: 'Copas Nacionales', accent: 'text-emerald-300' },
};

export const TrophyCabinetTab: React.FC<TrophyCabinetTabProps> = ({ gameState }) => {
    const { team } = gameState;
    const [filter, setFilter] = useState<CabinetFilter>('ALL');

    const clubHonours: ClubHonours | null = useMemo(() => getClubHistoricalHonours(team.name), [team.name]);
    const liveHonours = useMemo(() => buildLiveClubHonours(team, clubHonours), [team, clubHonours]);

    const filteredGroups = useMemo(() => {
        if (filter === 'ALL') return liveHonours.groupedTrophies;
        if (filter === 'LEAGUE') return liveHonours.groupedTrophies.filter(g => g.bucket === 'league');
        if (filter === 'DOMESTIC_CUP') return liveHonours.groupedTrophies.filter(g => g.bucket === 'domesticCup');
        return liveHonours.groupedTrophies.filter(g => g.bucket === 'continental' || g.bucket === 'intercontinental');
    }, [liveHonours.groupedTrophies, filter]);

    const breakdownCards = [
        { label: 'Ligas', total: liveHonours.totals.leagueTitles, added: liveHonours.added.leagueTitles, accent: 'text-amber-400' },
        { label: 'Copas Nac.', total: liveHonours.totals.domesticCups, added: liveHonours.added.domesticCups, accent: 'text-emerald-400' },
        { label: 'Continentales', total: liveHonours.totals.continentalCups, added: liveHonours.added.continentalCups, accent: 'text-sky-400' },
        { label: 'Mundiales', total: liveHonours.totals.intercontinental, added: liveHonours.added.intercontinental, accent: 'text-purple-400' },
    ];

    return (
        <div className="space-y-4">
            {/* 1. LIVE ACCUMULATIVE OFFICIAL PALMARÉS */}
            <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-4 border-amber-500/20 relative overflow-hidden">
                <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-black/40 border border-white/10 p-1.5 flex items-center justify-center shrink-0">
                            <TeamLogo team={team} className="w-full h-full object-contain" />
                        </div>
                        <div className="min-w-0">
                            <span className="text-[10px] font-black uppercase tracking-wider text-[var(--apex-gold)] block">
                                Palmarés Histórico Oficial (Acumulado)
                            </span>
                            <h2 className="text-base sm:text-lg font-black text-white break-words leading-snug">
                                {liveHonours.clubName}
                            </h2>
                        </div>
                    </div>

                    <div className="px-3.5 py-2 rounded-xl bg-black/45 border border-white/10 text-right shrink-0">
                        <span className="text-[9px] text-slate-400 font-bold uppercase tracking-wider block leading-none mb-1">
                            Total Oficial
                        </span>
                        <div className="flex items-baseline justify-end gap-1.5">
                            <span className="text-lg font-black text-[var(--apex-gold)] leading-none tabular-nums">
                                {liveHonours.totals.totalOfficialTitles}
                            </span>
                            {liveHonours.added.totalOfficialTitles > 0 && (
                                <span className="text-[10px] font-black text-emerald-400 leading-none">
                                    +{liveHonours.added.totalOfficialTitles} tuyos
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                {/* Live Category Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {breakdownCards.map(c => (
                        <div
                            key={c.label}
                            className="rounded-xl bg-white/[0.03] border border-white/10 p-3 flex flex-col justify-between gap-1"
                        >
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                {c.label}
                            </span>
                            <div className="flex items-baseline justify-between gap-2">
                                <span className={`text-xl font-black tabular-nums ${c.accent}`}>
                                    {c.total}
                                </span>
                                {c.added > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/30 text-[10px] font-black text-emerald-300 tabular-nums">
                                        +{c.added}
                                    </span>
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                {/* Auto-Updating Historical Highlights */}
                {liveHonours.highlights.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                        {liveHonours.highlights.map((h, i) => (
                            <span
                                key={i}
                                className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 ${
                                    h.isNewCompetition
                                        ? 'bg-emerald-500/15 text-emerald-200 border-emerald-500/35'
                                        : 'bg-amber-500/10 text-amber-200 border-amber-500/25'
                                }`}
                            >
                                {h.isNewCompetition ? (
                                    <Sparkles className="w-3 h-3 text-emerald-400 shrink-0" />
                                ) : (
                                    <Star className="w-3 h-3 text-amber-400 fill-amber-400 shrink-0" />
                                )}
                                <span>{h.text}</span>
                                {h.addedCount > 0 && (
                                    <span className="text-[9px] font-black px-1 py-0.2 rounded bg-black/40 text-emerald-300">
                                        {h.isNewCompetition ? 'Nuevo' : `+${h.addedCount}`}
                                    </span>
                                )}
                            </span>
                        ))}
                    </div>
                )}
            </div>

            {/* 2. GROUPED MANDATE TROPHY DISPLAY */}
            <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                        <Trophy className="w-3.5 h-3.5 text-[var(--apex-gold)]" />
                        <span>Trofeos Conquistados en tu Gestión ({liveHonours.added.totalOfficialTitles})</span>
                    </h3>

                    {liveHonours.groupedTrophies.length > 0 && (
                        <div className="flex items-center gap-1 bg-white/5 p-1 rounded-xl overflow-x-auto no-scrollbar">
                            {([
                                { id: 'ALL', label: 'Todos' },
                                { id: 'LEAGUE', label: 'Ligas' },
                                { id: 'DOMESTIC_CUP', label: 'Copas' },
                                { id: 'INTERNATIONAL', label: 'Internacionales' },
                            ] as const).map(tab => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setFilter(tab.id)}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors whitespace-nowrap ${
                                        filter === tab.id
                                            ? 'bg-[var(--apex-gold)] text-slate-950'
                                            : 'text-slate-400 hover:text-white'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {liveHonours.groupedTrophies.length === 0 ? (
                    <div className="apex-card rounded-2xl">
                        <EmptyState
                            icon={<Trophy className="w-6 h-6 text-[var(--apex-gold)]" />}
                            title="Vitrina presidencial en blanco"
                            text="Conquista ligas, copas nacionales o torneos internacionales para sumar trofeos bajo tu gestión."
                        />
                    </div>
                ) : filteredGroups.length === 0 ? (
                    <div className="apex-card p-6 rounded-2xl text-center text-xs text-slate-400">
                        Sin trofeos en esta categoría todavía.
                    </div>
                ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        {filteredGroups.map(group => {
                            const meta = BUCKET_META[group.bucket];
                            return (
                                <div
                                    key={group.name}
                                    className="apex-card p-4 rounded-2xl border border-white/10 hover:border-[var(--apex-gold)]/40 transition-colors flex flex-col justify-between gap-3 relative overflow-hidden"
                                >
                                    <div className="flex items-start justify-between gap-2">
                                        <span className={`text-[9px] font-black uppercase tracking-wider ${meta.accent}`}>
                                            {meta.label}
                                        </span>
                                        <span className="px-2 py-0.5 rounded-full bg-[var(--apex-gold)]/15 border border-[var(--apex-gold)]/40 text-[var(--apex-gold)] text-[11px] font-black tabular-nums">
                                            x{group.count}
                                        </span>
                                    </div>

                                    <div className="flex items-center gap-3.5 py-1">
                                        <TrophyImage
                                            competitionId={group.name}
                                            name={group.name}
                                            size="md"
                                            showPedestal={true}
                                        />
                                        <div className="min-w-0 flex-1">
                                            <h4 className="text-sm font-black text-white leading-tight line-clamp-2">
                                                {group.name}
                                            </h4>
                                            <div className="flex flex-wrap gap-1 mt-2">
                                                {group.seasons.map(yr => (
                                                    <span
                                                        key={yr}
                                                        className="px-1.5 py-0.5 rounded bg-white/5 border border-white/10 text-[10px] font-bold text-slate-300 tabular-nums"
                                                    >
                                                        {yr}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </section>
        </div>
    );
};
