import { GameState, Player, PlayerProfile, Team, CoachReport, CoachRequest, SquadRole, ContractNegotiationResult, LeagueId, GameMode } from '../types';
import { formatCurrency, formatWeeklyWage, normalizeMonetaryValue } from '../utils';
import { getExpectedWage } from '../utils/playerUtils';
import { buildContextualClubNews } from './newsEngine';
import { isSouthAmericanClubLeague } from './economy';

// --- INTERFACES ---

interface NewsResponse {
    headline: string;
    body: string;
}

import type { CampaignStance, OpponentCandidate, PresidentialStyleId } from './electionDebate';

export interface ElectionResponse {
    success: boolean;
    feedback: string;
    playerVotes?: number;
    rivals?: OpponentCandidate[];
    margin?: number;
    credibility?: number;
    dominantStance?: CampaignStance;
    suggestedStyle?: PresidentialStyleId;
    clubArchetypeLabel?: string;
    keyStrengths?: string[];
    keyWeaknesses?: string[];
    fanApprovalDelta?: number;
    boardConfidenceDelta?: number;
}

export interface NegotiationResponse {
    decision: 'accepted' | 'rejected' | 'counter';
    message: string;
    counterOffer?: number;
}

export interface OfferResponse {
    offeringTeamId: number;
    offerValue: number;
    message: string;
}

// --- TEMPLATES ---

const GENERAL_NEWS_TEMPLATES = [
    (team: string) => ({ headline: "Ambiente en el Vestuario", body: `Fuentes internas de ${team} aseguran que el ambiente en el vestuario es muy profesional de cara a los próximos compromisos.` }),
    (team: string) => ({ headline: "Entrenamiento Intensivo", body: `El cuerpo técnico de ${team} ha incrementado la carga física esta semana. Los jugadores responden bien al desafío.` }),
    (team: string) => ({ headline: "Apoyo de la Afición", body: `La venta de entradas para el próximo partido de ${team} va a buen ritmo. La afición está volcada con el proyecto.` }),
    (team: string) => ({ headline: "Rumores de Mercado", body: `Varios ojeadores han sido vistos en el último entrenamiento de ${team}, aunque el club mantiene silencio sobre posibles salidas.` }),
    (team: string) => ({ headline: "Declaraciones del Capitán", body: `El capitán de ${team} ha pedido concentración máxima: "No podemos relajarnos ni un segundo en esta liga".` }),
    (team: string) => ({ headline: "Análisis Táctico", body: `Los analistas elogian la solidez defensiva mostrada por ${team} en las últimas sesiones preparatorias.` }),
];

const MATCH_WIN_TEMPLATES = [
    (winner: string, loser: string, score: string) => ({ headline: `¡Victoria para ${winner}!`, body: `${winner} se impuso con autoridad ante ${loser} por ${score}. Tres puntos de oro para el equipo.` }),
    (winner: string, loser: string, score: string) => ({ headline: `${winner} domina el encuentro`, body: `Gran actuación de ${winner} venciendo ${score} contra ${loser}. La afición se va a casa celebrando.` }),
    (winner: string, loser: string, score: string) => ({ headline: `Triunfo trabajado de ${winner}`, body: `En un partido intenso, ${winner} logró superar a ${loser} con un marcador final de ${score}.` }),
];

const MATCH_LOSS_TEMPLATES = [
    (loser: string, winner: string, score: string) => ({ headline: `Dura derrota para ${loser}`, body: `${loser} no pudo contener a ${winner} y cayó derrotado por ${score}. Toca levantar la cabeza.` }),
    (loser: string, winner: string, score: string) => ({ headline: `${loser} tropieza`, body: `Jornada para olvidar. ${winner} superó tácticamente a ${loser}, dejando el marcador en ${score}.` }),
    (loser: string, winner: string, score: string) => ({ headline: `Decepción en ${loser}`, body: `A pesar del esfuerzo, ${loser} acabó perdiendo ${score} contra un ${winner} muy efectivo.` }),
];

