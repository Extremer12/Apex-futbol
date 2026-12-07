import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import {
    findNextUserMatch,
    resolveMatchStageDetails,
    resolvePostMatchCompetitionView,
} from '../../services/matchdayHelpers';

test('Matchday Broadcast Helpers — findNextUserMatch, stage details, and post-match league/cup routing', () => {
    const boca = TEAMS.find(t => t.name.toLowerCase().includes('boca')) || TEAMS[0];
    const river = TEAMS.find(t => t.name.toLowerCase().includes('river')) || TEAMS[1];

    const state = initializeGame({
        selectedTeam: boca,
        playerProfile: {
            name: 'Julián Presi',
            age: 40,
            nationality: 'Argentina',
            experience: 100,
            style: 'Equilibrado',
        },
    });

    // 1. Regular turn with user match (set state to Boca's first scheduled match week)
    const firstUserMatch = state.schedule.find(m => m.homeTeamId === boca.id || m.awayTeamId === boca.id)!;
    assert.ok(firstUserMatch, 'Schedule should contain matches for user club');
    const activeTurnState = {
        ...state,
        currentWeek: firstUserMatch.week,
        currentTurn: firstUserMatch.isMidweek ? ('midweek' as const) : ('weekend' as const),
    };
    const foundMatch = findNextUserMatch(activeTurnState);
    assert.ok(foundMatch, 'Should find scheduled match on user active matchweek');
    const stageDetails = resolveMatchStageDetails(foundMatch!, activeTurnState);
    assert.equal(stageDetails.isPlayoffOrCup, false);

    // 2. Bye week returns undefined
    const byeState = {
        ...state,
        currentWeek: 99,
    };
    assert.equal(findNextUserMatch(byeState), undefined, 'Bye week without fixture returns undefined');

    // 3. Post-match League view auto-detects Zona A / Zona B and position climb
    const argRows = (state.leagueTables[LeagueId.LIGA_ARGENTINA] || []).map(r => ({ ...r }));
    const userRowPre = argRows.find(r => r.teamId === boca.id)!;
    const targetZone = userRowPre.zone || 'A';

    const updatedRows = argRows.map(r => {
        if (r.teamId === boca.id) {
            return { ...r, points: 30, played: 10, won: 10, goalDifference: 20 };
        }
        if (r.zone === targetZone) {
            return { ...r, points: 3, played: 10, won: 1, goalDifference: -5 };
        }
        return r;
    });

    const leaguePost = resolvePostMatchCompetitionView(state, {
        playerMatchResult: {
            homeTeamId: boca.id,
            awayTeamId: river.id,
            homeScore: 2,
            awayScore: 0,
            competition: 'Torneo_Apertura',
            week: 1,
            isMidweek: false,
        },
        updatedLeagueTables: {
            ...state.leagueTables,
            [LeagueId.LIGA_ARGENTINA]: updatedRows,
        },
        updatedCups: state.cups,
        updatedSchedule: state.schedule,
    });

    assert.equal(leaguePost.mode, 'LEAGUE');
    assert.equal(leaguePost.leagueId, LeagueId.LIGA_ARGENTINA);
    assert.equal(leaguePost.initialArgView, targetZone === 'B' ? 'ZONA_B' : 'ZONA_A');
    assert.match(leaguePost.impactHeadline, /^1\.º puesto/);

    // 4. Knockout Cup match (Libertadores Final) routes directly to CUP_BRACKET & bracket tab
    const cupUpdated = {
        ...state.cups,
        copaLibertadores: {
            ...(state.cups.copaLibertadores || {
                id: 'copa_libertadores',
                name: 'Copa Libertadores',
                type: 'groups' as const,
                rounds: [],
                currentRoundIndex: 0,
            }),
            phase: 'finished' as const,
            winnerId: boca.id,
            rounds: [
                {
                    name: 'Final',
                    completed: true,
                    fixtures: [
                        {
                            id: 'lib_final_2026',
                            week: 35,
                            isMidweek: true,
                            homeTeamId: boca.id,
                            awayTeamId: river.id,
                            competition: 'Copa_Libertadores' as const,
                            isCupMatch: true,
                            result: { homeScore: 2, awayScore: 1, scorers: [] },
                        },
                    ],
                },
            ],
        },
    };

    const cupPost = resolvePostMatchCompetitionView(state, {
        playerMatchResult: {
            homeTeamId: boca.id,
            awayTeamId: river.id,
            homeScore: 2,
            awayScore: 1,
            competition: 'Copa_Libertadores',
            week: 35,
            isMidweek: true,
        },
        updatedLeagueTables: state.leagueTables,
        updatedCups: cupUpdated,
        updatedSchedule: state.schedule,
    });

    assert.equal(cupPost.mode, 'CUP_BRACKET');
    assert.equal(cupPost.cupKey, 'copaLibertadores');
    assert.equal(cupPost.cupInitialTab, 'bracket');
    assert.match(cupPost.impactHeadline, /CAMPEÓN/i);

    // 5. Argentine Apertura Playoff match routes to ARG_PLAYOFF bracket view
    const playoffPost = resolvePostMatchCompetitionView(state, {
        playerMatchResult: {
            homeTeamId: boca.id,
            awayTeamId: river.id,
            homeScore: 1,
            awayScore: 0,
            competition: 'Playoffs_Apertura',
            week: 17,
            isMidweek: false,
        },
        updatedLeagueTables: state.leagueTables,
        updatedCups: {
            ...state.cups,
            aperturaPlayoffs: {
                id: 'apertura_playoffs',
                name: 'Playoffs Apertura',
                type: 'knockout',
                phase: 'knockout',
                currentRoundIndex: 0,
                rounds: [
                    {
                        name: 'Round of 16',
                        completed: true,
                        fixtures: [
                            {
                                week: 17,
                                homeTeamId: boca.id,
                                awayTeamId: river.id,
                                competition: 'Playoffs_Apertura',
                                isCupMatch: true,
                                result: { homeScore: 1, awayScore: 0 },
                            },
                        ],
                    },
                ],
            },
        },
        updatedSchedule: state.schedule,
    });

    assert.equal(playoffPost.mode, 'ARG_PLAYOFF');
    assert.equal(playoffPost.initialArgView, 'PLAYOFFS_APERTURA');
    assert.equal(playoffPost.cupInitialTab, 'bracket');
});
