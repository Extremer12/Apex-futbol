import {
    GameState,
    GuestConfederationLeagueId,
    LEAGUE_COUNTRY,
    LeagueId,
    NewsCategory,
    NewsItem,
    NewsMatchMeta,
    NewsStatCallout,
    Player,
    Team
} from '../types';
import { formatCurrencyShort, formatDate } from '../utils';
import { formatCompetitionDisplayName, translateStageName } from './newsHistoryAnalyzer';

const REGIONAL_OUTLETS: Record<string, string[]> = {
    ARG: ['Olé Digital', 'TyC Sports Press', 'El Gráfico', 'La Nación Deportes'],
    BRA: ['Globo Esporte', 'Lance! Digital', 'UOL Esporte'],
    ESP: ['Diario Marca', 'Relevo Fútbol', 'Diario AS'],
    ENG: ['The Athletic UK', 'Sky Sports Press', 'BBC Football'],
    ITA: ['La Gazzetta', 'Corriere dello Sport'],
    GER: ['Kicker Digital', 'Sport Bild'],
    FRA: ['L\'Équipe', 'RMC Sport'],
    MEX: ['Diario Récord', 'TUDN Press'],
    CHI: ['El Deportivo CL', 'ESPN Chile'],
    COL: ['Win Sports Press', 'El Tiempo Deportes'],
    PAR: ['Versus Deportes', 'D10 Paraguay'],
};

const INTERNATIONAL_OUTLETS = ['Apex Global Wire', 'World Football Desk', 'FIFA Press Wire'];

/**
 * Strips decorative leading emojis so legacy or third-party headlines render cleanly
 * inside the Dark Luxury press platform.
 */
export function cleanHeadlineText(text: string): string {
    return (text || '')
        .replace(/^[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\uFE0F\s]+/u, '')
        .trim();
}

/**
 * Deduplicates a list of news articles by id and normalized headline (preserving order, newest first).
 */
export function dedupeNewsFeed<T extends { id?: string; headline: string }>(
    items: T[],
    maxItems?: number
): T[] {
    const seenIds = new Set<string>();
    const seenHeadlines = new Set<string>();
    const result: T[] = [];

    for (const item of items || []) {
        if (!item) continue;
        const normHeadline = cleanHeadlineText(item.headline).toLowerCase();
        if (item.id && seenIds.has(item.id)) continue;
        if (normHeadline && seenHeadlines.has(normHeadline)) continue;

        if (item.id) seenIds.add(item.id);
        if (normHeadline) seenHeadlines.add(normHeadline);
        result.push(item);

        if (maxItems !== undefined && result.length >= maxItems) break;
    }

    return result;
}

export function getRegionalMediaSource(leagueId: LeagueId | GuestConfederationLeagueId | undefined, category: NewsCategory, seed = 0): string {
    if (category === 'institutional' || category === 'warning') {
        return category === 'institutional' ? 'Comunicado Oficial' : 'Redacción de Emergencia';
    }
    if (leagueId && leagueId !== 'UEFA' && leagueId !== 'CONMEBOL' && leagueId !== 'AFC' && leagueId !== 'CAF' && leagueId !== 'OFC') {
        const country = LEAGUE_COUNTRY[leagueId];
        const outlets = REGIONAL_OUTLETS[country];
        if (outlets && outlets.length > 0) {
            return outlets[Math.abs(seed) % outlets.length];
        }
    }
    return INTERNATIONAL_OUTLETS[Math.abs(seed) % INTERNATIONAL_OUTLETS.length];
}

function inferCategoryFromContent(item: NewsItem): NewsCategory {
    if (item.type && item.type !== 'standard') return item.type;
    if (item.matchMeta) return 'match';

    const text = `${item.headline} ${item.body}`.toLowerCase();
    if (
        item.id.startsWith('match') ||
        text.includes('goleada') ||
        text.includes('empate') ||
        text.includes('victoria') ||
        text.includes('derrota') ||
        text.includes('tropieza') ||
        text.includes('puntos de oro') ||
        text.includes('marcador')
    ) {
        return 'match';
    }
    if (
        item.id.includes('offer') ||
        item.id.includes('market') ||
        text.includes('traspaso') ||
        text.includes('fichaje') ||
        text.includes('mercado') ||
        text.includes('ojeador') ||
        text.includes('oferta')
    ) {
        return 'transfer';
    }
    if (
        item.id.includes('champ') ||
        item.id.includes('potw') ||
        text.includes('campeón') ||
        text.includes('deslumbra') ||
        text.includes('hazaña') ||
        text.includes('estrella') ||
        text.includes('título')
    ) {
        return 'achievement';
    }
    if (
        text.includes('crisis') ||
        text.includes('descenso') ||
        text.includes('rescisión') ||
        text.includes('lesión') ||
        text.includes('derrota humillante') ||
        text.includes('aprobación baja') ||
        text.includes('en riesgo')
    ) {
        return 'warning';
    }
    if (
        item.id.includes('sponsor') ||
        item.id.includes('loan') ||
        item.id.includes('stadium') ||
        item.id.includes('coach') ||
        item.id.includes('staff') ||
        item.id.includes('election') ||
        item.id.includes('init-news') ||
        text.includes('junta') ||
        text.includes('estadio') ||
        text.includes('patrocinio') ||
        text.includes('presupuesto') ||
        text.includes('préstamo') ||
        text.includes('elecciones')
    ) {
        return 'institutional';
    }
    return 'standard';
}

/**
 * Normalizes any NewsItem (including legacy saved items) with clean typography,
 * semantic category, media outlet, and estimated reading time.
 */
export function normalizeNewsItem(item: NewsItem, team?: Team): NormalizedNewsItem {
    const category = inferCategoryFromContent(item);
    const headline = cleanHeadlineText(item.headline);
    const body = (item.body || '').replace(/\\n/g, '\n').trim();
    const seed = headline.length + (item.id?.length || 0);
    const sourceName = item.sourceName || getRegionalMediaSource(team?.leagueId, category, seed);

    let subheadline = item.subheadline;
    if (!subheadline) {
        const firstSentence = body.split(/(?<=[.!?])\s+/)[0] || body;
        subheadline = firstSentence.length > 135 ? `${firstSentence.slice(0, 132).trim()}...` : firstSentence;
    }

    const words = `${headline} ${body}`.trim().split(/\s+/).length;
    const readMinutes = Math.max(1, Math.ceil(words / 160));
    const id = item.id || `news-${headline.slice(0, 16).replace(/\W+/g, '')}-${item.date || '0'}`;

    return {
        ...item,
        id,
        headline,
        subheadline,
        body,
        type: category,
        sourceName,
        readMinutes,
    };
}

export interface NormalizedNewsItem extends NewsItem {
    id: string;
    type: NewsCategory;
    subheadline: string;
    sourceName: string;
    readMinutes: number;
}

