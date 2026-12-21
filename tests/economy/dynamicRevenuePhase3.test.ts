import test from 'node:test';
import assert from 'node:assert/strict';
import { LeagueId, Team } from '../../types';
import {
    computeDynamicWeeklyTvRevenue,
    evaluateFinancialFairPlay,
    generateSponsor,
    getBaseWeeklyIncome,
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

test('Fase 3: TV dinámica crece orgánicamente con prestigio, títulos y copas internacionales', () => {
    const baseArg = getBaseWeeklyIncome(LeagueId.LIGA_ARGENTINA);
    const humbleTv = computeDynamicWeeklyTvRevenue({
        leagueId: LeagueId.LIGA_ARGENTINA,
        tier: 'Lower',
        leaguePosition: 14,
        prestigeScore: 35,
    });
    const dynastyTv = computeDynamicWeeklyTvRevenue({
        leagueId: LeagueId.LIGA_ARGENTINA,
        tier: 'Top',
        leaguePosition: 1,
        prestigeScore: 92,
        continentalTitlesCount: 5,
        isPlayingContinental: true,
    });

    assert.ok(humbleTv >= baseArg);
    assert.ok(dynastyTv > humbleTv * 2.1, `dynastyTv=${dynastyTv}, humbleTv=${humbleTv}`);
});

test('Fase 3: Clubes sudamericanos con prestigio >= 75 rompen el techo regional de sponsors', () => {
    const samplesLow = Array.from({ length: 12 }, () => generateSponsor('shirt', 'Top', LeagueId.LIGA_ARGENTINA, 45).weeklyIncome);
    const samplesDynasty = Array.from({ length: 12 }, () => generateSponsor('shirt', 'Top', LeagueId.LIGA_ARGENTINA, 90).weeklyIncome);

    const avgLow = samplesLow.reduce((a, b) => a + b, 0) / samplesLow.length;
    const avgDynasty = samplesDynasty.reduce((a, b) => a + b, 0) / samplesDynasty.length;

    assert.ok(avgDynasty > avgLow * 2.0, `avgDynasty=${avgDynasty}, avgLow=${avgLow}`);
});

test('Fase 3: Cobertura Patrimonial Anualizada en FFP respalda salarios altos si hay caja sin deuda', () => {
    const poorCash = evaluateFinancialFairPlay({
        balance: 2_000_000,
        committedWages: 1_100_000,
        weeklyRecurringRevenue: 900_000,
        totalDebt: 0,
        leagueId: LeagueId.LIGA_ARGENTINA,
        advanceWeekStreak: false,
    });
    const megaCash = evaluateFinancialFairPlay({
        balance: 400_000_000,
        committedWages: 1_100_000,
        weeklyRecurringRevenue: 900_000,
        totalDebt: 0,
        leagueId: LeagueId.LIGA_ARGENTINA,
        advanceWeekStreak: false,
    });

    assert.equal(poorCash.ffp.status, 'warning');
    assert.equal(megaCash.ffp.status, 'compliant');
});
