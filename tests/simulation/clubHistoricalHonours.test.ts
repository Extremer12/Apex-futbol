import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { getClubHistoricalHonours } from '../../data/historicalHonours';
import { buildLiveClubHonours } from '../../services/livePalmaresService';

test('HISTORICAL HONOURS (1): Major clubs across all 16 countries + confederations resolve authentic real-life honours', () => {
    const sampleClubs = [
        'Real Madrid', 'Atlético Madrid', 'Athletic Club', 'Valencia CF', 'Sevilla FC',
        'Manchester United', 'Manchester City', 'Liverpool', 'Arsenal', 'Aston Villa', 'Newcastle United',
        'Bayern Munich', 'Borussia Dortmund', 'Bayer Leverkusen', 'Eintracht Frankfurt',
        'Inter Milan', 'AC Milan', 'Juventus', 'AS Roma', 'SSC Napoli', 'SS Lazio',
        'Paris Saint-Germain', 'AS Monaco', 'Olympique de Marseille', 'Olympique Lyonnais',
        'FC Porto', 'SL Benfica', 'Sporting CP', 'Ajax', 'PSV Eindhoven', 'Feyenoord',
        'Boca Juniors', 'River Plate', 'Independiente', 'Racing Club', 'San Lorenzo', 'Estudiantes', 'Vélez Sarsfield',
        'Flamengo', 'Palmeiras', 'São Paulo', 'Santos', 'Atlético Mineiro', 'Corinthians', 'Botafogo',
        'Atlético Nacional', 'Millonarios', 'Colo-Colo', 'Universidad de Chile', 'Club Olimpia', 'Cerro Porteño',
        'Peñarol', 'Nacional', 'LDU Quito', 'Barcelona SC', 'Club América', 'Cruz Azul', 'LA Galaxy', 'Columbus Crew',
        'Al Ahly SC', 'Al-Hilal SFC', 'Auckland City FC',
    ];

    for (const name of sampleClubs) {
        const h = getClubHistoricalHonours(name);
        assert.ok(h, `Expected authentic historical honours for ${name}`);
        assert.ok(h.totalOfficialTitles > 0, `Expected >0 official titles for ${name}`);
    }
});

test('HISTORICAL HONOURS (2): Trophies won by user in career sum cleanly onto real-life club honours', () => {
    const atletico = TEAMS.find(t => t.name.includes('Atlético Madrid'))!;
    const baseHonours = getClubHistoricalHonours(atletico.name);
    assert.ok(baseHonours, 'Atlético Madrid must have real-life historical honours');

    const teamWithNewTitles = {
        ...atletico,
        trophyCabinet: [
            { id: 't1', name: 'UEFA Champions League', season: 2027, type: 'cup' as const },
            { id: 't2', name: 'LaLiga EA Sports', season: 2027, type: 'league' as const },
        ],
    };

    const live = buildLiveClubHonours(teamWithNewTitles, baseHonours);
    assert.equal(live.added.totalOfficialTitles, 2);
    assert.equal(live.totals.totalOfficialTitles, baseHonours.totalOfficialTitles + 2);
    assert.equal(live.totals.continentalCups, baseHonours.continentalCups + 1);
    assert.equal(live.totals.leagueTitles, baseHonours.leagueTitles + 1);
});
