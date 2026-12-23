import { Team, Match, CupCompetition, EuropeanTableRow, LeagueTableRow, LeagueId } from '../../types';
import {
    generateArgentinePlayoffs,
    generateNacionalPrimerAscenso,
    generateNacionalReducidoPhase1,
    generateNacionalReducidoCuartos
} from './argentineFormat';
import { calculateTournamentStandings } from '../argentinaRegulations';
import { simulateMacroMatch } from './matchEngine';
import { simulateFifaPenaltyShootout } from './penaltyShootoutEngine';
import { PROMOTION_RELEGATION_PAIRS } from './promotionRelegation';
import { UEFA_EXTRA_TEAMS } from '../../data/teams/uefaExtraClubs';
import { SOUTH_AMERICAN_EXTRA_TEAMS } from '../../data/teams/southAmericanClubs';
import { sortClubWorldCupGroupTable, computeFairPlayByTeamId } from '../clubWorldCupEngine';
import { sortLibertadoresGroupTable } from '../libertadoresEngine';
import {
    sortSudamericanaGroupTable,
    generateSudamericanaPlayoff,
    drawSudamericanaOctavos
} from '../sudamericanaEngine';
import {
    hasExtraTimeBeforePenalties,
    isNeutralVenueMatch,
    isTwoLeggedRound,
    shouldRedrawCupRound,
    getCupDrawMode,
} from '../competitionRules';

const SECOND_DIV_LEAGUES = new Set<string>(PROMOTION_RELEGATION_PAIRS.map(p => p[1]));

const resolveAnyCupTeam = (id: number | undefined, allTeams: Team[]): Team | undefined => {
    if (!id) return undefined;
    return (
        allTeams.find(t => t.id === id) ||
        UEFA_EXTRA_TEAMS.find(t => t.id === id) ||
        SOUTH_AMERICAN_EXTRA_TEAMS.find(t => t.id === id)
    );
};

function getTeamHierarchyScore(team: Team): number {
    const isFirstDiv = !SECOND_DIV_LEAGUES.has(team.leagueId as string);
    const avgOvr = team.squadPower?.overall
        ?? (team.squad?.length ? team.squad.reduce((s, p) => s + p.rating, 0) / team.squad.length : 68);
    const tierBonus = team.tier === 'Top' ? 30 : team.tier === 'Mid' ? 15 : 0;
    return (isFirstDiv ? 1000 : 0) + (avgOvr * 10) + tierBonus;
}

/**
 * Helper function to determine the title of the next knockout round.
 */
const getNextRoundName = (teamsRemaining: number): string => {
    if (teamsRemaining === 2) return 'Final';
    if (teamsRemaining <= 4) return 'Semi-Final';
    if (teamsRemaining <= 8) return 'Quarter-Final';
    if (teamsRemaining <= 16) return 'Round of 16';
    return 'Round of 32';
};

/**
 * Generates a knockout cup draw pairing teams in bracket order with division hierarchy
 * and seeded pots (Pot 1 vs Pot 2) so powerhouse clubs don't all eliminate each other in Round 1.
 */
export const generateCupDraw = (
    teams: Team[], 
    roundName: string, 
    competition: Match['competition'] = 'FA_Cup',
    playerTeamId?: number
): Match[] => {
    const allowedSizes = competition === 'Copa_Argentina' ? [64, 32, 16, 8, 4, 2] : [32, 16, 8, 4, 2];
    const targetSize = allowedSizes.find(size => teams.length >= size) || (teams.length >= 2 ? 2 : 0);
    
    if (targetSize < 2) return [];

    let selectedTeams: Team[];
    if (teams.length > targetSize) {
        const firstDiv = teams
            .filter(t => !SECOND_DIV_LEAGUES.has(t.leagueId as string))
            .sort((a, b) => getTeamHierarchyScore(b) - getTeamHierarchyScore(a));
        const secondDiv = teams
            .filter(t => SECOND_DIV_LEAGUES.has(t.leagueId as string))
            .sort((a, b) => getTeamHierarchyScore(b) - getTeamHierarchyScore(a));

        const firstDivQuota = Math.min(
            firstDiv.length,
            Math.max(Math.ceil(targetSize * 0.75), targetSize - Math.min(8, secondDiv.length))
        );
        const picked = [
            ...firstDiv.slice(0, firstDivQuota),
            ...secondDiv.slice(0, targetSize - firstDivQuota)
        ];

        // Fill up to targetSize if one pool was smaller
        if (picked.length < targetSize) {
            const pickedIds = new Set(picked.map(t => t.id));
            const rest = [...firstDiv, ...secondDiv].filter(t => !pickedIds.has(t.id));
            picked.push(...rest.slice(0, targetSize - picked.length));
        }

        // Guarantee user's club participates if it is in the pool
        if (playerTeamId) {
            const playerTeam = teams.find(t => t.id === playerTeamId);
            if (playerTeam && !picked.some(t => t.id === playerTeamId)) {
                picked[picked.length - 1] = playerTeam;
            }
        }
        selectedTeams = picked.slice(0, targetSize);
    } else {
        selectedTeams = [...teams];
    }

    // Sort selected clubs by hierarchy and split into Pot 1 (Top half) and Pot 2 (Bottom half)
    const ranked = [...selectedTeams].sort((a, b) => getTeamHierarchyScore(b) - getTeamHierarchyScore(a));
    const half = Math.floor(ranked.length / 2);
    const pot1 = ranked.slice(0, half).sort(() => 0.5 - Math.random());
    const pot2 = ranked.slice(half).sort(() => 0.5 - Math.random());

    // Copa Argentina: keep Boca (701) and River (702) in opposite halves of the fixed bracket
    if (competition === 'Copa_Argentina' && half >= 2) {
        const bocaIdx = pot1.findIndex(t => t.id === 701);
        const riverIdx = pot1.findIndex(t => t.id === 702);
        const mid = Math.floor(half / 2);
        if (bocaIdx !== -1 && riverIdx !== -1 && (bocaIdx < mid) === (riverIdx < mid)) {
            const targetIdx = riverIdx < mid ? half - 1 : 0;
            [pot1[riverIdx], pot1[targetIdx]] = [pot1[targetIdx], pot1[riverIdx]];
        }
    }

    const enforceLowerDivHome = competition === 'Copa_del_Rey' || competition === 'DFB_Pokal';
    const fixtures: Match[] = [];
    for (let i = 0; i < half; i++) {
        const t1 = pot1[i];
        const t2 = pot2[i];
        if (!t1 || !t2) continue;
        const t1Second = SECOND_DIV_LEAGUES.has(t1.leagueId as string);
        const t2Second = SECOND_DIV_LEAGUES.has(t2.leagueId as string);
        let homeId: number;
        let awayId: number;
        if (enforceLowerDivHome && t1Second !== t2Second) {
            homeId = t2Second ? t2.id : t1.id;
            awayId = t2Second ? t1.id : t2.id;
        } else {
            const flipHome = Math.random() < 0.5;
            homeId = flipHome ? t2.id : t1.id;
            awayId = flipHome ? t1.id : t2.id;
        }
        fixtures.push({
            week: 0,
            homeTeamId: homeId,
            awayTeamId: awayId,
            competition: competition,
            isCupMatch: true,
            isMidweek: true
        });
    }
    return fixtures;
};

/**
 * Determines the winner of a match, taking extra time and penalties into account.
 */
export const determineCupWinner = (match: Match): number | null => {
    if (!match.result) return null;

    const { homeScore, awayScore } = match.result;

    if (homeScore > awayScore) return match.homeTeamId;
    if (awayScore > homeScore) return match.awayTeamId;

    if (match.penalties) {
        if (match.penalties.home !== match.penalties.away) {
            return match.penalties.home > match.penalties.away ? match.homeTeamId : match.awayTeamId;
        }
    }
    if (match.result.penalties) {
        if (match.result.penalties.home !== match.result.penalties.away) {
            return match.result.penalties.home > match.result.penalties.away ? match.homeTeamId : match.awayTeamId;
        }
    }

    // Deterministic tiebreak if penalties were not recorded on a drawn cup knockout match:
    // Generate penalty outcome deterministically from match parameters rather than always giving the win to home
    const seed = (match.homeTeamId * 31 + match.awayTeamId * 17 + (match.week || 1)) % 100;
    return seed >= 50 ? match.homeTeamId : match.awayTeamId;
};

/**
 * Checks if a cup competition is international (Champions League, Europa League, Libertadores, Sudamericana)
 */
export const isInternationalCompetition = (cupId?: string): boolean => {
    if (!cupId) return false;
    return ['champions_league', 'europa_league', 'copa_libertadores', 'copa_sudamericana', 'recopa_sudamericana', 'uefa_super_cup', 'club_world_cup'].includes(cupId);
};

/**
 * Determines the winner of a two-legged tie using aggregate score and penalties in Leg 2.
 */
export const determineTwoLeggedTieWinner = (leg1: Match, leg2: Match): number | null => {
    if (!leg1.result || !leg2.result) return null;

    const teamAId = leg1.homeTeamId;
    const teamBId = leg1.awayTeamId;

    const teamAGoalsInLeg2 = leg2.homeTeamId === teamAId ? leg2.result.homeScore : leg2.result.awayScore;
    const teamBGoalsInLeg2 = leg2.homeTeamId === teamBId ? leg2.result.homeScore : leg2.result.awayScore;

    const teamAGoals = leg1.result.homeScore + teamAGoalsInLeg2;
    const teamBGoals = leg1.result.awayScore + teamBGoalsInLeg2;

    leg2.aggregateScore = {
        home: leg2.homeTeamId === teamBId ? teamBGoals : teamAGoals,
        away: leg2.homeTeamId === teamBId ? teamAGoals : teamBGoals
    };

    if (teamAGoals > teamBGoals) return teamAId;
    if (teamBGoals > teamAGoals) return teamBId;

    // Aggregate is tied! Check penalty shootout from leg 2
    const pens = leg2.penalties || leg2.result.penalties;
    if (pens && pens.home !== pens.away) {
        return pens.home > pens.away ? leg2.homeTeamId : leg2.awayTeamId;
    }

    // Deterministic tiebreak fallback
    const seed = (teamAId * 31 + teamBId * 17 + (leg2.week || 1)) % 100;
    return seed >= 50 ? teamAId : teamBId;
};

/**
 * Single source of truth for resolving any cup's official champion,
 * supporting both single-leg finals and two-legged finals (e.g. Recopa Sudamericana).
 */
export const resolveOfficialCupWinner = (cup?: CupCompetition | null): number | null => {
    if (!cup) return null;
    if (cup.winnerId) return cup.winnerId;

    if (cup.rounds && cup.rounds.length > 0) {
        const lastRound = cup.rounds[cup.rounds.length - 1];
        if (lastRound.fixtures?.length === 1) {
            const leg1 = lastRound.fixtures[0];
            const leg2 = lastRound.secondLegFixtures?.[0];
            if (leg2 && leg1?.result && leg2?.result) {
                return determineTwoLeggedTieWinner(leg1, leg2);
            }
            if (leg1?.result) {
                return determineCupWinner(leg1);
            }
        }
    }

    const histWinner = cup.statistics?.championsHistory?.[0];
    if (histWinner?.winnerId) return histWinner.winnerId;
    return null;
};

