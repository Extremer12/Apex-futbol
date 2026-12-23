import { GameState, Team, Match, LeagueId, CinematicEvent, LeagueTableRow, CupGroup, CupRound } from '../../types';
import {
    advanceCupRound,
    progressInternationalCup,
    checkAndScheduleIntercontinental,
    generateArgentinePlayoffs,
    generateNacionalPrimerAscenso,
    generateNacionalReducidoPhase1,
    generateNacionalReducidoCuartos,
    determineCupWinner,
    determineTwoLeggedTieWinner,
    calculateTournamentStandings
} from '../simulation';
import { sortLibertadoresGroupTable } from '../libertadoresEngine';
import {
    sortSudamericanaGroupTable,
    generateSudamericanaPlayoff,
    drawSudamericanaOctavos
} from '../sudamericanaEngine';
import { sortClubWorldCupGroupTable, computeFairPlayByTeamId } from '../clubWorldCupEngine';
import { applyCwcDisciplinaryAndQuarterFinalReset } from '../cwcDisciplinary';
import { preventSameTurnTeamCollisions } from './scheduleCollision';
import { SOUTH_AMERICAN_EXTRA_TEAMS } from '../../data/teams/southAmericanClubs';

export interface CupProgressionResult {
    updatedCups: GameState['cups'];
    updatedSchedule: Match[];
    cinematicEvents: CinematicEvent[];
    scheduleModified: boolean;
}

/**
 * Accurately derives group standings (played, won, drawn, lost, GF, GA, GD, points)
 * directly from completed fixtures to prevent any stale state or incorrect rankings.
 */
function syncAndRecalculateGroupTable(group: CupGroup) {
    if (!group || !group.table || !group.fixtures) return;

    const tableMap = new Map<number, LeagueTableRow>();
    group.table.forEach((row: LeagueTableRow) => {
        tableMap.set(row.teamId, {
            ...row,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            goalDifference: 0,
            points: 0,
            form: []
        });
    });

    group.fixtures.forEach((f: Match) => {
        if (f.result) {
            const home = tableMap.get(f.homeTeamId);
            const away = tableMap.get(f.awayTeamId);
            if (home && away) {
                home.played++;
                away.played++;
                home.goalsFor += f.result.homeScore;
                away.goalsFor += f.result.awayScore;
                home.goalsAgainst += f.result.awayScore;
                away.goalsAgainst += f.result.homeScore;
                home.goalDifference = home.goalsFor - home.goalsAgainst;
                away.goalDifference = away.goalsFor - away.goalsAgainst;

                if (f.result.homeScore > f.result.awayScore) {
                    home.won++;
                    home.points += 3;
                    away.lost++;
                } else if (f.result.awayScore > f.result.homeScore) {
                    away.won++;
                    away.points += 3;
                    home.lost++;
                } else {
                    home.drawn++;
                    home.points += 1;
                    away.drawn++;
                    away.points += 1;
                }
            }
        }
    });

    group.table = Array.from(tableMap.values());
}

