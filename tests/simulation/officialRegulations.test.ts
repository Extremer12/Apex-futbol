import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { CupCompetition, LeagueId, LeagueTableRow, Match, Team } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { computeArgentineInternationalQualification } from '../../services/argentinaRegulations';
import {
    getCupDrawMode,
    hasExtraTimeBeforePenalties,
    isNeutralVenueMatch,
    shouldRedrawCupRound
} from '../../services/competitionRules';
import { advanceCupRound, finalizeSeasonCompetitions } from '../../services/simulation/cupGenerator';
import { handleCupProgression } from '../../services/simulation/cupProgressionHandler';
import { handlePromotionRelegation } from '../../services/simulation/promotionRelegation';
import { simulateMatch } from '../../services/simulation/matchEngine';

const mkCup = (id: string, name: string, winnerId?: number): CupCompetition => ({
    id,
    name,
    type: 'knockout',
    phase: 'knockout',
    rounds: [],
    currentRoundIndex: 0,
    winnerId,
    statistics: { topScorers: [], championsHistory: [] },
});

const mkRow = (teamId: number, idx = 0): LeagueTableRow => ({
    teamId,
    position: idx + 1,
    played: 32,
    won: 20 - Math.min(18, idx),
    drawn: 6,
    lost: 6 + Math.min(18, idx),
    goalsFor: 45 - idx,
    goalsAgainst: 20 + idx,
    goalDifference: 25 - idx * 2,
    points: 66 - idx * 2,
    form: [],
});

test('REGULATIONS 1: Argentina gets 7 or 8 Libertadores slots when Argentine clubs win Libertadores and/or Sudamericana', () => {
    const argTeams = TEAMS.filter(t => t.leagueId === LeagueId.LIGA_ARGENTINA);
    assert.ok(argTeams.length >= 16, 'Need at least 16 Argentine top-flight teams');

    const table: LeagueTableRow[] = argTeams.map((t, idx) => ({
        ...mkRow(t.id, idx),
        zone: (idx % 2 === 0 ? 'A' : 'B') as 'A' | 'B',
    }));

    const aperturaWinner = argTeams[0].id;
    const clausuraWinner = argTeams[1].id;
    const copaArgWinner = argTeams[2].id;
    const libArgWinner = argTeams[9].id;
    const sudArgWinner = argTeams[10].id;
    const foreignTeamId = TEAMS.find(t => t.leagueId === LeagueId.BRASILEIRAO)!.id;

    // Base: 6 Libertadores + 6 Sudamericana
    const base = computeArgentineInternationalQualification(table, {
        aperturaPlayoffs: mkCup('apertura_playoffs', 'Playoffs Apertura', aperturaWinner),
        clausuraPlayoffs: mkCup('clausura_playoffs', 'Playoffs Clausura', clausuraWinner),
        copaArgentina: mkCup('copa_argentina', 'Copa Argentina', copaArgWinner),
        copaLibertadores: mkCup('copa_libertadores', 'Copa Libertadores', foreignTeamId),
        copaSudamericana: mkCup('copa_sudamericana', 'Copa Sudamericana', foreignTeamId),
    });
    assert.equal(base.libertadores.length, 6, 'Base Libertadores slots for Argentina should be 6');
    assert.equal(base.sudamericana.length, 6, 'Base Sudamericana slots for Argentina should be 6');

    // +1: Argentine club wins Libertadores
    const plusOneLib = computeArgentineInternationalQualification(table, {
        aperturaPlayoffs: mkCup('apertura_playoffs', 'Playoffs Apertura', aperturaWinner),
        clausuraPlayoffs: mkCup('clausura_playoffs', 'Playoffs Clausura', clausuraWinner),
        copaArgentina: mkCup('copa_argentina', 'Copa Argentina', copaArgWinner),
        copaLibertadores: mkCup('copa_libertadores', 'Copa Libertadores', libArgWinner),
        copaSudamericana: mkCup('copa_sudamericana', 'Copa Sudamericana', foreignTeamId),
    });
    assert.equal(plusOneLib.libertadores.length, 7, 'Argentine Libertadores champion should grant 7 slots');
    assert.ok(plusOneLib.libertadores.some(q => q.teamId === libArgWinner));
    assert.equal(plusOneLib.sudamericana.length, 6);

    // +1: Argentine club wins Sudamericana
    const plusOneSud = computeArgentineInternationalQualification(table, {
        aperturaPlayoffs: mkCup('apertura_playoffs', 'Playoffs Apertura', aperturaWinner),
        clausuraPlayoffs: mkCup('clausura_playoffs', 'Playoffs Clausura', clausuraWinner),
        copaArgentina: mkCup('copa_argentina', 'Copa Argentina', copaArgWinner),
        copaLibertadores: mkCup('copa_libertadores', 'Copa Libertadores', foreignTeamId),
        copaSudamericana: mkCup('copa_sudamericana', 'Copa Sudamericana', sudArgWinner),
    });
    assert.equal(plusOneSud.libertadores.length, 7, 'Argentine Sudamericana champion should grant 7 slots');
    assert.ok(plusOneSud.libertadores.some(q => q.teamId === sudArgWinner));
    assert.equal(plusOneSud.sudamericana.length, 6);

    // +2: Argentine clubs win BOTH Libertadores and Sudamericana
    const plusTwo = computeArgentineInternationalQualification(table, {
        aperturaPlayoffs: mkCup('apertura_playoffs', 'Playoffs Apertura', aperturaWinner),
        clausuraPlayoffs: mkCup('clausura_playoffs', 'Playoffs Clausura', clausuraWinner),
        copaArgentina: mkCup('copa_argentina', 'Copa Argentina', copaArgWinner),
        copaLibertadores: mkCup('copa_libertadores', 'Copa Libertadores', libArgWinner),
        copaSudamericana: mkCup('copa_sudamericana', 'Copa Sudamericana', sudArgWinner),
    });
    assert.equal(plusTwo.libertadores.length, 8, 'Argentine Libertadores + Sudamericana champions should grant 8 slots');
    assert.ok(plusTwo.libertadores.some(q => q.teamId === libArgWinner));
    assert.ok(plusTwo.libertadores.some(q => q.teamId === sudArgWinner));
    assert.equal(new Set(plusTwo.libertadores.map(q => q.teamId)).size, 8, 'Libertadores slots must be unique');
    assert.equal(plusTwo.sudamericana.length, 6);
    const libIds = new Set(plusTwo.libertadores.map(q => q.teamId));
    assert.equal(
        plusTwo.sudamericana.filter(q => libIds.has(q.teamId)).length,
        0,
        'Sudamericana slots must not overlap Libertadores slots'
    );
});

