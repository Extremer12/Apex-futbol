import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { initializeGame } from '../../services/gameFactory';
import { handleStaffAction } from '../../state/reducers/staffReducer';
import {
    computeMedicalTreatmentCost,
    computeInfiltrationRelapseRisk,
    getTrainingRegimeMeta,
} from '../../services/trainingRegimeEngine';

test('STAFF FASE 3: Training regime sets modifiers and medical treatment accelerates recovery idempotently', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    let state = initializeGame({
        selectedTeam: boca,
        playerProfile: { name: 'Tester Medical', gameMode: 'REALISTIC' },
    });
    state.finances.balance = 20_000_000;

    state = handleStaffAction(state, { type: 'SET_TRAINING_REGIME', payload: { regime: 'REGENERATIVE' } });
    assert.equal(state.trainingRegime, 'REGENERATIVE');
    assert.ok(getTrainingRegimeMeta(state.trainingRegime).recoveryDelta > 0);
    assert.ok(getTrainingRegimeMeta(state.trainingRegime).injuryFactor < 1);

    // Injure player #0 for 2 weeks
    const target = state.team.squad[0];
    state = {
        ...state,
        team: {
            ...state.team,
            squad: state.team.squad.map((p, idx) =>
                idx === 0 ? { ...p, isInjured: true, injuryWeeksRemaining: 2 } : p
            ),
        },
    };

    const docPower = state.clubStaff?.doctor?.power ?? 40;
    const medLevel = state.team.facilities?.medicalCenter?.level ?? 1;
    const expectedCost = computeMedicalTreatmentCost(target, docPower, medLevel);
    const balanceBefore = state.finances.balance;

    // Apply specialized treatment once -> reduces 2 -> 1 week
    state = handleStaffAction(state, { type: 'APPLY_MEDICAL_TREATMENT', payload: { playerId: target.id } });
    assert.equal(state.team.squad[0].injuryWeeksRemaining, 1);
    assert.equal(state.team.squad[0].isInjured, true);
    assert.equal(state.finances.balance, balanceBefore - expectedCost);

    // Second treatment in same week is blocked
    const balanceAfterFirst = state.finances.balance;
    state = handleStaffAction(state, { type: 'APPLY_MEDICAL_TREATMENT', payload: { playerId: target.id } });
    assert.equal(state.finances.balance, balanceAfterFirst);
    assert.equal(state.team.squad[0].injuryWeeksRemaining, 1);

    // Infiltrate 1-week injured player -> clears injury for matchday with calculated relapse risk
    const expectedRisk = computeInfiltrationRelapseRisk(docPower, medLevel);
    state = handleStaffAction(state, { type: 'INFILTRATE_PLAYER', payload: { playerId: target.id } });
    assert.equal(state.team.squad[0].isInjured, false);
    assert.equal(state.team.squad[0].injuryWeeksRemaining, 0);
    assert.equal(state.team.squad[0].infiltratedRelapseRisk, expectedRisk);
});
