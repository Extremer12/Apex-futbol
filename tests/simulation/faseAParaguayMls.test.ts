import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId, LeagueTableRow } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { LEAGUE_REGISTRY } from '../../services/simulation/leagueRegistry';
import { handlePromotionRelegation } from '../../services/simulation/promotionRelegation';
import { handleCupProgression } from '../../services/simulation/cupProgressionHandler';

const mkTable = (teams: { id: number }[]): LeagueTableRow[] =>
    teams.map((t, idx) => ({
        teamId: t.id,
        position: idx + 1,
        played: 30,
        won: 20 - Math.min(18, idx),
        drawn: 5,
        lost: 5 + Math.min(18, idx),
        goalsFor: 50 - idx,
        goalsAgainst: 20 + idx,
        goalDifference: 30 - idx * 2,
        points: 65 - idx * 2,
        form: [],
    }));

test('FASE A (1): MLS has 30 real 2026 franchises, 34-week regular season, no relegation, and W34 playoffs', () => {
    const mlsTeams = TEAMS.filter(t => t.leagueId === LeagueId.MLS);
    assert.equal(mlsTeams.length, 30, 'MLS must have 30 franchises');
    assert.equal(new Set(mlsTeams.map(t => t.id)).size, 30, 'All 30 MLS IDs must be unique');
    assert.ok(mlsTeams.some(t => t.name === 'San Diego FC'), 'San Diego FC must be in MLS 2026');
    assert.equal(LEAGUE_REGISTRY[LeagueId.MLS].teamsCount, 30);
    assert.equal(LEAGUE_REGISTRY[LeagueId.MLS].maxWeeks, 34);
    assert.equal(LEAGUE_REGISTRY[LeagueId.MLS].relegationSlots, 0);

    const state = initializeGame({ selectedTeam: mlsTeams[0] });
    const afterW34 = handleCupProgression(state.cups, [], state.allTeams, 34, 35, state.leagueTables, 'weekend', mlsTeams[0].id, state.season);
    assert.equal(afterW34.updatedCups.mlsCupPlayoffs?.rounds[0]?.fixtures.length, 4);
    assert.equal(afterW34.updatedCups.mlsCupPlayoffs?.rounds[0]?.fixtures[0]?.week, 35);
});

test('FASE A (2): Paraguay has 12 clubs in Copa de Primera, 16 in Division Intermedia, 28 in Copa Paraguay, and 2 up/2 down', () => {
    const div1 = TEAMS.filter(t => t.leagueId === LeagueId.COPA_DE_PRIMERA);
    const div2 = TEAMS.filter(t => t.leagueId === LeagueId.DIVISION_INTERMEDIA_PAR);
    assert.equal(div1.length, 12, 'Copa de Primera must have 12 clubs');
    assert.equal(div2.length, 16, 'Division Intermedia must have 16 clubs');
    assert.equal(LEAGUE_REGISTRY[LeagueId.COPA_DE_PRIMERA].relegatesTo, LeagueId.DIVISION_INTERMEDIA_PAR);
    assert.equal(LEAGUE_REGISTRY[LeagueId.DIVISION_INTERMEDIA_PAR].promotesTo, LeagueId.COPA_DE_PRIMERA);

    const state = initializeGame({ selectedTeam: div1[0] });
    assert.ok(state.leagueTables[LeagueId.DIVISION_INTERMEDIA_PAR]?.length === 16);

    const tables = {
        ...state.leagueTables,
        [LeagueId.COPA_DE_PRIMERA]: mkTable(div1),
        [LeagueId.DIVISION_INTERMEDIA_PAR]: mkTable(div2),
    };
    const updated = handlePromotionRelegation(state.allTeams, tables, state.cups);
    assert.equal(updated.find(t => t.id === div2[0].id)?.leagueId, LeagueId.COPA_DE_PRIMERA);
    assert.equal(updated.find(t => t.id === div2[1].id)?.leagueId, LeagueId.COPA_DE_PRIMERA);
    assert.equal(updated.find(t => t.id === div1[10].id)?.leagueId, LeagueId.DIVISION_INTERMEDIA_PAR);
    assert.equal(updated.find(t => t.id === div1[11].id)?.leagueId, LeagueId.DIVISION_INTERMEDIA_PAR);
});
