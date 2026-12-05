import React, { useState, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
    ArrowLeft,
    ArrowRight,
    Check,
    Flame,
    Mic,
    Radio,
    Shield,
    Sparkles,
    TrendingDown,
    TrendingUp,
    Users,
    Vote,
    AlertTriangle,
} from 'lucide-react';
import { Team, PlayerProfile } from '../../types';
import { LoadingSpinner } from '../icons';
import { TeamLogo } from '../../data/teams/helpers';
import type { ElectionResponse } from '../../services/gameLogic';
import {
    analyzeClubElectorate,
    createInitialDebateState,
    selectDebateQuestions,
    applyDebateAnswer,
    finalizeDebate,
    DebateOption,
    DebateAnswerOutcome,
    ReactionType,
} from '../../services/electionDebate';

interface ElectionPitchProps {
    team: Team;
    player: PlayerProfile;
    onSubmitPitch: (result: ElectionResponse) => void;
    onBack: () => void;
    isLoading?: boolean;
}

const REACTION_META: Record<ReactionType, { label: string; badgeClass: string; borderClass: string }> = {
    golpe: {
        label: 'Golpe de Efecto',
        badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
        borderClass: 'border-emerald-500/35 bg-emerald-950/25',
    },
    aplauso: {
        label: 'Buena Recepción',
        badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/40',
        borderClass: 'border-amber-500/30 bg-amber-950/20',
    },
    equilibrio: {
        label: 'Postura Medida',
        badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/40',
        borderClass: 'border-sky-500/30 bg-sky-950/20',
    },
    tibieza: {
        label: 'Discurso Tibio',
        badgeClass: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
        borderClass: 'border-rose-500/35 bg-rose-950/25',
    },
    contradiccion: {
        label: 'Contradicción',
        badgeClass: 'bg-rose-500/20 text-rose-300 border-rose-500/50',
        borderClass: 'border-rose-500/40 bg-rose-950/30',
    },
    polemica: {
        label: 'Polémica en Estudio',
        badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/40',
        borderClass: 'border-orange-500/35 bg-orange-950/25',
    },
};

