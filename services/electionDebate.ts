import { Team, PlayerProfile, GameState } from '../types';
import { getTeamStadium } from '../data/stadiums';
import { getRegionalFinancialScale } from './economy';
import { getRegionalMediaSource } from './newsEngine';

export type ClubElectoralArchetype = 'giant' | 'developer' | 'rebuilding';
export type CampaignStance = 'institutional' | 'youth' | 'ambitious' | 'evasive';
export type DebateCategory = 'ambition' | 'financial' | 'tactical' | 'social' | 'youth' | 'infrastructure';
export type ReactionType = 'aplauso' | 'golpe' | 'equilibrio' | 'tibieza' | 'contradiccion' | 'polemica';
export type PresidentialStyleId = 'Equilibrado' | 'Canterano' | 'Galáctico' | 'Pragmático';

export interface ClubElectoralProfile {
    archetype: ClubElectoralArchetype;
    label: string;
    subtitle: string;
    voterPriorities: string[];
    weights: Record<CampaignStance, number>;
    starPlayerName: string;
    starPlayerAge: number;
    youthProspectName: string;
    stadiumName: string;
    realisticOfferLabel: string;
    primaryGoalLabel: string;
    mediaOutlet: string;
}

export interface DebateOption {
    id: string;
    text: string;
    stance: CampaignStance;
    icon: string;
    shortTag?: string;
}

export interface DebateQuestion {
    id: number;
    question: string;
    category: DebateCategory;
    categoryLabel: string;
    journalistOutlet: string;
    contextNote: string;
    options: DebateOption[];
}

export interface OpponentCandidate {
    id: string;
    name: string;
    listName: string;
    stance: Exclude<CampaignStance, 'evasive'>;
    stanceLabel: string;
    pitch: string;
    votes: number;
    color: string;
}

export interface DebateHistoryEntry {
    questionId: number;
    category: DebateCategory;
    chosenOption: DebateOption;
    voteDelta: number;
    reactionType: ReactionType;
    headline: string;
}

export interface DebateStepState {
    playerVotes: number;
    rivals: OpponentCandidate[];
    undecided: number;
    credibility: number;
    evasiveCount: number;
    coherenceAwarded: boolean;
    stanceCounts: Record<CampaignStance, number>;
    history: DebateHistoryEntry[];
}

export interface DebateAnswerOutcome {
    nextState: DebateStepState;
    voteDelta: number;
    reactionType: ReactionType;
    headline: string;
    reactionDetail: string;
}

export interface DebateResult {
    success: boolean;
    playerVotes: number;
    rivals: OpponentCandidate[];
    margin: number;
    credibility: number;
    dominantStance: CampaignStance;
    suggestedStyle: PresidentialStyleId;
    clubArchetypeLabel: string;
    feedback: string;
    keyStrengths: string[];
    keyWeaknesses: string[];
    fanApprovalDelta: number;
    boardConfidenceDelta: number;
    // Legacy compatibility alias
    playerScore: number;
    opponents: OpponentCandidate[];
}

export interface AssemblyOption {
    id: string;
    text: string;
    stance: CampaignStance;
    voteDelta: number;
    reaction: string;
}

export interface AssemblyQuestion {
    id: string;
    topic: string;
    question: string;
    options: AssemblyOption[];
}

const STANCE_LABELS: Record<Exclude<CampaignStance, 'evasive'>, string> = {
    institutional: 'Orden e Institucionalidad',
    youth: 'Proyecto Cantera',
    ambitious: 'Ambición y Títulos',
};

const CATEGORY_LABELS: Record<DebateCategory, string> = {
    ambition: 'Proyecto Deportivo',
    financial: 'Economía del Club',
    tactical: 'Identidad de Juego',
    social: 'Socios y Prensa',
    youth: 'Divisiones Inferiores',
    infrastructure: 'Estadio e Infraestructura',
};

