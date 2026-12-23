import React, { useState, useMemo } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { GameState, ElectoralPromise, Team, PresidentialSalaryRegime } from '../../types';
import { GameAction } from '../../state/reducer';
import { formatCurrency, formatCurrencyShort } from '../../utils';
import { TeamLogo } from '../../data/teams/helpers';
import { calculatePresidentialScore, submitPresidentialScore } from '../../services/leaderboard';
import { computeCanonicalCareerSummary } from '../../services/careerAnalytics';
import { getDynastyExpectationPenalty } from '../../services/political';
import {
    generateAssemblyQuestions,
    AssemblyOption,
    buildOppositionCandidate,
    calculateMandateElectionProjection,
} from '../../services/electionDebate';
import { buildMandatePromises } from '../gameflow/PromiseSelection';
import { WorldPresidencyMarketModal, ClubAssumptionOptions } from '../gameflow/WorldPresidencyMarketModal';
import {
    applyCareerReputationExitPenalty,
    getExitReputationDelta,
    getInitialCareerReputation,
} from '../../services/careerReputationEngine';
import {
    INITIAL_PERSONAL_WEALTH,
    buildPresidentialContract,
    getCampaignBoostCost,
    getContractRegimeOptions,
} from '../../services/presidentialContractEngine';
import {
    CheckCircle2,
    X,
    RotateCcw,
    Globe,
    ArrowRight,
    Check,
    Building2,
    LogOut,
    Megaphone
} from 'lucide-react';

interface ElectionScreenProps {
    gameState: GameState;
    dispatch: React.Dispatch<GameAction>;
    onElectionComplete: () => void;
    onClose?: () => void;
    onQuitToMenu?: () => void;
    onNewGame?: () => void;
}

type ElectionPhase = 'REVIEW' | 'ASSEMBLY' | 'VOTING' | 'VICTORY' | 'DEFEAT';