const MATCH_DRAW_TEMPLATES = [
    (team1: string, team2: string, score: string) => ({ headline: `Reparto de puntos`, body: `El duelo entre ${team1} y ${team2} terminó en tablas (${score}). Un partido muy disputado.` }),
    (team1: string, team2: string, score: string) => ({ headline: `Empate reñido`, body: `${team1} y ${team2} no lograron sacarse ventaja y el marcador finalizó ${score}.` }),
    (team1: string, team2: string, score: string) => ({ headline: `Igualdad máxima`, body: `El marcador de ${score} refleja lo visto en el campo entre ${team1} y ${team2}.` }),
];

const OFFER_MESSAGES = [
    (player: string, team: string) => `Hemos seguido la progresión de ${player} y creemos que encajaría perfectamente en el esquema de ${team}.`,
    (player: string, team: string) => `${team} está muy interesado en hacerse con los servicios de ${player}. Aquí tienen nuestra oferta formal.`,
    (player: string, team: string) => `Consideramos que ${player} necesita un cambio de aires y ${team} es el lugar ideal. Esperamos su respuesta.`,
    (player: string, team: string) => `Estamos dispuestos a hacer un esfuerzo económico por ${player}. Creemos que es una oferta justa.`,
];

// --- IMPORTANT NEWS TEMPLATES (REPLACING AI) ---

const THRASHING_TEMPLATES = [
    (winner: string, loser: string, score: string) => ({ headline: `¡Baño Histórico!`, body: `${winner} aplastó a ${loser} con un contundente ${score}. Una exhibición de fútbol total que será recordada por años.` }),
    (winner: string, loser: string, score: string) => ({ headline: `Humillación en el Campo`, body: `Noche negra para ${loser}, que cayó ${score} ante un ${winner} imparable. La afición pide explicaciones.` }),
];

const UPSET_TEMPLATES = [
    (winner: string, loser: string, score: string) => ({ headline: `¡El Matagigantes!`, body: `Sorpresa mayúscula: ${winner} tumbó a ${loser} (${score}). David venció a Goliat.` }),
    (winner: string, loser: string, score: string) => ({ headline: `Campanada de la Jornada`, body: `Nadie lo esperaba, pero ${winner} se llevó los tres puntos ante ${loser} con un ${score} heroico.` }),
];

const BAD_LOSS_TEMPLATES = [
    (loser: string, winner: string, score: string) => ({ headline: `Crisis Total`, body: `${loser} toca fondo tras caer ${score} contra ${winner}. La continuidad del técnico podría estar en el aire.` }),
    (loser: string, winner: string, score: string) => ({ headline: `Vergüenza Ajena`, body: `Imagen lamentable de ${loser} en su derrota por ${score} ante ${winner}. Se esperan medidas drásticas.` }),
];

// --- NEGOTIATION TEMPLATES (REPLACING AI) ---

const NEGOTIATION_ACCEPTED_MESSAGES = [
    "La oferta nos parece justa. Aceptamos el traspaso.",
    "Trato hecho. Creemos que es lo mejor para todas las partes.",
    "Aceptamos sus condiciones. Procedan con el contrato del jugador.",
];

const NEGOTIATION_REJECTED_MESSAGES = [
    "La oferta es insultante. El jugador no está en venta por esa cantidad.",
    "No estamos interesados en vender a ese precio. Rechazado.",
    "Consideramos que el valor del jugador es mucho mayor. No hay trato.",
];

const NEGOTIATION_COUNTER_MESSAGES = [
    (amount: number) => `Estamos dispuestos a negociar, pero queremos ${formatCurrency(amount)}.`,
    (amount: number) => `Acérquense a ${formatCurrency(amount)} y podremos cerrar el trato.`,
    (amount: number) => `Nuestra valoración es de ${formatCurrency(amount)}. ¿Pueden igualarla?`,
];


// --- FUNCTIONS ---