function shuffleArray<T>(items: T[]): T[] {
    const copy = [...items];
    for (let i = copy.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
}

function formatOfferLabel(team: Team): string {
    const scale = getRegionalFinancialScale(team.leagueId);
    const tierBase = team.tier === 'Top' ? 38 : team.tier === 'Mid' ? 14 : 4.5;
    const rawMillions = Math.max(1.2, Math.round(tierBase * scale * 10) / 10);
    const display = rawMillions >= 10 ? Math.round(rawMillions) : rawMillions.toFixed(1);
    return `${display}M €`;
}

/**
 * Derives the real electoral culture of a club from its tier, budget, squad ratings and real names.
 */
export function analyzeClubElectorate(team: Team): ClubElectoralProfile {
    const squad = team.squad || [];
    const sortedByRating = [...squad].sort((a, b) => b.rating - a.rating);
    const starPlayer = sortedByRating[0];
    const youthProspect = [...squad]
        .filter(p => (p.age ?? 24) <= 21)
        .sort((a, b) => (b.potential ?? b.rating) - (a.potential ?? a.rating))[0]
        || sortedByRating[sortedByRating.length - 1];

    const avgAge = squad.length > 0
        ? squad.reduce((sum, p) => sum + (p.age ?? 25), 0) / squad.length
        : 25;

    let archetype: ClubElectoralArchetype = 'developer';
    if (team.tier === 'Top') {
        archetype = 'giant';
    } else if (team.tier === 'Lower' || (team.budget ?? 0) < 3_000_000) {
        archetype = 'rebuilding';
    } else if (avgAge <= 24.5) {
        archetype = 'developer';
    } else {
        archetype = 'developer';
    }

    const stadiumName = team.stadiumName || getTeamStadium(team).name || 'el estadio';
    const realisticOfferLabel = formatOfferLabel(team);
    const mediaOutlet = getRegionalMediaSource(team.leagueId, 'match', team.id);

    if (archetype === 'giant') {
        return {
            archetype,
            label: 'Gigante Exigente',
            subtitle: 'El socio exige protagonismo, identidad y pelear títulos desde el primer día.',
            voterPriorities: [
                'Defender la jerarquía del plantel y competir por títulos',
                'Evitar discursos tibios o conformistas ante la prensa',
                'Combinar ambición deportiva con respaldo a las figuras'
            ],
            weights: {
                ambitious: 1.35,
                youth: 1.0,
                institutional: 0.92,
                evasive: 0.2,
            },
            starPlayerName: starPlayer?.name || 'tu figura principal',
            starPlayerAge: starPlayer?.age ?? 28,
            youthProspectName: youthProspect?.name || 'la joya de inferiores',
            stadiumName,
            realisticOfferLabel,
            primaryGoalLabel: 'pelear el campeonato y las copas internacionales',
            mediaOutlet,
        };
    }

    if (archetype === 'rebuilding') {
        return {
            archetype,
            label: 'Club en Reconstrucción',
            subtitle: 'Los socios priorizan orden financiero, ingenio en el mercado y sentido de pertenencia.',
            voterPriorities: [
                'Cuidar la caja del club y rechazar promesas demagógicas',
                'Potenciar juveniles propios y ventas inteligentes',
                'Construir una base sólida antes de endeudarse'
            ],
            weights: {
                institutional: 1.35,
                youth: 1.25,
                ambitious: 0.65,
                evasive: 0.2,
            },
            starPlayerName: starPlayer?.name || 'tu referente del plantel',
            starPlayerAge: starPlayer?.age ?? 27,
            youthProspectName: youthProspect?.name || 'la promesa de la cantera',
            stadiumName,
            realisticOfferLabel,
            primaryGoalLabel: 'consolidar el proyecto y pelear por dar el salto',
            mediaOutlet,
        };
    }

    return {
        archetype: 'developer',
        label: 'Club Formador y Competitivo',
        subtitle: 'La masa societaria busca crecimiento sostenido: cantera, gestión moderna y ambición medida.',
        voterPriorities: [
            'Apostar fuerte por juveniles e infraestructura moderna',
            'Equilibrar cuentas sanas con refuerzos quirúrgicos',
            'Sostener una línea de gestión clara y creíble'
        ],
        weights: {
            youth: 1.3,
            institutional: 1.15,
            ambitious: 0.95,
            evasive: 0.2,
        },
        starPlayerName: starPlayer?.name || 'tu jugador franquicia',
        starPlayerAge: starPlayer?.age ?? 26,
        youthProspectName: youthProspect?.name || 'la joya de inferiores',
        stadiumName,
        realisticOfferLabel,
        primaryGoalLabel: 'clasificar a copas y potenciar el patrimonio del club',
        mediaOutlet,
    };
}

/**
 * Generates 2 named rival lists with distinct ideologies tailored to the club's archetype.
 */
export function generateRivals(team: Team, profile?: ClubElectoralProfile): OpponentCandidate[] {
    const resolvedProfile = profile || analyzeClubElectorate(team);

    const pool = shuffleArray([
        { name: 'Martín Salvatierra', listName: 'Frente Institucional' },
        { name: 'Valeria Domínguez', listName: 'Renovación y Futuro' },
        { name: 'Esteban Quiroga', listName: 'Agrupación Gloria Eterna' },
        { name: 'Federico Alarcón', listName: 'Identidad del Socio' },
        { name: 'Carolina Méndez', listName: 'Proyecto Siglo XXI' },
        { name: 'Hernán Castellanos', listName: 'Lista Pasión y Orden' },
    ]);

    const rivalConfigs: Record<ClubElectoralArchetype, Array<{ stance: Exclude<CampaignStance, 'evasive'>; pitch: string; votes: number; color: string }>> = {
        giant: [
            {
                stance: 'ambitious',
                pitch: 'Promete fichajes rutilantes y exigencia inmediata en copas.',
                votes: 28,
                color: '#f43f5e',
            },
            {
                stance: 'institutional',
                pitch: 'Propone orden financiero estricto y moderación en el gasto.',
                votes: 21,
                color: '#38bdf8',
            },
        ],
        developer: [
            {
                stance: 'youth',
                pitch: 'Basado en predio de inferiores, scouting y ventas estratégicas.',
                votes: 27,
                color: '#f43f5e',
            },
            {
                stance: 'ambitious',
                pitch: 'Apuesta a romper el mercado para dar el golpe rápido.',
                votes: 21,
                color: '#38bdf8',
            },
        ],
        rebuilding: [
            {
                stance: 'institutional',
                pitch: 'Austeridad total, balance saneado y cero endeudamiento.',
                votes: 28,
                color: '#f43f5e',
            },
            {
                stance: 'youth',
                pitch: 'Reconstrucción apoyada en juveniles y cuerpo técnico formador.',
                votes: 21,
                color: '#38bdf8',
            },
        ],
    };

    const configs = rivalConfigs[resolvedProfile.archetype];
    return configs.map((cfg, idx) => ({
        id: `rival_${idx + 1}`,
        name: pool[idx].name,
        listName: pool[idx].listName,
        stance: cfg.stance,
        stanceLabel: STANCE_LABELS[cfg.stance],
        pitch: cfg.pitch,
        votes: cfg.votes,
        color: cfg.color,
    }));
}

/**
 * Ensures playerVotes + rivals + undecided === 100 exact integers with non-negative bounds.
 */
function normalizeVoteShares(
    playerVotes: number,
    rivals: OpponentCandidate[],
    undecided: number
): { playerVotes: number; rivals: OpponentCandidate[]; undecided: number } {
    let p = Math.max(5, Math.min(82, Math.round(playerVotes)));
    let u = Math.max(0, Math.min(50, Math.round(undecided)));
    const nextRivals = rivals.map(r => ({ ...r, votes: Math.max(4, Math.min(75, Math.round(r.votes))) }));

    let total = p + u + nextRivals.reduce((s, r) => s + r.votes, 0);
    let diff = 100 - total;

    // Absorb rounding drift cleanly into undecided first, then leading rival
    if (diff !== 0) {
        if (u + diff >= 0 && u + diff <= 50) {
            u += diff;
        } else {
            const leadIdx = nextRivals[0].votes >= nextRivals[1].votes ? 0 : 1;
            nextRivals[leadIdx].votes = Math.max(4, nextRivals[leadIdx].votes + diff);
        }
    }

    // Final exactness guard
    total = p + u + nextRivals.reduce((s, r) => s + r.votes, 0);
    if (total !== 100) {
        p = Math.max(5, p + (100 - total));
    }

    return { playerVotes: p, rivals: nextRivals, undecided: u };
}

export function createInitialDebateState(
    team: Team,
    player: PlayerProfile,
    profile?: ClubElectoralProfile,
    rivalsOverride?: OpponentCandidate[]
): DebateStepState {
    const resolvedProfile = profile || analyzeClubElectorate(team);
    const rivals = rivalsOverride ? rivalsOverride.map(r => ({ ...r })) : generateRivals(team, resolvedProfile);
    const expBonus = Math.min(4, Math.floor((player.experience || 0) / 250));
    const rawPlayer = 26 + expBonus;
    const rawUndecided = 100 - rawPlayer - rivals.reduce((s, r) => s + r.votes, 0);
    const normalized = normalizeVoteShares(rawPlayer, rivals, rawUndecided);

    return {
        playerVotes: normalized.playerVotes,
        rivals: normalized.rivals,
        undecided: normalized.undecided,
        credibility: 50 + expBonus * 2,
        evasiveCount: 0,
        coherenceAwarded: false,
        stanceCounts: {
            institutional: 0,
            youth: 0,
            ambitious: 0,
            evasive: 0,
        },
        history: [],
    };
}

/**
 * Builds 18 contextualized Spanish press questions and selects 6 diverse questions
 * with Fisher-Yates shuffled options so option order can never be exploited.
 */
export function selectDebateQuestions(team: Team, profile?: ClubElectoralProfile): DebateQuestion[] {
    const ctx = profile || analyzeClubElectorate(team);
    const outlet = (offset: number) => getRegionalMediaSource(team.leagueId, 'match', team.id + offset);

    const bank: Array<{
        id: number;
        category: DebateCategory;
        archetypes?: ClubElectoralArchetype[];
        question: string;
        contextNote: string;
        options: DebateOption[];
    }> = [
        {
            id: 1,
            category: 'ambition',
            question: `¿Cuál será el eje central de tu primer año al frente de ${team.name}?`,
            contextNote: `Expectativa del socio: ${ctx.primaryGoalLabel}.`,
            options: [
                { id: '1_amb', text: `Salir a ${ctx.primaryGoalLabel} sin excusas ni techo`, stance: 'ambitious', icon: '🏆' },
                { id: '1_inst', text: 'Ordenar primero los contratos y garantizar superávit antes de arriesgar', stance: 'institutional', icon: '🏛️' },
                { id: '1_yth', text: 'Construir una columna vertebral con juveniles y un proyecto a 4 años', stance: 'youth', icon: '🌱' },
                { id: '1_eva', text: 'Evaluaremos partido a partido y veremos qué nos depara el torneo', stance: 'evasive', icon: '😶' },
            ],
        },
        {
            id: 2,
            category: 'financial',
            question: `Llega una oferta de ${ctx.realisticOfferLabel} desde el exterior por ${ctx.starPlayerName}. ¿Qué decides?`,
            contextNote: `Figura actual del plantel (${ctx.starPlayerAge} años).`,
            options: [
                { id: '2_amb', text: `Declararlo intransferible: ${ctx.starPlayerName} es bandera de nuestro proyecto`, stance: 'ambitious', icon: '🛡️' },
                { id: '2_inst', text: `Aceptar si la cifra sanea el balance y evita deudas futuras`, stance: 'institutional', icon: '💼' },
                { id: '2_yth', text: `Vender solo si reinvertimos el 100% en inferiores y un reemplazo joven`, stance: 'youth', icon: '📈' },
                { id: '2_eva', text: 'Se lo dejaremos decidir al representante y a la comisión entrante', stance: 'evasive', icon: '🤷' },
            ],
        },
        {
            id: 3,
            category: 'youth',
            question: `${ctx.youthProspectName} ilusiona a los hinchas desde las inferiores. ¿Cuál es tu plan con él?`,
            contextNote: 'Debate sobre el lugar de la cantera en el primer equipo.',
            options: [
                { id: '3_yth', text: `Blindarle el contrato y darle protagonismo real en el plantel profesional`, stance: 'youth', icon: '🚀' },
                { id: '3_amb', text: 'Traer titulares consagrados para que compita sin cargarlo de presión', stance: 'ambitious', icon: '⭐' },
                { id: '3_inst', text: 'Llevarlo de a poco y capitalizar una venta cuando alcance su pico', stance: 'institutional', icon: '📊' },
                { id: '3_eva', text: 'Eso lo verá el entrenador de turno, no me meto en esos detalles', stance: 'evasive', icon: '📋' },
            ],
        },
        {
            id: 4,
            category: 'infrastructure',
            question: `Los socios reclaman obras en ${ctx.stadiumName} y en el predio de entrenamiento. ¿Dónde va el dinero?`,
            contextNote: 'Infraestructura vs refuerzos inmediatos.',
            options: [
                { id: '4_inst', text: `Plan de obras por etapas en ${ctx.stadiumName} financiado con ingresos genuinos`, stance: 'institutional', icon: '🏟️' },
                { id: '4_yth', text: 'Prioridad absoluta al predio juvenil y tecnología de alto rendimiento', stance: 'youth', icon: '🔬' },
                { id: '4_amb', text: 'El dinero va primero a la cancha: los títulos pagan las obras después', stance: 'ambitious', icon: '🔥' },
                { id: '4_eva', text: 'Armaremos una comisión de estudio para analizarlo el año que viene', stance: 'evasive', icon: '🗂️' },
            ],
        },
        {
            id: 5,
            category: 'financial',
            question: `${ctx.starPlayerName} pide una renovación muy por encima del tope salarial del plantel. ¿Cómo actúas?`,
            contextNote: 'Equilibrio del vestuario y presupuesto salarial.',
            options: [
                { id: '5_inst', text: 'Nadie está por encima del estatuto salarial: ofrecemos premios por objetivos', stance: 'institutional', icon: '⚖️' },
                { id: '5_amb', text: 'Hacemos el esfuerzo económico: las figuras diferenciales ganan campeonatos', stance: 'ambitious', icon: '💎' },
                { id: '5_yth', text: 'Renovamos a corto plazo mientras preparamos a su sucesor de la casa', stance: 'youth', icon: '🔄' },
                { id: '5_eva', text: 'No hablo de contratos en campaña para no incomodar a nadie', stance: 'evasive', icon: '🤐' },
            ],
        },
        {
            id: 6,
            category: 'tactical',
            question: `¿Qué perfil de Director Técnico representa mejor la identidad que quieres para ${team.name}?`,
            contextNote: 'Definición del modelo deportivo ante los socios.',
            options: [
                { id: '6_amb', text: 'Un técnico ganador, protagonista y ofensivo que salga a imponerse en cualquier cancha', stance: 'ambitious', icon: '⚔️' },
                { id: '6_yth', text: 'Un entrenador formador que potencie juveniles y deje una escuela de juego', stance: 'youth', icon: '🎓' },
                { id: '6_inst', text: 'Un técnico pragmático, ordenado y respetuoso de la estructura del club', stance: 'institutional', icon: '📐' },
                { id: '6_eva', text: 'Cualquiera que sume puntos, el estilo es secundario en el fútbol', stance: 'evasive', icon: '⏱️' },
            ],
        },
        {
            id: 7,
            category: 'social',
            question: `El valor de la cuota social y las entradas en ${ctx.stadiumName} genera debate. ¿Qué propones?`,
            contextNote: 'Relación con la masa societaria y recaudación.',
            options: [
                { id: '7_amb', text: 'Congelar precios para socios activos y llenar el estadio como caldera', stance: 'ambitious', icon: '📣' },
                { id: '7_inst', text: 'Ajuste responsable con beneficios escalonados para no desfinanciar el club', stance: 'institutional', icon: '🧾' },
                { id: '7_yth', text: 'Abierto a familias y socios juveniles para ampliar el padrón del futuro', stance: 'youth', icon: '🎟️' },
                { id: '7_eva', text: 'Mantendremos el esquema actual sin tocar nada por ahora', stance: 'evasive', icon: '😐' },
            ],
        },
        {
            id: 8,
            category: 'ambition',
            question: 'Con doble o triple competencia en el calendario, ¿cómo afrontarías el semestre?',
            contextNote: 'Gestión de plantel y prioridades deportivas.',
            options: [
                { id: '8_amb', text: 'Plantel largo y jerarquía en dos líneas para pelear absolutamente todo', stance: 'ambitious', icon: '👑' },
                { id: '8_yth', text: 'Rotación planificada dándole rodaje real a los pibes de la reserva', stance: 'youth', icon: '⚡' },
                { id: '8_inst', text: 'Fijar una prioridad clara y evitar fichajes desesperados que rompan la caja', stance: 'institutional', icon: '🎯' },
                { id: '8_eva', text: 'Iremos improvisando según cómo se den los resultados semanales', stance: 'evasive', icon: '🎲' },
            ],
        },
        {
            id: 9,
            category: 'social',
            question: `Si el equipo atraviesa una racha de tres derrotas seguidas, ¿cuál será tu reacción pública?`,
            contextNote: 'Liderazgo presidencial en momentos de presión mediática.',
            options: [
                { id: '9_inst', text: 'Respaldar el proceso en calma y auditar puertas adentro sin circo', stance: 'institutional', icon: '🧭' },
                { id: '9_amb', text: 'Exigir respuesta inmediata y salir fuerte al próximo mercado si hace falta', stance: 'ambitious', icon: '🔊' },
                { id: '9_yth', text: 'Darle confianza a los jóvenes del club y renovar la energía del vestuario', stance: 'youth', icon: '🔋' },
                { id: '9_eva', text: 'Evitar el contacto con la prensa hasta que vuelva una victoria', stance: 'evasive', icon: '🚪' },
            ],
        },
        {
            id: 10,
            category: 'financial',
            question: 'Una casa de apuestas ofrece un patrocinio récord pero divide a los socios tradicionales. ¿Firmas?',
            contextNote: 'Ingresos comerciales vs identidad institucional.',
            options: [
                { id: '10_amb', text: 'Sí: ese ingreso extra financia los refuerzos que exige nuestra hinchada', stance: 'ambitious', icon: '💰' },
                { id: '10_inst', text: 'Solo con cláusulas éticas claras y aprobación transparente en asamblea', stance: 'institutional', icon: '📜' },
                { id: '10_yth', text: 'Preferimos marcas ligadas al deporte y destinar lo comercial a inferiores', stance: 'youth', icon: '🤝' },
                { id: '10_eva', text: 'Lo dejaremos en manos de una consultora externa para no polemizar', stance: 'evasive', icon: '📎' },
            ],
        },
        {
            id: 11,
            category: 'tactical',
            question: '¿Cómo diseñarías la política de scouting y fichajes del próximo mercado?',
            contextNote: 'Estrategia de incorporaciones.',
            options: [
                { id: '11_yth', text: 'Scouting de datos para detectar talentos sub-21 antes que los rivales', stance: 'youth', icon: '🛰️' },
                { id: '11_amb', text: 'Ir por nombres probados y referentes de selección que rindan mañana mismo', stance: 'ambitious', icon: '🌟' },
                { id: '11_inst', text: 'Oportunidades de mercado sin pagar sobreprecios ni comprometer presupuestos', stance: 'institutional', icon: '🔎' },
                { id: '11_eva', text: 'Veremos qué jugadores nos ofrecen los representantes al abrir el libro', stance: 'evasive', icon: '📞' },
            ],
        },
        {
            id: 12,
            category: 'infrastructure',
            question: 'La oposición promete una ampliación faraónica del estadio en 6 meses. ¿Qué les respondes?',
            contextNote: 'Contraste directo con la lista opositora.',
            options: [
                { id: '12_inst', text: 'Es humo electoral: nosotros presentamos planos, costos y plazos auditados', stance: 'institutional', icon: '🧱' },
                { id: '12_amb', text: `${ctx.stadiumName} merece estar a la altura de los mejores y aceleraremos acuerdos privados`, stance: 'ambitious', icon: '✨' },
                { id: '12_yth', text: 'Antes que tribunas VIP, invertiremos en canchas y pensión para inferiores', stance: 'youth', icon: '🏡' },
                { id: '12_eva', text: 'Todas las ideas son válidas, no quiero entrar en chicanas', stance: 'evasive', icon: '🕊️' },
            ],
        },
    ];

    // Pick 6 questions ensuring category variety (1 per category)
    const categories: DebateCategory[] = ['ambition', 'financial', 'youth', 'tactical', 'social', 'infrastructure'];
    const picked: DebateQuestion[] = [];
    const usedIds = new Set<number>();

    categories.forEach((cat, idx) => {
        const candidates = shuffleArray(bank.filter(q => q.category === cat && !usedIds.has(q.id)));
        const chosen = candidates[0];
        if (chosen) {
            usedIds.add(chosen.id);
            picked.push({
                id: chosen.id,
                question: chosen.question,
                category: chosen.category,
                categoryLabel: CATEGORY_LABELS[chosen.category],
                journalistOutlet: outlet(idx + 1),
                contextNote: chosen.contextNote,
                options: shuffleArray(chosen.options),
            });
        }
    });

    return shuffleArray(picked);
}

/**
 * Single source of truth for advancing the live poll and credibility after each answer.
 */
export function applyDebateAnswer(
    state: DebateStepState,
    question: DebateQuestion,
    option: DebateOption,
    profile: ClubElectoralProfile
): DebateAnswerOutcome {
    const nextCounts: Record<CampaignStance, number> = {
        ...state.stanceCounts,
        [option.stance]: (state.stanceCounts[option.stance] || 0) + 1,
    };

    const nextRivals = state.rivals.map(r => ({ ...r }));
    const leadRivalIdx = nextRivals[0].votes >= nextRivals[1].votes ? 0 : 1;
    const altRivalIdx = leadRivalIdx === 0 ? 1 : 0;

    let playerVotes = state.playerVotes;
    let undecided = state.undecided;
    let credibility = state.credibility;
    let evasiveCount = state.evasiveCount;
    let coherenceAwarded = state.coherenceAwarded;

    let reactionType: ReactionType = 'equilibrio';
    let headline = '';
    let reactionDetail = '';

    // Check contradiction: switching sharply between institutional & ambitious after committing 2+ times to opposite
    const isContradiction =
        (option.stance === 'ambitious' && state.stanceCounts.institutional >= 2 && state.stanceCounts.ambitious === 0) ||
        (option.stance === 'institutional' && state.stanceCounts.ambitious >= 2 && state.stanceCounts.institutional === 0);

    if (option.stance === 'evasive') {
        evasiveCount += 1;
        if (evasiveCount === 1) {
            // First evasive answer barely moves the needle while leading rival captures undecideds
            const rivalGain = Math.min(undecided, 3);
            undecided -= rivalGain;
            nextRivals[leadRivalIdx].votes += rivalGain;
            credibility = Math.max(15, credibility - 4);
            reactionType = 'tibieza';
            headline = 'Respuesta de cassette: la tribuna esperaba una definición más clara';
            reactionDetail = `${nextRivals[leadRivalIdx].name} aprovecha tu falta de postura para sumar indecisos.`;
        } else {
            // 2nd+ evasive answer: strong press & voter penalty ("Candidato Tibio")
            const penalty = 5;
            playerVotes -= penalty;
            nextRivals[leadRivalIdx].votes += penalty;
            const extraUnd = Math.min(undecided, 2);
            undecided -= extraUnd;
            nextRivals[altRivalIdx].votes += extraUnd;
            credibility = Math.max(10, credibility - 10);
            reactionType = 'tibieza';
            headline = 'La prensa te señala como "candidato tibio" y pierdes intención de voto';
            reactionDetail = `Repetir respuestas evasivas (${evasiveCount}x) desploma tu credibilidad frente al padrón.`;
        }
    } else {
        const fit = profile.weights[option.stance] ?? 1.0;

        if (fit >= 1.2) {
            // Strong fit with club DNA
            const fromUndecided = Math.min(undecided, 4);
            undecided -= fromUndecided;
            const stealFromRival = 2;
            nextRivals[altRivalIdx].votes -= stealFromRival;
            playerVotes += fromUndecided + stealFromRival;
            credibility = Math.min(100, credibility + 7);
            reactionType = 'golpe';
            headline = `¡Golpe de efecto! Tu postura conecta de lleno con los socios`;
            reactionDetail = `Capturas votos indecisos y restas apoyo a ${nextRivals[altRivalIdx].listName}.`;
        } else if (fit >= 0.92) {
            // Solid, reasonable fit
            const fromUndecided = Math.min(undecided, 3);
            undecided -= fromUndecided;
            playerVotes += fromUndecided;
            // Rival aligned with the club also stays competitive
            const bestRivalIdx = (profile.weights[nextRivals[0].stance] ?? 1) >= (profile.weights[nextRivals[1].stance] ?? 1) ? 0 : 1;
            const rivalUnd = Math.min(undecided, 1);
            undecided -= rivalUnd;
            nextRivals[bestRivalIdx].votes += rivalUnd;
            credibility = Math.min(100, credibility + 3);
            reactionType = 'aplauso';
            headline = 'Propuesta sólida que suma respaldo entre los socios moderados';
            reactionDetail = 'Avanzas con firmeza en la encuesta sin descuidar la credibilidad.';
        } else {
            // Poor fit with club DNA (e.g. reckless spending in rebuilding club)
            const loss = 3;
            playerVotes -= loss;
            const bestRivalIdx = (profile.weights[nextRivals[0].stance] ?? 1) >= (profile.weights[nextRivals[1].stance] ?? 1) ? 0 : 1;
            nextRivals[bestRivalIdx].votes += loss;
            credibility = Math.max(15, credibility - 6);
            reactionType = 'polemica';
            headline = 'Polémica en el estudio: la propuesta choca con la realidad del club';
            reactionDetail = `${nextRivals[bestRivalIdx].name} capitaliza el malestar de un sector del padrón.`;
        }

        // Coherence bonus: 3+ answers in a consistent non-evasive platform (once)
        if (!coherenceAwarded && nextCounts[option.stance] >= 3) {
            coherenceAwarded = true;
            const bonusUnd = Math.min(undecided, 3);
            undecided -= bonusUnd;
            const bonusSteal = 4 - bonusUnd;
            if (bonusSteal > 0) {
                nextRivals[leadRivalIdx].votes -= bonusSteal;
            }
            playerVotes += 4;
            credibility = Math.min(100, credibility + 10);
            reactionType = 'golpe';
            headline = '¡Bonus de Credibilidad! Proyecto coherente y convincente';
            reactionDetail = 'Los periodistas destacan la claridad de tu plataforma electoral (+4% extra).';
        }

        // Contradiction penalty
        if (isContradiction) {
            playerVotes -= 3;
            nextRivals[leadRivalIdx].votes += 3;
            credibility = Math.max(15, credibility - 8);
            reactionType = 'contradiccion';
            headline = 'Cruce tenso con la prensa por contradicción en tu discurso';
            reactionDetail = 'Un panelista te recuerda tus dichos anteriores y cedes votos a la oposición.';
        }
    }

    const normalized = normalizeVoteShares(playerVotes, nextRivals, undecided);
    const voteDelta = normalized.playerVotes - state.playerVotes;

    const historyEntry: DebateHistoryEntry = {
        questionId: question.id,
        category: question.category,
        chosenOption: option,
        voteDelta,
        reactionType,
        headline,
    };

    return {
        nextState: {
            playerVotes: normalized.playerVotes,
            rivals: normalized.rivals,
            undecided: normalized.undecided,
            credibility,
            evasiveCount,
            coherenceAwarded,
            stanceCounts: nextCounts,
            history: [...state.history, historyEntry],
        },
        voteDelta,
        reactionType,
        headline,
        reactionDetail,
    };
}

function resolveDominantStance(stanceCounts: Record<CampaignStance, number>): CampaignStance {
    const entries: Array<[CampaignStance, number]> = [
        ['ambitious', stanceCounts.ambitious || 0],
        ['youth', stanceCounts.youth || 0],
        ['institutional', stanceCounts.institutional || 0],
        ['evasive', stanceCounts.evasive || 0],
    ];
    entries.sort((a, b) => b[1] - a[1]);
    return entries[0][0];
}

function mapStanceToStyle(stance: CampaignStance): PresidentialStyleId {
    switch (stance) {
        case 'ambitious': return 'Galáctico';
        case 'youth': return 'Canterano';
        case 'institutional': return 'Pragmático';
        default: return 'Equilibrado';
    }
}

/**
 * Closes the polls: distributes remaining undecided voters by credibility/momentum,
 * guarantees exact 100% total, and decides victory strictly by plurality (playerVotes > topRival.votes).
 */
export function finalizeDebate(
    state: DebateStepState,
    team: Team,
    profile: ClubElectoralProfile
): DebateResult {
    let playerVotes = state.playerVotes;
    const rivals = state.rivals.map(r => ({ ...r }));
    let remainingUndecided = state.undecided;

    if (remainingUndecided > 0) {
        const playerShareWeight = Math.max(0.2, state.credibility / 100);
        const r0Weight = (profile.weights[rivals[0].stance] ?? 1) * 0.55;
        const r1Weight = (profile.weights[rivals[1].stance] ?? 1) * 0.45;
        const totalW = playerShareWeight + r0Weight + r1Weight;

        const pAdd = Math.round(remainingUndecided * (playerShareWeight / totalW));
        const r0Add = Math.round(remainingUndecided * (r0Weight / totalW));
        const r1Add = remainingUndecided - pAdd - r0Add;

        playerVotes += pAdd;
        rivals[0].votes += r0Add;
        rivals[1].votes += r1Add;
        remainingUndecided = 0;
    }

    // Ensure exact 100% across player + rivals
    const normalized = normalizeVoteShares(playerVotes, rivals, 0);
    const finalRivals = [...normalized.rivals].sort((a, b) => b.votes - a.votes);
    const finalPlayerVotes = 100 - finalRivals.reduce((s, r) => s + r.votes, 0);
    const topRival = finalRivals[0];
    const margin = finalPlayerVotes - topRival.votes;
    const success = margin > 0;

    const dominantStance = resolveDominantStance(state.stanceCounts);
    const suggestedStyle = mapStanceToStyle(dominantStance);

    const keyStrengths: string[] = [];
    const keyWeaknesses: string[] = [];

    if (state.coherenceAwarded) {
        keyStrengths.push('Sostuviste una línea de campaña coherente y creíble.');
    }
    if (state.history.some(h => h.reactionType === 'golpe')) {
        keyStrengths.push(`Conectaste con las prioridades reales del socio (${profile.label}).`);
    }
    if (state.credibility >= 65) {
        keyStrengths.push(`Alta credibilidad mediática (${state.credibility}/100) al cierre de campaña.`);
    }

    if (state.evasiveCount >= 2) {
        keyWeaknesses.push(`Demasiadas respuestas evasivas (${state.evasiveCount}): la prensa te marcó por tibieza.`);
    }
    if (state.history.some(h => h.reactionType === 'contradiccion')) {
        keyWeaknesses.push('Hubo contradicciones entre tus promesas económicas y deportivas.');
    }
    if (state.history.some(h => h.reactionType === 'polemica')) {
        keyWeaknesses.push(`Algunas propuestas chocaron con el perfil de ${team.name} (${profile.label}).`);
    }

    if (keyStrengths.length === 0) {
        keyStrengths.push('Mantuviste presencia competitiva durante todo el debate.');
    }

    const fanApprovalDelta = success
        ? Math.max(0, Math.min(12, Math.round(margin * 0.6) + (state.coherenceAwarded ? 3 : 0)))
        : -4;
    const boardConfidenceDelta = success
        ? Math.max(0, Math.min(10, Math.round((state.credibility - 45) * 0.25)))
        : -4;

    const feedback = success
        ? margin >= 10
            ? `¡Victoria contundente en ${team.name}! Ganaste las elecciones con el ${finalPlayerVotes}% de los votos (+${margin}% sobre ${topRival.name}) y asumes con fuerte respaldo social.`
            : `¡Elección ganada en un final vibrante! Superaste a ${topRival.name} (${finalPlayerVotes}% a ${topRival.votes}%) y asumes la presidencia de ${team.name}.`
        : `Derrota en las urnas de ${team.name}: obtuviste el ${finalPlayerVotes}% frente al ${topRival.votes}% de ${topRival.name} (${topRival.listName}). Ajusta tu discurso al perfil del club e inténtalo de nuevo.`;

    return {
        success,
        playerVotes: finalPlayerVotes,
        rivals: finalRivals,
        margin,
        credibility: state.credibility,
        dominantStance,
        suggestedStyle,
        clubArchetypeLabel: profile.label,
        feedback,
        keyStrengths,
        keyWeaknesses,
        fanApprovalDelta,
        boardConfidenceDelta,
        playerScore: finalPlayerVotes,
        opponents: finalRivals,
    };
}

/**
 * Convenience wrapper for batch evaluation (tests / compatibility).
 */
export const evaluateDebate = (
    answers: DebateOption[],
    team: Team,
    player: PlayerProfile
): DebateResult => {
    const profile = analyzeClubElectorate(team);
    let state = createInitialDebateState(team, player, profile);
    const dummyQuestion: DebateQuestion = {
        id: 0,
        question: '',
        category: 'ambition',
        categoryLabel: 'Proyecto Deportivo',
        journalistOutlet: profile.mediaOutlet,
        contextNote: '',
        options: [],
    };
    for (const ans of answers) {
        state = applyDebateAnswer(state, dummyQuestion, ans, profile).nextState;
    }
    return finalizeDebate(state, team, profile);
};

/**
 * Generates 3 real-management assembly questions for the Year-4 Re-Election in ElectionScreen.
 */
export function generateAssemblyQuestions(gameState: GameState): AssemblyQuestion[] {
    const mandateStart = gameState.mandate?.startYear ?? (gameState.season - 4);
    const trophies = (gameState.team.trophyCabinet || []).filter(
        t => t.season !== undefined && t.season >= mandateStart
    );
    const balance = gameState.finances?.balance ?? 0;
    const promises = gameState.electoralPromises || [];
    const fulfilled = promises.filter(p => p.fulfilled).length;
    const totalPromises = promises.length;

    const qSports: AssemblyQuestion = trophies.length > 0
        ? {
            id: 'asm_sports',
            topic: 'Balance Deportivo',
            question: `Conquistaste ${trophies.length} ${trophies.length === 1 ? 'título' : 'títulos'} en este mandato. La oposición dice que el ciclo ya llegó a su techo. ¿Qué prometes para los próximos 4 años?`,
            options: shuffleArray([
                { id: 'as_1', text: 'Redoblar la apuesta: sostener la base campeona y apuntar a títulos internacionales', stance: 'ambitious', voteDelta: 5, reaction: 'La asamblea ovaciona tu ambición ganadora (+5%).' },
                { id: 'as_2', text: 'Renovar el plantel con juveniles propios para asegurar una década competitiva', stance: 'youth', voteDelta: 4, reaction: 'Los socios valoran la visión de recambio (+4%).' },
                { id: 'as_3', text: 'Con lo logrado alcanza; ahora toca un mandato más tranquilo y sin sobresaltos', stance: 'evasive', voteDelta: -5, reaction: 'Murmullo en las gradas por falta de ambición (-5%).' },
            ]),
        }
        : {
            id: 'asm_sports',
            topic: 'Sequía de Títulos',
            question: `Pasaron 4 años sin levantar un trofeo oficial en ${gameState.team.name}. ¿Cómo explicas esta deuda deportiva ante los socios?`,
            options: shuffleArray([
                { id: 'as_1', text: 'Asumo la autocrítica y presento un plan concreto con refuerzos clave y exigencia de títulos', stance: 'ambitious', voteDelta: 4, reaction: 'La franqueza y el plan concreto descomprimen la asamblea (+4%).' },
                { id: 'as_2', text: 'Sentamos bases de inferiores y estructura; los frutos deportivos llegan en el nuevo ciclo', stance: 'youth', voteDelta: 2, reaction: 'Parte de la asamblea acepta el argumento de proceso (+2%).' },
                { id: 'as_3', text: 'Fue solo mala suerte arbitral y calendario, no hace falta cambiar nada', stance: 'evasive', voteDelta: -6, reaction: 'Silbidos generalizados: el socio no acepta excusas (-6%).' },
            ]),
        };

    const qFinance: AssemblyQuestion = balance >= 0
        ? {
            id: 'asm_finance',
            topic: 'Tesorería y Patrimonio',
            question: 'El balance financiero cierra en positivo. ¿Cómo utilizarás ese respaldo económico si eres reelecto?',
            options: shuffleArray([
                { id: 'af_1', text: 'Invertir de forma equilibrada entre jerarquía de plantel y mejoras del estadio', stance: 'institutional', voteDelta: 4, reaction: 'La comisión fiscalizadora y los socios aplauden el equilibrio (+4%).' },
                { id: 'af_2', text: 'Destinar una parte fuerte a blindar juveniles y modernizar el predio', stance: 'youth', voteDelta: 3, reaction: 'Buena recepción entre socios vitalicios (+3%).' },
                { id: 'af_3', text: 'Guardar todo en caja sin invertir en el equipo por precaución', stance: 'evasive', voteDelta: -4, reaction: 'El hincha teme un mandato demasiado conservador (-4%).' },
            ]),
        }
        : {
            id: 'asm_finance',
            topic: 'Déficit en Caja',
            question: 'La oposición exhibe los números en rojo del balance actual. ¿Cuál es tu plan de saneamiento?',
            options: shuffleArray([
                { id: 'af_1', text: 'Auditoría salarial, ventas inteligentes y disciplina presupuestaria desde el día 1', stance: 'institutional', voteDelta: 4, reaction: 'Tu compromiso de orden calma a la asamblea (+4%).' },
                { id: 'af_2', text: 'Reemplazar contratos altos con juveniles formados en casa', stance: 'youth', voteDelta: 3, reaction: 'Salida creíble y valorada por los socios (+3%).' },
                { id: 'af_3', text: 'Seguir gastando igual: las deudas se arreglan solas si entra la pelota', stance: 'ambitious', voteDelta: -6, reaction: 'Fuerte rechazo por irresponsabilidad financiera (-6%).' },
            ]),
        };

    const qPromises: AssemblyQuestion = {
        id: 'asm_promises',
        topic: 'Compromisos de Campaña',
        question: totalPromises > 0
            ? `Cumpliste ${fulfilled} de ${totalPromises} promesas de campaña. ¿Por qué deberían darte 4 años más?`
            : 'Los socios piden metas medibles y claras para el próximo ciclo presidencial. ¿Qué garantizas?',
        options: shuffleArray([
            {
                id: 'ap_1',
                text: 'Fijar objetivos transparentes con plazos claros y rendición de cuentas cada temporada',
                stance: 'institutional',
                voteDelta: fulfilled >= Math.ceil(totalPromises / 2) ? 4 : 2,
                reaction: 'La transparencia suma confianza en la recta final (+' + (fulfilled >= Math.ceil(totalPromises / 2) ? '4' : '2') + '%).',
            },
            {
                id: 'ap_2',
                text: 'Mantener un club protagonista que defienda su historia en cada torneo',
                stance: 'ambitious',
                voteDelta: 3,
                reaction: 'Cierre emotivo que levanta a la platea (+3%).',
            },
            {
                id: 'ap_3',
                text: 'Las promesas de campaña son solo orientativas, no me comprometo a metas fijas',
                stance: 'evasive',
                voteDelta: -5,
                reaction: 'Descontento visible por esquivar compromisos (-5%).',
            },
        ]),
    };

    return [qSports, qFinance, qPromises];
}

export interface MandateOppositionProfile {
    candidateName: string;
    listName: string;
    attackAngle: string;
    weakFlankLabel: string;
    oppositionStrengthBonus: number;
}

export interface MandateElectionProjection {
    projected: number;
    trophyBonus: number;
    financeBonus: number;
    promisesBonus: number;
    boardBonus: number;
    assemblyDelta: number;
    dynastyPressure: number;
    mandateFatigue: number;
    oppositionBonus: number;
}

const OPPOSITION_NAMES = [
    'Martín Echeverría',
    'Gustavo Pellegrini',
    'Rodrigo Valdivieso',
    'Santiago Alarcón',
    'Fernando Castelli',
    'Matías Ibarra',
];

const OPPOSITION_LISTS = [
    'Frente Renovación',
    'Agrupación Identidad',
    'Movimiento Futuro',
    'Lista Unidad y Gestión',
    'Coalición Centenario',
];

/**
 * Generates a dynamic opposition ticket targeting the incumbent president's weakest area.
 */
export function buildOppositionCandidate(params: {
    team: Team;
    fanApproval: number;
    boardConfidence: number;
    balance: number;
    fulfilledPromises: number;
    totalPromises: number;
    trophiesInMandateCount: number;
    totalMandates: number;
}): MandateOppositionProfile {
    const {
        team,
        balance,
        fulfilledPromises,
        totalPromises,
        trophiesInMandateCount,
        totalMandates,
    } = params;
    const seed = (team.id + totalMandates * 7) % OPPOSITION_NAMES.length;
    const candidateName = OPPOSITION_NAMES[seed];
    const listName = OPPOSITION_LISTS[(team.id + totalMandates * 3) % OPPOSITION_LISTS.length];

    if (balance < 0) {
        return {
            candidateName,
            listName,
            weakFlankLabel: 'Déficit en Caja',
            attackAngle: `"Dejaron ${team.name} en rojo. Proponemos auditoría inmediata y orden financiero."`,
            oppositionStrengthBonus: 7,
        };
    }
    if (totalPromises > 0 && fulfilledPromises < Math.ceil(totalPromises * 0.5)) {
        return {
            candidateName,
            listName,
            weakFlankLabel: 'Promesas Incumplidas',
            attackAngle: `"Cumplieron apenas ${fulfilledPromises} de ${totalPromises} compromisos. El socio pide hechos, no discursos."`,
            oppositionStrengthBonus: 6,
        };
    }
    if (trophiesInMandateCount === 0) {
        return {
            candidateName,
            listName,
            weakFlankLabel: 'Sequía de Títulos',
            attackAngle: `"Cuatro años sin dar una vuelta olímpica no alcanzan para la historia de ${team.name}."`,
            oppositionStrengthBonus: 5,
        };
    }
    if (totalMandates >= 2) {
        return {
            candidateName,
            listName,
            weakFlankLabel: 'Desgaste de Ciclo',
            attackAngle: `"Tras ${totalMandates} mandatos iguales, ${team.name} necesita aire nuevo y alternancia dirigencial."`,
            oppositionStrengthBonus: 4 + Math.min(4, totalMandates - 1),
        };
    }
    return {
        candidateName,
        listName,
        weakFlankLabel: 'Alternativa Deportiva',
        attackAngle: `"Valoramos la base actual, pero tenemos un proyecto más ambicioso para llevar a ${team.name} más alto."`,
        oppositionStrengthBonus: 3,
    };
}

/**
 * Recalibrated election projection without double counting:
 * balances fanApproval, major/minor trophies, league-scaled finances, campaign promises,
 * multi-mandate fatigue, and opposition pressure.
 */
export function calculateMandateElectionProjection(params: {
    team: Team;
    fanApproval: number;
    boardConfidence: number;
    balance: number;
    fulfilledPromises: number;
    totalPromises: number;
    majorTrophiesCount: number;
    minorTrophiesCount: number;
    totalMandates: number;
    assemblyDelta: number;
    dynastyPressure: number;
    oppositionStrengthBonus: number;
}): MandateElectionProjection {
    const {
        team,
        fanApproval,
        boardConfidence,
        balance,
        fulfilledPromises,
        totalPromises,
        majorTrophiesCount,
        minorTrophiesCount,
        totalMandates,
        assemblyDelta,
        dynastyPressure,
        oppositionStrengthBonus,
    } = params;

    // Anchor base without double-counting fanApproval at 1:1 on top of everything else
    const base = 34 + fanApproval * 0.42;

    // Major titles (league/continental/world) +5% each, minor cups +2% each, capped at +12%
    const trophyBonus = Math.min(12, majorTrophiesCount * 5 + minorTrophiesCount * 2);

    // Finance scaled relative to league financial scale
    const scale = Math.max(0.18, getRegionalFinancialScale(team.leagueId));
    let financeBonus = 0;
    if (balance >= 25_000_000 * scale) financeBonus = 4;
    else if (balance > 0) financeBonus = 2;
    else if (balance < -10_000_000 * scale) financeBonus = -10;
    else if (balance < 0) financeBonus = -6;

    // Campaign promises impact
    let promisesBonus = 0;
    if (totalPromises > 0) {
        const ratio = fulfilledPromises / totalPromises;
        if (ratio >= 0.66) promisesBonus = 4;
        else if (ratio >= 0.33) promisesBonus = 1;
        else promisesBonus = -7;
    }

    const boardBonus = boardConfidence >= 75 ? 3 : boardConfidence <= 35 ? -7 : 0;
    const mandateFatigue = Math.min(12, Math.max(0, totalMandates - 1) * 4);

    const raw =
        base +
        trophyBonus +
        financeBonus +
        promisesBonus +
        boardBonus +
        assemblyDelta -
        dynastyPressure -
        mandateFatigue -
        oppositionStrengthBonus;

    return {
        projected: Math.max(15, Math.min(86, Math.round(raw))),
        trophyBonus,
        financeBonus,
        promisesBonus,
        boardBonus,
        assemblyDelta,
        dynastyPressure,
        mandateFatigue,
        oppositionBonus: oppositionStrengthBonus,
    };
}
