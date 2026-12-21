import test from 'node:test';
import assert from 'node:assert/strict';
import { LeagueId, Team, Stadium } from '../../types';
import {
    MAX_STADIUM_FACILITY_LEVEL,
    MAX_WORLD_STADIUM_CAPACITY,
    computeInitialStadiumFacilityLevel,
    evaluateStadiumExpansionPlan,
    generateStadium,
    getMaxStadiumCapacity,
} from '../../services/economy';

function makeTeam(overrides: Partial<Team>): Team {
    return {
        id: 1,
        name: 'Test FC',
        logo: '',
        leagueId: LeagueId.LIGA_ARGENTINA,
        budget: 10_000_000,
        transferBudget: 5_000_000,
        squad: [],
        tier: 'Mid',
        teamMorale: 'Normal',
        primaryColor: '#000',
        secondaryColor: '#fff',
        ...overrides,
    };
}

test('Fase 1: diferencia nivel inicial real entre gigante europeo, gigante sudamericano y club de ascenso', () => {
    const madrid = makeTeam({ id: 201, name: 'Real Madrid', leagueId: LeagueId.LA_LIGA, tier: 'Top' });
    const boca = makeTeam({ id: 701, name: 'Boca Juniors', leagueId: LeagueId.LIGA_ARGENTINA, tier: 'Top' });
    const chacarita = makeTeam({ id: 731, name: 'Chacarita Juniors', leagueId: LeagueId.PRIMERA_NACIONAL, tier: 'Lower' });

    const lvMadrid = computeInitialStadiumFacilityLevel(madrid, 81_000);
    const lvBoca = computeInitialStadiumFacilityLevel(boca, 54_000);
    const lvChaca = computeInitialStadiumFacilityLevel(chacarita, 20_000);

    assert.ok(lvMadrid >= 8 && lvMadrid <= 9, `Madrid lv=${lvMadrid}`);
    assert.ok(lvBoca >= 5 && lvBoca <= 6, `Boca lv=${lvBoca}`);
    assert.ok(lvChaca >= 1 && lvChaca <= 2, `Chaca lv=${lvChaca}`);
});

test('Fase 1: permite llegar a 120.000 espectadores en cualquier liga del mundo', () => {
    assert.equal(getMaxStadiumCapacity(LeagueId.LIGA_ARGENTINA), MAX_WORLD_STADIUM_CAPACITY);
    assert.equal(getMaxStadiumCapacity(LeagueId.PRIMERA_NACIONAL), MAX_WORLD_STADIUM_CAPACITY);
    assert.equal(getMaxStadiumCapacity(LeagueId.PREMIER_LEAGUE), MAX_WORLD_STADIUM_CAPACITY);
    assert.equal(MAX_WORLD_STADIUM_CAPACITY, 120_000);
    assert.equal(MAX_STADIUM_FACILITY_LEVEL, 10);
});

test('Fase 1: exige requisitos progresivos en Tramo 3, Tramo 4 (Terrenos) y Tramo 5 (Coliseo)', () => {
    const team = makeTeam({ id: 731, name: 'Chacarita Juniors', leagueId: LeagueId.LIGA_ARGENTINA, tier: 'Top' });
    const baseStadium: Stadium = {
        ...generateStadium(team),
        capacity: 55_000,
        facilityLevel: 4,
    };

    const t3Blocked = evaluateStadiumExpansionPlan({
        stadium: baseStadium,
        team,
        activeMembers: 20_000,
        prestigeScore: 50,
    });
    assert.equal(t3Blocked.tranche, 3);
    assert.equal(t3Blocked.buildWeeks, 18);
    assert.equal(t3Blocked.canStart, false);

    const t3Ready = evaluateStadiumExpansionPlan({
        stadium: { ...baseStadium, facilityLevel: 5 },
        team,
        activeMembers: 40_000,
        prestigeScore: 50,
    });
    assert.equal(t3Ready.canStart, true);

    const t4Blocked = evaluateStadiumExpansionPlan({
        stadium: { ...baseStadium, capacity: 78_000, facilityLevel: 7, landAcquired: false },
        team,
        activeMembers: 80_000,
        prestigeScore: 70,
    });
    assert.equal(t4Blocked.tranche, 4);
    assert.equal(t4Blocked.buildWeeks, 24);
    assert.equal(t4Blocked.requiredProject, 'land_acquisition');
    assert.equal(t4Blocked.canStart, false);

    const t4Ready = evaluateStadiumExpansionPlan({
        stadium: { ...baseStadium, capacity: 78_000, facilityLevel: 7, landAcquired: true },
        team,
        activeMembers: 80_000,
        prestigeScore: 70,
    });
    assert.equal(t4Ready.canStart, true);

    const t5Ready = evaluateStadiumExpansionPlan({
        stadium: { ...baseStadium, capacity: 112_000, facilityLevel: 9, landAcquired: true, coliseumProjectApproved: true },
        team,
        activeMembers: 160_000,
        prestigeScore: 85,
    });
    assert.equal(t5Ready.tranche, 5);
    assert.equal(t5Ready.buildWeeks, 32);
    assert.equal(t5Ready.nextCapacity, 120_000);
    assert.equal(t5Ready.canStart, true);
});
