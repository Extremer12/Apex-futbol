import React, { useState, useMemo } from 'react';
import { GameState, Screen } from '../../types';
import { ArrowLeft, FileDown, Trophy } from 'lucide-react';
import { getClubHistoricalHonours } from '../../data/historicalHonours';
import { TeamLogo } from '../../data/teams/helpers';
import { buildLiveClubHonours } from '../../services/livePalmaresService';
import { computeCanonicalCareerSummary } from '../../services/careerAnalytics';
import { useGameStore } from '../../state/gameStore';
import { TrophyTabType } from './trophies/trophiesUiTypes';
import { TrophyCabinetTab } from './trophies/TrophyCabinetTab';
import { SeasonHistoryTab } from './trophies/SeasonHistoryTab';
import { CompetitionPalmaresTab } from './trophies/CompetitionPalmaresTab';
import { AchievementsTab } from './trophies/AchievementsTab';

const DossierExportModal = React.lazy(() =>
    import('../ui/DossierExportModal').then(m => ({ default: m.DossierExportModal }))
);

interface TrophyRoomScreenProps {
    gameState: GameState;
    onNavigate?: (screen: Screen) => void;
}

export const TrophyRoomScreen: React.FC<TrophyRoomScreenProps> = ({ gameState, onNavigate }) => {
    const { team, achievements = [], seasonHistory = [] } = gameState;
    const setActiveScreen = useGameStore(s => s.setActiveScreen);
    const nav = onNavigate || setActiveScreen;

    const [activeTab, setActiveTab] = useState<TrophyTabType>('TROPHIES');
    const [showDossierModal, setShowDossierModal] = useState(false);

    const clubHonours = useMemo(() => getClubHistoricalHonours(team.name), [team.name]);
    const liveHonours = useMemo(() => buildLiveClubHonours(team, clubHonours), [team, clubHonours]);
    const canonicalSummary = useMemo(() => computeCanonicalCareerSummary(gameState), [gameState]);
    const totalHonoursCount = liveHonours.totals.totalOfficialTitles;
    const unlockedAchievementsCount = useMemo(() => achievements.filter(a => a.isUnlocked).length, [achievements]);

    return (
        <div className="p-3 sm:p-5 md:p-6 space-y-3 sm:space-y-4 pb-24 animate-fade-in max-w-5xl mx-auto">
            {/* 1. MUSEUM HERO HEADER */}
            <header className="apex-card p-3.5 sm:p-5 rounded-2xl relative overflow-hidden border-white/10">
                <div
                    aria-hidden
                    className="absolute -right-12 -top-12 w-56 h-56 pointer-events-none opacity-25"
                    style={{ background: `radial-gradient(closest-side, ${team.primaryColor || '#C8A84E'}, transparent)` }}
                />
                <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                        <button
                            type="button"
                            onClick={() => nav(Screen.Club)}
                            className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white shrink-0 cursor-pointer"
                            aria-label="Volver al Club"
                            title="Volver al Club"
                        >
                            <ArrowLeft className="w-4 h-4" />
                        </button>
                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-black/40 border border-white/10 p-1.5 flex items-center justify-center shrink-0">
                            <TeamLogo team={team} className="w-full h-full object-contain" />
                        </div>
                        <div className="min-w-0 flex-1">
                            <span className="text-[10px] font-black uppercase tracking-[0.18em] text-[var(--apex-gold)] block leading-tight">
                                Museo Institucional
                            </span>
                            <h1 className="text-lg sm:text-xl font-black text-white tracking-tight leading-tight">
                                Museo e Historial
                            </h1>
                            <p className="text-xs font-semibold text-slate-400 leading-snug mt-0.5 break-words">
                                {team.name}
                                <span className="text-slate-600"> · </span>
                                {seasonHistory.length} {seasonHistory.length === 1 ? 'temporada archivada' : 'temporadas archivadas'}
                                <span className="text-slate-600"> · </span>
                                {canonicalSummary.wins}G-{canonicalSummary.draws}E-{canonicalSummary.losses}P ({canonicalSummary.winRate}%)
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-[1fr_auto] sm:flex items-stretch gap-2 shrink-0">
                        <button
                            type="button"
                            onClick={() => setShowDossierModal(true)}
                            className="h-12 sm:h-10 px-4 sm:px-3 rounded-xl bg-[var(--apex-gold)]/15 hover:bg-[var(--apex-gold)]/25 border border-[var(--apex-gold)]/40 text-[var(--apex-gold)] font-black text-xs sm:text-[11px] uppercase tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
                            title="Exportar Memoria y Balance en PDF o para IA"
                        >
                            <FileDown className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
                            <span>Dossier IA / PDF</span>
                        </button>

                        <div className="min-w-[84px] px-3 py-2 rounded-2xl bg-[#0D1220] border border-white/10 text-right">
                            <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider flex items-center justify-end gap-1 leading-none mb-1.5">
                                <Trophy className="w-2.5 h-2.5 text-[var(--apex-gold)]" />
                                Títulos
                            </span>
                            <span className="text-base font-black text-[var(--apex-gold)] leading-none tabular-nums">
                                {totalHonoursCount}
                                {liveHonours.added.totalOfficialTitles > 0 && (
                                    <span className="text-[10px] text-emerald-400 ml-1">
                                        (+{liveHonours.added.totalOfficialTitles})
                                    </span>
                                )}
                            </span>
                        </div>
                    </div>
                </div>
            </header>

            {/* 2. STICKY TABS (Clear, non-redundant hierarchy) */}
            <nav className="sticky top-0 z-20 -mx-3 sm:mx-0 px-3 sm:px-0 py-1.5 bg-[var(--apex-darker,#070A13)]/95 backdrop-blur">
                <div className="grid grid-cols-4 gap-1 p-1 bg-white/5 rounded-2xl">
                    {([
                        { id: 'TROPHIES', label: 'Vitrina', badge: totalHonoursCount },
                        { id: 'HISTORY', label: 'Temporadas', badge: seasonHistory.length },
                        { id: 'COMPETITIONS', label: 'Palmarés', badge: 0 },
                        { id: 'ACHIEVEMENTS', label: 'Logros', badge: unlockedAchievementsCount },
                    ] as const).map(t => (
                        <button
                            key={t.id}
                            onClick={() => setActiveTab(t.id)}
                            className={`relative h-10 px-2 rounded-xl text-[11px] sm:text-sm font-bold transition-colors flex items-center justify-center gap-1 whitespace-nowrap cursor-pointer ${
                                activeTab === t.id ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            <span>{t.label}</span>
                            {t.badge > 0 && (
                                <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black hidden sm:flex items-center justify-center ${
                                    activeTab === t.id ? 'bg-slate-950 text-[var(--apex-gold)]' : 'bg-white/15 text-white'
                                }`}>
                                    {t.badge}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
            </nav>

            {/* 3. TAB CONTENT */}
            {activeTab === 'TROPHIES' && <TrophyCabinetTab gameState={gameState} />}
            {activeTab === 'HISTORY' && <SeasonHistoryTab gameState={gameState} />}
            {activeTab === 'COMPETITIONS' && <CompetitionPalmaresTab gameState={gameState} />}
            {activeTab === 'ACHIEVEMENTS' && <AchievementsTab gameState={gameState} />}

            {showDossierModal && (
                <React.Suspense fallback={null}>
                    <DossierExportModal
                        isOpen={showDossierModal}
                        gameState={gameState}
                        onClose={() => setShowDossierModal(false)}
                    />
                </React.Suspense>
            )}
        </div>
    );
};
