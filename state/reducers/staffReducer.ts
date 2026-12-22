import { GameState } from '../../types';
import { generateRandomCoach, generateCoachMarket } from '../../services/coaching';
import { generateStaffMember, generateStaffMarket, generateScout, generateScoutMarket } from '../../services/staffService';
import { evaluateStaffAttractiveness } from '../../services/staffAttractiveness';
import { computeManualScoutGain, generateScoutRecommendations } from '../../services/scoutingMissionEngine';
import { computeMedicalTreatmentCost, computeInfiltrationRelapseRisk } from '../../services/trainingRegimeEngine';
import { formatDate } from '../../utils';
import type { GameAction } from '../reducer';

// Actions handled by this reducer
type StaffAction = Extract<GameAction,
    | { type: 'HIRE_COACH' }
    | { type: 'FIRE_COACH' }
    | { type: 'RENEW_COACH' }
    | { type: 'HIRE_STAFF' }
    | { type: 'FIRE_STAFF' }
    | { type: 'RENEW_STAFF' }
    | { type: 'HIRE_SCOUT' }
    | { type: 'FIRE_SCOUT' }
    | { type: 'REFRESH_STAFF_MARKET' }
    | { type: 'SCOUT_PLAYER' }
    | { type: 'SET_SCOUT_MISSION' }
    | { type: 'SET_ACADEMY_FOCUS' }
    | { type: 'RELEASE_YOUTH_PLAYER' }
    | { type: 'SET_TRAINING_REGIME' }
    | { type: 'APPLY_MEDICAL_TREATMENT' }
    | { type: 'INFILTRATE_PLAYER' }
>;

const STAFF_KEY_BY_ROLE = {
    doctor: 'doctor',
    fitness_coach: 'fitnessCoach',
    sporting_director: 'sportingDirector',
    youth_coach: 'youthCoach',
    commercial_director: 'commercialDirector',
    global_scout_director: 'globalScoutDirector',
} as const;

const STAFF_LABEL_BY_ROLE = {
    doctor: 'Jefe Médico',
    fitness_coach: 'Preparador Físico',
    sporting_director: 'Director Deportivo',
    youth_coach: 'Director de Cantera',
    commercial_director: 'Director Comercial y Marketing',
    global_scout_director: 'Jefe de Captación Global',
} as const;