/**
 * Advances international cups (Champions League, Europa League, Libertadores) across Swiss/Group/Knockout phases.
 */
export const progressInternationalCup = (
    cup: CupCompetition, 
    allTeams: Team[], 
    nextWeek: number,
    recentMatches?: Match[],
    season?: number
): CupCompetition & { newFixtures?: Match[] } => {
    if (cup.phase === 'swiss') {
        const fixtures = cup.swissFixtures || [];
        if (recentMatches && recentMatches.length > 0) {
            fixtures.forEach(f => {
                if (f.result === undefined) {
                    const played = recentMatches.find(m =>
                        ((f.id && m.id && f.id === m.id) ||
                        (m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId && m.competition === f.competition && m.week === f.week)) &&
                        m.result !== undefined
                    );
                    if (played) {
                        f.result = played.result;
                        f.penalties = played.penalties;
                    }
                }
            });
        }
        const allPlayed = fixtures.length > 0 && fixtures.every(f => f.result !== undefined);
        if (!allPlayed) return cup;

        // Recalculate Swiss table from fixtures to guarantee absolute precision
        const tableMap = new Map<number, EuropeanTableRow>();
        (cup.swissTable || []).forEach(r => {
            tableMap.set(r.teamId, {
                ...r,
                played: 0, won: 0, drawn: 0, lost: 0,
                goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0
            });
        });

        fixtures.forEach(f => {
            if (f.result) {
                const h = tableMap.get(f.homeTeamId);
                const a = tableMap.get(f.awayTeamId);
                if (h && a) {
                    h.played++; a.played++;
                    h.goalsFor += f.result.homeScore; a.goalsFor += f.result.awayScore;
                    h.goalsAgainst += f.result.awayScore; a.goalsAgainst += f.result.homeScore;
                    h.goalDifference = h.goalsFor - h.goalsAgainst;
                    a.goalDifference = a.goalsFor - a.goalsAgainst;
                    if (f.result.homeScore > f.result.awayScore) { h.won++; h.points += 3; a.lost++; }
                    else if (f.result.awayScore > f.result.homeScore) { a.won++; a.points += 3; h.lost++; }
                    else { h.drawn++; h.points += 1; a.drawn++; a.points += 1; }
                }
            }
        });

        // Official UEFA Swiss League Tiebreakers:
        // 1. Points
        // 2. Goal Difference
        // 3. Goals For
        // 4. Won Matches
        // 5. Stable ID fallback
        const sortedTable = Array.from(tableMap.values()).sort((a, b) => {
            if (b.points !== a.points) return b.points - a.points;
            if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
            if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
            if (b.won !== a.won) return b.won - a.won;
            return a.teamId - b.teamId;
        });
        sortedTable.forEach((r, idx) => { r.position = idx + 1; });

        // Official UEFA Knockout Allocation:
        // Positions 1-8: Direct to Round of 16 (Cabezas de Serie directas)
        const top8Ids = sortedTable.slice(0, 8).map(r => r.teamId);

        // Positions 9-24 (16 teams): Playoff Round (Playoffs 16vos)
        // 9-16: Seeded playoff teams
        // 17-24: Unseeded playoff teams
        const seededPlayoffIds = sortedTable.slice(8, 16).map(r => r.teamId);
        const unseededPlayoffIds = sortedTable.slice(16, 24).map(r => r.teamId);

        const compType: Match['competition'] = cup.id === 'champions_league' ? 'Champions_League' : 'Europa_League';
        const playoffFixtures: Match[] = [];
        const secondLegFixtures: Match[] = [];

        // Pair 9-16 with 17-24 (Unseeded at home in 1st leg, Seeded at home in 2nd leg)
        for (let i = 0; i < 8; i++) {
            const homeTeamId = unseededPlayoffIds[7 - i] ?? unseededPlayoffIds[i];
            const awayTeamId = seededPlayoffIds[i];
            playoffFixtures.push({
                week: nextWeek,
                homeTeamId,
                awayTeamId,
                competition: compType,
                isCupMatch: true,
                isMidweek: true,
                leg: 1
            });
            secondLegFixtures.push({
                week: nextWeek + 2,
                homeTeamId: awayTeamId,
                awayTeamId: homeTeamId,
                competition: compType,
                isCupMatch: true,
                isMidweek: true,
                leg: 2
            });
        }

        return {
            ...cup,
            phase: 'knockout',
            swissTable: sortedTable,
            seededTeamIds: top8Ids,
            rounds: [{ 
                name: 'Playoffs 16vos', 
                fixtures: playoffFixtures, 
                secondLegFixtures, 
                completed: false 
            }],
            currentRoundIndex: 0,
            newFixtures: [...playoffFixtures, ...secondLegFixtures]
        };
    }

    if (cup.phase === 'groups') {
        const groups = cup.groups || [];
        if (recentMatches && recentMatches.length > 0) {
            groups.forEach(g => {
                g.fixtures = g.fixtures.map(f => {
                    if (f.result !== undefined) return f;
                    const played = recentMatches.find(m =>
                        ((f.id && m.id && f.id === m.id) ||
                        (m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId && m.competition === f.competition && m.week === f.week)) &&
                        m.result !== undefined
                    );
                    return played ? { ...f, result: played.result, penalties: played.penalties } : f;
                });
            });
        }
        const allPlayed = groups.length === 8 && groups.every(g => g.fixtures.length > 0 && g.fixtures.every(f => f.result !== undefined));
        if (!allPlayed) return cup;

        const firsts: Team[] = [];
        const seconds: Team[] = [];
        const isClubWorldCup = cup.id === 'club_world_cup';
        const aggregatedFairPlay: Record<number, number> = { ...(cup.fairPlayByTeamId || {}) };

        groups.forEach(group => {
            // Recalculate table from completed fixtures to ensure exact accuracy
            const tableMap = new Map<number, LeagueTableRow>();
            group.table.forEach((r: LeagueTableRow) => {
                tableMap.set(r.teamId, { ...r, points: 0, goalDifference: 0, goalsFor: 0, goalsAgainst: 0, played: 0, won: 0, drawn: 0, lost: 0, form: [] });
            });
            group.fixtures.forEach((f: Match) => {
                if (f.result) {
                    const h = tableMap.get(f.homeTeamId);
                    const a = tableMap.get(f.awayTeamId);
                    if (h && a) {
                        h.played++; a.played++;
                        h.goalsFor += f.result.homeScore; a.goalsFor += f.result.awayScore;
                        h.goalsAgainst += f.result.awayScore; a.goalsAgainst += f.result.homeScore;
                        h.goalDifference = h.goalsFor - h.goalsAgainst;
                        a.goalDifference = a.goalsFor - a.goalsAgainst;
                        if (f.result.homeScore > f.result.awayScore) { h.won++; h.points += 3; a.lost++; }
                        else if (f.result.awayScore > f.result.homeScore) { a.won++; a.points += 3; h.lost++; }
                        else { h.drawn++; h.points += 1; a.drawn++; a.points += 1; }
                    }
                }
            });
            group.table = Array.from(tableMap.values());

            let sortedTable: LeagueTableRow[];
            if (isClubWorldCup) {
                const groupFp = computeFairPlayByTeamId(group.fixtures, cup.fairPlayByTeamId);
                Object.assign(aggregatedFairPlay, groupFp);
                sortedTable = sortClubWorldCupGroupTable(group.table, group.fixtures, groupFp);
                group.table = sortedTable;
            } else if (cup.id === 'copa_libertadores') {
                sortedTable = sortLibertadoresGroupTable(group.table, allTeams);
                group.table = sortedTable;
            } else if (cup.id === 'copa_sudamericana') {
                sortedTable = sortSudamericanaGroupTable(group.table, allTeams);
                group.table = sortedTable;
            } else {
                sortedTable = [...group.table].sort((a, b) => {
                    if (b.points !== a.points) return b.points - a.points;
                    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
                    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
                    return a.teamId - b.teamId;
                });
                group.table = sortedTable;
            }
            const team1 = allTeams.find(t => t.id === sortedTable[0]?.teamId);
            const team2 = allTeams.find(t => t.id === sortedTable[1]?.teamId);
            if (team1) firsts.push(team1);
            if (team2) seconds.push(team2);
        });

        const shuffledFirsts = [...firsts].sort(() => 0.5 - Math.random());
        const shuffledSeconds = [...seconds].sort(() => 0.5 - Math.random());
        const fixturesWithWeek: Match[] = [];
        const secondLegFixtures: Match[] = [];
        const matchCount = Math.min(shuffledFirsts.length, shuffledSeconds.length);
        const compType: Match['competition'] = isClubWorldCup
            ? 'Club_World_Cup'
            : cup.id === 'copa_sudamericana'
                ? 'Copa_Sudamericana'
                : 'Copa_Libertadores';

        if (isClubWorldCup) {
            // Official FIFA Club World Cup Knockout Bracket Mapping:
            // Side 1 (Left Half -> SF1):  [0] 1A vs 2B, [1] 1C vs 2D, [2] 1E vs 2F, [3] 1G vs 2H
            // Side 2 (Right Half -> SF2): [4] 1B vs 2A, [5] 1D vs 2C, [6] 1F vs 2E, [7] 1H vs 2G
            // Ensures 1st & 2nd of the same group can ONLY meet again in the Final.
            const FIFA_OCTAVOS_ORDER: Array<[number, number, string]> = [
                [0, 1, 'Octavos · 1ºA vs 2ºB'],
                [2, 3, 'Octavos · 1ºC vs 2ºD'],
                [4, 5, 'Octavos · 1ºE vs 2ºF'],
                [6, 7, 'Octavos · 1ºG vs 2ºH'],
                [1, 0, 'Octavos · 1ºB vs 2ºA'],
                [3, 2, 'Octavos · 1ºD vs 2ºC'],
                [5, 4, 'Octavos · 1ºF vs 2ºE'],
                [7, 6, 'Octavos · 1ºH vs 2ºG'],
            ];

            for (const [fIdx, sIdx, stageLabel] of FIFA_OCTAVOS_ORDER) {
                const firstTeam = firsts[fIdx];
                const secondTeam = seconds[sIdx];
                if (!firstTeam || !secondTeam) continue;
                fixturesWithWeek.push({
                    week: nextWeek,
                    homeTeamId: firstTeam.id,
                    awayTeamId: secondTeam.id,
                    competition: compType,
                    isCupMatch: true,
                    isMidweek: true,
                    stageName: stageLabel,
                });
            }
        } else {
            for (let i = 0; i < matchCount; i++) {
                const firstTeam = shuffledFirsts[i];
                const secondTeam = shuffledSeconds[i];
                if (!firstTeam || !secondTeam) continue;
                fixturesWithWeek.push({
                    week: nextWeek,
                    homeTeamId: secondTeam.id, // 2nd place plays home first
                    awayTeamId: firstTeam.id,  // 1st place plays away first
                    competition: compType,
                    isCupMatch: true,
                    isMidweek: true,
                    leg: 1
                });
                secondLegFixtures.push({
                    week: nextWeek + 2,
                    homeTeamId: firstTeam.id,  // 1st place plays return leg at home
                    awayTeamId: secondTeam.id,
                    competition: compType,
                    isCupMatch: true,
                    isMidweek: true,
                    leg: 2
                });
            }
        }

        let seedRankByTeamId: Record<number, number> | undefined;
        if (!isClubWorldCup && (cup.id === 'copa_libertadores' || cup.id === 'copa_sudamericana')) {
            const rankMap: Record<number, number> = {};
            const rowById = new Map<number, LeagueTableRow>();
            groups.forEach(g => g.table.forEach(r => rowById.set(r.teamId, r)));
            const sortByGroupPerf = (list: Team[]) =>
                [...list].sort((a, b) => {
                    const ra = rowById.get(a.id);
                    const rb = rowById.get(b.id);
                    if (!ra || !rb) return 0;
                    if (rb.points !== ra.points) return rb.points - ra.points;
                    if (rb.goalDifference !== ra.goalDifference) return rb.goalDifference - ra.goalDifference;
                    return rb.goalsFor - ra.goalsFor;
                });
            sortByGroupPerf(firsts).forEach((t, idx) => { rankMap[t.id] = idx + 1; });
            sortByGroupPerf(seconds).forEach((t, idx) => { rankMap[t.id] = idx + 9; });
            seedRankByTeamId = rankMap;
        }

        return {
            ...cup,
            phase: 'knockout',
            ...(isClubWorldCup ? { fairPlayByTeamId: aggregatedFairPlay } : {}),
            ...(seedRankByTeamId ? { seedRankByTeamId } : {}),
            rounds: [{ 
                name: 'Round of 16', 
                fixtures: fixturesWithWeek, 
                secondLegFixtures: secondLegFixtures.length > 0 ? secondLegFixtures : undefined, 
                completed: false 
            }],
            currentRoundIndex: 0,
            newFixtures: [...fixturesWithWeek, ...secondLegFixtures]
        };
    }

    if (cup.phase === 'knockout') {
        const updated = advanceCupRound(cup, allTeams, nextWeek, recentMatches, season);
        const currentRound = updated.rounds[updated.currentRoundIndex];
        const newFixtures = (updated.currentRoundIndex > cup.currentRoundIndex) 
            ? [...currentRound.fixtures, ...(currentRound.secondLegFixtures || [])] 
            : undefined;
        return {
            ...updated,
            newFixtures
        };
    }

    return cup;
};