export function handleCupProgression(
    cups: GameState['cups'],
    schedule: Match[],
    teams: Team[],
    simulatedWeek: number,
    newWeek: number,
    leagueTables: Record<LeagueId, LeagueTableRow[]>,
    currentTurn: 'weekend' | 'midweek',
    playerTeamId?: number,
    season?: number
): CupProgressionResult {
    const updatedCups: GameState['cups'] = { ...cups };
    const updatedSchedule: Match[] = [...schedule];
    const cinematicEvents: CinematicEvent[] = [];
    let scheduleModified = false;

    const pushToSchedule = (...matches: Match[]) => {
        if (matches.length > 0) {
            const safeMatches = preventSameTurnTeamCollisions(updatedSchedule, matches);
            updatedSchedule.push(...safeMatches);
            scheduleModified = true;
        }
    };

    const findConmebolTeam = (id?: number): Team | undefined => {
        if (!id) return undefined;
        return teams.find(t => t.id === id) || SOUTH_AMERICAN_EXTRA_TEAMS.find(t => t.id === id);
    };
    const conmebolPool = teams;

    const justPlayedMatches = updatedSchedule.filter(
        m => m.result !== undefined && m.week === simulatedWeek && !!m.isMidweek === (currentTurn === 'midweek')
    );

    // 1-2.5. Domestic Cups on collision-free odd midweek calendar (avoiding CWC weeks 21..33)
    const domesticCupSpecs: Array<{
        key: 'faCup' | 'carabaoCup' | 'copaDelRey' | 'dfbPokal' | 'coppaItalia' | 'coupeDeFrance' | 'copaDoBrasil' | 'copaColombia' | 'copaChile' | 'tacaPortugal' | 'knvbBeker' | 'copaParaguay' | 'copaUruguay' | 'copaEcuador' | 'usOpenCup' | 'copaArgentina' | 'copaMx';
        roundWeeks: Record<number, number>;
        fallbackMin: number;
        fallbackMax: number;
    }> = [
            { key: 'faCup', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 35 }, fallbackMin: 9, fallbackMax: 35 },
            { key: 'carabaoCup', roundWeeks: { 0: 7, 1: 11, 2: 15, 3: 19 }, fallbackMin: 7, fallbackMax: 19 },
            { key: 'copaDelRey', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 35 }, fallbackMin: 9, fallbackMax: 35 },
            { key: 'dfbPokal', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 33 }, fallbackMin: 9, fallbackMax: 33 },
            { key: 'coppaItalia', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 35 }, fallbackMin: 9, fallbackMax: 35 },
            { key: 'coupeDeFrance', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 33 }, fallbackMin: 9, fallbackMax: 33 },
            { key: 'copaDoBrasil', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 35 }, fallbackMin: 9, fallbackMax: 35 },
            { key: 'copaColombia', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 35 }, fallbackMin: 9, fallbackMax: 35 },
            { key: 'copaChile', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 27 }, fallbackMin: 9, fallbackMax: 29 },
            { key: 'tacaPortugal', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 33 }, fallbackMin: 9, fallbackMax: 33 },
            { key: 'knvbBeker', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 33 }, fallbackMin: 9, fallbackMax: 33 },
            { key: 'copaParaguay', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 35 }, fallbackMin: 9, fallbackMax: 35 },
            { key: 'copaUruguay', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 35 }, fallbackMin: 9, fallbackMax: 35 },
            { key: 'copaEcuador', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 35 }, fallbackMin: 9, fallbackMax: 35 },
            { key: 'usOpenCup', roundWeeks: { 0: 9, 1: 13, 2: 17, 3: 35 }, fallbackMin: 9, fallbackMax: 35 },
            { key: 'copaArgentina', roundWeeks: { 0: 11, 1: 15, 2: 19, 3: 35, 4: 39 }, fallbackMin: 11, fallbackMax: 39 },
            { key: 'copaMx', roundWeeks: { 0: 7, 1: 11, 2: 15, 3: 19 }, fallbackMin: 7, fallbackMax: 19 }
        ];

    for (const spec of domesticCupSpecs) {
        const cup = updatedCups[spec.key];
        if (!cup?.rounds?.length || cup.winnerId) continue;

        const prevRoundsCount = cup.rounds.length;
        const nextCupWeek = spec.roundWeeks[cup.currentRoundIndex]
            ?? Math.min(spec.fallbackMax, Math.max(newWeek + 2, spec.fallbackMin));
        const advanced = advanceCupRound(cup, teams, nextCupWeek, updatedSchedule, season);
        updatedCups[spec.key] = advanced;

        if (advanced.rounds.length > prevRoundsCount) {
            const newRound = advanced.rounds[advanced.rounds.length - 1];
            pushToSchedule(...newRound.fixtures, ...(newRound.secondLegFixtures || []));
        }

        // Safety fallback: crown winner if a single-leg final already has a result
        const currentCup = updatedCups[spec.key];
        if (currentCup && !currentCup.winnerId && currentCup.rounds.length > 0) {
            const lastRound = currentCup.rounds[currentCup.rounds.length - 1];
            if (lastRound.fixtures?.length === 1 && lastRound.fixtures[0].result !== undefined) {
                const wId = determineCupWinner(lastRound.fixtures[0]);
                if (wId) {
                    currentCup.winnerId = wId;
                    currentCup.phase = 'finished';
                }
            }
        }
    }

    // 3. Copa Libertadores
    if (updatedCups.copaLibertadores && !updatedCups.copaLibertadores.winnerId) {
        const libertadoresMatches = justPlayedMatches.filter(m => m.competition === 'Copa_Libertadores');
        const shouldCheckProgression = libertadoresMatches.length > 0 || (updatedCups.copaLibertadores.phase === 'groups' && simulatedWeek >= 18);
        if (shouldCheckProgression) {
            const libRoundsCount = updatedCups.copaLibertadores.rounds?.length || 0;
            const libKnockoutWeekMap: Record<number, number> = {
                0: 22,
                1: 26,
                2: 30,
                3: 34
            };
            const nextCupWeek = libKnockoutWeekMap[libRoundsCount] || Math.min(36, Math.max(newWeek + 2, 22));
            const wasGroups = updatedCups.copaLibertadores.phase === 'groups';
            const result = progressInternationalCup(updatedCups.copaLibertadores, teams, nextCupWeek, updatedSchedule, season);
            updatedCups.copaLibertadores = result;

            if (result.newFixtures) {
                pushToSchedule(...result.newFixtures);
                const isPlayerInNewFixtures = playerTeamId ? result.newFixtures.some(f => f.homeTeamId === playerTeamId || f.awayTeamId === playerTeamId) : false;
                // Only show kickoff cinematic once, upon entering knockout phase
                if (isPlayerInNewFixtures && wasGroups && result.phase === 'knockout') {
                    cinematicEvents.push({
                        id: `libertadores_ko_${Date.now()}`,
                        type: 'CUP_KICKOFF',
                        title: 'COPA LIBERTADORES',
                        subtitle: '¡Comienzan las eliminatorias directas!',
                        metadata: {
                            competition: 'Copa Libertadores',
                            accentColor: '#F59E0B',
                            bgClass: 'from-amber-900 via-slate-950 to-slate-950'
                        }
                    });
                }
            }
        }
    }

    // 3.1 Copa Sudamericana
    if (updatedCups.copaSudamericana && !updatedCups.copaSudamericana.winnerId) {
        const sudamericanaMatches = justPlayedMatches.filter(m => m.competition === 'Copa_Sudamericana');

        // A. Group Phase -> Playoff de Octavos (Week 18 -> Week 20)
        if (updatedCups.copaSudamericana.phase === 'groups') {
            const groups = updatedCups.copaSudamericana.groups || [];
            // Sync group fixtures with schedule
            groups.forEach(g => {
                g.fixtures = g.fixtures.map(f => {
                    if (f.result !== undefined) return f;
                    const played = updatedSchedule.find(m =>
                        ((f.id && m.id && f.id === m.id) ||
                            (m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId && m.competition === f.competition && m.week === f.week)) &&
                        m.result !== undefined
                    );
                    return played ? { ...f, result: played.result, penalties: played.penalties } : f;
                });
            });

            // Also ensure libertadores group stage has fixture results synced
            const libGroups = updatedCups.copaLibertadores?.groups || [];
            libGroups.forEach(g => {
                g.fixtures = g.fixtures.map(f => {
                    if (f.result !== undefined) return f;
                    const played = updatedSchedule.find(m =>
                        ((f.id && m.id && f.id === m.id) ||
                            (m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId && m.competition === f.competition && m.week === f.week)) &&
                        m.result !== undefined
                    );
                    return played ? { ...f, result: played.result, penalties: played.penalties } : f;
                });
            });

            // Recalculate standings table from scratch based on actual fixture results & official tiebreakers
            groups.forEach(g => {
                syncAndRecalculateGroupTable(g);
                g.table = sortSudamericanaGroupTable(g.table, conmebolPool);
            });
            libGroups.forEach(g => {
                syncAndRecalculateGroupTable(g);
                g.table = sortLibertadoresGroupTable(g.table, conmebolPool);
            });

            const allGroupsPlayed = groups.length === 8 && groups.every(g => g.fixtures.every(f => f.result !== undefined));

            if (allGroupsPlayed && (simulatedWeek >= 18 || sudamericanaMatches.length > 0)) {
                const libKnockoutIds = new Set<number>();
                updatedCups.copaLibertadores?.rounds?.forEach(r => {
                    r.fixtures?.forEach(f => { libKnockoutIds.add(f.homeTeamId); libKnockoutIds.add(f.awayTeamId); });
                    r.secondLegFixtures?.forEach(f => { libKnockoutIds.add(f.homeTeamId); libKnockoutIds.add(f.awayTeamId); });
                });

                // Extract 8 2nd-place from Sudamericana (never overlap with Libertadores knockout clubs)
                const sudRunnersUp = groups.map(g => {
                    const sorted = sortSudamericanaGroupTable(g.table, conmebolPool);
                    g.table = sorted;
                    const row = sorted[1];
                    const team = row && !libKnockoutIds.has(row.teamId) ? findConmebolTeam(row.teamId) : undefined;
                    return team && row ? { team, points: row.points, goalDifference: row.goalDifference, goalsFor: row.goalsFor } : null;
                }).filter(Boolean) as { team: Team; points: number; goalDifference: number; goalsFor: number }[];

                // Extract 8 3rd-place from Libertadores (explicitly excluding clubs already in Libertadores Round of 16+)
                const libThirds = libGroups.map(g => {
                    const sorted = sortLibertadoresGroupTable(g.table, conmebolPool);
                    g.table = sorted;
                    const row = (sorted[2] && !libKnockoutIds.has(sorted[2].teamId))
                        ? sorted[2]
                        : sorted.find(r => !libKnockoutIds.has(r.teamId));
                    const team = row ? findConmebolTeam(row.teamId) : undefined;
                    return team && row ? { team, points: row.points, goalDifference: row.goalDifference, goalsFor: row.goalsFor } : null;
                }).filter(Boolean) as { team: Team; points: number; goalDifference: number; goalsFor: number }[];

                if (sudRunnersUp.length === 8 && libThirds.length === 8) {
                    const playoffFixtures = generateSudamericanaPlayoff(sudRunnersUp, libThirds, 20);
                    playoffFixtures.forEach(f => f.leg = 1);
                    const secondLegFixtures: Match[] = playoffFixtures.map(f => ({
                        week: 22,
                        homeTeamId: f.awayTeamId,
                        awayTeamId: f.homeTeamId,
                        competition: 'Copa_Sudamericana',
                        isCupMatch: true,
                        isMidweek: true,
                        leg: 2
                    }));

                    updatedCups.copaSudamericana = {
                        ...updatedCups.copaSudamericana,
                        phase: 'knockout',
                        rounds: [{ name: 'Playoff Octavos', fixtures: playoffFixtures, secondLegFixtures, completed: false }],
                        currentRoundIndex: 0
                    };
                    pushToSchedule(...playoffFixtures, ...secondLegFixtures);

                    const isPlayerInPlayoff = playerTeamId ? [...playoffFixtures, ...secondLegFixtures].some(f => f.homeTeamId === playerTeamId || f.awayTeamId === playerTeamId) : false;
                    if (isPlayerInPlayoff) {
                        cinematicEvents.push({
                            id: `sudamericana_playoff_${Date.now()}`,
                            type: 'CUP_KICKOFF',
                            title: 'COPA SUDAMERICANA',
                            subtitle: '¡Playoff de Octavos de Final!',
                            metadata: {
                                competition: 'Copa Sudamericana',
                                accentColor: '#D97706',
                                bgClass: 'from-amber-900 via-slate-950 to-slate-950'
                            }
                        });
                    }
                }
            }
        } else if (updatedCups.copaSudamericana.phase === 'knockout') {
            const currentRound = updatedCups.copaSudamericana.rounds[updatedCups.copaSudamericana.currentRoundIndex];
            if (currentRound) {
                // Sync current round fixtures
                currentRound.fixtures = currentRound.fixtures.map(f => {
                    if (f.result !== undefined) return f;
                    const played = updatedSchedule.find(m =>
                        ((f.id && m.id && f.id === m.id) ||
                            (m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId && m.competition === f.competition && m.week === f.week)) &&
                        m.result !== undefined
                    );
                    return played ? { ...f, result: played.result, penalties: played.penalties } : f;
                });

                if (currentRound.secondLegFixtures) {
                    currentRound.secondLegFixtures = currentRound.secondLegFixtures.map(f => {
                        if (f.result !== undefined) return f;
                        const played = updatedSchedule.find(m =>
                            ((f.id && m.id && f.id === m.id) ||
                                (m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId && m.competition === f.competition && m.week === f.week)) &&
                            m.result !== undefined
                        );
                        return played ? { ...f, result: played.result, penalties: played.penalties, aggregateScore: played.aggregateScore } : f;
                    });
                }

                const allLeg1Played = currentRound.fixtures.every(f => f.result !== undefined);
                const allLeg2Played = !currentRound.secondLegFixtures || currentRound.secondLegFixtures.every(f => f.result !== undefined);
                const allRoundPlayed = allLeg1Played && allLeg2Played;

                if (allRoundPlayed) {
                    if (currentRound.name === 'Playoff Octavos') {
                        // Playoff finished -> generate Octavos (Week 24 & 26)
                        const playoffWinners = currentRound.fixtures.map((f, idx) => {
                            const leg2 = currentRound.secondLegFixtures?.[idx];
                            if (leg2) {
                                const wId = determineTwoLeggedTieWinner(f, leg2);
                                return findConmebolTeam(wId ?? undefined)!;
                            }
                            const wId = determineCupWinner(f);
                            return findConmebolTeam(wId ?? undefined)!;
                        }).filter(Boolean);

                        const groups = updatedCups.copaSudamericana.groups || [];
                        const groupWinners = groups.map(g => {
                            const sorted = sortSudamericanaGroupTable(g.table, conmebolPool);
                            g.table = sorted;
                            const row = sorted[0];
                            return findConmebolTeam(row?.teamId)!;
                        }).filter(Boolean);

                        if (playoffWinners.length === 8 && groupWinners.length === 8) {
                            const octavosFixtures = drawSudamericanaOctavos(groupWinners, playoffWinners, 24);
                            octavosFixtures.forEach(f => f.leg = 1);
                            const secondLegFixtures: Match[] = octavosFixtures.map(f => ({
                                week: 26,
                                homeTeamId: f.awayTeamId,
                                awayTeamId: f.homeTeamId,
                                competition: 'Copa_Sudamericana',
                                isCupMatch: true,
                                isMidweek: true,
                                leg: 2
                            }));

                            updatedCups.copaSudamericana = {
                                ...updatedCups.copaSudamericana,
                                rounds: [
                                    { ...currentRound, completed: true },
                                    { name: 'Round of 16', fixtures: octavosFixtures, secondLegFixtures, completed: false }
                                ],
                                currentRoundIndex: 1
                            };
                            pushToSchedule(...octavosFixtures, ...secondLegFixtures);

                            const isPlayerInOctavos = playerTeamId ? [...octavosFixtures, ...secondLegFixtures].some(f => f.homeTeamId === playerTeamId || f.awayTeamId === playerTeamId) : false;
                            if (isPlayerInOctavos) {
                                cinematicEvents.push({
                                    id: `sudamericana_octavos_${Date.now()}`,
                                    type: 'CUP_KICKOFF',
                                    title: 'COPA SUDAMERICANA',
                                    subtitle: '¡Octavos de Final!',
                                    metadata: {
                                        competition: 'Copa Sudamericana',
                                        accentColor: '#D97706',
                                        bgClass: 'from-amber-900 via-slate-950 to-slate-950'
                                    }
                                });
                            }
                        }
                    } else {
                        // Subsequent knockout rounds (strictly even midweeks avoiding CWC):
                        // Octavos (W24/26) -> Cuartos (W28/30) -> Semis (W32/34) -> Final (W36)
                        const prevRoundsCount = updatedCups.copaSudamericana.rounds.length;
                        const matchCount = currentRound.fixtures.length;
                        let nextRoundWeek = newWeek + 4;
                        if (matchCount === 8) nextRoundWeek = 28; // Cuartos
                        else if (matchCount === 4) nextRoundWeek = 32; // Semifinales
                        else if (matchCount === 2) nextRoundWeek = 36; // Gran Final

                        updatedCups.copaSudamericana = advanceCupRound(updatedCups.copaSudamericana, teams, nextRoundWeek, updatedSchedule, season);
                        if (updatedCups.copaSudamericana.rounds.length > prevRoundsCount) {
                            const newRound = updatedCups.copaSudamericana.rounds[updatedCups.copaSudamericana.rounds.length - 1];
                            pushToSchedule(...newRound.fixtures, ...(newRound.secondLegFixtures || []));
                        }
                    }
                }
            }
        }
    }

    // 4. Champions League
    const championsLeagueMatches = justPlayedMatches.filter(m => m.competition === 'Champions_League');
    if (championsLeagueMatches.length > 0 && championsLeagueMatches.every(m => m.result !== undefined)) {
        const clRoundsCount = updatedCups.championsLeague.rounds?.length || 0;
        const clKnockoutWeekMap: Record<number, number> = {
            0: 22,
            1: 26,
            2: 30,
            3: 34,
            4: 37
        };
        const nextCupWeek = clKnockoutWeekMap[clRoundsCount] || Math.min(38, Math.max(newWeek + 2, 22));
        const wasSwiss = updatedCups.championsLeague.phase === 'swiss';
        const result = progressInternationalCup(updatedCups.championsLeague, teams, nextCupWeek, updatedSchedule, season);
        updatedCups.championsLeague = result;

        if (result.newFixtures) {
            pushToSchedule(...result.newFixtures);
            const isPlayerInCL = playerTeamId ? result.newFixtures.some(f => f.homeTeamId === playerTeamId || f.awayTeamId === playerTeamId) : false;
            // Only show kickoff cinematic once, upon entering knockout phase
            if (isPlayerInCL && wasSwiss && result.phase === 'knockout') {
                cinematicEvents.push({
                    id: `champions_ko_${Date.now()}`,
                    type: 'CUP_KICKOFF',
                    title: 'UEFA CHAMPIONS LEAGUE',
                    subtitle: '¡Comienzan las eliminatorias directas!',
                    metadata: {
                        competition: 'Champions League',
                        accentColor: '#3B82F6',
                        bgClass: 'from-blue-900 via-slate-950 to-slate-950'
                    }
                });
            }
        }
    }

    // 4b. Europa League
    if (updatedCups.europaLeague) {
        const europaLeagueMatches = justPlayedMatches.filter(m => m.competition === 'Europa_League');
        if (europaLeagueMatches.length > 0 && europaLeagueMatches.every(m => m.result !== undefined)) {
            const elRoundsCount = updatedCups.europaLeague.rounds?.length || 0;
            const elKnockoutWeekMap: Record<number, number> = {
                0: 22,
                1: 26,
                2: 30,
                3: 34,
                4: 37
            };
            const nextCupWeek = elKnockoutWeekMap[elRoundsCount] || Math.min(37, Math.max(newWeek + 2, 22));
            const result = progressInternationalCup(updatedCups.europaLeague, teams, nextCupWeek, updatedSchedule, season);
            updatedCups.europaLeague = result;

            if (result.newFixtures) {
                pushToSchedule(...result.newFixtures);
            }
        }
    }

    // 5. Check Intercontinental Final
    const interCup = checkAndScheduleIntercontinental({ cups: updatedCups, allTeams: teams }, newWeek);
    if (interCup) {
        updatedCups.copaIntercontinental = interCup;
        pushToSchedule(...interCup.rounds[0].fixtures);
    }

    const intercontinentalMatches = justPlayedMatches.filter(m => m.competition === 'Copa_Intercontinental');
    if (intercontinentalMatches.length > 0 && intercontinentalMatches.every(m => m.result !== undefined)) {
        updatedCups.copaIntercontinental = advanceCupRound(updatedCups.copaIntercontinental, teams, newWeek, updatedSchedule, season);
    }

    // 5b. Recopa Sudamericana (Final a Ida y Vuelta)
    if (updatedCups.recopaSudamericana && !updatedCups.recopaSudamericana.winnerId) {
        const recopaMatches = justPlayedMatches.filter(m => m.competition === 'Recopa_Sudamericana');
        if (recopaMatches.length > 0) {
            updatedCups.recopaSudamericana = advanceCupRound(updatedCups.recopaSudamericana, teams, newWeek, updatedSchedule, season);
        }
    }

    // 5b2. UEFA Super Cup, Supercopas Oficiales Argentinas y Europa Top 5
    const singleFinalSupercups: Array<{
        key: 'uefaSuperCup' | 'trofeoCampeones' | 'supercopaArgentina' | 'supercopaInternacional' | 'communityShield' | 'dflSupercup' | 'tropheeDesChampions' | 'supercopaDoBrasil' | 'superligaColombia' | 'supercopaChile' | 'supertacaPortugal' | 'johanCruyffShield' | 'supercopaParaguay' | 'supercopaUruguay' | 'supercopaEcuador' | 'campeonDeCampeones';
        comp: string;
    }> = [
        { key: 'uefaSuperCup', comp: 'UEFA_Super_Cup' },
        { key: 'trofeoCampeones', comp: 'Trofeo_de_Campeones' },
        { key: 'supercopaArgentina', comp: 'Supercopa_Argentina' },
        { key: 'supercopaInternacional', comp: 'Supercopa_Internacional' },
        { key: 'communityShield', comp: 'Community_Shield' },
        { key: 'dflSupercup', comp: 'DFL_Supercup' },
        { key: 'tropheeDesChampions', comp: 'Trophee_des_Champions' },
        { key: 'supercopaDoBrasil', comp: 'Supercopa_do_Brasil' },
        { key: 'superligaColombia', comp: 'Superliga_Colombia' },
        { key: 'supercopaChile', comp: 'Supercopa_Chile' },
        { key: 'supertacaPortugal', comp: 'Supertaca_Portugal' },
        { key: 'johanCruyffShield', comp: 'Johan_Cruyff_Shield' },
        { key: 'supercopaParaguay', comp: 'Supercopa_Paraguay' },
        { key: 'supercopaUruguay', comp: 'Supercopa_Uruguay' },
        { key: 'supercopaEcuador', comp: 'Supercopa_Ecuador' },
        { key: 'campeonDeCampeones', comp: 'Campeon_de_Campeones' },
    ];
    for (const sc of singleFinalSupercups) {
        const cupObj = updatedCups[sc.key];
        if (cupObj && !cupObj.winnerId) {
            const scMatches = justPlayedMatches.filter(m => m.competition === sc.comp);
            if (scMatches.length > 0) {
                updatedCups[sc.key] = advanceCupRound(cupObj, teams, newWeek, updatedSchedule, season);
            }
        }
    }

    // 5b3. Final Four Supercopas (Supercopa de España & Supercoppa Italiana: Semi-Finals W17 -> Final W19)
    const finalFourSupercups: Array<{ key: 'supercopaEspana' | 'supercoppaItaliana'; comp: string }> = [
        { key: 'supercopaEspana', comp: 'Supercopa_Espana' },
        { key: 'supercoppaItaliana', comp: 'Supercoppa_Italiana' },
    ];
    for (const ff of finalFourSupercups) {
        const cupObj = updatedCups[ff.key];
        if (cupObj && !cupObj.winnerId) {
            const ffMatches = justPlayedMatches.filter(m => m.competition === ff.comp);
            if (ffMatches.length > 0) {
                const prevRoundsCount = cupObj.rounds?.length || 0;
                const advanced = advanceCupRound(cupObj, teams, Math.max(19, newWeek + 1), updatedSchedule, season);
                updatedCups[ff.key] = advanced;
                if (advanced.rounds.length > prevRoundsCount) {
                    const newRound = advanced.rounds[advanced.rounds.length - 1];
                    pushToSchedule(...newRound.fixtures);
                }
            }
        }
    }

    // Programar Supercopa Internacional (1.º Tabla Anual vs Campeón Trofeo de Campeones / 2.º Tabla Anual)
    if (
        updatedCups.trofeoCampeones?.winnerId &&
        updatedCups.supercopaInternacional &&
        !updatedCups.supercopaInternacional.winnerId &&
        (!updatedCups.supercopaInternacional.rounds || updatedCups.supercopaInternacional.rounds.length === 0)
    ) {
        const seeded = updatedCups.supercopaInternacional.seededTeamIds || [];
        const anualTop1 = seeded[0];
        const anualTop2 = seeded[1];
        const anualTop3 = seeded[2];
        const trofeoWinner = updatedCups.trofeoCampeones.winnerId;
        const teamAId = anualTop1 || trofeoWinner;
        const teamBId = trofeoWinner !== teamAId
            ? trofeoWinner
            : (anualTop2 && anualTop2 !== teamAId)
                ? anualTop2
                : (anualTop3 && anualTop3 !== teamAId)
                    ? anualTop3
                    : teams.find(t => t.leagueId === LeagueId.LIGA_ARGENTINA && t.id !== teamAId)?.id;
        if (teamAId && teamBId && teamAId !== teamBId) {
            const supIntFixture: Match = {
                week: Math.max(11, newWeek + 2),
                homeTeamId: teamAId,
                awayTeamId: teamBId,
                competition: 'Supercopa_Internacional',
                isCupMatch: true,
                isMidweek: true
            };
            updatedCups.supercopaInternacional = {
                ...updatedCups.supercopaInternacional,
                rounds: [{ name: 'Final', fixtures: [supIntFixture], completed: false }],
                currentRoundIndex: 0
            };
            pushToSchedule(supIntFixture);
        }
    }

    // 5c. Mundial de Clubes FIFA (32 Equipos: 8 Grupos -> Octavos -> Cuartos -> Semis -> Final, solo años cuatrienales)
    if (updatedCups.clubWorldCup && !updatedCups.clubWorldCup.winnerId && updatedCups.clubWorldCup.phase !== 'qualifying') {
        const cwcMatches = justPlayedMatches.filter(m => m.competition === 'Club_World_Cup');
        if (updatedCups.clubWorldCup.phase === 'groups' && cwcMatches.length > 0) {
            const aggFp: Record<number, number> = { ...(updatedCups.clubWorldCup.fairPlayByTeamId || {}) };
            (updatedCups.clubWorldCup.groups || []).forEach(g => {
                g.fixtures = g.fixtures.map(f => {
                    if (f.result !== undefined) return f;
                    const played = updatedSchedule.find(m =>
                        ((f.id && m.id && f.id === m.id) ||
                            (m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId && m.competition === f.competition && m.week === f.week)) &&
                        m.result !== undefined
                    );
                    return played ? { ...f, result: played.result, penalties: played.penalties } : f;
                });
                syncAndRecalculateGroupTable(g);
                const fp = computeFairPlayByTeamId(g.fixtures, updatedCups.clubWorldCup?.fairPlayByTeamId);
                Object.assign(aggFp, fp);
                g.table = sortClubWorldCupGroupTable(g.table, g.fixtures, fp);
            });
            updatedCups.clubWorldCup.fairPlayByTeamId = aggFp;
        }
        const shouldProgressCwc = cwcMatches.length > 0 || (updatedCups.clubWorldCup.phase === 'groups' && simulatedWeek >= 25);
        if (shouldProgressCwc) {
            const cwcRoundsCount = updatedCups.clubWorldCup.rounds?.length || 0;
            const cwcWeekMap: Record<number, number> = {
                0: 27, // Octavos de Final (Semana 27)
                1: 29, // Cuartos de Final (Semana 29)
                2: 31, // Semifinales (Semana 31)
                3: 33  // Gran Final (Semana 33)
            };
            const nextCwcWeek = cwcWeekMap[cwcRoundsCount] || Math.min(35, Math.max(newWeek + 2, 27));
            const wasGroups = updatedCups.clubWorldCup.phase === 'groups';
            const progressedCwc = progressInternationalCup(updatedCups.clubWorldCup, teams, nextCwcWeek, updatedSchedule, season);
            const nextRoundsCount = progressedCwc.rounds?.length || 0;
            const latestRoundName = (progressedCwc.rounds?.[nextRoundsCount - 1]?.name || '').toLowerCase();
            const enteringSemiFinals = !wasGroups && nextRoundsCount > cwcRoundsCount && latestRoundName.includes('semi');

            const disciplinary = applyCwcDisciplinaryAndQuarterFinalReset(
                progressedCwc,
                cwcMatches,
                teams,
                enteringSemiFinals
            );
            updatedCups.clubWorldCup = {
                ...progressedCwc,
                yellowAccumulatorByPlayerId: disciplinary.cup.yellowAccumulatorByPlayerId,
                yellowCardsResetAfterQuarterFinals: disciplinary.cup.yellowCardsResetAfterQuarterFinals,
            };

            if (progressedCwc.newFixtures) {
                pushToSchedule(...progressedCwc.newFixtures);
                const isPlayerInNewFixtures = playerTeamId
                    ? progressedCwc.newFixtures.some(f => f.homeTeamId === playerTeamId || f.awayTeamId === playerTeamId)
                    : false;
                if (isPlayerInNewFixtures && wasGroups && progressedCwc.phase === 'knockout') {
                    cinematicEvents.push({
                        id: `cwc_ko_${Date.now()}`,
                        type: 'CUP_KICKOFF',
                        title: 'MUNDIAL DE CLUBES FIFA',
                        subtitle: '¡Clasificaste a los Octavos de Final del torneo de los 32 mejores clubes!',
                        metadata: {
                            competition: 'Mundial de Clubes FIFA',
                            competitionId: 'CLUB_WORLD_CUP',
                            accentColor: '#F59E0B',
                            bgClass: 'from-amber-900 via-slate-950 to-slate-950'
                        }
                    });
                }
            }
        }
    }
    // 6. Argentine Playoffs (Torneo Apertura)
    if (simulatedWeek >= 16 && (!updatedCups.aperturaPlayoffs || !updatedCups.aperturaPlayoffs.rounds || updatedCups.aperturaPlayoffs.rounds.length === 0)) {
        const { zoneA, zoneB } = calculateTournamentStandings(updatedSchedule, 'Torneo_Apertura', teams);

        if (zoneA.length >= 8 && zoneB.length >= 8) {
            const octavosFixtures = generateArgentinePlayoffs(zoneA.slice(0, 8), zoneB.slice(0, 8), 'Playoffs_Apertura', 17);
            const seedRankByTeamId: Record<number, number> = {};
            zoneA.slice(0, 8).forEach((t, idx) => { seedRankByTeamId[t.id] = idx + 1; });
            zoneB.slice(0, 8).forEach((t, idx) => { seedRankByTeamId[t.id] = idx + 1; });
            updatedCups.aperturaPlayoffs = {
                id: 'apertura_playoffs',
                name: 'Playoffs Apertura',
                type: 'knockout',
                phase: 'knockout',
                rounds: [{ name: 'Round of 16', fixtures: octavosFixtures, completed: false }],
                currentRoundIndex: 0,
                seedRankByTeamId,
                statistics: { topScorers: [], championsHistory: updatedCups.aperturaPlayoffs?.statistics?.championsHistory || [] }
            };
            pushToSchedule(...octavosFixtures);
        }
    }

    if (updatedCups.aperturaPlayoffs?.rounds?.length && !updatedCups.aperturaPlayoffs.winnerId) {
        const prevRoundsCount = updatedCups.aperturaPlayoffs.rounds.length;
        const nextPlayoffWeek = Math.min(20, Math.max(17, simulatedWeek) + 1);
        updatedCups.aperturaPlayoffs = advanceCupRound(updatedCups.aperturaPlayoffs, teams, nextPlayoffWeek, updatedSchedule, season);
        if (updatedCups.aperturaPlayoffs.rounds.length > prevRoundsCount) {
            const nextRound = updatedCups.aperturaPlayoffs.rounds[updatedCups.aperturaPlayoffs.rounds.length - 1];
            pushToSchedule(...nextRound.fixtures);
        }

        // Safety fallback: ensure final champion is crowned if final match completed
        if (!updatedCups.aperturaPlayoffs.winnerId && updatedCups.aperturaPlayoffs.rounds.length > 0) {
            const lastRound = updatedCups.aperturaPlayoffs.rounds[updatedCups.aperturaPlayoffs.rounds.length - 1];
            if (lastRound.fixtures?.length === 1 && lastRound.fixtures[0].result !== undefined) {
                const wId = determineCupWinner(lastRound.fixtures[0]);
                if (wId) {
                    updatedCups.aperturaPlayoffs.winnerId = wId;
                    updatedCups.aperturaPlayoffs.phase = 'finished';
                }
            }
        }
    }

    // 7. Argentine Playoffs (Torneo Clausura)
    if (simulatedWeek >= 36 && (!updatedCups.clausuraPlayoffs || !updatedCups.clausuraPlayoffs.rounds || updatedCups.clausuraPlayoffs.rounds.length === 0)) {
        const { zoneA, zoneB } = calculateTournamentStandings(updatedSchedule, 'Torneo_Clausura', teams);

        if (zoneA.length >= 8 && zoneB.length >= 8) {
            const octavosFixtures = generateArgentinePlayoffs(zoneA.slice(0, 8), zoneB.slice(0, 8), 'Playoffs_Clausura', 37);
            const seedRankByTeamId: Record<number, number> = {};
            zoneA.slice(0, 8).forEach((t, idx) => { seedRankByTeamId[t.id] = idx + 1; });
            zoneB.slice(0, 8).forEach((t, idx) => { seedRankByTeamId[t.id] = idx + 1; });
            updatedCups.clausuraPlayoffs = {
                id: 'clausura_playoffs',
                name: 'Playoffs Clausura',
                type: 'knockout',
                phase: 'knockout',
                rounds: [{ name: 'Round of 16', fixtures: octavosFixtures, completed: false }],
                currentRoundIndex: 0,
                seedRankByTeamId,
                statistics: { topScorers: [], championsHistory: updatedCups.clausuraPlayoffs?.statistics?.championsHistory || [] }
            };
            pushToSchedule(...octavosFixtures);
        }
    }

    if (updatedCups.clausuraPlayoffs?.rounds?.length && !updatedCups.clausuraPlayoffs.winnerId) {
        const prevRoundsCount = updatedCups.clausuraPlayoffs.rounds.length;
        const nextPlayoffWeek = Math.min(40, Math.max(37, simulatedWeek) + 1);
        updatedCups.clausuraPlayoffs = advanceCupRound(updatedCups.clausuraPlayoffs, teams, nextPlayoffWeek, updatedSchedule, season);
        if (updatedCups.clausuraPlayoffs.rounds.length > prevRoundsCount) {
            const nextRound = updatedCups.clausuraPlayoffs.rounds[updatedCups.clausuraPlayoffs.rounds.length - 1];
            pushToSchedule(...nextRound.fixtures);
        }

        // Safety fallback: ensure final champion is crowned if final match completed
        if (!updatedCups.clausuraPlayoffs.winnerId && updatedCups.clausuraPlayoffs.rounds.length > 0) {
            const lastRound = updatedCups.clausuraPlayoffs.rounds[updatedCups.clausuraPlayoffs.rounds.length - 1];
            if (lastRound.fixtures?.length === 1 && lastRound.fixtures[0].result !== undefined) {
                const wId = determineCupWinner(lastRound.fixtures[0]);
                if (wId) {
                    updatedCups.clausuraPlayoffs.winnerId = wId;
                    updatedCups.clausuraPlayoffs.phase = 'finished';
                }
            }
        }
    }

    // 8. Primera Nacional (Primer Ascenso y Reducido)
    if (simulatedWeek >= 34 && (!updatedCups.nacionalPrimerAscenso || !updatedCups.nacionalPrimerAscenso.rounds.length)) {
        const pnTable = leagueTables[LeagueId.PRIMERA_NACIONAL] || [];
        const zoneATeams = pnTable.filter(r => r.zone === 'A').map(r => teams.find(t => t.id === r.teamId)!).filter(Boolean);
        const zoneBTeams = pnTable.filter(r => r.zone === 'B').map(r => teams.find(t => t.id === r.teamId)!).filter(Boolean);

        if (zoneATeams.length >= 8 && zoneBTeams.length >= 8) {
            const finalPrimerAscensoFixture = generateNacionalPrimerAscenso(zoneATeams[0], zoneBTeams[0], 35);
            updatedCups.nacionalPrimerAscenso = {
                id: 'nacional_primer_ascenso',
                name: 'Final 1º Ascenso',
                type: 'knockout',
                phase: 'knockout',
                rounds: [{ name: 'Final', fixtures: [finalPrimerAscensoFixture], completed: false }],
                currentRoundIndex: 0,
                statistics: { topScorers: [], championsHistory: [] }
            };
            pushToSchedule(finalPrimerAscensoFixture);

            const reducidoPhase1Fixtures = generateNacionalReducidoPhase1(zoneATeams, zoneBTeams, 35);
            const sortedGeneralPn = [...pnTable].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor);
            const pnSeedRankByTeamId: Record<number, number> = {};
            sortedGeneralPn.forEach((r, idx) => { pnSeedRankByTeamId[r.teamId] = idx + 1; });
            updatedCups.nacionalReducido = {
                id: 'nacional_reducido',
                name: 'Torneo Reducido',
                type: 'knockout',
                phase: 'knockout',
                rounds: [{ name: 'Round of 16', fixtures: reducidoPhase1Fixtures, completed: false }],
                currentRoundIndex: 0,
                seedRankByTeamId: pnSeedRankByTeamId,
                statistics: { topScorers: [], championsHistory: [] }
            };
            pushToSchedule(...reducidoPhase1Fixtures);
        }
    }

    if (updatedCups.nacionalPrimerAscenso && !updatedCups.nacionalPrimerAscenso.winnerId) {
        const primerAscensoMatches = updatedSchedule.filter(m => m.competition === 'Nacional_Primer_Ascenso' && m.result !== undefined);
        const reducidoPhase1Matches = updatedSchedule.filter(m => m.competition === 'Nacional_Reducido' && m.result !== undefined);

        if (primerAscensoMatches.length > 0 && reducidoPhase1Matches.length >= 7 && updatedCups.nacionalReducido && updatedCups.nacionalReducido.rounds.length === 1) {
            const finalMatch = primerAscensoMatches[0];
            const winnerId = determineCupWinner(finalMatch);
            const loserId = winnerId === finalMatch.homeTeamId ? finalMatch.awayTeamId : finalMatch.homeTeamId;
            const loserTeam = teams.find(t => t.id === loserId)!;

            updatedCups.nacionalPrimerAscenso = {
                ...updatedCups.nacionalPrimerAscenso,
                winnerId: winnerId || undefined,
                rounds: [{ ...updatedCups.nacionalPrimerAscenso.rounds[0], completed: true }]
            };

            const winnersPhase1 = reducidoPhase1Matches.map(m => {
                const wId = determineCupWinner(m);
                return teams.find(t => t.id === wId)!;
            }).filter(Boolean);

            const cuartosFixtures = generateNacionalReducidoCuartos(
                winnersPhase1,
                loserTeam,
                36,
                updatedCups.nacionalReducido?.seedRankByTeamId
            );
            updatedCups.nacionalReducido = {
                ...updatedCups.nacionalReducido,
                rounds: [
                    { ...updatedCups.nacionalReducido.rounds[0], completed: true },
                    { name: 'Quarter-Final', fixtures: cuartosFixtures, completed: false }
                ],
                currentRoundIndex: 1
            };
            pushToSchedule(...cuartosFixtures);
        }
    }

    if (updatedCups.nacionalReducido?.rounds?.length && updatedCups.nacionalReducido.rounds.length > 1 && !updatedCups.nacionalReducido.winnerId) {
        const prevRoundsCount = updatedCups.nacionalReducido.rounds.length;
        const nextReducidoWeek = Math.min(38, Math.max(36, simulatedWeek) + 1);
        updatedCups.nacionalReducido = advanceCupRound(updatedCups.nacionalReducido, teams, nextReducidoWeek, updatedSchedule, season);
        if (updatedCups.nacionalReducido.rounds.length > prevRoundsCount) {
            const nextRound = updatedCups.nacionalReducido.rounds[updatedCups.nacionalReducido.rounds.length - 1];
            pushToSchedule(...nextRound.fixtures);
        }
    }

    // 6. Cleanup of any orphaned group-stage fixtures for cups that are already in knockout phase
    const cupsInKnockout = [
        { cup: updatedCups.copaLibertadores, comp: 'Copa_Libertadores' },
        { cup: updatedCups.copaSudamericana, comp: 'Copa_Sudamericana' },
        { cup: updatedCups.championsLeague, comp: 'Champions_League' },
        { cup: updatedCups.europaLeague, comp: 'Europa_League' },
        { cup: updatedCups.clubWorldCup, comp: 'Club_World_Cup' }
    ];

    cupsInKnockout.forEach(({ cup, comp }) => {
        if (cup && cup.phase === 'knockout') {
            const validKnockoutKeys = new Set<string>();
            cup.rounds?.forEach((r: CupRound) => {
                r.fixtures?.forEach((f: Match) => {
                    validKnockoutKeys.add(`${f.week}_${f.homeTeamId}_${f.awayTeamId}`);
                });
                r.secondLegFixtures?.forEach((f: Match) => {
                    validKnockoutKeys.add(`${f.week}_${f.homeTeamId}_${f.awayTeamId}`);
                });
            });

            for (let i = updatedSchedule.length - 1; i >= 0; i--) {
                const m = updatedSchedule[i];
                if (m.competition === comp && !m.result) {
                    const key = `${m.week}_${m.homeTeamId}_${m.awayTeamId}`;
                    if (!validKnockoutKeys.has(key)) {
                        updatedSchedule.splice(i, 1);
                        scheduleModified = true;
                    }
                }
            }
        }
    });

    // 9. Top-8 League Playoffs (MLS Cup Playoffs & Liguilla Liga MX)
    const top8PlayoffSpecs: Array<{
        key: 'mlsCupPlayoffs' | 'liguillaMx';
        id: string;
        name: string;
        comp: Match['competition'];
        leagueId: LeagueId;
        triggerWeek: number;
        maxWeek: number;
    }> = [
        { key: 'mlsCupPlayoffs', id: 'mls_cup_playoffs', name: 'MLS Cup Playoffs', comp: 'MLS_Cup_Playoffs', leagueId: LeagueId.MLS, triggerWeek: 34, maxWeek: 37 },
        { key: 'liguillaMx', id: 'liguilla_liga_mx', name: 'Liguilla Liga MX', comp: 'Liguilla_Liga_MX', leagueId: LeagueId.LIGA_MX, triggerWeek: 34, maxWeek: 37 },
    ];

    for (const spec of top8PlayoffSpecs) {
        const cupObj = updatedCups[spec.key];
        if (simulatedWeek >= spec.triggerWeek && (!cupObj || !cupObj.rounds || cupObj.rounds.length === 0)) {
            const table = leagueTables[spec.leagueId] || [];
            if (table.length >= 8) {
                const top8 = table.slice(0, 8);
                const seedRankByTeamId: Record<number, number> = {};
                top8.forEach((r, idx) => { seedRankByTeamId[r.teamId] = idx + 1; });
                const startWeek = spec.triggerWeek + 1;
                const qfPairs: [number, number][] = [[0, 7], [3, 4], [1, 6], [2, 5]];
                const qfFixtures: Match[] = qfPairs.map(([hIdx, aIdx]) => ({
                    week: startWeek,
                    homeTeamId: top8[hIdx].teamId,
                    awayTeamId: top8[aIdx].teamId,
                    competition: spec.comp,
                    isCupMatch: true,
                    isMidweek: false,
                }));
                updatedCups[spec.key] = {
                    id: spec.id,
                    name: spec.name,
                    type: 'knockout',
                    phase: 'knockout',
                    rounds: [{ name: 'Quarter-Finals', fixtures: qfFixtures, completed: false }],
                    currentRoundIndex: 0,
                    seedRankByTeamId,
                    statistics: { topScorers: [], championsHistory: cupObj?.statistics?.championsHistory || [] }
                };
                pushToSchedule(...qfFixtures);
            }
        } else if (cupObj?.rounds?.length && !cupObj.winnerId) {
            const prevRoundsCount = cupObj.rounds.length;
            const nextPlayoffWeek = Math.min(spec.maxWeek, Math.max(spec.triggerWeek + 1, simulatedWeek) + 1);
            const advanced = advanceCupRound(cupObj, teams, nextPlayoffWeek, updatedSchedule, season);
            updatedCups[spec.key] = advanced;
            if (advanced.rounds.length > prevRoundsCount) {
                const nextRound = advanced.rounds[advanced.rounds.length - 1];
                pushToSchedule(...nextRound.fixtures);
            }
            if (!advanced.winnerId && advanced.rounds.length > 0) {
                const lastRound = advanced.rounds[advanced.rounds.length - 1];
                if (lastRound.fixtures?.length === 1 && lastRound.fixtures[0].result !== undefined) {
                    const wId = determineCupWinner(lastRound.fixtures[0]);
                    if (wId) {
                        advanced.winnerId = wId;
                        advanced.phase = 'finished';
                    }
                }
            }
        }
    }

    // 10. European Promotion & Relegation Playoffs (Championship, Segunda España, Serie B, Bundesliga 16th vs 3rd)
    const euroPromoSpecs: Array<{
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

    for (const spec of euroPromoSpecs) {
        const cupObj = updatedCups[spec.key];
        if (simulatedWeek >= spec.triggerWeek && (!cupObj || !cupObj.rounds || cupObj.rounds.length === 0)) {
            const table = [...(leagueTables[spec.leagueId] || [])].sort((a, b) =>
                b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
            );
            if (table.length >= 6) {
                const pos3 = table[2].teamId;
                const pos4 = table[3].teamId;
                const pos5 = table[4].teamId;
                const pos6 = table[5].teamId;
                const leg1Week = spec.triggerWeek + 1;
                const leg2Week = spec.triggerWeek + 2;
                const leg1Fixtures: Match[] = [
                    { week: leg1Week, homeTeamId: pos6, awayTeamId: pos3, competition: spec.comp, isCupMatch: true, isMidweek: false },
                    { week: leg1Week, homeTeamId: pos5, awayTeamId: pos4, competition: spec.comp, isCupMatch: true, isMidweek: false },
                ];
                const leg2Fixtures: Match[] = [
                    { week: leg2Week, homeTeamId: pos3, awayTeamId: pos6, competition: spec.comp, isCupMatch: true, isMidweek: false },
                    { week: leg2Week, homeTeamId: pos4, awayTeamId: pos5, competition: spec.comp, isCupMatch: true, isMidweek: false },
                ];
                updatedCups[spec.key] = {
                    id: spec.id,
                    name: spec.name,
                    type: 'knockout',
                    phase: 'knockout',
                    rounds: [{ name: 'Semi-Finals', fixtures: leg1Fixtures, secondLegFixtures: leg2Fixtures, completed: false }],
                    currentRoundIndex: 0,
                    statistics: { topScorers: [], championsHistory: cupObj?.statistics?.championsHistory || [] }
                };
                pushToSchedule(...leg1Fixtures, ...leg2Fixtures);
            }
        } else if (cupObj?.rounds?.length && !cupObj.winnerId) {
            const prevRoundsCount = cupObj.rounds.length;
            const nextPlayoffWeek = Math.max(spec.triggerWeek + 3, simulatedWeek + 1);
            const advanced = advanceCupRound(cupObj, teams, nextPlayoffWeek, updatedSchedule, season);
            updatedCups[spec.key] = advanced;
            if (advanced.rounds.length > prevRoundsCount) {
                const nextRound = advanced.rounds[advanced.rounds.length - 1];
                pushToSchedule(...nextRound.fixtures, ...(nextRound.secondLegFixtures || []));
            }
        }
    }

    // Relegation Playoffs (16th Div1 vs 3rd Div2, two-legged): Bundesliga, Eredivisie, Primeira Liga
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
        const relCup = updatedCups[rSpec.key];
        if (simulatedWeek >= rSpec.triggerWeek && (!relCup || !relCup.rounds || relCup.rounds.length === 0)) {
            const d1Table = [...(leagueTables[rSpec.div1] || [])].sort((a, b) =>
                b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
            );
            const d2Table = [...(leagueTables[rSpec.div2] || [])].sort((a, b) =>
                b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
            );
            if (d1Table.length >= 16 && d2Table.length >= 3) {
                const div1_16 = d1Table[15].teamId;
                const div2_3 = d2Table[2].teamId;
                const leg1: Match = { week: rSpec.triggerWeek + 1, homeTeamId: div1_16, awayTeamId: div2_3, competition: rSpec.comp, isCupMatch: true, isMidweek: false };
                const leg2: Match = { week: rSpec.triggerWeek + 2, homeTeamId: div2_3, awayTeamId: div1_16, competition: rSpec.comp, isCupMatch: true, isMidweek: false };
                updatedCups[rSpec.key] = {
                    id: rSpec.id,
                    name: rSpec.name,
                    type: 'knockout',
                    phase: 'knockout',
                    rounds: [{ name: 'Final', fixtures: [leg1], secondLegFixtures: [leg2], completed: false }],
                    currentRoundIndex: 0,
                    statistics: { topScorers: [], championsHistory: relCup?.statistics?.championsHistory || [] }
                };
                pushToSchedule(leg1, leg2);
            }
        } else if (relCup?.rounds?.length && !relCup.winnerId) {
            updatedCups[rSpec.key] = advanceCupRound(relCup, teams, rSpec.triggerWeek + 2, updatedSchedule, season);
        }
    }

    return {
        updatedCups,
        updatedSchedule,
        cinematicEvents,
        scheduleModified
    };
}
