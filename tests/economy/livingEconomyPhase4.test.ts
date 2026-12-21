import test from 'node:test';
import assert from 'node:assert/strict';
import { LeagueId, Team } from '../../types';
import {
    calculateFinancialBreakdown,
    computeInitialClubFacilities,
    generateSponsor,
    generateStadium,
    getNetWeeklyIncome,
} from '../../services/economy';
import { generateStaffMember } from '../../services/staffService';
import { applyAiClubsEconomicCycle } from '../../services/clubPrestigeEngine';

function makeTeam(overrides: Partial<Team>): Team {
    return {
        id: 1,
        name: 'Test FC',
        logo: '',
        leagueId: LeagueId.LIGA_ARGENTINA,
        budget: 25_000_000,
        transferBudget: 10_000_000,
        squad: [],
        tier: 'Top',
        teamMorale: 'Normal',
        primaryColor: '#000',
        secondaryColor: '#fff',
        ...overrides,
    };
}

test('Fase 4: Director Comercial potencia ingresos comerciales y suma masa salarial estructural', () => {
    const team = makeTeam({ id: 701, name: 'Boca Juniors', leagueId: LeagueId.LIGA_ARGENTINA, tier: 'Top' });
    const stadium = generateStadium(team);
    team.facilities = computeInitialClubFacilities(team, stadium.capacity);
    const sponsor = generateSponsor('shirt', 'Top', team.leagueId, 80);

    const withoutDir = calculateFinancialBreakdown(team, stadium, [sponsor], 1, { bought: 0, sold: 0 }, false, team.leagueId);
    team.clubStaff = {
        commercialDirector: generateStaffMember('commercial_director', 'Top', team.leagueId),
        globalScoutDirector: generateStaffMember('global_scout_director', 'Top', team.leagueId),
    };
    const withDir = calculateFinancialBreakdown(team, stadium, [sponsor], 1, { bought: 0, sold: 0 }, false, team.leagueId);

    assert.ok(withDir.sponsorshipRevenue > withoutDir.sponsorshipRevenue);
    assert.ok((withDir.merchandisingRevenue || 0) > (withoutDir.merchandisingRevenue || 0));
    assert.ok(withDir.coachExpenses > withoutDir.coachExpenses);
});

test('Fase 4: Club en la cima con mega-infraestructura sufre déficit semanal real si cae al fondo y pierde copa', () => {
    const giant = makeTeam({ id: 701, name: 'Boca Juniors', leagueId: LeagueId.LIGA_ARGENTINA, tier: 'Top' });
    giant.squad = Array.from({ length: 22 }, (_, i) => ({
        id: i + 1,
        name: `Star ${i}`,
        position: 'CEN',
        rating: 84,
        potential: 86,
        value: 20_000_000,
        wage: 55_000, // 1.21M/sem squad wages
        morale: 'Normal',
        contractYears: 3,
        age: 26,
    }));
    const stadium = { ...generateStadium(giant), capacity: 120_000, facilityLevel: 10, maintenanceCost: 650_000 };
    giant.facilities = {
        trainingCenter: { level: 10 },
        youthAcademy: { level: 10 },
        medicalCenter: { level: 10 },
        commercialComplex: { level: 10 },
    };

    const badSeasonSponsor = generateSponsor('shirt', 'Top', giant.leagueId, 60, 0.72);
    const awayBadBreakdown = calculateFinancialBreakdown(
        giant,
        stadium,
        [badSeasonSponsor],
        22, // bottom of table
        { bought: 0, sold: 0 },
        false,
        giant.leagueId,
        'standard',
        [],
        undefined,
        [],
        undefined,
        undefined,
        'standard',
        { prestigeScore: 60 }
    );
    const netBad = getNetWeeklyIncome(awayBadBreakdown);
    assert.ok(netBad < 0, `Debe haber déficit semanal real cuando cae al fondo sin copa (net=${netBad})`);
});

test('Fase 4: Clubes IA siguen ciclo económico equivalente de auge y contracción', () => {
    const boomClub = makeTeam({ id: 10, name: 'Boom FC', budget: 50_000_000, tier: 'Top' });
    const crisisClub = makeTeam({
        id: 20,
        name: 'Crisis FC',
        budget: 50_000_000,
        tier: 'Top',
        facilities: {
            trainingCenter: { level: 9 },
            youthAcademy: { level: 9 },
            medicalCenter: { level: 9 },
            commercialComplex: { level: 9 },
        },
        squad: Array.from({ length: 20 }, (_, i) => ({
            id: 100 + i,
            name: `Vet ${i}`,
            position: 'DEF',
            rating: 79,
            potential: 79,
            value: 5_000_000,
            wage: 50_000,
            morale: 'Normal',
            contractYears: 2,
            age: 30,
        })),
    });

    const table = [
        { teamId: 10, position: 1, played: 30, won: 24, drawn: 4, lost: 2, goalsFor: 60, goalsAgainst: 20, goalDifference: 40, points: 76, form: [] },
        ...Array.from({ length: 18 }, (_, i) => ({ teamId: 1000 + i, position: i + 2, played: 30, won: 10, drawn: 10, lost: 10, goalsFor: 30, goalsAgainst: 30, goalDifference: 0, points: 40, form: [] })),
        { teamId: 20, position: 20, played: 30, won: 4, drawn: 6, lost: 20, goalsFor: 18, goalsAgainst: 55, goalDifference: -37, points: 18, form: [] },
    ];

    const updated = applyAiClubsEconomicCycle({
        teams: [boomClub, crisisClub],
        userTeamId: 999,
        leagueTables: { [LeagueId.LIGA_ARGENTINA]: table },
        workingCups: {},
    });

    const nextBoom = updated.find(t => t.id === 10)!;
    const nextCrisis = updated.find(t => t.id === 20)!;
    assert.ok(nextBoom.budget > 50_000_000, `Boom budget=${nextBoom.budget}`);
    assert.ok(nextCrisis.budget < 50_000_000, `Crisis budget=${nextCrisis.budget}`);
    assert.ok(nextCrisis.squad.some(p => p.isTransferListed), 'Club en crisis debe poner transferibles');
});
