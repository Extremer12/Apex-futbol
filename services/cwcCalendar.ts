import { ConfederationCode, CountryCode, LeagueId } from '../types';

/**
 * Official FIFA Club World Cup (Quadrennial 32-team format, inaugurated 2025)
 * calendar, quotas, scoring coefficients, and disciplinary constants.
 */
export const CWC_BASE_YEAR = 2025;
export const CWC_CYCLE_LENGTH = 4;
export const CWC_TOTAL_TEAMS = 32;
export const CWC_GROUPS_COUNT = 8;
export const CWC_TEAMS_PER_GROUP = 4;
export const CWC_GROUP_MATCHES = 48;
export const CWC_KNOCKOUT_MATCHES = 15; // 8 R16 + 4 QF + 2 SF + 1 Final (no 3rd-place match)
export const CWC_TOTAL_MATCHES = 63;
export const CWC_MAX_CLUBS_PER_COUNTRY = 2;

export const CWC_CONFEDERATION_QUOTAS: Record<ConfederationCode, number> & { HOST: number } = {
    UEFA: 12,     // 4 UCL champions + 8 best eligible via 4-year ranking
    CONMEBOL: 6,  // 4 Libertadores champions + 2 best eligible via 4-year ranking
    CONCACAF: 4,  // 4 Concachampions winners (ranking fallback only if repeat champion)
    AFC: 4,       // 4 AFC Champions winners (ranking fallback only if repeat champion)
    CAF: 4,       // 4 CAF Champions winners (ranking fallback only if repeat champion)
    OFC: 1,       // Best OFC champion in the 4-year cycle ranking
    HOST: 1,      // Champion of the host association's top domestic league
};

export const CWC_FIFA_RANKING_POINTS = {
    WIN_90M: 3,
    DRAW_90M: 1,
    LOSS_90M: 0,
    GROUP_STAGE_PARTICIPATION: 3,
    KNOCKOUT_ROUND_REACHED: 3, // R16, QF, SF, Final (+3 each)
} as const;

export const CWC_UEFA_RANKING_POINTS = {
    WIN_90M: 2,
    DRAW_90M: 1,
    LOSS_90M: 0,
    LEAGUE_PHASE_PARTICIPATION: 4,
    ROUND_OF_16_BONUS: 5,
    SUBSEQUENT_ROUND_BONUS: 1, // QF, SF, Final (+1 each)
} as const;

export const CWC_FAIR_PLAY_PENALTIES = {
    YELLOW: -1,
    SECOND_YELLOW: -3,
    DIRECT_RED: -4,
    YELLOW_AND_DIRECT_RED: -5,
} as const;

export const CWC_SQUAD_LIMITS = {
    MIN_PLAYERS: 26,
    MAX_PLAYERS: 35,
    MIN_GOALKEEPERS: 3,
} as const;

export interface CwcHostConfig {
    editionSeason: number;
    countryCode: CountryCode;
    countryName: string;
    leagueId: LeagueId;
    tournamentName: string;
}

const HOST_ROTATION: Array<{ countryCode: CountryCode; countryName: string; leagueId: LeagueId }> = [
    { countryCode: 'USA', countryName: 'Estados Unidos', leagueId: LeagueId.MLS },           // 2025 inaugural edition
    { countryCode: 'ESP', countryName: 'España', leagueId: LeagueId.LA_LIGA },               // 2029 edition
    { countryCode: 'BRA', countryName: 'Brasil', leagueId: LeagueId.BRASILEIRAO },           // 2033 edition
    { countryCode: 'ENG', countryName: 'Inglaterra', leagueId: LeagueId.PREMIER_LEAGUE },    // 2037 edition
    { countryCode: 'ARG', countryName: 'Argentina', leagueId: LeagueId.LIGA_ARGENTINA },     // 2041 edition
    { countryCode: 'GER', countryName: 'Alemania', leagueId: LeagueId.BUNDESLIGA },          // 2045 edition
    { countryCode: 'ITA', countryName: 'Italia', leagueId: LeagueId.SERIE_A },               // 2049 edition
    { countryCode: 'MEX', countryName: 'México', leagueId: LeagueId.LIGA_MX },               // 2053 edition
];