// Genera noticias contextuales inteligentes con plantilla enriquecida (gratis/rápido)
export const generateNews = async (gameState: GameState): Promise<NewsResponse> => {
    const item = buildContextualClubNews(gameState);
    return { headline: item.headline, body: item.body };
};

// Genera reporte de partido normal con plantilla (gratis/rápido)
export const generateMatchReport = async (playerTeamName: string, opponentName: string, homeScore: number, awayScore: number, isHomeMatch: boolean): Promise<NewsResponse> => {
    const playerWon = isHomeMatch ? homeScore > awayScore : awayScore > homeScore;
    const isDraw = homeScore === awayScore;
    const scoreString = `${homeScore}-${awayScore}`;

    if (isDraw) {
        const template = MATCH_DRAW_TEMPLATES[Math.floor(Math.random() * MATCH_DRAW_TEMPLATES.length)];
        return template(playerTeamName, opponentName, scoreString);
    } else if (playerWon) {
        const template = MATCH_WIN_TEMPLATES[Math.floor(Math.random() * MATCH_WIN_TEMPLATES.length)];
        return template(playerTeamName, opponentName, scoreString);
    } else {
        const template = MATCH_LOSS_TEMPLATES[Math.floor(Math.random() * MATCH_LOSS_TEMPLATES.length)];
        return template(playerTeamName, opponentName, scoreString);
    }
};

// NUEVA FUNCIÓN: Lógica determinista para noticias importantes
export const generateImportantNews = async (context: string, detail: string): Promise<NewsResponse> => {
    // Intentamos deducir el tipo de evento del contexto (esto es un poco frágil si el contexto cambia, 
    // pero como controlamos las llamadas en App.tsx, podemos estandarizarlo).

    // En App.tsx:
    // Upset: "Victoria histórica..."
    // Thrashing: "Una goleada espectacular."
    // Bad Loss: "Una derrota humillante."

    // Extraemos nombres y score del 'detail' string si es posible, o usamos placeholders genéricos.
    // detail format: "El {TeamName} quedó {HomeScore}-{AwayScore} contra el {OpponentName}."

    // Para simplificar, si no podemos parsear perfecto, devolvemos algo genérico pero dramático.

    if (context.includes("goleada")) {
        return { headline: "¡Lluvia de Goles!", body: `${context} ${detail} Un partido para enmarcar.` };
    } else if (context.includes("derrota humillante")) {
        return { headline: "Desastre Absoluto", body: `${context} ${detail} La afición está furiosa.` };
    } else if (context.includes("histórica")) {
        return { headline: "¡Hazaña!", body: `${context} ${detail} Increíble resultado.` };
    }

    return { headline: "Noticia Destacada", body: `${context} ${detail}` };
};

// MODO SIMULADO: Elecciones (sin usar API)
export const evaluateElectionPitch = async (pitch: string, team: Team, player: PlayerProfile): Promise<ElectionResponse> => {
    // Simulación local basada en lógica del juego
    const pitchLength = pitch.trim().length;
    const hasKeywords = /gestión|táctica|fichaje|equipo|victoria|afición|proyecto/i.test(pitch);

    let baseScore = 0;

    // Puntuación por longitud del pitch
    if (pitchLength > 100) baseScore += 30;
    else if (pitchLength > 50) baseScore += 15;

    // Puntuación por palabras clave
    if (hasKeywords) baseScore += 20;

    // Puntuación por experiencia del jugador
    baseScore += player.experience * 0.5;

    // Ajuste por tier del equipo
    let threshold = 50;
    if (team.tier === 'Lower') threshold = 40; // Más fácil
    if (team.tier === 'Mid') threshold = 55;   // Medio
    if (team.tier === 'Top') threshold = 70;   // Más difícil

    const success = baseScore >= threshold;

    const feedbacks = {
        success: [
            `¡Bienvenido al ${team.name}! Tu visión y pasión nos han convencido. Esperamos grandes cosas de ti.`,
            `La junta directiva ha votado a tu favor. Tu plan para el ${team.name} es exactamente lo que necesitamos.`,
            `Impresionante presentación. El ${team.name} está en buenas manos contigo al mando.`
        ],
        failure: [
            `Apreciamos tu interés, pero la junta necesita ver un plan más detallado y convincente.`,
            `Tu propuesta no ha convencido a la mayoría de la junta. El ${team.name} requiere más experiencia.`,
            `Lamentablemente, tu visión no se alinea con los objetivos actuales del club. Inténtalo de nuevo.`
        ]
    };

    const feedback = success
        ? feedbacks.success[Math.floor(Math.random() * feedbacks.success.length)]
        : feedbacks.failure[Math.floor(Math.random() * feedbacks.failure.length)];

    return { success, feedback };
}