/**
 * Advances a knockout cup to the next round, crowns a champion upon final completion.
 */
export const advanceCupRound = (
    cup: CupCompetition, 
    allTeams: Team[], 
    nextWeek: number,
    recentMatches?: Match[],
    season?: number
): CupCompetition => {
    if (!cup || !cup.rounds || cup.rounds.length === 0) return cup;

    const currentRound = cup.rounds[cup.currentRoundIndex];
    if (!currentRound) return cup;
    
    if (recentMatches && recentMatches.length > 0) {
        currentRound.fixtures = currentRound.fixtures.map(f => {
            if (f.result !== undefined) return f;
            const played = recentMatches.find(m => 
                ((f.id && m.id === f.id) ||
                (m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId && m.competition === f.competition && (m.week === f.week || (!m.week && !f.week)))) &&
                m.result !== undefined
            );
            return played ? { ...f, result: played.result, penalties: played.penalties || played.result?.penalties } : f;
        });

        if (currentRound.secondLegFixtures) {
            currentRound.secondLegFixtures = currentRound.secondLegFixtures.map(f => {
                if (f.result !== undefined) return f;
                const played = recentMatches.find(m => 
                    ((f.id && m.id === f.id) ||
                    (m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId && m.competition === f.competition && (m.week === f.week || (!m.week && !f.week)))) &&
                    m.result !== undefined
                );
                return played ? { ...f, result: played.result, penalties: played.penalties || played.result?.penalties } : f;
            });
        }
    }

    const allFirstLegsPlayed = currentRound.fixtures.every(m => m.result !== undefined);
    const allSecondLegsPlayed = !currentRound.secondLegFixtures || currentRound.secondLegFixtures.every(m => m.result !== undefined);

    // If either leg is still incomplete, the round is still in progress
    if (!allFirstLegsPlayed || !allSecondLegsPlayed) {
        return cup;
    }
    
    const winners: number[] = [];
    if (currentRound.secondLegFixtures && currentRound.secondLegFixtures.length > 0) {
        currentRound.fixtures.forEach((leg1, idx) => {
            const leg2 = currentRound.secondLegFixtures![idx];
            if (leg2) {
                const winnerId = determineTwoLeggedTieWinner(leg1, leg2);
                if (winnerId !== null) winners.push(winnerId);
            } else {
                const winnerId = determineCupWinner(leg1);
                if (winnerId !== null) winners.push(winnerId);
            }
        });
    } else {
        currentRound.fixtures.forEach(match => {
            const winnerId = determineCupWinner(match);
            if (winnerId !== null) {
                winners.push(winnerId);
            }
        });
    }

    if (winners.length === 1 && (currentRound.fixtures.length === 1 || currentRound.name.toLowerCase().includes('final'))) {
        const winnerTeam = resolveAnyCupTeam(winners[0], allTeams);
        const recordSeason = season ?? new Date().getFullYear();
        const updatedStatistics = {
            ...cup.statistics,
            championsHistory: [
                {
                    season: recordSeason,
                    winnerId: winners[0],
                    winnerName: winnerTeam?.name || 'Unknown'
                },
                ...(cup.statistics?.championsHistory || [])
            ].slice(0, 10)
        };

        return {
            ...cup,
            winnerId: winners[0],
            phase: 'finished',
            statistics: updatedStatistics,
            rounds: cup.rounds.map((r, idx) =>
                idx === cup.currentRoundIndex ? { ...r, completed: true } : r
            )
        };
    }

    let competitionType: Match['competition'] = 'FA_Cup';
    if (cup.id === 'carabao_cup') competitionType = 'Carabao_Cup';
    if (cup.id === 'copa_del_rey') competitionType = 'Copa_del_Rey';
    if (cup.id === 'dfb_pokal') competitionType = 'DFB_Pokal';
    if (cup.id === 'coppa_italia') competitionType = 'Coppa_Italia';
    if (cup.id === 'coupe_de_france') competitionType = 'Coupe_de_France';
    if (cup.id === 'supercopa_espana') competitionType = 'Supercopa_Espana';
    if (cup.id === 'supercoppa_italiana') competitionType = 'Supercoppa_Italiana';
    if (cup.id === 'copa_do_brasil') competitionType = 'Copa_do_Brasil';
    if (cup.id === 'supercopa_do_brasil') competitionType = 'Supercopa_do_Brasil';
    if (cup.id === 'copa_colombia') competitionType = 'Copa_Colombia';
    if (cup.id === 'superliga_colombia') competitionType = 'Superliga_Colombia';
    if (cup.id === 'copa_chile') competitionType = 'Copa_Chile';
    if (cup.id === 'supercopa_chile') competitionType = 'Supercopa_Chile';
    if (cup.id === 'taca_de_portugal') competitionType = 'Taca_de_Portugal';
    if (cup.id === 'supertaca_portugal') competitionType = 'Supertaca_Portugal';
    if (cup.id === 'knvb_beker') competitionType = 'KNVB_Beker';
    if (cup.id === 'johan_cruyff_shield') competitionType = 'Johan_Cruyff_Shield';
    if (cup.id === 'copa_paraguay') competitionType = 'Copa_Paraguay';
    if (cup.id === 'supercopa_paraguay') competitionType = 'Supercopa_Paraguay';
    if (cup.id === 'copa_uruguay') competitionType = 'Copa_Uruguay';
    if (cup.id === 'supercopa_uruguay') competitionType = 'Supercopa_Uruguay';
    if (cup.id === 'copa_ecuador') competitionType = 'Copa_Ecuador';
    if (cup.id === 'supercopa_ecuador') competitionType = 'Supercopa_Ecuador';
    if (cup.id === 'us_open_cup') competitionType = 'US_Open_Cup';
    if (cup.id === 'mls_cup_playoffs') competitionType = 'MLS_Cup_Playoffs';
    if (cup.id === 'liguilla_liga_mx') competitionType = 'Liguilla_Liga_MX';
    if (cup.id === 'campeon_de_campeones') competitionType = 'Campeon_de_Campeones';
    if (cup.id === 'championship_playoffs') competitionType = 'Championship_Playoffs';
    if (cup.id === 'segunda_esp_playoffs') competitionType = 'Segunda_Esp_Playoffs';
    if (cup.id === 'serie_b_ita_playoffs') competitionType = 'Serie_B_Ita_Playoffs';
    if (cup.id === 'uruguay_playoffs') competitionType = 'Uruguay_Playoffs';
    if (cup.id === 'bundesliga_relegation_playoff') competitionType = 'Bundesliga_Relegation_Playoff';
    if (cup.id === 'eredivisie_relegation_playoff') competitionType = 'Eredivisie_Relegation_Playoff';
    if (cup.id === 'primeira_liga_relegation_playoff') competitionType = 'Primeira_Liga_Relegation_Playoff';
    if (cup.id === 'copa_argentina') competitionType = 'Copa_Argentina';
    if (cup.id === 'copa_mx') competitionType = 'Copa_MX';
    if (cup.id === 'apertura_playoffs') competitionType = 'Playoffs_Apertura';
    if (cup.id === 'clausura_playoffs') competitionType = 'Playoffs_Clausura';
    if (cup.id === 'nacional_reducido') competitionType = 'Nacional_Reducido';
    if (cup.id === 'champions_league') competitionType = 'Champions_League';
    if (cup.id === 'europa_league') competitionType = 'Europa_League';
    if (cup.id === 'copa_libertadores') competitionType = 'Copa_Libertadores';
    if (cup.id === 'copa_sudamericana') competitionType = 'Copa_Sudamericana';
    if (cup.id === 'recopa_sudamericana') competitionType = 'Recopa_Sudamericana';
    if (cup.id === 'copa_intercontinental') competitionType = 'Copa_Intercontinental';
    if (cup.id === 'club_world_cup') competitionType = 'Club_World_Cup';

    const isMidweekCompetition = 
        competitionType !== 'Playoffs_Apertura' &&
        competitionType !== 'Playoffs_Clausura' &&
        competitionType !== 'Nacional_Primer_Ascenso' &&
        competitionType !== 'Nacional_Reducido' &&
        competitionType !== 'MLS_Cup_Playoffs' &&
        competitionType !== 'Liguilla_Liga_MX' &&
        competitionType !== 'Championship_Playoffs' &&
        competitionType !== 'Segunda_Esp_Playoffs' &&
        competitionType !== 'Serie_B_Ita_Playoffs' &&
        competitionType !== 'Uruguay_Playoffs' &&
        competitionType !== 'Bundesliga_Relegation_Playoff' &&
        competitionType !== 'Eredivisie_Relegation_Playoff' &&
        competitionType !== 'Primeira_Liga_Relegation_Playoff';

    const isInternational = isInternationalCompetition(cup.id);

    // Official UEFA Format: When Playoffs (16vos) finish, the 8 winners meet the 8 direct seeded teams in Octavos de Final
    if (cup.seededTeamIds && cup.seededTeamIds.length === 8 && winners.length === 8) {
        const seededTeams = cup.seededTeamIds.map(id => allTeams.find(t => t.id === id)!).filter(Boolean);
        const playoffWinnerTeams = winners.map(id => allTeams.find(t => t.id === id)!).filter(Boolean);

        const octavosFixtures: Match[] = [];
        const octavosSecondLeg: Match[] = [];

        for (let i = 0; i < 8; i++) {
            const homeTeamId = playoffWinnerTeams[i]?.id ?? playoffWinnerTeams[0].id;
            const awayTeamId = seededTeams[7 - i]?.id ?? seededTeams[i].id;
            octavosFixtures.push({
                week: nextWeek,
                homeTeamId,
                awayTeamId,
                competition: competitionType,
                isCupMatch: true,
                isMidweek: isMidweekCompetition,
                leg: 1
            });
            octavosSecondLeg.push({
                week: nextWeek + 2,
                homeTeamId: awayTeamId,
                awayTeamId: homeTeamId,
                competition: competitionType,
                isCupMatch: true,
                isMidweek: isMidweekCompetition,
                leg: 2
            });
        }

        const updatedRounds = [
            ...cup.rounds.map((r, idx) =>
                idx === cup.currentRoundIndex ? { ...r, completed: true } : r
            ),
            {
                name: 'Round of 16',
                fixtures: octavosFixtures,
                secondLegFixtures: octavosSecondLeg,
                completed: false
            }
        ];

        return {
            ...cup,
            seededTeamIds: undefined,
            rounds: updatedRounds,
            currentRoundIndex: cup.currentRoundIndex + 1
        };
    }

    const winnerTeams = winners.map(id => allTeams.find(t => t.id === id)!).filter(Boolean);
    const nextRoundName = getNextRoundName(winners.length);
    const isFinalRound = winners.length === 2;
    const drawMode = getCupDrawMode(cup.id);
    const twoLeggedNext = isTwoLeggedRound(cup.id, nextRoundName, winnerTeams.length);
    const seedRanks = cup.seedRankByTeamId;

    let orderedTeams = winnerTeams;
    if (!isFinalRound && winnerTeams.length >= 4 && shouldRedrawCupRound(cup.id, cup.currentRoundIndex)) {
        if (drawMode === 'points_reseed' && seedRanks) {
            // Primera Nacional Reducido: re-seed by general table points (1st vs last, 2nd vs second-last)
            const seeded = [...winnerTeams].sort((a, b) => (seedRanks[a.id] ?? 999) - (seedRanks[b.id] ?? 999));
            orderedTeams = [];
            let l = 0;
            let r = seeded.length - 1;
            while (l < r) {
                orderedTeams.push(seeded[l], seeded[r]);
                l++;
                r--;
            }
            if (l === r) orderedTeams.push(seeded[l]);
        } else {
            // Open/directed re-draw (FA Cup, Carabao Cup, Copa del Rey, DFB-Pokal)
            const ranked = [...winnerTeams].sort((a, b) => getTeamHierarchyScore(b) - getTeamHierarchyScore(a));
            const half = Math.floor(ranked.length / 2);
            const pot1 = ranked.slice(0, half).sort(() => 0.5 - Math.random());
            const pot2 = ranked.slice(half).sort(() => 0.5 - Math.random());
            orderedTeams = [];
            for (let i = 0; i < half; i++) {
                const t1 = pot1[i];
                const t2 = pot2[i];
                if (!t1 || !t2) continue;
                if (drawMode === 'second_div_home_redraw' && !twoLeggedNext) {
                    const t1Second = SECOND_DIV_LEAGUES.has(t1.leagueId as string);
                    const t2Second = SECOND_DIV_LEAGUES.has(t2.leagueId as string);
                    if (t1Second !== t2Second) {
                        orderedTeams.push(t2Second ? t2 : t1, t2Second ? t1 : t2);
                        continue;
                    }
                }
                const flipHome = Math.random() < 0.5;
                orderedTeams.push(flipHome ? t2 : t1, flipHome ? t1 : t2);
            }
            if (orderedTeams.length < winnerTeams.length) {
                const used = new Set(orderedTeams.map(t => t.id));
                orderedTeams.push(...winnerTeams.filter(t => !used.has(t.id)));
            }
        }
    }

    const nextRoundFixtures: Match[] = [];
    const nextRoundSecondLeg: Match[] = [];

    for (let i = 0; i < orderedTeams.length; i += 2) {
        if (i + 1 < orderedTeams.length) {
            let teamA = orderedTeams[i];
            let teamB = orderedTeams[i + 1];

            // Fixed-bracket home advantage by zone/group seed rank (LPF Playoffs & CONMEBOL)
            if (seedRanks && !isFinalRound && (cup.id === 'apertura_playoffs' || cup.id === 'clausura_playoffs' || cup.id === 'copa_libertadores' || cup.id === 'copa_sudamericana')) {
                const rankA = seedRanks[teamA.id] ?? 999;
                const rankB = seedRanks[teamB.id] ?? 999;
                if (cup.id === 'apertura_playoffs' || cup.id === 'clausura_playoffs') {
                    // Single leg: better zone seed plays at home
                    if (rankB < rankA) [teamA, teamB] = [teamB, teamA];
                } else {
                    // Two-legged CONMEBOL: worse seed hosts Leg 1, better seed hosts Leg 2
                    if (rankA < rankB) [teamA, teamB] = [teamB, teamA];
                }
            }

            if (twoLeggedNext) {
                nextRoundFixtures.push({
                    week: nextWeek,
                    homeTeamId: teamA.id,
                    awayTeamId: teamB.id,
                    competition: competitionType,
                    isCupMatch: true,
                    isMidweek: isMidweekCompetition,
                    leg: 1
                });
                nextRoundSecondLeg.push({
                    week: nextWeek + 2,
                    homeTeamId: teamB.id,
                    awayTeamId: teamA.id,
                    competition: competitionType,
                    isCupMatch: true,
                    isMidweek: isMidweekCompetition,
                    leg: 2
                });
            } else {
                // Single match (Final or single-leg knockout round)
                nextRoundFixtures.push({
                    week: nextWeek,
                    homeTeamId: teamA.id,
                    awayTeamId: teamB.id,
                    competition: competitionType,
                    isCupMatch: true,
                    isMidweek: isMidweekCompetition
                });
            }
        }
    }

    const updatedRounds = [
        ...cup.rounds.map((r, idx) =>
            idx === cup.currentRoundIndex ? { ...r, completed: true } : r
        ),
        {
            name: nextRoundName,
            fixtures: nextRoundFixtures,
            secondLegFixtures: nextRoundSecondLeg.length > 0 ? nextRoundSecondLeg : undefined,
            completed: false
        }
    ];

    return {
        ...cup,
        rounds: updatedRounds,
        currentRoundIndex: cup.currentRoundIndex + 1
    };
};

