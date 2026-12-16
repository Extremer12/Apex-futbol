import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { CupCompetition, LeagueId, Match } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { buildSeasonCompetitions } from '../../services/competitionFactory';
import { buildLibertadoresParticipants } from '../../services/libertadoresEngine';
import { buildSudamericanaParticipants } from '../../services/sudamericanaEngine';
import { hasExtraTimeBeforePenalties, isNeutralVenueMatch } from '../../services/competitionRules';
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
                    competition: 'Taca_de_Portugal',
                    isCupMatch: true,
                    isMidweek: true,
                    result: { homeScore: 2, awayScore: 1, scorers: [] },
                },
            ],
        },
    ],
    statistics: { topScorers: [], championsHistory: [] },
});

test('FASE 3 (1): Portugal & Netherlands cups qualify winners to Europa League and Supercups initialize in Week 1', () => {
    const porTeam = TEAMS.find(t => t.leagueId === LeagueId.PRIMEIRA_LIGA)!;
    const nedTeam = TEAMS.find(t => t.leagueId === LeagueId.EREDIVISIE)!;
    const state = initializeGame({ selectedTeam: porTeam });
    const allTeams = state.allTeams;

    assert.ok(state.cups.tacaPortugal, 'Taca de Portugal should exist');
    assert.ok(state.cups.supertacaPortugal, 'Supertaca Portugal should exist');
    assert.ok(state.cups.knvbBeker, 'KNVB Beker should exist');
    assert.ok(state.cups.johanCruyffShield, 'Johan Cruyff Shield should exist');

    // Pick clubs ranked low so they wouldn't be in CL/EL by league table
    const porPool = allTeams.filter(t => t.leagueId === LeagueId.PRIMEIRA_LIGA);
    const nedPool = allTeams.filter(t => t.leagueId === LeagueId.EREDIVISIE);
    const porCupWinner = porPool[porPool.length - 1];
    const nedCupWinner = nedPool[nedPool.length - 1];

    const nextSeason = buildSeasonCompetitions({
        allTeams,
        playerTeamId: porTeam.id,
        leagueTables: state.leagueTables,
        previousCups: {
            ...state.cups,
            tacaPortugal: mkCupWithWinner('taca_de_portugal', 'Taça de Portugal', porCupWinner.id, porTeam.id),
            knvbBeker: mkCupWithWinner('knvb_beker', 'KNVB Beker', nedCupWinner.id, nedTeam.id),
        },
        completedSeason: 2026,
        season: 2027,
    });

    const elIds = new Set(nextSeason.cups.europaLeague?.swissTable?.map(r => r.teamId) || []);
    assert.ok(elIds.has(porCupWinner.id), 'Taca de Portugal winner must qualify for Europa League');
    assert.ok(elIds.has(nedCupWinner.id), 'KNVB Beker winner must qualify for Europa League');
});

test('FASE 3 (2): PAR, URU & ECU cups + Supercups initialize and feed Libertadores/Sudamericana slots', () => {
    const parTeam = TEAMS.find(t => t.leagueId === LeagueId.COPA_DE_PRIMERA)!;
    const state = initializeGame({ selectedTeam: parTeam });
    const allTeams = state.allTeams;

    for (const key of ['copaParaguay', 'supercopaParaguay', 'copaUruguay', 'supercopaUruguay', 'copaEcuador', 'supercopaEcuador'] as const) {
        assert.ok(state.cups[key], `${key} should exist`);
    }

    const parWinner = allTeams.filter(t => t.leagueId === LeagueId.COPA_DE_PRIMERA).slice(-1)[0];
    const ecuWinner = allTeams.filter(t => t.leagueId === LeagueId.LIGA_ECUADOR).slice(-1)[0];
    const uruWinner = allTeams.filter(t => t.leagueId === LeagueId.LIGA_URUGUAYA).slice(-1)[0];

    const lib = buildLibertadoresParticipants({
        allTeams,
        leagueTables: state.leagueTables,
        copaParaguayWinnerId: parWinner.id,
        copaEcuadorWinnerId: ecuWinner.id,
        playerTeamId: parTeam.id,
    });
    assert.ok(lib.phase1Direct.some(t => t.id === parWinner.id), 'Copa Paraguay winner must enter Libertadores Phase 1');
    assert.ok(lib.phase1Direct.some(t => t.id === ecuWinner.id), 'Copa Ecuador winner must enter Libertadores Phase 1');

    const sud = buildSudamericanaParticipants({
        allTeams,
        leagueTables: state.leagueTables,
        copaUruguayWinnerId: uruWinner.id,
        libertadoresPhase3Losers: [],
        playerTeamId: parTeam.id,
    });
    assert.ok(sud.nationalPreliminaries.URU.some(t => t.id === uruWinner.id), 'Copa Uruguay winner must qualify for Sudamericana');
});

