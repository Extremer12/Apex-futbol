import React, { useState, useEffect, useMemo } from 'react';
import {
    buildProfileFromLeaderboardEntry,
    getGlobalLeaderboardWithUserRank,
    getPublicPresidentProfile,
    LeaderboardEntry,
} from '../../services/leaderboard';
import { PlayerProfile } from '../../types';
import { Trophy, Globe, ChevronRight, Search } from 'lucide-react';
import { LoadingSpinner } from '../icons';
import { BottomSheet, EmptyState } from '../screens/transfers/TransferUI';
import { CountryFlag } from '../common/CountryFlag';
import { PresidentCrestAvatar } from '../common/PresidentCrestAvatar';
import { PresidentialProfileHubModal } from '../gameflow/PresidentialProfileHubModal';

interface LeaderboardModalProps {
    onClose: () => void;
}

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({ onClose }) => {
    const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const [userRank, setUserRank] = useState<{ rank: number; entry: LeaderboardEntry } | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedViewer, setSelectedViewer] = useState<{
        entry: LeaderboardEntry;
        rank: number;
        profile: PlayerProfile;
        isHydrating: boolean;
    } | null>(null);

    useEffect(() => {
        const fetchRankings = async () => {
            setIsLoading(true);
            try {
                const res = await getGlobalLeaderboardWithUserRank(50);
                setEntries(res.entries);
                setCurrentUserId(res.currentUserId);
                setUserRank(res.userRank);
            } catch (err) {
                console.error('Error loading leaderboard:', err);
            } finally {
                setIsLoading(false);
            }
        };
        fetchRankings();
    }, []);

    const filteredEntries = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        const withRanks = entries.map((entry, idx) => ({ entry, rank: idx + 1 }));
        if (!q) return withRanks;
        return withRanks.filter(
            ({ entry }) =>
                entry.managerName.toLowerCase().includes(q) ||
                entry.teamName.toLowerCase().includes(q)
        );
    }, [entries, searchQuery]);

    const handleInspectProfile = async (entry: LeaderboardEntry, rank: number) => {
        const initialProfile = buildProfileFromLeaderboardEntry(entry);
        setSelectedViewer({ entry, rank, profile: initialProfile, isHydrating: Boolean(entry.userId) });
        if (!entry.userId) return;

        const hydrated = await getPublicPresidentProfile(entry);
        setSelectedViewer((prev) =>
            prev && prev.entry.id === entry.id
                ? { ...prev, profile: hydrated, isHydrating: false }
                : prev
        );
    };

    const renderRow = (entry: LeaderboardEntry, rank: number, isSelf: boolean) => {
        const rankBadge =
            rank === 1
                ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                : rank === 2
                ? 'bg-slate-300/20 text-slate-200 border-slate-300/40'
                : rank === 3
                ? 'bg-amber-700/20 text-amber-400 border-amber-700/40'
                : 'bg-white/5 text-slate-300 border-white/10';

        return (
            <button
                key={entry.id}
                type="button"
                onClick={() => void handleInspectProfile(entry, rank)}
                aria-label={`Ver perfil de ${entry.managerName} (${entry.teamName})`}
                className={`w-full text-left p-3 min-h-[44px] rounded-2xl border flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                    isSelf
                        ? 'border-amber-400/50 bg-amber-500/10 hover:bg-amber-500/15'
                        : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.05] hover:border-amber-400/35'
                }`}
            >
                <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-8 h-8 rounded-xl border text-xs font-black flex items-center justify-center shrink-0 tabular-nums ${rankBadge}`}>
                        #{rank}
                    </span>

                    <PresidentCrestAvatar
                        name={entry.managerName}
                        photo={entry.avatarUrl}
                        level={entry.presidentLevel}
                        progress={100}
                        size="sm"
                    />

                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <h4 className="text-white font-bold text-xs sm:text-sm truncate">
                                {entry.managerName}
                            </h4>
                            {entry.nationality && <CountryFlag country={entry.nationality} size="xs" />}
                            <span className="text-xs font-black text-[var(--apex-gold)] bg-amber-500/15 px-1.5 py-0.5 rounded border border-amber-500/30 shrink-0">
                                Nv. {entry.presidentLevel}
                            </span>
                        </div>
                        <p className="text-xs text-slate-300 truncate">
                            {entry.teamName} · {entry.winsCount}G · {entry.presidentXp} XP
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-3 shrink-0 text-right">
                    <div className="hidden sm:block">
                        <span className="text-xs text-slate-400 font-bold block">Vitrina</span>
                        <span className="text-xs font-black text-white inline-flex items-center gap-1 tabular-nums">
                            <Trophy className="w-3.5 h-3.5 text-[var(--apex-gold)]" />
                            {entry.trophiesCount}
                            {entry.internationalTitles > 0 && (
                                <span className="text-amber-300">({entry.internationalTitles} Int.)</span>
                            )}
                        </span>
                    </div>

                    <div>
                        <span className="text-xs text-slate-400 font-bold block">Puntaje</span>
                        <span className="text-sm sm:text-base font-black text-[var(--apex-gold)] tabular-nums">
                            {entry.score.toLocaleString('es-ES')}
                        </span>
                    </div>

                    <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                </div>
            </button>
        );
    };

    return (
        <>
            <BottomSheet
                open
                onClose={onClose}
                size="lg"
                title="Ranking Oficial de Presidentes APEX"
                footer={
                    <div className="space-y-2.5">
                        {userRank && (
                            <button
                                type="button"
                                onClick={() => void handleInspectProfile(userRank.entry, userRank.rank)}
                                className="w-full rounded-2xl border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/15 p-2.5 min-h-[44px] flex items-center justify-between gap-2 text-xs transition-colors cursor-pointer"
                            >
                                <span className="font-bold text-amber-200 inline-flex items-center gap-1.5">
                                    <Globe className="w-4 h-4" /> Tu posición mundial actual: <strong>#{userRank.rank}</strong> · Nv. {userRank.entry.presidentLevel}
                                </span>
                                <span className="font-black text-[var(--apex-gold)] tabular-nums inline-flex items-center gap-1">
                                    {userRank.entry.score.toLocaleString('es-ES')} pts
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </span>
                            </button>
                        )}
                        <button
                            type="button"
                            onClick={onClose}
                            className="w-full h-11 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold uppercase tracking-wider cursor-pointer"
                        >
                            Cerrar
                        </button>
                    </div>
                }
            >
                <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
                        <p className="text-xs text-slate-300">
                            Tocá cualquier presidente para ver su vitrina, clubes e historial completo.
                        </p>
                        <span className="text-xs font-black text-[var(--apex-gold)] uppercase tracking-wider bg-[var(--apex-gold)]/10 px-2.5 py-1 rounded-full shrink-0">
                            Oficial
                        </span>
                    </div>

                    {!isLoading && entries.length > 0 && (
                        <div className="relative">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Buscar presidente o club..."
                                aria-label="Buscar presidente o club"
                                className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-white/[0.04] border border-white/10 focus:border-amber-400/50 focus:outline-none text-xs text-white placeholder:text-slate-400"
                            />
                        </div>
                    )}

                    {isLoading ? (
                        <div className="flex flex-col items-center justify-center py-14">
                            <LoadingSpinner />
                            <span className="text-xs text-slate-300 mt-3 font-bold uppercase tracking-wider">
                                Cargando ranking global...
                            </span>
                        </div>
                    ) : entries.length === 0 ? (
                        <EmptyState
                            icon={<Trophy className="w-6 h-6 text-[var(--apex-gold)]" />}
                            title="Ranking Oficial sin registros"
                            text="Completá temporadas en Modo Realista con tu perfil oficial para figurar en el ranking mundial."
                        />
                    ) : filteredEntries.length === 0 ? (
                        <EmptyState
                            icon={<Search className="w-6 h-6 text-slate-400" />}
                            title="Sin coincidencias"
                            text={`No encontramos presidentes ni clubes que coincidan con "${searchQuery}".`}
                        />
                    ) : (
                        <div className="space-y-2">
                            {filteredEntries.map(({ entry, rank }) =>
                                renderRow(entry, rank, Boolean(currentUserId && entry.userId === currentUserId))
                            )}
                        </div>
                    )}
                </div>
            </BottomSheet>

            {selectedViewer && (
                <PresidentialProfileHubModal
                    profile={selectedViewer.profile}
                    readOnly
                    rankPosition={selectedViewer.rank}
                    currentClubName={selectedViewer.entry.teamName}
                    isHydrating={selectedViewer.isHydrating}
                    onClose={() => setSelectedViewer(null)}
                />
            )}
        </>
    );
};
