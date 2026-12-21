import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId, LeagueTableRow } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { getSeasonSummaryData } from '../../services/seasonUtils';

const mkTable = (teams: { id: number }[]): LeagueTableRow[] =>
    teams.map((t, idx) => ({
        teamId: t.id,
        position: idx + 1,
        played: 38,
        won: 25 - Math.min(20, idx),
        drawn: 7,
        lost: 6 + Math.min(20, idx),
        goalsFor: 65 - idx,
        goalsAgainst: 25 + idx,
        goalDifference: 40 - idx * 2,
        points: 82 - idx * 2,
        form: [],
    }));

test('SEASON SUMMARY (1): Argentina returns 7 Libertadores clubs when Argentine club outside Top 6 wins Libertadores', () => {
    const boca = TEAMS.find(t => t.leagueId === LeagueId.LIGA_ARGENTINA)!;
    const state = initializeGame({ selectedTeam: boca });
    state.schedule = state.schedule.map(m => !m.isCupMatch ? { ...m, result: { homeScore: 1, awayScore: 1, events: [], scorers: [] } } : m);
    const argTeams = state.allTeams.filter(t => t.leagueId === LeagueId.LIGA_ARGENTINA);
    state.leagueTables[LeagueId.LIGA_ARGENTINA] = mkTable(argTeams);

    // 10th-place club wins Libertadores -> grants +1 slot (7 total)
    const tenthClub = argTeams[9];
    const braClub = state.allTeams.find(t => t.leagueId === LeagueId.BRASILEIRAO)!;
    state.cups.copaLibertadores = {
        ...state.cups.copaLibertadores,
        winnerId: tenthClub.id,
        phase: 'finished',
    };
    state.cups.copaSudamericana = {
        ...state.cups.copaSudamericana!,
        winnerId: braClub.id,
        phase: 'finished',
    };

    const summary = getSeasonSummaryData(state);
    assert.equal(summary.libertadoresQualified.length, 7, 'Must return all 7 Libertadores clubs without slicing to 6');
    assert.ok(summary.libertadoresQualified.some(t => t.id === tenthClub.id));
});

test('SEASON SUMMARY (2): Premier League populates Champions League (+1 EL winner) and Europa League (FA Cup + league)', () => {
    const ars = TEAMS.find(t => t.leagueId === LeagueId.PREMIER_LEAGUE)!;
    const state = initializeGame({ selectedTeam: ars });
    state.schedule = state.schedule.map(m => !m.isCupMatch ? { ...m, result: { homeScore: 1, awayScore: 1, events: [], scorers: [] } } : m);
    const engTeams = state.allTeams.filter(t => t.leagueId === LeagueId.PREMIER_LEAGUE);
    state.leagueTables[LeagueId.PREMIER_LEAGUE] = mkTable(engTeams);

    // 8th-place English club wins Europa League -> extra UCL spot (5 UCL clubs)
    const elChamp = engTeams[7];
    const espClub = state.allTeams.find(t => t.leagueId === LeagueId.LA_LIGA)!;
    state.cups.championsLeague = {
        ...state.cups.championsLeague,
        winnerId: espClub.id,
        phase: 'finished',
    };
    state.cups.europaLeague = {
        ...state.cups.europaLeague,
        winnerId: elChamp.id,
        phase: 'finished',
    };

    // 12th-place English club wins FA Cup -> Europa League spot + 5th place
    const faCupChamp = engTeams[11];
    state.cups.faCup = {
        ...state.cups.faCup,
        winnerId: faCupChamp.id,
        phase: 'finished',
    };

    const summary = getSeasonSummaryData(state);
    assert.equal(summary.championsLeagueQualified.length, 5, 'Top 4 + Europa League winner = 5 UCL clubs');
    assert.ok(summary.championsLeagueQualified.some(t => t.id === elChamp.id));
    assert.equal(summary.europaLeagueQualified.length, 2, 'FA Cup winner + 5th place = 2 UEL clubs');
    assert.ok(summary.europaLeagueQualified.some(t => t.id === faCupChamp.id));
    assert.ok(summary.europaLeagueQualified.some(t => t.id === engTeams[4].id));
});

test('SEASON SUMMARY (3): Argentine Supercups and UEFA Super Cup never remain Pendiente at season end', () => {
    const boca = TEAMS.find(t => t.leagueId === LeagueId.LIGA_ARGENTINA)!;
    const state = initializeGame({ selectedTeam: boca });

    // Simulate empty rounds (e.g. unscheduled or carried over)
    state.cups.trofeoCampeones = { ...state.cups.trofeoCampeones!, rounds: [], winnerId: undefined };
    state.cups.supercopaArgentina = { ...state.cups.supercopaArgentina!, rounds: [], winnerId: undefined };
    state.cups.supercopaInternacional = { ...state.cups.supercopaInternacional!, rounds: [], winnerId: undefined };
    state.cups.uefaSuperCup = { ...state.cups.uefaSuperCup!, rounds: [], winnerId: undefined };

    const summary = getSeasonSummaryData(state);
    for (const compId of ['TROFEO_DE_CAMPEONES', 'SUPERCOPA_ARGENTINA', 'SUPERCOPA_INTERNACIONAL', 'UEFA_SUPER_CUP']) {
        const item = summary.allChampions.find(c => c.competitionId === compId);
        assert.ok(item, `${compId} must be in allChampions`);
        assert.ok(item.team, `${compId} must have a crowned champion instead of Pendiente`);
    }
});
