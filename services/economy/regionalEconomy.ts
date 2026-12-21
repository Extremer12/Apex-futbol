import { LeagueId, Team } from '../../types';

export const SOUTH_AMERICAN_LEAGUES = new Set<string>([
    LeagueId.LIGA_ARGENTINA,
    LeagueId.PRIMERA_NACIONAL,
    LeagueId.BRASILEIRAO,
    LeagueId.SERIE_B_BR,
    LeagueId.COPA_DE_PRIMERA,
    LeagueId.DIVISION_INTERMEDIA_PAR,
    LeagueId.PRIMERA_DIVISION_CHILE,
    LeagueId.PRIMERA_B_CHILE,
    LeagueId.PRIMERA_A_COLOMBIA,
    LeagueId.PRIMERA_B_COLOMBIA,
    LeagueId.LIGA_URUGUAYA,
    LeagueId.SEGUNDA_DIVISION_URU,
    LeagueId.LIGA_ECUADOR,
    LeagueId.SERIE_B_ECU,
]);

export const NORTH_AMERICAN_LEAGUES = new Set<string>([
    LeagueId.LIGA_MX,
    LeagueId.LIGA_EXPANSION_MX,
    LeagueId.MLS,
]);

export const EUROPE_SECONDARY_FIRST_DIVS = new Set<string>([
    LeagueId.PRIMEIRA_LIGA,
    LeagueId.EREDIVISIE,
]);

export const isSouthAmericanClubLeague = (leagueId?: string): boolean =>
    Boolean(leagueId && SOUTH_AMERICAN_LEAGUES.has(leagueId));

export const isNorthAmericanClubLeague = (leagueId?: string): boolean =>
    Boolean(leagueId && NORTH_AMERICAN_LEAGUES.has(leagueId));

export const isCalendarYearSeasonLeague = (leagueId?: string): boolean =>
    isSouthAmericanClubLeague(leagueId) || isNorthAmericanClubLeague(leagueId);

export const getRegionalFinancialScale = (leagueId?: string): number => {
    if (!leagueId) return 1.0;
    if (SOUTH_AMERICAN_LEAGUES.has(leagueId)) return 0.20;
    if (NORTH_AMERICAN_LEAGUES.has(leagueId)) return 0.42;
    if (EUROPE_SECONDARY_FIRST_DIVS.has(leagueId)) return 0.50;
    if (leagueId === 'UEFA') return 0.48;
    if (leagueId === 'AFC') return 0.55;
    if (leagueId === 'CAF') return 0.18;
    if (leagueId === 'OFC') return 0.08;
    return 1.0;
};

export const getRegionalWageScale = (leagueId?: string, tier: Team['tier'] = 'Mid'): number => {
    switch (leagueId) {
        case LeagueId.BRASILEIRAO:
        case 'BRASILEIRAO':
            return 0.62;
        case LeagueId.SERIE_B_BR:
        case 'SERIE_B_BR':
            return 0.28;
        case LeagueId.LIGA_ARGENTINA:
        case 'LIGA_ARGENTINA':
            return tier === 'Top' ? 0.42 : 0.35;
        case LeagueId.PRIMERA_NACIONAL:
        case 'PRIMERA_NACIONAL':
            return 0.22;
        case LeagueId.LIGA_MX:
        case 'LIGA_MX':
            return 0.70;
        case LeagueId.LIGA_EXPANSION_MX:
        case 'LIGA_EXPANSION_MX':
            return 0.35;
        case LeagueId.PRIMERA_DIVISION_CHILE:
        case 'PRIMERA_DIVISION_CHILE':
        case LeagueId.PRIMERA_A_COLOMBIA:
        case 'PRIMERA_A_COLOMBIA':
        case LeagueId.COPA_DE_PRIMERA:
        case 'COPA_DE_PRIMERA':
        case LeagueId.LIGA_URUGUAYA:
        case 'LIGA_URUGUAYA':
        case LeagueId.LIGA_ECUADOR:
        case 'LIGA_ECUADOR':
            return tier === 'Top' ? 0.38 : 0.25;
        case LeagueId.PRIMEIRA_LIGA:
        case 'PRIMEIRA_LIGA':
        case LeagueId.EREDIVISIE:
        case 'EREDIVISIE':
            return tier === 'Top' ? 0.65 : 0.42;
        case LeagueId.LIGA_PORTUGAL_2:
        case 'LIGA_PORTUGAL_2':
        case LeagueId.EERSTEDIVISIE:
        case 'EERSTEDIVISIE':
            return 0.24;
        case LeagueId.MLS:
        case 'MLS':
            return tier === 'Top' ? 0.58 : 0.36;
        case LeagueId.PRIMERA_B_CHILE:
        case 'PRIMERA_B_CHILE':
        case LeagueId.PRIMERA_B_COLOMBIA:
        case 'PRIMERA_B_COLOMBIA':
        case LeagueId.DIVISION_INTERMEDIA_PAR:
        case 'DIVISION_INTERMEDIA_PAR':
        case LeagueId.SEGUNDA_DIVISION_URU:
        case 'SEGUNDA_DIVISION_URU':
        case LeagueId.SERIE_B_ECU:
        case 'SERIE_B_ECU':
            return 0.15;
        case 'UEFA':
            return tier === 'Top' ? 0.55 : 0.36;
        case 'AFC':
            return tier === 'Top' ? 0.85 : 0.35;
        case 'CAF':
            return 0.24;
        case 'OFC':
            return 0.12;
        default:
            return 1.0;
    }
};

