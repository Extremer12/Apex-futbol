import { GameState, NewsItem, PresidentialDilemma } from '../types';
import { getMoraleLabel, getMoraleValue } from './morale';
import { formatDate } from '../utils';
import { getRegionalFinancialScale } from './economy';

/**
 * Generates a contextual weekly presidential dilemma on weekend turns when none is active.
 * Cadence: roughly every 4 weeks or immediately upon clear sporting/academy/social triggers.
 */
export function maybeGenerateWeeklyDilemma(
    state: GameState,
    matchOutcome: 'win' | 'draw' | 'loss' | null
): PresidentialDilemma | null {
    if (state.activeDilemma) return state.activeDilemma;
    if (state.currentTurn !== 'weekend' || state.currentWeek < 3) return null;

    const usedIds = new Set(state.triggeredEventIds || []);
    const scale = getRegionalFinancialScale(state.team.leagueId);
    const bonusCost = Math.round(650_000 * scale);
    const commercialGain = Math.round(900_000 * scale);

    // Trigger 1: Coach under pressure after poor form or loss with low confidence
    const tableRow = (state.leagueTables?.[state.team.leagueId] || []).find(r => r.teamId === state.team.id);
    const recentLosses = (tableRow?.form || []).slice(0, 3).filter(f => f === 'L').length;
    const coachId = `dilemma_coach_${state.season}_${Math.floor(state.currentWeek / 6)}`;
    if ((recentLosses >= 2 || (matchOutcome === 'loss' && state.boardConfidence < 55)) && !usedIds.has(coachId)) {
        const coachName = state.team.coach?.name || 'el entrenador';
        return {
            id: coachId,
            category: 'sporting',
            title: 'Presión sobre el Cuerpo Técnico',
            subtitle: 'Sala de Prensa · Vestuario',
            description: `Tras los últimos tropiezos, la prensa cuestiona el planteo de ${coachName}. El plantel y los socios esperan una señal clara de conducción.`,
            createdWeek: state.currentWeek,
            createdSeason: state.season,
            choices: [
                {
                    id: 'back_coach',
                    label: 'Respaldar públicamente al DT',
                    impactHint: '+Moral del plantel · -3 Directiva',
                    moraleDelta: 12,
                    boardConfidenceDelta: -3,
                    fanApprovalDelta: 2,
                    newsHeadline: `Respaldo presidencial a ${coachName}`,
                    newsBody: `La dirigencia salió a bancar el proyecto futbolístico de ${coachName} y pidió unidad en el vestuario.`,
                },
                {
                    id: 'demand_results',
                    label: 'Exigir reacción inmediata en privado',
                    impactHint: '+5 Directiva · -6 Moral',
                    boardConfidenceDelta: 5,
                    moraleDelta: -6,
                    newsHeadline: `Cumbre reservada con ${coachName}`,
                    newsBody: `La presidencia exigió respuestas rápidas en cancha ante la comisión directiva.`,
                },
                {
                    id: 'open_evaluation',
                    label: 'Evaluar alternativas ante los socios',
                    impactHint: '+4 Socios · -10 Moral',
                    fanApprovalDelta: 4,
                    moraleDelta: -10,
                    boardConfidenceDelta: -2,
                    newsHeadline: 'La Junta analiza el ciclo técnico',
                    newsBody: `El club dejó abierta la evaluación del cuerpo técnico de cara a las próximas fechas.`,
                },
            ],
        };
    }

    // Trigger 2: Academy prospect knocking on the door
    const topProspect = [...(state.youthAcademy || [])]
        .filter(p => p.age <= 20 && p.potential >= 76)
        .sort((a, b) => b.potential - a.potential)[0];
    const academyId = `dilemma_academy_${state.season}_${topProspect?.id || 0}`;
    if (topProspect && state.currentWeek % 4 === 0 && !usedIds.has(academyId)) {
        return {
            id: academyId,
            category: 'academy',
            title: `${topProspect.name} pide lugar en Primera`,
            subtitle: `Cantera · ${topProspect.position} (${topProspect.rating} OVR / ${topProspect.potential} POT)`,
            description: `La joya juvenil ${topProspect.name} destaca en Reserva y su entorno presiona por minutos o una mejora salarial.`,
            createdWeek: state.currentWeek,
            createdSeason: state.season,
            choices: [
                {
                    id: 'promote_prospect',
                    label: 'Promover al Primer Equipo',
                    impactHint: `Sube a Primera · +5 Socios`,
                    promoteYouthId: topProspect.id,
                    fanApprovalDelta: 5,
                    moraleDelta: 5,
                    newsHeadline: `${topProspect.name} asciende al Primer Equipo`,
                    newsBody: `La presidencia apostó por las inferiores y promovió a ${topProspect.name} (${topProspect.rating} OVR) al plantel profesional.`,
                },
                {
                    id: 'keep_reserve',
                    label: 'Sostener su proceso en Reserva',
                    impactHint: '+4 Directiva · Sin cambios',
                    boardConfidenceDelta: 4,
                    fanApprovalDelta: -1,
                    newsHeadline: `${topProspect.name} seguirá en Reserva`,
                    newsBody: `El club optó por llevar con calma la maduración de ${topProspect.name} antes de su salto definitivo.`,
                },
            ],
        };
    }

    // Trigger 3: Periodic institutional / commercial / social dilemma every 5 weeks
    if (state.currentWeek % 5 !== 0) return null;

    const periodicIndex = Math.floor(state.currentWeek / 5) % 2;
    const periodicId = `dilemma_inst_${state.season}_w${state.currentWeek}`;
    if (usedIds.has(periodicId)) return null;

    if (periodicIndex === 0) {
        return {
            id: periodicId,
            category: 'market',
            title: 'Premio Extraordinario o Resguardo Financiero',
            subtitle: 'Gestión Económica · Vestuario',
            description: `Los referentes del plantel proponen fijar un premio colectivo especial por objetivos del semestre.`,
            createdWeek: state.currentWeek,
            createdSeason: state.season,
            choices: [
                {
                    id: 'approve_bonus',
                    label: 'Aprobar incentivo de vestuario',
                    impactHint: `+10 Moral · +4 Socios`,
                    balanceDelta: -bonusCost,
                    moraleDelta: 10,
                    fanApprovalDelta: 4,
                    newsHeadline: 'Acuerdo de premios con el plantel',
                    newsBody: `La comisión directiva acordó incentivos deportivos con los referentes para potenciar el tramo decisivo.`,
                },
                {
                    id: 'protect_treasury',
                    label: 'Priorizar equilibrio presupuestario',
                    impactHint: '+6 Directiva · -4 Moral',
                    boardConfidenceDelta: 6,
                    moraleDelta: -4,
                    newsHeadline: 'Firmeza presupuestaria en la tesorería',
                    newsBody: `La presidencia rechazó premios extraordinarios para cuidar las arcas y el Fair Play Financiero.`,
                },
            ],
        };
    }

    return {
        id: periodicId,
        category: 'institutional',
        title: 'Propuesta de Evento Comercial Internacional',
        subtitle: 'Marketing · Relación Institucional',
        description: `Una marca global ofrece organizar un evento promocional con el primer equipo esta semana.`,
        createdWeek: state.currentWeek,
        createdSeason: state.season,
        choices: [
            {
                id: 'accept_event',
                label: 'Aceptar activación comercial',
                impactHint: `+Caja · +3 Directiva · -3 Moral`,
                balanceDelta: commercialGain,
                boardConfidenceDelta: 3,
                moraleDelta: -3,
                newsHeadline: 'Activación comercial internacional del club',
                newsBody: `El club sumó ingresos extraordinarios tras encabezar una jornada promocional de marca.`,
            },
            {
                id: 'prioritize_training',
                label: 'Rechazar y priorizar descanso',
                impactHint: '+6 Moral · +3 Socios',
                moraleDelta: 6,
                fanApprovalDelta: 3,
                boardConfidenceDelta: -2,
                newsHeadline: 'El club prioriza la preparación deportiva',
                newsBody: `La presidencia desestimó compromisos comerciales para proteger el descanso del plantel.`,
            },
        ],
    };
}

