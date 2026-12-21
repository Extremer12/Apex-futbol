import test from 'node:test';
import assert from 'node:assert/strict';
import { LeagueId, Team } from '../../types';
import {
    computeAllFacilitiesWeeklyMaintenance,
    computeCommercialComplexWeeklyRevenue,
    computeInitialClubFacilities,
    calculateFinancialBreakdown,
    generateStadium,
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

test('Fase 2: los 5 complejos arrancan diferenciados entre Real Madrid, Boca Juniors y Chacarita', () => {
    const madrid = makeTeam({ id: 201, name: 'Real Madrid', leagueId: LeagueId.LA_LIGA, tier: 'Top' });
    const boca = makeTeam({ id: 701, name: 'Boca Juniors', leagueId: LeagueId.LIGA_ARGENTINA, tier: 'Top' });
    const chaca = makeTeam({ id: 731, name: 'Chacarita Juniors', leagueId: LeagueId.PRIMERA_NACIONAL, tier: 'Lower' });

    const facMadrid = computeInitialClubFacilities(madrid, 81_000);
    const facBoca = computeInitialClubFacilities(boca, 54_000);
    const facChaca = computeInitialClubFacilities(chaca, 20_000);

    assert.ok(facMadrid.trainingCenter.level >= 8);
    assert.ok(facBoca.trainingCenter.level >= 5 && facBoca.trainingCenter.level <= 6);
    assert.ok(facChaca.trainingCenter.level <= 2);

    assert.ok(facMadrid.commercialComplex.level > facBoca.commercialComplex.level);
    assert.ok(facBoca.commercialComplex.level > facChaca.commercialComplex.level);
});

test('Fase 2: Complejo Comercial genera ingresos fijos semanales y mantenimiento real incluso sin partido de local', () => {
    const boca = makeTeam({
        id: 701,
        name: 'Boca Juniors',
        leagueId: LeagueId.LIGA_ARGENTINA,
        tier: 'Top',
    });
    const stadium = generateStadium(boca);
    boca.facilities = computeInitialClubFacilities(boca, stadium.capacity);

    const commercialNv6 = computeCommercialComplexWeeklyRevenue({
        level: 6,
        team: boca,
        activeMembers: 320_000,
    });
    const commercialNv10 = computeCommercialComplexWeeklyRevenue({
        level: 10,
        team: boca,
        activeMembers: 320_000,
    });

    assert.ok(commercialNv6 > 50_000, `Commercial Nv6=${commercialNv6}`);
    assert.ok(commercialNv10 > commercialNv6 * 1.8, `Commercial Nv10=${commercialNv10}`);

    const breakdownAway = calculateFinancialBreakdown(
        boca,
        stadium,
        [],
        1,
        { bought: 0, sold: 0 },
        false, // away match: no matchday ticket revenue
        boca.leagueId
    );
    assert.ok((breakdownAway.merchandisingRevenue || 0) > 0, 'Complejo Comercial debe pagar todas las semanas');
    assert.equal(
        breakdownAway.facilitiesExpenses,
        computeAllFacilitiesWeeklyMaintenance(boca, stadium),
        'Desglose expone mantenimiento de complejos en su propia línea'
    );
});