test('REGULATIONS 2: Fixed brackets vs round-by-round redraws and adjacent-pair progression', () => {
    const fixedIds = [
        'apertura_playoffs',
        'clausura_playoffs',
        'copa_argentina',
        'coppa_italia',
        'copa_libertadores',
        'copa_sudamericana',
        'champions_league',
        'europa_league',
        'club_world_cup',
    ];
    for (const id of fixedIds) {
        assert.equal(getCupDrawMode(id), 'fixed_bracket', `${id} must use fixed_bracket`);
        assert.equal(shouldRedrawCupRound(id, 0), false, `${id} must not redraw`);
    }

    for (const id of ['fa_cup', 'carabao_cup', 'copa_del_rey', 'dfb_pokal', 'nacional_reducido']) {
        assert.equal(shouldRedrawCupRound(id, 0), true, `${id} must redraw`);
    }

    // Verify fixed bracket adjacency in Copa_Argentina (M0 winner vs M1 winner, M2 winner vs M3 winner)
    const argTeams = TEAMS.filter(t => t.leagueId === LeagueId.LIGA_ARGENTINA).slice(0, 8);
    const qfFixtures: Match[] = [
        { week: 10, homeTeamId: argTeams[0].id, awayTeamId: argTeams[1].id, competition: 'Copa_Argentina', isCupMatch: true, isMidweek: true, result: { homeScore: 2, awayScore: 0 } },
        { week: 10, homeTeamId: argTeams[2].id, awayTeamId: argTeams[3].id, competition: 'Copa_Argentina', isCupMatch: true, isMidweek: true, result: { homeScore: 1, awayScore: 0 } },
        { week: 10, homeTeamId: argTeams[4].id, awayTeamId: argTeams[5].id, competition: 'Copa_Argentina', isCupMatch: true, isMidweek: true, result: { homeScore: 3, awayScore: 1 } },
        { week: 10, homeTeamId: argTeams[6].id, awayTeamId: argTeams[7].id, competition: 'Copa_Argentina', isCupMatch: true, isMidweek: true, result: { homeScore: 2, awayScore: 1 } },
    ];
    const cup: CupCompetition = {
        id: 'copa_argentina',
        name: 'Copa Argentina',
        type: 'knockout',
        phase: 'knockout',
        rounds: [{ name: 'Quarter-Finals', fixtures: qfFixtures, completed: false }],
        currentRoundIndex: 0,
        statistics: { topScorers: [], championsHistory: [] },
    };

    const nextCup = advanceCupRound(cup, TEAMS, 12, [], 2026);
    assert.equal(nextCup.rounds.length, 2);
    const semis = nextCup.rounds[1].fixtures;
    assert.equal(semis.length, 2);
    assert.deepEqual(
        [semis[0].homeTeamId, semis[0].awayTeamId].sort((a, b) => a - b),
        [argTeams[0].id, argTeams[2].id].sort((a, b) => a - b),
        'Semi 1 must pair Quarter 0 winner with Quarter 1 winner'
    );
    assert.deepEqual(
        [semis[1].homeTeamId, semis[1].awayTeamId].sort((a, b) => a - b),
        [argTeams[4].id, argTeams[6].id].sort((a, b) => a - b),
        'Semi 2 must pair Quarter 2 winner with Quarter 3 winner'
    );
});

