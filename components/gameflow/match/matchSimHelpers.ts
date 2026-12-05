import { Team } from '../../../types';

export interface ParsedEvent {
    minute: number;
    type: 'goal' | 'save' | 'yellow_card' | 'red_card' | 'whistle' | 'normal';
    rawText: string;
    cleanText: string;
    scorerName?: string;
    teamName?: string;
    isHome?: boolean;
}

export interface GoalPopupState {
    team: Team;
    color: string;
    minute: number;
    scorer?: string;
    text: string;
}

export function formatCompetitionName(raw?: string, isMidweek?: boolean): string {
    if (!raw) return isMidweek ? 'Copa Nacional' : 'Liga';
    const map: Record<string, string> = {
        Torneo_Apertura: 'Torneo Apertura',
        Torneo_Clausura: 'Torneo Clausura',
        Playoffs_Apertura: 'Playoffs Apertura',
        Playoffs_Clausura: 'Playoffs Clausura',
        nacional_primer_ascenso: 'Final 1º Ascenso',
        nacional_reducido: 'Playoff Reducido',
    };
    if (map[raw]) return map[raw];
    return raw.replace(/_/g, ' ');
}

export function parseHexRgb(hex?: string): [number, number, number] | null {
    const clean = (hex || '').replace('#', '').trim();
    if (!/^[0-9a-fA-F]{6}$/.test(clean)) return null;
    return [
        parseInt(clean.slice(0, 2), 16),
        parseInt(clean.slice(2, 4), 16),
        parseInt(clean.slice(4, 6), 16),
    ];
}

export function ensureVisibleAccent(hex: string | undefined, fallback: string): string {
    const rgb = parseHexRgb(hex);
    if (!rgb) return fallback;
    const lum = (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
    return lum < 0.15 ? fallback : `#${(hex || '').replace('#', '')}`;
}

export function resolveMatchColors(home: Team, away: Team): { homeColor: string; awayColor: string } {
    const homeColor = ensureVisibleAccent(home.primaryColor, '#2DD4FF');
    let awayColor = ensureVisibleAccent(away.primaryColor, '#FFC940');

    const hRgb = parseHexRgb(homeColor);
    const aRgb = parseHexRgb(awayColor);
    if (hRgb && aRgb) {
        const dist = Math.hypot(hRgb[0] - aRgb[0], hRgb[1] - aRgb[1], hRgb[2] - aRgb[2]);
        if (dist < 95) {
            const alt = ensureVisibleAccent(away.secondaryColor, '#FFC940');
            const altRgb = parseHexRgb(alt);
            const altDist = altRgb ? Math.hypot(hRgb[0] - altRgb[0], hRgb[1] - altRgb[1], hRgb[2] - altRgb[2]) : 0;
            awayColor = altDist >= 95 ? alt : '#FFC940';
        }
    }
    return { homeColor, awayColor };
}

export function sanitizeCommentaryText(raw: string): string {
    return raw
        // Strip leading minute prefix (e.g. "24' ")
        .replace(/^\s*\d+'\s*/, '')
        // Strip raw emojis, broken replacement glyphs and variation selectors
        .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{FFFD}▯⚽🧤🟨🟥🏟️⏱️🔥]+/gu, '')
        .replace(/\s{2,}/g, ' ')
        .trim();
}

export function extractScorerFromText(cleanText: string): string | undefined {
    // Matches patterns like "GOOOOL de Boca Juniors! A. Romero anota..." or "¡GOL! A. Romero..."
    const afterBang = cleanText.match(/!\s*([A-ZÁÉÍÓÚÑ][A-Za-zÁÉÍÓÚÑáéíóúñ.\s'-]{1,28}?)\s+(?:anota|marca|convierte|define|cabecea|empata|amplía|descuenta|pone)/);
    if (afterBang?.[1]) return afterBang[1].trim();
    return undefined;
}

export function parseMatchEvent(
    rawEvent: string,
    homeTeam: Team,
    awayTeam: Team,
    scorers?: { playerId: number; playerName: string; minute: number }[]
): ParsedEvent {
    const minMatch = rawEvent.match(/^(\d+)'/);
    const min = minMatch ? parseInt(minMatch[1], 10) : 0;
    const lower = rawEvent.toLowerCase();

    const isGoal = rawEvent.includes('⚽');
    const isRedCard = rawEvent.includes('🟥') || lower.includes('tarjeta roja') || lower.includes('expulsión') || lower.includes('expulsado');
    const isYellowCard = !isRedCard && (rawEvent.includes('🟨') || lower.includes('tarjeta amarilla') || lower.includes('amonestado'));
    const isSave = !isGoal && (rawEvent.includes('🧤') || lower.includes('parada') || lower.includes('atajada') || lower.includes('reflejo'));
    const isWhistle = rawEvent.includes('⏱️') || lower.includes('final del partido');

    let type: ParsedEvent['type'] = 'normal';
    if (isGoal) type = 'goal';
    else if (isRedCard) type = 'red_card';
    else if (isYellowCard) type = 'yellow_card';
    else if (isSave) type = 'save';
    else if (isWhistle) type = 'whistle';

    let isHomeAction = false;
    if (isGoal) {
        if (
            rawEvent.includes(`GOOOOL de ${homeTeam.name}`) ||
            rawEvent.includes(`¡GOL EN PRÓRROGA! ${homeTeam.name}`) ||
            rawEvent.includes(`¡GOL DE ${homeTeam.name}`)
        ) {
            isHomeAction = true;
        } else if (
            rawEvent.includes(`GOOOOL de ${awayTeam.name}`) ||
            rawEvent.includes(`¡GOL EN PRÓRROGA! ${awayTeam.name}`) ||
            rawEvent.includes(`¡GOL DE ${awayTeam.name}`)
        ) {
            isHomeAction = false;
        } else if (rawEvent.includes(homeTeam.name) && !rawEvent.includes(awayTeam.name)) {
            isHomeAction = true;
        } else if (rawEvent.includes(awayTeam.name) && !rawEvent.includes(homeTeam.name)) {
            isHomeAction = false;
        } else {
            isHomeAction = homeTeam.squad.some((p) => rawEvent.includes(p.name));
        }
    } else {
        isHomeAction = rawEvent.includes(homeTeam.name);
    }

    const cleanText = sanitizeCommentaryText(rawEvent);
    const matchedScorer =
        scorers?.find((s) => s.minute === min)?.playerName ||
        (isGoal ? extractScorerFromText(cleanText) : undefined);

    return {
        minute: min,
        type,
        rawText: rawEvent,
        cleanText,
        scorerName: matchedScorer,
        teamName: isHomeAction ? homeTeam.name : awayTeam.name,
        isHome: isHomeAction,
    };
}