/**
 * Checks if both Champions League and Copa Libertadores are crowned to schedule the Intercontinental Final.
 */
export const checkAndScheduleIntercontinental = (gameState: { cups: Record<string, CupCompetition>, allTeams: Team[] }, nextWeek: number): CupCompetition | null => {
    const { championsLeague, copaLibertadores, copaIntercontinental } = gameState.cups;

    if (championsLeague?.winnerId && copaLibertadores?.winnerId && (!copaIntercontinental?.rounds || copaIntercontinental.rounds.length === 0)) {
        const clWinner = gameState.allTeams?.find(t => t.id === championsLeague.winnerId);
        const libWinner = gameState.allTeams?.find(t => t.id === copaLibertadores.winnerId);

        if (!clWinner || !libWinner) return null;

        const finalFixture: Match = {
            week: nextWeek + 2,
            homeTeamId: clWinner.id,
            awayTeamId: libWinner.id,
            competition: 'Copa_Intercontinental',
            isCupMatch: true,
            isMidweek: true
        };

        return {
            ...copaIntercontinental,
            rounds: [{
                name: 'Final Intercontinental',
                fixtures: [finalFixture],
                completed: false
            }],
            currentRoundIndex: 0
        };
    }

    return null;
};

/**
 * Resolves an unplayed cup match deterministically based on team ratings and form,
 * ensuring cup matches never remain drawn and always determine a winner via penalties if tied.
 */
export const resolveUnplayedCupMatch = (match: Match, allTeams: Team[]): void => {
    if (match.result) return;

    const homeTeam = allTeams.find(t => t.id === match.homeTeamId);
    const awayTeam = allTeams.find(t => t.id === match.awayTeamId);
    if (homeTeam && awayTeam) {
        const isNeutral = isNeutralVenueMatch(match.competition, match.stageName);
        const skipExtraTime = !hasExtraTimeBeforePenalties(match.competition, match.stageName);
        const sim = simulateMacroMatch(homeTeam, awayTeam, undefined, undefined, true, undefined, {
            isNeutralVenue: isNeutral,
            skipExtraTime,
        });
        match.result = {
            homeScore: sim.homeScore,
            awayScore: sim.awayScore,
            ninetyMinScore: sim.ninetyMinScore,
            events: sim.events,
            scorers: sim.scorers,
            cardEvents: sim.cardEvents,
            fairPlayDelta: sim.fairPlayDelta,
        };
        if (sim.penalties) {
            match.penalties = sim.penalties;
        }
        return;
    }

    const getRating = (team?: Team): number => {
        if (!team) return 75;
        if ((team as any).rating) return (team as any).rating;
        if (team.squad && team.squad.length > 0) {
            return Math.round(team.squad.reduce((acc, p) => acc + p.rating, 0) / team.squad.length);
        }
        return 75;
    };
    const homeRating = getRating(homeTeam);
    const awayRating = getRating(awayTeam);
    const ratingDiff = (homeRating - awayRating) / 10;

    const homeExpected = Math.max(0.6, 1.6 + ratingDiff * 0.4);
    const awayExpected = Math.max(0.4, 1.2 - ratingDiff * 0.4);

    let homeScore = Math.floor(Math.random() * (homeExpected + 1.4));
    let awayScore = Math.floor(Math.random() * (awayExpected + 1.4));

    let penalties: { home: number; away: number } | undefined;
    if (homeScore === awayScore) {
        const homePenProb = Math.max(0.60, Math.min(0.84, 0.73 + ratingDiff * 0.02));
        const awayPenProb = Math.max(0.60, Math.min(0.84, 0.73 - ratingDiff * 0.02));
        penalties = simulateFifaPenaltyShootout(homePenProb, awayPenProb);
    }

    match.result = {
        homeScore,
        awayScore,
        events: [],
        scorers: []
    };
    if (penalties) {
        match.penalties = penalties;
    }
};