/**
 * True only in official quadrennial FIFA Club World Cup tournament years:
 * 2025, 2029, 2033, 2037, ...
 */
export function isClubWorldCupSeason(season: number): boolean {
    return Number.isFinite(season) && season >= CWC_BASE_YEAR && (season - CWC_BASE_YEAR) % CWC_CYCLE_LENGTH === 0;
}

/**
 * Returns the 4-year continental qualification cycle window feeding a given Club World Cup edition year.
 * Example: edition 2025 -> seasons 2021..2024; edition 2029 -> seasons 2025..2028.
 */
export function getQualifyingCycleForEdition(editionSeason: number): {
    startSeason: number;
    endSeason: number;
    editionSeason: number;
} {
    const startSeason = editionSeason - CWC_CYCLE_LENGTH;
    return {
        startSeason,
        endSeason: editionSeason - 1,
        editionSeason,
    };
}

/**
 * Maps a continental competition season (e.g. 2025, 2026, 2027, 2028) to the 4-year cycle
 * and target Club World Cup edition it feeds (2029).
 * Note: continental matches played in a tournament year (e.g. 2029) begin accumulating for 2033.
 */
export function getContributionCycleForSeason(continentalSeason: number): {
    cycleStartSeason: number;
    cycleEndSeason: number;
    targetTournamentSeason: number;
    cycleStep: number;
} {
    const offset = Math.max(0, continentalSeason - CWC_BASE_YEAR);
    const cycleIndex = Math.floor(offset / CWC_CYCLE_LENGTH);
    const cycleStartSeason = CWC_BASE_YEAR + cycleIndex * CWC_CYCLE_LENGTH;
    const cycleEndSeason = cycleStartSeason + CWC_CYCLE_LENGTH - 1;
    const targetTournamentSeason = cycleStartSeason + CWC_CYCLE_LENGTH;
    const cycleStep = (continentalSeason - cycleStartSeason) + 1;

    return {
        cycleStartSeason,
        cycleEndSeason,
        targetTournamentSeason,
        cycleStep,
    };
}

/**
 * Returns the current season if it is a Club World Cup year, otherwise the next Club World Cup edition year.
 */
export function getNextClubWorldCupSeason(season: number): number {
    if (isClubWorldCupSeason(season)) return season;
    const nextOffset = Math.ceil(Math.max(0, season - CWC_BASE_YEAR) / CWC_CYCLE_LENGTH) * CWC_CYCLE_LENGTH;
    return CWC_BASE_YEAR + nextOffset;
}

/**
 * Returns the official rotating Host Association and domestic league champion slot for a CWC edition.
 */
export function getCwcHostConfig(editionSeason: number): CwcHostConfig {
    const editionIndex = Math.max(0, Math.round((editionSeason - CWC_BASE_YEAR) / CWC_CYCLE_LENGTH));
    const slot = HOST_ROTATION[editionIndex % HOST_ROTATION.length];
    return {
        editionSeason,
        countryCode: slot.countryCode,
        countryName: slot.countryName,
        leagueId: slot.leagueId,
        tournamentName: `Mundial de Clubes FIFA ${editionSeason} (${slot.countryName})`,
    };
}

/**
 * Extraordinary FIFA June 1-10 pre-tournament registration window predicate.
 * Active only in Club World Cup years just before tournament kickoff (June 1-10 or pre-group CWC week).
 */
export function isClubWorldCupPreTournamentWindowOpen(
    season: number,
    currentDate?: Date | string,
    currentWeek?: number
): boolean {
    if (!isClubWorldCupSeason(season)) return false;

    if (currentDate) {
        const d = currentDate instanceof Date ? currentDate : new Date(currentDate);
        if (!Number.isNaN(d.getTime())) {
            const month = d.getMonth(); // 5 = June
            const day = d.getDate();
            if (month === 5 && day >= 1 && day <= 10) {
                return true;
            }
        }
    }

    // Fallback in simulation calendar grids where CWC kicks off at week 21 (week 19-20 pre-CWC window)
    if (typeof currentWeek === 'number' && (currentWeek === 19 || currentWeek === 20)) {
        return true;
    }

    return false;
}
