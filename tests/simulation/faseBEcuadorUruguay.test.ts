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

test('FASE B (1): Ecuador has 16 clubs in Serie A, 12 in Serie B, 28 in Copa Ecuador, and 2 up / 2 down', () => {
    const div1 = TEAMS.filter(t => t.leagueId === LeagueId.LIGA_ECUADOR);
    const div2 = TEAMS.filter(t => t.leagueId === LeagueId.SERIE_B_ECU);
    assert.equal(div1.length, 16, 'LigaPro Serie A must have 16 clubs');
    assert.equal(div2.length, 12, 'LigaPro Serie B must have 12 clubs');
    assert.equal(new Set([...div1, ...div2].map(t => t.id)).size, 28, 'All 28 Ecuadorian IDs must be unique');
    assert.equal(LEAGUE_REGISTRY[LeagueId.LIGA_ECUADOR].teamsCount, 16);
    assert.equal(LEAGUE_REGISTRY[LeagueId.LIGA_ECUADOR].maxWeeks, 30);
    assert.equal(LEAGUE_REGISTRY[LeagueId.LIGA_ECUADOR].relegatesTo, LeagueId.SERIE_B_ECU);
    assert.equal(LEAGUE_REGISTRY[LeagueId.SERIE_B_ECU].teamsCount, 12);
    assert.equal(LEAGUE_REGISTRY[LeagueId.SERIE_B_ECU].maxWeeks, 22);
    assert.equal(LEAGUE_REGISTRY[LeagueId.SERIE_B_ECU].promotesTo, LeagueId.LIGA_ECUADOR);

    const state = initializeGame({ selectedTeam: div1[0] });
    assert.equal(state.leagueTables[LeagueId.LIGA_ECUADOR]?.length, 16);
    assert.equal(state.leagueTables[LeagueId.SERIE_B_ECU]?.length, 12);
    const ecuCupIds = new Set(state.cups.copaEcuador?.rounds[0]?.fixtures.flatMap(f => [f.homeTeamId, f.awayTeamId]) ?? []);
    assert.equal(ecuCupIds.size, 16, 'Copa Ecuador must draw a 16-team bracket from the 28-club pool');
    assert.ok([...ecuCupIds].some(id => div2.some(t => t.id === id)), 'Copa Ecuador must include Serie B clubs');
    const stateDiv2 = initializeGame({ selectedTeam: div2[11] });
    const ecuCupDiv2Ids = new Set(stateDiv2.cups.copaEcuador?.rounds[0]?.fixtures.flatMap(f => [f.homeTeamId, f.awayTeamId]) ?? []);
    assert.ok(ecuCupDiv2Ids.has(div2[11].id), 'User Serie B club must always be included in Copa Ecuador');

    const tables = {
        ...state.leagueTables,
        [LeagueId.LIGA_ECUADOR]: mkTable(div1),
        [LeagueId.SERIE_B_ECU]: mkTable(div2),
    };
    const updated = handlePromotionRelegation(state.allTeams, tables, state.cups);
    assert.equal(updated.find(t => t.id === div2[0].id)?.leagueId, LeagueId.LIGA_ECUADOR);
    assert.equal(updated.find(t => t.id === div2[1].id)?.leagueId, LeagueId.LIGA_ECUADOR);
    assert.equal(updated.find(t => t.id === div1[14].id)?.leagueId, LeagueId.SERIE_B_ECU);
    assert.equal(updated.find(t => t.id === div1[15].id)?.leagueId, LeagueId.SERIE_B_ECU);
});

