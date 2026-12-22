import { LeagueId, Player, Team } from '../types';
import { normalizeMonetaryValue } from '../utils';

const MARKET_VALUE_LEAGUE_SCALES: Record<string, number> = {
    // Big 5 European Leagues
    [LeagueId.PREMIER_LEAGUE]: 1.00,
    [LeagueId.LA_LIGA]: 0.90,
    [LeagueId.BUNDESLIGA]: 0.90,
    [LeagueId.SERIE_A]: 0.90,
    [LeagueId.LIGUE_1]: 0.88,

    // Tier-2 European Export & Major Americas
    [LeagueId.PRIMEIRA_LIGA]: 0.68,
    [LeagueId.EREDIVISIE]: 0.66,
    [LeagueId.CHAMPIONSHIP]: 0.58,
    [LeagueId.BRASILEIRAO]: 0.55,
    [LeagueId.LIGA_MX]: 0.50,
    [LeagueId.MLS]: 0.48,
    [LeagueId.LIGA_ARGENTINA]: 0.42,

    // European Second Divisions
    [LeagueId.SEGUNDA_DIVISION_ESP]: 0.36,
    [LeagueId.ZWEITE_BUNDESLIGA]: 0.36,
    [LeagueId.SERIE_B_ITA]: 0.35,
    [LeagueId.LIGUE_2]: 0.34,

    // Other South American First Divisions
    [LeagueId.PRIMERA_A_COLOMBIA]: 0.30,
    [LeagueId.PRIMERA_DIVISION_CHILE]: 0.30,
    [LeagueId.COPA_DE_PRIMERA]: 0.28,
    [LeagueId.LIGA_URUGUAYA]: 0.28,
    [LeagueId.LIGA_ECUADOR]: 0.30,

    // Second Tiers & Lower Confederations
    [LeagueId.PRIMERA_NACIONAL]: 0.20,
    [LeagueId.SERIE_B_BR]: 0.22,
    [LeagueId.LIGA_EXPANSION_MX]: 0.22,
    [LeagueId.PRIMERA_B_CHILE]: 0.16,
    [LeagueId.PRIMERA_B_COLOMBIA]: 0.16,
    [LeagueId.DIVISION_INTERMEDIA_PAR]: 0.15,
    [LeagueId.SEGUNDA_DIVISION_URU]: 0.14,
    [LeagueId.SERIE_B_ECU]: 0.15,
    [LeagueId.LIGA_PORTUGAL_2]: 0.20,
    [LeagueId.EERSTEDIVISIE]: 0.20,

    // Guest Confederations
    UEFA: 0.45,
    AFC: 0.52,
    CAF: 0.22,
    OFC: 0.10,
    CONMEBOL: 0.28,
};

/**
 * Returns regional market liquidity / valuation multiplier for a club's competition.
 */
export function getLeagueMarketValueScale(leagueId?: string, teamTier?: Team['tier']): number {
    if (!leagueId) return 0.75;
    if (leagueId === 'AFC') {
        return teamTier === 'Top' ? 0.62 : 0.38;
    }
    return MARKET_VALUE_LEAGUE_SCALES[leagueId] ?? 0.65;
}

/**
 * Non-linear European Big-5 baseline valuation curve by OVR (EUR).
 */
function getBaseOvrMarketValue(rating: number): number {
    const r = Math.max(45, Math.min(99, rating));
    if (r >= 91) return 165_000_000 + (r - 91) * 18_000_000;
    if (r >= 88) return 115_000_000 + (r - 88) * 16_500_000;
    if (r >= 85) return 70_000_000 + (r - 85) * 15_000_000;
    if (r >= 82) return 38_000_000 + (r - 82) * 10_500_000;
    if (r >= 79) return 19_000_000 + (r - 79) * 6_200_000;
    if (r >= 75) return 8_500_000 + (r - 75) * 2_600_000;
    if (r >= 70) return 3_000_000 + (r - 70) * 1_100_000;
    if (r >= 64) return 900_000 + (r - 64) * 350_000;
    return 180_000 + Math.max(0, r - 45) * 38_000;
}

export interface IntrinsicValueContext {
    leagueId?: string;
    teamTier?: Team['tier'];
    contractYears?: number;
}

/**
 * Computes realistic Transfermarkt / EA FC intrinsic market value in EUR integers
 * from OVR, Age, Potential headroom, Position, Contract length, Season Form and League Prestige.
 */
