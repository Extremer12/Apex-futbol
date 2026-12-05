import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { initializeGame } from '../../services/gameFactory';
import { getGlobalPlayerIndex, getAvailableMarketPlayers } from '../../services/playerIndex';
import { simulationWorker } from '../../services/simulationWorker';
import { gameReducer } from '../../state/reducer';
import { serializeAndCompressAsync, decompressStringAsync } from '../../utils/compression';

test('PERF ARCHITECTURE 1: Incremental playerIndex preserves version on metadata updates and precomputes lowercase search keys', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const state = initializeGame({ selectedTeam: boca });

    const idx1 = getGlobalPlayerIndex(state.allTeams);
    assert.ok(idx1.allPlayers.length > 5000);

    const star = state.team.squad[0];
    assert.equal(idx1.playerSearchById.get(star.id), star.name.toLowerCase());
    assert.ok(idx1.teamSearchById.get(boca.id)?.includes('boca'));

    // Metadata-only update (budget / customLineup changed, squad references unchanged)
    const metaUpdatedTeams = state.allTeams.map(t =>
        t.id === boca.id ? { ...t, budget: t.budget + 1000 } : t
    );
    const idx2 = getGlobalPlayerIndex(metaUpdatedTeams);
    assert.equal(idx2.version, idx1.version, 'Metadata-only team change must NOT bump squad index version');
    assert.equal(idx2.teamsById.get(boca.id)?.budget, boca.budget + 1000);

    // Market available players exposes precomputed search maps
    const market = getAvailableMarketPlayers(metaUpdatedTeams, boca.id, state.team.squad, state.youthAcademy || []);
    assert.ok(market.availablePlayers.length > 5000);
    assert.equal(market.playerSearchById, idx2.playerSearchById);
    assert.equal(market.teamSearchById, idx2.teamSearchById);
});

test('PERF ARCHITECTURE 2: Async season transition fallback and APPLY_NEW_SEASON_STATE reducer', async () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const state = initializeGame({ selectedTeam: boca });

    const nextSeasonState = await simulationWorker.runNewSeasonAsync(state);
    assert.equal(nextSeasonState.season, state.season + 1);
    assert.equal(nextSeasonState.currentWeek, 0);
    assert.equal(nextSeasonState.allTeams.length, state.allTeams.length);

    const applied = gameReducer(state, { type: 'APPLY_NEW_SEASON_STATE', payload: nextSeasonState });
    assert.ok(applied);
    assert.equal(applied.season, state.season + 1);
});

test('PERF ARCHITECTURE 3: serializeAndCompressAsync strips logo nodes and roundtrips GameState via Gzip V3', async () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const state = initializeGame({ selectedTeam: boca });
    const withFakeLogo = {
        ...state,
        team: { ...state.team, logo: { fakeReactNode: true } as any }
    };

    const compressed = await serializeAndCompressAsync(withFakeLogo);
    assert.ok(atob(compressed).startsWith('V3:'), 'Compressed output bytes must start with V3: Gzip header');

    const json = await decompressStringAsync(compressed);
    const parsed = JSON.parse(json);
    assert.equal(parsed.team.id, boca.id);
    assert.equal(parsed.team.logo, undefined, 'Logo property must be stripped during serialization');
    assert.equal(parsed.allTeams.length, state.allTeams.length);
});