test('FASE B (2): Uruguay has 16 clubs in 1a, 14 in 2a, 30 in Copa AUF Uruguay, and 2 direct + Playoff (3rd-6th) promotion', () => {
    const div1 = TEAMS.filter(t => t.leagueId === LeagueId.LIGA_URUGUAYA);
    const div2 = TEAMS.filter(t => t.leagueId === LeagueId.SEGUNDA_DIVISION_URU);
    assert.equal(div1.length, 16, 'Liga AUF Uruguaya must have 16 clubs');
    assert.equal(div2.length, 14, 'Segunda Division Profesional must have 14 clubs');
    assert.equal(new Set([...div1, ...div2].map(t => t.id)).size, 30, 'All 30 Uruguayan IDs must be unique');
    assert.equal(LEAGUE_REGISTRY[LeagueId.LIGA_URUGUAYA].teamsCount, 16);
    assert.equal(LEAGUE_REGISTRY[LeagueId.LIGA_URUGUAYA].maxWeeks, 30);
    assert.equal(LEAGUE_REGISTRY[LeagueId.LIGA_URUGUAYA].relegationSlots, 3);
    assert.equal(LEAGUE_REGISTRY[LeagueId.LIGA_URUGUAYA].relegatesTo, LeagueId.SEGUNDA_DIVISION_URU);
    assert.equal(LEAGUE_REGISTRY[LeagueId.SEGUNDA_DIVISION_URU].teamsCount, 14);
    assert.equal(LEAGUE_REGISTRY[LeagueId.SEGUNDA_DIVISION_URU].maxWeeks, 26);
    assert.equal(LEAGUE_REGISTRY[LeagueId.SEGUNDA_DIVISION_URU].promotionSlots, 3);
    assert.equal(LEAGUE_REGISTRY[LeagueId.SEGUNDA_DIVISION_URU].promotesTo, LeagueId.LIGA_URUGUAYA);

    const state = initializeGame({ selectedTeam: div1[0] });
    assert.equal(state.leagueTables[LeagueId.LIGA_URUGUAYA]?.length, 16);
    assert.equal(state.leagueTables[LeagueId.SEGUNDA_DIVISION_URU]?.length, 14);
    const uruCupIds = new Set(state.cups.copaUruguay?.rounds[0]?.fixtures.flatMap(f => [f.homeTeamId, f.awayTeamId]) ?? []);
    assert.equal(uruCupIds.size, 16, 'Copa AUF Uruguay must draw a 16-team bracket from the 30-club pool');
    assert.ok([...uruCupIds].some(id => div2.some(t => t.id === id)), 'Copa AUF Uruguay must include Segunda Division clubs');
    const stateDiv2 = initializeGame({ selectedTeam: div2[13] });
    const uruCupDiv2Ids = new Set(stateDiv2.cups.copaUruguay?.rounds[0]?.fixtures.flatMap(f => [f.homeTeamId, f.awayTeamId]) ?? []);
    assert.ok(uruCupDiv2Ids.has(div2[13].id), 'User Segunda Division club must always be included in Copa AUF Uruguay');

    const tables = {
        ...state.leagueTables,
        [LeagueId.LIGA_URUGUAYA]: mkTable(div1),
        [LeagueId.SEGUNDA_DIVISION_URU]: mkTable(div2),
    };

    const afterW26 = handleCupProgression(state.cups, [], state.allTeams, 26, 27, tables, 'weekend', div1[0].id, state.season);
    const poRound0 = afterW26.updatedCups.uruguayPlayoffs?.rounds[0];
    assert.equal(poRound0?.fixtures.length, 2, 'Uruguay Playoffs Semi-Finals Ida must have 2 fixtures');
    assert.equal(poRound0?.secondLegFixtures?.length, 2, 'Uruguay Playoffs Semi-Finals Vuelta must have 2 fixtures');
    assert.equal(poRound0?.fixtures[0]?.week, 27);
    assert.equal(poRound0?.secondLegFixtures?.[0]?.week, 28);

    // Simulate 5th place (div2[4]) winning the playoff
    const cupsWithPoWinner = {
        ...afterW26.updatedCups,
        uruguayPlayoffs: {
            ...afterW26.updatedCups.uruguayPlayoffs!,
            winnerId: div2[4].id,
        },
    };
    const updated = handlePromotionRelegation(state.allTeams, tables, cupsWithPoWinner);
    assert.equal(updated.find(t => t.id === div2[0].id)?.leagueId, LeagueId.LIGA_URUGUAYA);
    assert.equal(updated.find(t => t.id === div2[1].id)?.leagueId, LeagueId.LIGA_URUGUAYA);
    assert.equal(updated.find(t => t.id === div2[4].id)?.leagueId, LeagueId.LIGA_URUGUAYA, 'Playoff winner (5th) must promote');
    assert.equal(updated.find(t => t.id === div2[2].id)?.leagueId, LeagueId.SEGUNDA_DIVISION_URU, '3rd stays in 2nd div if it did not win playoff');
    assert.equal(updated.find(t => t.id === div1[13].id)?.leagueId, LeagueId.SEGUNDA_DIVISION_URU);
    assert.equal(updated.find(t => t.id === div1[14].id)?.leagueId, LeagueId.SEGUNDA_DIVISION_URU);
    assert.equal(updated.find(t => t.id === div1[15].id)?.leagueId, LeagueId.SEGUNDA_DIVISION_URU);
});