export const ElectionScreen: React.FC<ElectionScreenProps> = ({
    gameState,
    dispatch,
    onElectionComplete,
    onClose,
    onQuitToMenu,
    onNewGame
}) => {
    const [phase, setPhase] = useState<ElectionPhase>('REVIEW');
    const [showWorldMarket, setShowWorldMarket] = useState(false);
    const [marketOrigin, setMarketOrigin] = useState<'CLOSE_CYCLE' | 'DEFEAT'>('CLOSE_CYCLE');
    const [useCampaignBoost, setUseCampaignBoost] = useState(false);
    const [selectedRenewalRegime, setSelectedRenewalRegime] = useState<PresidentialSalaryRegime>(
        gameState.presidentialContract?.regime || 'STANDARD'
    );
    const [countedVotes, setCountedVotes] = useState(0);
    const [finalVoteShare, setFinalVoteShare] = useState(50);
    const [isSubmittingScore, setIsSubmittingScore] = useState(false);
    const [scoreSubmitted, setScoreSubmitted] = useState(false);
    const [scoreError, setScoreError] = useState<string | null>(null);

    // Assembly debate state (3 targeted questions based on 4-year mandate record)
    const assemblyQuestions = useMemo(() => generateAssemblyQuestions(gameState), [gameState]);
    const [assemblyIdx, setAssemblyIdx] = useState(0);
    const [assemblyDelta, setAssemblyDelta] = useState(0);
    const [pickedAssemblyOpt, setPickedAssemblyOpt] = useState<AssemblyOption | null>(null);

    // Next-mandate promises on victory (context-aware against current stadium, balance & mandate count)
    const nextMandatePromisePool = useMemo(
        () =>
            buildMandatePromises(gameState.team, gameState.season, {
                stadium: gameState.stadium,
                balance: gameState.finances?.balance,
                totalMandates: (gameState.mandate?.totalMandates || 1) + 1,
                recentTrophiesCount: (gameState.team.trophyCabinet || []).length,
            }),
        [gameState.team, gameState.season, gameState.stadium, gameState.finances?.balance, gameState.mandate?.totalMandates]
    );
    const [selectedNextPromiseIds, setSelectedNextPromiseIds] = useState<string[]>(() =>
        nextMandatePromisePool.slice(0, 2).map(p => p.id)
    );

    const team = gameState.team;
    const mandate = gameState.mandate || {
        startYear: gameState.season - 4,
        currentYear: 4,
        totalMandates: 1,
        isElectionYear: true,
        nextElectionSeason: gameState.season
    };
    const canonicalSummary = useMemo(() => computeCanonicalCareerSummary(gameState), [gameState]);
    const managerName = gameState.playerProfile?.name || 'Presidente';
    const managerPhoto = gameState.playerProfile?.photo;
    const managerStyle = gameState.playerProfile?.style || 'Presidente';
    const managerInitials = managerName
        .split(' ')
        .filter(Boolean)
        .map(w => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'PR';
    const fanApproval = canonicalSummary.fanApprovalRating;
    const boardConfidence = canonicalSummary.boardConfidence;
    const balance = gameState.finances?.balance ?? 0;
    const clubValue = canonicalSummary.netWorth;

    // Filter trophies won in current 4-year mandate
    const mandateStartSeason = mandate.startYear || (gameState.season - 4);
    const trophiesInMandate = (team.trophyCabinet || []).filter(
        t => t.season !== undefined && t.season >= mandateStartSeason
    );
    const majorTrophiesCount = trophiesInMandate.filter(
        t => t.type === 'league' || /libertadores|champions|mundial|intercontinental/i.test(t.name)
    ).length;
    const minorTrophiesCount = Math.max(0, trophiesInMandate.length - majorTrophiesCount);

    // Electoral promises calculation
    const promises = gameState.electoralPromises || [];
    const fulfilledPromises = promises.filter(p => p.fulfilled).length;
    const totalPromises = promises.length;

    const opposition = useMemo(
        () =>
            buildOppositionCandidate({
                team,
                fanApproval,
                boardConfidence,
                balance,
                fulfilledPromises,
                totalPromises,
                trophiesInMandateCount: trophiesInMandate.length,
                totalMandates: mandate.totalMandates || 1,
            }),
        [team, fanApproval, boardConfidence, balance, fulfilledPromises, totalPromises, trophiesInMandate.length, mandate.totalMandates]
    );

    const personalWealth = gameState.personalWealth ?? INITIAL_PERSONAL_WEALTH;
    const campaignBoostCost = useMemo(() => getCampaignBoostCost(team), [team]);
    const canAffordCampaignBoost = personalWealth >= campaignBoostCost;
    const effectiveAssemblyDelta = assemblyDelta + (useCampaignBoost ? 8 : 0);

    const dynastyPressure = useMemo(() => getDynastyExpectationPenalty({ team }), [team]);
    const projection = calculateMandateElectionProjection({
        team,
        fanApproval,
        boardConfidence,
        balance,
        fulfilledPromises,
        totalPromises,
        majorTrophiesCount,
        minorTrophiesCount,
        totalMandates: mandate.totalMandates || 1,
        assemblyDelta: effectiveAssemblyDelta,
        dynastyPressure,
        oppositionStrengthBonus: opposition.oppositionStrengthBonus,
    });

    const baseCareerRep = gameState.careerReputation ?? getInitialCareerReputation(team);
    const inCrisisAtExit = (gameState.finances?.balance || 0) < 0 || boardConfidence < 45;
    const marketExitType = marketOrigin === 'DEFEAT' ? 'ELECTORAL_DEFEAT' : 'RESIGN_END';
    const effectiveMarketRep = applyCareerReputationExitPenalty(baseCareerRep, marketExitType, {
        inCrisis: inCrisisAtExit,
    });
    const marketRepDelta = getExitReputationDelta(marketExitType, {
        inCrisis: inCrisisAtExit,
    });

    const handleAssumeNewClub = (club: Team, options?: ClubAssumptionOptions) => {
        dispatch({
            type: 'SWITCH_CLUB',
            payload: {
                clubId: club.id,
                exitReason: marketOrigin === 'DEFEAT' ? 'DEFEATED' : 'RESIGNED',
                reputationDelta: marketRepDelta,
                salaryRegime: options?.salaryRegime,
                personalRescueAmount: options?.personalRescueAmount,
                personalWealthCost: options?.personalWealthCost,
            },
        });
        setShowWorldMarket(false);
        onElectionComplete();
        if (onClose) onClose();
    };

    const handlePickAssemblyOption = (opt: AssemblyOption) => {
        if (pickedAssemblyOpt) return;
        setPickedAssemblyOpt(opt);
        setAssemblyDelta(prev => prev + opt.voteDelta);
    };

    const handleNextAssemblyStep = () => {
        if (!pickedAssemblyOpt) return;
        if (assemblyIdx < assemblyQuestions.length - 1) {
            setAssemblyIdx(i => i + 1);
            setPickedAssemblyOpt(null);
        } else {
            handleStartVoting();
        }
    };

    const toggleNextPromise = (id: string) => {
        setSelectedNextPromiseIds(prev => {
            if (prev.includes(id)) return prev.filter(x => x !== id);
            if (prev.length >= 3) return prev;
            return [...prev, id];
        });
    };

    // Start ballot count simulation
    const handleStartVoting = () => {
        setPhase('VOTING');
        setCountedVotes(0);

        // Determine election outcome with small variance around projection
        const variance = (Math.random() * 10) - 5;
        const finalVote = Math.max(12, Math.min(98, Math.round(projection.projected + variance)));
        setFinalVoteShare(finalVote);

        // Animate counter over 1.6 seconds
        const startTime = performance.now();
        const duration = 1600;

        const animateCount = (currentTime: number) => {
            const elapsed = currentTime - startTime;
            const progress = Math.min(1, elapsed / duration);
            const easeOutProgress = 1 - Math.pow(1 - progress, 3);
            const current = Math.round(easeOutProgress * finalVote);
            setCountedVotes(current);

            if (progress < 1) {
                requestAnimationFrame(animateCount);
            } else {
                setTimeout(() => {
                    if (finalVote >= 50) {
                        setPhase('VICTORY');
                    } else {
                        setPhase('DEFEAT');
                    }
                }, 400);
            }
        };

        requestAnimationFrame(animateCount);
    };

    const renewalContractOptions = useMemo(
        () => getContractRegimeOptions(team, gameState.season),
        [team, gameState.season]
    );

    // Confirm victory and start new mandate
    const handleConfirmNewMandate = () => {
        const boostedApproval = Math.min(100, fanApproval + 10);
        const newPromises: ElectoralPromise[] = nextMandatePromisePool.filter(p => selectedNextPromiseIds.includes(p.id));
        const newContract = buildPresidentialContract(team, selectedRenewalRegime, gameState.season);
        dispatch({
            type: 'ELECTION_RESULT',
            payload: {
                won: true,
                newApproval: boostedApproval,
                newPromises: newPromises.length > 0 ? newPromises : undefined,
                newContract,
                personalWealthCost: useCampaignBoost ? campaignBoostCost : 0,
            }
        });
        onElectionComplete();
        if (onClose) {
            onClose();
        }
    };

    // Submit presidential score on defeat
    const presidentialScore = calculatePresidentialScore(
        (team.trophyCabinet || []).length,
        clubValue,
        fanApproval,
        boardConfidence,
        gameState.season
    );

    const isFreeMode = false;

    const handleSubmitLeaderboard = async () => {
        if (isSubmittingScore || scoreSubmitted) return;
        setIsSubmittingScore(true);
        setScoreError(null);
        try {
            await submitPresidentialScore({
                managerName,
                teamName: team.name,
                season: gameState.season,
                trophiesCount: (team.trophyCabinet || []).length,
                clubValue,
                fanApproval,
                boardConfidence,
                gameMode: gameState.gameMode,
                careerId: gameState.careerId,
            });
            setScoreSubmitted(true);
        } catch (err) {
            console.error('Error submitting presidential score:', err);
            setScoreError('No se pudo conectar con el servidor de clasificaciones.');
        } finally {
            setIsSubmittingScore(false);
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-slate-950/98 md:backdrop-blur-2xl text-white overflow-y-auto min-h-screen flex flex-col justify-between select-none">
            {/* Ambient atmospheric glows */}
            <div className="fixed top-0 left-1/4 -translate-x-1/2 w-[550px] h-[550px] bg-amber-500/10 blur-[150px] rounded-full pointer-events-none" />
            <div className="fixed bottom-0 right-1/4 translate-x-1/2 w-[550px] h-[550px] bg-emerald-500/10 blur-[150px] rounded-full pointer-events-none" />

            {/* Top Navigation & Status Bar */}
            <header className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 flex items-center justify-between gap-4 border-b border-white/10 relative z-20">
                <div className="flex items-center gap-3 min-w-0">
                    <div className="w-11 h-11 flex items-center justify-center bg-white/[0.04] rounded-xl p-1.5 border border-white/10 shrink-0">
                        <TeamLogo team={team} className="w-full h-full object-contain" />
                    </div>
                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-slate-900 border border-amber-400/35 flex items-center justify-center shrink-0">
                        {managerPhoto ? (
                            <img src={managerPhoto} alt={managerName} className="w-full h-full object-cover" />
                        ) : (
                            <span className="text-xs font-black tracking-wider text-amber-300">{managerInitials}</span>
                        )}
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-400">
                                Asamblea General de Socios
                            </span>
                            <span className="text-[9px] px-2 py-0.5 rounded bg-amber-400/10 border border-amber-400/25 text-amber-300 font-extrabold uppercase tracking-wider">
                                Mandato #{mandate.totalMandates} · 4 Años
                            </span>
                        </div>
                        <h2 className="text-sm sm:text-base font-black text-white uppercase tracking-tight truncate">
                            {managerName} · <span className="text-slate-300 font-bold">{team.name}</span>
                        </h2>
                    </div>
                </div>

                {/* Close / Review Club Button */}
                {phase === 'REVIEW' && onClose && (
                    <button
                        onClick={onClose}
                        className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white text-xs font-bold transition-all cursor-pointer shrink-0"
                        title="Cerrar y revisar el club antes de votar"
                    >
                        <X className="w-4 h-4 text-slate-400" />
                        <span className="hidden sm:inline">Revisar Club</span>
                    </button>
                )}
            </header>

            {/* Main Interactive Body */}
            <main className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-8 flex-1 flex flex-col justify-center relative z-20">
                <AnimatePresence mode="wait">
                    {/* PHASE 1: REVIEW (Balance del Mandato Presidencial) */}
                    {phase === 'REVIEW' && (
                        <motion.div
                            key="review"
                            initial={{ opacity: 0, y: 15 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -15 }}
                            transition={{ duration: 0.2 }}
                            className="space-y-7"
                        >
                            {/* Headline with President Identity */}
                            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 bg-slate-900/75 border border-white/10 rounded-2xl p-5 sm:p-6">
                                <div className="flex items-center gap-4 text-center sm:text-left flex-col sm:flex-row">
                                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden bg-slate-950 border-2 border-amber-400/40 flex items-center justify-center shrink-0 shadow-lg">
                                        {managerPhoto ? (
                                            <img src={managerPhoto} alt={managerName} className="w-full h-full object-cover" />
                                        ) : (
                                            <span className="text-xl font-black tracking-wider text-amber-300">{managerInitials}</span>
                                        )}
                                    </div>
                                    <div className="space-y-1">
                                        <span className="text-[10px] font-black uppercase tracking-[0.22em] text-amber-400 block">
                                            Fin de Mandato · Período {mandateStartSeason}–{gameState.season}
                                        </span>
                                        <h1 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight leading-none">
                                            Balance Presidencial #{mandate.totalMandates}
                                        </h1>
                                        <p className="text-xs text-slate-300 max-w-xl font-medium leading-relaxed">
                                            <strong className="text-white">{managerName}</strong> ({managerStyle}) somete su gestión de 4 años en <strong className="text-white">{team.name}</strong> al voto de los socios.
                                        </p>
                                    </div>
                                </div>
                                <div className="px-4 py-2.5 rounded-xl bg-black/35 border border-white/10 text-center sm:text-right shrink-0">
                                    <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">Récord Oficial</span>
                                    <span className="text-base font-black text-white tabular-nums">
                                        {canonicalSummary.wins}G · {canonicalSummary.draws}E · {canonicalSummary.losses}P
                                    </span>
                                    <span className="text-[10px] font-bold text-emerald-400 block tabular-nums">
                                        {canonicalSummary.winRate}% Efectividad
                                    </span>
                                </div>
                            </div>

                            {/* 4 Symmetrical Stat Cards */}
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-4">
                                {/* Card 1: Títulos */}
                                <div className="bg-slate-900/80 border border-amber-500/25 rounded-2xl p-4 sm:p-5 flex flex-col justify-between h-full">
                                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest mb-3">
                                        <span className="text-amber-300">Títulos</span>
                                        <span className="px-1.5 py-0.5 rounded bg-amber-400/10 text-amber-300">Ciclo</span>
                                    </div>
                                    <div>
                                        <div className="text-3xl sm:text-4xl font-black text-amber-400 tabular-nums">
                                            {trophiesInMandate.length}
                                        </div>
                                        <p className="text-[11px] text-slate-400 mt-1.5 font-medium truncate">
                                            {trophiesInMandate.length > 0 
                                                ? trophiesInMandate.map(t => t.name).join(', ') 
                                                : 'Sin títulos oficiales en este ciclo'}
                                        </p>
                                    </div>
                                </div>

                                {/* Card 2: Apoyo Social */}
                                <div className="bg-slate-900/80 border border-emerald-500/25 rounded-2xl p-4 sm:p-5 flex flex-col justify-between h-full">
                                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest mb-3">
                                        <span className="text-emerald-300">Socios</span>
                                        <span className="px-1.5 py-0.5 rounded bg-emerald-400/10 text-emerald-300">Respaldo</span>
                                    </div>
                                    <div>
                                        <div className="text-3xl sm:text-4xl font-black text-emerald-400 tabular-nums">
                                            {fanApproval}%
                                        </div>
                                        <p className="text-[11px] text-slate-400 mt-1.5 font-medium">
                                            {fanApproval >= 70 ? 'Apoyo social sólido' : fanApproval >= 50 ? 'Respaldo mayoritario' : 'Descontento en el padrón'}
                                        </p>
                                    </div>
                                </div>

                                {/* Card 3: Economía */}
                                <div className="bg-slate-900/80 border border-sky-500/25 rounded-2xl p-4 sm:p-5 flex flex-col justify-between h-full">
                                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest mb-3">
                                        <span className="text-sky-300">Tesorería</span>
                                        <span className="px-1.5 py-0.5 rounded bg-sky-400/10 text-sky-300">Caja</span>
                                    </div>
                                    <div>
                                        <div className={`text-xl sm:text-2xl font-black truncate tabular-nums ${balance >= 0 ? 'text-sky-300' : 'text-rose-400'}`}>
                                            {formatCurrency(balance)}
                                        </div>
                                        <p className="text-[11px] text-slate-400 mt-1.5 font-medium truncate tabular-nums">
                                            Patrimonio: {formatCurrency(clubValue)}
                                        </p>
                                    </div>
                                </div>

                                {/* Card 4: Promesas */}
                                <div className="bg-slate-900/80 border border-purple-500/25 rounded-2xl p-4 sm:p-5 flex flex-col justify-between h-full">
                                    <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-widest mb-3">
                                        <span className="text-purple-300">Promesas</span>
                                        <span className="px-1.5 py-0.5 rounded bg-purple-400/10 text-purple-300">Gestión</span>
                                    </div>
                                    <div>
                                        <div className="text-3xl sm:text-4xl font-black text-purple-300 tabular-nums">
                                            {fulfilledPromises}/{totalPromises}
                                        </div>
                                        <p className="text-[11px] text-slate-400 mt-1.5 font-medium tabular-nums">
                                            {totalPromises > 0 
                                                ? `${Math.round((fulfilledPromises / totalPromises) * 100)}% cumplidas` 
                                                : 'Sin promesas registradas'}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Proyección Electoral Box */}
                            <div className="bg-slate-900/90 border border-white/10 rounded-2xl p-5 sm:p-6 space-y-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-white/5 pb-3">
                                    <div>
                                        <span className="text-[10px] font-black uppercase tracking-widest text-amber-400 block">
                                            Sondeo Oficial de Socios
                                        </span>
                                        <h3 className="text-lg font-black text-white uppercase tracking-tight">
                                            Intención de Voto Proyectada
                                        </h3>
                                    </div>
                                    <div className="text-left sm:text-right">
                                        <span className="text-2xl sm:text-3xl font-black text-amber-400 tabular-nums">
                                            {Math.round(projection.projected)}%
                                        </span>
                                        <span className="text-xs text-slate-400 block font-semibold">de apoyo estimado</span>
                                    </div>
                                </div>

                                {/* Progress Bar with 50% majority marker */}
                                <div className="space-y-2">
                                    <div className="relative h-6 bg-slate-800/80 rounded-full overflow-hidden border border-white/10 p-0.5">
                                        {/* 50% Threshold Guide */}
                                        <div className="absolute top-0 bottom-0 left-1/2 w-0.5 bg-white/60 z-10" />
                                        
                                        {/* Fill Bar */}
                                        <div
                                            className={`h-full rounded-full transition-all duration-700 bg-gradient-to-r ${
                                                projection.projected >= 60 
                                                    ? 'from-emerald-600 via-emerald-500 to-amber-400' 
                                                    : projection.projected >= 50 
                                                    ? 'from-amber-600 to-emerald-500' 
                                                    : 'from-rose-600 to-amber-600'
                                            }`}
                                            style={{ width: `${projection.projected}%` }}
                                        />
                                    </div>

                                    <div className="flex justify-between items-center text-[11px] text-slate-400 px-1 font-semibold">
                                        <span>0% Desaprobación</span>
                                        <span className="text-white font-extrabold flex items-center gap-1">
                                            ▲ Mayoría Absoluta Requerida (50%)
                                        </span>
                                        <span>100% Unanimidad</span>
                                    </div>
                                </div>

                                {/* Dynamic Opposition List Box */}
                                <div className="rounded-xl border border-rose-500/25 bg-rose-950/20 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                                    <div className="flex items-start gap-2.5 min-w-0">
                                        <Megaphone className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="text-xs font-black text-white">
                                                    Oposición: {opposition.candidateName}
                                                </span>
                                                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/25">
                                                    {opposition.listName} · {opposition.weakFlankLabel}
                                                </span>
                                            </div>
                                            <p className="text-xs text-slate-300 mt-1 italic leading-snug">
                                                {opposition.attackAngle}
                                            </p>
                                        </div>
                                    </div>
                                    <span className="text-xs font-black text-rose-300 shrink-0 tabular-nums">
                                        -{opposition.oppositionStrengthBonus}% voto opositor
                                    </span>
                                </div>

                                {/* Key Influencing Factors */}
                                <div className="flex flex-wrap gap-2 pt-1">
                                    {projection.trophyBonus > 0 && (
                                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-amber-400/10 border border-amber-400/20 text-amber-300 flex items-center gap-1">
                                            +{projection.trophyBonus}% Bonus por Títulos
                                        </span>
                                    )}
                                    {projection.financeBonus !== 0 && (
                                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1 ${
                                            projection.financeBonus > 0
                                                ? 'bg-sky-400/10 border-sky-400/20 text-sky-300'
                                                : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                                        }`}>
                                            {projection.financeBonus > 0 ? `+${projection.financeBonus}% Finanzas Saneadas` : `${projection.financeBonus}% Déficit en Caja`}
                                        </span>
                                    )}
                                    {projection.promisesBonus !== 0 && (
                                        <span className={`text-[10px] font-bold px-2.5 py-1 rounded-lg border flex items-center gap-1 ${
                                            projection.promisesBonus > 0
                                                ? 'bg-purple-400/10 border-purple-400/20 text-purple-300'
                                                : 'bg-rose-500/10 border-rose-500/25 text-rose-300'
                                        }`}>
                                            {projection.promisesBonus > 0 ? `+${projection.promisesBonus}% Cumplimiento de Campaña` : `${projection.promisesBonus}% Promesas Incumplidas`}
                                        </span>
                                    )}
                                    {projection.boardBonus > 0 && (
                                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-emerald-400/10 border border-emerald-400/20 text-emerald-300 flex items-center gap-1">
                                            +{projection.boardBonus}% Confianza de Junta
                                        </span>
                                    )}
                                    {projection.mandateFatigue > 0 && (
                                        <span className="text-[10px] font-bold px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/25 text-amber-200 flex items-center gap-1">
                                            -{projection.mandateFatigue}% Desgaste de Mandatos
                                        </span>
                                    )}
                                </div>

                                {/* Optional Personal Wealth Campaign Boost */}
                                <button
                                    type="button"
                                    disabled={!canAffordCampaignBoost}
                                    onClick={() => setUseCampaignBoost(v => !v)}
                                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs font-bold transition-colors ${
                                        useCampaignBoost
                                            ? 'border-amber-400 bg-amber-500/20 text-white cursor-pointer'
                                            : canAffordCampaignBoost
                                            ? 'border-amber-400/35 bg-amber-500/10 hover:bg-amber-500/20 text-amber-200 cursor-pointer'
                                            : 'border-white/10 bg-white/[0.02] text-slate-500 opacity-60 cursor-not-allowed'
                                    }`}
                                >
                                    <span className="flex items-center gap-2">
                                        <Megaphone className="w-4 h-4 text-amber-300 shrink-0" />
                                        <span>
                                            {useCampaignBoost
                                                ? 'Campaña de Alto Impacto Activa (+8% votos)'
                                                : 'Invertir en Campaña Electoral (+8% votos)'}
                                        </span>
                                    </span>
                                    <span className="font-black tabular-nums shrink-0">
                                        {formatCurrencyShort(campaignBoostCost)} / {formatCurrencyShort(personalWealth)}
                                    </span>
                                </button>
                            </div>

                            {/* Main Call to Action: Opción A (Reelección) vs Opción B (Cerrar Ciclo) */}
                            <div className="pt-2 flex flex-col sm:flex-row gap-3">
                                {onClose && (
                                    <button
                                        onClick={onClose}
                                        className="py-4 px-5 rounded-2xl border border-white/10 bg-white/5 hover:bg-white/10 text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer order-3 sm:order-1"
                                    >
                                        <RotateCcw className="w-4 h-4 text-slate-400" />
                                        <span>Revisar Club</span>
                                    </button>
                                )}

                                <button
                                    type="button"
                                    onClick={() => {
                                        setMarketOrigin('CLOSE_CYCLE');
                                        setShowWorldMarket(true);
                                    }}
                                    className="py-4 px-5 rounded-2xl border border-sky-400/35 bg-sky-500/10 hover:bg-sky-500/20 text-sky-200 font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer order-2"
                                >
                                    <LogOut className="w-4 h-4 text-sky-300" />
                                    <span>Cerrar Ciclo (No presentarse)</span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setPhase('ASSEMBLY')}
                                    className="flex-1 py-4 px-8 rounded-2xl bg-gradient-to-r from-amber-500 via-amber-400 to-emerald-500 hover:from-amber-400 hover:to-emerald-400 text-slate-950 font-black text-sm uppercase tracking-widest transition-all shadow-xl shadow-amber-500/20 hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2.5 cursor-pointer order-1 sm:order-3"
                                >
                                    <span>Ir a Reelección (Asamblea)</span>
                                    <ArrowRight className="w-4 h-4 text-slate-950" />
                                </button>
                            </div>
                        </motion.div>
                    )}

                    {/* PHASE 1.5: ASSEMBLY (Preguntas de Socios sobre el Mandato) */}
                    {phase === 'ASSEMBLY' && assemblyQuestions[assemblyIdx] && (
                        <motion.div
                            key={`assembly_${assemblyIdx}`}
                            initial={{ opacity: 0, y: 12 }}
                            animate={{ opacity: 1, y: 0 }}
                            exit={{ opacity: 0, y: -12 }}
                            className="max-w-2xl mx-auto w-full space-y-5"
                        >
                            <div className="text-center space-y-2">
                                <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/35 text-amber-300 text-[10px] font-black uppercase tracking-widest">
                                    Asamblea de Socios · Pregunta {assemblyIdx + 1} de {assemblyQuestions.length}
                                </span>
                                <h2 className="text-2xl sm:text-3xl font-black text-white uppercase tracking-tight">
                                    {assemblyQuestions[assemblyIdx].topic}
                                </h2>
                                <p className="text-xs text-slate-400">
                                    Proyección actual de voto: <strong className="text-amber-400">{Math.round(projection.projected)}%</strong>
                                    {assemblyDelta !== 0 && (
                                        <span className={assemblyDelta > 0 ? ' text-emerald-400 font-bold' : ' text-rose-400 font-bold'}>
                                            {' '}({assemblyDelta > 0 ? `+${assemblyDelta}%` : `${assemblyDelta}%`} en asamblea)
                                        </span>
                                    )}
                                </p>
                            </div>

                            <div className="bg-slate-900/90 border border-white/10 rounded-2xl p-5 shadow-xl">
                                <p className="text-sm sm:text-base font-extrabold text-white leading-snug">
                                    "{assemblyQuestions[assemblyIdx].question}"
                                </p>
                            </div>

                            <div className="space-y-2.5">
                                {assemblyQuestions[assemblyIdx].options.map(opt => {
                                    const isChosen = pickedAssemblyOpt?.id === opt.id;
                                    const isOther = Boolean(pickedAssemblyOpt && !isChosen);
                                    return (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => handlePickAssemblyOption(opt)}
                                            disabled={Boolean(pickedAssemblyOpt)}
                                            className={`w-full text-left p-4 rounded-2xl border transition-all text-xs sm:text-sm font-semibold ${
                                                isChosen
                                                    ? 'bg-amber-400/15 border-amber-400 text-white'
                                                    : isOther
                                                    ? 'bg-slate-900/40 border-white/5 text-slate-400 opacity-40 cursor-default'
                                                    : 'bg-slate-900/80 border-white/10 text-slate-200 hover:border-amber-400/50 cursor-pointer'
                                            }`}
                                        >
                                            {opt.text}
                                        </button>
                                    );
                                })}
                            </div>

                            {pickedAssemblyOpt && (
                                <div className="bg-slate-900/90 border border-amber-400/30 rounded-2xl p-4 space-y-3">
                                    <p className="text-xs sm:text-sm font-bold text-amber-200">
                                        {pickedAssemblyOpt.reaction}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={handleNextAssemblyStep}
                                        className="w-full py-3.5 px-6 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 text-slate-950 font-black text-xs uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer"
                                    >
                                        <span>
                                            {assemblyIdx < assemblyQuestions.length - 1
                                                ? 'Siguiente Pregunta de Asamblea'
                                                : 'Cerrar Asamblea e Iniciar Escrutinio'}
                                        </span>
                                        <ArrowRight className="w-4 h-4" />
                                    </button>
                                </div>
                            )}
                        </motion.div>
                    )}

                    {/* PHASE 2: VOTING (Escrutinio en Tiempo Real) */}
                    {phase === 'VOTING' && (
                        <motion.div
                            key="voting"
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0, scale: 1.05 }}
                            className="max-w-xl mx-auto w-full text-center space-y-6 py-10"
                        >
                            <div className="flex items-center justify-center gap-3">
                                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-900 border-2 border-amber-400/40 flex items-center justify-center animate-pulse">
                                    {managerPhoto ? (
                                        <img src={managerPhoto} alt={managerName} className="w-full h-full object-cover" />
                                    ) : (
                                        <span className="text-lg font-black text-amber-300">{managerInitials}</span>
                                    )}
                                </div>
                                <div className="w-16 h-16 rounded-2xl bg-white/[0.04] border border-white/10 p-2 flex items-center justify-center">
                                    <TeamLogo team={team} className="w-full h-full object-contain" />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <span className="text-[11px] font-black uppercase tracking-[0.25em] text-amber-400 block">
                                    Urnas Abiertas • Comicios del Club
                                </span>
                                <h2 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
                                    Escrutinio de Socios en Curso
                                </h2>
                                <p className="text-xs sm:text-sm text-slate-400">
                                    Contabilizando los sufragios de la masa societaria de {team.name}...
                                </p>
                            </div>

                            {/* Animated Counter Display */}
                            <div className="bg-slate-900/90 border border-white/10 rounded-3xl p-8 space-y-4 shadow-2xl">
                                <span className="text-6xl sm:text-7xl font-black text-amber-400 tracking-tight block font-mono">
                                    {countedVotes}%
                                </span>
                                <span className="text-xs font-bold text-slate-400 uppercase tracking-widest block">
                                    Votos a favor escrutados
                                </span>

                                <div className="h-3 bg-slate-800 rounded-full overflow-hidden border border-white/5">
                                    <div
                                        className="h-full bg-gradient-to-r from-amber-500 to-emerald-400 transition-all duration-100"
                                        style={{ width: `${countedVotes}%` }}
                                    />
                                </div>
                            </div>
                        </motion.div>
                    )}

                    {/* PHASE 3A: VICTORY (Reelección Exitosa) */}
                    {phase === 'VICTORY' && (
                        <motion.div
                            key="victory"
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="max-w-2xl mx-auto w-full space-y-6 text-center"
                        >
                            <div className="flex items-center justify-center gap-3">
                                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-900 border-2 border-emerald-400/50 flex items-center justify-center shadow-xl">
                                    {managerPhoto ? (
                                        <img src={managerPhoto} alt={managerName} className="w-full h-full object-cover" />
                                    ) : (
                                        <span className="text-lg font-black text-emerald-300">{managerInitials}</span>
                                    )}
                                </div>
                                <div className="w-16 h-16 rounded-2xl bg-white/[0.04] border border-white/10 p-2 flex items-center justify-center">
                                    <TeamLogo team={team} className="w-full h-full object-contain" />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <span className="text-[11px] font-black uppercase tracking-[0.25em] text-emerald-400 block">
                                    Proclamación Oficial • Reelección Exitosa
                                </span>
                                <h1 className="text-3xl sm:text-5xl font-black text-white uppercase tracking-tight">
                                    ¡Mandato Renovado!
                                </h1>
                                <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto font-medium">
                                    Los socios de <strong className="text-white font-bold">{team.name}</strong> han aprobado masivamente la continuidad de tu proyecto presidencial.
                                </p>
                            </div>

                            {/* Next Mandate Contract Card */}
                            <div className="bg-slate-900/90 border border-emerald-500/30 rounded-3xl p-6 sm:p-8 text-left space-y-5 shadow-2xl">
                                <div className="flex items-center justify-between border-b border-white/10 pb-4">
                                    <div>
                                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">Nuevo Ciclo Constitucional</span>
                                        <span className="text-2xl font-black text-white">Mandato #{mandate.totalMandates + 1}</span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 block">Votos Obtenidos</span>
                                        <span className="text-2xl font-black text-emerald-400">{finalVoteShare}%</span>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-3 pt-1">
                                    <div className="bg-white/[0.03] border border-white/5 p-3.5 rounded-xl">
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">Duración</span>
                                        <span className="text-sm font-black text-white">4 Años (Hasta {gameState.season + 4})</span>
                                    </div>
                                    <div className="bg-white/[0.03] border border-white/5 p-3.5 rounded-xl">
                                        <span className="text-[9px] font-bold text-slate-400 uppercase tracking-wider block mb-0.5">Impulso Social</span>
                                        <span className="text-sm font-black text-emerald-400">+10% Respaldo de Socios</span>
                                    </div>
                                </div>

                                <div className="space-y-2 pt-2 border-t border-white/10">
                                    <span className="text-[10px] font-black uppercase tracking-widest text-emerald-300 block">
                                        Contrato Salarial · Mandato #{mandate.totalMandates + 1}
                                    </span>
                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        {renewalContractOptions.map(opt => {
                                            const active = selectedRenewalRegime === opt.regime;
                                            return (
                                                <button
                                                    key={opt.regime}
                                                    type="button"
                                                    onClick={() => setSelectedRenewalRegime(opt.regime)}
                                                    className={`text-left p-2.5 rounded-xl border text-[11px] transition-colors cursor-pointer ${
                                                        active
                                                            ? 'bg-amber-500/15 border-amber-400 text-white'
                                                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                                                    }`}
                                                >
                                                    <span className="font-black block">{opt.shortLabel}</span>
                                                    <span className="text-xs font-bold text-emerald-300 block">
                                                        {opt.weeklySalary === 0 ? '€0 / sem (+6% apoyo)' : `${formatCurrencyShort(opt.weeklySalary)} / sem`}
                                                    </span>
                                                    {opt.titleBonus > 0 && (
                                                        <span className="text-[10px] text-amber-300 block">
                                                            +{formatCurrencyShort(opt.titleBonus)} por título
                                                        </span>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="space-y-2 pt-2 border-t border-white/10">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[10px] font-black uppercase tracking-widest text-amber-300">
                                            Nuevos Compromisos · Mandato #{mandate.totalMandates + 1}
                                        </span>
                                        <span className="text-[10px] font-bold text-slate-400">
                                            {selectedNextPromiseIds.length}/3 elegidas
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {nextMandatePromisePool.map(promise => {
                                            const active = selectedNextPromiseIds.includes(promise.id);
                                            const disabled = !active && selectedNextPromiseIds.length >= 3;
                                            return (
                                                <button
                                                    key={promise.id}
                                                    type="button"
                                                    disabled={disabled}
                                                    onClick={() => toggleNextPromise(promise.id)}
                                                    className={`text-left p-2.5 rounded-xl border text-[11px] flex items-center justify-between gap-2 transition-colors ${
                                                        active
                                                            ? 'bg-emerald-500/15 border-emerald-400/50 text-white cursor-pointer'
                                                            : disabled
                                                            ? 'bg-white/[0.01] border-white/5 text-slate-500 opacity-50 cursor-not-allowed'
                                                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25 cursor-pointer'
                                                    }`}
                                                >
                                                    <div className="min-w-0">
                                                        <span className="font-bold block truncate">{promise.description}</span>
                                                        <span className="text-[9px] text-slate-400">Plazo: {promise.deadline} · +{promise.impact}%</span>
                                                    </div>
                                                    <span className={`w-4 h-4 rounded flex items-center justify-center shrink-0 border ${
                                                        active ? 'bg-emerald-400 border-emerald-400 text-slate-950' : 'border-white/20'
                                                    }`}>
                                                        {active && <Check className="w-3 h-3 stroke-[3]" />}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            {/* Continue Button */}
                            <button
                                type="button"
                                onClick={handleConfirmNewMandate}
                                className="w-full py-4 px-8 rounded-2xl bg-gradient-to-r from-emerald-500 via-emerald-400 to-amber-400 hover:from-emerald-400 hover:to-amber-300 text-slate-950 font-black text-sm uppercase tracking-widest transition-all shadow-xl shadow-emerald-500/25 hover:scale-[1.01] active:scale-[0.99] flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <span>Comenzar Mandato #{mandate.totalMandates + 1} ({gameState.season})</span>
                                <ArrowRight className="w-4 h-4 text-slate-950" />
                            </button>
                        </motion.div>
                    )}

                    {/* PHASE 3B: DEFEAT (Derrota Electoral) */}
                    {phase === 'DEFEAT' && (
                        <motion.div
                            key="defeat"
                            initial={{ opacity: 0, scale: 0.95 }}
                            animate={{ opacity: 1, scale: 1 }}
                            className="max-w-2xl mx-auto w-full space-y-6 text-center"
                        >
                            <div className="flex items-center justify-center gap-4">
                                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-900 border-2 border-rose-500/45 flex items-center justify-center shadow-xl">
                                    {managerPhoto ? (
                                        <img src={managerPhoto} alt={managerName} className="w-full h-full object-cover" />
                                    ) : (
                                        <span className="text-lg font-black text-rose-300">{managerInitials}</span>
                                    )}
                                </div>
                                <div className="w-16 h-16 rounded-2xl bg-white/[0.04] border border-white/10 p-2 flex items-center justify-center">
                                    <TeamLogo team={team} className="w-full h-full object-contain" />
                                </div>
                            </div>

                            <div className="space-y-2">
                                <span className="text-[11px] font-black uppercase tracking-[0.25em] text-rose-400 block">
                                    Asamblea General · Fin de Gestión
                                </span>
                                <h1 className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight">
                                    Derrota Electoral · Fin de Mandato
                                </h1>
                                <p className="text-xs sm:text-sm text-slate-300 max-w-lg mx-auto font-medium leading-relaxed">
                                    Los socios de <strong className="text-white">{team.name}</strong> eligieron a la oposición al no alcanzarse el 50% requerido ({finalVoteShare}% obtenido por {managerName}).
                                </p>
                            </div>

                            {/* Defeat Summary Card */}
                            <div className="bg-slate-900/90 border border-rose-500/30 rounded-3xl p-6 text-left space-y-4 shadow-2xl">
                                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                                    <div>
                                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Resultado Electoral</span>
                                        <span className="text-xl font-black text-rose-400">{finalVoteShare}% Obtenido</span>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block">Requerido</span>
                                        <span className="text-xl font-black text-white">50% Mayoría</span>
                                    </div>
                                </div>

                                <div className="flex items-center justify-between bg-amber-500/10 border border-amber-500/20 rounded-xl p-4">
                                    <div>
                                        <span className="text-[10px] font-black text-amber-300 uppercase tracking-widest block">Puntaje Presidencial Definitivo</span>
                                        <span className="text-2xl font-black text-amber-400">{presidentialScore.toLocaleString()} PTS</span>
                                    </div>

                                    {isFreeMode ? (
                                        <span className="px-3 py-2 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-300 text-[11px] font-black uppercase">
                                            Modo Libre · Sin Ranking
                                        </span>
                                    ) : (
                                    <button
                                        onClick={handleSubmitLeaderboard}
                                        disabled={isSubmittingScore || scoreSubmitted}
                                        className={`px-4 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center gap-2 border ${
                                            scoreSubmitted
                                                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                                                : 'bg-amber-500/15 hover:bg-amber-500/25 border-amber-500/40 text-amber-300 hover:text-white cursor-pointer'
                                        }`}
                                    >
                                        {scoreSubmitted ? (
                                            <>
                                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                                <span>Registrado</span>
                                            </>
                                        ) : isSubmittingScore ? (
                                            <span>Registrando...</span>
                                        ) : (
                                            <>
                                                <Globe className="w-4 h-4 text-amber-400" />
                                                <span>Inscribir en Leaderboard</span>
                                            </>
                                        )}
                                    </button>
                                    )}
                                </div>

                                {scoreError && (
                                    <p className="text-xs text-rose-400 text-center font-bold">
                                        {scoreError}
                                    </p>
                                )}
                            </div>

                            {/* Continuation Navigation Options */}
                            <div className="flex flex-col sm:flex-row gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMarketOrigin('DEFEAT');
                                        setShowWorldMarket(true);
                                    }}
                                    className="flex-1 py-3.5 px-6 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-widest transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                                >
                                    <Building2 className="w-4 h-4" />
                                    <span>Buscar Nuevo Club (Seguir en {gameState.season})</span>
                                </button>

                                {onQuitToMenu && (
                                    <button
                                        onClick={onQuitToMenu}
                                        className="py-3.5 px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                                    >
                                        <RotateCcw className="w-4 h-4 text-slate-400" />
                                        <span>Menú Principal</span>
                                    </button>
                                )}

                                {onNewGame && (
                                    <button
                                        onClick={onNewGame}
                                        className="py-3.5 px-5 rounded-xl border border-rose-500/35 bg-rose-500/15 hover:bg-rose-500/25 text-rose-200 font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                                    >
                                        <span>Nueva Carrera</span>
                                    </button>
                                )}
                            </div>
                        </motion.div>
                    )}

                </AnimatePresence>
            </main>

            <WorldPresidencyMarketModal
                open={showWorldMarket}
                allTeams={gameState.allTeams || []}
                currentTeamId={team.id}
                currentClubName={team.name}
                season={gameState.season}
                careerReputation={effectiveMarketRep}
                personalWealth={personalWealth}
                headline={marketOrigin === 'DEFEAT' ? 'Mercado Mundial · Reconstrucción' : 'Cerrar Ciclo · Nuevo Destino'}
                subtitle={
                    marketOrigin === 'DEFEAT'
                        ? `Tras la derrota electoral en ${team.name}, buscá un nuevo club para continuar tu carrera en ${gameState.season}.`
                        : `Tu etapa en ${team.name} queda archivada con honores. Elegí tu próximo club según tu reputación actual.`
                }
                onSelectClub={handleAssumeNewClub}
                onClose={() => setShowWorldMarket(false)}
            />

            {/* Bottom Footer Details */}
            <footer className="w-full max-w-5xl mx-auto px-4 sm:px-6 py-4 text-center border-t border-white/5 text-[11px] text-slate-400 relative z-20">
                <span>Apex Football System • Estatuto Oficial de Gobernanza Institucional</span>
            </footer>
        </div>
    );
};
