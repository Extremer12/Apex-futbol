import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { initializeGame } from '../../services/gameFactory';
import { evaluateStaffAttractiveness } from '../../services/staffAttractiveness';
import {
    getDoctorEffect,
    getFitnessEffect,
    getYouthCoachEffect,
    getCommercialDirectorEffect,
} from '../../services/staffEffects';
import { advanceStaffContractsForNewSeason } from '../../services/staffService';
import { handleStaffAction } from '../../state/reducers/staffReducer';
import { LeagueId } from '../../types';

test('STAFF FASE 1: Attractiveness blocks 85+ staff in 2nd division and applies promotion premium', () => {
    const secondDivTeam = TEAMS.find(t => t.leagueId === LeagueId.PRIMERA_NACIONAL)!;
    assert.ok(secondDivTeam, 'Expected a Primera Nacional team');

    const rejected = evaluateStaffAttractiveness({
        candidatePower: 90,
        team: secondDivTeam,
        gameMode: 'REALISTIC',
    });
    assert.equal(rejected.willing, false);

    const premium = evaluateStaffAttractiveness({
        candidatePower: 80,
        team: secondDivTeam,
        gameMode: 'REALISTIC',
    });
    assert.equal(premium.willing, true);
    assert.ok(premium.feeMultiplier > 1);

    const freeMode = evaluateStaffAttractiveness({
        candidatePower: 95,
        team: secondDivTeam,
        gameMode: 'FREE',
    });
    assert.equal(freeMode.willing, true);
    assert.equal(freeMode.feeMultiplier, 1);
});

test('STAFF FASE 1: Staff x Facilities synergy amplifies medical, fitness, youth, and commercial effects', () => {
    const sampleStaff = { id: 's1', name: 'Test Staff', role: 'doctor' as const, power: 85, salary: 10000, hiringFee: 50000 };

    const docBase = getDoctorEffect(sampleStaff, 1);
    const docSyn = getDoctorEffect(sampleStaff, 8);
    assert.equal(docBase.synergyActive, false);
    assert.equal(docSyn.synergyActive, true);
    assert.ok(docSyn.injuryReductionPct > docBase.injuryReductionPct);

    const fitBase = getFitnessEffect({ ...sampleStaff, role: 'fitness_coach' }, 1);
    const fitSyn = getFitnessEffect({ ...sampleStaff, role: 'fitness_coach' }, 7);
    assert.ok(fitSyn.fatigueResistancePct > fitBase.fatigueResistancePct);

    const youthBase = getYouthCoachEffect({ ...sampleStaff, role: 'youth_coach' }, 1);
    const youthSyn = getYouthCoachEffect({ ...sampleStaff, role: 'youth_coach' }, 7);
    assert.ok(youthSyn.academyBonusPoints > youthBase.academyBonusPoints);

    const commBase = getCommercialDirectorEffect({ ...sampleStaff, role: 'commercial_director' }, 1);
    const commSyn = getCommercialDirectorEffect({ ...sampleStaff, role: 'commercial_director' }, 7);
    assert.ok(commSyn.revenueBoostPct > commBase.revenueBoostPct);
});

test('STAFF FASE 1: Contract renewals, proportional severance, political coach firing & season aging', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const state = initializeGame({
        selectedTeam: boca,
        playerProfile: { name: 'Tester Staff', gameMode: 'REALISTIC' },
    });
    state.finances.balance = 50_000_000;

    // Renew coach to 4 years
    const renewed = handleStaffAction(state, { type: 'RENEW_COACH', payload: { years: 4 } });
    assert.equal(renewed.team.coach?.contractYears, 4);
    assert.ok((renewed.team.coach?.salary || 0) > (state.team.coach?.salary || 0));

    // Fire popular high-prestige coach when boardConfidence is high -> political backlash
    const highPrestigeState = {
        ...renewed,
        boardConfidence: 80,
        team: {
            ...renewed.team,
            coach: { ...renewed.team.coach!, prestige: 88, contractYears: 3 },
        },
    };
    const firedPopular = handleStaffAction(highPrestigeState, { type: 'FIRE_COACH' });
    assert.equal(firedPopular.team.coach, undefined);
    assert.ok(firedPopular.boardConfidence < 80);
    assert.ok(firedPopular.fanApproval.rating < highPrestigeState.fanApproval.rating);

    // Season transition decrements contractYears & flags expiring roles
    const { nextCoach, expiringNames } = advanceStaffContractsForNewSeason(
        { ...state.team.coach!, contractYears: 1, age: 45 },
        state.clubStaff,
        state.scouts
    );
    assert.equal(nextCoach?.contractYears, 0);
    assert.equal(nextCoach?.age, 46);
    assert.ok(expiringNames.length >= 1);
});
