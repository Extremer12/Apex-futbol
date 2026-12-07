import {
    CupCompetition,
    GameState,
    LeagueId,
    LeagueTableRow,
    Match,
    Player,
    Team,
} from '../../types';
import { normalizeMonetaryValue } from '../../utils';
import { finalizeSeasonCompetitions, simulateMacroMatch } from '../simulation';

export const LEAGUE_TROPHY_NAMES: Record<string, string> = {
    [LeagueId.PREMIER_LEAGUE]: 'Premier League',
    [LeagueId.CHAMPIONSHIP]: 'Championship',
    [LeagueId.LA_LIGA]: 'LaLiga EA Sports',
    [LeagueId.SEGUNDA_DIVISION_ESP]: 'LaLiga Hypermotion',
    [LeagueId.BUNDESLIGA]: 'Bundesliga',
    [LeagueId.ZWEITE_BUNDESLIGA]: '2. Bundesliga',
    [LeagueId.SERIE_A]: 'Serie A',
    [LeagueId.SERIE_B_ITA]: 'Serie B',
    [LeagueId.LIGUE_1]: 'Ligue 1',
    [LeagueId.LIGUE_2]: 'Ligue 2',
    [LeagueId.LIGA_ARGENTINA]: 'Liga Argentina (Tabla Anual)',
    [LeagueId.PRIMERA_NACIONAL]: 'Primera Nacional',
    [LeagueId.BRASILEIRAO]: 'Brasileirão Série A',
    [LeagueId.SERIE_B_BR]: 'Brasileirão Série B',
    [LeagueId.COPA_DE_PRIMERA]: 'Copa de Primera (Paraguay)',
    [LeagueId.LIGA_MX]: 'Liga MX',
    [LeagueId.LIGA_EXPANSION_MX]: 'Liga de Expansión MX',
    [LeagueId.PRIMERA_DIVISION_CHILE]: 'Primera División de Chile',
    [LeagueId.PRIMERA_B_CHILE]: 'Primera B de Chile',
    [LeagueId.PRIMERA_A_COLOMBIA]: 'Liga BetPlay (Primera A Colombia)',
    [LeagueId.PRIMERA_B_COLOMBIA]: 'Torneo BetPlay (Primera B Colombia)',
    [LeagueId.PRIMEIRA_LIGA]: 'Liga Portugal Betclic',
    [LeagueId.EREDIVISIE]: 'Eredivisie',
    [LeagueId.LIGA_URUGUAYA]: 'Liga AUF Uruguaya',
    [LeagueId.LIGA_ECUADOR]: 'LigaPro Serie A',
    [LeagueId.MLS]: 'Major League Soccer'
};

export interface AwardedTrophy {
    teamId: number;
    name: string;
    type: 'league' | 'cup';
}

export const getCupWinnerId = (cup?: CupCompetition): number | null => {
    if (!cup) return null;
    if (cup.winnerId) return cup.winnerId;
    if (cup.rounds && cup.rounds.length > 0) {
        const lastRound = cup.rounds[cup.rounds.length - 1];
        if (lastRound.fixtures?.length === 1 && lastRound.fixtures[0].result) {
            const finalMatch = lastRound.fixtures[0];
            const hScore = finalMatch.result.homeScore;
            const aScore = finalMatch.result.awayScore;
            if (hScore > aScore) return finalMatch.homeTeamId;
            if (aScore > hScore) return finalMatch.awayTeamId;
            if (finalMatch.penalties) {
                return finalMatch.penalties.home > finalMatch.penalties.away ? finalMatch.homeTeamId : finalMatch.awayTeamId;
            }
            if (finalMatch.result.penalties) {
                return finalMatch.result.penalties.home > finalMatch.result.penalties.away ? finalMatch.homeTeamId : finalMatch.awayTeamId;
            }
        }
    }
    const histWinner = cup.statistics?.championsHistory?.[0];
    if (histWinner?.winnerId) return histWinner.winnerId;
    return null;
};

/**
 * Resolves all remaining unplayed league fixtures, settles every domestic/international cup
 * for the completed season, and awards official trophies into club trophy cabinets.
 */
