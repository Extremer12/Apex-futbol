import { GameState, FanApproval, Team, LeagueId } from '../types';
import { getPresidentialStyleModifiers } from './presidentialProgression';
import { MEMBERSHIP_POLICY_META } from './membership';
import { getRegionalFinancialScale } from './economy';

/**
 * Calculate the transfer factor for fan approval (-10 to +10).
 * Measures squad quality vs tier expectations, with bonus for star signings.
 */
const calculateTransferFactor = (gameState: GameState): number => {
    const squad = gameState.team.squad;
    if (squad.length === 0) return 0;

    // Average squad rating
    const avgSquadRating = squad.reduce((sum, p) => sum + p.rating, 0) / squad.length;

    // Expected rating baseline by tier
    const expectedRating = gameState.team.tier === 'Top' ? 78 : gameState.team.tier === 'Mid' ? 68 : 58;

    // Delta: how much better/worse than expected
    const ratingDelta = avgSquadRating - expectedRating;

    // Scale to -10..+10 range (each 1 point above/below expected = ~2 approval points)
    let transfers = Math.round(Math.max(-10, Math.min(10, ratingDelta * 2)));

    // Bonus: recently signed star players (rating >= 85, default 3-year contract = recent signing)
    const hasStarSignings = squad.some(p => p.rating >= 85 && p.contractYears === 3);
    if (hasStarSignings) {
        const styleBonus = getPresidentialStyleModifiers(gameState.playerProfile?.style).starSigningApprovalBonus;
        transfers = Math.min(10, transfers + 3 + styleBonus);
    }

    // Penalty: squad too thin (less than 18 players)
    if (squad.length < 18) transfers = Math.max(-10, transfers - 3);

    return transfers;
};

/**
 * Dynamic "Exigencia de Hegemonía" penalty: the more titles a club accumulates,
 * the higher the bar set by socios, board and opposition.
 */
export const getDynastyExpectationPenalty = (gameState: Pick<GameState, 'team'>): number => {
    const trophies = gameState.team.trophyCabinet?.length || 0;
    if (trophies < 3) return 0;
    return Math.min(12, Math.floor(trophies / 3) * 2);
};

/**
 * Calculate fan approval based on team performance
 */
export const calculateFanApproval = (gameState: GameState): FanApproval => {
    const playerTable = gameState.leagueTables[gameState.team.leagueId] || [];
    const playerRow = playerTable.find(row => row.teamId === gameState.team.id);
    const playerPosition = playerRow?.position || 10;
    const matchesPlayed = playerRow?.played || 0;

    // Factor Resultados (-20 a +20)
    let results = 0;
    if (matchesPlayed > 0) {
        const winRate = playerRow.won / matchesPlayed;
        let winRateBonus = 0;
        if (winRate >= 0.65) winRateBonus = 12;
        else if (winRate >= 0.45) winRateBonus = 6;
        else if (winRate >= 0.30) winRateBonus = 0;
        else winRateBonus = -8;

        let positionBonus = 0;
        if (playerPosition <= 3) positionBonus = 8;
        else if (playerPosition <= 6) positionBonus = 4;
        else if (playerPosition <= 12) positionBonus = 0;
        else if (playerPosition <= 16) positionBonus = -6;
        else positionBonus = -12;

        results = Math.max(-20, Math.min(20, winRateBonus + positionBonus));
    } else {
        // Inicio de temporada / pretemporada: expectativa según categoría institucional
        if (gameState.team.tier === 'Top') results = 5;
        else if (gameState.team.tier === 'Mid') results = 3;
        else results = 1;
    }

    // Factor Finanzas (-10 a +10)
    const balance = gameState.finances?.balance ?? 0;
    const finScale = getRegionalFinancialScale(gameState.team.leagueId);

    let finances = 0;
    if (balance >= 25_000_000 * finScale) finances = 10;
    else if (balance >= 10_000_000 * finScale) finances = 7;
    else if (balance >= 3_000_000 * finScale) finances = 4;
    else if (balance >= 0) finances = 2;
    else finances = -10;

    // Factor Política de Entradas y Cuota Social (Precios accesibles benefician a la masa societaria)
    const ticketPolicy = gameState.finances?.ticketPolicy || 'standard';
    const ticketBonus = ticketPolicy === 'cheap' ? 3 : ticketPolicy === 'premium' ? -3 : 0;
    const membershipPolicy = gameState.finances?.membershipPolicy || 'standard';
    const membershipPolicyBonus = MEMBERSHIP_POLICY_META[membershipPolicy]?.fanApprovalImpact ?? 0;

    // Factor Promesas (-20 a +20)
    const electoralPromises = gameState.electoralPromises || [];
    const fulfilledPromises = electoralPromises.filter(p => p.fulfilled).length;
    const failedPromises = electoralPromises.filter(
        p => !p.fulfilled && gameState.season > p.deadline
    ).length;
    const activePromises = electoralPromises.filter(
        p => !p.fulfilled && gameState.season <= p.deadline
    ).length;

    let promises = (fulfilledPromises * 10) - (failedPromises * 12);
    if (activePromises > 0 && fulfilledPromises === 0 && failedPromises === 0) {
        // En mandato activo, las promesas asumidas generan confianza inicial positiva
        promises = Math.min(6, activePromises * 2);
    }
    promises = Math.max(-20, Math.min(20, promises));

    // Factor Transferencias (-10 a +10)
    const transfers = calculateTransferFactor(gameState);

    // Exigencia de Hegemonía (cuantos más títulos acumulas, más alta es la vara)
    const dynastyPenalty = getDynastyExpectationPenalty(gameState);
    const extraPositionPressure = (dynastyPenalty >= 4 && matchesPlayed >= 5 && playerPosition > 2) ? 4 : 0;

    // Total
    const baseRating = 60 - dynastyPenalty - extraPositionPressure;
    const totalRating = Math.max(10, Math.min(100,
        baseRating + results + finances + promises + transfers + ticketBonus + membershipPolicyBonus
    ));

    // Determine trend
    const currentRating = gameState.fanApproval?.rating || 60;
    let trend: 'rising' | 'stable' | 'falling';
    if (totalRating > currentRating + 3) trend = 'rising';
    else if (totalRating < currentRating - 3) trend = 'falling';
    else trend = 'stable';

    return {
        rating: totalRating,
        trend,
        factors: { results, transfers, finances, promises }
    };
};