import { getSportingDirectorEffect } from './staffService';
import { evaluateTransferAttractiveness } from './transferAttractiveness';

export const getEstimatedClubDemand = (player: Player, buyingTeam: Team): number => {
    const value = normalizeMonetaryValue(player.value);
    const { transferDiscountPct: discountPct } = getSportingDirectorEffect(buyingTeam.clubStaff?.sportingDirector);
    const discountMultiplier = 1 - (discountPct / 100);

    const age = player.age ?? 25;
    const potential = Math.max(player.rating, player.potential ?? player.rating);
    const contractYears = player.contractYears ?? 3;

    let demandMultiplier = 1.15;
    if (player.isTransferListed) demandMultiplier -= 0.18;
    if (contractYears <= 1) demandMultiplier -= 0.22;

    // Veteran flexibility (32+): clubs ask less for transfer fee; real barrier is wage
    if (age >= 34) demandMultiplier -= 0.22;
    else if (age >= 32) demandMultiplier -= 0.14;

    // Wonderkid / Jewel Protection ("Blindaje de Joya") when under 2+ year contract
    if (age <= 22 && potential >= 85 && contractYears >= 2 && !player.isTransferListed) {
        if (player.rating >= 84 && potential >= 90) {
            demandMultiplier += 0.45; // Generational star (e.g. Yamal / Bellingham) -> near release-clause
        } else if (player.rating >= 80) {
            demandMultiplier += 0.30;
        } else if (player.rating >= 73) {
            demandMultiplier += 0.20;
        } else {
            demandMultiplier += 0.12;
        }
    }

    demandMultiplier = Math.max(0.65, demandMultiplier * discountMultiplier);
    return Math.round((value * demandMultiplier) / 100_000) * 100_000;
};

export const generateTransferNegotiationResponse = async (
    player: Player,
    offer: number,
    buyingTeam: Team,
    sellingTeam: Team,
    attempts: number = 0,
    gameMode: GameMode = 'REALISTIC',
    gameState?: GameState
): Promise<NegotiationResponse> => {
    const attractiveness = evaluateTransferAttractiveness({
        player,
        buyingTeam,
        sellingTeam,
        gameState,
        gameMode,
    });

    if (attractiveness.status === 'rejected') {
        return {
            decision: 'rejected',
            message: attractiveness.reason
        };
    }

    // 2. Paciencia del Club (3 intentos fallidos y se rompen las negociaciones)
    if (attempts >= 3) {
        return {
            decision: 'rejected',
            message: `La directiva de ${sellingTeam.name} ha perdido la paciencia tras varias propuestas insatisfactorias. Damos por concluidas las negociaciones por ${player.name}.`
        };
    }

    const value = normalizeMonetaryValue(player.value);
    const normOffer = normalizeMonetaryValue(offer);
    const targetFee = getEstimatedClubDemand(player, buyingTeam);
    const minAcceptFee = Math.round((targetFee * 0.95) / 100_000) * 100_000;
    const rejectThreshold = Math.round((targetFee * 0.60) / 100_000) * 100_000;

    if (normOffer >= minAcceptFee) {
        return {
            decision: 'accepted',
            message: `El ${sellingTeam.name} ha aceptado vuestra propuesta de ${formatCurrency(normOffer)} por el traspaso de ${player.name}. ¡Autorizan iniciar el acuerdo contractual!`
        };
    } else if (normOffer < rejectThreshold) {
        return {
            decision: 'rejected',
            message: `La directiva del ${sellingTeam.name} considera que ${formatCurrency(normOffer)} es una oferta insuficiente y ofensiva. Han decidido romper las negociaciones.`
        };
    } else {
        return {
            decision: 'counter',
            message: `El ${sellingTeam.name} no acepta ${formatCurrency(normOffer)}, pero está dispuesto a cerrar el traspaso si eleváis la propuesta a ${formatCurrency(targetFee)}.`,
            counterOffer: targetFee
        };
    }
};