/**
 * Progresses an unfinished cup competition all the way to its grand final,
 * guaranteeing that every remaining round is played and a champion is crowned.
 */
export const finalizeSingleCupCompetition = (
    cup: CupCompetition,
    allTeams: Team[],
    season?: number
): CupCompetition => {
    if (!cup) return cup;
    if (cup.winnerId) return cup;
    if (cup.phase === 'qualifying') return cup;

    // 1. If in Swiss Phase, resolve unplayed fixtures and advance to knockout
    if (cup.phase === 'swiss') {
        cup.swissFixtures?.forEach(f => {
            if (!f.result) {
                resolveUnplayedCupMatch(f, allTeams);
            }
        });
        cup = progressInternationalCup(cup, allTeams, 22, cup.swissFixtures, season);
    }

    // 2. If in Group Stage, resolve unplayed fixtures and advance to knockout
    if (cup.phase === 'groups') {
        const allGroupFixtures: Match[] = [];
        cup.groups?.forEach(g => {
            g.fixtures?.forEach(f => {
                if (!f.result) {
                    resolveUnplayedCupMatch(f, allTeams);
                }
                allGroupFixtures.push(f);
            });
        });
        cup = progressInternationalCup(cup, allTeams, 20, allGroupFixtures, season);
    }

    // 3. Knockout Phase: play each round sequentially until the champion is crowned
    let maxSafetyRounds = 12;
    while (!cup.winnerId && maxSafetyRounds > 0) {
        maxSafetyRounds--;
        if (!cup.rounds || cup.rounds.length === 0) break;

        // Ensure currentRoundIndex points to a valid round
        if (cup.currentRoundIndex >= cup.rounds.length) {
            cup.currentRoundIndex = Math.max(0, cup.rounds.length - 1);
        }

        const currentRound = cup.rounds[cup.currentRoundIndex];
        if (!currentRound || !currentRound.fixtures || currentRound.fixtures.length === 0) {
            let foundValid = false;
            for (let r = cup.rounds.length - 1; r >= 0; r--) {
                if (cup.rounds[r]?.fixtures?.length > 0) {
                    cup.currentRoundIndex = r;
                    foundValid = true;
                    break;
                }
            }
            if (!foundValid) break;
        }

        const activeRound = cup.rounds[cup.currentRoundIndex];
        activeRound.fixtures.forEach(f => {
            if (!f.result) {
                resolveUnplayedCupMatch(f, allTeams);
            }
        });
        if (activeRound.secondLegFixtures) {
            activeRound.secondLegFixtures.forEach(f => {
                if (!f.result) {
                    resolveUnplayedCupMatch(f, allTeams);
                }
            });
        }

        // Official Sudamericana transition: Playoff Octavos winners meet the 8 group winners in Round of 16
        if (cup.id === 'copa_sudamericana' && activeRound.name === 'Playoff Octavos' && cup.groups?.length === 8) {
            const playoffWinners = activeRound.fixtures
                .map((f, idx) => {
                    const leg2 = activeRound.secondLegFixtures?.[idx];
                    const wId = leg2 ? determineTwoLeggedTieWinner(f, leg2) : determineCupWinner(f);
                    return wId ? allTeams.find(t => t.id === wId) : undefined;
                })
                .filter(Boolean) as Team[];
            const groupWinners = cup.groups
                .map(g => {
                    const sorted = sortSudamericanaGroupTable(g.table, allTeams);
                    const row = sorted[0];
                    return row ? allTeams.find(t => t.id === row.teamId) : undefined;
                })
                .filter(Boolean) as Team[];

            if (playoffWinners.length === 8 && groupWinners.length === 8) {
                const octavosFixtures = drawSudamericanaOctavos(groupWinners, playoffWinners, 24);
                octavosFixtures.forEach(f => { f.leg = 1; });
                const secondLegFixtures: Match[] = octavosFixtures.map(f => ({
                    week: 26,
                    homeTeamId: f.awayTeamId,
                    awayTeamId: f.homeTeamId,
                    competition: 'Copa_Sudamericana',
                    isCupMatch: true,
                    isMidweek: true,
                    leg: 2
                }));
                cup = {
                    ...cup,
                    rounds: [
                        ...cup.rounds.map((r, idx) => idx === cup.currentRoundIndex ? { ...r, completed: true } : r),
                        { name: 'Round of 16', fixtures: octavosFixtures, secondLegFixtures, completed: false }
                    ],
                    currentRoundIndex: cup.rounds.length
                };
                continue;
            }
        }

        const prevIndex = cup.currentRoundIndex;
        cup = advanceCupRound(cup, allTeams, 0, [...activeRound.fixtures, ...(activeRound.secondLegFixtures || [])], season);
        if (cup.winnerId) break;

        if (cup.currentRoundIndex === prevIndex && !cup.winnerId) {
            // Check if final was played in currentRound
            if (activeRound.fixtures.length === 1 && activeRound.fixtures[0].result) {
                let wId: number | null = null;
                if (activeRound.secondLegFixtures && activeRound.secondLegFixtures.length === 1 && activeRound.secondLegFixtures[0].result) {
                    wId = determineTwoLeggedTieWinner(activeRound.fixtures[0], activeRound.secondLegFixtures[0]);
                } else {
                    wId = determineCupWinner(activeRound.fixtures[0]);
                }
                if (wId) {
                    cup.winnerId = wId;
                    cup.phase = 'finished';
                    break;
                }
            }

            // Force progression if advanceCupRound did not automatically advance
            const roundWinners: number[] = [];
            activeRound.fixtures.forEach((f, idx) => {
                if (activeRound.secondLegFixtures && activeRound.secondLegFixtures[idx]) {
                    const w = determineTwoLeggedTieWinner(f, activeRound.secondLegFixtures[idx]);
                    if (w) roundWinners.push(w);
                } else {
                    const w = determineCupWinner(f);
                    if (w) roundWinners.push(w);
                }
            });

            if (roundWinners.length === 1) {
                cup.winnerId = roundWinners[0];
                cup.phase = 'finished';
                break;
            } else if (roundWinners.length > 1) {
                const nextFix: Match[] = [];
                for (let i = 0; i < roundWinners.length; i += 2) {
                    if (i + 1 < roundWinners.length) {
                        nextFix.push({
                            week: 0,
                            homeTeamId: roundWinners[i],
                            awayTeamId: roundWinners[i + 1],
                            competition: activeRound.fixtures[0]?.competition || (cup.id === 'copa_mx' ? 'Copa_MX' : 'FA_Cup'),
                            isCupMatch: true,
                            isMidweek: true
                        });
                    }
                }
                if (nextFix.length > 0) {
                    cup.rounds.push({
                        name: nextFix.length === 1 ? 'Final' : 'Next Round',
                        fixtures: nextFix,
                        completed: false
                    });
                    cup.currentRoundIndex = cup.rounds.length - 1;
                    continue;
                } else {
                    cup.winnerId = roundWinners[0];
                    cup.phase = 'finished';
                    break;
                }
            }
            break;
        }
    }

    // Absolute fallback: ensure a winner is 100% crowned so no tournament is ever left "En Disputa"
    if (!cup.winnerId) {
        let fallbackWinnerId: number | undefined;
        if (cup.rounds && cup.rounds.length > 0) {
            for (let r = cup.rounds.length - 1; r >= 0; r--) {
                const round = cup.rounds[r];
                if (round && round.fixtures && round.fixtures.length > 0) {
                    const firstFixture = round.fixtures[0];
                    const secondFixture = round.secondLegFixtures?.[0];
                    if (!firstFixture.result) resolveUnplayedCupMatch(firstFixture, allTeams);
                    if (secondFixture && !secondFixture.result) resolveUnplayedCupMatch(secondFixture, allTeams);
                    fallbackWinnerId = secondFixture
                        ? (determineTwoLeggedTieWinner(firstFixture, secondFixture) || firstFixture.homeTeamId)
                        : (determineCupWinner(firstFixture) || firstFixture.homeTeamId);
                    if (fallbackWinnerId) break;
                }
            }
        }
        if (!fallbackWinnerId) {
            const regionalTeams = getEligibleFallbackTeamsForCup(cup.id, allTeams);
            fallbackWinnerId = regionalTeams[0]?.id || allTeams[0]?.id || 1;
        }
        cup.winnerId = fallbackWinnerId;
        cup.phase = 'finished';
    }

    // Ensure winner is finalized and recorded in championsHistory
    if (cup.winnerId) {
        cup.phase = 'finished';
        const winningTeam = resolveAnyCupTeam(cup.winnerId, allTeams);
        if (winningTeam) {
            const currentYear = season ?? new Date().getFullYear();
            if (!cup.statistics) cup.statistics = { topScorers: [], championsHistory: [] };
            if (!cup.statistics.championsHistory) cup.statistics.championsHistory = [];
            const alreadyRecorded = cup.statistics.championsHistory.some(h => h.winnerId === cup.winnerId && h.season === currentYear);
            if (!alreadyRecorded) {
                cup.statistics.championsHistory.unshift({
                    season: currentYear,
                    winnerId: cup.winnerId,
                    winnerName: winningTeam.name
                });
            }
        }
    }

    return cup;
};

