import React, { useState, useEffect, Suspense } from 'react';
import { LoadingSpinner } from '../icons';
import { getSavedGames } from '../../services/db';
import { supabase } from '../../services/supabase';

import { UserBadge } from '../auth/UserBadge';
import { useAuth } from '../../contexts/AuthContext';
import { motion } from 'framer-motion';
import { GameMode, PlayerProfile } from '../../types';
import { getPresidentLevelInfo } from '../../services/presidentialProgression';
import { formatCurrencyShort } from '../../utils';
import { BottomSheet } from '../screens/transfers/TransferUI';
import {
    Play,
    FolderOpen,
    ShieldCheck,
    Trophy,
    Settings,
    Award,
    ChevronRight,
    User,
    Pencil,
    Shield,
    Sparkles
} from 'lucide-react';

const AuthModal = React.lazy(() => import('../auth/AuthModal').then(m => ({ default: m.AuthModal })));
const AchievementsModal = React.lazy(() => import('./AchievementsModal').then(m => ({ default: m.AchievementsModal })));
const StartSettingsModal = React.lazy(() => import('./StartSettingsModal').then(m => ({ default: m.StartSettingsModal })));
const LeaderboardModal = React.lazy(() => import('../leaderboard/LeaderboardModal').then(m => ({ default: m.LeaderboardModal })));
const CommunityPacksSection = React.lazy(() => import('../screens/settings/CommunityPacksSection').then(m => ({ default: m.CommunityPacksSection })));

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
                {modal === 'legacy' && officialProfile && levelInfo && (
                    <BottomSheet
                        open
                        onClose={() => setModal(null)}
                        size="lg"
                        title={`Legado de ${officialProfile.name}`}
                    >
                        <div className="space-y-4">
                            <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-white/[0.03] border border-white/10">
                                <div className="w-14 h-14 rounded-full border-2 border-[var(--apex-gold)] bg-black/50 overflow-hidden flex items-center justify-center shrink-0">
                                    {officialProfile.photo ? (
                                        <img src={officialProfile.photo} alt={officialProfile.name} className="w-full h-full object-cover" />
                                    ) : (
                                        <User className="w-7 h-7 text-[var(--apex-gold)]" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <span className="text-sm font-black text-white truncate">{officialProfile.name}</span>
                                        <span className="text-xs font-black text-[var(--apex-gold)] bg-amber-500/15 px-2 py-0.5 rounded-full border border-amber-500/30">
                                            Nv. {levelInfo.level}
                                        </span>
                                    </div>
                                    <p className="text-xs text-slate-300">{levelInfo.title} · {levelInfo.currentXp} XP</p>
                                    <p className="text-xs text-slate-400">{officialProfile.nationality || 'Argentina'} · Estilo {officialProfile.style || 'Equilibrado'}</p>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Partidos (PJ)</span>
                                    <span className="text-base font-black text-white tabular-nums">{officialProfile.totalMatches || 0}</span>
                                    <span className="text-xs text-slate-300 block">
                                        {officialProfile.careerWins || 0}G · {officialProfile.careerDraws || 0}E · {officialProfile.careerLosses || 0}P
                                    </span>
                                </div>
                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">% Victorias</span>
                                    <span className="text-base font-black text-emerald-300 tabular-nums">
                                        {(officialProfile.totalMatches || 0) > 0
                                            ? `${Math.round(((officialProfile.careerWins || 0) / (officialProfile.totalMatches || 1)) * 100)}%`
                                            : '0%'}
                                    </span>
                                </div>
                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Mandatos / Clubes</span>
                                    <span className="text-base font-black text-white tabular-nums">
                                        {officialProfile.mandatesCompleted || 0} / {officialProfile.clubsManaged?.length || 0}
                                    </span>
                                </div>
                                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                                    <span className="text-xs text-slate-400 block">Mayor Patrimonio</span>
                                    <span className="text-base font-black text-[var(--apex-gold)] tabular-nums">
                                        {formatCurrencyShort(officialProfile.peakNetWorth || 0)}
                                    </span>
                                </div>
                            </div>

                            <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
                                <span className="text-xs font-black uppercase tracking-wider text-slate-200 block">
                                    Palmarés Global por Jerarquía ({officialProfile.trophiesTotal || 0} títulos)
                                </span>
                                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                                    <div className="p-2 rounded-lg bg-black/30 border border-white/5">
                                        <span className="text-slate-400 block">Mundiales</span>
                                        <strong className="text-amber-300 text-sm">{officialProfile.worldTitles || 0}</strong>
                                    </div>
                                    <div className="p-2 rounded-lg bg-black/30 border border-white/5">
                                        <span className="text-slate-400 block">Cont. (Lib/UCL)</span>
                                        <strong className="text-amber-300 text-sm">{officialProfile.continentalTitles || 0}</strong>
                                    </div>
                                    <div className="p-2 rounded-lg bg-black/30 border border-white/5">
                                        <span className="text-slate-400 block">Ligas 1.ª</span>
                                        <strong className="text-white text-sm">{officialProfile.leagueTitles || 0}</strong>
                                    </div>
                                    <div className="p-2 rounded-lg bg-black/30 border border-white/5">
                                        <span className="text-slate-400 block">Copas Nac.</span>
                                        <strong className="text-white text-sm">{officialProfile.cupTitles || 0}</strong>
                                    </div>
                                    <div className="p-2 rounded-lg bg-black/30 border border-white/5">
                                        <span className="text-slate-400 block">Ascensos</span>
                                        <strong className="text-emerald-300 text-sm">{officialProfile.promotions || 0}</strong>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </BottomSheet>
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
                                <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center shrink-0">
                                    <Shield className="w-5 h-5 text-amber-300" />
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
                                <div className="w-10 h-10 rounded-xl bg-sky-500/15 border border-sky-400/30 flex items-center justify-center shrink-0">
                                    <Sparkles className="w-5 h-5 text-sky-300" />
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
                    className="flex-1 flex flex-col items-center justify-center text-center py-4"
                >
                    <div className="relative flex items-center justify-center mb-3">
                        <div
                            aria-hidden
                            className="absolute w-56 h-32 rounded-full blur-2xl opacity-50"
                            style={{ background: 'radial-gradient(closest-side, rgba(255,201,64,0.35), rgba(45,212,255,0.2), transparent)' }}
                        />
                        <img
                            src="/assets/logo.webp"
                            alt="Apex AI — Football Club President"
                            width={256}
                            height={140}
                            fetchPriority="high"
                            className="relative w-56 sm:w-64 h-auto object-contain drop-shadow-[0_12px_28px_rgba(0,0,0,0.85)]"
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
                    {/* Tarjeta Presidencial Oficial de Cuenta */}
                    {officialProfile && levelInfo ? (
                        <div className="apex-card p-3.5 rounded-2xl border border-amber-500/30 bg-gradient-to-r from-[#121829]/95 to-[#0B101B]/95 flex items-center justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0 flex-1">
                                <div className="w-12 h-12 rounded-full border-2 border-[var(--apex-gold)] bg-black/50 overflow-hidden flex items-center justify-center shrink-0">
                                    {officialProfile.photo ? (
                                        <img src={officialProfile.photo} alt={officialProfile.name} className="w-full h-full object-cover" />
                                    ) : (
                                        <User className="w-6 h-6 text-[var(--apex-gold)]" />
                                    )}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-black text-white truncate">{officialProfile.name}</span>
                                        <span className="text-xs font-black text-[var(--apex-gold)] bg-amber-500/15 px-2 py-0.5 rounded-full border border-amber-500/30 shrink-0">
                                            Nv. {levelInfo.level}
                                        </span>
                                    </div>
                                    <div className="text-xs text-slate-300 truncate">
                                        {levelInfo.title} · {officialProfile.trophiesTotal || 0} títulos · {officialProfile.style || 'Equilibrado'}
                                    </div>
                                    <div className="mt-1.5 flex items-center gap-2">
                                        <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                                            <div
                                                className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 rounded-full transition-all"
                                                style={{ width: `${levelInfo.progress}%` }}
                                            />
                                        </div>
                                        <span className="text-xs font-bold text-slate-300 tabular-nums shrink-0">
                                            {levelInfo.currentXp} XP
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setModal('legacy')}
                                    title="Ver Legado Presidencial"
                                    className="px-2.5 py-2 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/30 text-xs font-bold text-amber-200 cursor-pointer"
                                >
                                    Legado
                                </button>
                                <button
                                    type="button"
                                    onClick={onEditProfile}
                                    title="Editar Perfil Presidencial"
                                    className="px-2.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 inline-flex items-center gap-1 cursor-pointer"
                                >
                                    <Pencil className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">Editar</span>
                                </button>
                            </div>
                        </div>
                    ) : (
                        <button
                            type="button"
                            onClick={onOpenProfileSetup}
                            className="apex-card w-full p-3.5 rounded-2xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/15 flex items-center justify-between gap-3 cursor-pointer"
                        >
                            <div className="flex items-center gap-3 text-left">
                                <div className="w-10 h-10 rounded-xl bg-amber-500/20 flex items-center justify-center shrink-0">
                                    <User className="w-5 h-5 text-[var(--apex-gold)]" />
                                </div>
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
