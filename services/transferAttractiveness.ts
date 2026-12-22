import { CupCompetition, GameMode, GameState, LeagueId, Player, Team } from '../types';
import { getLiveClubPrestigeScore } from './clubPrestigeEngine';
import { getRegionalFinancialScale, isSouthAmericanClubLeague, resolveClubFacilities } from './economy';
import { isSecondDivisionLeague } from './simulation';

export type TransferInterestStatus = 'interested' | 'convincible' | 'rejected';

export interface TransferAttractivenessResult {
    status: TransferInterestStatus;
    projectAppeal: number;
    requiredAppeal: number;
    wageMultiplier: number;
    requiresKeyRole: boolean;
    signingBonusWeeks: number;
    badgeLabel: string;
    reason: string;
    inMajorContinental: boolean;
    inSecondaryContinental: boolean;
    isReigningLeagueChampion: boolean;
}

const EUROPEAN_ELITE_LEAGUES = new Set<string>([
    LeagueId.PREMIER_LEAGUE,
    LeagueId.LA_LIGA,
    LeagueId.BUNDESLIGA,
    LeagueId.SERIE_A,
    LeagueId.LIGUE_1,
]);

function isTeamInCupCompetition(cup: CupCompetition | undefined, teamId: number): boolean {
    if (!cup || cup.phase === 'qualifying') return false;
    if (cup.groups?.some(g => g.teams.includes(teamId))) return true;
    if (cup.swissTable?.some(r => r.teamId === teamId)) return true;
    if (cup.rounds?.some(r => r.fixtures?.some(f => f.homeTeamId === teamId || f.awayTeamId === teamId))) return true;
    return false;
}