export const computeInitialWageBudget = (team: Team, leagueId?: string): number => {
    const scale = getRegionalFinancialScale(leagueId || team.leagueId);
    const committedWages = (team.squad || []).reduce((sum, p) => sum + (p.wage || 0), 0);
    const minBuffer = Math.round((team.tier === 'Top' ? 120_000 : team.tier === 'Mid' ? 60_000 : 25_000) * scale);
    const target = Math.max(Math.round(committedWages * 1.20), committedWages + minBuffer);
    return Math.max(25_000, Math.round(target / 1_000) * 1_000);
};

/**
 * Calculate base weekly income based on league
 * Scaled realistically across all available leagues
 */
export const getBaseWeeklyIncome = (leagueId: string): number => {
    switch (leagueId) {
        case LeagueId.PREMIER_LEAGUE:
        case 'PREMIER_LEAGUE':
            return 2_200_000;
        case LeagueId.CHAMPIONSHIP:
        case 'CHAMPIONSHIP':
            return 650_000;
        case LeagueId.LA_LIGA:
        case 'LA_LIGA':
            return 1_800_000;
        case LeagueId.SEGUNDA_DIVISION_ESP:
        case 'SEGUNDA_DIVISION_ESP':
            return 450_000;
        case LeagueId.BUNDESLIGA:
        case 'BUNDESLIGA':
            return 1_900_000;
        case LeagueId.ZWEITE_BUNDESLIGA:
        case 'ZWEITE_BUNDESLIGA':
            return 500_000;
        case LeagueId.SERIE_A:
        case 'SERIE_A':
            return 1_700_000;
        case LeagueId.SERIE_B_ITA:
        case 'SERIE_B_ITA':
            return 400_000;
        case LeagueId.LIGUE_1:
        case 'LIGUE_1':
            return 1_500_000;
        case LeagueId.LIGUE_2:
        case 'LIGUE_2':
            return 350_000;
        case LeagueId.BRASILEIRAO:
        case 'BRASILEIRAO':
            return 380_000;
        case LeagueId.SERIE_B_BR:
        case 'SERIE_B_BR':
            return 75_000;
        case LeagueId.LIGA_ARGENTINA:
        case 'LIGA_ARGENTINA':
            return 135_000;
        case LeagueId.PRIMERA_NACIONAL:
        case 'PRIMERA_NACIONAL':
            return 40_000;
        case LeagueId.COPA_DE_PRIMERA:
        case 'COPA_DE_PRIMERA':
            return 55_000;
        case LeagueId.LIGA_MX:
        case 'LIGA_MX':
            return 320_000;
        case LeagueId.LIGA_EXPANSION_MX:
        case 'LIGA_EXPANSION_MX':
            return 50_000;
        case LeagueId.PRIMERA_DIVISION_CHILE:
        case 'PRIMERA_DIVISION_CHILE':
            return 70_000;
        case LeagueId.PRIMERA_B_CHILE:
        case 'PRIMERA_B_CHILE':
            return 22_000;
        case LeagueId.PRIMERA_A_COLOMBIA:
        case 'PRIMERA_A_COLOMBIA':
            return 75_000;
        case LeagueId.PRIMERA_B_COLOMBIA:
        case 'PRIMERA_B_COLOMBIA':
        case LeagueId.DIVISION_INTERMEDIA_PAR:
        case 'DIVISION_INTERMEDIA_PAR':
        case LeagueId.SEGUNDA_DIVISION_URU:
        case 'SEGUNDA_DIVISION_URU':
        case LeagueId.SERIE_B_ECU:
        case 'SERIE_B_ECU':
            return 22_000;
        case LeagueId.PRIMEIRA_LIGA:
        case 'PRIMEIRA_LIGA':
            return 650_000;
        case LeagueId.EREDIVISIE:
        case 'EREDIVISIE':
            return 600_000;
        case LeagueId.LIGA_PORTUGAL_2:
        case 'LIGA_PORTUGAL_2':
        case LeagueId.EERSTEDIVISIE:
        case 'EERSTEDIVISIE':
            return 95_000;
        case LeagueId.LIGA_URUGUAYA:
        case 'LIGA_URUGUAYA':
        case LeagueId.LIGA_ECUADOR:
        case 'LIGA_ECUADOR':
            return 65_000;
        case LeagueId.MLS:
        case 'MLS':
            return 420_000;
        default:
            return 250_000;
    }
};