function getEligibleFallbackTeamsForCup(cupId: string | undefined, allTeams: Team[]): Team[] {
    const id = (cupId || '').toLowerCase();
    const by = (...lids: LeagueId[]) => allTeams.filter(t => lids.includes(t.leagueId as LeagueId));

    if (id === 'fa_cup' || id === 'carabao_cup') return by(LeagueId.PREMIER_LEAGUE, LeagueId.CHAMPIONSHIP);
    if (id === 'community_shield') return by(LeagueId.PREMIER_LEAGUE);
    if (id === 'championship_playoffs') return by(LeagueId.CHAMPIONSHIP);

    if (id === 'copa_del_rey') return by(LeagueId.LA_LIGA, LeagueId.SEGUNDA_DIVISION_ESP);
    if (id === 'supercopa_espana') return by(LeagueId.LA_LIGA);
    if (id === 'segunda_esp_playoffs') return by(LeagueId.SEGUNDA_DIVISION_ESP);

    if (id === 'dfb_pokal') return by(LeagueId.BUNDESLIGA, LeagueId.ZWEITE_BUNDESLIGA);
    if (id === 'dfl_supercup') return by(LeagueId.BUNDESLIGA);
    if (id === 'bundesliga_relegation_playoff') return by(LeagueId.BUNDESLIGA, LeagueId.ZWEITE_BUNDESLIGA);

    if (id === 'coppa_italia') return by(LeagueId.SERIE_A, LeagueId.SERIE_B_ITA);
    if (id === 'supercoppa_italiana') return by(LeagueId.SERIE_A);
    if (id === 'serie_b_ita_playoffs') return by(LeagueId.SERIE_B_ITA);

    if (id === 'coupe_de_france') return by(LeagueId.LIGUE_1, LeagueId.LIGUE_2);
    if (id === 'trophee_des_champions') return by(LeagueId.LIGUE_1);

    if (id === 'taca_de_portugal') return by(LeagueId.PRIMEIRA_LIGA, LeagueId.LIGA_PORTUGAL_2);
    if (id === 'supertaca_portugal') return by(LeagueId.PRIMEIRA_LIGA);
    if (id === 'primeira_liga_relegation_playoff') return by(LeagueId.PRIMEIRA_LIGA, LeagueId.LIGA_PORTUGAL_2);

    if (id === 'knvb_beker') return by(LeagueId.EREDIVISIE, LeagueId.EERSTEDIVISIE);
    if (id === 'johan_cruyff_shield') return by(LeagueId.EREDIVISIE);
    if (id === 'eredivisie_relegation_playoff') return by(LeagueId.EREDIVISIE, LeagueId.EERSTEDIVISIE);

    if (id === 'copa_argentina') return by(LeagueId.LIGA_ARGENTINA, LeagueId.PRIMERA_NACIONAL);
    if (id === 'apertura_playoffs' || id === 'clausura_playoffs' || id === 'trofeo_de_campeones' || id === 'supercopa_argentina' || id === 'supercopa_internacional') {
        return by(LeagueId.LIGA_ARGENTINA);
    }
    if (id === 'nacional_primer_ascenso' || id === 'nacional_reducido') return by(LeagueId.PRIMERA_NACIONAL);

    if (id === 'copa_do_brasil') return by(LeagueId.BRASILEIRAO, LeagueId.SERIE_B_BR);
    if (id === 'supercopa_do_brasil') return by(LeagueId.BRASILEIRAO);

    if (id === 'copa_colombia') return by(LeagueId.PRIMERA_A_COLOMBIA, LeagueId.PRIMERA_B_COLOMBIA);
    if (id === 'superliga_colombia') return by(LeagueId.PRIMERA_A_COLOMBIA);

    if (id === 'copa_chile') return by(LeagueId.PRIMERA_DIVISION_CHILE, LeagueId.PRIMERA_B_CHILE);
    if (id === 'supercopa_chile') return by(LeagueId.PRIMERA_DIVISION_CHILE);

    if (id === 'copa_paraguay') return by(LeagueId.COPA_DE_PRIMERA, LeagueId.DIVISION_INTERMEDIA_PAR);
    if (id === 'supercopa_paraguay') return by(LeagueId.COPA_DE_PRIMERA);

    if (id === 'copa_uruguay') return by(LeagueId.LIGA_URUGUAYA, LeagueId.SEGUNDA_DIVISION_URU);
    if (id === 'supercopa_uruguay') return by(LeagueId.LIGA_URUGUAYA);
    if (id === 'uruguay_playoffs') return by(LeagueId.SEGUNDA_DIVISION_URU);

    if (id === 'copa_ecuador') return by(LeagueId.LIGA_ECUADOR, LeagueId.SERIE_B_ECU);
    if (id === 'supercopa_ecuador') return by(LeagueId.LIGA_ECUADOR);

    if (id === 'us_open_cup' || id === 'mls_cup_playoffs') return by(LeagueId.MLS);

    if (id === 'copa_mx') return by(LeagueId.LIGA_MX, LeagueId.LIGA_EXPANSION_MX);
    if (id === 'liguilla_liga_mx' || id === 'campeon_de_campeones') return by(LeagueId.LIGA_MX);

    if (id === 'champions_league' || id === 'europa_league' || id === 'uefa_super_cup') {
        return by(LeagueId.PREMIER_LEAGUE, LeagueId.LA_LIGA, LeagueId.BUNDESLIGA, LeagueId.SERIE_A, LeagueId.LIGUE_1, LeagueId.PRIMEIRA_LIGA, LeagueId.EREDIVISIE);
    }
    if (id === 'copa_libertadores' || id === 'copa_sudamericana' || id === 'recopa_sudamericana') {
        return by(LeagueId.LIGA_ARGENTINA, LeagueId.BRASILEIRAO, LeagueId.PRIMERA_A_COLOMBIA, LeagueId.PRIMERA_DIVISION_CHILE, LeagueId.COPA_DE_PRIMERA, LeagueId.LIGA_URUGUAYA, LeagueId.LIGA_ECUADOR);
    }

    return allTeams;
}

/**
 * Ensures all competitions of the season are completely resolved, crowned, and archived,
 * guaranteeing that NO tournament is left in "En Disputa" at season end.
 */