// LÓGICA DE FASE 2: Negociación de contrato con el agente del jugador
export const generatePlayerContractNegotiationResponse = async (
    player: Player,
    wageOffer: number,
    contractYears: number,
    role: SquadRole,
    signingBonus: number,
    buyingTeam: Team,
    gameMode: GameMode = 'REALISTIC',
    options?: { isRenewal?: boolean; gameState?: GameState }
): Promise<ContractNegotiationResult> => {
    const attractiveness = !options?.isRenewal
        ? evaluateTransferAttractiveness({
            player,
            buyingTeam,
            gameState: options?.gameState,
            gameMode,
        })
        : null;

    if (attractiveness?.status === 'rejected') {
        return {
            decision: 'rejected',
            message: attractiveness.reason
        };
    }

    const baseExpectedWage = getExpectedWage(player, buyingTeam.tier, role, buyingTeam.leagueId);
    const expectedWage = Math.round((baseExpectedWage * (attractiveness?.wageMultiplier ?? 1)) / 500) * 500;
    const normWage = Math.max(1, wageOffer);
    const normBonus = normalizeMonetaryValue(signingBonus, 0);
    const wageRatio = normWage / Math.max(1, expectedWage);
    
    // Rol incompatible para jugadores de alta valoración o convencibles
    if (attractiveness?.requiresKeyRole && role !== 'Key' && role !== 'FirstTeam') {
        return {
            decision: 'rejected',
            message: `${player.name} solo aceptará este desafío si le garantizás un rol de Titular Habitual o Jugador Clave.`
        };
    }
    if (player.rating >= 82 && (role === 'Prospect' || (player.rating >= 86 && role === 'Rotation'))) {
        return {
            decision: 'rejected',
            message: `Mi cliente (${player.name}) es un futbolista consagrado. No aceptará un rol secundario como "${role === 'Prospect' ? 'Joven Promesa' : 'Rotación'}". Exige ser titular habitual o jugador clave.`
        };
    }

    // Evaluación económica
    const sportingDirector = buyingTeam.clubStaff?.sportingDirector;
    const directorWageHelp = sportingDirector && sportingDirector.power >= 75 ? 0.05 : 0;
    const requiredBonusWeeks = attractiveness?.signingBonusWeeks ? attractiveness.signingBonusWeeks : 10;
    const hasGoodBonus = normBonus >= (expectedWage * requiredBonusWeeks);

    if (wageRatio >= (1.0 - directorWageHelp) || (wageRatio >= (0.90 - directorWageHelp) && hasGoodBonus)) {
        return {
            decision: 'accepted',
            message: `¡Trato hecho! Las condiciones contractuales (${formatWeeklyWage(normWage)} por ${contractYears} año${contractYears > 1 ? 's' : ''}) satisfacen plenamente a ${player.name}. ¡Listos para firmar!`
        };
    } else if (wageRatio < 0.70) {
        return {
            decision: 'rejected',
            message: `La propuesta salarial de ${formatWeeklyWage(normWage)} semanales está muy por debajo de las pretensiones de ${player.name}. El representante da por rotas las negociaciones.`
        };
    } else {
        const targetWage = Math.round((expectedWage * 1.05) / 500) * 500;
        const targetYears = contractYears < 2 ? 3 : contractYears;
        const targetBonus = Math.round(expectedWage * 8);
        return {
            decision: 'counter',
            message: `Estamos cerca de un acuerdo. ${player.name} solicita ${formatWeeklyWage(targetWage)} y una prima de fichaje de ${formatCurrency(targetBonus)} para comprometerse formalmente.`,
            counterOffer: {
                wage: targetWage,
                contractYears: targetYears,
                role: (role === 'Prospect' && player.rating >= 75) ? 'Rotation' : role,
                signingBonus: targetBonus
            }
        };
    }
};

