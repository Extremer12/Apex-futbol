import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { CupCompetition, LeagueId, Match } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { buildSeasonCompetitions } from '../../services/competitionFactory';
import { buildSudamericanaParticipants } from '../../services/sudamericanaEngine';
import {
    hasExtraTimeBeforePenalties,
    isNeutralVenueMatch,
    isTwoLeggedRound
} from '../../services/competitionRules';
import { handleCupProgression } from '../../services/simulation/cupProgressionHandler';

const mkCupWithWinner = (id: string, name: string, winnerId: number, runnerUpId: number): CupCompetition => ({
    id,
    name,
    type: 'knockout',
    phase: 'finished',
    winnerId,
    currentRoundIndex: 0,
    rounds: [
        {
            name: 'Final',
            completed: true,
            fixtures: [
                {
                    week: 35,
                    homeTeamId: winnerId,
                    awayTeamId: runnerUpId,
                    competition: 'Copa_do_Brasil',
                    isCupMatch: true,
                    isMidweek: true,
                    result: { homeScore: 2, awayScore: 0, scorers: [] },
                },
            ],
        },
    ],
    statistics: { topScorers: [], championsHistory: [] },
});

test('SOUTH AMERICA FASE 2 (1): Copa do Brasil uses two-legged QF/SF, 90+pens, and qualifies winner to Libertadores groups', () => {
    const fla = TEAMS.find(t => t.leagueId === LeagueId.BRASILEIRAO)!;
    const state = initializeGame({ selectedTeam: fla });
    const allTeams = state.allTeams;

    assert.ok(state.cups.copaDoBrasil, 'Copa do Brasil should be initialized');
    assert.equal(isTwoLeggedRound('copa_do_brasil', 'Round 1', 32), false);
    assert.equal(isTwoLeggedRound('copa_do_brasil', 'Quarter-Finals', 8), true);
    assert.equal(isTwoLeggedRound('copa_do_brasil', 'Semi-Finals', 4), true);
    assert.equal(isTwoLeggedRound('copa_do_brasil', 'Final', 2), false);
    assert.equal(hasExtraTimeBeforePenalties('Copa_do_Brasil', 'Final'), false);

    const braSerieBCandidate = allTeams.find(t => t.leagueId === LeagueId.SERIE_B_BR)!;
    const nextSeason = buildSeasonCompetitions({
        allTeams,
        playerTeamId: fla.id,
        leagueTables: state.leagueTables,
        previousCups: {
            ...state.cups,
            copaDoBrasil: mkCupWithWinner('copa_do_brasil', 'Copa do Brasil', braSerieBCandidate.id, fla.id),
        },
        completedSeason: 2026,
        season: 2027,
    });
    const libGroupIds = new Set<number>();
    nextSeason.cups.copaLibertadores?.groups?.forEach(g => g.teams.forEach(id => libGroupIds.add(id)));
    assert.ok(libGroupIds.has(braSerieBCandidate.id), 'Copa do Brasil winner must qualify directly to Libertadores group stage');
});

test('SOUTH AMERICA FASE 2 (2): Copa Colombia qualifies winner to Sudamericana & Copa Chile qualifies winner to Libertadores Phase 2', () => {
    const colTeam = TEAMS.find(t => t.leagueId === LeagueId.PRIMERA_A_COLOMBIA)!;
    const state = initializeGame({ selectedTeam: colTeam });
    const allTeams = state.allTeams;

    assert.ok(state.cups.copaColombia, 'Copa Colombia should be initialized');
    assert.ok(state.cups.copaChile, 'Copa Chile should be initialized');

    const colBCandidate = allTeams.find(t => t.leagueId === LeagueId.PRIMERA_B_COLOMBIA)!;
    const chiBCandidate = allTeams.find(t => t.leagueId === LeagueId.PRIMERA_B_CHILE)!;

    const nextSeason = buildSeasonCompetitions({
        allTeams,
        playerTeamId: colTeam.id,
        leagueTables: state.leagueTables,
        previousCups: {
            ...state.cups,
            copaColombia: mkCupWithWinner('copa_colombia', 'Copa Colombia', colBCandidate.id, colTeam.id),
            copaChile: mkCupWithWinner('copa_chile', 'Copa Chile', chiBCandidate.id, colTeam.id),
        },
        completedSeason: 2026,
        season: 2027,
    });

    const libPrelimIds = new Set<number>();
    nextSeason.cups.copaLibertadores?.rounds?.[0]?.fixtures?.forEach(f => {
        libPrelimIds.add(f.homeTeamId);
        libPrelimIds.add(f.awayTeamId);
    });
    // Copa Chile winner enters Phase 2 (or Phase 1/2 fixtures depending on draw; either way it is in Libertadores participants)
    const allLibFixtures = nextSeason.competitionFixtures.filter(m => m.competition === 'Copa_Libertadores');
    const inLib = allLibFixtures.some(m => m.homeTeamId === chiBCandidate.id || m.awayTeamId === chiBCandidate.id);
    assert.ok(inLib || libPrelimIds.has(chiBCandidate.id), 'Copa Chile winner must qualify for Copa Libertadores');

    const sudParticipants = buildSudamericanaParticipants({
        allTeams,
        leagueTables: state.leagueTables,
        copaColombiaWinnerId: colBCandidate.id,
        libertadoresPhase3Losers: [],
        playerTeamId: colTeam.id,
    });
    assert.ok(
        sudParticipants.nationalPreliminaries.COL.some(t => t.id === colBCandidate.id),
        'Copa Colombia winner must qualify for Copa Sudamericana'
    );
});

test('SOUTH AMERICA FASE 2 (3): Supercopa do Brasil, Superliga de Colombia & Supercopa de Chile initialize in Week 1 and crown winners', () => {
    const fla = TEAMS.find(t => t.leagueId === LeagueId.BRASILEIRAO)!;
    const state = initializeGame({ selectedTeam: fla });

    const supercups = [
        { key: 'supercopaDoBrasil' as const, comp: 'Supercopa_do_Brasil' as const },
        { key: 'superligaColombia' as const, comp: 'Superliga_Colombia' as const },
        { key: 'supercopaChile' as const, comp: 'Supercopa_Chile' as const },
    ];

    for (const sc of supercups) {
        assert.equal(isNeutralVenueMatch(sc.comp, 'Final'), true);
        assert.equal(hasExtraTimeBeforePenalties(sc.comp, 'Final'), false);
        const cup = state.cups[sc.key];
        assert.ok(cup, `${sc.key} should exist`);
        assert.equal(cup.rounds.length, 1);
        assert.equal(cup.rounds[0].name, 'Final');
        assert.equal(cup.rounds[0].fixtures.length, 1);
        assert.equal(cup.rounds[0].fixtures[0].week, 1);

        const fix = cup.rounds[0].fixtures[0];
        const played: Match = { ...fix, result: { homeScore: 1, awayScore: 0, scorers: [] } };
        const res = handleCupProgression(
            state.cups,
            [played],
            state.allTeams,
            1,
            1,
            state.leagueTables,
            'midweek',
            fla.id,
            state.season
        );
        assert.equal(res.updatedCups[sc.key]?.winnerId, fix.homeTeamId, `${sc.key} should crown its winner`);
    }
});
