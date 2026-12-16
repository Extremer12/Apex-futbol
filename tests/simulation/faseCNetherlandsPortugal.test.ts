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
        played: 34,
        won: 22 - Math.min(20, idx),
        drawn: 6,
        lost: 6 + Math.min(20, idx),
        goalsFor: 58 - idx,
        goalsAgainst: 22 + idx,
        goalDifference: 36 - idx * 2,
        points: 72 - idx * 2,
        form: [],
    }));

test('FASE C (1): Netherlands has 18 clubs in Eredivisie, 20 in Eerste Divisie, 32-team KNVB Beker with 2nd div, and 2 direct + 16th vs 3rd Playoff', () => {
    const div1 = TEAMS.filter(t => t.leagueId === LeagueId.EREDIVISIE);
    const div2 = TEAMS.filter(t => t.leagueId === LeagueId.EERSTEDIVISIE);
    assert.equal(div1.length, 18, 'Eredivisie must have 18 clubs');
    assert.equal(div2.length, 20, 'Eerste Divisie must have 20 clubs');
    assert.equal(new Set([...div1, ...div2].map(t => t.id)).size, 38, 'All 38 Dutch club IDs must be unique');
    assert.equal(LEAGUE_REGISTRY[LeagueId.EREDIVISIE].teamsCount, 18);
    assert.equal(LEAGUE_REGISTRY[LeagueId.EREDIVISIE].maxWeeks, 34);
    assert.equal(LEAGUE_REGISTRY[LeagueId.EREDIVISIE].relegatesTo, LeagueId.EERSTEDIVISIE);
    assert.equal(LEAGUE_REGISTRY[LeagueId.EERSTEDIVISIE].teamsCount, 20);
    assert.equal(LEAGUE_REGISTRY[LeagueId.EERSTEDIVISIE].maxWeeks, 38);
    assert.equal(LEAGUE_REGISTRY[LeagueId.EERSTEDIVISIE].promotesTo, LeagueId.EREDIVISIE);

    const state = initializeGame({ selectedTeam: div1[0] });
    assert.equal(state.leagueTables[LeagueId.EREDIVISIE]?.length, 18);
    assert.equal(state.leagueTables[LeagueId.EERSTEDIVISIE]?.length, 20);

    const knvbIds = new Set(state.cups.knvbBeker?.rounds[0]?.fixtures.flatMap(f => [f.homeTeamId, f.awayTeamId]) ?? []);
    assert.equal(knvbIds.size, 32, 'KNVB Beker must draw a 32-team bracket from the 38-club pool');
    assert.ok([...knvbIds].some(id => div2.some(t => t.id === id)), 'KNVB Beker must include Eerste Divisie clubs');

    const stateDiv2 = initializeGame({ selectedTeam: div2[19] });
    const knvbDiv2Ids = new Set(stateDiv2.cups.knvbBeker?.rounds[0]?.fixtures.flatMap(f => [f.homeTeamId, f.awayTeamId]) ?? []);
    assert.ok(knvbDiv2Ids.has(div2[19].id), 'User Eerste Divisie club must always be included in KNVB Beker');

    const tables = {
        ...state.leagueTables,
        [LeagueId.EREDIVISIE]: mkTable(div1),
        [LeagueId.EERSTEDIVISIE]: mkTable(div2),
    };

    const afterW38 = handleCupProgression(state.cups, [], state.allTeams, 38, 39, tables, 'weekend', div1[0].id, state.season);
    const poRound = afterW38.updatedCups.eredivisieRelegationPlayoff?.rounds[0];
    assert.equal(poRound?.fixtures[0]?.homeTeamId, div1[15].id, '16th Eredivisie must play relegation playoff');
    assert.equal(poRound?.fixtures[0]?.awayTeamId, div2[2].id, '3rd Eerste Divisie must play relegation playoff');
    assert.equal(poRound?.secondLegFixtures?.length, 1, 'Eredivisie relegation playoff must be two-legged');

    // Simulate 3rd Eerste Divisie winning the playoff
    const cupsWithWinner = {
        ...afterW38.updatedCups,
        eredivisieRelegationPlayoff: {
            ...afterW38.updatedCups.eredivisieRelegationPlayoff!,
            winnerId: div2[2].id,
        },
    };
    const updated = handlePromotionRelegation(state.allTeams, tables, cupsWithWinner);
    assert.equal(updated.find(t => t.id === div2[0].id)?.leagueId, LeagueId.EREDIVISIE);
    assert.equal(updated.find(t => t.id === div2[1].id)?.leagueId, LeagueId.EREDIVISIE);
    assert.equal(updated.find(t => t.id === div2[2].id)?.leagueId, LeagueId.EREDIVISIE);
    assert.equal(updated.find(t => t.id === div1[15].id)?.leagueId, LeagueId.EERSTEDIVISIE);
    assert.equal(updated.find(t => t.id === div1[16].id)?.leagueId, LeagueId.EERSTEDIVISIE);
    assert.equal(updated.find(t => t.id === div1[17].id)?.leagueId, LeagueId.EERSTEDIVISIE);
});

