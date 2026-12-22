import React, { useState, useMemo, useCallback } from 'react';
import { GameState, Coach, StaffMember, Scout, ClubStaff, Player, ScoutMissionType, AcademyFocus, TrainingRegime } from '../../types';
import { GameAction } from '../../state/reducer';
import { formatCurrencyShort } from '../../utils';
import { generateCoachReport } from '../../services/gameLogic';
import { SCOUT_MISSION_LABELS } from '../../services/scoutingMissionEngine';
import {
    TRAINING_REGIMES,
    computeMedicalTreatmentCost,
    computeInfiltrationRelapseRisk,
} from '../../services/trainingRegimeEngine';
import {
    getDoctorEffect,
    getFitnessEffect,
    getSportingDirectorEffect,
    getYouthCoachEffect,
    getCoachEffect,
    getCommercialDirectorEffect,
    getGlobalScoutDirectorEffect,
    generateScoutMarket,
    VACANT_STAFF_POWER
} from '../../services/staffService';
import {
    Users,
    Stethoscope,
    Dumbbell,
    Briefcase,
    Award,
    Search,
    GraduationCap,
    HeartPulse,
    UserPlus,
    UserMinus,
    MessageSquare,
    Info,
    Activity,
    TrendingUp,
    Globe
} from 'lucide-react';
import { useToast } from '../common/ToastProvider';
import { ModalFireState, StaffTabKey, STYLE_ES } from './staff/staffUiTypes';
import { StaffFireModal, StaffGuideModal } from './staff/StaffModals';
import { StaffCommandTab, AreaChiefItem } from './staff/StaffCommandTab';
import { StaffCandidateModal, MarketRoleType } from './staff/StaffCandidateModal';
import { CoachMeetingModal } from '../ui/CoachMeetingModal';
import { PlayerAvatar } from '../ui/PlayerAvatar';
import { StatCell, EmptyState } from './transfers/TransferUI';

interface StaffScreenProps {
    gameState: GameState;
    dispatch: React.Dispatch<GameAction>;
}

const ROLE_TITLES: Record<MarketRoleType, string> = {
    coach: 'Director Técnico',
    doctor: 'Jefe Médico',
    fitness_coach: 'Preparador Físico',
    sporting_director: 'Director Deportivo',
    youth_coach: 'Director de Cantera',
    commercial_director: 'Director Comercial',
    global_scout_director: 'Jefe de Captación Global',
    scout: 'Ojeador',
};