export function handleStaffAction(state: GameState, action: StaffAction): GameState {
    switch (action.type) {
        case 'HIRE_COACH': {
            const { coachId } = action.payload;
            const coachToHire = (state.availableCoaches || []).find(c => c.id === coachId);
            if (!coachToHire) return state;

            const attr = evaluateStaffAttractiveness({
                candidatePower: coachToHire.prestige,
                team: state.team,
                gameMode: state.gameMode,
                stadium: state.stadium,
                seasonHistory: state.seasonHistory,
                leagueTables: state.leagueTables,
                treasuryBalance: state.finances.balance,
            });
            if (!attr.willing) return state;

            const effectiveBonus = Math.round(coachToHire.signingBonus * attr.feeMultiplier);
            const effectiveSalary = Math.round(coachToHire.salary * attr.salaryMultiplier);
            if (state.finances.balance < effectiveBonus) {
                return state;
            }

            const signedCoach = {
                ...coachToHire,
                salary: effectiveSalary,
                signingBonus: effectiveBonus,
                contractYears: coachToHire.contractYears ?? 3,
            };
            const newBalance = state.finances.balance - effectiveBonus;
            const salaryDelta = effectiveSalary - (state.team.coach?.salary ?? 0);

            const newTeam = { ...state.team, coach: signedCoach };
            const newAllTeams = state.allTeams.map(t => t.id === newTeam.id ? newTeam : t);

            const remainingCoaches = (state.availableCoaches || []).filter(c => c.id !== coachId);
            const newMarket = [...remainingCoaches, generateRandomCoach(state.team.tier, state.team.leagueId)];

            return {
                ...state,
                team: newTeam,
                allTeams: newAllTeams,
                availableCoaches: newMarket,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    weeklyWages: Math.max(0, state.finances.weeklyWages + salaryDelta),
                    balanceHistory: [...state.finances.balanceHistory, newBalance]
                },
                newsFeed: [{
                    id: `hire_coach_${Date.now()}`,
                    headline: 'Nuevo Director Técnico',
                    body: `El club ha contratado a ${signedCoach.name} (Poder: ${signedCoach.prestige}, ${signedCoach.contractYears} años). Su estilo táctico ${signedCoach.style} promete potenciar al equipo.`,
                    date: formatDate(state.currentDate),
                    type: 'institutional' as const,
                    sourceName: 'Comunicado Oficial'
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'FIRE_COACH': {
            if (!state.team.coach) return state;

            const coach = state.team.coach;
            const yearsLeft = Math.max(1, coach.contractYears ?? 2);
            const severancePay = coach.salary * (2 + yearsLeft * 2);
            const newBalance = state.finances.balance - severancePay;

            const isCrisisValve = state.boardConfidence < 48 || coach.satisfactionLevel < 45;
            const isPopularWinner = coach.prestige >= 80 && state.boardConfidence >= 65;
            const confidenceDelta = isCrisisValve ? 4 : isPopularWinner ? -5 : 0;
            const fanDelta = isPopularWinner ? -4 : 0;

            const newTeam = { ...state.team, coach: undefined };
            const newAllTeams = state.allTeams.map(t => t.id === newTeam.id ? newTeam : t);

            return {
                ...state,
                team: newTeam,
                allTeams: newAllTeams,
                boardConfidence: Math.max(0, Math.min(100, state.boardConfidence + confidenceDelta)),
                fanApproval: {
                    ...state.fanApproval,
                    rating: Math.max(0, Math.min(100, (state.fanApproval?.rating ?? 50) + fanDelta)),
                },
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    weeklyWages: Math.max(0, state.finances.weeklyWages - coach.salary),
                    balanceHistory: [...state.finances.balanceHistory, newBalance]
                },
                newsFeed: [{
                    id: `fire_coach_${Date.now()}`,
                    headline: 'Salida del Director Técnico',
                    body: `El club rescindió el contrato de ${coach.name}. ${isCrisisValve ? 'La junta valora el golpe de timón para descomprimir la presión.' : isPopularWinner ? 'Los socios expresaron malestar por la salida inesperada del DT.' : 'La directiva busca nuevo estratega.'}`,
                    date: formatDate(state.currentDate),
                    type: 'warning' as const,
                    sourceName: 'Comunicado Oficial'
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'RENEW_COACH': {
            if (!state.team.coach) return state;
            const years = Math.max(1, Math.min(4, action.payload.years));
            const coach = state.team.coach;
            const renewalFee = Math.round(coach.salary * 2);
            if (state.finances.balance < renewalFee) return state;

            const nextSalary = Math.round(coach.salary * 1.08);
            const salaryDelta = nextSalary - coach.salary;
            const updatedCoach = {
                ...coach,
                salary: nextSalary,
                contractYears: years,
                satisfactionLevel: Math.min(100, coach.satisfactionLevel + 12),
            };
            const newTeam = { ...state.team, coach: updatedCoach };
            const newAllTeams = state.allTeams.map(t => t.id === newTeam.id ? newTeam : t);
            const newBalance = state.finances.balance - renewalFee;

            return {
                ...state,
                team: newTeam,
                allTeams: newAllTeams,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    weeklyWages: Math.max(0, state.finances.weeklyWages + salaryDelta),
                    balanceHistory: [...state.finances.balanceHistory, newBalance],
                },
                newsFeed: [{
                    id: `renew_coach_${Date.now()}`,
                    headline: `Renovación del DT ${coach.name}`,
                    body: `${coach.name} extendió su vínculo por ${years} ${years === 1 ? 'temporada' : 'temporadas'} más.`,
                    date: formatDate(state.currentDate),
                    type: 'institutional' as const,
                    sourceName: 'Comunicado Oficial'
                }, ...state.newsFeed].slice(0, 25),
            };
        }

        case 'HIRE_STAFF': {
            const { staffId } = action.payload;
            const candidate = (state.availableStaff || []).find(s => s.id === staffId);
            if (!candidate) return state;

            const attr = evaluateStaffAttractiveness({
                candidatePower: candidate.power,
                team: state.team,
                gameMode: state.gameMode,
                stadium: state.stadium,
                seasonHistory: state.seasonHistory,
                leagueTables: state.leagueTables,
                treasuryBalance: state.finances.balance,
            });
            if (!attr.willing) return state;

            const effectiveFee = Math.round(candidate.hiringFee * attr.feeMultiplier);
            const effectiveSalary = Math.round(candidate.salary * attr.salaryMultiplier);
            if (state.finances.balance < effectiveFee) return state;

            const signedCandidate = {
                ...candidate,
                hiringFee: effectiveFee,
                salary: effectiveSalary,
                contractYears: candidate.contractYears ?? 3,
            };
            const newBalance = state.finances.balance - effectiveFee;
            const currentStaff = state.clubStaff || state.team.clubStaff || {};
            const staffKey = STAFF_KEY_BY_ROLE[signedCandidate.role];
            const roleLabel = STAFF_LABEL_BY_ROLE[signedCandidate.role];
            const previousHolder = currentStaff[staffKey];
            const salaryDelta = effectiveSalary - (previousHolder?.salary ?? 0);

            const updatedStaff = { ...currentStaff, [staffKey]: signedCandidate };
            const updatedTeam = { ...state.team, clubStaff: updatedStaff };
            const updatedAllTeams = state.allTeams.map(t => t.id === updatedTeam.id ? updatedTeam : t);

            const remainingStaff = (state.availableStaff || []).filter(s => s.id !== staffId);
            const freshCandidate = generateStaffMember(signedCandidate.role, state.team.tier, state.team.leagueId);

            return {
                ...state,
                team: updatedTeam,
                allTeams: updatedAllTeams,
                clubStaff: updatedStaff,
                availableStaff: [...remainingStaff, freshCandidate],
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    weeklyWages: Math.max(0, state.finances.weeklyWages + salaryDelta),
                    balanceHistory: [...state.finances.balanceHistory, newBalance]
                },
                newsFeed: [{
                    id: `hire_staff_${Date.now()}`,
                    headline: `Nuevo ${roleLabel} Contratado`,
                    body: `${signedCandidate.name} (Poder: ${signedCandidate.power}, ${signedCandidate.contractYears} años) se incorpora como ${roleLabel}.`,
                    date: formatDate(state.currentDate),
                    type: 'institutional' as const,
                    sourceName: 'Comunicado Oficial'
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'FIRE_STAFF': {
            const { role } = action.payload;
            const currentStaff = state.clubStaff || state.team.clubStaff || {};
            const staffKey = STAFF_KEY_BY_ROLE[role];
            const staffToFire = currentStaff[staffKey];
            if (!staffToFire) return state;

            const yearsLeft = Math.max(1, staffToFire.contractYears ?? 2);
            const severancePay = staffToFire.salary * (1 + yearsLeft);
            const newBalance = state.finances.balance - severancePay;

            const updatedStaff = { ...currentStaff, [staffKey]: undefined };
            const updatedTeam = { ...state.team, clubStaff: updatedStaff };
            const updatedAllTeams = state.allTeams.map(t => t.id === updatedTeam.id ? updatedTeam : t);

            return {
                ...state,
                team: updatedTeam,
                allTeams: updatedAllTeams,
                clubStaff: updatedStaff,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    weeklyWages: Math.max(0, state.finances.weeklyWages - staffToFire.salary),
                    balanceHistory: [...state.finances.balanceHistory, newBalance]
                },
                newsFeed: [{
                    id: `fire_staff_${Date.now()}`,
                    headline: 'Rescisión de Personal',
                    body: `El club ha rescindido los servicios de ${staffToFire.name}. El puesto queda vacante en el organigrama del club.`,
                    date: formatDate(state.currentDate)
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'RENEW_STAFF': {
            const { role, years } = action.payload;
            const currentStaff = state.clubStaff || state.team.clubStaff || {};
            const staffKey = STAFF_KEY_BY_ROLE[role];
            const holder = currentStaff[staffKey];
            if (!holder) return state;

            const clampedYears = Math.max(1, Math.min(4, years));
            const renewalFee = Math.round(holder.salary * 1.5);
            if (state.finances.balance < renewalFee) return state;

            const nextSalary = Math.round(holder.salary * 1.08);
            const salaryDelta = nextSalary - holder.salary;
            const updatedHolder = {
                ...holder,
                salary: nextSalary,
                contractYears: clampedYears,
            };
            const updatedStaff = { ...currentStaff, [staffKey]: updatedHolder };
            const updatedTeam = { ...state.team, clubStaff: updatedStaff };
            const updatedAllTeams = state.allTeams.map(t => t.id === updatedTeam.id ? updatedTeam : t);
            const newBalance = state.finances.balance - renewalFee;

            return {
                ...state,
                team: updatedTeam,
                allTeams: updatedAllTeams,
                clubStaff: updatedStaff,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    weeklyWages: Math.max(0, state.finances.weeklyWages + salaryDelta),
                    balanceHistory: [...state.finances.balanceHistory, newBalance],
                },
            };
        }

        case 'HIRE_SCOUT': {
            const scout = action.payload;
            if (state.scouts.length >= 3) return state;
            if (state.scouts.some(s => s.id === scout.id)) return state;
            if (state.finances.balance < scout.hiringFee) return state;

            const newBalance = state.finances.balance - scout.hiringFee;
            const currentAvailable = state.availableScouts || [];
            const updatedAvailableScouts = currentAvailable.some(s => s.id === scout.id)
                ? [
                    ...currentAvailable.filter(s => s.id !== scout.id),
                    generateScout(state.team.tier, state.team.leagueId, scout.specialty)
                ]
                : currentAvailable;

            return {
                ...state,
                scouts: [...state.scouts, scout],
                availableScouts: updatedAvailableScouts,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    weeklyWages: Math.max(0, state.finances.weeklyWages + scout.salary),
                    balanceHistory: [...state.finances.balanceHistory, newBalance]
                },
                newsFeed: [{
                    id: `hire_scout_${Date.now()}`,
                    headline: 'Nuevo Ojeador Contratado',
                    body: `${scout.name} se une al equipo para expandir nuestra red de ojeo.`,
                    date: formatDate(state.currentDate)
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'FIRE_SCOUT': {
            const { scoutId } = action.payload;
            const scout = state.scouts.find(s => s.id === scoutId);
            if (!scout) return state;

            return {
                ...state,
                scouts: state.scouts.filter(s => s.id !== scoutId),
                finances: {
                    ...state.finances,
                    weeklyWages: Math.max(0, state.finances.weeklyWages - scout.salary),
                },
                newsFeed: [{
                    id: `fire_scout_${Date.now()}`,
                    headline: 'Ojeador Desvinculado',
                    body: `${scout.name} ha finalizado sus funciones de ojeo en el club.`,
                    date: formatDate(state.currentDate)
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'REFRESH_STAFF_MARKET': {
            if (state.lastStaffMarketRefreshWeek === state.currentWeek) {
                return state;
            }
            return {
                ...state,
                availableCoaches: generateCoachMarket(5, state.team.leagueId, state.team.tier),
                availableStaff: generateStaffMarket(state.team.tier, state.team.leagueId),
                availableScouts: generateScoutMarket(state.team.tier, state.team.leagueId),
                lastStaffMarketRefreshWeek: state.currentWeek,
            };
        }

        case 'SCOUT_PLAYER': {
            const { playerId } = action.payload;
            const currentLevel = state.scoutedPlayerIds[playerId] || 0;
            if (currentLevel >= 100) return state;

            const scoutingCost = state.team.tier === 'Top' ? 25000 : state.team.tier === 'Mid' ? 12000 : 5000;
            if (state.finances.balance < scoutingCost) return state;

            const gain = computeManualScoutGain(state.scouts || [], state.clubStaff?.globalScoutDirector);

            const newBalance = state.finances.balance - scoutingCost;
            return {
                ...state,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    balanceHistory: [...state.finances.balanceHistory, newBalance]
                },
                scoutedPlayerIds: {
                    ...state.scoutedPlayerIds,
                    [playerId]: Math.min(100, currentLevel + gain)
                }
            };
        }

        case 'SET_SCOUT_MISSION': {
            const { scoutId, mission, targetPosition } = action.payload;
            const nextScouts = (state.scouts || []).map((s) =>
                s.id === scoutId ? { ...s, mission, targetPosition } : s
            );
            const nextRecommendations = generateScoutRecommendations({
                scouts: nextScouts,
                allTeams: state.allTeams,
                userTeam: state.team,
                globalScoutDirector: state.clubStaff?.globalScoutDirector,
                currentWeek: state.currentWeek,
            });
            return {
                ...state,
                scouts: nextScouts,
                scoutRecommendations: nextRecommendations,
            };
        }

        case 'SET_ACADEMY_FOCUS': {
            return {
                ...state,
                academyFocus: action.payload.focus,
            };
        }

        case 'RELEASE_YOUTH_PLAYER': {
            const { playerId } = action.payload;
            const exists = (state.youthAcademy || []).some((p) => p.id === playerId);
            if (!exists) return state;
            return {
                ...state,
                youthAcademy: (state.youthAcademy || []).filter((p) => p.id !== playerId),
            };
        }

        case 'SET_TRAINING_REGIME': {
            return {
                ...state,
                trainingRegime: action.payload.regime,
            };
        }

        case 'APPLY_MEDICAL_TREATMENT': {
            const { playerId } = action.payload;
            const player = state.team.squad.find((p) => p.id === playerId);
            if (!player || !player.isInjured) return state;
            if (player.medicalTreatmentWeek === state.currentWeek) return state;

            const doctorPower = (state.clubStaff || state.team.clubStaff)?.doctor?.power ?? 40;
            const medicalLevel = state.team.facilities?.medicalCenter?.level ?? 1;
            const cost = computeMedicalTreatmentCost(player, doctorPower, medicalLevel);
            if (state.finances.balance < cost) return state;

            const remaining = Math.max(0, (player.injuryWeeksRemaining || 1) - 1);
            const nextSquad = state.team.squad.map((p) =>
                p.id === playerId
                    ? {
                        ...p,
                        injuryWeeksRemaining: remaining,
                        isInjured: remaining > 0,
                        medicalTreatmentWeek: state.currentWeek,
                    }
                    : p
            );
            const nextTeam = { ...state.team, squad: nextSquad };
            const nextAllTeams = state.allTeams.map((t) => (t.id === nextTeam.id ? nextTeam : t));
            const newBalance = state.finances.balance - cost;

            return {
                ...state,
                team: nextTeam,
                allTeams: nextAllTeams,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    balanceHistory: [...state.finances.balanceHistory, newBalance],
                },
                newsFeed: [{
                    id: `med_treat_${playerId}_${state.currentWeek}_${Date.now()}`,
                    headline: remaining === 0 ? `Alta Médica: ${player.name}` : `Tratamiento Especializado: ${player.name}`,
                    body: remaining === 0
                        ? `El cuerpo médico completó la rehabilitación acelerada de ${player.name}, quien ya está disponible para jugar.`
                        : `Se aplicó tratamiento regenerativo a ${player.name}. Su baja se reduce a ${remaining} semana.`,
                    date: formatDate(state.currentDate),
                    type: 'institutional' as const,
                    sourceName: 'Departamento Médico',
                }, ...state.newsFeed].slice(0, 25),
            };
        }

        case 'INFILTRATE_PLAYER': {
            const { playerId } = action.payload;
            const player = state.team.squad.find((p) => p.id === playerId);
            if (!player || !player.isInjured || (player.injuryWeeksRemaining || 1) !== 1) return state;

            const doctorPower = (state.clubStaff || state.team.clubStaff)?.doctor?.power ?? 40;
            const medicalLevel = state.team.facilities?.medicalCenter?.level ?? 1;
            const relapseRisk = computeInfiltrationRelapseRisk(doctorPower, medicalLevel);

            const nextSquad = state.team.squad.map((p) =>
                p.id === playerId
                    ? {
                        ...p,
                        isInjured: false,
                        injuryWeeksRemaining: 0,
                        infiltratedRelapseRisk: relapseRisk,
                        condition: Math.min(p.condition ?? 80, 72),
                    }
                    : p
            );
            const nextTeam = { ...state.team, squad: nextSquad };
            const nextAllTeams = state.allTeams.map((t) => (t.id === nextTeam.id ? nextTeam : t));

            return {
                ...state,
                team: nextTeam,
                allTeams: nextAllTeams,
                newsFeed: [{
                    id: `infiltrate_${playerId}_${state.currentWeek}_${Date.now()}`,
                    headline: `Infiltración Autorizada: ${player.name}`,
                    body: `${player.name} fue habilitado bajo infiltración médica para la fecha actual (${relapseRisk}% riesgo de recaída).`,
                    date: formatDate(state.currentDate),
                    type: 'warning' as const,
                    sourceName: 'Departamento Médico',
                }, ...state.newsFeed].slice(0, 25),
            };
        }

        default:
            return state;
    }
}
