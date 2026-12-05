import React from 'react';
import { motion } from 'framer-motion';
import {
    Award,
    CheckCircle2,
    Crown,
    RotateCcw,
    Shield,
    Sparkles,
    TrendingUp,
    XCircle,
    AlertTriangle,
    ArrowRight,
    Building2,
} from 'lucide-react';
import { Team } from '../../types';
import { TeamLogo } from '../../data/teams/helpers';
import type { ElectionResponse } from '../../services/gameLogic';

interface ElectionResultProps {
    result: ElectionResponse;
    team?: Team;
    playerName?: string;
    onContinue: () => void;
    onRetrySameClub: () => void;
    onChangeClub: () => void;
}

export const ElectionResult: React.FC<ElectionResultProps> = ({
    result,
    team,
    playerName = 'Tu Lista',
    onContinue,
    onRetrySameClub,
    onChangeClub,
}) => {
    const rivals = result.rivals || [];
    const playerVotes = result.playerVotes ?? (result.success ? 54 : 38);
    const margin = result.margin ?? (rivals[0] ? playerVotes - rivals[0].votes : 0);

    const standings = [
        { id: 'player', name: playerName, subtitle: 'Tu Candidatura', votes: playerVotes, isPlayer: true, color: 'var(--apex-gold)' },
        ...rivals.map(r => ({
            id: r.id,
            name: r.name,
            subtitle: r.listName,
            votes: r.votes,
            isPlayer: false,
            color: r.color,
        })),
    ].sort((a, b) => b.votes - a.votes);

    return (
        <div className="min-h-screen w-full bg-[#080C14] text-white relative overflow-y-auto flex flex-col justify-center px-4 py-8">
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className={`absolute top-[-10%] left-1/2 -translate-x-1/2 w-[540px] h-[280px] rounded-full blur-[130px] ${
                    result.success ? 'bg-emerald-500/15' : 'bg-rose-500/15'
                }`} />
            </div>

            <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                className="relative z-10 w-full max-w-xl mx-auto space-y-5"
            >
                {/* Verdict Header */}
                <div className="text-center space-y-2.5">
                    {team && (
                        <div className="w-16 h-16 mx-auto p-2 rounded-2xl bg-white/[0.04] border border-white/10 shadow-xl flex items-center justify-center">
                            <TeamLogo team={team} className="w-full h-full object-contain" />
                        </div>
                    )}

                    <div className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest border ${
                        result.success
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    }`}>
                        {result.success ? <Award className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                        <span>{result.success ? 'Escrutinio Oficial · Presidente Electo' : 'Escrutinio Oficial · Derrota Electoral'}</span>
                    </div>

                    <h1 className="font-display text-3xl sm:text-4xl font-black uppercase tracking-tight text-white">
                        {result.success ? '¡Ganaste las Elecciones!' : 'No Alcanzaron los Votos'}
                    </h1>

                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-lg mx-auto">
                        {result.feedback}
                    </p>
                </div>

                {/* Official 100% Ballot Breakdown */}
                <div className={`apex-card p-5 space-y-4 border ${result.success ? 'border-emerald-500/30' : 'border-rose-500/30'}`}>
                    <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                        <span className="text-[10px] font-black uppercase tracking-widest text-slate-400">
                            Resultado Final (100% Mesas Escrutadas)
                        </span>
                        <span className={`text-xs font-black ${margin > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {margin > 0 ? `+${margin}% de ventaja` : `${margin}% frente al ganador`}
                        </span>
                    </div>

                    <div className="space-y-3">
                        {standings.map((row, idx) => (
                            <div key={row.id} className="space-y-1">
                                <div className="flex items-center justify-between text-xs">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <span className={`w-5 h-5 rounded-md text-[10px] font-black flex items-center justify-center shrink-0 ${
                                            idx === 0 ? 'bg-[var(--apex-gold)] text-slate-950' : 'bg-white/10 text-slate-300'
                                        }`}>
                                            {idx + 1}º
                                        </span>
                                        <span className={`font-black truncate ${row.isPlayer ? 'text-[var(--apex-gold)]' : 'text-white'}`}>
                                            {row.name}
                                        </span>
                                        <span className="text-[10px] text-slate-400 truncate hidden sm:inline">
                                            · {row.subtitle}
                                        </span>
                                    </div>
                                    <span className={`font-black tabular-nums ${row.isPlayer ? 'text-[var(--apex-gold)]' : 'text-slate-200'}`}>
                                        {row.votes}%
                                    </span>
                                </div>
                                <div className="h-2.5 rounded-full bg-white/5 overflow-hidden">
                                    <div
                                        className="h-full rounded-full transition-all duration-700"
                                        style={{ width: `${row.votes}%`, backgroundColor: row.color }}
                                    />
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* Day-1 Political Capital (on Victory) */}
                    {result.success && (
                        <div className="pt-3 border-t border-white/10 grid grid-cols-3 gap-2">
                            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-2.5 text-center">
                                <TrendingUp className="w-3.5 h-3.5 text-emerald-400 mx-auto mb-1" />
                                <span className="text-[9px] font-bold uppercase text-slate-400 block">Aprobación</span>
                                <span className="text-xs font-black text-emerald-300">
                                    {(result.fanApprovalDelta ?? 0) >= 0 ? `+${result.fanApprovalDelta ?? 0}%` : `${result.fanApprovalDelta}%`}
                                </span>
                            </div>
                            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-2.5 text-center">
                                <Shield className="w-3.5 h-3.5 text-sky-400 mx-auto mb-1" />
                                <span className="text-[9px] font-bold uppercase text-slate-400 block">Directiva</span>
                                <span className="text-xs font-black text-sky-300">
                                    {(result.boardConfidenceDelta ?? 0) >= 0 ? `+${result.boardConfidenceDelta ?? 0}%` : `${result.boardConfidenceDelta}%`}
                                </span>
                            </div>
                            <div className="rounded-xl bg-white/[0.03] border border-white/5 p-2.5 text-center">
                                <Sparkles className="w-3.5 h-3.5 text-[var(--apex-gold)] mx-auto mb-1" />
                                <span className="text-[9px] font-bold uppercase text-slate-400 block">Perfil</span>
                                <span className="text-xs font-black text-[var(--apex-gold)] truncate block">
                                    {result.suggestedStyle || 'Equilibrado'}
                                </span>
                            </div>
                        </div>
                    )}
                </div>

                {/* Campaign Diagnosis */}
                {((result.keyStrengths && result.keyStrengths.length > 0) || (result.keyWeaknesses && result.keyWeaknesses.length > 0)) && (
                    <div className="apex-card p-4 space-y-2.5 text-xs">
                        {result.keyStrengths?.map((s, idx) => (
                            <div key={`s_${idx}`} className="flex items-start gap-2 text-emerald-300">
                                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>{s}</span>
                            </div>
                        ))}
                        {result.keyWeaknesses?.map((w, idx) => (
                            <div key={`w_${idx}`} className="flex items-start gap-2 text-amber-300">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>{w}</span>
                            </div>
                        ))}
                    </div>
                )}

                {/* Actions */}
                <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
                    {result.success ? (
                        <button
                            type="button"
                            onClick={onContinue}
                            className="apex-btn-gold apex-shine w-full py-4 text-xs sm:text-sm font-black uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <Crown className="w-4 h-4" />
                            <span>Definir Compromisos del Mandato</span>
                            <ArrowRight className="w-4 h-4" />
                        </button>
                    ) : (
                        <>
                            <button
                                type="button"
                                onClick={onRetrySameClub}
                                className="apex-btn-gold apex-shine flex-1 py-3.5 text-xs font-black uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer"
                            >
                                <RotateCcw className="w-4 h-4" />
                                <span>Reintentar Debate</span>
                            </button>
                            <button
                                type="button"
                                onClick={onChangeClub}
                                className="flex-1 py-3.5 px-4 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                            >
                                <Building2 className="w-4 h-4 text-slate-400" />
                                <span>Elegir Otro Club</span>
                            </button>
                        </>
                    )}
                </div>
            </motion.div>
        </div>
    );
};
