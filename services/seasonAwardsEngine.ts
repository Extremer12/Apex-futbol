import { CupCompetition, GameState, LeagueId, LeagueTableRow, Player, Team } from '../types';
import { getCupWinnerId } from './season/seasonMatchFinalizer';

export interface SeasonAwardResult {
    player: Player;
    team: Team;
    value: number;
    weightedPoints?: number;
    coefficient?: number;
    titlesScore?: number;
}

export interface ComputedSeasonAwards {
    ballonDor: SeasonAwardResult | null;
    goldenBoot: SeasonAwardResult | null;
    leagueGoldenBoot: SeasonAwardResult | null;
}

const TOP5_EUROPEAN_LEAGUES = new Set<string>([
    LeagueId.PREMIER_LEAGUE,
    LeagueId.LA_LIGA,
    LeagueId.BUNDESLIGA,
    LeagueId.SERIE_A,
    LeagueId.LIGUE_1,
]);

const MID_COMPETITIVE_LEAGUES = new Set<string>([
    LeagueId.PRIMEIRA_LIGA,
    LeagueId.EREDIVISIE,
    LeagueId.BRASILEIRAO,
    LeagueId.LIGA_ARGENTINA,
    LeagueId.LIGA_MX,
    LeagueId.MLS,
    LeagueId.PRIMERA_A_COLOMBIA,
    LeagueId.PRIMERA_DIVISION_CHILE,
    LeagueId.LIGA_URUGUAYA,
    LeagueId.LIGA_ECUADOR,
    LeagueId.COPA_DE_PRIMERA,
]);

/**
 * Official European Golden Shoe style league coefficient:
 * - x2.0 Top 5 European leagues
 * - x1.5 Competitive 1st divisions (South America, Portugal, Netherlands, Mexico, MLS)
 * - x1.0 Second divisions & lower tiers
 */
export function getGoldenBootLeagueCoefficient(leagueId?: string): number {
    if (!leagueId) return 1.0;
    if (TOP5_EUROPEAN_LEAGUES.has(leagueId)) return 2.0;
    if (MID_COMPETITIVE_LEAGUES.has(leagueId)) return 1.5;
    return 1.0;
}

/**
 * Prestige multiplier for Ballon d'Or match performance based on competition difficulty.
 */
function getBallonDorLeagueDifficultyFactor(leagueId?: string): number {
    if (!leagueId) return 0.5;
    if (TOP5_EUROPEAN_LEAGUES.has(leagueId)) return 1.35;
    if (leagueId === LeagueId.PRIMEIRA_LIGA || leagueId === LeagueId.EREDIVISIE) return 1.05;
    if (
        leagueId === LeagueId.BRASILEIRAO ||
        leagueId === LeagueId.LIGA_ARGENTINA ||
        leagueId === LeagueId.LIGA_MX
    ) {
        return 0.78;
    }
    if (MID_COMPETITIVE_LEAGUES.has(leagueId)) return 0.62;
    return 0.35;
}

/**
 * Builds a map of teamId -> total seasonal trophy prestige points from leagues & cups.
 */
