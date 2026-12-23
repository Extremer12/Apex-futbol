import React, { useState } from 'react';
import { GameState, PlayerProfile, Team } from '../../types';
import { formatCurrency } from '../../utils';
import { TeamLogo } from '../../data/teams/helpers';
import { 
    CheckCircle2, 
    RotateCcw, 
    Globe, 
    FileDown,
    Building2
} from 'lucide-react';
import { calculatePresidentialScore, submitPresidentialScore } from '../../services/leaderboard';
import { computeCanonicalCareerSummary } from '../../services/careerAnalytics';
import { DossierExportModal } from '../ui/DossierExportModal';
import { WorldPresidencyMarketModal, ClubAssumptionOptions } from './WorldPresidencyMarketModal';
import { applyCareerReputationExitPenalty, getInitialCareerReputation } from '../../services/careerReputationEngine';
import { INITIAL_PERSONAL_WEALTH } from '../../services/presidentialContractEngine';

interface GameOverScreenProps {
    gameState?: GameState | null;
    playerProfile?: PlayerProfile | null;
    onNewGame: () => void;
    onBackToMenu?: () => void;
    onContinueCareer?: (club: Team, options?: ClubAssumptionOptions) => void;
}

export const GameOverScreen: React.FC<GameOverScreenProps> = ({ 
    gameState, 
    playerProfile, 
    onNewGame,
    onBackToMenu,
    onContinueCareer
}) => {
    const [isSubmitting, setIsSubmitting] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [showDossierModal, setShowDossierModal] = useState(false);
    const [showMarketModal, setShowMarketModal] = useState(false);

    const team = gameState?.team;
    const summary = gameState ? computeCanonicalCareerSummary(gameState) : null;
    const season = summary?.totalSeasonsManaged ?? (gameState?.season ? 1 : 1);
    const trophiesCount = summary?.totalCareerTrophiesCount ?? (team?.trophyCabinet || []).length;
    const clubValue = summary?.netWorth ?? gameState?.finances.clubValue ?? 10000000;
    const fanApproval = summary?.fanApprovalRating ?? Math.round(gameState?.fanApproval?.rating ?? 50);
    const boardConfidence = summary?.boardConfidence ?? Math.round(gameState?.boardConfidence ?? 0);
    const dismissalHeadline = summary?.dismissalDiagnosis.headline || 'Cese de Funciones Oficial';
    const dismissalReason = summary?.dismissalDiagnosis.reason || 'La comisión directiva y la asamblea de socios han determinado revocar tu mandato debido a la pérdida total de confianza en la administración del club.';
    const managerName = playerProfile?.name || 'Presidente';
    const managerPhoto = playerProfile?.photo;
    const managerStyle = playerProfile?.style || 'Presidente';
    const managerInitials = managerName
        .split(' ')
        .filter(Boolean)
        .map(w => w[0])
        .slice(0, 2)
        .join('')
        .toUpperCase() || 'PR';
    const teamName = team?.name || 'Club';

    const score = calculatePresidentialScore(
        trophiesCount,
        clubValue,
        fanApproval,
        boardConfidence,
        season
    );

    const isFreeMode = false;

    const handleLeaderboardSubmit = async () => {
        if (isSubmitting || submitted) return;
        setIsSubmitting(true);
        setErrorMsg(null);
        try {
            await submitPresidentialScore({
                managerName,
                teamName,
                season,
                trophiesCount,
                clubValue,
                fanApproval,
                boardConfidence,
                gameMode: gameState?.gameMode || playerProfile?.gameMode,
                careerId: gameState?.careerId,
            });
            setSubmitted(true);
        } catch (err) {
            console.error("Error submitting game over score:", err);
            setErrorMsg("No se pudo conectar con el servidor de clasificaciones.");
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-slate-950 text-white flex flex-col items-center justify-center p-4 sm:p-6 select-none relative overflow-hidden">
            {/* Atmospheric crimson glow */}
            <div className="absolute top-1/4 -left-32 w-96 h-96 bg-red-600/10 blur-[130px] rounded-full pointer-events-none" />
            <div className="absolute bottom-1/4 -right-32 w-96 h-96 bg-amber-600/10 blur-[130px] rounded-full pointer-events-none" />

            <div className="w-full max-w-3xl bg-slate-900/95 backdrop-blur-xl border border-red-500/30 rounded-3xl p-6 sm:p-8 shadow-2xl relative z-10 space-y-6">
                {/* Header: President Photo + Club Crest + Official Termination Notice */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-white/10 pb-6">
                    <div className="flex items-center gap-4 flex-col sm:flex-row text-center sm:text-left">
                        <div className="flex items-center gap-2.5 shrink-0">
                            <div className="w-16 h-16 rounded-2xl overflow-hidden bg-slate-950 border-2 border-red-500/45 flex items-center justify-center shadow-lg">
                                {managerPhoto ? (
                                    <img src={managerPhoto} alt={managerName} className="w-full h-full object-cover" />
                                ) : (
                                    <span className="text-lg font-black text-red-300">{managerInitials}</span>
                                )}
                            </div>
                            {team && (
                                <div className="w-16 h-16 rounded-2xl bg-black/40 border border-white/10 p-2 flex items-center justify-center">
                                    <TeamLogo team={team} className="w-full h-full object-contain" />
                                </div>
                            )}
                        </div>
                        <div className="space-y-1">
                            <span className="text-[10px] font-black uppercase tracking-[0.22em] text-red-400 block">
                                Resolución Oficial de Cese
                            </span>
                            <h1 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tight leading-tight">
                                {teamName} · {managerName}
                            </h1>
                            <p className="text-xs text-slate-400 font-semibold">
                                {managerStyle} · {season} Temporada{season !== 1 ? 's' : ''} en el cargo
                            </p>
                        </div>
                    </div>

                    <div className="px-4 py-2.5 rounded-xl bg-black/35 border border-white/10 text-center sm:text-right shrink-0">
                        <span className="text-[9px] font-black uppercase tracking-widest text-slate-400 block">Récord Oficial</span>
                        <span className="text-base font-black text-white tabular-nums">
                            {summary ? `${summary.wins}G · ${summary.draws}E · ${summary.losses}P` : '0G · 0E · 0P'}
                        </span>
                        <span className="text-[10px] font-bold text-amber-300 block tabular-nums">
                            {summary ? `${summary.winRate}% Efectividad` : '0% Efectividad'}
                        </span>
                    </div>
                </div>

                {/* Clear Dismissal Reason Diagnostic Box */}
                <div className="bg-red-500/10 border border-red-500/30 rounded-2xl p-4 sm:p-5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-red-300">
                            Motivo Oficial de Destitución
                        </span>
                        <span className="text-[9px] px-2 py-0.5 rounded bg-red-500/20 border border-red-500/35 text-red-200 font-black uppercase tracking-wider">
                            {summary?.dismissalDiagnosis.category === 'ffp'
                                ? 'Solvencia / FFP'
                                : summary?.dismissalDiagnosis.category === 'political'
                                    ? 'Asamblea Social'
                                    : 'Junta Directiva'}
                        </span>
                    </div>
                    <h2 className="text-base sm:text-lg font-black text-white tracking-tight">
                        {dismissalHeadline}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                        {dismissalReason}
                    </p>
                </div>

                {/* Symmetrical 4-Column Career Metrics Grid */}
                {team && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                        <div className="bg-black/30 border border-white/10 p-3.5 rounded-xl flex flex-col justify-between">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                Títulos
                            </span>
                            <span className="text-2xl font-black text-amber-300 tabular-nums">{trophiesCount}</span>
                        </div>

                        <div className="bg-black/30 border border-white/10 p-3.5 rounded-xl flex flex-col justify-between">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                Patrimonio
                            </span>
                            <span className="text-sm sm:text-base font-black text-sky-300 truncate block tabular-nums">{formatCurrency(clubValue)}</span>
                        </div>

                        <div className="bg-black/30 border border-white/10 p-3.5 rounded-xl flex flex-col justify-between">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                Apoyo Socios
                            </span>
                            <span className={`text-2xl font-black tabular-nums ${fanApproval >= 60 ? 'text-emerald-300' : fanApproval >= 40 ? 'text-amber-300' : 'text-red-300'}`}>{fanApproval}%</span>
                        </div>

                        <div className="bg-black/30 border border-white/10 p-3.5 rounded-xl flex flex-col justify-between">
                            <span className="text-[10px] font-black text-slate-400 uppercase tracking-widest block mb-1">
                                Confianza Junta
                            </span>
                            <span className="text-2xl font-black text-red-400 tabular-nums">{boardConfidence}%</span>
                        </div>
                    </div>
                )}

                {/* Score & Global Leaderboard Integration */}
                <div className="bg-amber-500/5 border border-amber-500/20 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
                    <div className="text-center sm:text-left">
                        <span className="text-[10px] font-black uppercase tracking-widest text-amber-400 block mb-1">
                            Puntaje Presidencial Definitivo
                        </span>
                        <div className="text-3xl font-black text-amber-300 tabular-nums">
                            {score.toLocaleString()} <span className="text-xs text-amber-400/60 font-bold">PTS</span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-1">
                            Registra tu marca histórica en el Salón de la Fama global.
                        </p>
                    </div>

                    {isFreeMode ? (
                        <span className="px-4 py-2.5 rounded-xl bg-sky-500/15 border border-sky-500/35 text-sky-300 text-xs font-black uppercase">
                            Modo Libre · Sin Ranking Global
                        </span>
                    ) : (
                    <button
                        onClick={handleLeaderboardSubmit}
                        disabled={isSubmitting || submitted}
                        className={`w-full sm:w-auto px-5 py-3 rounded-xl font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 border ${
                            submitted
                                ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300'
                                : 'bg-amber-500/10 hover:bg-amber-500/20 border-amber-500/40 text-amber-300 hover:text-white cursor-pointer shadow-lg'
                        }`}
                    >
                        {submitted ? (
                            <>
                                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                                <span>Puntaje Registrado</span>
                            </>
                        ) : isSubmitting ? (
                            <>
                                <div className="w-4 h-4 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                                <span>Registrando...</span>
                            </>
                        ) : (
                            <>
                                <Globe className="w-4 h-4 text-amber-400" />
                                <span>Inscribir en Leaderboard</span>
                            </>
                        )}
                    </button>
                    )}
                </div>

                {errorMsg && (
                    <p className="text-xs text-red-400 text-center font-bold">
                        {errorMsg}
                    </p>
                )}

                {/* Navigation actions */}
                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                    {gameState && onContinueCareer && (
                        <button
                            type="button"
                            onClick={() => setShowMarketModal(true)}
                            className="flex-1 py-3.5 px-6 rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-widest transition-all shadow-lg flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <Building2 className="w-4 h-4" />
                            <span>Buscar Nuevo Club (Seguir en {gameState.season})</span>
                        </button>
                    )}

                    {gameState && (
                        <button
                            type="button"
                            onClick={() => setShowDossierModal(true)}
                            className="py-3 px-4 rounded-xl border border-[var(--apex-gold)]/45 bg-[var(--apex-gold)]/15 hover:bg-[var(--apex-gold)]/25 text-[var(--apex-gold)] font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <FileDown className="w-4 h-4" />
                            <span>Dossier PDF / IA</span>
                        </button>
                    )}

                    {onBackToMenu && (
                        <button
                            onClick={onBackToMenu}
                            className="py-3 px-4 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-white font-bold text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <RotateCcw className="w-4 h-4" />
                            <span>Menú</span>
                        </button>
                    )}

                    <button
                        onClick={onNewGame}
                        className="py-3 px-5 rounded-xl border border-red-500/35 bg-red-500/15 hover:bg-red-500/25 text-red-200 font-black text-xs uppercase tracking-wider transition-all flex items-center justify-center gap-2 cursor-pointer"
                    >
                        <span>Nueva Carrera</span>
                    </button>
                </div>
            </div>

            {gameState && (
                <DossierExportModal
                    isOpen={showDossierModal}
                    gameState={gameState}
                    defaultScope="FULL_CAREER"
                    onClose={() => setShowDossierModal(false)}
                />
            )}

            {gameState && onContinueCareer && (
                <WorldPresidencyMarketModal
                    open={showMarketModal}
                    allTeams={gameState.allTeams}
                    currentTeamId={gameState.team.id}
                    currentClubName={teamName}
                    season={gameState.season}
                    careerReputation={applyCareerReputationExitPenalty(
                        gameState.careerReputation ?? getInitialCareerReputation(gameState.team),
                        'DISMISSED'
                    )}
                    personalWealth={gameState.personalWealth ?? INITIAL_PERSONAL_WEALTH}
                    headline="Continuar Carrera Presidencial"
                    subtitle={`Tras tu salida de ${teamName} (-18 Reputación), elegí un club disponible para seguir en Temporada ${gameState.season}.`}
                    onSelectClub={(club, options) => {
                        setShowMarketModal(false);
                        onContinueCareer(club, options);
                    }}
                    onClose={() => setShowMarketModal(false)}
                />
            )}
        </div>
    );
};
