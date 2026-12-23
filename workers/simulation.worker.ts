// Web Worker for match simulation
// This runs in a separate thread to prevent UI freezing

import { Team, LeagueTableRow, Match, Morale, LeagueId, COMPETITION_TO_CUP_KEY, CupKey, Player, PlayerMatchResult, GameState, WorldTransferRecord, NewsItem, Offer, CoachReport, CinematicEvent } from '../types';
import { simulateMatch, simulateMacroMatch } from '../services/simulation';
import { hasExtraTimeBeforePenalties, isNeutralVenueMatch } from '../services/competitionRules';
import { updateTeamMorale } from '../services/morale';
import { applyTurnSquadRecovery, decrementServedSuspensions, advanceScoutTargets } from './workerSquadRecovery';
import { handleCupProgression } from '../services/simulation/cupProgressionHandler';
import { detectCinematicEvents } from '../services/simulation/cinematicsDetector';
import { generateWeeklyNewsAndOffers } from '../services/simulation/simulationNewsHandler';
import { generateCoachReport } from '../services/gameLogic';
import { isTransferWindowOpen, simulateWeeklyAITransfers, calculateSquadPower } from '../services/squadProgressionService';
import { processMonthlySquadDevelopment } from '../services/playerProgressionEngine';
import { startNewSeason } from '../services/seasonManager';
import { calculateCupProgressRewards } from '../services/cupPrizes';
import { formatDate, formatCurrency } from '../utils';

export interface CompactPlayerDelta {
    id: number;
    condition: number;
    consecutiveMatches?: number;
    isInjured?: boolean;
    injuryWeeksRemaining?: number;
    isSuspended?: boolean;
    suspensionWeeksRemaining?: number;
    morale?: Player['morale'];
    stats?: Player['stats'];
}

export interface CompactTeamDelta {
    id: number;
    teamMorale?: Morale;
    players: CompactPlayerDelta[];
}

interface WorkerSessionState {
    sessionKey: string;
    allTeams: Team[];
    teamMap: Map<number, Team>;
    schedule: Match[];
    leagueTables: Record<LeagueId, LeagueTableRow[]>;
    cups: any;
    scoutedPlayerIds: Record<number, number>;
    playerTeamId: number;
    seasonHistory?: any[];
}

interface TurnSimulationContext {
    requestId?: string;
    currentWeek: number;
    currentTurn: 'weekend' | 'midweek';
    currentDate?: string | Date;
    season?: number;
    weekMatches?: Match[];
    schedule: Match[];
    leagueTables: Record<LeagueId, LeagueTableRow[]>;
    allTeams: Team[];
    playerTeam?: Team;
    playerTeamId: number;
    cups: any;
    finances: {
        weeklyIncome: number;
        weeklyWages: number;
        balance?: number;
        clubDirectives?: any;
    };
    scouts: any[];
    scoutedPlayerIds: Record<number, number>;
    cinematicQueue?: any[];
    youthAcademy?: any[];
    recentNewsHeadlines?: string[];
    seasonHistory?: any[];
    playerProfileName?: string;
    fanApprovalRating?: number;
    mandateIsElectionYear?: boolean;
    stadiumName?: string;
    balance?: number;
}

type SimulationInput =
    | {
        type: 'INIT_STATE';
        payload: {
            sessionKey: string;
            allTeams: Team[];
            schedule: Match[];
            leagueTables: Record<LeagueId, LeagueTableRow[]>;
            cups: any;
            scoutedPlayerIds: Record<number, number>;
            playerTeamId: number;
            seasonHistory?: any[];
        };
    }
    | {
        type: 'PATCH_STATE';
        payload: {
            sessionKey: string;
            modifiedTeams?: Team[];
            deletedTeamIds?: number[];
            schedule?: Match[];
            leagueTables?: Record<LeagueId, LeagueTableRow[]>;
            cups?: any;
            scoutedPlayerIds?: Record<number, number>;
            playerTeamId?: number;
        };
    }
    | {
        type: 'SIMULATE_TURN';
        payload: {
            requestId?: string;
            sessionKey: string;
            currentWeek: number;
            currentTurn: 'weekend' | 'midweek';
            currentDate?: string | Date;
            season?: number;
            playerTeamId: number;
            finances: {
                weeklyIncome: number;
                weeklyWages: number;
                clubDirectives?: any;
            };
            scouts: any[];
            cinematicQueue?: any[];
            youthAcademy?: any[];
            recentNewsHeadlines?: string[];
            playerProfileName?: string;
            fanApprovalRating?: number;
            mandateIsElectionYear?: boolean;
            stadiumName?: string;
            balance?: number;
        };
    }
    | {
        type: 'SIMULATE_WEEK';
        payload: TurnSimulationContext;
    }
    | {
        type: 'RUN_NEW_SEASON';
        payload: {
            requestId: string;
            gameState: GameState;
        };
    };

interface SimulationOutput {
    type: 'SIMULATION_COMPLETE';
    payload: {
        requestId?: string;
        modifiedTeams: Team[];
        teamDeltas?: CompactTeamDelta[];
        updatedAllTeams?: Team[];
        updatedWeekMatches: Match[];
        updatedSchedule?: Match[];
        newCupMatches?: Match[];
        updatedLeagueTables: Record<LeagueId, LeagueTableRow[]>;
        confidenceChange: number;
        playerMatchResult: PlayerMatchResult | null;
        updatedCups: GameState['cups'];
        updatedScoutedPlayerIds: Record<number, number>;
        newsToAdd?: NewsItem[];
        newOffers?: Offer[];
        coachReport?: CoachReport;
        cinematicEvents?: CinematicEvent[];
        cupPrizeMoney?: number;
        cupPrizeNotes?: string[];
        aiTransfers?: WorldTransferRecord[];
    };
}

let workerSession: WorkerSessionState | null = null;