// LÓGICA DE CONTRAOFERTAS PARA OFERTAS RECIBIDAS DE OTROS CLUBES
export const generateCounterOfferDecision = async (
    player: Player,
    counterValue: number,
    originalOffer: number,
    buyerTeam: Team
): Promise<{ decision: 'accepted' | 'counter' | 'rejected'; message: string; newOfferValue?: number }> => {
    const pVal = normalizeMonetaryValue(player.value);
    const normCounter = normalizeMonetaryValue(counterValue);
    const buyerBudget = normalizeMonetaryValue(buyerTeam.transferBudget);
    const ratioToVal = normCounter / Math.max(100_000, pVal);
    
    if (normCounter <= buyerBudget * 1.15 && ratioToVal <= 1.35) {
        return {
            decision: 'accepted',
            message: `El ${buyerTeam.name} acepta vuestras exigencias y pagará ${formatCurrency(normCounter)} por el traspaso de ${player.name}.`
        };
    } else if (ratioToVal > 1.85 || normCounter > buyerBudget * 1.5) {
        return {
            decision: 'rejected',
            message: `El ${buyerTeam.name} considera inaceptable pedir ${formatCurrency(normCounter)} y cancela su interés por ${player.name}.`
        };
    } else {
        const newOffer = Math.min(buyerBudget, Math.round(((originalOffer + normCounter) / 2)));
        return {
            decision: 'counter',
            message: `El ${buyerTeam.name} no alcanza los ${formatCurrency(normCounter)}, pero ofrece una contrapropuesta final de ${formatCurrency(newOffer)}.`,
            newOfferValue: newOffer
        };
    }
};

export const generateTransferOffer = async (player: Player, sellingTeam: Team, potentialBuyers: Team[]): Promise<OfferResponse | null> => {
    // Normalizar valor del jugador a moneda real
    const pValue = normalizeMonetaryValue(player.value);

    let viableBuyers = potentialBuyers.filter(t => {
        const budget = normalizeMonetaryValue(t.transferBudget);
        return budget >= pValue * 0.70;
    });

    // Si ningún club directo cumple presupuesto, recurrir a clubes de élite o divisiones superiores
    if (viableBuyers.length === 0) {
        viableBuyers = potentialBuyers.filter(t => t.tier === 'Top' || t.tier === 'Mid');
    }

    if (viableBuyers.length === 0) return null;

    const buyer = viableBuyers[Math.floor(Math.random() * viableBuyers.length)];
    // Oferta realista: entre el 85% y el 125% del valor de mercado, potenciada si el club vendedor tiene un Director Deportivo top
    const directorBonus = sellingTeam.clubStaff?.sportingDirector ? (sellingTeam.clubStaff.sportingDirector.power / 400) : 0;
    const variance = 0.85 + directorBonus + (Math.random() * 0.35);
    const offerValue = Math.round(pValue * variance);
    const msgTemplate = OFFER_MESSAGES[Math.floor(Math.random() * OFFER_MESSAGES.length)];

    return {
        offeringTeamId: buyer.id,
        offerValue: Math.max(50_000, offerValue),
        message: msgTemplate(player.name, buyer.name)
    };
};

export const generatePlayerOfTheWeekNews = async (player: Player, teamName: string, opponentName: string, resultString: string): Promise<NewsResponse> => {
    // Lógica Local
    return {
        headline: `¡${player.name} deslumbra!`,
        body: `Actuación estelar de ${player.name} (Val: ${formatCurrency(player.value)}) en el partido contra ${opponentName}. Los aficionados del ${teamName} corearon su nombre tras el ${resultString}.`
    };
};

