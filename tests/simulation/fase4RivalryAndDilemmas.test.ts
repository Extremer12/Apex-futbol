import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { initializeGame } from '../../services/gameFactory';
import { recordRivalryMatch, getOpponentContextSnapshot } from '../../services/rivalryHistory';

test('FASE 4 (1): Rivalry H2H history records wins, goals, finals, streaks and opponent context', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const river = TEAMS.find(t => t.id === 702)!;
    const state = initializeGame({ selectedTeam: boca });

    let history = recordRivalryMatch({
        prevHistory: state.rivalryHistory,
        userTeam: boca,
        opponentTeam: river,
        season: 2026,
        isFinalMatch: true,
        match: {
            week: 10,
            homeTeamId: boca.id,
            awayTeamId: river.id,
            competition: 'Torneo_Apertura',
            isCupMatch: false,
            result: { homeScore: 3, awayScore: 1, events: [], scorers: [] },
        },
    });

    history = recordRivalryMatch({
        prevHistory: history,
        userTeam: boca,
        opponentTeam: river,
        season: 2026,
        isFinalMatch: false,
        match: {
            week: 25,
            homeTeamId: river.id,
            awayTeamId: boca.id,
            competition: 'Torneo_Clausura',
            isCupMatch: false,
            result: { homeScore: 1, awayScore: 1, events: [], scorers: [] },
        },
    });

    const rec = history[river.id];
    assert.ok(rec, 'River Plate H2H record must exist');
    assert.equal(rec.isDerby, true);
    assert.equal(rec.played, 2);
    assert.equal(rec.wins, 1);
    assert.equal(rec.draws, 1);
    assert.equal(rec.losses, 0);
    assert.equal(rec.goalsFor, 4);
    assert.equal(rec.goalsAgainst, 2);
    assert.equal(rec.finalsPlayed, 1);
    assert.equal(rec.finalsWon, 1);
    assert.equal(rec.biggestWin?.score, '3-1');
    assert.deepEqual(rec.currentStreak, { type: 'D', count: 1 });

    const ctx = getOpponentContextSnapshot({ ...state, rivalryHistory: history }, river);
    assert.equal(ctx.isDerby, true);
    assert.equal(ctx.h2h?.played, 2);
});