test('REGULATIONS 3: 90m + direct penalties vs extra time and neutral venues', () => {
    assert.equal(hasExtraTimeBeforePenalties('Copa_Argentina', 'Final', true), false);
    assert.equal(hasExtraTimeBeforePenalties('Supercopa_Argentina', 'Final', true), false);
    assert.equal(hasExtraTimeBeforePenalties('UEFA_Super_Cup', 'Final', true), false);
    assert.equal(hasExtraTimeBeforePenalties('Playoffs_Apertura', 'Quarter-Finals', false), false);
    assert.equal(hasExtraTimeBeforePenalties('Playoffs_Apertura', 'Final', true), true);
    assert.equal(hasExtraTimeBeforePenalties('Copa_Libertadores', 'Semi-Finals', false), false);
    assert.equal(hasExtraTimeBeforePenalties('Copa_Libertadores', 'Final', true), true);
    assert.equal(hasExtraTimeBeforePenalties('Carabao_Cup', 'Quarter-Finals', false), false);
    assert.equal(hasExtraTimeBeforePenalties('Carabao_Cup', 'Semi-Finals', false), true);
    assert.equal(hasExtraTimeBeforePenalties('Trofeo_de_Campeones', 'Final', true), true);
    assert.equal(hasExtraTimeBeforePenalties('Supercopa_Internacional', 'Final', true), true);

    assert.equal(isNeutralVenueMatch('Copa_Argentina', 'Round 1', false), true);
    assert.equal(isNeutralVenueMatch('UEFA_Super_Cup', 'Final', true), true);
    assert.equal(isNeutralVenueMatch('Supercopa_Argentina', 'Final', true), true);
    assert.equal(isNeutralVenueMatch('Trofeo_de_Campeones', 'Final', true), true);
    assert.equal(isNeutralVenueMatch('Supercopa_Internacional', 'Final', true), true);

    // Verify skipExtraTime works cleanly on tied cup simulation
    const teamA = TEAMS.find(t => t.id === 701)!;
    const teamB = TEAMS.find(t => t.id === 702)!;
    const sim = simulateMatch(
        teamA,
        teamB,
        mkRow(teamA.id),
        mkRow(teamB.id),
        true,
        false,
        undefined,
        { isCup: true, skipExtraTime: true, isNeutralVenue: true } as any
    );
    assert.ok(sim.homeScore >= 0 && sim.awayScore >= 0);
    if (sim.homeScore === sim.awayScore) {
        assert.ok(sim.penalties, 'Tied cup match with skipExtraTime must resolve by penalties');
        assert.notEqual(sim.penalties.home, sim.penalties.away);
    }
});