test('FASE 3 (3): MLS Cup Playoffs (W34 -> W37), Liguilla Liga MX (W34 -> W37), US Open Cup & Campeon de Campeones', () => {
    const mlsTeam = TEAMS.find(t => t.leagueId === LeagueId.MLS)!;
    const state = initializeGame({ selectedTeam: mlsTeam });
    const allTeams = state.allTeams;

    assert.ok(state.cups.usOpenCup, 'US Open Cup should exist');
    assert.ok(state.cups.campeonDeCampeones, 'Campeon de Campeones should exist');
    assert.equal(isNeutralVenueMatch('Campeon_de_Campeones', 'Final'), true);
    assert.equal(hasExtraTimeBeforePenalties('Campeon_de_Campeones', 'Final'), false);

    // Trigger MLS Cup Playoffs at Week 34
    const afterW34Mls = handleCupProgression(
        state.cups,
        [],
        allTeams,
        34,
        35,
        state.leagueTables,
        'weekend',
        mlsTeam.id,
        state.season
    );
    const mlsPlayoffs = afterW34Mls.updatedCups.mlsCupPlayoffs!;
    assert.equal(mlsPlayoffs.rounds.length, 1);
    assert.equal(mlsPlayoffs.rounds[0].name, 'Quarter-Finals');
    assert.equal(mlsPlayoffs.rounds[0].fixtures.length, 4);
    assert.equal(mlsPlayoffs.rounds[0].fixtures[0].week, 35);

    // Play QF -> SF -> Final
    const qfPlayed: Match[] = mlsPlayoffs.rounds[0].fixtures.map(f => ({ ...f, result: { homeScore: 2, awayScore: 1, scorers: [] } }));
    const afterQF = handleCupProgression(afterW34Mls.updatedCups, qfPlayed, allTeams, 35, 36, state.leagueTables, 'weekend', mlsTeam.id, state.season);
    assert.equal(afterQF.updatedCups.mlsCupPlayoffs?.rounds.length, 2);

    const sfPlayed: Match[] = afterQF.updatedCups.mlsCupPlayoffs!.rounds[1].fixtures.map(f => ({ ...f, result: { homeScore: 1, awayScore: 0, scorers: [] } }));
    const afterSF = handleCupProgression(afterQF.updatedCups, sfPlayed, allTeams, 36, 37, state.leagueTables, 'weekend', mlsTeam.id, state.season);
    assert.equal(afterSF.updatedCups.mlsCupPlayoffs?.rounds.length, 3);

    const finalFix = afterSF.updatedCups.mlsCupPlayoffs!.rounds[2].fixtures[0];
    const finalPlayed: Match = { ...finalFix, result: { homeScore: 3, awayScore: 2, scorers: [] } };
    const afterFinal = handleCupProgression(afterSF.updatedCups, [finalPlayed], allTeams, 37, 37, state.leagueTables, 'weekend', mlsTeam.id, state.season);
    assert.equal(afterFinal.updatedCups.mlsCupPlayoffs?.winnerId, finalFix.homeTeamId, 'MLS Cup Playoffs should crown champion');

    // Trigger Liguilla Liga MX at Week 34
    const afterW34 = handleCupProgression(
        state.cups,
        [],
        allTeams,
        34,
        35,
        state.leagueTables,
        'weekend',
        mlsTeam.id,
        state.season
    );
    const liguilla = afterW34.updatedCups.liguillaMx!;
    assert.equal(liguilla.rounds.length, 1);
    assert.equal(liguilla.rounds[0].fixtures.length, 4);
    assert.equal(liguilla.rounds[0].fixtures[0].week, 35);
});
