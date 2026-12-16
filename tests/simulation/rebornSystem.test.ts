import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId, Player } from '../../types';
import { generateRegenPlayer } from '../../services/squadProgressionService';
import { evolvePlayerSeason } from '../../services/playerProgressionEngine';
import { DefaultResourceProvider } from '../../services/resources/providers/DefaultResourceProvider';
import { processSeasonContractExpirations } from '../../services/freeAgentsService';
import { createMockPlayer, createMockTeam } from '../helpers/testMocks';

test('REBORN 1: Real catalog star preserves name, nationality, peak potential, official photo and increments rebornCount across cycles', async () => {
    await DefaultResourceProvider.preloadPlayerPhotos();

    // Simulate Thiago Almada (ID 70219) who peaked at 87 OVR during his prime and declined to 70 OVR at age 38
    const veteranAlmada: Player = {
        ...createMockPlayer(70219, 'CEN', 70),
        name: 'Thiago Almada',
        age: 38,
        nationality: 'ARG',
        potential: 80,
        peakRating: 87,
        isAcademyProduct: false,
    };

    const evolved = evolvePlayerSeason({ ...veteranAlmada, rating: 87, age: 27, peakRating: 86 });
    assert.ok((evolved.updatedPlayer.peakRating ?? 0) >= 87, 'evolvePlayerSeason must track career peakRating');

    // First rebirth
    const reborn1 = generateRegenPlayer(veteranAlmada, 'Top', 'ARG', LeagueId.LIGA_ARGENTINA);
    assert.equal(reborn1.name, 'Thiago Almada', 'Reborn must preserve retiring real star name');
    assert.equal(reborn1.nationality, 'ARG');
    assert.equal(reborn1.position, 'CEN');
    assert.equal(reborn1.rebornCount, 1);
    assert.equal(reborn1.previousPeakRating, 87);
    assert.equal(reborn1.originalPlayerId, 70219);
    assert.equal(reborn1.isAcademyProduct, false);
    assert.ok(reborn1.age! >= 17 && reborn1.age! <= 19);
    assert.ok(reborn1.rating < 70, `Reborn starting rating (${reborn1.rating}) must be < 70`);
    assert.ok(
        (reborn1.potential || 0) >= 85 && (reborn1.potential || 0) <= 89,
        `Reborn potential (${reborn1.potential}) must reflect previousPeakRating 87 (+/-2)`
    );

    // Official portrait resolves for authentic Reborn, while fake academy clone stays blocked
    const rebornFace = DefaultResourceProvider.resolvePlayerFace(reborn1.id, reborn1);
    assert.ok(rebornFace && rebornFace.url.includes('955271.png'), 'Authentic Reborn retains official portrait');

    const fakeClone = DefaultResourceProvider.resolvePlayerFace(1_950_123_456, {
        name: 'Thiago Almada',
        isAcademyProduct: true,
    });
    assert.equal(fakeClone, null, 'Faceless academy clone must remain blocked from stealing portraits');

    // Second rebirth cycle increments rebornCount === 2 and keeps originalPlayerId === 70219
    const retiredReborn1: Player = {
        ...reborn1,
        age: 39,
        rating: 68,
        peakRating: 89,
    };
    const reborn2 = generateRegenPlayer(retiredReborn1, 'Top', 'ARG', LeagueId.LIGA_ARGENTINA);
    assert.equal(reborn2.name, 'Thiago Almada');
    assert.equal(reborn2.rebornCount, 2);
    assert.equal(reborn2.previousPeakRating, 89);
    assert.equal(reborn2.originalPlayerId, 70219);
});

test('REBORN 2: processSeasonContractExpirations captures 37+ Free Agents in retiredFreeAgents for rebirth', () => {
    const team = createMockTeam(901, 'Test Club', LeagueId.LIGA_ARGENTINA, 75);
    const retiringFreeAgent: Player = {
        ...createMockPlayer(70219, 'CEN', 71),
        name: 'Thiago Almada',
        age: 36,
        nationality: 'ARG',
        peakRating: 86,
        contractYears: 0,
        isAcademyProduct: false,
    };

    const res = processSeasonContractExpirations({
        allTeams: [team],
        userTeamId: team.id,
        userReserve: [],
        existingFreeAgents: [retiringFreeAgent],
        userLeagueId: LeagueId.LIGA_ARGENTINA,
        userTier: 'Top',
    });

    assert.equal(res.retiredFreeAgents.length, 1, '37+ retiring Free Agent must be captured in retiredFreeAgents');
    assert.equal(res.retiredFreeAgents[0].id, 70219);
});
