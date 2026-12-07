import { CupCompetition, Morale } from './types';
import { isClubWorldCupPreTournamentWindowOpen } from './services/cwcCalendar';

// --- Helper Functions ---
export const formatDate = (date: Date): string => date.toLocaleString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' });

const CURRENCY_STORAGE_KEY = 'apex_preferred_currency';

const readStoredCurrency = (): 'EUR' | 'USD' => {
    if (typeof window === 'undefined') return 'EUR';
    try {
        const stored = localStorage.getItem(CURRENCY_STORAGE_KEY);
        return stored === 'USD' ? 'USD' : 'EUR';
    } catch {
        return 'EUR';
    }
};

export let GLOBAL_CURRENCY: 'EUR' | 'USD' = readStoredCurrency();

export const setGlobalCurrency = (currency: 'EUR' | 'USD') => {
    GLOBAL_CURRENCY = currency;
    if (typeof window !== 'undefined') {
        try {
            localStorage.setItem(CURRENCY_STORAGE_KEY, currency);
        } catch {
            // ignore storage errors
        }
    }
};

export const formatCurrency = (amount: number | undefined | null): string => {
    const symbol = GLOBAL_CURRENCY === 'EUR' ? '€' : '$';
    const val = amount || 0;
    const absVal = Math.abs(val);

    if (absVal >= 1_000_000_000) {
        return `${symbol}${(val / 1_000_000_000).toFixed(1).replace(/\.0$/, '')}B`;
    }
    if (absVal >= 1_000_000) {
        return `${symbol}${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
    }
    if (absVal >= 1_000) {
        return `${symbol}${(val / 1_000).toFixed(0)}K`;
    }
    // Small non-zero numbers represent millions in certain compact inputs (e.g. 12 -> 12M)
    if (absVal > 0) {
        return `${symbol}${val}M`;
    }
    return `${symbol}0`;
};

/**
 * Normaliza valores monetarios que históricamente pudieron guardarse
 * en unidades de millones (ej. 15 = $15M) convirtiéndolos a unidades enteras absolutas.
 */
export const normalizeMonetaryValue = (amount: number | undefined | null, fallback: number = 0): number => {
    if (amount === undefined || amount === null || isNaN(amount)) return fallback;
    if (amount > 0 && amount < 10_000) {
        return Math.round(amount * 1_000_000);
    }
    return Math.round(amount);
};

export const formatTransferFee = (amount: number | undefined | null): string => {
    return formatCurrency(normalizeMonetaryValue(amount));
};

export const formatCurrencyShort = (amount: number | undefined | null): string => {
    return formatCurrency(amount);
};

export const formatWeeklyWage = (amount: number | undefined | null): string => {
    const val = amount || 0;
    const symbol = GLOBAL_CURRENCY === 'EUR' ? '€' : '$';
    const absVal = Math.abs(val);
    if (absVal >= 1_000_000) {
        return `${symbol}${(val / 1_000_000).toFixed(1).replace(/\.0$/, '')}M/sem`;
    }
    if (absVal >= 1_000) {
        return `${symbol}${(val / 1000).toFixed(0)}K/sem`;
    }
    return `${symbol}${val}/sem`;
};

// --- Name Generation for Regens ---
const FIRST_NAMES = [
    'Hugo', 'Mateo', 'Martín', 'Lucas', 'Leo', 'Daniel', 'Alejandro', 'Manuel', 'Pablo', 'Álvaro',
    'Adrián', 'Enzo', 'Mario', 'Diego', 'David', 'Oliver', 'Marcos', 'Thiago', 'Marco', 'Alex',
    'Javier', 'Izan', 'Bruno', 'Miguel', 'Antonio', 'Gonzalo', 'Liam', 'Gael', 'Marc', 'Carlos',
    'Juan', 'Ángel', 'Dylan', 'Nicolás', 'José', 'Sergio', 'Gabriel', 'Luca', 'Jorge', 'Darío',
    'Íker', 'Samuel', 'Eric', 'Adam', 'Héctor', 'Francisco', 'Rodrigo', 'Jesús', 'Pau', 'Jaime'
];

const SURNAMES = [
    'García', 'Rodríguez', 'González', 'Fernández', 'López', 'Martínez', 'Sánchez', 'Pérez', 'Gómez', 'Martin',
    'Jiménez', 'Ruiz', 'Hernández', 'Díaz', 'Moreno', 'Muñoz', 'Álvarez', 'Romero', 'Alonso', 'Gutiérrez',
    'Navarro', 'Torres', 'Domínguez', 'Vázquez', 'Ramos', 'Gil', 'Ramírez', 'Serrano', 'Blanco', 'Molina',
    'Morales', 'Suárez', 'Ortega', 'Delgado', 'Castro', 'Ortiz', 'Rubio', 'Marín', 'Sanz', 'Nuñez',
    'Iglesias', 'Medina', 'Garrido', 'Cortés', 'Castillo', 'Santos', 'Lozano', 'Guerrero', 'Cano', 'Prieto'
];

export const generateRandomName = (): string => {
    const first = FIRST_NAMES[Math.floor(Math.random() * FIRST_NAMES.length)];
    const last = SURNAMES[Math.floor(Math.random() * SURNAMES.length)];
    return `${first} ${last}`;
};

export interface TransferWindowContext {
    season?: number;
    currentDate?: Date | string;
    teamId?: number;
    clubWorldCup?: CupCompetition;
}

export const isUserParticipatingInCwc = (clubWorldCup?: CupCompetition, teamId?: number): boolean => {
    if (!clubWorldCup || clubWorldCup.phase === 'qualifying' || !teamId) return false;
    if (clubWorldCup.groups?.some(g => g.teams.includes(teamId))) return true;
    if (clubWorldCup.rounds?.some(r => r.fixtures.some(f => f.homeTeamId === teamId || f.awayTeamId === teamId))) return true;
    return false;
};

/**
 * Checks whether the FIFA extraordinary June 1-10 pre-Club World Cup registration window
 * is currently active for the player's club.
 */
export const isExtraordinaryCwcTransferWindowOpen = (
    currentWeek: number,
    context?: TransferWindowContext
): boolean => {
    if (!context?.season) return false;
    if (!isClubWorldCupPreTournamentWindowOpen(context.season, context.currentDate, currentWeek)) {
        return false;
    }
    if (context.clubWorldCup && context.teamId) {
        return isUserParticipatingInCwc(context.clubWorldCup, context.teamId);
    }
    return true;
};

// Morale Helpers removed as they are now in services/morale.ts
export const getNextTransferWindow = (currentWeek: number, context?: TransferWindowContext): string => {
    if (isExtraordinaryCwcTransferWindowOpen(currentWeek, context)) {
        return "Ventana Extraordinaria FIFA · Mundial de Clubes (1–10 Jun)";
    }
    if (currentWeek > 4 && currentWeek < 20) return "Mercado de Invierno (Semana 20)";
    if (currentWeek > 24) return "Mercado de Verano (Fin de temporada)";
    return "Abierto ahora";
};

export const isTransferWindowOpen = (currentWeek: number, context?: TransferWindowContext): boolean => {
    // Summer transfer window: Weeks 0 to 4
    if (currentWeek >= 0 && currentWeek <= 4) return true;
    // Winter transfer window: Weeks 20 to 24 (mid season)
    if (currentWeek >= 20 && currentWeek <= 24) return true;
    // Extraordinary FIFA pre-CWC window: June 1-10 (or pre-CWC week in CWC edition years)
    if (isExtraordinaryCwcTransferWindowOpen(currentWeek, context)) return true;

    return false;
};