export const finalizeTablesAndCups = (params: {
    currentState: GameState;
    processedTeams: Team[];
    currentSeason: number;
}) => {
    const { currentState, processedTeams, currentSeason } = params;

    const workingLeagueTables: Record<LeagueId, LeagueTableRow[]> = {} as Record<LeagueId, LeagueTableRow[]>;
    Object.entries(currentState.leagueTables || {}).forEach(([lid, rows]) => {
        workingLeagueTables[lid as LeagueId] = (rows || []).map(r => ({
            ...r,
            form: [...(r.form || [])]
        }));
    });
    const workingSchedule: Match[] = (currentState.schedule || []).map(m => ({ ...m }));
    const workingCups: GameState['cups'] = { ...currentState.cups };

    const unplayedLeagueMatches = workingSchedule.filter(m => m.result === undefined && !m.isCupMatch);
    if (unplayedLeagueMatches.length > 0) {
        const teamMap = new Map<number, Team>(currentState.allTeams.map(t => [t.id, t]));
        const tableRowIndex = new Map<LeagueId, Map<number, LeagueTableRow>>();
        Object.entries(workingLeagueTables).forEach(([lid, rows]) => {
            tableRowIndex.set(lid as LeagueId, new Map(rows.map(r => [r.teamId, r])));
        });

        unplayedLeagueMatches.forEach(m => {
            const hTeam = teamMap.get(m.homeTeamId);
            const aTeam = teamMap.get(m.awayTeamId);
            if (!hTeam || !aTeam) return;

            const leagueRowsMap = tableRowIndex.get(hTeam.leagueId as LeagueId);
            const hRow = leagueRowsMap?.get(hTeam.id);
            const aRow = leagueRowsMap?.get(aTeam.id);

            const simResult = simulateMacroMatch(hTeam, aTeam, hRow, aRow, false);
            const hScore = simResult.homeScore;
            const aScore = simResult.awayScore;

            m.result = {
                homeScore: hScore,
                awayScore: aScore,
                events: simResult.events,
                scorers: simResult.scorers
            };

            if (hRow && aRow) {
                hRow.played++; aRow.played++;
                hRow.goalsFor += hScore;
                hRow.goalsAgainst += aScore;
                aRow.goalsFor += aScore;
                aRow.goalsAgainst += hScore;
                hRow.goalDifference = hRow.goalsFor - hRow.goalsAgainst;
                aRow.goalDifference = aRow.goalsFor - aRow.goalsAgainst;

                if (hScore > aScore) {
                    hRow.won++; hRow.points += 3;
                    aRow.lost++;
                    hRow.form.unshift('W');
                    aRow.form.unshift('L');
                } else if (aScore > hScore) {
                    aRow.won++; aRow.points += 3;
                    hRow.lost++;
                    aRow.form.unshift('W');
                    hRow.form.unshift('L');
                } else {
                    hRow.drawn++; hRow.points += 1;
                    aRow.drawn++; aRow.points += 1;
                    hRow.form.unshift('D');
                    aRow.form.unshift('D');
                }
                hRow.playedTotal = (hRow.playedTotal || 0) + 1;
                hRow.pointsTotal = (hRow.pointsTotal || 0) + (hScore > aScore ? 3 : hScore === aScore ? 1 : 0);
                hRow.promedio = Number((hRow.pointsTotal / Math.max(1, hRow.playedTotal)).toFixed(3));
                aRow.playedTotal = (aRow.playedTotal || 0) + 1;
                aRow.pointsTotal = (aRow.pointsTotal || 0) + (aScore > hScore ? 3 : aScore === hScore ? 1 : 0);
                aRow.promedio = Number((aRow.pointsTotal / Math.max(1, aRow.playedTotal)).toFixed(3));
            }
        });
    }

    (Object.keys(workingLeagueTables) as LeagueId[]).forEach(lid => {
        const sorted = [...workingLeagueTables[lid]].sort(
            (a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
        );
        sorted.forEach((row, idx) => {
            row.position = idx + 1;
        });
        workingLeagueTables[lid] = sorted;
    });

    finalizeSeasonCompetitions(workingCups, currentState.allTeams, workingSchedule, currentSeason);

    const trophiesToAward: AwardedTrophy[] = [];

    Object.entries(workingLeagueTables).forEach(([leagueId, table]) => {
        // Argentina awards official Liga Profesional titles via Apertura & Clausura playoffs,
        // and Primera Nacional crowns 1º Ascenso + Torneo Reducido instead of duplicate annual trophies.
        if (leagueId === LeagueId.LIGA_ARGENTINA || leagueId === LeagueId.PRIMERA_NACIONAL) {
            return;
        }
        if (table.length > 0) {
            const winnerId = table[0].teamId;
            const leagueName = LEAGUE_TROPHY_NAMES[leagueId] || leagueId.replace(/_/g, ' ');
            trophiesToAward.push({ teamId: winnerId, name: leagueName, type: 'league' });
        }
    });

    const cupSpecs: Array<{ cup?: CupCompetition; name: string; type: 'league' | 'cup' }> = [
        { cup: workingCups.faCup, name: 'FA Cup', type: 'cup' },
        { cup: workingCups.carabaoCup, name: 'Carabao Cup', type: 'cup' },
        { cup: workingCups.copaDelRey, name: 'Copa del Rey', type: 'cup' },
        { cup: workingCups.dfbPokal, name: 'DFB-Pokal', type: 'cup' },
        { cup: workingCups.coppaItalia, name: 'Coppa Italia', type: 'cup' },
        { cup: workingCups.copaArgentina, name: 'Copa Argentina', type: 'cup' },
        { cup: workingCups.copaMx, name: 'Copa MX', type: 'cup' },
        { cup: workingCups.aperturaPlayoffs, name: 'Torneo Apertura', type: 'league' },
        { cup: workingCups.clausuraPlayoffs, name: 'Torneo Clausura', type: 'league' },
        { cup: workingCups.nacionalPrimerAscenso, name: 'Primera Nacional (1º Ascenso)', type: 'cup' },
        { cup: workingCups.nacionalReducido, name: 'Torneo Reducido', type: 'cup' },
        { cup: workingCups.championsLeague, name: 'UEFA Champions League', type: 'cup' },
        { cup: workingCups.europaLeague, name: 'UEFA Europa League', type: 'cup' },
        { cup: workingCups.copaLibertadores, name: 'Copa Libertadores', type: 'cup' },
        { cup: workingCups.copaSudamericana, name: 'Copa Sudamericana', type: 'cup' },
        { cup: workingCups.copaIntercontinental, name: 'Copa Intercontinental', type: 'cup' },
        { cup: workingCups.recopaSudamericana, name: 'Recopa Sudamericana', type: 'cup' },
        { cup: workingCups.clubWorldCup, name: 'Mundial de Clubes FIFA', type: 'cup' },
    ];

    for (const spec of cupSpecs) {
        const wId = getCupWinnerId(spec.cup);
        if (wId) trophiesToAward.push({ teamId: wId, name: spec.name, type: spec.type });
    }

    const teamsWithTrophies = processedTeams.map(team => {
        const teamTrophies = trophiesToAward.filter(t => t.teamId === team.id).map((t, idx) => ({
            id: `trophy_${currentSeason}_${team.id}_${idx}`,
            name: t.name,
            season: currentSeason,
            type: t.type
        }));

        if (teamTrophies.length > 0) {
            return {
                ...team,
                trophyCabinet: [...(team.trophyCabinet || []), ...teamTrophies]
            };
        }
        return team;
    });

    processedTeams.splice(0, processedTeams.length, ...teamsWithTrophies);

    return {
        workingLeagueTables,
        workingSchedule,
        workingCups,
        trophiesToAward,
    };
};

/**
 * Extracts global individual awards (Ballon d'Or, Golden Boot) and user club leaders,
 * applies post-season valuation boosts, and resets player seasonal statistics.
 */
export const processEndOfSeasonAwardsAndReset = (params: {
    processedTeams: Team[];
    userTeamId: number;
}) => {
    const { processedTeams, userTeamId } = params;

    let ballonDorWinner: Player | null = null;
    let ballonDorTeamName = '';
    let ballonDorGoals = 0;
    let ballonDorAssists = 0;
    let goldenBootWinner: Player | null = null;
    let goldenBootTeamName = '';
    let maxGoals = 0;
    let bestScore = 0;

    const preResetUserTeam = processedTeams.find(t => t.id === userTeamId);
    let userTopScorer: { playerId?: number; name: string; goals: number; photo?: string } | undefined;
    let userBestPlayer: { playerId?: number; name: string; rating: number; photo?: string } | undefined;
    if (preResetUserTeam?.squad?.length) {
        const sortedScorers = [...preResetUserTeam.squad].sort((a, b) => (b.stats?.goals || 0) - (a.stats?.goals || 0));
        if ((sortedScorers[0]?.stats?.goals || 0) > 0) {
            userTopScorer = {
                playerId: sortedScorers[0].id,
                name: sortedScorers[0].name,
                goals: sortedScorers[0].stats!.goals,
                photo: sortedScorers[0].photo
            };
        }
        const sortedRatings = [...preResetUserTeam.squad].sort((a, b) => b.rating - a.rating);
        if (sortedRatings[0]) {
            userBestPlayer = {
                playerId: sortedRatings[0].id,
                name: sortedRatings[0].name,
                rating: sortedRatings[0].rating,
                photo: sortedRatings[0].photo
            };
        }
    }

    processedTeams.forEach(t => {
        t.squad.forEach(p => {
            if (!p.stats) return;

            if (p.stats.goals > maxGoals) {
                maxGoals = p.stats.goals;
                goldenBootWinner = p;
                goldenBootTeamName = t.name;
            }

            const score = (p.stats.goals * 2) + p.stats.assists + (p.rating / 10) + (p.stats.appearances / 2);
            if (score > bestScore) {
                bestScore = score;
                ballonDorWinner = p;
                ballonDorTeamName = t.name;
                ballonDorGoals = p.stats.goals;
                ballonDorAssists = p.stats.assists;
            }
        });
    });

    const allPlayers = processedTeams.flatMap(t => t.squad);
    allPlayers.forEach(p => {
        if (!p.stats) return;

        const performanceBonus = (p.stats.goals * 0.4) + (p.stats.assists * 0.2);
        if (performanceBonus > 0) {
            const curVal = normalizeMonetaryValue(p.value, 300_000);
            const pctBoost = Math.min(0.22, performanceBonus * 0.012);
            p.value = Math.max(100_000, Math.round((curVal * (1 + pctBoost)) / 50_000) * 50_000);
        }

        p.stats = { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 };
    });

    return {
        ballonDorWinner: ballonDorWinner as Player | null,
        ballonDorTeamName,
        ballonDorGoals,
        ballonDorAssists,
        goldenBootWinner: goldenBootWinner as Player | null,
        goldenBootTeamName,
        maxGoals,
        userTopScorer,
        userBestPlayer,
    };
};
