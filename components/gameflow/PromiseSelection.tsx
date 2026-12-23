import React, { useState, useMemo } from 'react';
import { Team, ElectoralPromise, Stadium } from '../../types';
import { TeamLogo } from '../../data/teams/helpers';
import { Trophy, TrendingUp, ArrowRightLeft, Landmark, Coins, Check, ShieldCheck, GraduationCap } from 'lucide-react';
import type { ElectionResponse } from '../../services/gameLogic';
import type { CampaignStance } from '../../services/electionDebate';
import { isSecondDivisionLeague } from '../../services/simulation/promotionRelegation';
import { isSouthAmericanClubLeague, resolveClubFacilities } from '../../services/economy';
import { formatCurrencyShort } from '../../utils';

interface PromiseSelectionProps {
    team: Team;
    currentSeason?: number;
    electionResult?: ElectionResponse;
    onSelectionComplete: (promises: ElectoralPromise[]) => void;
}

export interface MandatePromiseContext {
    stadium?: Stadium;
    balance?: number;
    totalMandates?: number;
    recentTrophiesCount?: number;
}

export const buildMandatePromises = (
    team: Team,
    currentSeason: number = 2026,
    context?: MandatePromiseContext
): ElectoralPromise[] => {
    const isSecondDiv = isSecondDivisionLeague(team.leagueId);
    const isSouthAm = isSouthAmericanClubLeague(team.leagueId);
    const isTopTier = !isSecondDiv && team.tier === 'Top';
    const isMidTier = !isSecondDiv && team.tier === 'Mid';
    const totalMandates = context?.totalMandates ?? 1;
    const pastTrophies = context?.recentTrophiesCount ?? (team.trophyCabinet?.length ?? 0);
    const isDynasty = isTopTier && (totalMandates >= 2 || pastTrophies >= 3);

    const facilities = resolveClubFacilities(team, context?.stadium);
    const curCapacity = context?.stadium?.capacity ?? team.stadiumCapacity ?? 25000;
    const curTrain = facilities.trainingCenter.level;
    const curAcademy = facilities.youthAcademy.level;
    const curBalance = Math.round(context?.balance ?? team.budget ?? 0);
    const squadTotalValue = Math.round((team.squad || []).reduce((s, p) => s + (p.value || 0), 0));

    // 1. Sport / League Objective tailored to division & dynasty status
    const leaguePromise: ElectoralPromise = isSecondDiv
        ? {
            id: `league_goal_${currentSeason}`,
            description: 'Lograr el ascenso a Primera División',
            type: 'league_position',
            target: 'PROMOTION',
            deadline: currentSeason + 2,
            fulfilled: false,
            impact: 24
        }
        : isDynasty
            ? {
                id: `league_goal_${currentSeason}`,
                description: 'Defender la supremacía: salir campeón de Liga',
                type: 'trophy',
                target: 'League',
                deadline: currentSeason + 1,
                fulfilled: false,
                impact: 22
            }
            : isTopTier
                ? {
                    id: `league_goal_${currentSeason}`,
                    description: `Clasificar a ${isSouthAm ? 'Copa Libertadores' : 'Champions League'}`,
                    type: 'league_position',
                    target: 'CONTINENTAL',
                    deadline: currentSeason + 1,
                    fulfilled: false,
                    impact: 20
                }
                : isMidTier
                    ? {
                        id: `league_goal_${currentSeason}`,
                        description: `Clasificar a ${isSouthAm ? 'Copa Sudamericana' : 'Europa League'} / Top 6`,
                        type: 'league_position',
                        target: 6,
                        deadline: currentSeason + 2,
                        fulfilled: false,
                        impact: 18
                    }
                    : {
                        id: `league_goal_${currentSeason}`,
                        description: 'Consolidar la categoría en Primera (Top 12)',
                        type: 'league_position',
                        target: 12,
                        deadline: currentSeason + 1,
                        fulfilled: false,
                        impact: 18
                    };

    // 2. Cup / Youth / Playoff Objective
    const secondPromise: ElectoralPromise = isSecondDiv
        ? {
            id: `playoff_goal_${currentSeason}`,
            description: 'Competir en zona de Playoff / Reducido (Top 6)',
            type: 'league_position',
            target: 'PLAYOFF',
            deadline: currentSeason + 1,
            fulfilled: false,
            impact: 16
        }
        : isDynasty
            ? {
                id: `win_continental_${currentSeason}`,
                description: `Conquistar la ${isSouthAm ? 'Copa Libertadores' : 'UEFA Champions League'}`,
                type: 'trophy',
                target: 'Continental',
                deadline: currentSeason + 3,
                fulfilled: false,
                impact: 28
            }
            : isTopTier
                ? {
                    id: `win_trophy_${currentSeason}`,
                    description: 'Conquistar al menos un título oficial en el ciclo',
                    type: 'trophy',
                    target: 'Any',
                    deadline: currentSeason + 2,
                    fulfilled: false,
                    impact: 22
                }
                : {
                    id: `youth_debut_${currentSeason}`,
                    description: 'Consolidar al menos 2 titulares Sub-21 (8+ PJ)',
                    type: 'youth',
                    target: 2,
                    deadline: currentSeason + 2,
                    fulfilled: false,
                    impact: 16
                };

    // 3. Transfer / Squad Growth Objective (tracks existing star IDs so it NEVER auto-fulfills!)
    const minStarRating = isSecondDiv ? 74 : isTopTier ? 85 : 80;
    const existingStarIds = (team.squad || [])
        .filter(p => p.rating >= minStarRating)
        .map(p => p.id);

    const thirdPromise: ElectoralPromise = (isMidTier || (!isSecondDiv && !isDynasty && totalMandates >= 2))
        ? {
            id: `squad_value_${currentSeason}`,
            description: `Revalorizar la plantilla +25% (${formatCurrencyShort(Math.round(squadTotalValue * 1.25))})`,
            type: 'squad_value',
            baseline: squadTotalValue,
            target: Math.round(squadTotalValue * 1.25),
            deadline: currentSeason + 2,
            fulfilled: false,
            impact: 16
        }
        : {
            id: `star_signing_${currentSeason}`,
            description: isSecondDiv
                ? 'Incorporar un refuerzo diferencial nuevo (Media 74+)'
                : isTopTier
                    ? 'Fichar una nueva estrella mundial (Media 85+)'
                    : 'Incorporar un refuerzo nuevo de jerarquía (Media 80+)',
            type: 'transfer',
            target: minStarRating,
            baselineIds: existingStarIds,
            deadline: currentSeason + 2,
            fulfilled: false,
            impact: 16
        };

    // 4. Infrastructure Objective relative to CURRENT stadium/facilities (never auto-fulfills!)
    const nextCapTarget = Math.min(120000, curCapacity + (curCapacity >= 75000 ? 10000 : 5000));
    const fourthPromise: ElectoralPromise = (isDynasty && curTrain < 10)
        ? {
            id: `facility_train_${currentSeason}`,
            description: `Elevar Ciudad Deportiva a Nivel ${curTrain + 1}`,
            type: 'stadium',
            baseline: curTrain,
            target: `training:${curTrain + 1}`,
            deadline: currentSeason + 3,
            fulfilled: false,
            impact: 15
        }
        : (curAcademy < 10 && isSecondDiv)
            ? {
                id: `facility_academy_${currentSeason}`,
                description: `Mejorar Predio de Cantera a Nivel ${curAcademy + 1}`,
                type: 'stadium',
                baseline: curAcademy,
                target: `academy:${curAcademy + 1}`,
                deadline: currentSeason + 3,
                fulfilled: false,
                impact: 15
            }
            : curCapacity < 115000
                ? {
                    id: `expand_stadium_${currentSeason}`,
                    description: `Ampliar el estadio a ${nextCapTarget.toLocaleString()} localidades`,
                    type: 'stadium',
                    baseline: curCapacity,
                    target: nextCapTarget,
                    deadline: currentSeason + 3,
                    fulfilled: false,
                    impact: 15
                }
                : {
                    id: `facility_academy_${currentSeason}`,
                    description: `Elevar Predio de Cantera a Nivel ${Math.min(10, curAcademy + 1)}`,
                    type: 'stadium',
                    baseline: curAcademy,
                    target: `academy:${Math.min(10, curAcademy + 1)}`,
                    deadline: currentSeason + 3,
                    fulfilled: false,
                    impact: 15
                };

    // 5. Real Financial Objective relative to CURRENT balance
    const surplusTarget = curBalance < 0
        ? 0
        : curBalance + Math.max(2_000_000, Math.round(curBalance * 0.15));
    const fifthPromise: ElectoralPromise = isSecondDiv
        ? {
            id: `financial_stability_${currentSeason}`,
            description: 'Cerrar la temporada sin deuda bancaria y caja positiva',
            type: 'finances',
            baseline: curBalance,
            target: 'NO_DEBT',
            deadline: currentSeason + 1,
            fulfilled: false,
            impact: 14
        }
        : {
            id: `financial_surplus_${currentSeason}`,
            description: curBalance < 0
                ? 'Sanear las cuentas y volver a saldo positivo'
                : `Superávit real: llevar la caja a ${formatCurrencyShort(surplusTarget)}`,
            type: 'finances',
            baseline: curBalance,
            target: surplusTarget,
            deadline: currentSeason + 2,
            fulfilled: false,
            impact: 14
        };

    return [leaguePromise, secondPromise, thirdPromise, fourthPromise, fifthPromise];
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
        case 'squad_value':
            return <TrendingUp className="w-4 h-4 text-emerald-400" />;
        case 'trophy':
            return <Trophy className="w-4 h-4 text-[var(--apex-gold)]" />;
        case 'transfer':
            return <ArrowRightLeft className="w-4 h-4 text-sky-400" />;
        case 'stadium':
            return <Landmark className="w-4 h-4 text-purple-400" />;
        case 'finances':
            return <Coins className="w-4 h-4 text-amber-400" />;
        case 'youth':
            return <GraduationCap className="w-4 h-4 text-cyan-400" />;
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
        case 'youth': return 'Cantera';
        case 'squad_value': return 'Patrimonio Plantel';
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
                                                    <Check className="w-2.5 h-2.5" />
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