export interface PostMatchNewsParams {
    userTeam: Team;
    opponent?: Team | null;
    homeTeamId: number;
    awayTeamId: number;
    homeScore: number;
    awayScore: number;
    competition?: string;
    scorers?: { playerId?: number; playerName: string; minute: number }[];
    date: Date;
    leaguePosition?: number;
    leaguePoints?: number;
    week?: number;
    season?: number;
    presidentName?: string;
    stageName?: string;
    leg?: 1 | 2;
    aggregateScore?: { home: number; away: number };
    penalties?: { home: number; away: number };
    isCupMatch?: boolean;
    isKnockoutStage?: boolean;
    isFinal?: boolean;
    isComeback?: boolean;
    tieWinnerId?: number | null;
    derbyInfo?: {
        isDerby: boolean;
        derbyName?: string;
        isCupDerby?: boolean;
    };
    h2h?: {
        played: number;
        userWins: number;
        draws: number;
        oppWins: number;
        lastMeetingScore?: string;
    };
    streak?: {
        kind: 'win' | 'unbeaten' | 'winless' | 'none';
        count: number;
    };
    scorersInfo?: {
        hatTricks: string[];
        braces: string[];
        lateGoal?: { playerName: string; minute: number; isUserGoal: boolean };
    };
}

export interface MatchPreviewNewsParams {
    userTeam: Team;
    opponent: Team;
    isHome: boolean;
    competition?: string;
    stageName?: string;
    leg?: 1 | 2;
    leg1ScoreForUser?: { userGoals: number; oppGoals: number };
    derbyInfo?: { isDerby: boolean; derbyName?: string; isCupDerby?: boolean };
    h2h?: { played: number; userWins: number; draws: number; oppWins: number };
    userPosition?: number;
    oppPosition?: number;
    date: Date;
    week: number;
    isCupMatch: boolean;
    isKnockoutStage: boolean;
    isFinal: boolean;
}

function pickVariant<T>(variants: T[], seed: number): T {
    return variants[Math.abs(seed) % variants.length];
}

/**
 * Builds a rich, context-aware post-match chronicle reacting to derbies, international/domestic
 * cup ties, aggregate comebacks, penalty shootouts, hat-tricks, stoppage-time winners, and club streaks.
 */