/**
 * Update fan approval after a match.
 * Includes bonus/penalty based on opponent strength.
 */
export const updateFanApprovalAfterMatch = (
    gameState: GameState,
    won: boolean,
    draw: boolean,
    opponent?: Team
): { delta: number; reason: string } => {
    let delta = 0;
    let reason = '';

    if (won) {
        delta = 2;
        reason = 'Victoria del equipo';
    } else if (draw) {
        delta = (gameState.team.trophyCabinet?.length || 0) >= 6 ? -1 : 0;
        reason = delta < 0 ? 'Empate insuficiente para la exigencia del club' : 'Empate';
    } else {
        delta = (gameState.team.trophyCabinet?.length || 0) >= 6 ? -4 : -2;
        reason = delta <= -4 ? 'Derrota dura ante la exigencia de la hinchada' : 'Derrota del equipo';
    }

    // Bonus/penalty based on opponent strength
    if (opponent) {
        const playerTier = gameState.team.tier;
        const opponentTier = opponent.tier;

        if (won && opponentTier === 'Top' && playerTier !== 'Top') {
            delta += 2;
            reason = `¡Victoria histórica contra ${opponent.name}!`;
        } else if (won && opponentTier === 'Top') {
            delta += 1;
            reason = `Gran victoria contra ${opponent.name}`;
        } else if (!won && !draw && opponentTier === 'Lower' && playerTier !== 'Lower') {
            delta -= 2;
            reason = `Derrota vergonzosa contra ${opponent.name}`;
        } else if (!won && !draw && opponentTier === 'Lower') {
            delta -= 1;
            reason = `Derrota contra ${opponent.name}`;
        }
    }

    return { delta, reason };
};

/**
 * Update fan approval at end of season
 */
export const updateFanApprovalEndOfSeason = (gameState: GameState): { delta: number; reason: string } => {
    const playerTable = gameState.leagueTables[gameState.team.leagueId] || [];
    const playerPosition = playerTable.find(
        row => row.teamId === gameState.team.id
    )?.position || 10;

    let delta = 0;
    let reason = '';

    if (playerPosition <= 4) {
        delta = 15;
        reason = 'Clasificación a Champions League';
    } else if (playerPosition <= 6) {
        delta = 10;
        reason = 'Clasificación a Europa League';
    } else if (playerPosition >= 18) {
        delta = -20;
        reason = 'Descenso de categoría';
    } else if (playerPosition <= 10) {
        delta = 5;
        reason = 'Temporada sólida en media tabla';
    } else {
        delta = -5;
        reason = 'Temporada decepcionante';
    }

    return { delta, reason };
};