/**
 * Dynamic weekly TV & international broadcast rights:
 * Starts from league floor (`getBaseWeeklyIncome`) and scales organically with club prestige,
 * recent titles, league standing, and active continental/CWC participation.
 */
export const computeDynamicWeeklyTvRevenue = (params: {
    leagueId: string;
    tier?: Team['tier'];
    leaguePosition?: number;
    prestigeScore?: number;
    continentalTitlesCount?: number;
    isPlayingContinental?: boolean;
    isPlayingCwc?: boolean;
}): number => {
    const {
        leagueId,
        tier = 'Mid',
        leaguePosition = 10,
        prestigeScore,
        continentalTitlesCount = 0,
        isPlayingContinental = false,
        isPlayingCwc = false,
    } = params;

    const baseFloor = getBaseWeeklyIncome(leagueId);
    const effectivePrestige = typeof prestigeScore === 'number'
        ? prestigeScore
        : tier === 'Top' ? 72 : tier === 'Mid' ? 48 : 30;

    // 1. Global audience & prestige multiplier (larger relative upside for lower-TV leagues when building a dynasty)
    const isMegaTvLeague = leagueId === LeagueId.PREMIER_LEAGUE || leagueId === LeagueId.LA_LIGA || leagueId === LeagueId.BUNDESLIGA;
    const maxPrestigeLift = isMegaTvLeague ? 0.45 : 1.25;
    const prestigeNorm = Math.max(0, Math.min(1, (effectivePrestige - 42) / 53));
    const prestigeLift = prestigeNorm * maxPrestigeLift;

    // 2. Prime-time standing bonus
    const standingBonus = leaguePosition <= 2 ? 0.18 : leaguePosition <= 4 ? 0.12 : leaguePosition <= 6 ? 0.06 : 0;

    // 3. International pedigree bonus (continental & world titles)
    const pedigreeBonus = Math.min(0.42, continentalTitlesCount * 0.07);

    // 4. Active continental / CWC weekly broadcast dividend
    const intlDividend = isPlayingCwc
        ? Math.max(Math.round(baseFloor * 0.45), Math.round(140_000 * (0.4 + prestigeNorm)))
        : isPlayingContinental
            ? Math.max(Math.round(baseFloor * 0.30), Math.round(95_000 * (0.35 + prestigeNorm)))
            : 0;

    return Math.round(baseFloor * (1 + prestigeLift + standingBonus + pedigreeBonus)) + intlDividend;
};

/**
 * Calculate end-of-season prize money based on position and league
 */