function normClubName(name?: string): string {
    return (name || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');
}

/**
 * Evaluates a player's willingness to join `buyingTeam` based on live sporting project appeal
 * (continental competition, reigning titles, league standing, training complex & real treasury),
 * replacing rigid static `tier` rejections with three realistic negotiation zones:
 * - 'interested': standard negotiation
 * - 'convincible': skeptical, but willing if offered Key/FirstTeam role + ambition wage premium
 * - 'rejected': unrealistic move with an explicit sporting explanation
 */
export function evaluateTransferAttractiveness(params: {
    player: Player;
    buyingTeam: Team;
    sellingTeam?: Team;
    gameState?: GameState;
    gameMode?: GameMode;
}): TransferAttractivenessResult {
    const { player, buyingTeam, sellingTeam, gameState, gameMode = 'REALISTIC' } = params;

    if (gameMode === 'FREE') {
        return {
            status: 'interested',
            projectAppeal: 100,
            requiredAppeal: 0,
            wageMultiplier: 1,
            requiresKeyRole: false,
            signingBonusWeeks: 0,
            badgeLabel: 'Disponible (Modo Libre)',
            reason: 'Modo Libre activo: cualquier jugador acepta negociar sin restricciones de prestigio.',
            inMajorContinental: true,
            inSecondaryContinental: false,
            isReigningLeagueChampion: false,
        };
    }

    const cups = gameState?.cups;
    const inMajorContinental =
        isTeamInCupCompetition(cups?.championsLeague, buyingTeam.id) ||
        isTeamInCupCompetition(cups?.copaLibertadores, buyingTeam.id);
    const inSecondaryContinental =
        !inMajorContinental &&
        (isTeamInCupCompetition(cups?.europaLeague, buyingTeam.id) ||
            isTeamInCupCompetition(cups?.copaSudamericana, buyingTeam.id));

    const lastSeason = gameState?.seasonHistory?.[gameState.seasonHistory.length - 1];
    const clubKey = normClubName(buyingTeam.name);
    const isReigningLeagueChampion = Boolean(
        lastSeason &&
        (normClubName(lastSeason.leagueChampion) === clubKey ||
            lastSeason.leagueChampions?.some(lc => normClubName(lc.champion) === clubKey))
    ) || Boolean(
        gameState?.season &&
        (buyingTeam.trophyCabinet || []).some(
            t => t.type === 'league' && t.season >= gameState.season - 1
        )
    );

    const treasuryBalance = gameState?.finances?.balance;
    const basePrestige = getLiveClubPrestigeScore({
        team: buyingTeam,
        seasonHistory: gameState?.seasonHistory,
        leagueTables: gameState?.leagueTables,
        treasuryBalance,
        isContinentalParticipant: inMajorContinental,
    });

    const table = gameState?.leagueTables?.[buyingTeam.leagueId] || [];
    const sorted = [...table].sort(
        (a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
    );
    const leaguePos = sorted.findIndex(r => r.teamId === buyingTeam.id) + 1;

    let appeal = basePrestige;
    if (inMajorContinental) appeal += 18;
    else if (inSecondaryContinental) appeal += 9;

    if (isReigningLeagueChampion) appeal += 12;
    else if (leaguePos > 0 && leaguePos <= 3) appeal += 7;
    else if (leaguePos > 0 && leaguePos <= 6) appeal += 3;

    const trainingLevel = gameState?.stadium ? resolveClubFacilities(buyingTeam, gameState.stadium).trainingCenter.level : 2;
    if (trainingLevel > 3) {
        appeal += Math.min(8, (trainingLevel - 3) * 1.5);
    }

    const finScale = Math.max(0.15, getRegionalFinancialScale(buyingTeam.leagueId));
    const effectiveCash = Math.max(buyingTeam.budget || 0, treasuryBalance ?? 0) / finScale;
    if (effectiveCash >= 100_000_000) appeal += 6;
    else if (effectiveCash >= 50_000_000) appeal += 3;

    // Sporting merit floors: never treat a Top-5 League champion or Champions/Libertadores club as a minnow
    const isEuroTop5 = EUROPEAN_ELITE_LEAGUES.has(buyingTeam.leagueId);
    if (!isSecondDivisionLeague(buyingTeam.leagueId)) {
        if ((isEuroTop5 && isReigningLeagueChampion) || (inMajorContinental && isEuroTop5)) {
            appeal = Math.max(appeal, 66);
        } else if (inMajorContinental || isReigningLeagueChampion) {
            appeal = Math.max(appeal, 58);
        } else if (isEuroTop5 && leaguePos > 0 && leaguePos <= 6) {
            appeal = Math.max(appeal, 52);
        }
    }

    const projectAppeal = Math.max(0, Math.min(100, Math.round(appeal)));
    const age = player.age ?? 25;

    // Hard realism guardrails
    if (isSecondDivisionLeague(buyingTeam.leagueId) && player.rating >= 80) {
        return {
            status: 'rejected',
            projectAppeal,
            requiredAppeal: 75,
            wageMultiplier: 1,
            requiresKeyRole: false,
            signingBonusWeeks: 0,
            badgeLabel: 'Rechaza la categoría',
            reason: `${player.name} (${player.rating} OVR) no contempla descender a Segunda División en esta etapa de su carrera.`,
            inMajorContinental,
            inSecondaryContinental,
            isReigningLeagueChampion,
        };
    }

    const isSellingEuroElite = sellingTeam ? EUROPEAN_ELITE_LEAGUES.has(sellingTeam.leagueId) : false;
    const isSouthAmericanBuyer = isSouthAmericanClubLeague(buyingTeam.leagueId);
    if (isSellingEuroElite && isSouthAmericanBuyer && player.rating >= 83) {
        return {
            status: 'rejected',
            projectAppeal,
            requiredAppeal: 85,
            wageMultiplier: 1,
            requiresKeyRole: false,
            signingBonusWeeks: 0,
            badgeLabel: 'Prioriza élite europea',
            reason: `${player.name} compite en la élite europea (UEFA) y no contempla marcharse a Sudamérica en esta etapa de su carrera.`,
            inMajorContinental,
            inSecondaryContinental,
            isReigningLeagueChampion,
        };
    }

    // Dynamic threshold based on player stature & contract/market situation
    let requiredAppeal = 22;
    if (player.rating >= 89) requiredAppeal = 76;
    else if (player.rating >= 86) requiredAppeal = 66;
    else if (player.rating >= 83) requiredAppeal = 54;
    else if (player.rating >= 80) requiredAppeal = 42;
    else if (player.rating >= 76) requiredAppeal = 30;

    if (player.isTransferListed) requiredAppeal -= 12;
    if (player.contractYears <= 1) requiredAppeal -= 8;
    if (age >= 31) requiredAppeal -= 10;
    if (sellingTeam?.tier === 'Lower' && !isEuroTop5) requiredAppeal -= 6;
    requiredAppeal = Math.max(15, requiredAppeal);

    // Elite prime superstars refuse clubs without continental football or Top status
    if (
        player.rating >= 86 &&
        age < 31 &&
        !player.isTransferListed &&
        !inMajorContinental &&
        !isReigningLeagueChampion &&
        buyingTeam.tier !== 'Top' &&
        projectAppeal < 56
    ) {
        return {
            status: 'rejected',
            projectAppeal,
            requiredAppeal,
            wageMultiplier: 1,
            requiresKeyRole: false,
            signingBonusWeeks: 0,
            badgeLabel: 'Exige Champions / Libertadores',
            reason: `${player.name} exige disputar Champions League / Copa Libertadores o un proyecto consolidado de élite.`,
            inMajorContinental,
            inSecondaryContinental,
            isReigningLeagueChampion,
        };
    }

    const gap = requiredAppeal - projectAppeal;

    if (gap <= 0) {
        return {
            status: 'interested',
            projectAppeal,
            requiredAppeal,
            wageMultiplier: 1.0,
            requiresKeyRole: false,
            signingBonusWeeks: 0,
            badgeLabel: 'Interesado en el proyecto',
            reason: inMajorContinental || isReigningLeagueChampion
                ? `El presente competitivo de ${buyingTeam.name} seduce a ${player.name}.`
                : `${player.name} ve con buenos ojos incorporarse al proyecto deportivo.`,
            inMajorContinental,
            inSecondaryContinental,
            isReigningLeagueChampion,
        };
    }

    if (gap <= 22) {
        const wageMultiplier = gap <= 10 ? 1.25 : 1.4;
        const pct = Math.round((wageMultiplier - 1) * 100);
        return {
            status: 'convincible',
            projectAppeal,
            requiredAppeal,
            wageMultiplier,
            requiresKeyRole: player.rating >= 82,
            signingBonusWeeks: gap <= 10 ? 8 : 14,
            badgeLabel: `Convencible (+${pct}% sueldo)`,
            reason: `${player.name} prioriza clubes de mayor historial, pero aceptará si le asegurás rol protagónico y una mejora salarial del ${pct}%.`,
            inMajorContinental,
            inSecondaryContinental,
            isReigningLeagueChampion,
        };
    }

    return {
        status: 'rejected',
        projectAppeal,
        requiredAppeal,
        wageMultiplier: 1,
        requiresKeyRole: false,
        signingBonusWeeks: 0,
        badgeLabel: 'Fuera de alcance deportivo',
        reason: `${player.name} busca un proyecto deportivo más consolidado y presencia habitual en torneos continentales.`,
        inMajorContinental,
        inSecondaryContinental,
        isReigningLeagueChampion,
    };
}