test('REGULATIONS 4: Primera Nacional promotes exact Final 1er Ascenso & Reducido winners', () => {
    const arg1 = TEAMS.filter(t => t.leagueId === LeagueId.LIGA_ARGENTINA);
    const arg2 = TEAMS.filter(t => t.leagueId === LeagueId.PRIMERA_NACIONAL);
    const promotedA = arg2[4];
    const promotedB = arg2[7];

    const table1 = arg1.map((t, i) => ({
        ...mkRow(t.id, i),
        points: 100 - i * 3,
    }));
    const table2 = arg2.map((t, i) => ({
        ...mkRow(t.id, i),
        points: 80 - i * 2,
    }));

    const updatedTeams = handlePromotionRelegation(
        TEAMS.map(t => ({ ...t })),
        {
            [LeagueId.LIGA_ARGENTINA]: table1,
            [LeagueId.PRIMERA_NACIONAL]: table2,
        } as Record<LeagueId, LeagueTableRow[]>,
        {
            nacionalPrimerAscenso: mkCup('nacional_primer_ascenso', 'Final 1º Ascenso', promotedA.id),
            nacionalReducido: mkCup('nacional_reducido', 'Torneo Reducido', promotedB.id),
        }
    );

    const updatedPromotedA = updatedTeams.find((t: Team) => t.id === promotedA.id)!;
    const updatedPromotedB = updatedTeams.find((t: Team) => t.id === promotedB.id)!;
    assert.equal(updatedPromotedA.leagueId, LeagueId.LIGA_ARGENTINA, '1er Ascenso winner must promote');
    assert.equal(updatedPromotedB.leagueId, LeagueId.LIGA_ARGENTINA, 'Reducido winner must promote');
    assert.equal(
        updatedTeams.filter((t: Team) => t.leagueId === LeagueId.LIGA_ARGENTINA).length,
        arg1.length,
        'Liga Argentina team count must remain conserved'
    );
});

test('REGULATIONS 5: All 4 new Supercups initialize, schedule Supercopa Internacional, and crown winners', () => {
    const boca = TEAMS.find(t => t.id === 701) || TEAMS[0];
    const state = initializeGame({ selectedTeam: boca });
    const allTeams = state.allTeams || TEAMS;

    assert.ok(state.cups.uefaSuperCup, 'uefaSuperCup should initialize');
    assert.ok(state.cups.trofeoCampeones, 'trofeoCampeones should initialize');
    assert.ok(state.cups.supercopaArgentina, 'supercopaArgentina should initialize');
    assert.ok(state.cups.supercopaInternacional, 'supercopaInternacional should initialize');

    assert.equal(state.cups.uefaSuperCup.rounds[0].fixtures.length, 1);
    assert.equal(state.cups.trofeoCampeones.rounds[0].fixtures.length, 1);
    assert.equal(state.cups.supercopaArgentina.rounds[0].fixtures.length, 1);

    // Simulate Trofeo de Campeones W1 result and verify Supercopa Internacional gets scheduled dynamically
    const trofeoFix = state.cups.trofeoCampeones.rounds[0].fixtures[0];
    const playedTrofeo: Match = {
        ...trofeoFix,
        result: { homeScore: 2, awayScore: 1 }
    };
    const nextSchedule = state.schedule.map(m =>
        (m.competition === 'Trofeo_de_Campeones' && m.week === trofeoFix.week) ? playedTrofeo : m
    );
    const prog = handleCupProgression(
        state.cups,
        nextSchedule,
        allTeams,
        1,
        2,
        state.leagueTables,
        'midweek',
        state.team.id,
        state.season
    );

    assert.equal(prog.updatedCups.trofeoCampeones?.winnerId, trofeoFix.homeTeamId);
    assert.ok(
        (prog.updatedCups.supercopaInternacional?.rounds?.length || 0) === 1,
        'Supercopa Internacional should schedule once Trofeo de Campeones crowns champion'
    );
    assert.ok(
        prog.updatedSchedule.some(m => m.competition === 'Supercopa_Internacional'),
        'Supercopa Internacional fixture should be added to schedule'
    );

    // Finalize all competitions cleanly
    finalizeSeasonCompetitions(prog.updatedCups as Record<string, CupCompetition>, allTeams, prog.updatedSchedule, state.season);
    assert.ok(prog.updatedCups.uefaSuperCup?.winnerId, 'UEFA Super Cup must crown winner');
    assert.ok(prog.updatedCups.trofeoCampeones?.winnerId, 'Trofeo de Campeones must crown winner');
    assert.ok(prog.updatedCups.supercopaArgentina?.winnerId, 'Supercopa Argentina must crown winner');
    assert.ok(prog.updatedCups.supercopaInternacional?.winnerId, 'Supercopa Internacional must crown winner');
});