// --- COACH REPORT SYSTEM ---

const COACH_SATISFACTION_MESSAGES = [
    "Estoy muy satisfecho con el rendimiento del equipo y el apoyo de la directiva.",
    "El equipo está trabajando bien, aunque siempre hay margen de mejora.",
    "Me preocupa la falta de profundidad en ciertas posiciones clave.",
    "La moral está baja y necesitamos resultados urgentes para revertir la situación.",
    "Siento que mis peticiones no están siendo escuchadas. La relación con la junta es tensa."
];

export const generateCoachReport = (gameState: GameState): CoachReport => {
    const coach = gameState.team.coach;
    if (!coach) {
        return {
            summary: "No hay director técnico contratado.",
            satisfaction: 0,
            requests: [],
            tacticalUpdate: "Sin dirección táctica.",
            promotions: []
        };
    }

    // 1. Calculate satisfaction based on league position and board confidence
    const playerTeamRow = gameState.leagueTables[gameState.team.leagueId]?.find(row => row.teamId === gameState.team.id);
    const position = playerTeamRow?.position || 10;
    
    // Simple logic: league standing, board confidence & promise fulfillment affect DT satisfaction
    let satisfaction = coach.satisfactionLevel;
    if (position <= 3) satisfaction += 2;
    else if (position >= 15) satisfaction -= 3;

    const prevAnswered = gameState.coachReport?.answeredRequests || {};
    const promisedCount = Object.values(prevAnswered).filter(v => v === 'PROMISE').length;
    const delegatedCount = Object.values(prevAnswered).filter(v => v === 'DELEGATE').length;
    if (promisedCount > 0) satisfaction += 1;
    if (delegatedCount > 0 && position > 10) satisfaction -= 2;
    if ((gameState.boardConfidence ?? 70) < 40) satisfaction -= 3;
    
    // 2. Tactical update based on style
    const tacticalUpdate = `Estamos implementando un sistema de ${coach.style} con formación ${coach.preferredFormation}. El equipo se está adaptando a la intensidad solicitada.`;

    // 3. Requests based on squad holes (Simplificado)
    const requests: CoachRequest[] = [];
    const positions: Player['position'][] = ['POR', 'DEF', 'CEN', 'DEL'];
    
    positions.forEach(pos => {
        const count = gameState.team.squad.filter(p => p.position === pos).length;
        const avgRating = gameState.team.squad.filter(p => p.position === pos).reduce((s, p) => s + p.rating, 0) / (count || 1);
        
        if (count < 3 || (count < 5 && pos !== 'POR' && avgRating < 70)) {
            requests.push({
                id: `req_${Date.now()}_${pos}`,
                position: pos,
                minRating: Math.floor(avgRating + 5),
                reason: count < 3 ? `Falta de efectivos en la línea ${pos}.` : `Necesitamos más calidad en ${pos}.`,
                priority: count < 2 ? 'critical' : 'important'
            });
        }
    });

    // 4. Academy Promotions (Random chance based on youthDevelopment)
    const promotions: Player[] = [];
    if (gameState.youthAcademy.length > 0 && Math.random() * 100 < coach.youthDevelopment / 2) {
        const candidate = gameState.youthAcademy[Math.floor(Math.random() * gameState.youthAcademy.length)];
        if (candidate.rating > 65) {
            promotions.push(candidate);
        }
    }

    // 5. Summary message
    const satisfactionIdx = Math.max(0, Math.min(4, Math.floor((100 - satisfaction) / 20)));
    const summary = COACH_SATISFACTION_MESSAGES[satisfactionIdx];

    return {
        summary,
        satisfaction: Math.max(0, Math.min(100, satisfaction)),
        requests: requests.slice(0, 2), // Max 2 requests per week
        tacticalUpdate,
        promotions
    };
};