export const finalizeSeasonCompetitions = (
    cups: Record<string, CupCompetition | undefined>,
    allTeams: Team[],
    schedule?: Match[],
    season?: number,
    leagueTables?: Partial<Record<LeagueId, LeagueTableRow[]>>
): void => {
    if (!cups) return;

    const getSortedLeagueTable = (lid: LeagueId): LeagueTableRow[] => {
        const raw = leagueTables?.[lid];
        if (raw && raw.length > 0) {
            return [...raw].sort((a, b) =>
                b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
            );
        }
        const divTeams = allTeams
            .filter(t => t.leagueId === lid)
            .sort((a, b) => (b.squadPower?.overall || 70) - (a.squadPower?.overall || 70) || (b.budget || 0) - (a.budget || 0));
        return divTeams.map((t, idx) => ({
            teamId: t.id,
            position: idx + 1,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            goalDifference: 0,
            points: Math.max(0, 80 - idx * 2),
            form: [],
            zone: t.zone
        }));
    };

    // Lazily initialize Apertura Playoffs if still empty at season end
    if (schedule && cups.aperturaPlayoffs && !cups.aperturaPlayoffs.winnerId && (!cups.aperturaPlayoffs.rounds || cups.aperturaPlayoffs.rounds.length === 0)) {
        const { zoneA, zoneB } = calculateTournamentStandings(schedule, 'Torneo_Apertura', allTeams);
        if (zoneA.length >= 8 && zoneB.length >= 8) {
            const octavosFixtures = generateArgentinePlayoffs(zoneA.slice(0, 8), zoneB.slice(0, 8), 'Playoffs_Apertura', 17);
            cups.aperturaPlayoffs = {
                ...cups.aperturaPlayoffs,
                id: 'apertura_playoffs',
                name: 'Playoffs Apertura',
                type: 'knockout',
                phase: 'knockout',
                rounds: [{ name: 'Round of 16', fixtures: octavosFixtures, completed: false }],
                currentRoundIndex: 0,
                statistics: { topScorers: [], championsHistory: cups.aperturaPlayoffs.statistics?.championsHistory || [] }
            };
        }
    }

    // Check if Clausura Playoffs need initialization from schedule
    if (schedule && (!cups.clausuraPlayoffs || !cups.clausuraPlayoffs.rounds || cups.clausuraPlayoffs.rounds.length === 0)) {
        const { zoneA, zoneB } = calculateTournamentStandings(schedule, 'Torneo_Clausura', allTeams);
        if (zoneA.length >= 8 && zoneB.length >= 8) {
            const octavosFixtures = generateArgentinePlayoffs(zoneA.slice(0, 8), zoneB.slice(0, 8), 'Playoffs_Clausura', 37);
            cups.clausuraPlayoffs = {
                id: 'clausura_playoffs',
                name: 'Playoffs Clausura',
                type: 'knockout',
                phase: 'knockout',
                rounds: [{ name: 'Round of 16', fixtures: octavosFixtures, completed: false }],
                currentRoundIndex: 0,
                statistics: { topScorers: [], championsHistory: cups.clausuraPlayoffs?.statistics?.championsHistory || [] }
            };
        }
    }

    // Lazily initialize Primera Nacional (1º Ascenso & Reducido) before single-cup fallback
    if (cups.nacionalPrimerAscenso || cups.nacionalReducido) {
        const pnTable = getSortedLeagueTable(LeagueId.PRIMERA_NACIONAL);
        const zoneATeams = pnTable.filter(r => (r.zone || allTeams.find(t => t.id === r.teamId)?.zone) === 'A')
            .map(r => allTeams.find(t => t.id === r.teamId)!).filter(Boolean);
        const zoneBTeams = pnTable.filter(r => (r.zone || allTeams.find(t => t.id === r.teamId)?.zone) === 'B')
            .map(r => allTeams.find(t => t.id === r.teamId)!).filter(Boolean);

        if (cups.nacionalPrimerAscenso && !cups.nacionalPrimerAscenso.winnerId && (!cups.nacionalPrimerAscenso.rounds || cups.nacionalPrimerAscenso.rounds.length === 0) && zoneATeams.length >= 1 && zoneBTeams.length >= 1) {
            const finalPrimerAscensoFixture = generateNacionalPrimerAscenso(zoneATeams[0], zoneBTeams[0], 35);
            cups.nacionalPrimerAscenso = {
                ...cups.nacionalPrimerAscenso,
                id: 'nacional_primer_ascenso',
                name: 'Final 1º Ascenso',
                type: 'knockout',
                phase: 'knockout',
                rounds: [{ name: 'Final', fixtures: [finalPrimerAscensoFixture], completed: false }],
                currentRoundIndex: 0,
                statistics: { topScorers: [], championsHistory: cups.nacionalPrimerAscenso.statistics?.championsHistory || [] }
            };
        }
        if (cups.nacionalPrimerAscenso && !cups.nacionalPrimerAscenso.winnerId && cups.nacionalPrimerAscenso.rounds?.length) {
            cups.nacionalPrimerAscenso = finalizeSingleCupCompetition(cups.nacionalPrimerAscenso, allTeams, season);
        }

        if (cups.nacionalReducido && !cups.nacionalReducido.winnerId) {
            const pnSeedRankByTeamId: Record<number, number> = {};
            pnTable.forEach((r, idx) => { pnSeedRankByTeamId[r.teamId] = idx + 1; });
            const primerAscensoMatch = cups.nacionalPrimerAscenso?.rounds?.[0]?.fixtures?.[0];
            const primerWinnerId = cups.nacionalPrimerAscenso?.winnerId;
            const loserId = primerAscensoMatch
                ? (primerWinnerId === primerAscensoMatch.homeTeamId ? primerAscensoMatch.awayTeamId : primerAscensoMatch.homeTeamId)
                : zoneBTeams[0]?.id;
            const loserTeam = allTeams.find(t => t.id === loserId) || zoneBTeams[0];

            if ((!cups.nacionalReducido.rounds || cups.nacionalReducido.rounds.length === 0) && zoneATeams.length >= 8 && zoneBTeams.length >= 8 && loserTeam) {
                const phase1Fixtures = generateNacionalReducidoPhase1(zoneATeams, zoneBTeams, 35);
                phase1Fixtures.forEach(f => { if (!f.result) resolveUnplayedCupMatch(f, allTeams); });
                const winnersPhase1 = phase1Fixtures.map(m => allTeams.find(t => t.id === determineCupWinner(m))!).filter(Boolean);
                const cuartosFixtures = generateNacionalReducidoCuartos(winnersPhase1, loserTeam, 36, pnSeedRankByTeamId);
                cups.nacionalReducido = {
                    ...cups.nacionalReducido,
                    id: 'nacional_reducido',
                    name: 'Torneo Reducido',
                    type: 'knockout',
                    phase: 'knockout',
                    rounds: [
                        { name: 'Round of 16', fixtures: phase1Fixtures, completed: true },
                        { name: 'Quarter-Final', fixtures: cuartosFixtures, completed: false }
                    ],
                    currentRoundIndex: 1,
                    seedRankByTeamId: pnSeedRankByTeamId,
                    statistics: { topScorers: [], championsHistory: cups.nacionalReducido.statistics?.championsHistory || [] }
                };
            } else if (cups.nacionalReducido.rounds?.length === 1 && loserTeam) {
                const p1 = cups.nacionalReducido.rounds[0];
                p1.fixtures.forEach(f => { if (!f.result) resolveUnplayedCupMatch(f, allTeams); });
                const winnersPhase1 = p1.fixtures.map(m => allTeams.find(t => t.id === determineCupWinner(m))!).filter(Boolean);
                const cuartosFixtures = generateNacionalReducidoCuartos(winnersPhase1, loserTeam, 36, cups.nacionalReducido.seedRankByTeamId || pnSeedRankByTeamId);
                cups.nacionalReducido = {
                    ...cups.nacionalReducido,
                    rounds: [
                        { ...p1, completed: true },
                        { name: 'Quarter-Final', fixtures: cuartosFixtures, completed: false }
                    ],
                    currentRoundIndex: 1,
                };
            }
        }
    }

    // Lazily initialize 4-team two-legged Semi-Final Promotion Playoffs
    const promoPlayoffSpecs: Array<{
        key: 'championshipPlayoffs' | 'segundaEspPlayoffs' | 'serieBItaPlayoffs' | 'uruguayPlayoffs';
        id: string;
        name: string;
        comp: Match['competition'];
        leagueId: LeagueId;
        triggerWeek: number;
    }> = [
        { key: 'championshipPlayoffs', id: 'championship_playoffs', name: 'Playoffs Championship', comp: 'Championship_Playoffs', leagueId: LeagueId.CHAMPIONSHIP, triggerWeek: 46 },
        { key: 'segundaEspPlayoffs', id: 'segunda_esp_playoffs', name: 'Playoffs Segunda División', comp: 'Segunda_Esp_Playoffs', leagueId: LeagueId.SEGUNDA_DIVISION_ESP, triggerWeek: 42 },
        { key: 'serieBItaPlayoffs', id: 'serie_b_ita_playoffs', name: 'Playoffs Serie B', comp: 'Serie_B_Ita_Playoffs', leagueId: LeagueId.SERIE_B_ITA, triggerWeek: 38 },
        { key: 'uruguayPlayoffs', id: 'uruguay_playoffs', name: 'Playoffs Segunda Uruguay', comp: 'Uruguay_Playoffs', leagueId: LeagueId.SEGUNDA_DIVISION_URU, triggerWeek: 26 },
    ];
    for (const spec of promoPlayoffSpecs) {
        const cupObj = cups[spec.key];
        if (cupObj && !cupObj.winnerId && (!cupObj.rounds || cupObj.rounds.length === 0)) {
            const table = getSortedLeagueTable(spec.leagueId);
            if (table.length >= 6) {
                const pos3 = table[2].teamId;
                const pos4 = table[3].teamId;
                const pos5 = table[4].teamId;
                const pos6 = table[5].teamId;
                cups[spec.key] = {
                    ...cupObj,
                    id: spec.id,
                    name: spec.name,
                    type: 'knockout',
                    phase: 'knockout',
                    rounds: [{
                        name: 'Semi-Finals',
                        fixtures: [
                            { week: spec.triggerWeek + 1, homeTeamId: pos6, awayTeamId: pos3, competition: spec.comp, isCupMatch: true, isMidweek: false },
                            { week: spec.triggerWeek + 1, homeTeamId: pos5, awayTeamId: pos4, competition: spec.comp, isCupMatch: true, isMidweek: false },
                        ],
                        secondLegFixtures: [
                            { week: spec.triggerWeek + 2, homeTeamId: pos3, awayTeamId: pos6, competition: spec.comp, isCupMatch: true, isMidweek: false },
                            { week: spec.triggerWeek + 2, homeTeamId: pos4, awayTeamId: pos5, competition: spec.comp, isCupMatch: true, isMidweek: false },
                        ],
                        completed: false
                    }],
                    currentRoundIndex: 0,
                    statistics: { topScorers: [], championsHistory: cupObj.statistics?.championsHistory || [] }
                };
            }
        }
    }

    // Lazily initialize 16th Div1 vs 3rd Div2 Relegation Playoffs
    const relPlayoffSpecs: Array<{
        key: 'bundesligaRelegationPlayoff' | 'eredivisieRelegationPlayoff' | 'primeiraLigaRelegationPlayoff';
        id: string;
        name: string;
        comp: Match['competition'];
        div1: LeagueId;
        div2: LeagueId;
        triggerWeek: number;
    }> = [
        { key: 'bundesligaRelegationPlayoff', id: 'bundesliga_relegation_playoff', name: 'Promoción Bundesliga', comp: 'Bundesliga_Relegation_Playoff', div1: LeagueId.BUNDESLIGA, div2: LeagueId.ZWEITE_BUNDESLIGA, triggerWeek: 34 },
        { key: 'eredivisieRelegationPlayoff', id: 'eredivisie_relegation_playoff', name: 'Promoción Eredivisie', comp: 'Eredivisie_Relegation_Playoff', div1: LeagueId.EREDIVISIE, div2: LeagueId.EERSTEDIVISIE, triggerWeek: 38 },
        { key: 'primeiraLigaRelegationPlayoff', id: 'primeira_liga_relegation_playoff', name: 'Promoción Primeira Liga', comp: 'Primeira_Liga_Relegation_Playoff', div1: LeagueId.PRIMEIRA_LIGA, div2: LeagueId.LIGA_PORTUGAL_2, triggerWeek: 34 },
    ];
    for (const rSpec of relPlayoffSpecs) {
        const relCup = cups[rSpec.key];
        if (relCup && !relCup.winnerId && (!relCup.rounds || relCup.rounds.length === 0)) {
            const d1Table = getSortedLeagueTable(rSpec.div1);
            const d2Table = getSortedLeagueTable(rSpec.div2);
            if (d1Table.length >= 16 && d2Table.length >= 3) {
                const div1_16 = d1Table[15].teamId;
                const div2_3 = d2Table[2].teamId;
                cups[rSpec.key] = {
                    ...relCup,
                    id: rSpec.id,
                    name: rSpec.name,
                    type: 'knockout',
                    phase: 'knockout',
                    rounds: [{
                        name: 'Final',
                        fixtures: [{ week: rSpec.triggerWeek + 1, homeTeamId: div1_16, awayTeamId: div2_3, competition: rSpec.comp, isCupMatch: true, isMidweek: false }],
                        secondLegFixtures: [{ week: rSpec.triggerWeek + 2, homeTeamId: div2_3, awayTeamId: div1_16, competition: rSpec.comp, isCupMatch: true, isMidweek: false }],
                        completed: false
                    }],
                    currentRoundIndex: 0,
                    statistics: { topScorers: [], championsHistory: relCup.statistics?.championsHistory || [] }
                };
            }
        }
    }

    // Lazily initialize Top-8 League Playoffs (MLS Cup Playoffs & Liguilla Liga MX)
    const top8PlayoffSpecs: Array<{
        key: 'mlsCupPlayoffs' | 'liguillaMx';
        id: string;
        name: string;
        comp: Match['competition'];
        leagueId: LeagueId;
        triggerWeek: number;
    }> = [
        { key: 'mlsCupPlayoffs', id: 'mls_cup_playoffs', name: 'MLS Cup Playoffs', comp: 'MLS_Cup_Playoffs', leagueId: LeagueId.MLS, triggerWeek: 34 },
        { key: 'liguillaMx', id: 'liguilla_liga_mx', name: 'Liguilla Liga MX', comp: 'Liguilla_Liga_MX', leagueId: LeagueId.LIGA_MX, triggerWeek: 34 },
    ];
    for (const spec of top8PlayoffSpecs) {
        const cupObj = cups[spec.key];
        if (cupObj && !cupObj.winnerId && (!cupObj.rounds || cupObj.rounds.length === 0)) {
            const table = getSortedLeagueTable(spec.leagueId);
            if (table.length >= 8) {
                const top8 = table.slice(0, 8);
                const seedRankByTeamId: Record<number, number> = {};
                top8.forEach((r, idx) => { seedRankByTeamId[r.teamId] = idx + 1; });
                const qfPairs: [number, number][] = [[0, 7], [3, 4], [1, 6], [2, 5]];
                cups[spec.key] = {
                    ...cupObj,
                    id: spec.id,
                    name: spec.name,
                    type: 'knockout',
                    phase: 'knockout',
                    rounds: [{
                        name: 'Quarter-Finals',
                        fixtures: qfPairs.map(([hIdx, aIdx]) => ({
                            week: spec.triggerWeek + 1,
                            homeTeamId: top8[hIdx].teamId,
                            awayTeamId: top8[aIdx].teamId,
                            competition: spec.comp,
                            isCupMatch: true,
                            isMidweek: false
                        })),
                        completed: false
                    }],
                    currentRoundIndex: 0,
                    seedRankByTeamId,
                    statistics: { topScorers: [], championsHistory: cupObj.statistics?.championsHistory || [] }
                };
            }
        }
    }

    // Finalize Copa Libertadores BEFORE Copa Sudamericana so 3rd-place transfers are accurately resolved
    if (cups.copaLibertadores && !cups.copaLibertadores.winnerId && cups.copaLibertadores.phase !== 'qualifying') {
        cups.copaLibertadores = finalizeSingleCupCompetition(cups.copaLibertadores, allTeams, season);
    }

    // If Copa Sudamericana is still in group phase at season end, build official Playoff Octavos
    // pairing Sudamericana 2nds vs Libertadores 3rds (never any club playing Libertadores knockout rounds)
    if (cups.copaSudamericana && !cups.copaSudamericana.winnerId && cups.copaSudamericana.phase === 'groups' && cups.copaSudamericana.groups?.length === 8) {
        const libGroups = cups.copaLibertadores?.groups || [];
        const libKnockoutIds = new Set<number>();
        cups.copaLibertadores?.rounds?.forEach(r => {
            r.fixtures?.forEach(f => { libKnockoutIds.add(f.homeTeamId); libKnockoutIds.add(f.awayTeamId); });
            r.secondLegFixtures?.forEach(f => { libKnockoutIds.add(f.homeTeamId); libKnockoutIds.add(f.awayTeamId); });
        });

        const recalcGroups = (grps: typeof libGroups) => {
            grps.forEach(g => {
                g.fixtures?.forEach(f => {
                    if (!f.result) resolveUnplayedCupMatch(f, allTeams);
                });
                const tMap = new Map<number, LeagueTableRow>();
                g.table.forEach(r => tMap.set(r.teamId, { ...r, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0, form: [] }));
                g.fixtures?.forEach(f => {
                    if (f.result) {
                        const h = tMap.get(f.homeTeamId);
                        const a = tMap.get(f.awayTeamId);
                        if (h && a) {
                            h.played++; a.played++;
                            h.goalsFor += f.result.homeScore; a.goalsFor += f.result.awayScore;
                            h.goalsAgainst += f.result.awayScore; a.goalsAgainst += f.result.homeScore;
                            h.goalDifference = h.goalsFor - h.goalsAgainst;
                            a.goalDifference = a.goalsFor - a.goalsAgainst;
                            if (f.result.homeScore > f.result.awayScore) { h.won++; h.points += 3; a.lost++; }
                            else if (f.result.awayScore > f.result.homeScore) { a.won++; a.points += 3; h.lost++; }
                            else { h.drawn++; h.points += 1; a.drawn++; a.points += 1; }
                        }
                    }
                });
                g.table = Array.from(tMap.values());
            });
        };

        recalcGroups(cups.copaSudamericana.groups);
        if (libGroups.length === 8) {
            const sudRunnersUp = cups.copaSudamericana.groups.map(g => {
                g.table = sortSudamericanaGroupTable(g.table, allTeams);
                const row = g.table[1];
                const team = row ? allTeams.find(t => t.id === row.teamId) : undefined;
                return team && row ? { team, points: row.points, goalDifference: row.goalDifference, goalsFor: row.goalsFor } : null;
            }).filter(Boolean) as { team: Team; points: number; goalDifference: number; goalsFor: number }[];

            const libThirds = libGroups.map(g => {
                g.table = sortLibertadoresGroupTable(g.table, allTeams);
                const candidate = (g.table[2] && !libKnockoutIds.has(g.table[2].teamId))
                    ? g.table[2]
                    : g.table.find(r => !libKnockoutIds.has(r.teamId));
                const team = candidate ? allTeams.find(t => t.id === candidate.teamId) : undefined;
                return team && candidate ? { team, points: candidate.points, goalDifference: candidate.goalDifference, goalsFor: candidate.goalsFor } : null;
            }).filter(Boolean) as { team: Team; points: number; goalDifference: number; goalsFor: number }[];

            if (sudRunnersUp.length === 8 && libThirds.length === 8) {
                const playoffFixtures = generateSudamericanaPlayoff(sudRunnersUp, libThirds, 20);
                playoffFixtures.forEach(f => { f.leg = 1; });
                const secondLegFixtures: Match[] = playoffFixtures.map(f => ({
                    week: 22,
                    homeTeamId: f.awayTeamId,
                    awayTeamId: f.homeTeamId,
                    competition: 'Copa_Sudamericana',
                    isCupMatch: true,
                    isMidweek: true,
                    leg: 2
                }));
                cups.copaSudamericana = {
                    ...cups.copaSudamericana,
                    phase: 'knockout',
                    rounds: [{ name: 'Playoff Octavos', fixtures: playoffFixtures, secondLegFixtures, completed: false }],
                    currentRoundIndex: 0
                };
            }
        }
    }

    // Ensure Trofeo de Campeones resolves before Supercopa Internacional & Supercopa Argentina
    if (cups.trofeoCampeones && !cups.trofeoCampeones.winnerId) {
        if (!cups.trofeoCampeones.rounds?.length) {
            const apW = cups.aperturaPlayoffs?.winnerId;
            const clW = cups.clausuraPlayoffs?.winnerId;
            const argPool = allTeams.filter(t => t.leagueId === LeagueId.LIGA_ARGENTINA);
            const tA = apW || argPool[0]?.id;
            const tB = (clW && clW !== tA) ? clW : argPool.find(t => t.id !== tA)?.id;
            if (tA && tB) {
                cups.trofeoCampeones = {
                    ...cups.trofeoCampeones,
                    rounds: [{ name: 'Final', fixtures: [{ week: 1, homeTeamId: tA, awayTeamId: tB, competition: 'Trofeo_de_Campeones', isCupMatch: true, isMidweek: true }], completed: false }],
                    currentRoundIndex: 0
                };
            }
        }
        if (cups.trofeoCampeones.rounds?.length > 0) {
            cups.trofeoCampeones = finalizeSingleCupCompetition(cups.trofeoCampeones, allTeams, season);
        }
    }

    if (cups.supercopaArgentina && !cups.supercopaArgentina.winnerId && (!cups.supercopaArgentina.rounds || cups.supercopaArgentina.rounds.length === 0)) {
        const argPool = allTeams.filter(t => t.leagueId === LeagueId.LIGA_ARGENTINA);
        const tA = cups.trofeoCampeones?.winnerId || cups.clausuraPlayoffs?.winnerId || argPool[0]?.id;
        const copaArgW = cups.copaArgentina?.winnerId;
        const tB = (copaArgW && copaArgW !== tA) ? copaArgW : argPool.find(t => t.id !== tA)?.id;
        if (tA && tB) {
            cups.supercopaArgentina = {
                ...cups.supercopaArgentina,
                rounds: [{ name: 'Final', fixtures: [{ week: 9, homeTeamId: tA, awayTeamId: tB, competition: 'Supercopa_Argentina', isCupMatch: true, isMidweek: true }], completed: false }],
                currentRoundIndex: 0
            };
        }
    }

    if (
        cups.supercopaInternacional &&
        !cups.supercopaInternacional.winnerId &&
        (!cups.supercopaInternacional.rounds || cups.supercopaInternacional.rounds.length === 0)
    ) {
        const argPool = allTeams.filter(t => t.leagueId === LeagueId.LIGA_ARGENTINA);
        const seeded = cups.supercopaInternacional.seededTeamIds || [];
        const anualTop1 = seeded[0] || argPool[0]?.id;
        const anualTop2 = seeded[1] || argPool.find(t => t.id !== anualTop1)?.id;
        const trofeoWinner = cups.trofeoCampeones?.winnerId;
        const teamAId = anualTop1 || trofeoWinner;
        const teamBId = (trofeoWinner && trofeoWinner !== teamAId) ? trofeoWinner : anualTop2;
        if (teamAId && teamBId && teamAId !== teamBId) {
            cups.supercopaInternacional = {
                ...cups.supercopaInternacional,
                rounds: [{
                    name: 'Final',
                    fixtures: [{
                        week: 11,
                        homeTeamId: teamAId,
                        awayTeamId: teamBId,
                        competition: 'Supercopa_Internacional',
                        isCupMatch: true,
                        isMidweek: true
                    }],
                    completed: false
                }],
                currentRoundIndex: 0
            };
        }
    }

    const deferredSuperCupKeys = new Set(['uefaSuperCup', 'copaIntercontinental', 'recopaSudamericana']);
    const cupKeys = Object.keys(cups);
    for (const key of cupKeys) {
        if (deferredSuperCupKeys.has(key)) continue;
        const cup = cups[key];
        if (cup && !cup.winnerId && cup.phase !== 'qualifying') {
            cups[key] = finalizeSingleCupCompetition(cup, allTeams, season);
        }
    }

    // Ensure UEFA Super Cup builds from finalized Champions League & Europa League winners if still empty
    if (cups.uefaSuperCup && !cups.uefaSuperCup.winnerId) {
        if (!cups.uefaSuperCup.rounds || cups.uefaSuperCup.rounds.length === 0) {
            const clW = cups.championsLeague?.winnerId;
            const elW = cups.europaLeague?.winnerId;
            if (clW && elW && clW !== elW) {
                cups.uefaSuperCup = {
                    ...cups.uefaSuperCup,
                    rounds: [{ name: 'Final', fixtures: [{ week: 1, homeTeamId: clW, awayTeamId: elW, competition: 'UEFA_Super_Cup', isCupMatch: true, isMidweek: true }], completed: false }],
                    currentRoundIndex: 0
                };
            }
        }
        cups.uefaSuperCup = finalizeSingleCupCompetition(cups.uefaSuperCup, allTeams, season);
    }

    // After Champions League and Libertadores are crowned, check & finalize Intercontinental
    if (!cups.copaIntercontinental?.winnerId && cups.championsLeague?.winnerId && cups.copaLibertadores?.winnerId) {
        const interCup = checkAndScheduleIntercontinental({ cups: cups as Record<string, CupCompetition>, allTeams }, 38);
        if (interCup) {
            cups.copaIntercontinental = finalizeSingleCupCompetition(interCup, allTeams, season);
        }
    }
    if (cups.copaIntercontinental && !cups.copaIntercontinental.winnerId && cups.copaIntercontinental.phase !== 'qualifying') {
        cups.copaIntercontinental = finalizeSingleCupCompetition(cups.copaIntercontinental, allTeams, season);
    }

    // Ensure Recopa Sudamericana & FIFA Club World Cup resolve cleanly if initialized
    if (cups.recopaSudamericana && !cups.recopaSudamericana.winnerId && cups.recopaSudamericana.rounds?.length > 0) {
        cups.recopaSudamericana = finalizeSingleCupCompetition(cups.recopaSudamericana, allTeams, season);
    } else if (cups.recopaSudamericana && !cups.recopaSudamericana.winnerId && cups.copaLibertadores?.winnerId && cups.copaSudamericana?.winnerId) {
        const libW = cups.copaLibertadores.winnerId;
        const sudW = cups.copaSudamericana.winnerId;
        if (libW !== sudW) {
            cups.recopaSudamericana = {
                ...cups.recopaSudamericana,
                rounds: [{
                    name: 'Final',
                    fixtures: [{ week: 3, homeTeamId: sudW, awayTeamId: libW, competition: 'Recopa_Sudamericana', isCupMatch: true, isMidweek: true, leg: 1 }],
                    secondLegFixtures: [{ week: 5, homeTeamId: libW, awayTeamId: sudW, competition: 'Recopa_Sudamericana', isCupMatch: true, isMidweek: true, leg: 2 }],
                    completed: false
                }],
                currentRoundIndex: 0
            };
            cups.recopaSudamericana = finalizeSingleCupCompetition(cups.recopaSudamericana, allTeams, season);
        }
    }
    if (cups.clubWorldCup && !cups.clubWorldCup.winnerId && cups.clubWorldCup.phase !== 'qualifying' && (cups.clubWorldCup.groups?.length || cups.clubWorldCup.rounds?.length)) {
        cups.clubWorldCup = finalizeSingleCupCompetition(cups.clubWorldCup, allTeams, season);
    }
};

export { createInitialEuropeanTable, generateSwissPhase, generateGroupPhase } from './cupSwissAndGroups';
