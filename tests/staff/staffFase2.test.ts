import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { initializeGame } from '../../services/gameFactory';
import { computeManualScoutGain } from '../../services/scoutingMissionEngine';
import { generateYouthPlayer } from '../../services/simulation';
import { handleStaffAction } from '../../state/reducers/staffReducer';

test('STAFF FASE 2: computeManualScoutGain applies globalScoutDirector scoutingSpeedBonusPct', () => {
    const scouts = [{ id: 'sc1', name: 'Ojeador 1', efficiency: 80, accuracy: 85, salary: 5000, hiringFee: 20000 }];
    const baseGain = computeManualScoutGain(scouts, undefined);
    const boostedGain = computeManualScoutGain(scouts, {
        id: 'gs1',
        name: 'Jefe Global',
        role: 'global_scout_director',
        power: 95,
        salary: 20000,
        hiringFee: 80000,
    });
    assert.ok(boostedGain > baseGain, `Expected global director boost (${boostedGain} > ${baseGain})`);
});

test('STAFF FASE 2: SET_SCOUT_MISSION updates mission and generates matching recommendations', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const state = initializeGame({
        selectedTeam: boca,
        playerProfile: { name: 'Tester Missions', gameMode: 'REALISTIC' },
    });

    const scout = { id: 'sc_m1', name: 'Cazatalentos', efficiency: 85, accuracy: 92, salary: 5000, hiringFee: 20000 };
    state.scouts = [scout];

    const updated = handleStaffAction(state, {
        type: 'SET_SCOUT_MISSION',
        payload: { scoutId: 'sc_m1', mission: 'WONDERKIDS', targetPosition: 'DEL' },
    });

    assert.equal(updated.scouts[0].mission, 'WONDERKIDS');
    assert.equal(updated.scouts[0].targetPosition, 'DEL');
    assert.ok((updated.scoutRecommendations?.length || 0) >= 1, 'Expected recommendations generated');
    for (const rec of updated.scoutRecommendations || []) {
        assert.equal(rec.mission, 'WONDERKIDS');
        assert.ok(rec.estimatedPotentialRange[1] - rec.estimatedPotentialRange[0] <= 2, 'High accuracy narrows range');
    }
});

test('STAFF FASE 2: SET_ACADEMY_FOCUS and RELEASE_YOUTH_PLAYER manage youth academy cleanly', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    let state = initializeGame({
        selectedTeam: boca,
        playerProfile: { name: 'Tester Academy', gameMode: 'REALISTIC' },
    });

    state = handleStaffAction(state, { type: 'SET_ACADEMY_FOCUS', payload: { focus: 'FORWARDS' } });
    assert.equal(state.academyFocus, 'FORWARDS');

    const samples = Array.from({ length: 20 }, () => generateYouthPlayer('Top', 5, 'ARG', boca.leagueId, 5, 'FORWARDS'));
    assert.ok(samples.every(p => p.position === 'DEL' || p.position === 'CEN'), 'FORWARDS focus must bias DEL/CEN');

    if (state.youthAcademy.length > 0) {
        const beforeCount = state.youthAcademy.length;
        const targetId = state.youthAcademy[0].id;
        state = handleStaffAction(state, { type: 'RELEASE_YOUTH_PLAYER', payload: { playerId: targetId } });
        assert.equal(state.youthAcademy.length, beforeCount - 1);
    }
});
