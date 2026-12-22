import React, { useState, useEffect, Suspense } from 'react';
import { LoadingSpinner } from '../icons';
import { getSavedGames } from '../../services/db';
import { supabase } from '../../services/supabase';

import { UserBadge } from '../auth/UserBadge';
import { useAuth } from '../../contexts/AuthContext';
import { motion } from 'framer-motion';
import { GameMode, PlayerProfile } from '../../types';
import { getPresidentLevelInfo } from '../../services/presidentialProgression';
import { BottomSheet } from '../screens/transfers/TransferUI';
import { CountryFlag } from '../common/CountryFlag';
import { PresidentCrestAvatar, InstitutionalCrestIcon, getHierarchyVisualTier } from '../common/PresidentCrestAvatar';
import {
    Play,
    FolderOpen,
    Settings,
    ChevronRight
} from 'lucide-react';

const AuthModal = React.lazy(() => import('../auth/AuthModal').then(m => ({ default: m.AuthModal })));
const AchievementsModal = React.lazy(() => import('./AchievementsModal').then(m => ({ default: m.AchievementsModal })));
const StartSettingsModal = React.lazy(() => import('./StartSettingsModal').then(m => ({ default: m.StartSettingsModal })));
const LeaderboardModal = React.lazy(() => import('../leaderboard/LeaderboardModal').then(m => ({ default: m.LeaderboardModal })));
const CommunityPacksSection = React.lazy(() => import('../screens/settings/CommunityPacksSection').then(m => ({ default: m.CommunityPacksSection })));
const PresidentialProfileHubModal = React.lazy(() => import('./PresidentialProfileHubModal').then(m => ({ default: m.PresidentialProfileHubModal })));

interface StartScreenProps {
    officialProfile: PlayerProfile | null;
    onNewGameWithMode: (mode: GameMode) => void;
    onOpenProfileSetup: () => void;
    onEditProfile: () => void;
    onLoadGameScreen: () => void;
}

const GUEST_GATE_SESSION_KEY = 'apex_auth_gate_dismissed';

