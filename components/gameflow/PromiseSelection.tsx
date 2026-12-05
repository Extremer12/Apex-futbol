import React, { useState, useMemo } from 'react';
import { Team, ElectoralPromise } from '../../types';
import { TeamLogo } from '../../data/teams/helpers';
import { Trophy, TrendingUp, ArrowRightLeft, Landmark, Coins, Check, ShieldCheck, Sparkles } from 'lucide-react';
import type { ElectionResponse } from '../../services/gameLogic';
import type { CampaignStance } from '../../services/electionDebate';

interface PromiseSelectionProps {
    team: Team;
    currentSeason?: number;
    electionResult?: ElectionResponse;
    onSelectionComplete: (promises: ElectoralPromise[]) => void;
}

export const buildMandatePromises = (team: Team, currentSeason: number = 2026): ElectoralPromise[] => {
    const isTopTier = team.tier === 'Top';
    const isMidTier = team.tier === 'Mid';

    return [
        {
            id: `league_goal_${currentSeason}`,
            description: isTopTier
                ? 'Terminar en el Top 3 de la liga'
                : isMidTier
                    ? 'Terminar en la mitad superior (Top 8)'
                    : 'Evitar el descenso y afianzarse (Top 14)',
            type: 'league_position',
            target: isTopTier ? 3 : isMidTier ? 8 : 14,
            deadline: currentSeason + 1,
            fulfilled: false,
            impact: 20
        },
        {
            id: `win_trophy_${currentSeason}`,
            description: isTopTier
                ? 'Conquistar al menos un título oficial'
                : 'Alcanzar una fase avanzada de copa',
            type: 'trophy',
            target: isTopTier ? 'Any' : 'QuarterFinal',
            deadline: currentSeason + 2,
            fulfilled: false,
            impact: 25
        },
        {
            id: `star_signing_${currentSeason}`,
            description: isTopTier
                ? 'Fichar una estrella mundial (Media 85+)'
                : 'Incorporar un refuerzo de calidad (Media 80+)',
            type: 'transfer',
            target: isTopTier ? 85 : 80,
            deadline: currentSeason + 1,
            fulfilled: false,
            impact: 15
        },
        {
            id: `expand_stadium_${currentSeason}`,
            description: 'Mejorar las instalaciones y estadio',
            type: 'stadium',
            target: 5000,
            deadline: currentSeason + 3,
            fulfilled: false,
            impact: 15
        },
        {
            id: `financial_stability_${currentSeason}`,
            description: 'Garantizar superávit y balance positivo',
            type: 'finances',
            target: 0,
            deadline: currentSeason + 1,
            fulfilled: false,
            impact: 10
        }
    ];
};

const isPromiseAlignedWithCampaign = (type: ElectoralPromise['type'], stance?: CampaignStance): boolean => {
    if (!stance || stance === 'evasive') return false;
    if (stance === 'ambitious') return type === 'trophy' || type === 'transfer' || type === 'league_position';
    if (stance === 'institutional') return type === 'finances' || type === 'stadium';
    if (stance === 'youth') return type === 'stadium' || type === 'league_position';
    return false;
};

const getPromiseIcon = (type: string) => {
    switch (type) {
        case 'league_position':
            return <TrendingUp className="w-4 h-4 text-emerald-400" />;
        case 'trophy':
            return <Trophy className="w-4 h-4 text-[var(--apex-gold)]" />;
        case 'transfer':
            return <ArrowRightLeft className="w-4 h-4 text-sky-400" />;
        case 'stadium':
            return <Landmark className="w-4 h-4 text-purple-400" />;
        case 'finances':
            return <Coins className="w-4 h-4 text-amber-400" />;
        default:
            return <ShieldCheck className="w-4 h-4 text-white/70" />;
    }
};

const getPromiseCategoryLabel = (type: string) => {
    switch (type) {
        case 'league_position': return 'Objetivo Liga';
        case 'trophy': return 'Copas y Títulos';
        case 'transfer': return 'Fichajes';
        case 'stadium': return 'Infraestructura';
        case 'finances': return 'Economía';
        default: return 'Directiva';
    }
};