export const calculatePrizeMoney = (leagueId: string, position: number): number => {
    let baseAmount = 0;
    switch (leagueId) {
        case LeagueId.PREMIER_LEAGUE:
        case 'PREMIER_LEAGUE':
            baseAmount = 160_000_000; break;
        case LeagueId.CHAMPIONSHIP:
        case 'CHAMPIONSHIP':
            baseAmount = 45_000_000; break;
        case LeagueId.LA_LIGA:
        case 'LA_LIGA':
            baseAmount = 130_000_000; break;
        case LeagueId.SEGUNDA_DIVISION_ESP:
        case 'SEGUNDA_DIVISION_ESP':
            baseAmount = 25_000_000; break;
        case LeagueId.BUNDESLIGA:
        case 'BUNDESLIGA':
            baseAmount = 135_000_000; break;
        case LeagueId.ZWEITE_BUNDESLIGA:
        case 'ZWEITE_BUNDESLIGA':
            baseAmount = 30_000_000; break;
        case LeagueId.SERIE_A:
        case 'SERIE_A':
            baseAmount = 120_000_000; break;
        case LeagueId.SERIE_B_ITA:
        case 'SERIE_B_ITA':
            baseAmount = 20_000_000; break;
        case LeagueId.LIGUE_1:
        case 'LIGUE_1':
            baseAmount = 110_000_000; break;
        case LeagueId.LIGUE_2:
        case 'LIGUE_2':
            baseAmount = 18_000_000; break;
        case LeagueId.BRASILEIRAO:
        case 'BRASILEIRAO':
            baseAmount = 20_000_000; break;
        case LeagueId.SERIE_B_BR:
        case 'SERIE_B_BR':
            baseAmount = 4_000_000; break;
        case LeagueId.LIGA_ARGENTINA:
        case 'LIGA_ARGENTINA':
            baseAmount = 12_000_000; break;
        case LeagueId.PRIMERA_NACIONAL:
        case 'PRIMERA_NACIONAL':
            baseAmount = 2_000_000; break;
        case LeagueId.COPA_DE_PRIMERA:
        case 'COPA_DE_PRIMERA':
            baseAmount = 4_000_000; break;
        case LeagueId.LIGA_MX:
        case 'LIGA_MX':
            baseAmount = 15_000_000; break;
        case LeagueId.LIGA_EXPANSION_MX:
        case 'LIGA_EXPANSION_MX':
            baseAmount = 3_000_000; break;
        case LeagueId.PRIMERA_DIVISION_CHILE:
        case 'PRIMERA_DIVISION_CHILE':
            baseAmount = 5_000_000; break;
        case LeagueId.PRIMERA_B_CHILE:
        case 'PRIMERA_B_CHILE':
            baseAmount = 1_500_000; break;
        case LeagueId.PRIMERA_A_COLOMBIA:
        case 'PRIMERA_A_COLOMBIA':
            baseAmount = 6_000_000; break;
        case LeagueId.PRIMERA_B_COLOMBIA:
        case 'PRIMERA_B_COLOMBIA':
        case LeagueId.DIVISION_INTERMEDIA_PAR:
        case 'DIVISION_INTERMEDIA_PAR':
        case LeagueId.SEGUNDA_DIVISION_URU:
        case 'SEGUNDA_DIVISION_URU':
        case LeagueId.SERIE_B_ECU:
        case 'SERIE_B_ECU':
            baseAmount = 1_500_000; break;
        case LeagueId.PRIMEIRA_LIGA:
        case 'PRIMEIRA_LIGA':
        case LeagueId.EREDIVISIE:
        case 'EREDIVISIE':
            baseAmount = 38_000_000; break;
        case LeagueId.LIGA_PORTUGAL_2:
        case 'LIGA_PORTUGAL_2':
        case LeagueId.EERSTEDIVISIE:
        case 'EERSTEDIVISIE':
            baseAmount = 4_500_000; break;
        case LeagueId.LIGA_URUGUAYA:
        case 'LIGA_URUGUAYA':
        case LeagueId.LIGA_ECUADOR:
        case 'LIGA_ECUADOR':
            baseAmount = 4_500_000; break;
        case LeagueId.MLS:
        case 'MLS':
            baseAmount = 18_000_000; break;
        default:
            baseAmount = 10_000_000;
    }

    const multiplier = Math.max(0.05, 0.25 - (position - 1) * 0.01);
    return Math.floor(baseAmount * multiplier);
};