export function computeClubSeasonTitlePoints(
    leagueTables?: Partial<Record<LeagueId, LeagueTableRow[]>>,
    cups?: Partial<GameState['cups']>
): Map<number, number> {
    const pointsByTeam = new Map<number, number>();
    const add = (teamId: number | undefined, pts: number) => {
        if (!teamId || pts <= 0) return;
        pointsByTeam.set(teamId, (pointsByTeam.get(teamId) || 0) + pts);
    };

    if (leagueTables) {
        (Object.entries(leagueTables) as [string, LeagueTableRow[]][]).forEach(([lid, table]) => {
            if (!table || table.length === 0) return;
            // Argentina crowns Apertura & Clausura playoffs; Tabla Anual gives modest recognition
            if (lid === LeagueId.LIGA_ARGENTINA) {
                add(table[0].teamId, 4);
                return;
            }
            if (lid === LeagueId.PRIMERA_NACIONAL) return;
            if (TOP5_EUROPEAN_LEAGUES.has(lid)) add(table[0].teamId, 20);
            else if (MID_COMPETITIVE_LEAGUES.has(lid)) add(table[0].teamId, 10);
            else add(table[0].teamId, 3);
        });
    }

    if (cups) {
        const cupWeights: Array<[CupCompetition | undefined, number]> = [
            [cups.clubWorldCup, 48],
            [cups.championsLeague, 45],
            [cups.copaLibertadores, 32],
            [cups.copaIntercontinental, 20],
            [cups.europaLeague, 18],
            [cups.copaSudamericana, 12],
            [cups.aperturaPlayoffs, 9],
            [cups.clausuraPlayoffs, 9],
            [cups.faCup, 8],
            [cups.copaDelRey, 8],
            [cups.dfbPokal, 8],
            [cups.coppaItalia, 8],
            [cups.coupeDeFrance, 7],
            [cups.copaDoBrasil, 7],
            [cups.recopaSudamericana, 7],
            [cups.uefaSuperCup, 7],
            [cups.copaArgentina, 6],
            [cups.copaColombia, 5],
            [cups.copaChile, 5],
            [cups.tacaPortugal, 6],
            [cups.knvbBeker, 6],
            [cups.usOpenCup, 5],
            [cups.mlsCupPlayoffs, 9],
            [cups.liguillaMx, 9],
            [cups.championshipPlayoffs, 6],
            [cups.segundaEspPlayoffs, 5],
            [cups.serieBItaPlayoffs, 5],
            [cups.bundesligaRelegationPlayoff, 4],
            [cups.eredivisieRelegationPlayoff, 3],
            [cups.primeiraLigaRelegationPlayoff, 3],
            [cups.uruguayPlayoffs, 3],
            [cups.copaParaguay, 4],
            [cups.copaUruguay, 4],
            [cups.copaEcuador, 4],
            [cups.carabaoCup, 5],
            [cups.copaMx, 5],
            [cups.trofeoCampeones, 5],
            [cups.supercopaEspana, 5],
            [cups.supercoppaItaliana, 5],
            [cups.supercopaDoBrasil, 4],
            [cups.superligaColombia, 3],
            [cups.supercopaChile, 3],
            [cups.supertacaPortugal, 4],
            [cups.johanCruyffShield, 4],
            [cups.supercopaParaguay, 3],
            [cups.supercopaUruguay, 3],
            [cups.supercopaEcuador, 3],
            [cups.campeonDeCampeones, 4],
            [cups.supercopaArgentina, 4],
            [cups.communityShield, 4],
            [cups.dflSupercup, 4],
            [cups.tropheeDesChampions, 4],
            [cups.supercopaInternacional, 4],
        ];
        for (const [cup, pts] of cupWeights) {
            const wId = getCupWinnerId(cup);
            if (wId) add(wId, pts);
        }
    }

    return pointsByTeam;
}

/**
 * Computes the official Ballon d'Or score combining:
 * 1) Exponential elite OVR curve (82+)
 * 2) Position-adjusted per-match & total performance scaled by league difficulty
 * 3) Major trophies won by the club during the season
 */