export const PromiseSelection: React.FC<PromiseSelectionProps> = ({
    team,
    currentSeason = 2026,
    electionResult,
    onSelectionComplete,
}) => {
    const promises = useMemo(() => buildMandatePromises(team, currentSeason), [team, currentSeason]);
    const [selectedIds, setSelectedIds] = useState<string[]>(() => [promises[0].id]);

    const togglePromise = (id: string) => {
        setSelectedIds(prev => {
            if (prev.includes(id)) {
                return prev.filter(i => i !== id);
            }
            if (prev.length >= 3) {
                return prev;
            }
            return [...prev, id];
        });
    };

    const handleConfirm = () => {
        if (selectedIds.length === 0) return;
        const selectedPromises = promises.filter(p => selectedIds.includes(p.id));
        onSelectionComplete(selectedPromises);
    };

    return (
        <div className="min-h-screen w-full bg-[#080C14] text-white flex flex-col justify-between p-4 sm:p-6 select-none overflow-y-auto relative">
            {/* Background Ambient Glows */}
            <div className="fixed inset-0 pointer-events-none overflow-hidden">
                <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-[500px] h-[250px] bg-[var(--apex-gold)]/10 rounded-full blur-[110px]" />
                <div className="absolute bottom-[-10%] left-1/2 -translate-x-1/2 w-[400px] h-[200px] bg-blue-600/10 rounded-full blur-[100px]" />
            </div>

            {/* Container */}
            <div className="relative z-10 max-w-lg w-full mx-auto flex-1 flex flex-col justify-between gap-4 py-2">
                {/* Header */}
                <div className="flex flex-col items-center text-center">
                    <div className="w-12 h-12 mb-2 p-1.5 rounded-2xl bg-white/5 border border-white/10 shadow-lg flex items-center justify-center">
                        <TeamLogo team={team} className="w-full h-full object-contain" />
                    </div>

                    <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--apex-gold)]/10 border border-[var(--apex-gold)]/30 text-[10px] font-black uppercase tracking-widest text-[var(--apex-gold)] mb-1">
                        <span>{team.name}</span>
                        <span>•</span>
                        <span>Mandato {currentSeason}-{currentSeason + 4}</span>
                    </div>

                    <h1 className="font-display text-2xl sm:text-3xl font-black text-white tracking-tight uppercase">
                        Compromisos Electorales
                    </h1>
                    <p className="text-xs text-slate-300/80 max-w-sm mt-1 leading-snug">
                        Elige hasta <span className="text-white font-bold">3 promesas oficiales</span> para tu gestión. Cumplirlas impulsa tu reelección.
                    </p>
                </div>

                {/* Counter Pill */}
                <div className="flex justify-between items-center px-1">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Objetivos del ciclo
                    </span>
                    <span className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-md border ${
                        selectedIds.length > 0
                            ? 'bg-[var(--apex-gold)]/15 border-[var(--apex-gold)]/40 text-[var(--apex-gold)]'
                            : 'bg-white/5 border-white/10 text-white/40'
                    }`}>
                        {selectedIds.length} de 3 seleccionadas
                    </span>
                </div>

                {/* Accessible Button Cards */}
                <div className="space-y-2.5 flex-1 flex flex-col justify-center">
                    {promises.map(promise => {
                        const isSelected = selectedIds.includes(promise.id);
                        const isDisabled = !isSelected && selectedIds.length >= 3;
                        const aligned = isPromiseAlignedWithCampaign(promise.type, electionResult?.dominantStance);

                        return (
                            <button
                                key={promise.id}
                                type="button"
                                onClick={() => togglePromise(promise.id)}
                                disabled={isDisabled}
                                aria-pressed={isSelected}
                                className={`w-full text-left py-3 px-3.5 rounded-2xl border transition-all duration-200 flex items-center justify-between gap-3 ${
                                    isSelected
                                        ? 'bg-[#151D2E] border-[var(--apex-gold)] shadow-[0_0_18px_rgba(245,200,76,0.14)] cursor-pointer'
                                        : isDisabled
                                        ? 'bg-black/20 border-white/5 opacity-40 cursor-not-allowed'
                                        : 'bg-slate-900/60 border-white/10 hover:border-white/25 hover:bg-slate-900/90 cursor-pointer active:scale-[0.99]'
                                }`}
                            >
                                <div className="flex items-center gap-3 min-w-0 flex-1">
                                    <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${
                                        isSelected
                                            ? 'bg-[var(--apex-gold)]/20 border-[var(--apex-gold)]/40'
                                            : 'bg-white/5 border-white/10'
                                    }`}>
                                        {getPromiseIcon(promise.type)}
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                                            <span className="text-[9px] font-extrabold uppercase tracking-wider text-slate-400">
                                                {getPromiseCategoryLabel(promise.type)}
                                            </span>
                                            <span className="text-[9px] font-black text-emerald-400 bg-emerald-500/10 px-1.5 py-0.2 rounded">
                                                +{promise.impact}% Aprobación
                                            </span>
                                            <span className="text-[9px] font-bold text-slate-300 bg-white/5 px-1.5 py-0.2 rounded">
                                                Plazo: {promise.deadline}
                                            </span>
                                            {aligned && (
                                                <span className="inline-flex items-center gap-0.5 text-[9px] font-black text-[var(--apex-gold)] bg-[var(--apex-gold)]/10 px-1.5 py-0.2 rounded">
                                                    <Sparkles className="w-2.5 h-2.5" />
                                                    Campaña
                                                </span>
                                            )}
                                        </div>
                                        <div className={`text-xs sm:text-sm font-bold leading-snug ${isSelected ? 'text-white' : 'text-slate-200'}`}>
                                            {promise.description}
                                        </div>
                                    </div>
                                </div>

                                <div className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-all ${
                                    isSelected
                                        ? 'bg-[var(--apex-gold)] border-[var(--apex-gold)] text-black shadow-md'
                                        : 'border-white/20 bg-black/40'
                                }`}>
                                    {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                </div>
                            </button>
                        );
                    })}
                </div>

                {/* Bottom CTA Button */}
                <div className="pt-2">
                    <button
                        type="button"
                        onClick={handleConfirm}
                        disabled={selectedIds.length === 0}
                        className={`w-full py-3.5 rounded-2xl font-black text-xs uppercase tracking-[0.18em] transition-all duration-200 flex items-center justify-center gap-2 shadow-xl ${
                            selectedIds.length > 0
                                ? 'apex-btn-gold apex-shine cursor-pointer'
                                : 'bg-white/10 text-white/30 border border-white/5 cursor-not-allowed'
                        }`}
                    >
                        <span>
                            {selectedIds.length === 0
                                ? 'Selecciona al menos 1 compromiso'
                                : `Asumir Presidencia (${selectedIds.length}/3)`}
                        </span>
                    </button>
                </div>
            </div>
        </div>
    );
};