export function buildPostMatchNews(params: PostMatchNewsParams): NewsItem {
    const {
        userTeam,
        opponent,
        homeTeamId,
        awayTeamId,
        homeScore,
        awayScore,
        competition,
        scorers = [],
        date,
        leaguePosition,
        leaguePoints,
        week = 1,
        season = 2026,
        presidentName,
        stageName: rawStageName,
        leg,
        aggregateScore,
        penalties,
        isCupMatch = false,
        isKnockoutStage = false,
        isFinal = false,
        isComeback = false,
        tieWinnerId,
        derbyInfo,
        h2h,
        streak,
        scorersInfo,
    } = params;

    const isHome = homeTeamId === userTeam.id;
    const homeTeamName = isHome ? userTeam.name : (opponent?.name || 'Local');
    const awayTeamName = isHome ? (opponent?.name || 'Visitante') : userTeam.name;
    const oppName = opponent?.name || 'el rival';

    const myScore = isHome ? homeScore : awayScore;
    const oppScore = isHome ? awayScore : homeScore;
    const diff = myScore - oppScore;

    const stageName = translateStageName(rawStageName);
    const compLabel = formatCompetitionDisplayName(competition);
    const stageFullLabel = stageName ? `${stageName} · ${compLabel}` : compLabel;

    const didWinOnPens = Boolean(
        penalties &&
        penalties.home !== penalties.away &&
        (isHome ? penalties.home > penalties.away : penalties.away > penalties.home)
    );
    const didLoseOnPens = Boolean(
        penalties &&
        penalties.home !== penalties.away &&
        (isHome ? penalties.home < penalties.away : penalties.away < penalties.home)
    );

    const userAgg = aggregateScore ? (isHome ? aggregateScore.home : aggregateScore.away) : undefined;
    const oppAgg = aggregateScore ? (isHome ? aggregateScore.away : aggregateScore.home) : undefined;
    const aggText = aggregateScore ? `Global ${aggregateScore.home}-${aggregateScore.away}` : undefined;
    const penText = penalties ? `${penalties.home}-${penalties.away} pen.` : undefined;

    const qualifiedOnTie = isKnockoutStage && leg !== 1
        ? (tieWinnerId !== undefined && tieWinnerId !== null
            ? tieWinnerId === userTeam.id
            : userAgg !== undefined && oppAgg !== undefined
                ? (userAgg > oppAgg || (userAgg === oppAgg && didWinOnPens))
                : (diff > 0 || didWinOnPens))
        : false;
    const eliminatedOnTie = isKnockoutStage && leg !== 1 && (
        (tieWinnerId !== undefined && tieWinnerId !== null && tieWinnerId !== userTeam.id) ||
        (userAgg !== undefined && oppAgg !== undefined && (userAgg < oppAgg || (userAgg === oppAgg && didLoseOnPens))) ||
        (leg !== 2 && (diff < 0 || didLoseOnPens))
    );

    const isMatchWin = diff > 0;
    const isMatchDraw = diff === 0;
    const isEffectiveWin = isKnockoutStage && leg !== 1 ? qualifiedOnTie : (isMatchWin || didWinOnPens);
    const isEffectiveLoss = isKnockoutStage && leg !== 1 ? eliminatedOnTie : (diff < 0 || didLoseOnPens);
    const isDraw = !isEffectiveWin && !isEffectiveLoss;
    const isThrashing = diff >= 3;
    const isBadLoss = diff <= -3;
    const isUpset = isEffectiveWin && userTeam.tier === 'Lower' && opponent?.tier === 'Top';

    const squadNames = new Set((userTeam.squad || []).map(p => p.name));
    const userScorerNames = scorers.filter(s => squadNames.has(s.playerName));
    const leadScorerName =
        scorersInfo?.hatTricks[0] ||
        (scorersInfo?.lateGoal?.isUserGoal ? scorersInfo.lateGoal.playerName : undefined) ||
        userScorerNames[0]?.playerName ||
        scorers[0]?.playerName;
    const leadScorerObj = leadScorerName
        ? userTeam.squad.find(p => p.name === leadScorerName)
        : [...(userTeam.squad || [])].sort((a, b) => b.rating - a.rating)[0];

    const coachName = userTeam.coach?.name || `DT de ${userTeam.shortName || userTeam.name}`;
    const scoreText = `${homeScore}-${awayScore}`;
    const venueLabel = isHome ? `en el ${userTeam.stadiumName || 'estadio local'}` : `en condición de visitante`;
    const seed = homeScore + awayScore + week + userTeam.id + (opponent?.id || 0);

    const isDerby = Boolean(derbyInfo?.isDerby);
    const derbyName = derbyInfo?.derbyName || 'el Clásico';
    const isCupDerby = Boolean(isDerby && isCupMatch);
    const hasHatTrick = Boolean(scorersInfo?.hatTricks.length);
    const hatTrickPlayer = scorersInfo?.hatTricks[0];
    const lateGoal = scorersInfo?.lateGoal;
    const lateWinner = Boolean(lateGoal && Math.abs(diff) <= 1 && (diff >= 0 || lateGoal.isUserGoal));

    let headline = '';
    let subheadline = '';
    let quote = '';
    let quoteAuthor = coachName;
    let badgeLabel: string | undefined;

    if (isCupDerby) {
        badgeLabel = isFinal ? 'FINAL DE CLÁSICO' : 'CLÁSICO COPERO';
        if (isEffectiveWin) {
            if (didWinOnPens) {
                headline = `¡DRAMA ETERNO EN EL ${derbyName.toUpperCase()}! ${userTeam.name} elimina a ${oppName} por penales (${penText})`;
                subheadline = `Igualaron ${scoreText} ${venueLabel} por ${stageFullLabel} y la serie se definió desde los doce pasos.`;
            } else if (isComeback) {
                headline = `Remontada histórica en el ${derbyName}: ${userTeam.name} da vuelta la serie ante ${oppName} (${scoreText})`;
                subheadline = `Con ${aggText || scoreText}, el club deja en el camino a su clásico rival en ${stageFullLabel}.`;
            } else if (leg === 2 && qualifiedOnTie) {
                headline = `${userTeam.name} se queda con el ${derbyName} copero y elimina a ${oppName} (${aggText || scoreText})`;
                subheadline = `Noche inolvidable ${venueLabel}: clasificación sellada en ${stageFullLabel}.`;
            } else {
                headline = pickVariant([
                    `El ${derbyName} se tiñe de gloria en ${compLabel}: ${userTeam.name} vence ${scoreText} a ${oppName}`,
                    `Golpe de autoridad en el ${derbyName} copero: ${userTeam.name} supera a ${oppName} (${scoreText})`,
                ], seed);
                subheadline = `${stageName ? `${stageName}: ` : ''}triunfo de enorme peso anímico ${venueLabel} en la escena de ${compLabel}.`;
            }
            quote = presidentName
                ? `"Ganarle a ${oppName} en ${compLabel} no se olvida jamás. Este plantel defendió la camiseta con el alma."`
                : `"Un clásico internacional exige corazón y cabeza fría. Hoy la gente se va con una alegría eterna."`;
            if (presidentName) quoteAuthor = presidentName;
        } else if (isDraw) {
            headline = `Tensión al límite en el ${derbyName} de ${compLabel}: empate ${scoreText} entre ${homeTeamName} y ${awayTeamName}`;
            subheadline = `${leg === 1 ? 'La serie queda abierta para la revancha' : 'Fierro contra fierro'} en ${stageFullLabel}.`;
            quote = `"En estos cruces de copa nadie regala un centímetro. Todavía queda historia por escribir."`;
        } else {
            headline = didLoseOnPens
                ? `Cruel adiós en el ${derbyName}: ${userTeam.name} cae por penales ante ${oppName} en ${compLabel}`
                : `Golpe en el ${derbyName} copero: ${userTeam.name} ${leg === 2 ? `queda eliminado ante ${oppName}` : `cae ${scoreText} frente a ${oppName}`} en ${compLabel}`;
            subheadline = `${aggText ? `${aggText} en ` : 'Dura noche en '}${stageFullLabel}.`;
            quote = `"Perder un clásico de copa duele en el orgullo. Toca levantar la cabeza por nuestra hinchada."`;
        }
    } else if (isDerby) {
        badgeLabel = 'ESPECIAL CLÁSICO';
        if (isEffectiveWin) {
            headline = isThrashing
                ? `¡PALIZA EN EL ${derbyName.toUpperCase()}! ${userTeam.name} aplasta ${scoreText} a ${oppName}`
                : lateWinner && lateGoal
                    ? `¡DELIRIO EN EL ${derbyName.toUpperCase()}! Gol agónico al ${lateGoal.minute}' y victoria de ${userTeam.name} (${scoreText})`
                    : pickVariant([
                        `El ${derbyName} es de ${userTeam.name}: triunfo ${scoreText} ante ${oppName}`,
                        `${userTeam.name} se adueña del ${derbyName} tras derrotar ${scoreText} a ${oppName}`,
                        `Fiesta total en el ${derbyName}: ${userTeam.name} doblega a ${oppName} (${scoreText})`,
                    ], seed);
            subheadline = `Actuación vibrante ${venueLabel} para inclinar el clásico en ${compLabel}.`;
            quote = `"Los clásicos se ganan con carácter. Hoy la ciudad celebra una victoria inolvidable frente a ${oppName}."`;
        } else if (isDraw) {
            headline = `Empate vibrante en el ${derbyName}: ${homeTeamName} y ${awayTeamName} igualan ${scoreText}`;
            subheadline = `Duelo de alta tensión ${venueLabel} que dejó emociones hasta el pitazo final en ${compLabel}.`;
            quote = `"Jugamos un clásico durísimo de principio a fin. El equipo nunca dejó de buscar el triunfo."`;
        } else {
            headline = `Herida en el ${derbyName}: ${userTeam.name} cae ${scoreText} ante ${oppName}`;
            subheadline = `Derrota sensible frente al eterno rival ${venueLabel} en ${compLabel}.`;
            quote = `"Sabemos lo que significa este partido para el socio. Asumimos la responsabilidad y trabajaremos para revertirlo."`;
        }
    } else if (isCupMatch) {
        badgeLabel = isFinal ? 'GRAN FINAL' : isKnockoutStage ? 'NOCHE DE COPA' : 'COPA OFICIAL';
        if (isEffectiveWin) {
            if (didWinOnPens) {
                headline = `¡HEROICO DESDE LOS DOCE PASOS! ${userTeam.name} elimina a ${oppName} por penales (${penText})`;
                subheadline = `Empate ${scoreText} en los 90'${aggText ? ` (${aggText})` : ''} y nervios de acero en ${stageFullLabel}.`;
            } else if (isComeback && aggText) {
                headline = `¡REMONTADA COPERA! ${userTeam.name} da vuelta la llave ante ${oppName} (${aggText})`;
                subheadline = `Triunfo ${scoreText} ${venueLabel} para sellar una clasificación épica en ${stageFullLabel}.`;
            } else if (leg === 2 && qualifiedOnTie && aggText) {
                headline = diff >= 0
                    ? `${userTeam.name} elimina a ${oppName} y avanza en ${compLabel} (${aggText})`
                    : `Clasificación sufrida: pese a caer ${scoreText}, ${userTeam.name} avanza en ${compLabel} (${aggText})`;
                subheadline = `Serie cerrada en ${stageFullLabel} para seguir con vida en el cuadro principal.`;
            } else if (leg === 1) {
                headline = `${userTeam.name} golpea primero en ${stageName || compLabel}: ${scoreText} ante ${oppName}`;
                subheadline = `Ventaja clave en el partido de ida ${venueLabel} rumbo a la revancha de ${compLabel}.`;
            } else if (isUpset) {
                headline = `Batacazo en ${compLabel}: ${userTeam.name} tumba al favorito ${oppName} (${scoreText})`;
                subheadline = `Noche soñada ${venueLabel} en ${stageFullLabel} que sacude el cuadro del certamen.`;
            } else {
                headline = pickVariant([
                    `Noche de copa ideal: ${userTeam.name} vence ${scoreText} a ${oppName} en ${compLabel}`,
                    `${userTeam.name} pisa fuerte en ${stageName || compLabel} y supera a ${oppName} (${scoreText})`,
                ], seed);
                subheadline = `Paso firme ${venueLabel} en el camino de ${stageFullLabel}.`;
            }
            quote = `"En las noches de copa cada detalle pesa el doble. El equipo mostró personalidad para competir al máximo nivel."`;
        } else if (isDraw) {
            headline = leg === 1
                ? `Serie abierta en ${stageName || compLabel}: ${homeTeamName} y ${awayTeamName} empatan ${scoreText} en la ida`
                : `Paridad en ${stageName || compLabel}: empate ${scoreText} entre ${homeTeamName} y ${awayTeamName}`;
            subheadline = `Todo queda por resolverse tras noventa minutos muy disputados ${venueLabel}.`;
            quote = `"Sacamos un resultado que deja abierta la historia. En copa hay que saber jugar series de 180 minutos."`;
        } else {
            if (didLoseOnPens) {
                headline = `Desenlace cruel por penales: ${userTeam.name} cae ante ${oppName} (${penText}) en ${compLabel}`;
                subheadline = `Igualaron ${scoreText}${aggText ? ` (${aggText})` : ''} y se despide con la frente en alto en ${stageFullLabel}.`;
            } else if (leg === 2 && eliminatedOnTie) {
                headline = `${userTeam.name} se despide de ${compLabel} ante ${oppName} (${aggText || scoreText})`;
                subheadline = `Fin del recorrido en ${stageFullLabel} tras una llave exigente.`;
            } else if (leg === 1) {
                headline = `Tendrá que remontar: ${userTeam.name} cae ${scoreText} ante ${oppName} en la ida de ${compLabel}`;
                subheadline = `La serie de ${stageFullLabel} queda cuesta arriba de cara al desquite.`;
            } else {
                headline = `Noche adversa en ${compLabel}: ${userTeam.name} pierde ${scoreText} frente a ${oppName}`;
                subheadline = `Tropiezo ${venueLabel} en ${stageFullLabel} que obliga a ajustar el enfoque.`;
            }
            quote = `"El margen de error en esta competición es mínimo. Pagamos caro nuestras desatenciones."`;
        }
    } else {
        // League match
        if (isUpset) {
            badgeLabel = 'BATACAZO DE LA FECHA';
            headline = `Golpe histórico: ${userTeam.name} tumba al gigante ${oppName} (${scoreText})`;
            subheadline = `El conjunto dirigido por ${coachName} firmó una de las sorpresas más resonantes de ${compLabel}.`;
            quote = `"El equipo creyó en el plan desde el minuto uno. Este triunfo demuestra de qué está hecho este vestuario."`;
        } else if (hasHatTrick && isEffectiveWin && hatTrickPlayer) {
            badgeLabel = 'TRIPLETE ESTELAR';
            headline = `¡Noche de Hat-Trick! ${hatTrickPlayer} lidera la victoria de ${userTeam.name} sobre ${oppName} (${scoreText})`;
            subheadline = `Exhibición memorable de ${hatTrickPlayer} ${venueLabel} para sumar tres puntos en ${compLabel}.`;
            quote = `"Cuando nuestros delanteros están así de finos, el equipo transmite una enorme seguridad."`;
        } else if (lateWinner && isEffectiveWin && lateGoal) {
            badgeLabel = 'TRIUNFO AGÓNICO';
            headline = `¡Sobre la hora! Gol al ${lateGoal.minute}' de ${lateGoal.playerName} y fiesta de ${userTeam.name} (${scoreText})`;
            subheadline = `Triunfo de pura garra sobre el cierre frente a ${oppName} ${venueLabel} por ${compLabel}.`;
            quote = `"Nunca bajamos los brazos. Ganar en el descuento vale muchísimo para la moral del grupo."`;
        } else if (isThrashing) {
            headline = pickVariant([
                `Exhibición total: ${userTeam.name} golea a ${oppName} por ${scoreText}`,
                `Festival de goles: ${userTeam.name} aplasta ${scoreText} a ${oppName}`,
            ], seed);
            subheadline = `Contundencia ofensiva ${venueLabel} para sumar tres puntos de autoridad en ${compLabel}.`;
            quote = `"Salimos a buscar el partido sin especular y el equipo respondió con fútbol y eficacia en ambas áreas."`;
        } else if (isEffectiveWin) {
            headline = pickVariant([
                `${userTeam.name} se impone ante ${oppName} y suma de a tres (${scoreText})`,
                `${userTeam.name} doblega ${scoreText} a ${oppName} y se afirma en ${compLabel}`,
                `Solidez y victoria: ${userTeam.name} supera a ${oppName} por ${scoreText}`,
            ], seed);
            subheadline = `Triunfo sólido ${venueLabel} que consolida el trabajo del cuerpo técnico en ${compLabel}.`;
            quote = `"Supimos sufrir cuando el rival apretó y golpeamos en los momentos justos. Es un paso muy valioso."`;
        } else if (isDraw) {
            headline = pickVariant([
                `Reparto de puntos entre ${homeTeamName} y ${awayTeamName} (${scoreText})`,
                `Paridad ${venueLabel}: ${userTeam.name} iguala ${scoreText} con ${oppName}`,
            ], seed);
            subheadline = `Duelo parejo e intenso ${venueLabel} correspondiente a ${compLabel}.`;
            quote = `"Fue un partido muy táctico y cerrado. Sumar siempre importa, aunque nos quedamos con ganas de más."`;
        } else if (isBadLoss) {
            headline = `Noche dura para ${userTeam.name}: caída por ${scoreText} frente a ${oppName}`;
            subheadline = `La goleada sufrida ${venueLabel} enciende las alarmas en la interna deportiva y exige reacción inmediata.`;
            quote = `"Hoy no estuvimos a la altura en las marcas ni en la intensidad. Toca hacer autocrítica puertas adentro."`;
        } else {
            headline = pickVariant([
                `${userTeam.name} cae ante ${oppName} en un duelo disputado (${scoreText})`,
                `Sin premio ${venueLabel}: ${userTeam.name} pierde ${scoreText} frente a ${oppName}`,
            ], seed);
            subheadline = `Pese al empuje final, el equipo se quedó con las manos vacías por ${compLabel}.`;
            quote = `"Tuvimos pasajes de buen juego, pero nos faltó precisión en los últimos metros para cambiar la historia."`;
        }
    }

    const scorerSummary = scorers.length > 0
        ? `Los tantos del encuentro llevaron la firma de ${scorers
              .slice(0, 6)
              .map(s => `${s.playerName} (${s.minute}')`)
              .join(', ')}.`
        : `El trámite se resolvió con intensidad táctica en ambas áreas a lo largo de los noventa minutos.`;

    const contextParagraphParts: string[] = [];
    if (isCupMatch) {
        if (aggText || penText) {
            contextParagraphParts.push(
                `En el balance de la serie de ${stageFullLabel}, el desenlace quedó sellado con ${[aggText, penText].filter(Boolean).join(' y ')}.`
            );
        } else {
            contextParagraphParts.push(
                `El resultado impacta de lleno en la campaña de ${userTeam.name} dentro de ${stageFullLabel}.`
            );
        }
    } else if (leaguePosition !== undefined && leaguePoints !== undefined) {
        contextParagraphParts.push(
            `Con este marcador, ${userTeam.name} se ubica en el ${leaguePosition}º puesto de la tabla de ${compLabel} con ${leaguePoints} puntos.`
        );
    } else {
        contextParagraphParts.push(
            `El resultado impacta de lleno en la recta de objetivos que persigue la directiva esta temporada.`
        );
    }

    if (isDerby && h2h && h2h.played > 0) {
        contextParagraphParts.push(
            `En el cruce directo de la temporada ${season} frente a ${oppName}, el balance ahora marca ${h2h.userWins}G · ${h2h.draws}E · ${h2h.oppWins}P.`
        );
    } else if (streak && streak.kind !== 'none') {
        if (streak.kind === 'win') {
            contextParagraphParts.push(`${userTeam.name} encadena ya ${streak.count} victorias consecutivas en todas las competencias.`);
        } else if (streak.kind === 'unbeaten') {
            contextParagraphParts.push(`El conjunto dirigido por ${coachName} estira su invicto a ${streak.count} partidos oficiales.`);
        } else if (streak.kind === 'winless') {
            contextParagraphParts.push(`El equipo acumula ${streak.count} encuentros sin conocer la victoria y busca cortar la racha.`);
        }
    }

    if (leadScorerObj) {
        contextParagraphParts.push(
            `${leadScorerObj.name} fue uno de los nombres propios más observados por la prensa y la afición durante la jornada.`
        );
    }

    let statCallout: NewsStatCallout | undefined;
    if (isKnockoutStage && (aggText || penText)) {
        statCallout = {
            label: `${stageName || 'Eliminatoria'} · ${compLabel}`,
            value: [aggText, penText].filter(Boolean).join(' · '),
            detail: isComeback
                ? 'Clasificación lograda tras remontar la serie'
                : qualifiedOnTie
                    ? `${userTeam.name} avanza de ronda`
                    : eliminatedOnTie
                        ? `Eliminación ante ${oppName}`
                        : `Serie en juego (Ida)`,
        };
    } else if (isDerby && h2h && h2h.played > 0) {
        statCallout = {
            label: `Historial ${derbyName} (${season})`,
            value: `${h2h.userWins}G · ${h2h.draws}E · ${h2h.oppWins}P`,
            detail: h2h.lastMeetingScore
                ? `Antecedente previo: ${h2h.lastMeetingScore}`
                : `${h2h.played} clásico(s) disputado(s) esta temporada`,
        };
    } else if (hasHatTrick && hatTrickPlayer) {
        statCallout = {
            label: 'Actuación Estelar',
            value: `Hat-trick de ${hatTrickPlayer}`,
            detail: `${compLabel} · ${scoreText}`,
        };
    } else if (lateGoal) {
        statCallout = {
            label: 'Minuto Decisivo',
            value: `Gol al ${lateGoal.minute}'`,
            detail: `${lateGoal.playerName} convirtió en el cierre`,
        };
    } else if (streak && streak.kind !== 'none') {
        statCallout = {
            label: 'Racha Actual',
            value: streak.kind === 'win'
                ? `${streak.count} victorias seguidas`
                : streak.kind === 'unbeaten'
                    ? `${streak.count} partidos invicto`
                    : `${streak.count} sin ganar`,
            detail: leaguePosition !== undefined && leaguePoints !== undefined && !isCupMatch
                ? `${leaguePosition}º puesto · ${leaguePoints} pts`
                : compLabel,
        };
    } else if (!isCupMatch && leaguePosition !== undefined && leaguePoints !== undefined) {
        statCallout = {
            label: 'Ubicación en Liga',
            value: `${leaguePosition}º puesto (${leaguePoints} pts)`,
            detail: compLabel,
        };
    }

    const body = [
        `${homeTeamName} y ${awayTeamName} protagonizaron un nuevo capítulo de ${stageFullLabel} ${venueLabel}, cerrando el marcador en ${scoreText}${penText ? ` (${penText})` : ''}. ${scorerSummary}`,
        contextParagraphParts.join(' '),
    ].join('\n\n');

    const matchMeta: NewsMatchMeta = {
        homeTeamId,
        awayTeamId,
        homeTeamName,
        awayTeamName,
        homeScore,
        awayScore,
        competition: compLabel,
        scorers: scorers.slice(0, 8).map(s => ({ playerName: s.playerName, minute: s.minute })),
        isUserWin: isEffectiveWin,
        isUserDraw: isDraw,
        isUserLoss: isEffectiveLoss,
        stageName,
        leg,
        aggregateScore,
        penalties,
        isDerby,
        derbyName: derbyInfo?.derbyName,
        isCupMatch,
    };

    const sourceName = isCupMatch && isInternationalLike(competition)
        ? pickVariant(['Apex Global Wire', 'World Football Desk'], seed)
        : getRegionalMediaSource(userTeam.leagueId, 'match', seed);

    const tags = [compLabel];
    if (stageName) tags.push(stageName);
    if (isDerby) tags.push(derbyInfo?.derbyName || 'Clásico');
    tags.push(isEffectiveWin ? 'Victoria' : isDraw ? 'Empate' : 'Derrota');

    return {
        id: `match_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        headline,
        subheadline,
        body,
        quote,
        quoteAuthor,
        date: formatDate(date),
        type: isBadLoss ? 'warning' : 'match',
        sourceName,
        badgeLabel,
        statCallout,
        isBreaking: isCupDerby || isDerby || isFinal || isThrashing || isBadLoss || isUpset || Boolean(penalties) || isComeback,
        tags,
        teamId: userTeam.id,
        playerId: leadScorerObj?.id,
        playerName: leadScorerObj?.name,
        playerPhoto: leadScorerObj?.photo,
        matchMeta,
    };
}

function isInternationalLike(competition?: string): boolean {
    if (!competition) return false;
    return ['Champions_League', 'Europa_League', 'UEFA_Super_Cup', 'Copa_Libertadores', 'Copa_Sudamericana', 'Recopa_Sudamericana', 'Copa_Intercontinental', 'Club_World_Cup'].includes(competition);
}

/**
 * Generates an atmospheric pre-match preview article before upcoming derbies or cup knockout ties.
 */
export function buildMatchPreviewNews(params: MatchPreviewNewsParams): NewsItem {
    const {
        userTeam,
        opponent,
        isHome,
        competition,
        stageName: rawStageName,
        leg,
        leg1ScoreForUser,
        derbyInfo,
        h2h,
        userPosition,
        oppPosition,
        date,
        week,
        isCupMatch,
        isKnockoutStage,
        isFinal,
    } = params;

    const compLabel = formatCompetitionDisplayName(competition);
    const stageName = translateStageName(rawStageName);
    const isDerby = Boolean(derbyInfo?.isDerby);
    const derbyName = derbyInfo?.derbyName || 'el Clásico';
    const userOvr = userTeam.squadPower?.overall || 75;
    const oppOvr = opponent.squadPower?.overall || 75;
    const venueLabel = isHome ? `en el ${userTeam.stadiumName || 'estadio propio'}` : `como visitante ante ${opponent.name}`;

    let badgeLabel = isDerby && isCupMatch
        ? 'PREVIA · CLÁSICO COPERO'
        : isDerby
            ? 'PREVIA DEL CLÁSICO'
            : isFinal
                ? 'PREVIA · GRAN FINAL'
                : 'PREVIA DE COPA';

    let headline = '';
    let subheadline = '';

    if (isDerby && isCupMatch) {
        headline = `Cuenta regresiva para un ${derbyName} copero: ${userTeam.name} vs ${opponent.name} en ${compLabel}`;
        subheadline = `${stageName ? `${stageName}${leg ? ` (${leg === 1 ? 'Ida' : 'Vuelta'})` : ''} — ` : ''}El clásico paraliza el continente en busca de la gloria.`;
    } else if (isDerby) {
        headline = `Clima de ${derbyName}: ${userTeam.name} se prepara para enfrentar a ${opponent.name}`;
        subheadline = `Se viene un duelo de máxima rivalidad ${venueLabel} por ${compLabel}.`;
    } else if (isFinal) {
        headline = `A las puertas de la gloria: ${userTeam.name} y ${opponent.name} definen la ${compLabel}`;
        subheadline = `Todo listo para la Gran Final donde se consagrará al campeón.`;
    } else {
        headline = `Previa de ${stageName || 'Noche de Copa'}: ${userTeam.name} mide fuerzas ante ${opponent.name} en ${compLabel}`;
        subheadline = `${leg === 2 && leg1ScoreForUser ? `La serie llega ${leg1ScoreForUser.userGoals}-${leg1ScoreForUser.oppGoals} desde la ida.` : `Cruce decisivo ${venueLabel} por el cuadro de ${compLabel}.`}`;
    }

    const standingLine = (!isCupMatch && userPosition && oppPosition)
        ? `${userTeam.name} marcha ${userPosition}º y ${opponent.name} ocupa el ${oppPosition}º lugar en la tabla.`
        : `El duelo medirá dos planteles competitivos: ${userTeam.name} (${userOvr} OVR) frente a ${opponent.name} (${oppOvr} OVR).`;

    const legLine = leg === 2 && leg1ScoreForUser
        ? leg1ScoreForUser.userGoals > leg1ScoreForUser.oppGoals
            ? `Tras imponerse ${leg1ScoreForUser.userGoals}-${leg1ScoreForUser.oppGoals} en la ida, el equipo buscará sostener o ampliar la ventaja.`
            : leg1ScoreForUser.userGoals < leg1ScoreForUser.oppGoals
                ? `Luego del ${leg1ScoreForUser.userGoals}-${leg1ScoreForUser.oppGoals} adverso en la ida, la misión es clara: remontar la serie junto a su gente.`
                : `Con el marcador global igualado (${leg1ScoreForUser.userGoals}-${leg1ScoreForUser.oppGoals}), la llave está completamente abierta.`
        : '';

    const statCallout: NewsStatCallout = isKnockoutStage && leg === 2 && leg1ScoreForUser
        ? {
            label: `Ida de ${stageName || compLabel}`,
            value: `${userTeam.shortName || userTeam.name} ${leg1ScoreForUser.userGoals} - ${leg1ScoreForUser.oppGoals} ${opponent.shortName || opponent.name}`,
            detail: `Definición en partido de vuelta`,
        }
        : h2h && h2h.played > 0
            ? {
                label: 'Antecedentes del Ciclo',
                value: `${h2h.userWins}G · ${h2h.draws}E · ${h2h.oppWins}P`,
                detail: `${userTeam.name} (${userOvr} OVR) vs ${opponent.name} (${oppOvr} OVR)`,
            }
            : {
                label: 'Comparativa de Planteles',
                value: `${userOvr} OVR vs ${oppOvr} OVR`,
                detail: `${compLabel}${stageName ? ` · ${stageName}` : ''}`,
            };

    const body = [
        `La expectativa crece en la antesala del próximo compromiso oficial: ${userTeam.name} enfrentará a ${opponent.name} ${venueLabel} por ${stageName ? `${stageName} de ${compLabel}` : compLabel}.`,
        [standingLine, legLine].filter(Boolean).join(' '),
    ].join('\n\n');

    return {
        id: `preview_${week}_${opponent.id}_${isCupMatch ? 'cup' : 'lg'}`,
        headline,
        subheadline,
        body,
        date: formatDate(date),
        type: 'standard',
        sourceName: isInternationalLike(competition)
            ? 'Apex Global Wire'
            : getRegionalMediaSource(userTeam.leagueId, 'standard', week + opponent.id),
        badgeLabel,
        statCallout,
        isBreaking: isDerby || isFinal,
        tags: ['Previa', compLabel, isDerby ? derbyName : (stageName || opponent.shortName || opponent.name)],
        teamId: userTeam.id,
    };
}

/**
 * Generates an intelligent, state-aware editorial story based on the user's real table position,
 * squad stars, youth academy, finances, active streaks, or presidential climate.
 * Uses rotating variants per topic so recurring beats never stall on headline deduplication.
 */
export function buildContextualClubNews(
    gameState: GameState,
    customDate?: Date,
    streak?: { kind: 'win' | 'unbeaten' | 'winless' | 'none'; count: number }
): NewsItem {
    const team = gameState.team;
    const dateStr = formatDate(customDate || gameState.currentDate);
    const weekNumber = gameState.currentWeek || 1;
    const season = gameState.season || 2026;
    const seed = weekNumber + season + team.id;
    const recentHeadlines = new Set(
        (gameState.newsFeed || []).map(n => cleanHeadlineText(n.headline).toLowerCase())
    );

    const leagueTable = (team.leagueId !== 'CONMEBOL' && team.leagueId !== 'UEFA') ? (gameState.leagueTables?.[team.leagueId as LeagueId] || []) : [];
    const sorted = [...leagueTable].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference);
    const rowIdx = sorted.findIndex(r => r.teamId === team.id);
    const position = rowIdx >= 0 ? rowIdx + 1 : undefined;
    const row = rowIdx >= 0 ? sorted[rowIdx] : undefined;

    const topScorer = [...(team.squad || [])]
        .filter(p => (p.stats?.goals || 0) > 0)
        .sort((a, b) => (b.stats?.goals || 0) - (a.stats?.goals || 0))[0];

    const topStar = [...(team.squad || [])].sort((a, b) => b.rating - a.rating)[0];
    const topProspect = [...(gameState.youthAcademy || [])].sort((a, b) => (b.potential || b.rating) - (a.potential || a.rating))[0];
    const expiringStar = [...(team.squad || [])]
        .filter(p => p.contractYears <= 1 && p.rating >= 74)
        .sort((a, b) => b.rating - a.rating)[0];

    const presidentName = gameState.playerProfile?.name || 'La Presidencia';
    const coachName = team.coach?.name || 'el cuerpo técnico';
    const candidates: NewsItem[] = [];

    // 0. Active Team Streak spotlight
    if (streak && streak.kind !== 'none') {
        if (streak.kind === 'win' || streak.kind === 'unbeaten') {
            const label = streak.kind === 'win' ? `${streak.count} victorias seguidas` : `${streak.count} partidos invicto`;
            candidates.push({
                id: `ctx_streak_${weekNumber}_${Date.now()}`,
                headline: pickVariant([
                    `Momento arrollador: ${team.name} acumula ${label}`,
                    `Imparable en el campo: ${team.name} sostiene una racha de ${label}`,
                ], seed),
                subheadline: `La regularidad futbolística fortalece la confianza del vestuario y de los socios.`,
                body: `El funcionamiento colectivo de ${team.name} atraviesa su punto más alto del semestre con ${label}.\n\n${coachName} mantiene la concentración del plantel sabiendo que sostener este ritmo acercará al club a sus metas.`,
                quote: `"La racha es fruto del trabajo diario y la ambición del plantel, pero no podemos relajarnos."`,
                quoteAuthor: coachName,
                date: dateStr,
                type: 'achievement',
                badgeLabel: 'RACHA POSITIVA',
                statCallout: { label: 'Racha Vigente', value: label, detail: position ? `Puesto ${position}º en liga` : 'Temporada en curso' },
                sourceName: getRegionalMediaSource(team.leagueId, 'achievement', seed),
                tags: ['Racha', team.shortName || team.name],
                teamId: team.id,
                playerId: topStar?.id,
                playerName: topStar?.name,
                playerPhoto: topStar?.photo,
            });
        } else if (streak.kind === 'winless') {
            candidates.push({
                id: `ctx_slump_${weekNumber}_${Date.now()}`,
                headline: `Alerta deportiva en ${team.name}: ${streak.count} partidos sin triunfos exigen reacción`,
                subheadline: `El cuerpo técnico revisa variantes tácticas para cortar la sequía de resultados.`,
                body: `Tras sumar ${streak.count} encuentros sin victorias, la semana de entrenamientos en ${team.name} se vive bajo máxima exigencia.\n\nDesde la dirigencia encabezada por ${presidentName} piden respaldo y templanza para revertir el presente.`,
                quote: `"En los momentos difíciles es cuando más unido debe estar el vestuario."`,
                quoteAuthor: presidentName,
                date: dateStr,
                type: 'warning',
                badgeLabel: 'SEÑAL DE ALERTA',
                statCallout: { label: 'Tendencia Reciente', value: `${streak.count} sin ganar`, detail: position ? `Puesto ${position}º en liga` : 'Exige reacción' },
                sourceName: getRegionalMediaSource(team.leagueId, 'warning', seed),
                tags: ['Actualidad', 'Vestuario'],
                teamId: team.id,
            });
        }
    }

    // 1. Title race / table position analysis
    if (position !== undefined && row) {
        if (position <= 3) {
            const headline = pickVariant([
                `${team.name} sostiene el pulso en la zona alta del campeonato`,
                `Candidato firme: ${team.name} defiende su lugar en el podio (${position}º)`,
                `Ilusión intacta: ${team.name} pelea arriba con ${row.points} puntos`,
            ], seed);
            candidates.push({
                id: `ctx_title_${weekNumber}_${Date.now()}`,
                headline,
                subheadline: `El equipo marcha ${position}º con ${row.points} puntos y alimenta la ilusión de los socios.`,
                body: `La regularidad mostrada por ${team.name} bajo la conducción de ${coachName} lo mantiene entre los principales aspirantes de la categoría.\n\nCon ${row.won} victorias y una diferencia de gol de ${row.goalDifference >= 0 ? `+${row.goalDifference}` : row.goalDifference}, la prensa especializada destaca la solidez colectiva del plantel.`,
                quote: `"El compromiso del grupo en cada entrenamiento explica por qué estamos peleando arriba."`,
                quoteAuthor: coachName,
                date: dateStr,
                type: 'standard',
                statCallout: { label: 'Campaña Actual', value: `${position}º · ${row.points} pts`, detail: `${row.won}PG · ${row.drawn}PE · ${row.lost}PP (DG ${row.goalDifference >= 0 ? `+${row.goalDifference}` : row.goalDifference})` },
                sourceName: getRegionalMediaSource(team.leagueId, 'standard', 1),
                tags: ['Tabla de Posiciones', 'Análisis Táctico'],
                teamId: team.id,
                playerId: topStar?.id,
                playerName: topStar?.name,
                playerPhoto: topStar?.photo,
            });
        } else if (position >= Math.max(12, Math.floor(sorted.length * 0.72))) {
            const headline = pickVariant([
                `Presión creciente en ${team.name} para escalar posiciones`,
                `Urgencia de puntos: ${team.name} busca despegar desde el ${position}º puesto`,
            ], seed);
            candidates.push({
                id: `ctx_pressure_${weekNumber}_${Date.now()}`,
                headline,
                subheadline: `Ubicado en el ${position}º lugar con ${row.points} pts, el club busca respuestas futbolísticas inmediatas.`,
                body: `La actualidad deportiva de ${team.name} genera debate en el entorno del club tras acumular ${row.points} puntos en la presente campaña.\n\nDesde la dirección deportiva analizan ajustes tácticos junto a ${coachName} para recuperar terreno en las próximas jornadas.`,
                quote: `"Sabemos dónde estamos y trabajamos el doble para devolver al club al lugar que merece."`,
                quoteAuthor: presidentName,
                date: dateStr,
                type: 'warning',
                sourceName: getRegionalMediaSource(team.leagueId, 'warning', 2),
                tags: ['Actualidad', 'Vestuario'],
                teamId: team.id,
            });
        }
    }

    // 2. Top scorer spotlight
    if (topScorer && (topScorer.stats?.goals || 0) >= 3) {
        const goals = topScorer.stats?.goals || 0;
        const headline = pickVariant([
            `${topScorer.name}, la referencia ofensiva que sostiene a ${team.name}`,
            `Olfato goleador: ${topScorer.name} suma ${goals} tantos en la campaña de ${team.name}`,
        ], seed);
        candidates.push({
            id: `ctx_scorer_${weekNumber}_${Date.now()}`,
            headline,
            subheadline: `Con ${goals} goles oficiales en el curso, el atacante atraviesa un momento determinante.`,
            body: `El rendimiento de ${topScorer.name} (${topScorer.rating} OVR) no pasa inadvertido en el fútbol local. Sus ${goals} anotaciones han resultado decisivas en la cosecha de ${team.name}.\n\nVarios analistas señalan que mantener su frescura física será clave para el tramo decisivo del calendario.`,
            quote: `"Me siento con confianza y el equipo me asiste muy bien. Quiero seguir aportando goles para la gente."`,
            quoteAuthor: topScorer.name,
            date: dateStr,
            type: 'achievement',
            statCallout: { label: 'Goleador del Plantel', value: `${goals} goles`, detail: `${topScorer.name} · ${topScorer.rating} OVR` },
            sourceName: getRegionalMediaSource(team.leagueId, 'achievement', 3),
            tags: ['Figura del Club', 'Goleadores'],
            teamId: team.id,
            playerId: topScorer.id,
            playerName: topScorer.name,
            playerPhoto: topScorer.photo,
        });
    }

    // 3. Contract renewal alert
    if (expiringStar) {
        const headline = pickVariant([
            `Agenda de despachos: el futuro de ${expiringStar.name} entra en etapa clave`,
            `Alerta de contrato: ${team.name} analiza la renovación de ${expiringStar.name}`,
        ], seed);
        candidates.push({
            id: `ctx_contract_${weekNumber}_${Date.now()}`,
            headline,
            subheadline: `El futbolista de ${expiringStar.rating} OVR transita su último año de contrato con ${team.name}.`,
            body: `La secretaría técnica encabezada por ${presidentName} sigue de cerca la situación contractual de ${expiringStar.name}, cuyo vínculo vigente vence al cierre de la temporada.\n\nAsegurar su continuidad evitaría que clubes competidores intenten seducirlo como agente libre en el próximo mercado.`,
            quote: `"Valoramos enormemente su peso en el vestuario y evaluaremos los tiempos de renovación con responsabilidad."`,
            quoteAuthor: presidentName,
            date: dateStr,
            type: 'transfer',
            sourceName: getRegionalMediaSource(team.leagueId, 'transfer', 4),
            tags: ['Contratos', 'Mercado'],
            teamId: team.id,
            playerId: expiringStar.id,
            playerName: expiringStar.name,
            playerPhoto: expiringStar.photo,
        });
    }

    // 4. Youth Academy gem
    if (topProspect) {
        const headline = pickVariant([
            `Informe de Cantera: ${topProspect.name} pide pista en ${team.name}`,
            `Joya de las inferiores: ${topProspect.name} deslumbra en la academia de ${team.name}`,
        ], seed);
        candidates.push({
            id: `ctx_youth_${weekNumber}_${Date.now()}`,
            headline,
            subheadline: `El juvenil (${topProspect.position}, potencial ${topProspect.potential || topProspect.rating}) brilla en las divisiones formativas.`,
            body: `Los reportes semanales del cuerpo formativo destacan la madurez futbolística de ${topProspect.name} en las sesiones de inferiores.\n\nCon apenas ${topProspect.age || 17} años, su proyección lo posiciona como uno de los activos más prometedores de la academia del club.`,
            date: dateStr,
            type: 'standard',
            sourceName: getRegionalMediaSource(team.leagueId, 'standard', 5),
            tags: ['Cantera', 'Juveniles'],
            teamId: team.id,
        });
    }

    // 5. Political / Financial / Institutional pulse
    const fanRating = gameState.fanApproval?.rating ?? 65;
    const balance = gameState.finances?.balance ?? 0;
    if (gameState.mandate?.isElectionYear) {
        candidates.push({
            id: `ctx_election_${weekNumber}_${Date.now()}`,
            headline: `Clima electoral en ${team.name} (Sem. ${weekNumber}): los socios evalúan la gestión`,
            subheadline: `Con ${fanRating}% de aprobación social, el oficialismo prepara su balance de mandato.`,
            body: `El año electoral comienza a tomar temperatura en los pasillos de ${team.name}. Los socios observan tanto los resultados deportivos como el equilibrio financiero (${formatCurrencyShort(balance)}) alcanzado durante el ciclo.\n\nCumplir las promesas de campaña será determinante en las urnas.`,
            date: dateStr,
            type: 'institutional',
            sourceName: 'Comunicado Oficial',
            tags: ['Elecciones', 'Socios'],
            teamId: team.id,
        });
    } else if (balance < 0) {
        candidates.push({
            id: `ctx_finance_${weekNumber}_${Date.now()}`,
            headline: `Alerta en tesorería (Sem. ${weekNumber}): la directiva ajusta prioridades en ${team.name}`,
            subheadline: `El saldo negativo (${formatCurrencyShort(balance)}) obliga a optimizar la masa salarial y comercial.`,
            body: `El área financiera del club sigue de cerca el flujo de caja semanal para evitar desequilibrios en el presupuesto operativo.\n\nLas opciones de patrocinio y una buena recaudación en el ${gameState.stadium?.name || 'estadio'} aparecen como herramientas clave para sanear las cuentas.`,
            date: dateStr,
            type: 'warning',
            sourceName: 'Comunicado Oficial',
            tags: ['Finanzas', 'Tesorería'],
            teamId: team.id,
        });
    } else {
        candidates.push({
            id: `ctx_tactics_${weekNumber}_${Date.now()}`,
            headline: `Puesta a punto en la semana ${weekNumber}: ${coachName} afina el esquema de ${team.name}`,
            subheadline: `Con ${fanRating}% de aprobación social, el plantel trabaja automatismos en ${team.customLineup?.formation || team.coach?.preferredFormation || '4-3-3'}.`,
            body: `Con el respaldo de un ${fanRating}% de aprobación entre los socios, ${team.name} continúa puliendo detalles tácticos en su esquema ${team.customLineup?.formation || team.coach?.preferredFormation || '4-3-3'}.\n\n${topStar ? `${topStar.name} lidera las prácticas con máxima exigencia competitiva.` : 'La plantilla completa trabajó con intensidad.'}`,
            quote: `"La concentración en los detalles marca la diferencia en un torneo tan largo."`,
            quoteAuthor: topStar?.name || coachName,
            date: dateStr,
            type: 'standard',
            sourceName: getRegionalMediaSource(team.leagueId, 'standard', weekNumber),
            tags: ['Entrenamiento', 'Club'],
            teamId: team.id,
            playerId: topStar?.id,
            playerName: topStar?.name,
            playerPhoto: topStar?.photo,
        });
    }

    if (topStar) {
        candidates.push({
            id: `ctx_leader_${weekNumber}_${Date.now()}`,
            headline: `${topStar.name} marca el pulso competitivo en la semana ${weekNumber} de ${team.name}`,
            subheadline: `Con ${topStar.rating} OVR, el referente de ${team.name} lidera la exigencia del vestuario.`,
            body: `De cara a la continuidad del calendario en la semana ${weekNumber}, el cuerpo técnico de ${team.name} se apoya en la jerarquía de ${topStar.name}.\n\nLa planificación física y táctica apunta a sostener la regularidad competitiva en todos los frentes.`,
            date: dateStr,
            type: 'standard',
            sourceName: getRegionalMediaSource(team.leagueId, 'standard', weekNumber + 2),
            tags: ['Vestuario', 'Referentes'],
            teamId: team.id,
            playerId: topStar.id,
            playerName: topStar.name,
            playerPhoto: topStar.photo,
        });
    }

    const freshCandidates = candidates.filter(
        c => !recentHeadlines.has(cleanHeadlineText(c.headline).toLowerCase())
    );
    const pool = freshCandidates.length > 0 ? freshCandidates : candidates;
    return pool[Math.floor(Math.random() * pool.length)];
}

export function buildPlayerOfTheWeekNews(
    player: Player,
    team: Team,
    opponentName: string,
    resultString: string,
    date: Date,
    extra?: { goalsInMatch?: number; competition?: string; isDerby?: boolean }
): NewsItem {
    const goals = extra?.goalsInMatch ?? 0;
    const compName = extra?.competition ? formatCompetitionDisplayName(extra.competition) : undefined;
    const goalPhrase = goals >= 3
        ? `Hat-trick memorable (${goals} goles)`
        : goals === 2
            ? `Doblete decisivo (${goals} goles)`
            : goals === 1
                ? `Gol clave y liderazgo`
                : `Actuación estelar (${player.rating} OVR)`;

    const headline = goals >= 3
        ? `Figura de la Fecha: Hat-trick de ${player.name} en el triunfo de ${team.name}`
        : goals === 2
            ? `Figura de la Fecha: ${player.name} firma un doblete para ${team.name}`
            : `Figura de la Fecha: ${player.name} brilla con ${team.name}`;

    return {
        id: `potw_${Date.now()}_${player.id}`,
        headline,
        subheadline: `${goalPhrase} en el ${resultString}${compName ? ` por ${compName}` : ''}.`,
        body: `La prensa especializada eligió a ${player.name} (${player.rating} OVR, valuado en ${formatCurrencyShort(player.value)}) como la gran figura de la jornada tras ser determinante frente a ${opponentName}${goals > 0 ? ` con ${goals} ${goals === 1 ? 'anotación' : 'anotaciones'}` : ''}.\n\nSu jerarquía en los momentos clave volvió a inclinar la balanza para ${team.name}.`,
        quote: `"Cuando los compañeros te respaldan dentro de la cancha, todo fluye con naturalidad."`,
        quoteAuthor: player.name,
        date: formatDate(date),
        type: 'achievement',
        badgeLabel: extra?.isDerby ? 'FIGURA DEL CLÁSICO' : 'FIGURA DE LA FECHA',
        statCallout: {
            label: compName || 'Actuación Destacada',
            value: goals > 0 ? `${goals} ${goals === 1 ? 'gol' : 'goles'} · ${player.rating} OVR` : `${player.rating} OVR`,
            detail: resultString,
        },
        sourceName: getRegionalMediaSource(team.leagueId, 'achievement', player.id),
        tags: ['Jugador de la Semana', team.shortName || team.name, ...(compName ? [compName] : [])],
        playerId: player.id,
        playerName: player.name,
        playerPhoto: player.photo,
        teamId: team.id,
    };
}