export function calculateIntrinsicPlayerValue(
    player: Pick<Player, 'rating' | 'potential' | 'age' | 'position' | 'contractYears' | 'stats' | 'value'>,
    context?: IntrinsicValueContext
): number {
    const rating = Math.max(45, Math.min(99, player.rating || 68));
    const age = player.age ?? 25;
    const potential = Math.max(rating, player.potential ?? (age <= 21 ? rating + 6 : age <= 25 ? rating + 2 : rating));
    const headroom = Math.max(0, potential - rating);
    const contractYears = context?.contractYears ?? player.contractYears ?? 3;

    const presentVal = getBaseOvrMarketValue(rating);
    const ceilingVal = getBaseOvrMarketValue(potential);

    // 1. Dual Present + Discounted Future Ceiling for young talents (U23),
    //    and realistic age depreciation curve for veterans (29+)
    let blendedBase = presentVal;
    let ageMult = 1.0;

    if (age <= 23 && headroom > 0) {
        let futureWeight = 0.16;
        if (age <= 19) {
            futureWeight = rating >= 80 ? 0.55 : rating >= 74 ? 0.40 : 0.24;
        } else if (age <= 21) {
            futureWeight = rating >= 80 ? 0.45 : rating >= 74 ? 0.32 : 0.18;
        } else {
            futureWeight = rating >= 80 ? 0.28 : 0.15;
        }
        blendedBase = Math.max(
            presentVal,
            presentVal * (1 - futureWeight * 0.30) + ceilingVal * futureWeight
        );
    }

    if (age <= 19) {
        const eliteYouthBonus = rating >= 84 && potential >= 90 ? 1.32 : rating >= 79 && potential >= 86 ? 1.18 : 1.06;
        ageMult = Math.min(1.48, eliteYouthBonus + headroom * 0.014);
    } else if (age <= 21) {
        const eliteYouthBonus = rating >= 84 && potential >= 90 ? 1.24 : rating >= 79 && potential >= 86 ? 1.14 : 1.04;
        ageMult = Math.min(1.38, eliteYouthBonus + headroom * 0.012);
    } else if (age <= 24) {
        ageMult = Math.min(1.24, 1.05 + headroom * 0.012);
    } else if (age <= 27) {
        ageMult = 1.00 + Math.min(0.08, headroom * 0.008);
    } else if (age === 28) {
        ageMult = 0.90;
    } else if (age === 29) {
        ageMult = 0.78;
    } else if (age === 30) {
        ageMult = 0.60;
    } else if (age === 31) {
        ageMult = 0.48;
    } else if (age === 32) {
        ageMult = 0.35;
    } else if (age === 33) {
        ageMult = 0.26;
    } else if (age === 34) {
        ageMult = 0.18;
    } else if (age === 35) {
        ageMult = 0.12;
    } else {
        ageMult = 0.07;
    }

    const baseVal = blendedBase;

    // 2. Positional market premium
    const posMult = player.position === 'DEL'
        ? 1.06
        : player.position === 'CEN'
            ? 1.02
            : player.position === 'DEF'
                ? 0.94
                : 0.84; // POR

    // 3. Contract leverage multiplier (Bosman discount on <=1y left)
    const contractMult = contractYears <= 0
        ? 0.70
        : contractYears === 1
            ? 0.76
            : contractYears === 2
                ? 0.93
                : contractYears >= 4
                    ? 1.05
                    : 1.00;

    // 4. Recent seasonal output & playing-time factor (bounded, never compounds year-over-year)
    let formMult = 1.0;
    if (player.stats && (player.stats.appearances || 0) >= 8) {
        const apps = Math.max(8, player.stats.appearances);
        const contrib = player.position === 'DEL' || player.position === 'CEN'
            ? (player.stats.goals + player.stats.assists * 0.75) / apps
            : (player.stats.cleanSheets || 0) / apps;
        if (contrib >= 0.75) formMult = 1.18;
        else if (contrib >= 0.55) formMult = 1.12;
        else if (contrib >= 0.35) formMult = 1.06;
        else if (contrib < 0.12 && apps >= 18 && player.position === 'DEL') formMult = 0.91;
    } else if (player.stats && (player.stats.appearances || 0) <= 2 && age >= 21 && age <= 30) {
        // Inactive / sidelined players lose market appeal slightly
        formMult = 0.93;
    }

    // 5. League market liquidity scale
    const leagueScale = getLeagueMarketValueScale(context?.leagueId, context?.teamTier);

    const raw = baseVal * ageMult * posMult * contractMult * formMult * leagueScale;
    const rounded = Math.round(raw / 50_000) * 50_000;
    const fallbackSanitized = normalizeMonetaryValue(player.value, 150_000);
    if (!Number.isFinite(rounded) || rounded <= 0) return fallbackSanitized;
    return Math.max(150_000, rounded);
}