async function runWeekSimulation(payload: TurnSimulationContext): Promise<{
    output: SimulationOutput;
    nextAllTeams: Team[];
    nextSchedule: Match[];
    nextLeagueTables: Record<LeagueId, LeagueTableRow[]>;
    nextCups: any;
    nextScoutedPlayerIds: Record<number, number>;
}> {
    const {
        requestId,
        currentWeek,
        currentTurn,
        currentDate,
        season,
        weekMatches,
        schedule,
        leagueTables,
        allTeams,
        playerTeam: inputPlayerTeam,
        playerTeamId,
        cups,
        finances,
        scouts,
        scoutedPlayerIds,
        cinematicQueue,
        youthAcademy,
        recentNewsHeadlines,
        seasonHistory,
        playerProfileName,
        fanApprovalRating,
        mandateIsElectionYear,
        stadiumName,
        balance
    } = payload;

    const effectivePlayerTeam = inputPlayerTeam || allTeams.find(t => t.id === playerTeamId) || allTeams[0];
    const nextWeek = currentWeek;
    const isMidweek = currentTurn === 'midweek';
    const newSchedule = schedule ? [...schedule] : [];

        // Create Maps for easier update
        const leagueMaps: Record<string, Map<number, LeagueTableRow>> = {};
        Object.keys(leagueTables).forEach(leagueId => {
            leagueMaps[leagueId] = new Map<number, LeagueTableRow>(
                leagueTables[leagueId as LeagueId].map(row => [row.teamId, { ...row, form: [...row.form] }])
            );
        });

        // Extract player team league for fast match routing
        const playerTeam = effectivePlayerTeam;
        const playerLeagueId = playerTeam?.leagueId;

        // Determine active official fixtures and clubs playing this turn BEFORE squad recovery/matches
        const indexedMatchesThisWeek: Array<{ match: Match; scheduleIndex: number }> = [];
        if (weekMatches) {
            for (const m of weekMatches) {
                const idx = newSchedule.findIndex(s =>
                    s === m ||
                    (s.week === m.week &&
                     !!s.isMidweek === !!m.isMidweek &&
                     s.homeTeamId === m.homeTeamId &&
                     s.awayTeamId === m.awayTeamId &&
                     (s.competition || '') === (m.competition || ''))
                );
                indexedMatchesThisWeek.push({ match: m, scheduleIndex: idx });
            }
        } else if (schedule) {
            for (let idx = 0; idx < newSchedule.length; idx++) {
                const m = newSchedule[idx];
                if (m.week === nextWeek && !!m.isMidweek === isMidweek) {
                    indexedMatchesThisWeek.push({ match: m, scheduleIndex: idx });
                }
            }
        }
        const updatedWeekMatches: Match[] = [];

        let updatedCups = { ...cups };

        const activeIndexedMatches = indexedMatchesThisWeek.filter(({ match }) => {
            if (match.result) return false;
            if (match.isCupMatch && match.competition) {
                const cupId = COMPETITION_TO_CUP_KEY[match.competition];
                const cup = cupId ? updatedCups[cupId] : null;
                if (cup && cup.phase === 'knockout') {
                    const isKnockoutFixture = cup.rounds?.some((r: any) =>
                        r.fixtures?.some((f: any) =>
                            ((f.id && match.id && f.id === match.id) ||
                            (f.homeTeamId === match.homeTeamId && f.awayTeamId === match.awayTeamId && f.week === match.week))
                        ) ||
                        r.secondLegFixtures?.some((f: any) =>
                            ((f.id && match.id && f.id === match.id) ||
                            (f.homeTeamId === match.homeTeamId && f.awayTeamId === match.awayTeamId && f.week === match.week))
                        )
                    );
                    if (!isKnockoutFixture) return false;
                }
            }
            return true;
        });

        const officialMatchTeamIds = new Set<number>();
        activeIndexedMatches.forEach(({ match: m }) => {
            officialMatchTeamIds.add(m.homeTeamId);
            officialMatchTeamIds.add(m.awayTeamId);
        });

        // Track pre-existing suspensions so red cards picked up DURING this turn's match aren't immediately expired
        const preExistingSuspendedIds = new Set<number>();
        for (let ti = 0; ti < allTeams.length; ti++) {
            const squad = allTeams[ti].squad;
            for (let pi = 0; pi < squad.length; pi++) {
                const p = squad[pi];
                if (p.isSuspended && (p.suspensionWeeksRemaining || 0) > 0) {
                    preExistingSuspendedIds.add(p.id);
                }
            }
        }

        // Track modified teams and structural roster mutations (transfers/regens/promotions) separately
        const modifiedTeamIds = new Set<number>();
        const structuralTeamIds = new Set<number>();

        // Lazy condition, injury & streak recovery between turns
        let { updatedAllTeams, recoveredPlayersByTeam } = applyTurnSquadRecovery(
            allTeams,
            isMidweek,
            officialMatchTeamIds,
            modifiedTeamIds
        );

        const userPlayedThisWeek = activeIndexedMatches.some(({ match: m }) => m.homeTeamId === playerTeamId || m.awayTeamId === playerTeamId);
        const weeklyNet = (finances.weeklyIncome - finances.weeklyWages) / 1_000_000;
        let confidenceChange = weeklyNet > 0 ? 1 : (userPlayedThisWeek ? -1 : 0);

        let playerMatchResult: PlayerMatchResult | null = null;

        // Pre-index teams for O(1) instant lookups
        const teamMap = new Map<number, Team>(updatedAllTeams.map(t => [t.id, t]));

        if (activeIndexedMatches.length > 0) {
            activeIndexedMatches.forEach(({ match: rawMatch, scheduleIndex }) => {
                const match = { ...rawMatch };
                if (match.result) return;

                const homeTeam = teamMap.get(match.homeTeamId);
                const awayTeam = teamMap.get(match.awayTeamId);
                if (!homeTeam || !awayTeam) return;

                modifiedTeamIds.add(match.homeTeamId);
                modifiedTeamIds.add(match.awayTeamId);

                let homeRow: LeagueTableRow | undefined;
                let awayRow: LeagueTableRow | undefined;

                if (!match.isCupMatch) {
                    const leagueId = homeTeam.leagueId;
                    if (leagueMaps[leagueId]) {
                        homeRow = leagueMaps[leagueId].get(match.homeTeamId);
                        awayRow = leagueMaps[leagueId].get(match.awayTeamId);
                    }
                }

                const dummyRow: LeagueTableRow = { teamId: 0, position: 0, played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0, form: [] };

                const isUserMatch = match.homeTeamId === playerTeamId || match.awayTeamId === playerTeamId;

                // Two-legged ties handling:
                // Check if this match is known to be Leg 1 or Leg 2 from cup rounds or match.leg
                let isKnownFirstLeg = match.leg === 1;
                let isKnownSecondLeg = match.leg === 2;
                let matchedLeg1Fixture: Match | undefined;

                if (match.isCupMatch) {
                    for (const cupKey of Object.keys(updatedCups)) {
                        const c = updatedCups[cupKey];
                        if (c?.rounds) {
                            for (const r of c.rounds) {
                                if (r.fixtures && r.secondLegFixtures && r.secondLegFixtures.length > 0) {
                                    // Check if match is in r.fixtures (Leg 1)
                                    const leg1Idx = r.fixtures.findIndex(f =>
                                        (f.id && match.id && f.id === match.id) ||
                                        (f.homeTeamId === match.homeTeamId && f.awayTeamId === match.awayTeamId && f.week === match.week)
                                    );
                                    if (leg1Idx !== -1) {
                                        isKnownFirstLeg = true;
                                        match.leg = 1;
                                        break;
                                    }

                                    // Check if match is in r.secondLegFixtures (Leg 2)
                                    const leg2Idx = r.secondLegFixtures.findIndex(f =>
                                        (f.id && match.id && f.id === match.id) ||
                                        (f.homeTeamId === match.homeTeamId && f.awayTeamId === match.awayTeamId && f.week === match.week)
                                    );
                                    if (leg2Idx !== -1) {
                                        isKnownSecondLeg = true;
                                        match.leg = 2;
                                        matchedLeg1Fixture = r.fixtures[leg2Idx];
                                        break;
                                    }
                                }
                            }
                        }
                        if (isKnownFirstLeg || isKnownSecondLeg) break;
                    }
                }

                let aggregateContext: { firstLegHomeScore: number; firstLegAwayScore: number } | undefined;
                if (isKnownSecondLeg) {
                    // Try to resolve Leg 1:
                    // 1. From matchedLeg1Fixture in cup rounds (and look up its latest result in newSchedule)
                    let leg1 = matchedLeg1Fixture;
                    if (leg1) {
                        const inSched = newSchedule.find(m =>
                            (leg1!.id && m.id && leg1!.id === m.id) ||
                            (m.homeTeamId === leg1!.homeTeamId && m.awayTeamId === leg1!.awayTeamId && m.week === leg1!.week)
                        );
                        if (inSched?.result) leg1 = inSched;
                    }

                    // 2. Fallback: search backwards in newSchedule for a prior knockout match between these two teams
                    if (!leg1 || !leg1.result) {
                        const candidates = newSchedule.filter(m =>
                            m.isCupMatch &&
                            m.competition?.toLowerCase() === match.competition?.toLowerCase() &&
                            m.week < match.week &&
                            m.result !== undefined &&
                            ((m.homeTeamId === match.awayTeamId && m.awayTeamId === match.homeTeamId) ||
                             (m.homeTeamId === match.homeTeamId && m.awayTeamId === match.awayTeamId))
                        );
                        // Prioritize candidate with leg === 1, or latest played match
                        leg1 = candidates.find(m => m.leg === 1) || candidates[candidates.length - 1];
                    }

                    if (leg1 && leg1.result) {
                        // In Leg 2: match.homeTeamId is host, match.awayTeamId is visitor
                        // Determine how many goals match.homeTeamId and match.awayTeamId scored in Leg 1:
                        const homeTeamGoalsInLeg1 = leg1.homeTeamId === match.homeTeamId ? leg1.result.homeScore : leg1.result.awayScore;
                        const awayTeamGoalsInLeg1 = leg1.homeTeamId === match.awayTeamId ? leg1.result.homeScore : leg1.result.awayScore;

                        aggregateContext = {
                            firstLegHomeScore: awayTeamGoalsInLeg1,
                            firstLegAwayScore: homeTeamGoalsInLeg1
                        };
                    }
                }

                // Determine if this match is a genuine elimination / knockout match (prórroga y penales)
                // First legs always end at 90'
                // Second legs only allow extra time/penalties if aggregateContext exists and aggregate is tied
                const compKey = match.competition?.toLowerCase();
                const isCupComp = !!match.isCupMatch && (
                    compKey === 'fa_cup' ||
                    compKey === 'carabao_cup' ||
                    compKey === 'copa_del_rey' ||
                    compKey === 'dfb_pokal' ||
                    compKey === 'coppa_italia' ||
                    compKey === 'copa_argentina' ||
                    compKey === 'copa_mx' ||
                    compKey === 'playoffs_apertura' ||
                    compKey === 'playoffs_clausura' ||
                    compKey === 'nacional_primer_ascenso' ||
                    compKey === 'nacional_reducido' ||
                    compKey === 'copa_intercontinental' ||
                    compKey === 'recopa_sudamericana' ||
                    (compKey === 'club_world_cup' && updatedCups['clubWorldCup']?.phase !== 'groups') ||
                    ((compKey === 'champions_league' || compKey === 'europa_league') && updatedCups[compKey === 'champions_league' ? 'championsLeague' : 'europaLeague']?.phase !== 'swiss') ||
                    (compKey === 'copa_libertadores' && updatedCups['copaLibertadores']?.phase !== 'groups') ||
                    (compKey === 'copa_sudamericana' && updatedCups['copaSudamericana']?.phase !== 'groups')
                );

                const isKnockoutMatch = !isKnownFirstLeg && isCupComp && (!isKnownSecondLeg || !!aggregateContext);

                // Resolve neutral venue & extra-time vs direct penalties from official competition rules
                let isNeutralFinal = false;
                let skipExtraTime = false;
                if (isKnockoutMatch) {
                    const cupKeyRef = match.competition ? COMPETITION_TO_CUP_KEY[match.competition] : undefined;
                    const cupObj = cupKeyRef ? updatedCups[cupKeyRef] : undefined;
                    const activeRoundName = (cupObj?.rounds?.[cupObj.currentRoundIndex]?.name || match.stageName || '').toLowerCase();
                    const isSingleFinal =
                        compKey === 'copa_intercontinental' ||
                        compKey === 'club_world_cup' ||
                        (activeRoundName.includes('final') &&
                            !activeRoundName.includes('semi') &&
                            !activeRoundName.includes('quarter') &&
                            !activeRoundName.includes('cuarto') &&
                            !activeRoundName.includes('octavo') &&
                            !activeRoundName.includes('16'));
                    isNeutralFinal = !isKnownSecondLeg && isNeutralVenueMatch(match.competition, activeRoundName, isSingleFinal);
                    skipExtraTime = !hasExtraTimeBeforePenalties(match.competition, activeRoundName, isSingleFinal);
                }

                const isUserLeagueMatch = !!(playerLeagueId && (homeTeam.leagueId === playerLeagueId || awayTeam.leagueId === playerLeagueId));

                // Use micro-simulation for matches involving the user or within the user's active league
                // Use fast Poisson macro-simulation for all other AI matches (foreign leagues and non-user cup ties) to optimize speed
                const useMacroSimulation = !isUserMatch && !isUserLeagueMatch;

                const result = useMacroSimulation
                    ? simulateMacroMatch(homeTeam, awayTeam, homeRow || dummyRow, awayRow || dummyRow, isKnockoutMatch, aggregateContext, { isNeutralVenue: isNeutralFinal, skipExtraTime })
                    : simulateMatch(homeTeam, awayTeam, homeRow || dummyRow, awayRow || dummyRow, isKnockoutMatch, isUserMatch, aggregateContext, { isNeutralVenue: isNeutralFinal, skipExtraTime });

                if (aggregateContext) {
                    match.aggregateScore = {
                        home: aggregateContext.firstLegAwayScore + result.homeScore,
                        away: aggregateContext.firstLegHomeScore + result.awayScore
                    };
                }

                const matchResultData = { 
                    homeScore: result.homeScore, 
                    awayScore: result.awayScore, 
                    ninetyMinScore: result.ninetyMinScore,
                    events: result.events, 
                    scorers: result.scorers,
                    cardEvents: result.cardEvents,
                    fairPlayDelta: result.fairPlayDelta,
                };

                const updatedMatch: Match = {
                    ...match,
                    result: matchResultData,
                    penalties: result.penalties
                };
                updatedWeekMatches.push(updatedMatch);

                if (scheduleIndex >= 0 && newSchedule[scheduleIndex]) {
                    newSchedule[scheduleIndex] = updatedMatch;
                }

                if (isUserMatch) {
                    playerMatchResult = {
                        homeTeamId: match.homeTeamId,
                        awayTeamId: match.awayTeamId,
                        competition: match.competition,
                        week: match.week,
                        isMidweek: !!match.isMidweek,
                        homeScore: result.homeScore,
                        awayScore: result.awayScore,
                        penalties: result.penalties,
                        events: result.events,
                        scorers: result.scorers,
                        leg: match.leg,
                        aggregateScore: match.aggregateScore,
                        stats: result.stats
                    };
                }

                if (!match.isCupMatch && homeRow && awayRow) {
                    homeRow.played++; awayRow.played++;
                    homeRow.goalsFor += result.homeScore; awayRow.goalsFor += result.awayScore;
                    homeRow.goalsAgainst += result.awayScore; awayRow.goalsAgainst += result.homeScore;
                    homeRow.goalDifference = homeRow.goalsFor - homeRow.goalsAgainst;
                    awayRow.goalDifference = awayRow.goalsFor - awayRow.goalsAgainst;

                    let homeResult: 'W' | 'D' | 'L', awayResult: 'W' | 'D' | 'L';

                    if (result.homeScore > result.awayScore) {
                        homeRow.won++; homeRow.points += 3; homeResult = 'W';
                        awayRow.lost++; awayResult = 'L';
                    } else if (result.awayScore > result.homeScore) {
                        awayRow.won++; awayRow.points += 3; awayResult = 'W';
                        homeRow.lost++; homeResult = 'L';
                    } else {
                        homeRow.drawn++; homeRow.points += 1; homeResult = 'D';
                        awayRow.drawn++; awayRow.points += 1; awayResult = 'D';
                    }
                    homeRow.form.unshift(homeResult);
                    awayRow.form.unshift(awayResult);

                    // Update historical promedios for Argentine league
                    homeRow.playedTotal = (homeRow.playedTotal || 0) + 1;
                    homeRow.pointsTotal = (homeRow.pointsTotal || 0) + (homeResult === 'W' ? 3 : homeResult === 'D' ? 1 : 0);
                    homeRow.promedio = Number((homeRow.pointsTotal / Math.max(1, homeRow.playedTotal)).toFixed(3));

                    awayRow.playedTotal = (awayRow.playedTotal || 0) + 1;
                    awayRow.pointsTotal = (awayRow.pointsTotal || 0) + (awayResult === 'W' ? 3 : awayResult === 'D' ? 1 : 0);
                    awayRow.promedio = Number((awayRow.pointsTotal / Math.max(1, awayRow.playedTotal)).toFixed(3));

                    homeTeam.teamMorale = updateTeamMorale(homeTeam.teamMorale, homeResult);
                    awayTeam.teamMorale = updateTeamMorale(awayTeam.teamMorale, awayResult);

                    if (homeTeam.id === playerTeamId) {
                        if (homeResult === 'W') {
                            confidenceChange += 2;
                            const winBonus = finances.clubDirectives?.winBonuses;
                            if (winBonus === 'high') {
                                confidenceChange += 1;
                                homeTeam.squad.forEach(p => {
                                    if (p.morale === 'Descontento') p.morale = 'Normal';
                                    else if (p.morale === 'Normal') p.morale = 'Contento';
                                    else if (p.morale === 'Contento') p.morale = 'Feliz';
                                });
                            } else if (winBonus === 'normal') {
                                homeTeam.squad.forEach(p => {
                                    if (p.morale === 'Descontento') p.morale = 'Normal';
                                    else if (p.morale === 'Normal' && Math.random() > 0.4) p.morale = 'Contento';
                                });
                            }
                        }
                        if (homeResult === 'D') confidenceChange -= 1;
                        if (homeResult === 'L') confidenceChange -= 4;
                    }
                    if (awayTeam.id === playerTeamId) {
                        if (awayResult === 'W') {
                            confidenceChange += 3;
                            const winBonus = finances.clubDirectives?.winBonuses;
                            if (winBonus === 'high') {
                                confidenceChange += 1;
                                awayTeam.squad.forEach(p => {
                                    if (p.morale === 'Descontento') p.morale = 'Normal';
                                    else if (p.morale === 'Normal') p.morale = 'Contento';
                                    else if (p.morale === 'Contento') p.morale = 'Feliz';
                                });
                            } else if (winBonus === 'normal') {
                                awayTeam.squad.forEach(p => {
                                    if (p.morale === 'Descontento') p.morale = 'Normal';
                                    else if (p.morale === 'Normal' && Math.random() > 0.4) p.morale = 'Contento';
                                });
                            }
                        }
                        if (awayResult === 'D') confidenceChange += 1;
                        if (awayResult === 'L') confidenceChange -= 2;
                    }
                } else if (match.isCupMatch) {
                    let homeResult: 'W' | 'D' | 'L';
                    let awayResult: 'W' | 'D' | 'L';

                    if (isKnownSecondLeg && aggregateContext) {
                        const homeAgg = aggregateContext.firstLegAwayScore + result.homeScore;
                        const awayAgg = aggregateContext.firstLegHomeScore + result.awayScore;
                        if (homeAgg > awayAgg) {
                            homeResult = 'W';
                            awayResult = 'L';
                        } else if (awayAgg > homeAgg) {
                            homeResult = 'L';
                            awayResult = 'W';
                        } else if (result.penalties) {
                            const homeWonPens = result.penalties.home > result.penalties.away;
                            homeResult = homeWonPens ? 'W' : 'L';
                            awayResult = homeWonPens ? 'L' : 'W';
                        } else {
                            homeResult = 'D';
                            awayResult = 'D';
                        }
                    } else if (result.homeScore > result.awayScore) {
                        homeResult = 'W';
                        awayResult = 'L';
                    } else if (result.awayScore > result.homeScore) {
                        homeResult = 'L';
                        awayResult = 'W';
                    } else if (result.penalties) {
                        const homeWonPens = result.penalties.home > result.penalties.away;
                        homeResult = homeWonPens ? 'W' : 'L';
                        awayResult = homeWonPens ? 'L' : 'W';
                    } else {
                        // Regular tie in group or league stage of cups
                        homeResult = 'D';
                        awayResult = 'D';
                    }

                    homeTeam.teamMorale = updateTeamMorale(homeTeam.teamMorale, homeResult);
                    awayTeam.teamMorale = updateTeamMorale(awayTeam.teamMorale, awayResult);

                    if (homeTeam.id === playerTeamId) {
                        if (homeResult === 'W') confidenceChange += 3;
                        if (homeResult === 'D') confidenceChange += 0;
                        if (homeResult === 'L') confidenceChange -= 2;
                    }
                    if (awayTeam.id === playerTeamId) {
                        if (awayResult === 'W') confidenceChange += 3;
                        if (awayResult === 'D') confidenceChange += 0;
                        if (awayResult === 'L') confidenceChange -= 2;
                    }

                    const cupId: CupKey = (match.competition && COMPETITION_TO_CUP_KEY[match.competition]) || 'faCup';

                    const currentCup = updatedCups[cupId];

                    if (currentCup) {
                        if (!currentCup.statistics) currentCup.statistics = { topScorers: [], topAssisters: [], championsHistory: [] };
                        if (!Array.isArray(currentCup.statistics.topScorers)) currentCup.statistics.topScorers = [];
                        if (!Array.isArray(currentCup.statistics.topAssisters)) currentCup.statistics.topAssisters = [];

                        // Helper to register cup assist
                        const recordCupAssist = (assisterPlayer: Player, team: Team) => {
                            if (!currentCup.statistics) return;
                            if (!currentCup.statistics.topAssisters) currentCup.statistics.topAssisters = [];
                            const existing = currentCup.statistics.topAssisters.find((a: any) => a && a.playerId === assisterPlayer.id);
                            if (existing) {
                                existing.assists++;
                            } else {
                                currentCup.statistics.topAssisters.push({
                                    playerId: assisterPlayer.id,
                                    playerName: assisterPlayer.name,
                                    teamId: team.id,
                                    teamName: team.name,
                                    assists: 1
                                });
                            }
                        };

                        // 1. Record authentic scorers & assisters from the match engine
                        if (result.scorers && result.scorers.length > 0) {
                            result.scorers.forEach((sc: { playerId: number; playerName: string; minute: number }) => {
                                const scoringTeam = homeTeam.squad.some(p => p.id === sc.playerId) ? homeTeam : awayTeam;
                                const existingScorer = currentCup.statistics.topScorers.find((s: any) => s && s.playerId === sc.playerId);
                                if (existingScorer) {
                                    existingScorer.goals++;
                                } else {
                                    currentCup.statistics.topScorers.push({
                                        playerId: sc.playerId,
                                        playerName: sc.playerName || 'Goleador',
                                        teamId: scoringTeam.id,
                                        teamName: scoringTeam.name || '',
                                        goals: 1
                                    });
                                }

                                // Look for assist in events or pick teammate
                                const eventForGoal = (result.events || []).find((e: string) => e.includes(`${sc.minute}'`) && e.includes('⚽'));
                                const assistMatch = eventForGoal?.match(/\(Asistencia de (.*?)\)/);
                                if (assistMatch && assistMatch[1]) {
                                    const assister = scoringTeam.squad.find(p => p.name === assistMatch[1]);
                                    if (assister) recordCupAssist(assister, scoringTeam);
                                } else if (Math.random() < 0.60) {
                                    const teammates = scoringTeam.squad.filter(p => p.id !== sc.playerId && (p.position === 'CEN' || p.position === 'DEL'));
                                    if (teammates.length > 0) {
                                        const assister = teammates[Math.floor(Math.random() * teammates.length)];
                                        recordCupAssist(assister, scoringTeam);
                                    }
                                }
                            });
                        } else if (result.homeScore > 0 || result.awayScore > 0) {
                            // Fallback only if scorers array was empty
                            const assignGoals = (team: Team, goals: number) => {
                                if (!team || goals <= 0) return;
                                const squad = Array.isArray(team.squad) ? team.squad.filter(p => p && p.id !== undefined) : [];
                                if (squad.length === 0) return;

                                const pool = squad.filter(p => p.position === 'DEL' || p.position === 'CEN');
                                const candidates = pool.length > 0 ? pool : squad;

                                for (let i = 0; i < goals; i++) {
                                    const scorer = candidates[Math.floor(Math.random() * candidates.length)] || candidates[0];
                                    if (!scorer || scorer.id === undefined) continue;
                                    const existingScorer = currentCup.statistics.topScorers.find((s: any) => s && s.playerId === scorer.id);
                                    if (existingScorer) {
                                        existingScorer.goals++;
                                    } else {
                                        currentCup.statistics.topScorers.push({
                                            playerId: scorer.id,
                                            playerName: scorer.name || 'Goleador',
                                            teamId: team.id,
                                            teamName: team.name || '',
                                            goals: 1
                                        });
                                    }

                                    if (Math.random() < 0.60) {
                                        const teammates = squad.filter(p => p.id !== scorer.id && (p.position === 'CEN' || p.position === 'DEL'));
                                        if (teammates.length > 0) {
                                            const assister = teammates[Math.floor(Math.random() * teammates.length)];
                                            recordCupAssist(assister, team);
                                        }
                                    }
                                }
                            };

                            assignGoals(homeTeam, result.homeScore);
                            assignGoals(awayTeam, result.awayScore);
                        }
                        
                        // European League Table & Swiss Fixtures Update
                        if (match.competition === 'Champions_League' || match.competition === 'Europa_League') {
                            if (currentCup.phase === 'swiss' && currentCup.swissTable) {
                                const homeEuRow = currentCup.swissTable.find((r: any) => r.teamId === match.homeTeamId);
                                const awayEuRow = currentCup.swissTable.find((r: any) => r.teamId === match.awayTeamId);
                                if (homeEuRow && awayEuRow) {
                                    homeEuRow.played++; awayEuRow.played++;
                                    homeEuRow.goalsFor += result.homeScore; awayEuRow.goalsFor += result.awayScore;
                                    homeEuRow.goalsAgainst += result.awayScore; awayEuRow.goalsAgainst += result.homeScore;
                                    homeEuRow.goalDifference = homeEuRow.goalsFor - homeEuRow.goalsAgainst;
                                    awayEuRow.goalDifference = awayEuRow.goalsFor - awayEuRow.goalsAgainst;
                                    if (result.homeScore > result.awayScore) { homeEuRow.won++; homeEuRow.points += 3; awayEuRow.lost++; }
                                    else if (result.awayScore > result.homeScore) { awayEuRow.won++; awayEuRow.points += 3; homeEuRow.lost++; }
                                    else { homeEuRow.drawn++; homeEuRow.points += 1; awayEuRow.drawn++; awayEuRow.points += 1; }
                                }
                            }

                            if (currentCup.swissFixtures) {
                                const sf = currentCup.swissFixtures.find((fix: any) =>
                                    (fix.id && fix.id === match.id) ||
                                    (fix.homeTeamId === match.homeTeamId && fix.awayTeamId === match.awayTeamId && fix.week === match.week)
                                );
                                if (sf) {
                                    sf.result = matchResultData;
                                    sf.penalties = result.penalties;
                                }
                            }
                        }

                        // Sync fixture in cup rounds if existing
                        if (currentCup.rounds) {
                            for (const round of currentCup.rounds) {
                                let f = round.fixtures?.find((fix: any) =>
                                    (fix.id && fix.id === match.id) ||
                                    (fix.homeTeamId === match.homeTeamId && fix.awayTeamId === match.awayTeamId && fix.week === match.week)
                                );
                                if (!f && round.secondLegFixtures) {
                                    f = round.secondLegFixtures.find((fix: any) =>
                                        (fix.id && fix.id === match.id) ||
                                        (fix.homeTeamId === match.homeTeamId && fix.awayTeamId === match.awayTeamId && fix.week === match.week)
                                    );
                                }
                                if (f) {
                                    f.result = matchResultData;
                                    f.penalties = result.penalties;
                                    f.aggregateScore = match.aggregateScore;
                                    if (match.leg) f.leg = match.leg;
                                    break;
                                }
                            }
                        }

                        // Copa Libertadores, Copa Sudamericana & Club World Cup Group Table & Fixtures Update
                        if ((match.competition === 'Copa_Libertadores' || match.competition === 'Copa_Sudamericana' || match.competition === 'Club_World_Cup') && currentCup.phase === 'groups' && currentCup.groups) {
                            for (const group of currentCup.groups) {
                                const gFix = group.fixtures?.find((fix: any) =>
                                    (fix.id && fix.id === match.id) ||
                                    (fix.homeTeamId === match.homeTeamId && fix.awayTeamId === match.awayTeamId && fix.week === match.week)
                                );
                                if (gFix) {
                                    gFix.result = matchResultData;
                                    gFix.penalties = result.penalties;
                                }

                                const homeLibRow = group.table?.find((r: any) => r.teamId === match.homeTeamId);
                                const awayLibRow = group.table?.find((r: any) => r.teamId === match.awayTeamId);
                                if (homeLibRow && awayLibRow) {
                                    homeLibRow.played++; awayLibRow.played++;
                                    homeLibRow.goalsFor += result.homeScore; awayLibRow.goalsFor += result.awayScore;
                                    homeLibRow.goalsAgainst += result.awayScore; awayLibRow.goalsAgainst += result.homeScore;
                                    homeLibRow.goalDifference = homeLibRow.goalsFor - homeLibRow.goalsAgainst;
                                    awayLibRow.goalDifference = awayLibRow.goalsFor - awayLibRow.goalsAgainst;
                                    if (result.homeScore > result.awayScore) { homeLibRow.won++; homeLibRow.points += 3; awayLibRow.lost++; }
                                    else if (result.awayScore > result.homeScore) { awayLibRow.won++; awayLibRow.points += 3; homeLibRow.lost++; }
                                    else { homeLibRow.drawn++; homeLibRow.points += 1; awayLibRow.drawn++; awayLibRow.points += 1; }
                                    break;
                                }
                            }
                        }

                        updatedCups[cupId] = currentCup;
                    }
                }
            });
        }

        // Decrement pre-existing suspensions by 1 ONLY for clubs that played an official match this turn
        updatedAllTeams = decrementServedSuspensions(
            updatedAllTeams,
            officialMatchTeamIds,
            preExistingSuspendedIds,
            modifiedTeamIds
        );

        // Scouting Progress Logic (Intelligent specialized scouting)
        const updatedScoutedPlayerIds = advanceScoutTargets(updatedAllTeams, scoutedPlayerIds, scouts);
        const newsToAdd: any[] = [];

        // Convert maps back to arrays and sort
        const updatedLeagueTables: Record<LeagueId, LeagueTableRow[]> = {} as any;
        Object.keys(leagueMaps).forEach(leagueId => {
            const table = Array.from(leagueMaps[leagueId].values());
            // Sort by points, then goal diff, then goals for
            table.sort((a, b) => {
                if (b.points !== a.points) return b.points - a.points;
                if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
                return b.goalsFor - a.goalsFor;
            });
            // Update positions
            table.forEach((row, index) => {
                row.position = index + 1;
            });
            updatedLeagueTables[leagueId as LeagueId] = table;
        });

        // =========================================================================
        // PIPELINE OFF-MAIN-THREAD: PROGRESSION, CINEMATICS, NEWS & COACH REPORT
        // =========================================================================

        const simulatedWeek = currentWeek;
        const newWeek = isMidweek ? currentWeek + 1 : currentWeek;
        // News items belong to the matchday being simulated (exact sync with gameLifecycleReducer)
        const newsDate = currentDate ? new Date(currentDate) : new Date();

        // 0. Live Weekly AI Transfer Market (Runs on weekends during open windows)
        const weeklyAiTransfers: WorldTransferRecord[] = [];
        if (!isMidweek && isTransferWindowOpen(simulatedWeek)) {
            const transferResult = simulateWeeklyAITransfers(
                updatedAllTeams,
                effectivePlayerTeam.id,
                4 + Math.floor(Math.random() * 4),
                season || 2026
            );

            for (const team of transferResult.updatedTeams) {
                const orig = teamMap.get(team.id);
                if (orig && (orig.squad.length !== team.squad.length || orig.budget !== team.budget)) {
                    modifiedTeamIds.add(team.id);
                    structuralTeamIds.add(team.id);
                }
            }
            updatedAllTeams = transferResult.updatedTeams;

            for (const transfer of transferResult.notableTransfers) {
                weeklyAiTransfers.push({
                    season: transfer.season || season || 2026,
                    playerName: transfer.playerName,
                    position: transfer.position,
                    rating: transfer.rating,
                    fromTeam: transfer.fromTeam,
                    toTeam: transfer.toTeam,
                    fee: transfer.fee,
                    isUserClub: false
                });
                const isBlockbuster = transfer.fee >= 25_000_000 || transfer.rating >= 85;
                newsToAdd.push({
                    id: `ai_transfer_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
                    headline: isBlockbuster
                        ? `Bombazo en el Mercado: ${transfer.toTeam} ficha a ${transfer.playerName} por ${formatCurrency(transfer.fee)}`
                        : `Mercado: ${transfer.playerName} refuerza a ${transfer.toTeam}`,
                    subheadline: `${transfer.position} de ${transfer.rating} OVR deja ${transfer.fromTeam} en una operación de ${formatCurrency(transfer.fee)}.`,
                    body: `${transfer.toTeam} cerró oficialmente la incorporación de ${transfer.playerName} (${transfer.position}, ${transfer.rating} OVR) procedente de ${transfer.fromTeam} a cambio de ${formatCurrency(transfer.fee)}.`,
                    date: formatDate(newsDate),
                    type: 'transfer',
                    badgeLabel: isBlockbuster ? 'BOMBAZO DE MERCADO' : 'FICHAJE OFICIAL',
                    statCallout: isBlockbuster
                        ? { label: 'Operación Internacional', value: formatCurrency(transfer.fee), detail: `${transfer.fromTeam} ➔ ${transfer.toTeam} (${transfer.rating} OVR)` }
                        : undefined,
                    sourceName: isBlockbuster ? 'Apex Global Wire' : 'Mercado Internacional',
                    isBreaking: transfer.fee >= 45_000_000,
                    tags: ['Mercado', transfer.toTeam],
                    playerId: transfer.playerId,
                    playerName: transfer.playerName,
                    playerPhoto: transfer.playerPhoto,
                    transferMeta: {
                        playerId: transfer.playerId,
                        playerName: transfer.playerName,
                        playerPhoto: transfer.playerPhoto,
                        position: transfer.position,
                        rating: transfer.rating,
                        fromTeamId: transfer.fromTeamId,
                        fromTeamName: transfer.fromTeam,
                        toTeamId: transfer.toTeamId,
                        toTeamName: transfer.toTeam,
                        fee: transfer.fee,
                        isUserClub: false,
                    }
                });
            }
        }

        // 0b. Periodic In-Season Player Development & Market Revaluation (Every 4 weeks)
        if (!isMidweek && simulatedWeek >= 8 && simulatedWeek % 4 === 0) {
            const devResult = processMonthlySquadDevelopment(updatedAllTeams, effectivePlayerTeam.id, simulatedWeek);
            updatedAllTeams = devResult.updatedTeams.map(t =>
                devResult.modifiedTeamIds.includes(t.id)
                    ? { ...t, squadPower: calculateSquadPower(t) }
                    : t
            );
            for (const tid of devResult.modifiedTeamIds) {
                modifiedTeamIds.add(tid);
                structuralTeamIds.add(tid);
            }
            if (devResult.userBreakouts.length > 0) {
                const topBreakout = devResult.userBreakouts[0];
                const extraCount = devResult.userBreakouts.length - 1;
                newsToAdd.push({
                    id: `dev_breakout_${Date.now()}_${topBreakout.playerId}`,
                    headline: extraCount > 0
                        ? `Progreso de Plantel: ${topBreakout.playerName} y ${extraCount} más suben su nivel`
                        : `Evolución en el Plantel: ${topBreakout.playerName} alcanza ${topBreakout.newRating} OVR`,
                    subheadline: `Los minutos en cancha y el rendimiento impulsan la cotización a ${formatCurrency(topBreakout.newValue)}.`,
                    body: devResult.userBreakouts
                        .slice(0, 4)
                        .map(b => `• ${b.playerName}: ${b.oldRating} → ${b.newRating} OVR (Valor: ${formatCurrency(b.newValue)})`)
                        .join('\n'),
                    date: formatDate(newsDate),
                    type: 'institutional',
                    sourceName: 'Informe del Cuerpo Técnico',
                    playerId: topBreakout.playerId,
                    playerName: topBreakout.playerName,
                });
            }
            if (devResult.userBenchComplaints.length > 0) {
                const topComplaint = devResult.userBenchComplaints[0];
                newsToAdd.push({
                    id: `ego_complaint_${Date.now()}_${topComplaint.playerId}`,
                    headline: topComplaint.requestedTransfer
                        ? `Vestuario tenso: ${topComplaint.playerName} (${topComplaint.rating} OVR) pide salir por falta de minutos`
                        : `Malestar en el plantel: ${topComplaint.playerName} reclama más protagonismo`,
                    subheadline: 'Las figuras relegadas al banco pierden moral y rendimiento.',
                    body: devResult.userBenchComplaints
                        .slice(0, 3)
                        .map(c => `• ${c.playerName} (${c.rating} OVR): ${c.morale}${c.requestedTransfer ? ' — declaró su deseo de ser transferido' : ''}`)
                        .join('\n'),
                    date: formatDate(newsDate),
                    type: 'warning',
                    sourceName: 'Vestuario Oficial',
                    playerId: topComplaint.playerId,
                    playerName: topComplaint.playerName,
                });
            }
        }

        // 1. Process Cup & Playoff Progression (Off-Main-Thread)
        const currentSchedule = newSchedule.length > 0 ? newSchedule : (schedule ? [...schedule] : []);

        const cupResult = handleCupProgression(
            updatedCups,
            currentSchedule,
            updatedAllTeams,
            simulatedWeek,
            newWeek,
            updatedLeagueTables,
            currentTurn,
            effectivePlayerTeam.id,
            season
        );
        updatedCups = cupResult.updatedCups;
        const finalSchedule = cupResult.updatedSchedule;

        // 2. Detect Champion & Achievement Cinematics + Round-by-round Cup Prizes (Off-Main-Thread)
        const justPlayedMatches = finalSchedule.filter(
            m => m.result !== undefined && m.week === simulatedWeek && !!m.isMidweek === isMidweek
        );
        const cupPrizeAward = calculateCupProgressRewards(
            cups,
            updatedCups,
            justPlayedMatches,
            updatedAllTeams,
            effectivePlayerTeam?.id
        );
        const cupPrizeNotes = cupPrizeAward.entries.map(e => `${e.competition}: ${e.reason} (+${formatCurrency(e.amount)})`);

        const contextualGameState: any = {
            team: effectivePlayerTeam,
            cups, // Original cups state before progression to compare championship triggers
            leagueTables: updatedLeagueTables,
            season: season || (currentDate ? new Date(currentDate).getFullYear() : 2026),
            cinematicQueue: cinematicQueue || [],
            allTeams: updatedAllTeams,
            currentWeek,
            currentTurn,
            currentDate: newsDate,
            schedule: finalSchedule,
            youthAcademy: youthAcademy || [],
            seasonHistory: seasonHistory || [],
            playerProfile: playerProfileName ? { name: playerProfileName } : undefined,
            fanApproval: fanApprovalRating !== undefined ? { rating: fanApprovalRating } : undefined,
            mandate: mandateIsElectionYear !== undefined ? { isElectionYear: mandateIsElectionYear } : undefined,
            stadium: stadiumName ? { name: stadiumName } : undefined,
            finances: { ...finances, balance: balance ?? 0 },
            newsFeed: (recentNewsHeadlines || []).map(headline => ({ headline }))
        };

        const celebrationCinematics = detectCinematicEvents(
            contextualGameState,
            updatedCups,
            updatedLeagueTables,
            simulatedWeek,
            newWeek,
            justPlayedMatches
        );

        const allWeeklyCinematics = [...cupResult.cinematicEvents, ...celebrationCinematics];

        // 3. Generate Weekly News & AI Transfer Offers (Off-Main-Thread)
        const { newsToAdd: generatedNews, generatedOffers } = await generateWeeklyNewsAndOffers(
            contextualGameState,
            finalSchedule,
            updatedAllTeams,
            playerMatchResult,
            simulatedWeek,
            newsDate,
            celebrationCinematics,
            isMidweek,
            {
                updatedCups,
                updatedLeagueTables
            }
        );

        // 4. Generate Coach Report (Off-Main-Thread)
        const coachReportContext: any = {
            ...contextualGameState,
            team: updatedAllTeams.find(t => t.id === effectivePlayerTeam.id) || effectivePlayerTeam,
            leagueTables: updatedLeagueTables,
            youthAcademy: youthAcademy || []
        };
        const coachReport = generateCoachReport(coachReportContext);

        // 5. Build Deltas for minimal postMessage serialization overhead
        // Send full Team only for player team or structural roster/transfer changes;
        // send compact stat/recovery deltas for the remaining modified clubs.
        if (effectivePlayerTeam) {
            modifiedTeamIds.add(effectivePlayerTeam.id);
            structuralTeamIds.add(effectivePlayerTeam.id);
        }
        const modifiedTeams: Team[] = [];
        const teamDeltas: CompactTeamDelta[] = [];

        for (let ti = 0; ti < updatedAllTeams.length; ti++) {
            const team = updatedAllTeams[ti];
            if (!modifiedTeamIds.has(team.id)) continue;

            if (structuralTeamIds.has(team.id)) {
                modifiedTeams.push(team);
                continue;
            }

            const teamPlayed = officialMatchTeamIds.has(team.id);
            const recSet = recoveredPlayersByTeam.get(team.id);
            const players: CompactPlayerDelta[] = [];

            for (let pi = 0; pi < team.squad.length; pi++) {
                const p = team.squad[pi];
                // Include every player if the team played an official match this turn,
                // or only players touched by recovery/suspension heal when the team had a bye.
                if (teamPlayed || recSet?.has(p.id) || (p.isSuspended || preExistingSuspendedIds.has(p.id))) {
                    players.push({
                        id: p.id,
                        condition: p.condition ?? 100,
                        consecutiveMatches: p.consecutiveMatches,
                        isInjured: p.isInjured,
                        injuryWeeksRemaining: p.injuryWeeksRemaining,
                        isSuspended: p.isSuspended,
                        suspensionWeeksRemaining: p.suspensionWeeksRemaining,
                        morale: p.morale,
                        stats: p.stats,
                    });
                }
            }

            teamDeltas.push({
                id: team.id,
                teamMorale: team.teamMorale,
                players,
            });
        }

        // If cup progression created or removed fixtures, send finalSchedule; otherwise send undefined to use week matches delta
        const originalScheduleCount = schedule ? schedule.length : 0;
        const scheduleChangedStructurally = Boolean(cupResult.scheduleModified) || finalSchedule.length !== originalScheduleCount;

        const output: SimulationOutput = {
            type: 'SIMULATION_COMPLETE',
            payload: {
                requestId,
                modifiedTeams,
                teamDeltas,
                updatedWeekMatches,
                updatedSchedule: scheduleChangedStructurally ? finalSchedule : undefined,
                updatedLeagueTables,
                confidenceChange,
                playerMatchResult,
                updatedCups,
                updatedScoutedPlayerIds,
                newsToAdd: [...newsToAdd, ...generatedNews],
                newOffers: generatedOffers,
                coachReport,
                cinematicEvents: allWeeklyCinematics,
                cupPrizeMoney: cupPrizeAward.totalPrizeMoney,
                cupPrizeNotes,
                aiTransfers: weeklyAiTransfers
            }
        };

        return {
            output,
            nextAllTeams: updatedAllTeams,
            nextSchedule: finalSchedule,
            nextLeagueTables: updatedLeagueTables,
            nextCups: updatedCups,
            nextScoutedPlayerIds: updatedScoutedPlayerIds
        };
}

// Stateful Worker message handler
self.onmessage = async (e: MessageEvent<SimulationInput>) => {
    const msg = e.data;

    if (msg.type === 'INIT_STATE') {
        const p = msg.payload;
        workerSession = {
            sessionKey: p.sessionKey,
            allTeams: p.allTeams,
            teamMap: new Map(p.allTeams.map(t => [t.id, t])),
            schedule: p.schedule,
            leagueTables: p.leagueTables,
            cups: p.cups,
            scoutedPlayerIds: p.scoutedPlayerIds || {},
            playerTeamId: p.playerTeamId,
            seasonHistory: p.seasonHistory || []
        };
        return;
    }

    if (msg.type === 'PATCH_STATE') {
        const p = msg.payload;
        if (!workerSession || workerSession.sessionKey !== p.sessionKey) {
            return;
        }

        if (p.modifiedTeams && p.modifiedTeams.length > 0) {
            const modMap = new Map<number, Team>(p.modifiedTeams.map(t => [t.id, t]));
            const nextTeams = workerSession.allTeams.map(t => modMap.get(t.id) || t);
            for (const mod of p.modifiedTeams) {
                if (!workerSession.teamMap.has(mod.id)) {
                    nextTeams.push(mod);
                }
                workerSession.teamMap.set(mod.id, mod);
            }
            workerSession.allTeams = nextTeams;
        }

        if (p.deletedTeamIds && p.deletedTeamIds.length > 0) {
            const delSet = new Set(p.deletedTeamIds);
            workerSession.allTeams = workerSession.allTeams.filter(t => !delSet.has(t.id));
            delSet.forEach(id => workerSession!.teamMap.delete(id));
        }

        if (p.schedule !== undefined) workerSession.schedule = p.schedule;
        if (p.leagueTables !== undefined) workerSession.leagueTables = p.leagueTables;
        if (p.cups !== undefined) workerSession.cups = p.cups;
        if (p.scoutedPlayerIds !== undefined) workerSession.scoutedPlayerIds = p.scoutedPlayerIds;
        if (p.playerTeamId !== undefined) workerSession.playerTeamId = p.playerTeamId;
        return;
    }

    if (msg.type === 'SIMULATE_TURN') {
        const p = msg.payload;
        if (!workerSession || workerSession.sessionKey !== p.sessionKey) {
            self.postMessage({
                type: 'STATE_SYNC_REQUIRED',
                payload: { requestId: p.requestId, sessionKey: p.sessionKey }
            });
            return;
        }

        const result = await runWeekSimulation({
            requestId: p.requestId,
            currentWeek: p.currentWeek,
            currentTurn: p.currentTurn,
            currentDate: p.currentDate,
            season: p.season,
            schedule: workerSession.schedule,
            leagueTables: workerSession.leagueTables,
            allTeams: workerSession.allTeams,
            playerTeam: workerSession.teamMap.get(p.playerTeamId),
            playerTeamId: p.playerTeamId,
            cups: workerSession.cups,
            finances: p.finances,
            scouts: p.scouts,
            scoutedPlayerIds: workerSession.scoutedPlayerIds,
            cinematicQueue: p.cinematicQueue,
            youthAcademy: p.youthAcademy,
            recentNewsHeadlines: p.recentNewsHeadlines,
            seasonHistory: workerSession.seasonHistory,
            playerProfileName: p.playerProfileName,
            fanApprovalRating: p.fanApprovalRating,
            mandateIsElectionYear: p.mandateIsElectionYear,
            stadiumName: p.stadiumName,
            balance: p.balance
        });

        workerSession.allTeams = result.nextAllTeams;
        workerSession.teamMap = new Map(result.nextAllTeams.map(t => [t.id, t]));
        workerSession.schedule = result.nextSchedule;
        workerSession.leagueTables = result.nextLeagueTables;
        workerSession.cups = result.nextCups;
        workerSession.scoutedPlayerIds = result.nextScoutedPlayerIds;
        workerSession.playerTeamId = p.playerTeamId;

        self.postMessage(result.output);
        return;
    }

    if (msg.type === 'SIMULATE_WEEK') {
        const result = await runWeekSimulation(msg.payload);
        self.postMessage(result.output);
        return;
    }

    if (msg.type === 'RUN_NEW_SEASON') {
        const { requestId, gameState } = msg.payload;
        try {
            const nextState = startNewSeason(gameState);
            self.postMessage({
                type: 'NEW_SEASON_COMPLETE',
                payload: { requestId, nextState }
            });
        } catch (err) {
            self.postMessage({
                type: 'NEW_SEASON_ERROR',
                payload: { requestId, error: err instanceof Error ? err.message : String(err) }
            });
        }
    }
};

export { };
