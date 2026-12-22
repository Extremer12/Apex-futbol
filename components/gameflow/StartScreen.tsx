import React, { useState, useEffect, Suspense } from 'react';
import { LoadingSpinner } from '../icons';
import { getSavedGames } from '../../services/db';
import { supabase } from '../../services/supabase';

import { UserBadge } from '../auth/UserBadge';
import { useAuth } from '../../contexts/AuthContext';
import { motion } from 'framer-motion';
import { GameMode, PlayerProfile } from '../../types';
import { getPresidentLevelInfo } from '../../services/presidentialProgression';
import { calculateOfficialProfileScore } from '../../services/leaderboard';
import { BottomSheet } from '../screens/transfers/TransferUI';
import { CountryFlag } from '../common/CountryFlag';
import { PresidentCrestAvatar, InstitutionalCrestIcon, getHierarchyVisualTier } from '../common/PresidentCrestAvatar';
import {
    Play,
    FolderOpen,
    ShieldCheck,
    Trophy,
    Settings,
    Award,
    ChevronRight,
    Pencil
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
                        title="Elegir Modalidad de Carrera"
                    >
                        <div className="space-y-3">
                            <p className="text-xs text-slate-300 leading-relaxed">
                                Tu presidente <strong className="text-white">{officialProfile?.name}</strong> liderará el nuevo club. Elegí cómo querés jugar esta carrera:
                            </p>
                            <button
                                type="button"
                                onClick={() => {
                                    setModal(null);
                                    onNewGameWithMode('REALISTIC');
                                }}
                                className="w-full p-4 rounded-2xl border border-amber-400/50 bg-amber-500/10 hover:bg-amber-500/15 text-left transition-all cursor-pointer flex items-start gap-3"
                            >
                                <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0 text-amber-300">
                                    <InstitutionalCrestIcon variant="realistic" className="w-6 h-6" />
                                </div>
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-black text-white uppercase">Modo Realista Oficial</span>
                                        <span className="text-xs font-bold px-2 py-0.5 rounded bg-amber-500/25 text-amber-200">Oficial</span>
                                    </div>
                                    <p className="text-xs text-slate-200 mt-1">
                                        Reglas de presupuesto, FFP y prestigio. Suma XP, títulos históricos y puntaje en el Ranking Mundial APEX.
                                    </p>
                                </div>
                            </button>

                            <button
                                type="button"
                                onClick={() => {
                                    setModal(null);
                                    onNewGameWithMode('FREE');
                                }}
                                className="w-full p-4 rounded-2xl border border-white/15 bg-white/[0.03] hover:bg-white/[0.07] text-left transition-all cursor-pointer flex items-start gap-3"
                            >
                                <div className="w-11 h-11 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0 text-sky-300">
                                    <InstitutionalCrestIcon variant="sandbox" className="w-6 h-6" />
                                </div>
                                <div className="min-w-0">
                                    <span className="text-sm font-black text-white uppercase block">Modo Libre (Sandbox)</span>
                                    <p className="text-xs text-slate-300 mt-1">
                                        Fichajes y gestión sin restricciones. No afecta el Nivel Presidencial ni el Ranking Oficial.
                                    </p>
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
                {/* Dramatic stadium vignette so logo & cards pop cleanly on any screen size */}
                <div
                    className="absolute inset-0"
                    style={{
                        background:
                            'linear-gradient(180deg, rgba(4,6,15,0.45) 0%, rgba(4,6,15,0.62) 38%, rgba(4,6,15,0.92) 72%, rgba(4,6,13,0.99) 100%)',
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
                {/* Top bar */}
                <div className="flex items-center justify-end pt-4 pb-2">
                    <UserBadge mode="fullscreen" />
                </div>

                {/* Brand Hero Showcase */}
                <motion.div
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.45, ease: 'easeOut' }}
                    className="flex-1 flex flex-col items-center justify-center text-center py-2"
                >
                    <div className="relative flex items-center justify-center mb-2">
                        <div
                            aria-hidden
                            className="absolute w-52 h-28 rounded-full blur-2xl opacity-50"
                            style={{ background: 'radial-gradient(closest-side, rgba(255,201,64,0.35), rgba(45,212,255,0.2), transparent)' }}
                        />
                        <img
                            src="/assets/logo.webp"
                            alt="Apex AI — Football Club President"
                            width={240}
                            height={130}
                            fetchPriority="high"
                            className="relative w-48 sm:w-56 h-auto object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.85)]"
                        />
                    </div>
                    <p className="text-xs font-medium text-[var(--apex-text-secondary)] max-w-xs leading-relaxed">
                        Dirige las finanzas, el vestuario y el mercado de un club profesional.
                    </p>
                </motion.div>

                {/* Menu Action Cards */}
                <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.4, delay: 0.1, ease: 'easeOut' }}
                    className="space-y-2.5 pb-2"
                >
                    {/* Credencial Presidencial Oficial (Android Player Hub Card) */}
                    {officialProfile && levelInfo ? (() => {
                        const officialScore = calculateOfficialProfileScore(officialProfile);
                        const totalMatches = officialProfile.totalMatches || 0;
                        const winRate = totalMatches > 0
                            ? Math.round(((officialProfile.careerWins || 0) / totalMatches) * 100)
                            : 0;
                        const hierarchyTier = getHierarchyVisualTier(levelInfo.level);
                        const isMax = levelInfo.nextLevelXp <= levelInfo.currentXp && levelInfo.progress === 100;

                        return (
                            <div className="relative rounded-2xl border border-amber-500/35 bg-gradient-to-br from-[#131B2E]/95 via-[#0E1525]/95 to-[#090D16]/98 shadow-[0_14px_34px_rgba(0,0,0,0.45)] overflow-hidden">
                                {/* Top gold accent hairline */}
                                <div aria-hidden="true" className="h-[2px] w-full bg-gradient-to-r from-transparent via-amber-400/75 to-transparent" />

                                <div className="p-3.5 space-y-3">
                                    {/* Top Row: Avatar + Identity + Quick Edit */}
                                    <div className="flex items-start justify-between gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => setModal('legacy')}
                                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer group min-h-[44px]"
                                        >
                                            <PresidentCrestAvatar
                                                name={officialProfile.name}
                                                photo={officialProfile.photo}
                                                level={levelInfo.level}
                                                progress={levelInfo.progress}
                                                size="md"
                                                showLevelBadge
                                            />
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2 min-w-0">
                                                    <span className="font-display text-base font-black text-white tracking-tight truncate group-hover:text-amber-200 transition-colors">
                                                        {officialProfile.name}
                                                    </span>
                                                    <CountryFlag country={officialProfile.nationality || 'Argentina'} size="xs" />
                                                </div>
                                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                    <span className={`text-xs font-extrabold px-2 py-0.5 rounded-md ${hierarchyTier.badgeBgClass} ${hierarchyTier.badgeTextClass}`}>
                                                        {levelInfo.title}
                                                    </span>
                                                    <span className="text-xs font-bold text-slate-300 bg-white/5 border border-white/10 px-2 py-0.5 rounded-md">
                                                        {officialProfile.style || 'Equilibrado'}
                                                    </span>
                                                </div>
                                            </div>
                                        </button>

                                        <button
                                            type="button"
                                            onClick={onEditProfile}
                                            title="Editar Perfil Presidencial"
                                            aria-label="Editar Perfil Presidencial"
                                            className="min-w-[44px] min-h-[44px] rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300 hover:text-[var(--apex-gold)] transition-colors shrink-0 cursor-pointer"
                                        >
                                            <Pencil className="w-4 h-4" />
                                        </button>
                                    </div>

                                    {/* XP Progress Bar */}
                                    <button
                                        type="button"
                                        onClick={() => setModal('legacy')}
                                        className="w-full text-left cursor-pointer block"
                                    >
                                        <div className="flex items-center justify-between text-xs mb-1">
                                            <span className="font-bold text-slate-300">Progreso de Prestigio</span>
                                            <span className="font-black text-amber-200 tabular-nums">
                                                {isMax ? `${levelInfo.currentXp} XP · MÁX` : `${levelInfo.currentXp} / ${levelInfo.nextLevelXp} XP`}
                                            </span>
                                        </div>
                                        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                                            <div
                                                className="h-full bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-400 rounded-full transition-all duration-500"
                                                style={{ width: `${Math.max(4, levelInfo.progress)}%` }}
                                            />
                                        </div>
                                    </button>

                                    {/* 3 KPI Tiles + Open Hub cue */}
                                    <button
                                        type="button"
                                        onClick={() => setModal('legacy')}
                                        className="w-full grid grid-cols-3 gap-2 pt-0.5 cursor-pointer group min-h-[44px]"
                                    >
                                        <div className="rounded-xl bg-black/35 border border-white/10 px-2.5 py-2 text-left group-hover:border-amber-400/40 transition-colors">
                                            <span className="text-xs text-slate-400 font-semibold block leading-none mb-1">Puntaje APEX</span>
                                            <span className="text-sm font-black text-[var(--apex-gold)] tabular-nums leading-none">
                                                {officialScore.toLocaleString('es-ES')}
                                            </span>
                                        </div>
                                        <div className="rounded-xl bg-black/35 border border-white/10 px-2.5 py-2 text-left group-hover:border-amber-400/40 transition-colors">
                                            <span className="text-xs text-slate-400 font-semibold block leading-none mb-1">Palmarés</span>
                                            <span className="text-sm font-black text-white tabular-nums leading-none">
                                                {officialProfile.trophiesTotal || 0} títulos
                                            </span>
                                        </div>
                                        <div className="rounded-xl bg-black/35 border border-white/10 px-2.5 py-2 text-left flex items-center justify-between gap-1 group-hover:border-amber-400/40 transition-colors">
                                            <div>
                                                <span className="text-xs text-slate-400 font-semibold block leading-none mb-1">Efectividad</span>
                                                <span className="text-sm font-black text-emerald-300 tabular-nums leading-none">
                                                    {winRate}%
                                                </span>
                                            </div>
                                            <ChevronRight className="w-4 h-4 text-amber-300/80 group-hover:translate-x-0.5 transition-transform shrink-0" />
                                        </div>
                                    </button>
                                </div>
                            </div>
                        );
                    })() : (
                        <button
                            type="button"
                            onClick={onOpenProfileSetup}
                            className="apex-card w-full p-3.5 min-h-[56px] rounded-2xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/15 flex items-center justify-between gap-3 cursor-pointer"
                        >
                            <div className="flex items-center gap-3 text-left">
                                <PresidentCrestAvatar name="AP" level={1} progress={0} size="sm" />
                                <div>
                                    <div className="text-xs font-black uppercase text-white">Crear Perfil Presidencial</div>
                                    <div className="text-xs text-slate-200">Configurá tu identidad oficial una sola vez</div>
                                </div>
                            </div>
                            <ChevronRight className="w-5 h-5 text-[var(--apex-gold)] shrink-0" />
                        </button>
                    )}

                    {/* Nueva Partida - Primary Gold CTA with Shine */}
                    <button
                        type="button"
                        onClick={() => {
                            if (!officialProfile) {
                                onOpenProfileSetup();
                                return;
                            }
                            setModal('mode_picker');
                        }}
                        className="apex-btn-gold apex-shine w-full !p-4 !rounded-2xl !justify-between group"
                    >
                        <div className="flex items-center gap-3.5 text-left">
                            <div className="w-11 h-11 rounded-xl bg-black/15 flex items-center justify-center shrink-0">
                                <Play className="w-5 h-5 text-[#1A1204] fill-[#1A1204]" />
                            </div>
                            <div>
                                <div className="font-display text-xl font-extrabold tracking-wide uppercase italic text-[#1A1204] leading-none mb-0.5">
                                    Nueva Partida
                                </div>
                                <div className="text-[11px] font-bold text-[#1A1204]/75 normal-case tracking-normal leading-tight">
                                    Comienza tu carrera presidencial
                                </div>
                            </div>
                        </div>
                        <div className="w-8 h-8 rounded-full bg-black/15 flex items-center justify-center group-hover:translate-x-1 transition-transform shrink-0">
                            <ChevronRight className="w-5 h-5 text-[#1A1204] stroke-[2.75]" />
                        </div>
                    </button>

                    {/* Cargar Partida */}
                    <button
                        type="button"
                        onClick={onLoadGameScreen}
                        disabled={isCheckingSaves || !hasSaves}
                        className="apex-card w-full p-3.5 flex items-center justify-between group cursor-pointer hover:border-[var(--apex-brand)]/45 transition-all disabled:opacity-45 disabled:cursor-not-allowed active:scale-[0.99]"
                    >
                        <div className="flex items-center gap-3.5 text-left">
                            <div className="w-10 h-10 rounded-xl bg-[var(--apex-brand)]/15 border border-[var(--apex-brand)]/30 flex items-center justify-center shrink-0">
                                {isCheckingSaves ? (
                                    <LoadingSpinner />
                                ) : (
                                    <FolderOpen className="w-5 h-5 text-[var(--apex-brand)]" />
                                )}
                            </div>
                            <div>
                                <div className="font-display text-base font-extrabold tracking-wide uppercase italic text-white leading-none mb-0.5">
                                    Cargar Partida
                                </div>
                                <div className="text-[11px] font-medium text-[var(--apex-text-secondary)] leading-tight">
                                    {isCheckingSaves ? 'Verificando partidas...' : hasSaves ? 'Continúa tu carrera guardada' : 'No hay partidas guardadas'}
                                </div>
                            </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[var(--apex-text-muted)] group-hover:text-[var(--apex-brand)] group-hover:translate-x-1 transition-all shrink-0" />
                    </button>

                    {/* Packs y Logos Reales */}
                    <button
                        type="button"
                        onClick={() => setCurrentView('PACKS')}
                        className="apex-card w-full p-3.5 flex items-center justify-between group cursor-pointer hover:border-[var(--apex-gold)]/50 transition-all active:scale-[0.99]"
                    >
                        <div className="flex items-center gap-3.5 text-left">
                            <div className="w-10 h-10 rounded-xl bg-[var(--apex-gold)]/15 border border-[var(--apex-gold)]/30 flex items-center justify-center shrink-0">
                                <ShieldCheck className="w-5 h-5 text-[var(--apex-gold)]" />
                            </div>
                            <div>
                                <div className="font-display text-base font-extrabold tracking-wide uppercase italic text-white flex items-center gap-2 leading-none mb-0.5">
                                    <span>Packs y Logos Reales</span>
                                    <span className="apex-chip apex-chip-premium !py-0 !px-1.5 !text-[8px]">
                                        Comunidad
                                    </span>
                                </div>
                                <div className="text-[11px] font-medium text-[var(--apex-text-secondary)] leading-tight">
                                    Escudos oficiales, copas y fotos de jugadores
                                </div>
                            </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[var(--apex-gold)] group-hover:translate-x-1 transition-transform shrink-0" />
                    </button>

                    {/* Salón de la Fama */}
                    <button
                        type="button"
                        onClick={() => setModal('leaderboard')}
                        className="apex-card w-full p-3.5 flex items-center justify-between group cursor-pointer hover:border-[var(--apex-gold)]/50 transition-all active:scale-[0.99]"
                    >
                        <div className="flex items-center gap-3.5 text-left">
                            <div className="w-10 h-10 rounded-xl bg-[var(--apex-gold)]/15 border border-[var(--apex-gold)]/30 flex items-center justify-center shrink-0">
                                <Trophy className="w-5 h-5 text-[var(--apex-gold-light)]" />
                            </div>
                            <div>
                                <div className="font-display text-base font-extrabold tracking-wide uppercase italic text-premium-gradient leading-none mb-0.5">
                                    Salón de la Fama
                                </div>
                                <div className="text-[11px] font-medium text-[var(--apex-text-secondary)] leading-tight">
                                    Ranking mundial de presidentes
                                </div>
                            </div>
                        </div>
                        <ChevronRight className="w-5 h-5 text-[var(--apex-gold)] group-hover:translate-x-1 transition-transform shrink-0" />
                    </button>

                    {/* Quick Secondary Row (Ajustes + Logros) */}
                    <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                        <button
                            type="button"
                            onClick={() => setModal('about')}
                            className="apex-card p-3 hover:border-white/30 transition-all flex items-center justify-center gap-2 group cursor-pointer active:scale-[0.98]"
                        >
                            <Settings className="w-4 h-4 text-[var(--apex-text-secondary)] group-hover:text-white transition-colors" />
                            <span className="font-display text-sm font-extrabold uppercase tracking-wider text-slate-200 group-hover:text-white">
                                Ajustes
                            </span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setModal('achievements')}
                            className="apex-card p-3 hover:border-[var(--apex-brand)]/40 transition-all flex items-center justify-center gap-2 group cursor-pointer active:scale-[0.98]"
                        >
                            <Award className="w-4 h-4 text-[var(--apex-brand)]" />
                            <span className="font-display text-sm font-extrabold uppercase tracking-wider text-slate-200 group-hover:text-[var(--apex-brand)] transition-colors">
                                Logros
                            </span>
                        </button>
                    </div>
                </motion.div>

                {/* Footer */}
                <div className="flex items-center justify-center gap-3 pt-2 text-[var(--apex-text-muted)] text-[10px] font-bold uppercase tracking-widest">
                    <span>Apex AI</span>
                    <span>•</span>
                    <span>v1.0.0</span>
                </div>
            </div>
        </div>
    );
};