export const StartScreen: React.FC<StartScreenProps> = ({
    officialProfile,
    onNewGameWithMode,
    onOpenProfileSetup,
    onEditProfile,
    onLoadGameScreen,
}) => {
    const { user, loading: authLoading } = useAuth();
    const [currentView, setCurrentView] = useState<'MENU' | 'PACKS'>('MENU');
    const [modal, setModal] = useState<'achievements' | 'about' | 'leaderboard' | 'mode_picker' | 'legacy' | null>(null);
    const [showWelcomeGate, setShowWelcomeGate] = useState(false);
    const [hasSaves, setHasSaves] = useState(false);
    const [isCheckingSaves, setIsCheckingSaves] = useState(true);

    // FC Mobile flow: open fullscreen sign-in gate automatically once per session when signed out
    useEffect(() => {
        if (authLoading) return;
        if (user) {
            setShowWelcomeGate(false);
            return;
        }
        try {
            if (sessionStorage.getItem(GUEST_GATE_SESSION_KEY) !== '1') {
                setShowWelcomeGate(true);
            }
        } catch {
            // Ignore storage restrictions
        }
    }, [authLoading, user]);

    // Auto-open one-time Official President Profile creator right after login (or guest dismiss) if missing
    useEffect(() => {
        if (authLoading || showWelcomeGate) return;
        if (!officialProfile) {
            onOpenProfileSetup();
        }
    }, [authLoading, showWelcomeGate, officialProfile, onOpenProfileSetup]);

    const levelInfo = officialProfile ? getPresidentLevelInfo(officialProfile.experience || 0) : null;

    const handleDismissWelcomeGate = () => {
        try {
            sessionStorage.setItem(GUEST_GATE_SESSION_KEY, '1');
        } catch {
            // Ignore storage restrictions
        }
        setShowWelcomeGate(false);
    };

    useEffect(() => {
        const checkSaves = async () => {
            setIsCheckingSaves(true);
            try {
                const saves = await getSavedGames();
                let hasAny = saves.length > 0;
                if (!hasAny) {
                    const { data: { session } } = await supabase.auth.getSession();
                    if (session?.user) {
                        const { getCloudSaves } = await import('../../services/cloudSave');
                        const cloud = await getCloudSaves();
                        hasAny = cloud.length > 0;
                    }
                }
                setHasSaves(hasAny);
            } catch (e) {
                console.error("Failed to check for saved games", e);
                setHasSaves(false);
            } finally {
                setIsCheckingSaves(false);
            }
        };
        checkSaves();
    }, []);

    // --- FULL SCREEN PACKS VIEW ---
    if (currentView === 'PACKS') {
        return (
            <div className="min-h-[100dvh] bg-[var(--apex-darker)] text-white flex flex-col animate-fade-in relative z-50">
                <main className="flex-1 w-full">
                    <Suspense fallback={<div className="flex items-center justify-center min-h-[60vh]"><LoadingSpinner /></div>}>
                        <CommunityPacksSection onBack={() => setCurrentView('MENU')} />
                    </Suspense>
                </main>
            </div>
        );
    }

    // --- MAIN START MENU VIEW (FULLSCREEN PRO) ---
    return (
        <div className="min-h-[100dvh] w-full flex flex-col relative overflow-hidden bg-[var(--apex-darker)]">
            <Suspense fallback={null}>
                {showWelcomeGate && !user && (
                    <AuthModal mode="fullscreen" onClose={handleDismissWelcomeGate} />
                )}
                {modal === 'achievements' && <AchievementsModal onClose={() => setModal(null)} />}
                {modal === 'about' && (
                    <StartSettingsModal
                        onClose={() => setModal(null)}
                        onOpenPacks={() => setCurrentView('PACKS')}
                    />
                )}
                {modal === 'leaderboard' && <LeaderboardModal onClose={() => setModal(null)} />}
                {modal === 'legacy' && officialProfile && (
                    <PresidentialProfileHubModal
                        profile={officialProfile}
                        onClose={() => setModal(null)}
                        onEditProfile={onEditProfile}
                    />
                )}
                {modal === 'mode_picker' && (
                    <BottomSheet
                        open
                        onClose={() => setModal(null)}
                        size="md"
                        title="Elegir Modalidad"
                    >
                        <div className="space-y-3">
                            <button
                                type="button"
                                onClick={() => {
                                    setModal(null);
                                    onNewGameWithMode('REALISTIC');
                                }}
                                className="w-full p-4 rounded-2xl border border-amber-400/50 bg-amber-500/10 hover:bg-amber-500/15 text-left transition-all cursor-pointer flex items-center gap-3.5 min-h-[72px]"
                            >
                                <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0 text-amber-300">
                                    <InstitutionalCrestIcon variant="realistic" className="w-6 h-6" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-sm font-black text-white uppercase">Modo Realista</span>
                                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-500/25 text-amber-200">Oficial</span>
                                    </div>
                                    <div className="flex flex-wrap gap-1.5 mt-2">
                                        {['Ranking Mundial', '+XP Oficial', 'Reglas FFP'].map((tag) => (
                                            <span key={tag} className="text-xs font-bold px-2 py-0.5 rounded bg-black/30 text-slate-200">
                                                {tag}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setModal(null);
                                    onNewGameWithMode('FREE');
                                }}
                                className="w-full p-4 rounded-2xl border border-white/15 bg-white/[0.03] hover:bg-white/[0.07] text-left transition-all cursor-pointer flex items-center gap-3.5 min-h-[72px]"
                            >
                                <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0 text-sky-300">
                                    <InstitutionalCrestIcon variant="sandbox" className="w-6 h-6" />
                                </div>
                                <div className="min-w-0 flex-1">
                                    <span className="text-sm font-black text-white uppercase block">Modo Libre</span>
                                    <div className="flex flex-wrap gap-1.5 mt-2">
                                        {['Sin Restricciones', 'Sandbox'].map((tag) => (
                                            <span key={tag} className="text-xs font-bold px-2 py-0.5 rounded bg-black/30 text-slate-300">
                                                {tag}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            </button>
                        </div>
                    </BottomSheet>
                )}
            </Suspense>

            {/* Full-bleed stadium art + spotlight + film grain */}
            <div aria-hidden className="fixed inset-0 pointer-events-none overflow-hidden">
                <div
                    className="absolute inset-0 bg-cover bg-center scale-[1.02]"
                    style={{ backgroundImage: 'url("/assets/bg/home.webp")' }}
                />
                <div
                    className="absolute inset-0"
                    style={{
                        background:
                            'linear-gradient(180deg, rgba(4,6,15,0.48) 0%, rgba(4,6,15,0.52) 40%, rgba(4,6,15,0.90) 74%, rgba(4,6,13,0.99) 100%)',
                    }}
                />
                <div
                    className="absolute -top-24 left-1/2 -translate-x-1/2 w-[120%] h-80 rounded-full blur-3xl opacity-55"
                    style={{ background: 'radial-gradient(closest-side, rgba(45,212,255,0.35), rgba(255,201,64,0.12), transparent 75%)' }}
                />
                <div className="apex-grain" />
            </div>

            {/* Main container */}
            <div className="relative z-10 flex flex-col justify-between min-h-[100dvh] max-w-lg mx-auto w-full px-5 pt-safe pb-5">
                {/* 1. Top HUD Bar: Compact President Pill + Cloud & Settings */}
                <header className="flex items-center justify-between gap-2.5 pt-4 pb-2">
                    {officialProfile && levelInfo ? (() => {
                        const hierarchyTier = getHierarchyVisualTier(levelInfo.level);
                        return (
                            <button
                                type="button"
                                onClick={() => setModal('legacy')}
                                className="min-h-[48px] max-w-[70%] pl-1.5 pr-3 py-1 rounded-full border border-amber-500/35 bg-[#0C1220]/90 hover:border-amber-400/60 backdrop-blur flex items-center gap-2.5 text-left transition-all cursor-pointer shadow-lg group"
                                title="Abrir Despacho Presidencial"
                            >
                                <PresidentCrestAvatar
                                    name={officialProfile.name}
                                    photo={officialProfile.photo}
                                    level={levelInfo.level}
                                    progress={levelInfo.progress}
                                    size="sm"
                                />
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5 min-w-0">
                                        <span className="text-xs font-black text-white truncate group-hover:text-amber-200 transition-colors">
                                            {officialProfile.name}
                                        </span>
                                        <CountryFlag country={officialProfile.nationality || 'Argentina'} size="xs" />
                                    </div>
                                    <div className="flex items-center gap-1.5 mt-0.5">
                                        <span className={`text-xs font-black px-1.5 py-0 rounded ${hierarchyTier.badgeBgClass} ${hierarchyTier.badgeTextClass} leading-tight tabular-nums`}>
                                            Nv.{levelInfo.level}
                                        </span>
                                        <span className="text-xs font-semibold text-slate-300 truncate leading-tight">
                                            {levelInfo.title}
                                        </span>
                                    </div>
                                </div>
                            </button>
                        );
                    })() : (
                        <button
                            type="button"
                            onClick={onOpenProfileSetup}
                            className="min-h-[44px] px-3.5 py-1.5 rounded-full border border-amber-400/45 bg-amber-500/15 hover:bg-amber-500/25 flex items-center gap-2 text-xs font-black text-amber-200 cursor-pointer"
                        >
                            <span>+ Crear Presidente</span>
                        </button>
                    )}

                    <div className="flex items-center gap-2 shrink-0">
                        <UserBadge mode="fullscreen" />
                        <button
                            type="button"
                            onClick={() => setModal('about')}
                            aria-label="Ajustes"
                            title="Ajustes"
                            className="w-11 h-11 rounded-full bg-[#0C1220]/90 hover:bg-[#141E36] border border-white/15 hover:border-white/30 flex items-center justify-center text-slate-200 hover:text-white transition-colors cursor-pointer shadow-lg"
                        >
                            <Settings className="w-4 h-4" />
                        </button>
                    </div>
                </header>

                {/* 2. Brand Hero Showcase (Clean Breathing Space) */}
                <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                    className="flex-1 flex flex-col items-center justify-center text-center py-4"
                >
                    <div className="relative flex items-center justify-center mb-3">
                        <div
                            aria-hidden
                            className="absolute w-60 h-32 rounded-full blur-2xl opacity-55"
                            style={{ background: 'radial-gradient(closest-side, rgba(255,201,64,0.35), rgba(45,212,255,0.22), transparent)' }}
                        />
                        <img
                            src="/assets/logo.webp"
                            alt="Apex AI — Football Club President"
                            width={256}
                            height={140}
                            fetchPriority="high"
                            className="relative w-52 sm:w-64 h-auto object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.85)]"
                        />
                    </div>
                    <p className="text-xs font-extrabold uppercase tracking-[0.22em] text-slate-300/90">
                        Presidencia · Gestión · Dinastía
                    </p>
                </motion.div>

                {/* 3. Compact Bottom Action Dock */}
                <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: 0.1, ease: 'easeOut' }}
                    className="space-y-2.5 pb-2"
                >
                    {/* Nueva Partida - Compact Gold CTA */}
                    <button
                        type="button"
                        onClick={() => {
                            if (!officialProfile) {
                                onOpenProfileSetup();
                                return;
                            }
                            setModal('mode_picker');
                        }}
                        className="apex-btn-gold apex-shine w-full min-h-[56px] !px-4 !py-3 !rounded-2xl !justify-between group"
                    >
                        <div className="flex items-center gap-3 text-left">
                            <div className="w-9 h-9 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                                <Play className="w-4 h-4 text-[#1A1204] fill-[#1A1204]" />
                            </div>
                            <span className="font-display text-xl font-extrabold tracking-wide uppercase italic text-[#1A1204] leading-none">
                                Nueva Partida
                            </span>
                        </div>
                        <div className="w-8 h-8 rounded-full bg-black/15 flex items-center justify-center group-hover:translate-x-1 transition-transform shrink-0">
                            <ChevronRight className="w-5 h-5 text-[#1A1204] stroke-[2.75]" />
                        </div>
                    </button>

                    {/* Cargar Partida - Single-Line Glass Bar */}
                    <button
                        type="button"
                        onClick={onLoadGameScreen}
                        disabled={isCheckingSaves || !hasSaves}
                        className="apex-card w-full min-h-[48px] px-4 py-2.5 rounded-2xl flex items-center justify-between gap-2 group cursor-pointer hover:border-[var(--apex-brand)]/45 transition-all disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.99]"
                    >
                        <div className="flex items-center gap-3 text-left">
                            <div className="w-8 h-8 rounded-xl bg-[var(--apex-brand)]/15 border border-[var(--apex-brand)]/30 flex items-center justify-center shrink-0">
                                {isCheckingSaves ? (
                                    <LoadingSpinner />
                                ) : (
                                    <FolderOpen className="w-4 h-4 text-[var(--apex-brand)]" />
                                )}
                            </div>
                            <span className="font-display text-base font-extrabold tracking-wide uppercase italic text-white leading-none">
                                Cargar Partida
                            </span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full border ${
                                isCheckingSaves
                                    ? 'border-white/10 text-slate-300'
                                    : hasSaves
                                        ? 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                                        : 'border-white/10 bg-white/5 text-slate-400'
                            }`}>
                                {isCheckingSaves ? 'Buscando' : hasSaves ? 'Continuar' : 'Vacío'}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[var(--apex-brand)] group-hover:translate-x-0.5 transition-all" />
                        </div>
                    </button>

                    {/* 3-Tile Symmetric Row: Ranking · Packs · Logros */}
                    <div className="grid grid-cols-3 gap-2.5 pt-0.5">
                        <button
                            type="button"
                            onClick={() => setModal('leaderboard')}
                            className="apex-card min-h-[68px] p-2.5 rounded-2xl hover:border-amber-400/50 transition-all flex flex-col items-center justify-center gap-1.5 group cursor-pointer active:scale-[0.98]"
                        >
                            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-[var(--apex-gold)]" aria-hidden="true">
                                <path d="M7 4H17V10C17 12.8 14.8 15 12 15C9.2 15 7 12.8 7 10V4Z" stroke="currentColor" strokeWidth="1.8" />
                                <path d="M7 6H4.5V8.5C4.5 9.9 5.6 11 7 11M17 6H19.5V8.5C19.5 9.9 18.4 11 17 11" stroke="currentColor" strokeWidth="1.6" />
                                <path d="M12 15V19M8.5 20H15.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                            </svg>
                            <span className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-100 group-hover:text-[var(--apex-gold)]">
                                Ranking
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setCurrentView('PACKS')}
                            className="apex-card min-h-[68px] p-2.5 rounded-2xl hover:border-sky-400/50 transition-all flex flex-col items-center justify-center gap-1.5 group cursor-pointer active:scale-[0.98]"
                        >
                            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-sky-300" aria-hidden="true">
                                <path d="M12 3L19.5 6.2V12C19.5 16.8 16.3 20.4 12 22C7.7 20.4 4.5 16.8 4.5 12V6.2L12 3Z" stroke="currentColor" strokeWidth="1.8" />
                                <path d="M9 12L11 14L15 10" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                            </svg>
                            <span className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-100 group-hover:text-sky-300">
                                Packs
                            </span>
                        </button>

                        <button
                            type="button"
                            onClick={() => setModal('achievements')}
                            className="apex-card min-h-[68px] p-2.5 rounded-2xl hover:border-emerald-400/50 transition-all flex flex-col items-center justify-center gap-1.5 group cursor-pointer active:scale-[0.98]"
                        >
                            <svg viewBox="0 0 24 24" fill="none" className="w-5 h-5 text-emerald-300" aria-hidden="true">
                                <circle cx="12" cy="9.5" r="5.5" stroke="currentColor" strokeWidth="1.8" />
                                <path d="M9 14.5L7.5 21L12 18.8L16.5 21L15 14.5" stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" />
                            </svg>
                            <span className="font-display text-xs font-extrabold uppercase tracking-wider text-slate-100 group-hover:text-emerald-300">
                                Logros
                            </span>
                        </button>
                    </div>
                </motion.div>

                {/* Footer */}
                <div className="flex items-center justify-center gap-2 pt-1 text-slate-400 text-xs font-bold uppercase tracking-widest">
                    <span>Apex AI</span>
                    <span>·</span>
                    <span>v1.0.0</span>
                </div>
            </div>
        </div>
    );
};