test('FASE C (2): Portugal has 18 clubs in Primeira Liga, 18 in Liga Portugal 2, 32-team Taca de Portugal with 2nd div, and 2 direct + 16th vs 3rd Playoff', () => {
    const div1 = TEAMS.filter(t => t.leagueId === LeagueId.PRIMEIRA_LIGA);
    const div2 = TEAMS.filter(t => t.leagueId === LeagueId.LIGA_PORTUGAL_2);
    assert.equal(div1.length, 18, 'Primeira Liga must have 18 clubs');
    assert.equal(div2.length, 18, 'Liga Portugal 2 must have 18 clubs');
    assert.equal(new Set([...div1, ...div2].map(t => t.id)).size, 36, 'All 36 Portuguese club IDs must be unique');
    assert.equal(LEAGUE_REGISTRY[LeagueId.PRIMEIRA_LIGA].teamsCount, 18);
    assert.equal(LEAGUE_REGISTRY[LeagueId.PRIMEIRA_LIGA].maxWeeks, 34);
    assert.equal(LEAGUE_REGISTRY[LeagueId.PRIMEIRA_LIGA].relegatesTo, LeagueId.LIGA_PORTUGAL_2);
    assert.equal(LEAGUE_REGISTRY[LeagueId.LIGA_PORTUGAL_2].teamsCount, 18);
    assert.equal(LEAGUE_REGISTRY[LeagueId.LIGA_PORTUGAL_2].maxWeeks, 34);
    assert.equal(LEAGUE_REGISTRY[LeagueId.LIGA_PORTUGAL_2].promotesTo, LeagueId.PRIMEIRA_LIGA);

    const state = initializeGame({ selectedTeam: div1[0] });
    assert.equal(state.leagueTables[LeagueId.PRIMEIRA_LIGA]?.length, 18);
    assert.equal(state.leagueTables[LeagueId.LIGA_PORTUGAL_2]?.length, 18);

    const tacaIds = new Set(state.cups.tacaPortugal?.rounds[0]?.fixtures.flatMap(f => [f.homeTeamId, f.awayTeamId]) ?? []);
    assert.equal(tacaIds.size, 32, 'Taca de Portugal must draw a 32-team bracket from the 36-club pool');
    assert.ok([...tacaIds].some(id => div2.some(t => t.id === id)), 'Taca de Portugal must include Liga Portugal 2 clubs');

    const stateDiv2 = initializeGame({ selectedTeam: div2[17] });
    const tacaDiv2Ids = new Set(stateDiv2.cups.tacaPortugal?.rounds[0]?.fixtures.flatMap(f => [f.homeTeamId, f.awayTeamId]) ?? []);
    assert.ok(tacaDiv2Ids.has(div2[17].id), 'User Liga Portugal 2 club must always be included in Taca de Portugal');

    const tables = {
        ...state.leagueTables,
        [LeagueId.PRIMEIRA_LIGA]: mkTable(div1),
        [LeagueId.LIGA_PORTUGAL_2]: mkTable(div2),
    };

    const afterW34 = handleCupProgression(state.cups, [], state.allTeams, 34, 35, tables, 'weekend', div1[0].id, state.season);
    const poRound = afterW34.updatedCups.primeiraLigaRelegationPlayoff?.rounds[0];
    assert.equal(poRound?.fixtures[0]?.homeTeamId, div1[15].id, '16th Primeira Liga must play relegation playoff');
    assert.equal(poRound?.fixtures[0]?.awayTeamId, div2[2].id, '3rd Liga Portugal 2 must play relegation playoff');
    assert.equal(poRound?.secondLegFixtures?.length, 1, 'Primeira Liga relegation playoff must be two-legged');

    // Simulate 16th Primeira Liga winning the playoff (stays in Primeira Liga)
    const cupsWithStay = {
        ...afterW34.updatedCups,
        primeiraLigaRelegationPlayoff: {
            ...afterW34.updatedCups.primeiraLigaRelegationPlayoff!,
            winnerId: div1[15].id,
        },
    };
    const updated = handlePromotionRelegation(state.allTeams, tables, cupsWithStay);
    assert.equal(updated.find(t => t.id === div2[0].id)?.leagueId, LeagueId.PRIMEIRA_LIGA);
    assert.equal(updated.find(t => t.id === div2[1].id)?.leagueId, LeagueId.PRIMEIRA_LIGA);
    assert.equal(updated.find(t => t.id === div1[15].id)?.leagueId, LeagueId.PRIMEIRA_LIGA, '16th stays in Primeira Liga when winning playoff');
    assert.equal(updated.find(t => t.id === div2[2].id)?.leagueId, LeagueId.LIGA_PORTUGAL_2, '3rd stays in Liga Portugal 2 when losing playoff');
    assert.equal(updated.find(t => t.id === div1[16].id)?.leagueId, LeagueId.LIGA_PORTUGAL_2);
    assert.equal(updated.find(t => t.id === div1[17].id)?.leagueId, LeagueId.LIGA_PORTUGAL_2);
});