export function computeBallonDorScore(
    player: Player,
    team: Team,
    clubTitlePoints: number
): number {
    const st = player.stats;
    if (!st) return 0;

    const apps = st.appearances || 0;
    const goals = st.goals || 0;
    const assists = st.assists || 0;
    const cleanSheets = st.cleanSheets || 0;

    if (apps === 0 && goals === 0 && assists === 0) return 0;

    // 1. Exponential elite OVR curve from 82+
    const ovrScore = player.rating >= 82
        ? 12 + Math.pow(player.rating - 81, 1.55) * 4.2
        : Math.max(0, (player.rating - 70) * 0.8);

    // 2. Performance normalized by appearances (prevents 63-match schedules from inflating raw counts)
    const effectiveApps = Math.max(18, apps);
    const gpg = goals / effectiveApps;
    const apg = assists / effectiveApps;
    const cspg = cleanSheets / effectiveApps;

    let rawPerf = 0;
    if (player.position === 'DEL') {
        rawPerf = goals * 0.62 + assists * 0.36 + gpg * 34 + apg * 16;
    } else if (player.position === 'CEN') {
        rawPerf = goals * 0.56 + assists * 0.65 + gpg * 28 + apg * 28;
    } else if (player.position === 'DEF') {
        rawPerf = goals * 0.70 + assists * 0.55 + cleanSheets * 0.45 + cspg * 24;
    } else {
        rawPerf = cleanSheets * 0.78 + cspg * 36;
    }

    const leagueFactor = getBallonDorLeagueDifficultyFactor(team.leagueId);
    const performanceScore = rawPerf * leagueFactor;

    // 3. Club titles weighted by player participation share
    const participationShare = Math.min(1, apps / 24);
    const titleScore = clubTitlePoints * participationShare;

    return ovrScore + performanceScore + titleScore;
}

/**
 * Single source of truth for end-of-season individual awards:
 * - World Ballon d'Or
 * - World Golden Boot (weighted by official league coefficient)
 * - Domestic League Golden Boot (raw goals inside userLeagueId)
 */
export function computeSeasonIndividualAwards(params: {
    teams: Team[];
    userLeagueId?: string;
    leagueTables?: Partial<Record<LeagueId, LeagueTableRow[]>>;
    cups?: Partial<GameState['cups']>;
}): ComputedSeasonAwards {
    const { teams, userLeagueId, leagueTables, cups } = params;
    const titlePointsMap = computeClubSeasonTitlePoints(leagueTables, cups);

    let ballonDor: SeasonAwardResult | null = null;
    let goldenBoot: SeasonAwardResult | null = null;
    let leagueGoldenBoot: SeasonAwardResult | null = null;

    for (const t of teams) {
        const coeff = getGoldenBootLeagueCoefficient(t.leagueId);
        const clubTitlePts = titlePointsMap.get(t.id) || 0;

        for (const p of t.squad || []) {
            const st = p.stats;
            if (!st) continue;

            const goals = st.goals || 0;
            if (goals > 0) {
                const weighted = Math.round(goals * coeff * 10) / 10;
                const betterGoldenBoot =
                    !goldenBoot ||
                    weighted > (goldenBoot.weightedPoints || 0) ||
                    (weighted === (goldenBoot.weightedPoints || 0) &&
                        (goals > goldenBoot.value || (goals === goldenBoot.value && p.rating > goldenBoot.player.rating)));

                if (betterGoldenBoot) {
                    goldenBoot = {
                        player: p,
                        team: t,
                        value: goals,
                        weightedPoints: weighted,
                        coefficient: coeff,
                    };
                }

                if (userLeagueId && t.leagueId === userLeagueId) {
                    const betterLeagueBoot =
                        !leagueGoldenBoot ||
                        goals > leagueGoldenBoot.value ||
                        (goals === leagueGoldenBoot.value && p.rating > leagueGoldenBoot.player.rating);
                    if (betterLeagueBoot) {
                        leagueGoldenBoot = {
                            player: p,
                            team: t,
                            value: goals,
                        };
                    }
                }
            }

            if ((st.appearances || 0) > 0 || goals > 0) {
                const score = Math.round(computeBallonDorScore(p, t, clubTitlePts) * 10) / 10;
                if (!ballonDor || score > ballonDor.value) {
                    ballonDor = {
                        player: p,
                        team: t,
                        value: score,
                        titlesScore: clubTitlePts,
                    };
                }
            }
        }
    }

    return {
        ballonDor,
        goldenBoot,
        leagueGoldenBoot,
    };
}