/**
 * Applies a chosen option from an active presidential dilemma to GameState.
 */
export function resolvePresidentialDilemma(state: GameState, choiceId: string): GameState {
    const dilemma = state.activeDilemma;
    if (!dilemma) return state;

    const choice = dilemma.choices.find(c => c.id === choiceId);
    if (!choice) return state;

    let nextBalance = state.finances.balance + (choice.balanceDelta || 0);
    nextBalance = Math.max(-50_000_000, Math.round(nextBalance));

    const nextBoardConfidence = Math.max(0, Math.min(100, state.boardConfidence + (choice.boardConfidenceDelta || 0)));
    const nextFanRating = Math.max(0, Math.min(100, state.fanApproval.rating + (choice.fanApprovalDelta || 0)));

    let nextSquad = state.team.squad;
    let nextReserve = state.youthAcademy || [];
    if (choice.promoteYouthId) {
        const prospect = nextReserve.find(p => p.id === choice.promoteYouthId);
        if (prospect) {
            nextReserve = nextReserve.filter(p => p.id !== choice.promoteYouthId);
            nextSquad = [...nextSquad, { ...prospect, preferredRole: 'Rotation' }];
        }
    }

    if (choice.moraleDelta) {
        const delta = choice.moraleDelta;
        nextSquad = nextSquad.map(p => {
            const cur = getMoraleValue(p.morale);
            const updated = Math.max(10, Math.min(100, cur + delta));
            return { ...p, morale: getMoraleLabel(updated) };
        });
    }

    const teamMoraleVal = getMoraleValue(state.team.teamMorale);
    const nextTeamMorale = choice.moraleDelta
        ? getMoraleLabel(Math.max(10, Math.min(100, teamMoraleVal + choice.moraleDelta)))
        : state.team.teamMorale;

    const updatedTeam = {
        ...state.team,
        squad: nextSquad,
        teamMorale: nextTeamMorale,
    };

    const newsItem: NewsItem = {
        id: `dilemma_news_${Date.now()}`,
        headline: choice.newsHeadline,
        body: choice.newsBody,
        date: formatDate(state.currentDate),
        type: 'institutional',
        sourceName: 'Despacho Presidencial',
    };

    const existingIds = state.triggeredEventIds || [];
    const nextTriggered = existingIds.includes(dilemma.id) ? existingIds : [...existingIds, dilemma.id];

    return {
        ...state,
        team: updatedTeam,
        allTeams: state.allTeams.map(t => (t.id === updatedTeam.id ? updatedTeam : t)),
        youthAcademy: nextReserve,
        boardConfidence: nextBoardConfidence,
        fanApproval: {
            ...state.fanApproval,
            rating: nextFanRating,
        },
        finances: {
            ...state.finances,
            balance: nextBalance,
            balanceHistory: [...state.finances.balanceHistory, nextBalance],
        },
        newsFeed: [newsItem, ...state.newsFeed].slice(0, 30),
        triggeredEventIds: nextTriggered,
        activeDilemma: null,
    };
}