export const ElectionPitch: React.FC<ElectionPitchProps> = ({ team, player, onSubmitPitch, onBack }) => {
    const profile = useMemo(() => analyzeClubElectorate(team), [team]);
    const questions = useMemo(() => selectDebateQuestions(team, profile), [team, profile]);

    const [phase, setPhase] = useState<'briefing' | 'debate' | 'counting'>('briefing');
    const [debateState, setDebateState] = useState(() => createInitialDebateState(team, player, profile));
    const [currentIndex, setCurrentIndex] = useState(0);
    const [pickedOption, setPickedOption] = useState<DebateOption | null>(null);
    const [lastOutcome, setLastOutcome] = useState<DebateAnswerOutcome | null>(null);
    const submittedRef = useRef(false);

    const currentQuestion = questions[currentIndex];
    const isLastQuestion = currentIndex >= questions.length - 1;

    const handleSelectOption = (option: DebateOption) => {
        if (pickedOption || !currentQuestion) return;
        const outcome = applyDebateAnswer(debateState, currentQuestion, option, profile);
        setPickedOption(option);
        setLastOutcome(outcome);
        setDebateState(outcome.nextState);
    };

    const handleNextStep = () => {
        if (!pickedOption) return;

        if (!isLastQuestion) {
            setCurrentIndex(prev => prev + 1);
            setPickedOption(null);
            setLastOutcome(null);
            return;
        }

        if (!submittedRef.current) {
            submittedRef.current = true;
            setPhase('counting');
            const finalResult = finalizeDebate(debateState, team, profile);
            setTimeout(() => {
                onSubmitPitch(finalResult);
            }, 1200);
        }
    };

    // ── PHASE 1: PRE-DEBATE ELECTORAL BRIEFING ──
    if (phase === 'briefing') {
        return (
            <div className="min-h-screen w-full bg-[#080C14] text-white relative overflow-y-auto flex flex-col">
                <div
                    className="fixed inset-0 bg-cover bg-center pointer-events-none"
                    style={{ backgroundImage: 'url("/assets/bg/election.webp")', filter: 'brightness(0.35) saturate(0.85)' }}
                />
                <div className="fixed inset-0 bg-gradient-to-b from-[#080C14]/85 via-[#080C14]/75 to-[#080C14] pointer-events-none" />

                <div className="relative z-10 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 flex-1 flex flex-col justify-between gap-6">
                    {/* Top Bar */}
                    <div className="flex items-center justify-between">
                        <button
                            type="button"
                            onClick={onBack}
                            className="h-9 px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            <span>Cambiar Club</span>
                        </button>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-rose-500/15 border border-rose-500/35 text-rose-300 text-[10px] font-black uppercase tracking-widest">
                            <Radio className="w-3 h-3 animate-pulse" />
                            Debate Televisivo
                        </span>
                    </div>

                    {/* Club Identity Header */}
                    <div className="text-center space-y-2.5">
                        <div className="w-20 h-20 mx-auto p-2 rounded-3xl bg-white/[0.04] border border-white/10 shadow-2xl flex items-center justify-center">
                            <TeamLogo team={team} className="w-full h-full object-contain drop-shadow" />
                        </div>
                        <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--apex-gold)]/15 border border-[var(--apex-gold)]/35 text-[var(--apex-gold)] text-[10px] font-black uppercase tracking-widest">
                            <Vote className="w-3.5 h-3.5" />
                            Elecciones Presidenciales · {profile.label}
                        </div>
                        <h1 className="font-display text-2xl sm:text-4xl font-black uppercase tracking-tight text-white">
                            {team.name}
                        </h1>
                        <p className="text-xs sm:text-sm text-slate-300 max-w-2xl mx-auto leading-relaxed">
                            {profile.subtitle}
                        </p>
                    </div>

                    {/* Two-Column Strategic Briefing */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {/* Clima Electoral */}
                        <div className="apex-card p-5 space-y-3.5">
                            <div className="flex items-center gap-2 text-[var(--apex-gold)]">
                                <Sparkles className="w-4 h-4" />
                                <h2 className="text-xs font-black uppercase tracking-widest">Clima del Padrón</h2>
                            </div>
                            <ul className="space-y-2 text-xs text-slate-200">
                                {profile.voterPriorities.map((item, idx) => (
                                    <li key={idx} className="flex items-start gap-2">
                                        <span className="w-1.5 h-1.5 rounded-full bg-[var(--apex-gold)] mt-1.5 shrink-0" />
                                        <span>{item}</span>
                                    </li>
                                ))}
                            </ul>
                            <div className="pt-2 border-t border-white/10 grid grid-cols-2 gap-2 text-[11px]">
                                <div className="rounded-xl bg-white/[0.03] border border-white/5 p-2.5">
                                    <span className="text-[9px] uppercase font-bold text-slate-400 block">Referente</span>
                                    <span className="font-bold text-white truncate block">{profile.starPlayerName}</span>
                                </div>
                                <div className="rounded-xl bg-white/[0.03] border border-white/5 p-2.5">
                                    <span className="text-[9px] uppercase font-bold text-slate-400 block">Joya Cantera</span>
                                    <span className="font-bold text-emerald-300 truncate block">{profile.youthProspectName}</span>
                                </div>
                            </div>
                        </div>

                        {/* Listas Opositoras */}
                        <div className="apex-card p-5 space-y-3.5">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2 text-rose-400">
                                    <Users className="w-4 h-4" />
                                    <h2 className="text-xs font-black uppercase tracking-widest">Tus Rivales en las Urnas</h2>
                                </div>
                                <span className="text-[10px] font-bold text-slate-400">6 Preguntas</span>
                            </div>

                            <div className="space-y-2.5">
                                {debateState.rivals.map((rival) => (
                                    <div key={rival.id} className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: rival.color }} />
                                                <span className="text-xs font-black text-white truncate">{rival.name}</span>
                                            </div>
                                            <span className="text-[10px] font-black px-2 py-0.5 rounded-md bg-white/5 text-slate-300 shrink-0">
                                                {rival.votes}% base
                                            </span>
                                        </div>
                                        <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                            {rival.listName} · {rival.stanceLabel}
                                        </p>
                                        <p className="text-[11px] text-slate-300 leading-snug">{rival.pitch}</p>
                                    </div>
                                ))}
                            </div>

                            <p className="text-[11px] text-amber-200/90 bg-amber-500/10 border border-amber-500/20 rounded-xl px-3 py-2">
                                <strong>Clave:</strong> Sostén una línea coherente acorde al club. Repetir respuestas evasivas hará que la prensa te castigue por tibieza.
                            </p>
                        </div>
                    </div>

                    {/* Start CTA */}
                    <div className="pt-1">
                        <button
                            type="button"
                            onClick={() => setPhase('debate')}
                            className="apex-btn-gold apex-shine w-full py-4 text-xs sm:text-sm font-black uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <Mic className="w-4 h-4" />
                            <span>Entrar al Estudio y Comenzar Debate</span>
                            <ArrowRight className="w-4 h-4" />
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    // ── PHASE 3: BALLOT COUNTING ──
    if (phase === 'counting' || !currentQuestion) {
        return (
            <div className="min-h-screen bg-[#080C14] flex flex-col items-center justify-center px-6 text-center">
                <motion.div
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="apex-card p-8 max-w-md w-full flex flex-col items-center gap-4"
                >
                    <div className="w-16 h-16 rounded-2xl bg-[var(--apex-gold)]/15 border border-[var(--apex-gold)]/40 flex items-center justify-center text-[var(--apex-gold)]">
                        <Vote className="w-8 h-8 animate-pulse" />
                    </div>
                    <h2 className="font-display text-2xl font-black uppercase tracking-tight text-white">
                        Cierre de Urnas
                    </h2>
                    <p className="text-xs text-slate-300">
                        Distribuyendo voto indeciso y escrutando las mesas de <strong className="text-white">{team.name}</strong>...
                    </p>
                    <LoadingSpinner />
                </motion.div>
            </div>
        );
    }

    const reactionStyle = lastOutcome ? REACTION_META[lastOutcome.reactionType] : null;
    const r0 = debateState.rivals[0];
    const r1 = debateState.rivals[1];

    // ── PHASE 2: LIVE PRESS DEBATE ──
    return (
        <div className="min-h-screen w-full bg-[#080C14] text-white relative overflow-y-auto flex flex-col">
            <div
                className="fixed inset-0 bg-cover bg-center pointer-events-none"
                style={{ backgroundImage: 'url("/assets/bg/election.webp")', filter: 'brightness(0.28) saturate(0.75)' }}
            />
            <div className="fixed inset-0 bg-gradient-to-b from-[#080C14]/90 via-[#080C14]/80 to-[#080C14] pointer-events-none" />

            <div className="relative z-10 w-full max-w-3xl mx-auto px-4 sm:px-6 py-4 sm:py-6 flex-1 flex flex-col gap-4">
                {/* Studio Header */}
                <header className="flex items-center justify-between gap-3 pb-3 border-b border-white/10">
                    <button
                        type="button"
                        onClick={onBack}
                        aria-label="Salir del debate"
                        className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors cursor-pointer shrink-0"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>

                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 shrink-0">
                            <TeamLogo team={team} className="w-full h-full object-contain" />
                        </div>
                        <div className="min-w-0">
                            <p className="text-xs sm:text-sm font-black text-white uppercase truncate leading-tight">
                                {team.name}
                            </p>
                            <p className="text-[10px] font-bold uppercase tracking-wider text-[var(--apex-gold)]">
                                Pregunta {currentIndex + 1} de {questions.length}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-500/15 border border-rose-500/35 shrink-0">
                        <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
                        <span className="text-[10px] font-black uppercase tracking-wider text-rose-300">EN VIVO</span>
                    </div>
                </header>

                {/* Progress Stepper */}
                <div className="flex gap-1.5" aria-label={`Progreso: pregunta ${currentIndex + 1} de ${questions.length}`}>
                    {questions.map((q, idx) => (
                        <div
                            key={q.id}
                            className={`h-1.5 flex-1 rounded-full transition-colors ${
                                idx < currentIndex
                                    ? 'bg-emerald-400'
                                    : idx === currentIndex
                                    ? 'bg-[var(--apex-gold)]'
                                    : 'bg-white/10'
                            }`}
                        />
                    ))}
                </div>

                {/* Live 100% Stacked Poll Card */}
                <div className="apex-card p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                                Sondeo en Vivo (100% Padrón)
                            </span>
                            {debateState.coherenceAwarded && (
                                <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[9px] font-black uppercase">
                                    Proyecto Coherente
                                </span>
                            )}
                            {debateState.evasiveCount >= 2 && (
                                <span className="px-2 py-0.5 rounded-full bg-rose-500/15 border border-rose-500/30 text-rose-300 text-[9px] font-black uppercase">
                                    Alerta Tibieza
                                </span>
                            )}
                        </div>
                        <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-300">
                            <Shield className="w-3.5 h-3.5 text-[var(--apex-gold)]" />
                            <span>Credibilidad:</span>
                            <strong className={debateState.credibility >= 60 ? 'text-emerald-400' : debateState.credibility <= 35 ? 'text-rose-400' : 'text-[var(--apex-gold)]'}>
                                {debateState.credibility}/100
                            </strong>
                        </div>
                    </div>

                    {/* Exact 100% Bar */}
                    <div className="flex h-7 rounded-xl overflow-hidden bg-slate-900 border border-white/10">
                        <div
                            className="h-full flex items-center justify-center transition-all duration-700 bg-gradient-to-r from-amber-500 to-[var(--apex-gold)] text-slate-950 font-black text-[11px]"
                            style={{ width: `${debateState.playerVotes}%` }}
                            title={`${player.name}: ${debateState.playerVotes}%`}
                        >
                            {debateState.playerVotes >= 10 && `${debateState.playerVotes}%`}
                        </div>
                        <div
                            className="h-full flex items-center justify-center transition-all duration-700 text-white font-black text-[10px]"
                            style={{ width: `${r0.votes}%`, backgroundColor: r0.color }}
                            title={`${r0.name}: ${r0.votes}%`}
                        >
                            {r0.votes >= 10 && `${r0.votes}%`}
                        </div>
                        <div
                            className="h-full flex items-center justify-center transition-all duration-700 text-slate-950 font-black text-[10px]"
                            style={{ width: `${r1.votes}%`, backgroundColor: r1.color }}
                            title={`${r1.name}: ${r1.votes}%`}
                        >
                            {r1.votes >= 10 && `${r1.votes}%`}
                        </div>
                        {debateState.undecided > 0 && (
                            <div
                                className="h-full flex items-center justify-center transition-all duration-700 bg-slate-700/80 text-slate-200 font-bold text-[10px]"
                                style={{ width: `${debateState.undecided}%` }}
                                title={`Indecisos: ${debateState.undecided}%`}
                            >
                                {debateState.undecided >= 9 && `${debateState.undecided}%`}
                            </div>
                        )}
                    </div>

                    {/* Legend */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full bg-[var(--apex-gold)] shrink-0" />
                            <span className="font-black text-white truncate">{player.name}</span>
                            <span className="text-[var(--apex-gold)] font-black ml-auto">{debateState.playerVotes}%</span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r0.color }} />
                            <span className="text-slate-300 truncate">{r0.name.split(' ')[0]}</span>
                            <span className="text-slate-200 font-bold ml-auto">{r0.votes}%</span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: r1.color }} />
                            <span className="text-slate-300 truncate">{r1.name.split(' ')[0]}</span>
                            <span className="text-slate-200 font-bold ml-auto">{r1.votes}%</span>
                        </div>
                        <div className="flex items-center gap-1.5 min-w-0">
                            <span className="w-2.5 h-2.5 rounded-full bg-slate-500 shrink-0" />
                            <span className="text-slate-400 truncate">Indecisos</span>
                            <span className="text-slate-300 font-bold ml-auto">{debateState.undecided}%</span>
                        </div>
                    </div>
                </div>

                {/* Press Question & Options */}
                <AnimatePresence mode="wait">
                    <motion.div
                        key={currentQuestion.id}
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -12 }}
                        transition={{ duration: 0.2 }}
                        className="space-y-3 flex-1 flex flex-col"
                    >
                        <div className="apex-card p-5 space-y-2.5 border-[var(--apex-gold)]/20">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1.5 text-[10px] font-black uppercase tracking-widest text-[var(--apex-gold)]">
                                    <Mic className="w-3.5 h-3.5" />
                                    {currentQuestion.journalistOutlet}
                                </span>
                                <span className="apex-chip text-[10px]">
                                    {currentQuestion.categoryLabel}
                                </span>
                            </div>
                            <h3 className="text-base sm:text-lg font-extrabold text-white leading-snug">
                                "{currentQuestion.question}"
                            </h3>
                            <p className="text-[11px] text-slate-400">
                                {currentQuestion.contextNote}
                            </p>
                        </div>

                        <div className="space-y-2.5">
                            {currentQuestion.options.map((opt) => {
                                const isChosen = pickedOption?.id === opt.id;
                                const isOther = Boolean(pickedOption && !isChosen);

                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => handleSelectOption(opt)}
                                        disabled={Boolean(pickedOption)}
                                        className={`w-full text-left flex items-center gap-3.5 p-4 rounded-2xl border transition-all duration-200 ${
                                            isChosen
                                                ? 'bg-[var(--apex-gold)]/12 border-[var(--apex-gold)] shadow-[0_0_20px_rgba(245,200,76,0.12)]'
                                                : isOther
                                                ? 'bg-slate-900/40 border-white/5 opacity-40 cursor-default'
                                                : 'bg-slate-900/75 border-white/10 hover:border-[var(--apex-gold)]/50 hover:bg-slate-900 cursor-pointer active:scale-[0.99]'
                                        }`}
                                    >
                                        <span className={`w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 border ${
                                            isChosen
                                                ? 'bg-[var(--apex-gold)]/20 border-[var(--apex-gold)]/60'
                                                : 'bg-white/[0.04] border-white/10'
                                        }`}>
                                            {opt.icon}
                                        </span>
                                        <span className={`text-xs sm:text-sm font-semibold flex-1 leading-snug ${isChosen ? 'text-white' : 'text-slate-200'}`}>
                                            {opt.text}
                                        </span>
                                        {isChosen && (
                                            <span className="w-6 h-6 rounded-full bg-[var(--apex-gold)] text-slate-950 flex items-center justify-center shrink-0">
                                                <Check className="w-3.5 h-3.5 stroke-[3]" />
                                            </span>
                                        )}
                                    </button>
                                );
                            })}
                        </div>

                        {/* Live Press Reaction + Next Button */}
                        {lastOutcome && reactionStyle && (
                            <motion.div
                                initial={{ opacity: 0, y: 8 }}
                                animate={{ opacity: 1, y: 0 }}
                                className={`rounded-2xl border p-4 space-y-3 ${reactionStyle.borderClass}`}
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <span className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider border ${reactionStyle.badgeClass}`}>
                                            {reactionStyle.label}
                                        </span>
                                        <span className={`inline-flex items-center gap-1 text-xs font-black ${
                                            lastOutcome.voteDelta > 0
                                                ? 'text-emerald-400'
                                                : lastOutcome.voteDelta < 0
                                                ? 'text-rose-400'
                                                : 'text-slate-300'
                                        }`}>
                                            {lastOutcome.voteDelta > 0 ? (
                                                <TrendingUp className="w-3.5 h-3.5" />
                                            ) : lastOutcome.voteDelta < 0 ? (
                                                <TrendingDown className="w-3.5 h-3.5" />
                                            ) : (
                                                <AlertTriangle className="w-3.5 h-3.5" />
                                            )}
                                            {lastOutcome.voteDelta > 0 ? `+${lastOutcome.voteDelta}%` : `${lastOutcome.voteDelta}%`} intención de voto
                                        </span>
                                    </div>
                                    <span className="text-[10px] font-bold uppercase tracking-widest text-amber-300 flex items-center gap-1">
                                        <Flame className="w-3 h-3" />
                                        ÚLTIMO MOMENTO
                                    </span>
                                </div>

                                <div>
                                    <p className="text-xs sm:text-sm font-black text-white">{lastOutcome.headline}</p>
                                    <p className="text-[11px] text-slate-300 mt-0.5">{lastOutcome.reactionDetail}</p>
                                </div>

                                <button
                                    type="button"
                                    onClick={handleNextStep}
                                    className="apex-btn-gold w-full py-3 text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    <span>{isLastQuestion ? 'Cerrar Urnas y Ver Escrutinio' : 'Siguiente Pregunta'}</span>
                                    <ArrowRight className="w-4 h-4" />
                                </button>
                            </motion.div>
                        )}
                    </motion.div>
                </AnimatePresence>
            </div>
        </div>
    );
};
