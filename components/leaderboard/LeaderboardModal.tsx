import React, { useState, useEffect } from 'react';
import { getGlobalLeaderboardWithUserRank, LeaderboardEntry } from '../../services/leaderboard';
import { Trophy, User, Globe } from 'lucide-react';
import { LoadingSpinner } from '../icons';
import { BottomSheet, EmptyState } from '../screens/transfers/TransferUI';

interface LeaderboardModalProps {
    onClose: () => void;
}

const FLAG_MAP: Record<string, string> = {
    Argentina: '🇦🇷',
    España: '🇪🇸',
    Brasil: '🇧🇷',
    Alemania: '🇩🇪',
    Italia: '🇮🇹',
    Inglaterra: '🏴󠁧󠁢󠁥󠁮󠁧󠁿',
    Francia: '🇫🇷',
    Uruguay: '🇺🇾',
    Colombia: '🇨🇴',
    Chile: '🇨🇱',
    México: '🇲🇽',
    Portugal: '🇵🇹',
    'Países Bajos': '🇳🇱',
    Paraguay: '🇵🇾',
    Perú: '🇵🇪',
    Ecuador: '🇪🇨',
    'Estados Unidos': '🇺🇸',
};

export const LeaderboardModal: React.FC<LeaderboardModalProps> = ({ onClose }) => {
    const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
    const [currentUserId, setCurrentUserId] = useState<string | null>(null);
    const [userRank, setUserRank] = useState<{ rank: number; entry: LeaderboardEntry } | null>(null);
    const [isLoading, setIsLoading] = useState(true);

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

    const renderRow = (entry: LeaderboardEntry, rank: number, isSelf: boolean) => {
        const rankBadge =
            rank === 1
                ? 'bg-amber-500/20 text-amber-300 border-amber-400/50'
                : rank === 2
                ? 'bg-slate-300/20 text-slate-200 border-slate-300/40'
                : rank === 3
                ? 'bg-amber-700/20 text-amber-400 border-amber-700/40'
                : 'bg-white/5 text-slate-300 border-white/10';
        const flag = entry.nationality ? FLAG_MAP[entry.nationality] : undefined;

        return (
            <div
                key={entry.id}
                className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                    isSelf
                        ? 'border-amber-400/50 bg-amber-500/10'
                        : 'border-white/10 bg-white/[0.02]'
                }`}
            >
                <div className="flex items-center gap-3 min-w-0">
                    <span className={`w-8 h-8 rounded-xl border text-xs font-black flex items-center justify-center shrink-0 tabular-nums ${rankBadge}`}>
                        #{rank}
                    </span>

                    <div className="w-10 h-10 rounded-full border border-white/20 bg-black/40 overflow-hidden flex items-center justify-center shrink-0">
                        {entry.avatarUrl ? (
                            <img src={entry.avatarUrl} alt={entry.managerName} className="w-full h-full object-cover" />
                        ) : (
                            <User className="w-5 h-5 text-slate-300" />
                        )}
                    </div>

                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <h4 className="text-white font-bold text-xs sm:text-sm truncate">
                                {entry.managerName}
                            </h4>
                            {flag && <span title={entry.nationality}>{flag}</span>}
                            <span className="text-xs font-black text-[var(--apex-gold)] bg-amber-500/15 px-1.5 py-0.5 rounded border border-amber-500/30 shrink-0">
                                Nv. {entry.presidentLevel}
                            </span>
                        </div>
                        <p className="text-xs text-slate-300 truncate">
                            {entry.teamName} · {entry.winsCount}G · {entry.presidentXp} XP
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-4 shrink-0 text-right">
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
                </div>
            </div>
        );
    };

    return (
        <BottomSheet
            open
            onClose={onClose}
            size="lg"
            title="Ranking Oficial de Presidentes APEX"
            footer={
                <div className="space-y-2.5">
                    {userRank && (
                        <div className="rounded-2xl border border-amber-400/40 bg-amber-500/10 p-2.5 flex items-center justify-between gap-2 text-xs">
                            <span className="font-bold text-amber-200 inline-flex items-center gap-1.5">
                                <Globe className="w-4 h-4" /> Tu posición mundial actual: <strong>#{userRank.rank}</strong> · Nv. {userRank.entry.presidentLevel}
                            </span>
                            <span className="font-black text-[var(--apex-gold)] tabular-nums">
                                {userRank.entry.score.toLocaleString('es-ES')} pts
                            </span>
                        </div>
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
                        1 cuenta = 1 presidente. Clasificación oficial por nivel, títulos, mandatos y victorias.
                    </p>
                    <span className="text-xs font-black text-[var(--apex-gold)] uppercase tracking-wider bg-[var(--apex-gold)]/10 px-2.5 py-1 rounded-full shrink-0">
                        Oficial
                    </span>
                </div>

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
                ) : (
                    <div className="space-y-2">
                        {entries.map((entry, index) => renderRow(entry, index + 1, Boolean(currentUserId && entry.userId === currentUserId)))}
                    </div>
                )}
            </div>
        </BottomSheet>
    );
};