export const StaffScreen: React.FC<StaffScreenProps> = React.memo(({ gameState, dispatch }) => {
    const {
        scouts,
        finances,
        team,
        allTeams,
        availableCoaches = [],
        availableStaff = [],
        availableScouts,
        scoutedPlayerIds = {},
        scoutRecommendations = [],
        academyFocus = 'BALANCED',
        trainingRegime = 'BALANCED',
        youthAcademy = [],
        currentWeek,
        lastStaffMarketRefreshWeek
    } = gameState;
    const { showToast } = useToast();

    const [activeTab, setActiveTab] = useState<StaffTabKey>('ORGANIGRAM');
    const [marketRole, setMarketRole] = useState<MarketRoleType | null>(null);
    const [fireModal, setFireModal] = useState<ModalFireState | null>(null);
    const [isCoachMeetingOpen, setIsCoachMeetingOpen] = useState(false);
    const [isGuideOpen, setIsGuideOpen] = useState(false);

    const clubStaff: ClubStaff = gameState.clubStaff || team.clubStaff || {};
    const { doctor, fitnessCoach, sportingDirector, youthCoach, commercialDirector, globalScoutDirector } = clubStaff;
    const coach = team.coach;

    // Persist weekly report if already present in GameState; fallback safely if starting Week 0
    const activeCoachReport = useMemo(
        () => gameState.coachReport || generateCoachReport(gameState),
        [gameState.coachReport, gameState.team.coach, gameState.team.squad.length, gameState.currentWeek]
    );

    const facilities = team.facilities;
    const doctorEffect = useMemo(() => getDoctorEffect(doctor, facilities?.medicalCenter?.level ?? 1), [doctor, facilities?.medicalCenter?.level]);
    const fitnessEffect = useMemo(() => getFitnessEffect(fitnessCoach, facilities?.trainingCenter?.level ?? 1), [fitnessCoach, facilities?.trainingCenter?.level]);
    const sportingEffect = useMemo(() => getSportingDirectorEffect(sportingDirector), [sportingDirector]);
    const youthEffect = useMemo(() => getYouthCoachEffect(youthCoach, facilities?.youthAcademy?.level ?? 1), [youthCoach, facilities?.youthAcademy?.level]);
    const coachEffect = useMemo(() => getCoachEffect(coach, facilities?.trainingCenter?.level ?? 1), [coach, facilities?.trainingCenter?.level]);
    const commercialEffect = useMemo(() => getCommercialDirectorEffect(commercialDirector, facilities?.commercialComplex?.level ?? 1), [commercialDirector, facilities?.commercialComplex?.level]);
    const globalScoutEffect = useMemo(() => getGlobalScoutDirectorEffect(globalScoutDirector), [globalScoutDirector]);

    const staffAveragePower = useMemo(() => {
        const powers = [
            coach?.prestige ?? VACANT_STAFF_POWER,
            doctor?.power ?? VACANT_STAFF_POWER,
            fitnessCoach?.power ?? VACANT_STAFF_POWER,
            sportingDirector?.power ?? VACANT_STAFF_POWER,
            youthCoach?.power ?? VACANT_STAFF_POWER,
            commercialDirector?.power ?? VACANT_STAFF_POWER,
            globalScoutDirector?.power ?? VACANT_STAFF_POWER,
        ];
        return Math.round(powers.reduce((a, b) => a + b, 0) / powers.length);
    }, [coach, doctor, fitnessCoach, sportingDirector, youthCoach, commercialDirector, globalScoutDirector]);

    const totalWeeklyStaffWages = useMemo(() => {
        return (coach?.salary ?? 0)
            + (doctor?.salary ?? 0)
            + (fitnessCoach?.salary ?? 0)
            + (sportingDirector?.salary ?? 0)
            + (youthCoach?.salary ?? 0)
            + (commercialDirector?.salary ?? 0)
            + (globalScoutDirector?.salary ?? 0)
            + scouts.reduce((sum, s) => sum + s.salary, 0);
    }, [coach, doctor, fitnessCoach, sportingDirector, youthCoach, commercialDirector, globalScoutDirector, scouts]);

    const injuredPlayers = useMemo(
        () => (team.squad || []).filter(p => p.isInjured),
        [team.squad]
    );

    const fatiguedPlayers = useMemo(
        () => [...(team.squad || [])]
            .filter(p => !p.isInjured)
            .sort((a, b) => (a.condition ?? 100) - (b.condition ?? 100))
            .slice(0, 8),
        [team.squad]
    );

    const avgSquadCondition = useMemo(() => {
        if (!team.squad || team.squad.length === 0) return 100;
        const sum = team.squad.reduce((acc, p) => acc + (p.condition ?? 100), 0);
        return Math.round(sum / team.squad.length);
    }, [team.squad]);

    // O(1) player lookup index for scouted reports
    const scoutedEntries = useMemo(() => {
        const ids = Object.keys(scoutedPlayerIds);
        if (ids.length === 0) return [];
        const playerLookup = new Map<number, { player: Player; teamName: string }>();
        for (const t of allTeams) {
            for (const p of t.squad) {
                playerLookup.set(p.id, { player: p, teamName: t.name });
            }
        }
        return ids
            .map(idStr => {
                const pid = Number(idStr);
                const found = playerLookup.get(pid);
                if (!found) return null;
                return {
                    ...found,
                    progress: scoutedPlayerIds[pid] || 0,
                };
            })
            .filter((entry): entry is { player: Player; teamName: string; progress: number } => entry !== null)
            .sort((a, b) => b.progress - a.progress || b.player.rating - a.player.rating)
            .slice(0, 12);
    }, [scoutedPlayerIds, allTeams]);

    const resolvedRecommendations = useMemo(() => {
        if (!scoutRecommendations || scoutRecommendations.length === 0) return [];
        const playerLookup = new Map<number, { player: Player; teamName: string }>();
        for (const t of allTeams) {
            for (const p of t.squad) {
                playerLookup.set(p.id, { player: p, teamName: t.name });
            }
        }
        return scoutRecommendations
            .map((rec) => {
                const found = playerLookup.get(rec.playerId);
                if (!found) return null;
                return { rec, ...found };
            })
            .filter((x): x is { rec: typeof scoutRecommendations[number]; player: Player; teamName: string } => x !== null);
    }, [scoutRecommendations, allTeams]);

    const scoutPool = useMemo(
        () => (availableScouts && availableScouts.length > 0 ? availableScouts : generateScoutMarket(team.tier, team.leagueId)),
        [availableScouts, team.tier, team.leagueId]
    );

    const hiredScoutIds = useMemo(() => new Set(scouts.map(s => s.id)), [scouts]);

    const filteredStaffCandidates = useMemo(() => {
        if (!marketRole || marketRole === 'coach' || marketRole === 'scout') return [];
        return availableStaff.filter(s => s.role === marketRole);
    }, [availableStaff, marketRole]);

    const currentStaffForModal = useMemo(() => {
        if (marketRole === 'doctor') return doctor;
        if (marketRole === 'fitness_coach') return fitnessCoach;
        if (marketRole === 'sporting_director') return sportingDirector;
        if (marketRole === 'youth_coach') return youthCoach;
        if (marketRole === 'commercial_director') return commercialDirector;
        if (marketRole === 'global_scout_director') return globalScoutDirector;
        return undefined;
    }, [marketRole, doctor, fitnessCoach, sportingDirector, youthCoach, commercialDirector, globalScoutDirector]);

    const canRefreshMarket = lastStaffMarketRefreshWeek !== currentWeek;

    const handleApprovePromotion = useCallback((player: Player) => {
        dispatch({ type: 'PROMOTE_YOUTH', payload: player.id });
        showToast(`${player.name} fue promovido al primer equipo.`, 'success');
    }, [dispatch, showToast]);

    const handleHireCoach = useCallback((c: Coach) => {
        dispatch({ type: 'HIRE_COACH', payload: { coachId: c.id } });
        showToast(`${c.name} es el nuevo Director Técnico.`, 'success');
    }, [dispatch, showToast]);

    const handleHireStaff = useCallback((s: StaffMember) => {
        dispatch({ type: 'HIRE_STAFF', payload: { staffId: s.id } });
        showToast(`${s.name} se incorporó al cuerpo técnico.`, 'success');
    }, [dispatch, showToast]);

    const handleHireScout = useCallback((sc: Scout) => {
        if (scouts.length >= 3) {
            showToast('Ya tienes el máximo de 3 ojeadores activos.', 'error');
            return;
        }
        dispatch({ type: 'HIRE_SCOUT', payload: sc });
        showToast(`${sc.name} se unió a la red de ojeo.`, 'success');
    }, [dispatch, scouts.length, showToast]);

    const handleRefreshMarket = useCallback(() => {
        if (!canRefreshMarket) return;
        dispatch({ type: 'REFRESH_STAFF_MARKET' });
        showToast('Cartera de candidatos renovada para esta semana.', 'info');
    }, [canRefreshMarket, dispatch, showToast]);

    const confirmFire = useCallback(() => {
        if (!fireModal) return;
        if (fireModal.type === 'coach') {
            dispatch({ type: 'FIRE_COACH' });
            showToast(`${fireModal.name} dejó el cargo.`, 'info');
        } else if (fireModal.type === 'staff' && fireModal.role) {
            dispatch({ type: 'FIRE_STAFF', payload: { role: fireModal.role } });
            showToast(`${fireModal.name} fue desvinculado.`, 'info');
        } else if (fireModal.type === 'scout' && fireModal.scoutId) {
            dispatch({ type: 'FIRE_SCOUT', payload: { scoutId: fireModal.scoutId } });
            showToast(`${fireModal.name} dejó la red de ojeo.`, 'info');
        }
        setFireModal(null);
    }, [fireModal, dispatch, showToast]);

    return (
        <div className="p-3 sm:p-5 md:p-6 space-y-4 pb-24 animate-fade-in max-w-5xl mx-auto">
            {/* Compact Header */}
            <header className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl font-black text-white tracking-tight">Personal</h1>
                    <span className="text-xs font-bold text-slate-400 truncate block">
                        {team.name} · Cuerpo técnico, ojeo y sanidad
                    </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    <button
                        type="button"
                        onClick={() => setIsGuideOpen(true)}
                        title="Impacto del cuerpo técnico"
                        aria-label="Ver impacto del cuerpo técnico"
                        className="w-10 h-10 rounded-2xl bg-[#0D1220] border border-white/10 hover:border-[var(--apex-gold)]/40 flex items-center justify-center text-slate-400 hover:text-[var(--apex-gold)] transition-colors cursor-pointer"
                    >
                        <Info className="w-4 h-4" />
                    </button>
                    <div className="px-3 py-2 rounded-2xl bg-[#0D1220] border border-white/10 text-right">
                        <span className="text-xs text-slate-300 font-bold uppercase tracking-wider block leading-none mb-1">Nivel Staff</span>
                        <span className="text-sm font-black text-[var(--apex-gold)] leading-none tabular-nums">
                            {staffAveragePower}/100
                        </span>
                    </div>
                </div>
            </header>

            {/* Sticky Tab Navigation */}
            <nav className="sticky top-0 z-20 -mx-3 sm:mx-0 px-3 sm:px-0 py-1.5 bg-[var(--apex-darker,#070A13)]/95 backdrop-blur">
                <div className="grid grid-cols-4 gap-1 p-1 bg-white/5 rounded-2xl" role="tablist" aria-label="Secciones de personal">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'ORGANIGRAM'}
                        onClick={() => setActiveTab('ORGANIGRAM')}
                        className={`min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            activeTab === 'ORGANIGRAM'
                                ? 'bg-[var(--apex-gold)] text-slate-950 font-black'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Users className="w-3.5 h-3.5 hidden sm:inline" />
                        <span>Comando</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'SCOUTING'}
                        onClick={() => setActiveTab('SCOUTING')}
                        className={`min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            activeTab === 'SCOUTING'
                                ? 'bg-[var(--apex-gold)] text-slate-950 font-black'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Search className="w-3.5 h-3.5 hidden sm:inline" />
                        <span>Ojeo ({scouts.length}/3)</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'ACADEMY'}
                        onClick={() => setActiveTab('ACADEMY')}
                        className={`min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            activeTab === 'ACADEMY'
                                ? 'bg-[var(--apex-gold)] text-slate-950 font-black'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <GraduationCap className="w-3.5 h-3.5 hidden sm:inline" />
                        <span>Cantera ({youthAcademy.length})</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'MEDICAL'}
                        onClick={() => setActiveTab('MEDICAL')}
                        className={`relative min-h-[44px] px-2 rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            activeTab === 'MEDICAL'
                                ? 'bg-[var(--apex-gold)] text-slate-950 font-black'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <HeartPulse className="w-3.5 h-3.5 hidden sm:inline" />
                        <span>Enfermería</span>
                        {injuredPlayers.length > 0 && (
                            <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-xs font-black flex items-center justify-center ${
                                activeTab === 'MEDICAL'
                                    ? 'bg-slate-950 text-rose-400'
                                    : 'bg-rose-500/20 text-rose-400'
                            }`}>
                                {injuredPlayers.length}
                            </span>
                        )}
                    </button>
                </div>
            </nav>

            {/* 4 Compact KPIs */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <StatCell label="Nivel Staff" value={`${staffAveragePower}/100`} accent="text-[var(--apex-gold)]" />
                <StatCell label="Salarios/sem" value={formatCurrencyShort(totalWeeklyStaffWages)} />
                <StatCell
                    label="Condición media"
                    value={`${avgSquadCondition}%`}
                    accent={avgSquadCondition >= 85 ? 'text-emerald-400' : avgSquadCondition >= 70 ? 'text-amber-400' : 'text-rose-400'}
                />
                <StatCell
                    label="Enfermería"
                    value={injuredPlayers.length === 0 ? '100% Sano' : `${injuredPlayers.length} bajas`}
                    accent={injuredPlayers.length === 0 ? 'text-emerald-400' : 'text-rose-400'}
                />
            </div>

            {/* TAB 1: COMANDO (DT HERO + MOSAICOS 2x3) */}
            {activeTab === 'ORGANIGRAM' && (
                <StaffCommandTab
                    coach={coach}
                    coachPower={coach?.prestige ?? VACANT_STAFF_POWER}
                    coachImpactChip={`${coachEffect.lineRatingBonus >= 0 ? '+' : ''}${coachEffect.lineRatingBonus} nivel táctico`}
                    coachSynergyLabel={coachEffect.synergyLabel}
                    areaChiefs={[
                        {
                            role: 'doctor',
                            title: 'Jefe Médico',
                            subtitle: 'Prevención y recuperación',
                            member: doctor,
                            power: doctor?.power ?? VACANT_STAFF_POWER,
                            impactChip: `${doctorEffect.injuryReductionPct >= 0 ? `-${doctorEffect.injuryReductionPct}%` : `+${Math.abs(doctorEffect.injuryReductionPct)}%`} lesiones`,
                            description: doctorEffect.description,
                            synergyLabel: doctorEffect.synergyLabel,
                            accentText: 'text-rose-300',
                            accentBg: 'bg-rose-500/10 border-rose-400/30',
                        },
                        {
                            role: 'fitness_coach',
                            title: 'Prep. Físico',
                            subtitle: 'Resistencia y fatiga',
                            member: fitnessCoach,
                            power: fitnessCoach?.power ?? VACANT_STAFF_POWER,
                            impactChip: `-${fitnessEffect.fatigueResistancePct}% fatiga`,
                            description: fitnessEffect.description,
                            synergyLabel: fitnessEffect.synergyLabel,
                            accentText: 'text-amber-300',
                            accentBg: 'bg-amber-500/10 border-amber-400/30',
                        },
                        {
                            role: 'sporting_director',
                            title: 'Dir. Deportivo',
                            subtitle: 'Negociación de fichajes',
                            member: sportingDirector,
                            power: sportingDirector?.power ?? VACANT_STAFF_POWER,
                            impactChip: `-${sportingEffect.transferDiscountPct}% compras`,
                            description: sportingEffect.description,
                            accentText: 'text-sky-300',
                            accentBg: 'bg-sky-500/10 border-sky-400/30',
                        },
                        {
                            role: 'youth_coach',
                            title: 'Dir. Cantera',
                            subtitle: 'Formación de juveniles',
                            member: youthCoach,
                            power: youthCoach?.power ?? VACANT_STAFF_POWER,
                            impactChip: `+${youthEffect.academyBonusPoints} POT`,
                            description: youthEffect.description,
                            synergyLabel: youthEffect.synergyLabel,
                            accentText: 'text-violet-300',
                            accentBg: 'bg-violet-500/10 border-violet-400/30',
                        },
                        {
                            role: 'commercial_director',
                            title: 'Dir. Comercial',
                            subtitle: 'Patrocinios y Marketing',
                            member: commercialDirector,
                            power: commercialDirector?.power ?? VACANT_STAFF_POWER,
                            impactChip: `+${commercialEffect.revenueBoostPct}% ingresos`,
                            description: commercialEffect.description,
                            synergyLabel: commercialEffect.synergyLabel,
                            accentText: 'text-amber-200',
                            accentBg: 'bg-amber-500/10 border-amber-400/30',
                        },
                        {
                            role: 'global_scout_director',
                            title: 'Captación Global',
                            subtitle: 'Red internacional',
                            member: globalScoutDirector,
                            power: globalScoutDirector?.power ?? VACANT_STAFF_POWER,
                            impactChip: `+${globalScoutEffect.scoutingSpeedBonusPct}% ojeo`,
                            description: globalScoutEffect.description,
                            accentText: 'text-emerald-300',
                            accentBg: 'bg-emerald-500/10 border-emerald-400/30',
                        },
                    ] as AreaChiefItem[]}
                    onOpenMarket={(role) => setMarketRole(role)}
                    onOpenCoachMeeting={() => setIsCoachMeetingOpen(true)}
                    onRenewCoach={() => {
                        if (!coach) return;
                        dispatch({ type: 'RENEW_COACH', payload: { years: 3 } });
                        showToast(`Contrato de ${coach.name} renovado por 3 temporadas.`, 'success');
                    }}
                    onRenewStaff={(role) => {
                        dispatch({ type: 'RENEW_STAFF', payload: { role, years: 3 } });
                        showToast('Contrato renovado por 3 temporadas.', 'success');
                    }}
                    onRequestFire={(fire) => setFireModal(fire)}
                />
            )}

            {/* TAB 2: SCOUTING NETWORK */}
            {activeTab === 'SCOUTING' && (
                <div className="space-y-4">
                    <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Search className="w-4 h-4 text-sky-400" />
                                <h2 className="text-sm font-black text-white uppercase tracking-wider">Red de Ojeo ({scouts.length}/3)</h2>
                            </div>
                            {scouts.length < 3 && (
                                <button
                                    type="button"
                                    onClick={() => setMarketRole('scout')}
                                    className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-[var(--apex-gold)] hover:brightness-110 text-slate-950 text-xs font-black transition-all cursor-pointer"
                                >
                                    <UserPlus className="w-3.5 h-3.5" />
                                    <span>Contratar Ojeador</span>
                                </button>
                            )}
                        </div>

                        {scouts.length === 0 ? (
                            <EmptyState
                                icon={<Search className="w-6 h-6" />}
                                title="Sin ojeadores activos"
                                text="Contrata hasta 3 especialistas para revelar automáticamente el potencial de futbolistas rivales cada semana."
                            />
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                                {scouts.map(sc => (
                                    <div key={sc.id} className="p-3.5 rounded-2xl border border-white/10 bg-white/[0.02] flex flex-col justify-between gap-3">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="text-sm font-black text-white truncate">{sc.name}</div>
                                                <span className="inline-block mt-1 px-2 py-0.5 rounded-md bg-sky-500/15 text-sky-300 text-xs font-bold">
                                                    Especialidad: {sc.specialty || 'General'}
                                                </span>
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => setFireModal({
                                                    type: 'scout',
                                                    scoutId: sc.id,
                                                    name: sc.name,
                                                    roleLabel: 'Ojeador',
                                                    weeklySalary: sc.salary,
                                                    severanceCost: 0
                                                })}
                                                title="Desvincular ojeador"
                                                className="p-1.5 rounded-lg border border-white/10 text-slate-400 hover:text-rose-400 hover:border-rose-500/30 transition-colors shrink-0 cursor-pointer"
                                            >
                                                <UserMinus className="w-3.5 h-3.5" />
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/5 text-xs">
                                            <div>
                                                <span className="text-slate-300 block">Eficiencia</span>
                                                <span className="font-black text-[var(--apex-gold)] tabular-nums">{sc.efficiency}%</span>
                                            </div>
                                            <div>
                                                <span className="text-slate-300 block">Precisión</span>
                                                <span className="font-black text-emerald-400 tabular-nums">{sc.accuracy}%</span>
                                            </div>
                                        </div>

                                        <div className="space-y-1.5 pt-2 border-t border-white/5">
                                            <label className="text-xs text-slate-400 block font-semibold">Mandato activo</label>
                                            <select
                                                value={sc.mission || (sc.specialty === 'Youth' ? 'WONDERKIDS' : 'FIRST_TEAM')}
                                                onChange={(e) => dispatch({
                                                    type: 'SET_SCOUT_MISSION',
                                                    payload: { scoutId: sc.id, mission: e.target.value as ScoutMissionType, targetPosition: sc.targetPosition }
                                                })}
                                                className="apex-input min-h-[38px] text-xs font-bold bg-[#0D1220] text-white"
                                            >
                                                {(Object.keys(SCOUT_MISSION_LABELS) as ScoutMissionType[]).map((m) => (
                                                    <option key={m} value={m}>{SCOUT_MISSION_LABELS[m]}</option>
                                                ))}
                                            </select>
                                            <div className="grid grid-cols-5 gap-1">
                                                {(['ALL', 'POR', 'DEF', 'CEN', 'DEL'] as const).map((pos) => {
                                                    const activePos = (sc.targetPosition || 'ALL') === pos;
                                                    return (
                                                        <button
                                                            key={pos}
                                                            type="button"
                                                            onClick={() => dispatch({
                                                                type: 'SET_SCOUT_MISSION',
                                                                payload: {
                                                                    scoutId: sc.id,
                                                                    mission: sc.mission || (sc.specialty === 'Youth' ? 'WONDERKIDS' : 'FIRST_TEAM'),
                                                                    targetPosition: pos === 'ALL' ? undefined : pos,
                                                                }
                                                            })}
                                                            className={`py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                                                                activePos
                                                                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                                                                    : 'bg-white/[0.02] border-white/10 text-slate-400 hover:text-white'
                                                            }`}
                                                        >
                                                            {pos === 'ALL' ? 'Todo' : pos}
                                                        </button>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        <div className="text-xs text-slate-400">
                                            Salario: <strong className="text-white tabular-nums">{formatCurrencyShort(sc.salary)}</strong>/sem
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Hallazgos Recomendados por Misiones */}
                    <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <h2 className="text-sm font-black text-white uppercase tracking-wider">Hallazgos Recomendados</h2>
                            <span className="text-xs text-slate-400 font-bold">{resolvedRecommendations.length} hallazgos</span>
                        </div>
                        {resolvedRecommendations.length === 0 ? (
                            <p className="text-xs text-slate-400 py-3 text-center">
                                Asigná misiones a tus ojeadores para recibir informes automáticos cada 1–2 semanas.
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {resolvedRecommendations.map(({ rec, player, teamName }) => (
                                    <div key={rec.id} className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2.5">
                                        <div className="flex items-center justify-between gap-2.5">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <PlayerAvatar player={player} size="sm" />
                                                <div className="min-w-0">
                                                    <div className="text-xs font-black text-white truncate">{player.name}</div>
                                                    <div className="text-xs text-slate-400 truncate">
                                                        {player.position} · {player.age}a · {teamName}
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="text-sm font-black text-[var(--apex-gold)] tabular-nums shrink-0">
                                                {player.rating}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between text-xs tabular-nums">
                                            <span className="text-emerald-300 font-bold">
                                                POT {rec.estimatedPotentialRange[0]}–{rec.estimatedPotentialRange[1]}
                                            </span>
                                            <span className="text-slate-300 font-semibold">
                                                {formatCurrencyShort(player.value)}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-1.5 pt-0.5">
                                            <button
                                                type="button"
                                                onClick={() => dispatch({ type: 'SET_VIEWING_PLAYER', payload: player })}
                                                className="flex-1 min-h-[44px] rounded-xl bg-[var(--apex-gold)]/15 hover:bg-[var(--apex-gold)]/25 border border-[var(--apex-gold)]/35 text-xs font-bold text-amber-200 cursor-pointer"
                                            >
                                                Ver / Fichar
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => dispatch({ type: 'SCOUT_PLAYER', payload: { playerId: player.id } })}
                                                className="min-h-[44px] px-3 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                                            >
                                                Ojear
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Recent Scouting Reports */}
                    <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-black text-white uppercase tracking-wider">Informes de Seguimiento</h2>
                            <span className="text-xs text-slate-400 font-bold">{Object.keys(scoutedPlayerIds).length} jugadores</span>
                        </div>

                        {scoutedEntries.length === 0 ? (
                            <p className="text-xs text-slate-400 py-4 text-center">
                                Tus ojeadores aún no han emitido informes. Contrata un ojeador o inicia un seguimiento desde Fichajes.
                            </p>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {scoutedEntries.map(({ player, teamName, progress }) => (
                                    <button
                                        key={player.id}
                                        type="button"
                                        onClick={() => dispatch({ type: 'SET_VIEWING_PLAYER', payload: player })}
                                        className="p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.05] border border-white/10 text-left transition-colors cursor-pointer space-y-2"
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="text-xs font-black text-white truncate">{player.name}</div>
                                                <div className="text-xs text-slate-400 truncate">
                                                    {player.position} · {teamName}
                                                </div>
                                            </div>
                                            <span className={`text-xs font-black px-2 py-0.5 rounded-lg shrink-0 tabular-nums ${
                                                progress >= 100
                                                    ? 'bg-emerald-500/15 text-emerald-400'
                                                    : 'bg-[var(--apex-gold)]/15 text-[var(--apex-gold)]'
                                            }`}>
                                                {progress}%
                                            </span>
                                        </div>
                                        <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full rounded-full ${progress >= 100 ? 'bg-emerald-500' : 'bg-[var(--apex-gold)]'}`}
                                                style={{ width: `${progress}%` }}
                                            />
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* TAB 2.5: ACADEMY MANAGEMENT */}
            {activeTab === 'ACADEMY' && (
                <div className="space-y-4">
                    <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <GraduationCap className="w-4 h-4 text-violet-400" />
                                <h2 className="text-sm font-black text-white uppercase tracking-wider">Foco Formativo de Cantera</h2>
                            </div>
                            <span className="text-xs font-bold text-violet-300">+{youthEffect.academyBonusPoints} POT</span>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {([
                                { id: 'BALANCED' as AcademyFocus, label: 'Equilibrado' },
                                { id: 'DEFENSE_GK' as AcademyFocus, label: 'Defensa y Arco' },
                                { id: 'CREATIVE_MID' as AcademyFocus, label: 'Mediocampo' },
                                { id: 'FORWARDS' as AcademyFocus, label: 'Delanteros' },
                            ]).map((opt) => {
                                const active = academyFocus === opt.id;
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => {
                                            dispatch({ type: 'SET_ACADEMY_FOCUS', payload: { focus: opt.id } });
                                            showToast(`Foco de cantera actualizado: ${opt.label}.`, 'info');
                                        }}
                                        className={`min-h-[44px] px-3 py-2 rounded-xl border text-xs font-extrabold transition-colors cursor-pointer ${
                                            active
                                                ? 'bg-violet-500/20 border-violet-400/60 text-white'
                                                : 'bg-white/[0.02] border-white/10 text-slate-300 hover:border-white/25'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between">
                            <h2 className="text-sm font-black text-white uppercase tracking-wider">Promesas en Reserva ({youthAcademy.length})</h2>
                        </div>
                        {youthAcademy.length === 0 ? (
                            <EmptyState
                                icon={<GraduationCap className="w-6 h-6 text-violet-400" />}
                                title="Sin juveniles en reserva"
                                text="Las nuevas camadas llegarán al inicio de cada temporada según tu Director de Cantera y el Predio."
                            />
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                {youthAcademy.map((yp) => (
                                    <div key={yp.id} className="p-3.5 rounded-2xl bg-white/[0.02] border border-white/10 space-y-2.5">
                                        <div className="flex items-start justify-between gap-2">
                                            <div className="min-w-0">
                                                <div className="text-sm font-black text-white truncate">{yp.name}</div>
                                                <div className="text-xs text-slate-400">{yp.position} · {yp.age} años</div>
                                            </div>
                                            <div className="text-right shrink-0 tabular-nums">
                                                <span className="text-sm font-black text-white block leading-none">{yp.rating}</span>
                                                <span className="text-xs font-bold text-emerald-300">POT {yp.potential}</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 pt-1">
                                            <button
                                                type="button"
                                                onClick={() => handleApprovePromotion(yp)}
                                                className="flex-1 min-h-[40px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-xs font-bold text-emerald-200 cursor-pointer"
                                            >
                                                Promover
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    dispatch({ type: 'RELEASE_YOUTH_PLAYER', payload: { playerId: yp.id } });
                                                    showToast(`${yp.name} fue liberado de la reserva.`, 'info');
                                                }}
                                                className="min-h-[40px] px-3 rounded-xl bg-white/5 hover:bg-rose-500/15 border border-white/10 hover:border-rose-400/30 text-xs font-bold text-slate-300 hover:text-rose-300 cursor-pointer"
                                            >
                                                Liberar
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* TAB 3: MEDICAL & PHYSICAL CONDITION */}
            {activeTab === 'MEDICAL' && (
                <div className="space-y-4">
                    {/* Régimen Semanal de Entrenamiento */}
                    <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <Activity className="w-4 h-4 text-[var(--apex-gold)]" />
                                <h2 className="text-sm font-black text-white uppercase tracking-wider">Régimen Semanal de Entrenamiento</h2>
                            </div>
                            <span className="text-xs font-bold text-amber-300">
                                {TRAINING_REGIMES[trainingRegime].label}
                            </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                            {(Object.keys(TRAINING_REGIMES) as TrainingRegime[]).map((rKey) => {
                                const meta = TRAINING_REGIMES[rKey];
                                const active = trainingRegime === rKey;
                                return (
                                    <button
                                        key={rKey}
                                        type="button"
                                        onClick={() => {
                                            dispatch({ type: 'SET_TRAINING_REGIME', payload: { regime: rKey } });
                                            showToast(`Régimen semanal: ${meta.label}.`, 'info');
                                        }}
                                        className={`min-h-[68px] p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-1.5 ${
                                            active
                                                ? 'bg-amber-500/15 border-amber-400/60 text-white'
                                                : 'bg-white/[0.02] border-white/10 text-slate-300 hover:border-white/25'
                                        }`}
                                    >
                                        <span className="text-xs font-black uppercase tracking-wider">{meta.label}</span>
                                        <div className="flex flex-wrap gap-1">
                                            {meta.pills.map((pill) => (
                                                <span
                                                    key={pill}
                                                    className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                                                        active ? 'bg-amber-500/20 text-amber-200' : 'bg-white/5 text-slate-300'
                                                    }`}
                                                >
                                                    {pill}
                                                </span>
                                            ))}
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="apex-card p-4 rounded-2xl space-y-2">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Stethoscope className="w-4 h-4 text-rose-400" />
                                    <span className="text-xs font-black text-white uppercase tracking-wider">Área Médica</span>
                                </div>
                                <span className={`text-xs font-black tabular-nums ${
                                    (doctor?.power ?? VACANT_STAFF_POWER) >= 85
                                        ? 'text-emerald-400'
                                        : (doctor?.power ?? VACANT_STAFF_POWER) >= 70
                                            ? 'text-sky-400'
                                            : (doctor?.power ?? VACANT_STAFF_POWER) >= 55
                                                ? 'text-amber-400'
                                                : 'text-rose-400'
                                }`}>
                                    {doctor?.power ?? VACANT_STAFF_POWER} PTS
                                </span>
                            </div>
                            <p className="text-xs text-slate-400 leading-relaxed">{doctorEffect.description}</p>
                            <div className="grid grid-cols-2 gap-2 pt-1">
                                <StatCell
                                    label="Riesgo lesiones"
                                    value={doctorEffect.injuryReductionPct >= 0 ? `-${doctorEffect.injuryReductionPct}%` : `+${Math.abs(doctorEffect.injuryReductionPct)}%`}
                                    accent={doctorEffect.injuryReductionPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}
                                />
                                <StatCell label="Cura acelerada 2x" value={`${doctorEffect.recoveryBonusChance}%`} accent="text-sky-400" />
                            </div>
                        </div>

                        <div className="apex-card p-4 rounded-2xl space-y-2">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Dumbbell className="w-4 h-4 text-amber-400" />
                                    <span className="text-xs font-black text-white uppercase tracking-wider">Preparación Física</span>
                                </div>
                                <span className={`text-xs font-black tabular-nums ${
                                    (fitnessCoach?.power ?? VACANT_STAFF_POWER) >= 85
                                        ? 'text-emerald-400'
                                        : (fitnessCoach?.power ?? VACANT_STAFF_POWER) >= 70
                                            ? 'text-sky-400'
                                            : (fitnessCoach?.power ?? VACANT_STAFF_POWER) >= 55
                                                ? 'text-amber-400'
                                                : 'text-rose-400'
                                }`}>
                                    {fitnessCoach?.power ?? VACANT_STAFF_POWER} PTS
                                </span>
                            </div>
                            <p className="text-xs text-slate-400 leading-relaxed">{fitnessEffect.description}</p>
                            <div className="grid grid-cols-2 gap-2 pt-1">
                                <StatCell label="Resistencia 90'" value={`-${fitnessEffect.fatigueResistancePct}% fatiga`} accent="text-emerald-400" />
                                <StatCell label="Recuperación" value={`+${12 + fitnessEffect.weeklyRecoveryBonus}/sem`} accent="text-amber-400" />
                            </div>
                        </div>
                    </div>

                    {/* Active Injuries */}
                    <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <HeartPulse className="w-4 h-4 text-rose-400" />
                                <h2 className="text-sm font-black text-white uppercase tracking-wider">
                                    Parte Médico ({injuredPlayers.length} {injuredPlayers.length === 1 ? 'baja' : 'bajas'})
                                </h2>
                            </div>
                        </div>

                        {injuredPlayers.length === 0 ? (
                            <EmptyState
                                icon={<HeartPulse className="w-6 h-6 text-emerald-400" />}
                                title="Enfermería vacía"
                                text="Todo el plantel se encuentra físicamente disponible para el entrenador."
                            />
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {injuredPlayers.map(p => {
                                    const weeks = p.injuryWeeksRemaining || 1;
                                    const docPower = doctor?.power ?? VACANT_STAFF_POWER;
                                    const medLevel = facilities?.medicalCenter?.level ?? 1;
                                    const treatCost = computeMedicalTreatmentCost(p, docPower, medLevel);
                                    const alreadyTreated = p.medicalTreatmentWeek === currentWeek;
                                    const canAffordTreat = finances.balance >= treatCost && !alreadyTreated;
                                    const relapseRisk = computeInfiltrationRelapseRisk(docPower, medLevel);

                                    return (
                                        <div
                                            key={p.id}
                                            className="p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/25 space-y-2.5"
                                        >
                                            <button
                                                type="button"
                                                onClick={() => dispatch({ type: 'SET_VIEWING_PLAYER', payload: p })}
                                                className="w-full flex items-center justify-between text-left cursor-pointer"
                                            >
                                                <div className="min-w-0">
                                                    <span className="text-sm font-black text-white truncate block">{p.name}</span>
                                                    <span className="text-xs text-slate-300">{p.position} · {p.rating} OVR</span>
                                                </div>
                                                <span className="text-xs font-black text-rose-300 shrink-0 tabular-nums">
                                                    {weeks} sem
                                                </span>
                                            </button>

                                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                                <button
                                                    type="button"
                                                    disabled={!canAffordTreat}
                                                    onClick={() => {
                                                        dispatch({ type: 'APPLY_MEDICAL_TREATMENT', payload: { playerId: p.id } });
                                                        showToast(`Tratamiento aplicado a ${p.name}.`, 'success');
                                                    }}
                                                    className={`flex-1 min-h-[38px] px-2.5 rounded-xl text-xs font-bold border transition-colors ${
                                                        canAffordTreat
                                                            ? 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/40 text-sky-200 cursor-pointer'
                                                            : 'bg-white/5 border-white/10 text-slate-400 cursor-not-allowed'
                                                    }`}
                                                >
                                                    {alreadyTreated ? 'Tratado esta semana' : `Tratamiento · ${formatCurrencyShort(treatCost)}`}
                                                </button>
                                                {weeks === 1 && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            dispatch({ type: 'INFILTRATE_PLAYER', payload: { playerId: p.id } });
                                                            showToast(`${p.name} infiltrado (${relapseRisk}% recaída).`, 'info');
                                                        }}
                                                        className="min-h-[38px] px-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-xs font-bold text-amber-200 cursor-pointer"
                                                    >
                                                        Infiltrar ({relapseRisk}%)
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Squad Physical Load Monitor */}
                    <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Activity className="w-4 h-4 text-amber-400" />
                                <h2 className="text-sm font-black text-white uppercase tracking-wider">Estado Físico del Plantel</h2>
                            </div>
                            <span className="text-xs text-slate-400 font-bold">Mayor desgaste</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {fatiguedPlayers.map(p => {
                                const cond = Math.round(p.condition ?? 100);
                                return (
                                    <div key={p.id} className="p-2.5 rounded-xl bg-white/[0.02] border border-white/10 space-y-1.5">
                                        <div className="flex items-center justify-between text-xs">
                                            <span className="font-bold text-white truncate">{p.name} <span className="text-slate-300">({p.position})</span></span>
                                            <span className={`font-black tabular-nums ${
                                                cond >= 80 ? 'text-emerald-400' : cond >= 60 ? 'text-amber-400' : 'text-rose-400'
                                            }`}>
                                                {cond}%
                                            </span>
                                        </div>
                                        <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
                                            <div
                                                className={`h-full rounded-full ${
                                                    cond >= 80 ? 'bg-emerald-500' : cond >= 60 ? 'bg-amber-500' : 'bg-rose-500'
                                                }`}
                                                style={{ width: `${cond}%` }}
                                            />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            )}

            {/* Candidate Market Modal */}
            <StaffCandidateModal
                isOpen={marketRole !== null}
                roleType={marketRole}
                roleTitle={marketRole ? ROLE_TITLES[marketRole] : ''}
                balance={finances.balance}
                team={team}
                gameMode={gameState.gameMode}
                stadium={gameState.stadium}
                seasonHistory={gameState.seasonHistory}
                leagueTables={gameState.leagueTables}
                currentCoach={coach}
                currentStaff={currentStaffForModal}
                coachCandidates={availableCoaches}
                staffCandidates={filteredStaffCandidates}
                scoutCandidates={scoutPool}
                hiredScoutIds={hiredScoutIds}
                canRefreshMarket={canRefreshMarket}
                onRefreshMarket={handleRefreshMarket}
                onClose={() => setMarketRole(null)}
                onHireCoach={handleHireCoach}
                onHireStaff={handleHireStaff}
                onHireScout={handleHireScout}
            />

            {/* Fire Confirmation Modal */}
            <StaffFireModal
                fireModal={fireModal}
                onClose={() => setFireModal(null)}
                onConfirmFire={confirmFire}
            />

            {/* Impact Guide Modal */}
            <StaffGuideModal
                isOpen={isGuideOpen}
                onClose={() => setIsGuideOpen(false)}
            />

            {/* Coach Meeting Modal */}
            {coach && (
                <CoachMeetingModal
                    isOpen={isCoachMeetingOpen}
                    onClose={() => setIsCoachMeetingOpen(false)}
                    report={activeCoachReport}
                    coachName={coach.name}
                    onApprovePromotion={handleApprovePromotion}
                    dispatch={dispatch}
                    squadSize={team.squad.length}
                    balance={finances.balance}
                />
            )}
        </div>
    );
});
