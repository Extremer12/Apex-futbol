import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId, Player, PlayerNationality } from '../../types';
import { NATIONALITY_NAME_POOLS } from '../../data/nationalityNames';
import {
    COUNTRY_META,
    generateNameByNationality,
    getClubCountryCode,
    resolvePlayerNationality,
} from '../../services/nationalityService';
import { DefaultResourceProvider } from '../../services/resources/providers/DefaultResourceProvider';
import { initializeGame } from '../../services/gameFactory';
import { evolvePlayerSeason } from '../../services/playerProgressionEngine';
import { processFullSeasonSquadProgression } from '../../services/squadProgressionService';
import { generateYouthPlayer } from '../../services/simulation';
import { generateRandomCoach } from '../../services/coaching';
import { generateStaffMember } from '../../services/staffService';
import { createMockPlayer } from '../helpers/testMocks';

test('Bloque 1 — Zero duplicate real stars across teams & Thiago Almada exists only once', () => {
    const almadas: Array<{ teamId: number; teamName: string; playerId: number; name: string }> = [];
    const seenIds = new Set<number>();

    for (const team of TEAMS) {
        for (const p of team.squad) {
            assert.ok(!seenIds.has(p.id), `Duplicate player ID ${p.id} (${p.name}) found in ${team.name}`);
            seenIds.add(p.id);
            if (/Thiago Almada|T\. Almada/i.test(p.name)) {
                almadas.push({ teamId: team.id, teamName: team.name, playerId: p.id, name: p.name });
            }
        }
    }

    assert.equal(almadas.length, 1, `Expected 1 Thiago Almada, found ${JSON.stringify(almadas)}`);
    assert.equal(almadas[0].playerId, 70219);
    assert.equal(almadas[0].name, 'Thiago Almada');

    // Removed legacy duplicates must not reappear in their old clubs
    const palmeiras = TEAMS.find(t => t.id === 802)!;
    const interBr = TEAMS.find(t => t.id === 807)!;
    const benfica = TEAMS.find(t => t.id === 2001)!;
    const feyenoord = TEAMS.find(t => t.id === 2102)!;
    const astonVilla = TEAMS.find(t => t.id === 2)!;

    assert.equal(palmeiras.squad.some(p => p.id === 80209), false);
    assert.equal(interBr.squad.some(p => [80714, 80715, 80716].includes(p.id)), false);
    assert.equal(benfica.squad.some(p => /Di María|Otamendi/i.test(p.name)), false);
    assert.equal(feyenoord.squad.some(p => /Geertruida/i.test(p.name)), false);
    assert.equal(astonVilla.squad.some(p => /Douglas Luiz/i.test(p.name)), false);
});

test('Bloque 1 — Photo leak shield blocks regens, generated IDs and abbreviated filler names', async () => {
    await DefaultResourceProvider.preloadPlayerPhotos();
    const realAlmada = DefaultResourceProvider.resolvePlayerFace(70219, { name: 'Thiago Almada' });
    assert.ok(realAlmada && realAlmada.url.includes('955271.png'), 'Real Thiago Almada retains official portrait');

    // Academy/Regen MUST NEVER steal real portraits even with exact famous full names
    const regenClone = DefaultResourceProvider.resolvePlayerFace(1_950_123_456, {
        name: 'Thiago Almada',
        isAcademyProduct: true,
    });
    assert.equal(regenClone, null, 'Regens must fall back to avatar rather than cloning FotMob faces');

    // Abbreviated filler names without mapped ID must never match PLAYER_PHOTOS_BY_NAME
    const abbrevFiller = DefaultResourceProvider.resolvePlayerFace(999_888_777, { name: 'F. Luna' });
    assert.equal(abbrevFiller, null, 'Abbreviated filler names must not steal name-matched portraits');

    // Cleaned mismatched IDs (e.g. Willian Fulham 1104 vs Pacho, generic club IDs 81010/73302/210217)
    for (const cleanedId of [1104, 81010, 81001, 73302, 210217, 91110]) {
        const res = DefaultResourceProvider.resolvePlayerFace(cleanedId, { name: 'J. Doe' });
        assert.equal(res, null, `Cleaned ID ${cleanedId} must not return colliding portrait`);
    }
});

test('Bloque 1 — 81-country cultural pools, accurate CWC guest nations and zero Latin filler leaks', () => {
    const allCodes = Object.keys(COUNTRY_META) as PlayerNationality[];
    assert.equal(allCodes.length, 81, 'All 81 PlayerNationality codes must exist in COUNTRY_META');

    for (const code of allCodes) {
        assert.ok(NATIONALITY_NAME_POOLS[code]?.firstNames.length >= 10, `Missing firstNames for ${code}`);
        assert.ok(NATIONALITY_NAME_POOLS[code]?.lastNames.length >= 10, `Missing lastNames for ${code}`);
        const generated = generateNameByNationality(code);
        assert.ok(generated.length >= 5, `Empty generated name for ${code}`);
    }

    // Guest CWC & cross-border club country resolution
    const esTunis = TEAMS.find(t => /Espérance/i.test(t.name))!;
    const kawasaki = TEAMS.find(t => /Kawasaki/i.test(t.name))!;
    const sundowns = TEAMS.find(t => /Sundowns/i.test(t.name))!;
    const mazembe = TEAMS.find(t => /Mazembe/i.test(t.name))!;
    const toronto = TEAMS.find(t => /Toronto/i.test(t.name))!;
    const cardiff = TEAMS.find(t => /Cardiff/i.test(t.name))!;

    assert.equal(getClubCountryCode(esTunis), 'TUN');
    assert.equal(getClubCountryCode(kawasaki), 'JPN');
    assert.equal(getClubCountryCode(sundowns), 'RSA');
    assert.equal(getClubCountryCode(mazembe), 'COD');
    assert.equal(getClubCountryCode(toronto), 'CAN');
    assert.equal(getClubCountryCode(cardiff), 'WAL');

    // Verify Italian Serie B, German 2. Bundesliga & Tunisia generic squads no longer have Rioplatense leaks
    const cesena = TEAMS.find(t => /Cesena/i.test(t.name))!;
    const kaiserslautern = TEAMS.find(t => /Kaiserslautern/i.test(t.name))!;
    const rioplatenseLeaks = /\b(Maidana|Ferreyra|Pereyra|Ledesma|Peralta|Bustamante|Acosta|Benítez|Quiroga)\b/i;

    for (const club of [cesena, kaiserslautern, esTunis, kawasaki]) {
        const clubCode = getClubCountryCode(club);
        const domesticPlayers = club.squad.filter(p => resolvePlayerNationality(p, club.leagueId, { clubCountry: clubCode }) === clubCode);
        assert.ok(domesticPlayers.length >= 8, `${club.name} should have domestic players matching ${clubCode}`);
        for (const dp of domesticPlayers) {
            assert.equal(rioplatenseLeaks.test(dp.name), false, `Found Latin leak "${dp.name}" in ${club.name} (${clubCode})`);
        }
    }

    // Youth & Coach culture check for guest club
    const stateTunis = initializeGame({ selectedTeam: esTunis, playerProfile: { name: 'Coach Test' } });
    assert.ok(stateTunis.youthAcademy.every(y => y.nationality === 'TUN'), 'ES Tunis academy must produce Tunisian prospects');

    const germanCoach = generateRandomCoach('Mid', LeagueId.BUNDESLIGA, 'GER');
    const germanStaff = generateStaffMember('youth_coach', 'Mid', LeagueId.BUNDESLIGA, 'GER');
    assert.ok(germanCoach.name.includes(' ') && germanStaff.name.includes(' '));
});

test('Bloque 2 — Merit progression rewards minutes/performance, blocks bench free-rides & updates Dynamic Potential', () => {
    const baseStats = { goals: 0, assists: 0, minutes: 0, appearances: 0, cleanSheets: 0, yellowCards: 0, redCards: 0 };

    const activeStarter: Player = {
        ...createMockPlayer(5001, 'DEL', 72),
        age: 19,
        potential: 84,
        morale: 'Feliz',
        stats: { goals: 19, assists: 7, minutes: 2650, appearances: 31, cleanSheets: 0, yellowCards: 2, redCards: 0 },
    };
    const benchedYouth: Player = {
        ...createMockPlayer(5002, 'DEL', 72),
        age: 19,
        potential: 84,
        morale: 'Normal',
        stats: { ...baseStats },
    };

    let unlockedBreakout = false;
    for (let trial = 0; trial < 12; trial++) {
        const starterNext = evolvePlayerSeason(activeStarter, {
            teamTier: 'Top',
            leagueId: LeagueId.PREMIER_LEAGUE,
            leaguePosition: 1,
            leagueSize: 20,
            coachYouthDevelopment: 88,
            youthCoachPower: 88,
            facilityLevel: 5,
        }).updatedPlayer;
        assert.ok(starterNext.rating > activeStarter.rating, `Active U21 scorer must grow (was 72, got ${starterNext.rating})`);
        assert.equal(starterNext.lastSeasonDelta, starterNext.rating - activeStarter.rating);
        if ((starterNext.potential || 0) >= 85 && (starterNext.lastPotentialDelta || 0) >= 1) {
            unlockedBreakout = true;
            break;
        }
    }
    assert.ok(unlockedBreakout, 'Breakout U21 top-league starter earns Dynamic Potential boost');

    const benchNext = evolvePlayerSeason(benchedYouth, {
        teamTier: 'Top',
        leagueId: LeagueId.PREMIER_LEAGUE,
        leaguePosition: 2,
        leagueSize: 20,
        coachYouthDevelopment: 85,
        youthCoachPower: 85,
        facilityLevel: 4,
    }).updatedPlayer;

    assert.equal(benchNext.rating, 72, `20yo benched player with 0 minutes must NOT grow freely (got ${benchNext.rating})`);
    assert.ok((benchNext.potential || 84) < 84, `20yo neglected prospect with 0 apps loses potential ceiling (got ${benchNext.potential})`);
    assert.ok((benchNext.lastPotentialDelta || 0) < 0);
});

test('Bloque 2 — 5-season multi-year ecosystem keeps 84+ OVR stars balanced without bloat', () => {
    const startClub = TEAMS.find(t => t.id === 701) || TEAMS[0];
    const game = initializeGame({ selectedTeam: startClub, playerProfile: { name: 'Ecosystem Audit' } });

    const baseline84Plus = game.allTeams.reduce((acc, t) => acc + t.squad.filter(p => p.rating >= 84).length, 0);
    let teams = game.allTeams;
    let reserve = game.youthAcademy;

    for (let yr = 0; yr < 5; yr++) {
        // Simulate realistic distribution across clubs (mix of strong & average team campaigns)
        teams = teams.map(t => ({
            ...t,
            squad: t.squad.map((p, idx) => {
                const isStarter = idx < 11;
                const isSub = idx >= 11 && idx < 16;
                const isTopTeam = t.tier === 'Top';
                const minutes = isStarter ? 2350 : isSub ? 780 : 60;
                const apps = isStarter ? 29 : isSub ? 15 : 2;
                const goals = isStarter && p.position === 'DEL' ? (isTopTeam ? 10 : 6) : isStarter && p.position === 'CEN' ? 3 : 0;
                const assists = isStarter && p.position === 'CEN' ? (isTopTeam ? 6 : 3) : isStarter && p.position === 'DEL' ? 3 : 0;
                const cleanSheets = isStarter && (p.position === 'POR' || p.position === 'DEF') ? (isTopTeam ? 10 : 6) : 0;
                return {
                    ...p,
                    stats: { goals, assists, minutes, appearances: apps, cleanSheets, yellowCards: 2, redCards: 0 }
                };
            })
        }));

        const res = processFullSeasonSquadProgression(teams, game.team.id, reserve);
        teams = res.updatedTeams;
        reserve = res.updatedUserReserve;
    }

    const end84Plus = teams.reduce((acc, t) => acc + t.squad.filter(p => p.rating >= 84).length, 0);
    // Previously exploded +110% (151 -> 317); calibrated system stays well-balanced
    assert.ok(
        end84Plus <= Math.round(baseline84Plus * 1.45),
        `84+ OVR elite count after 5 seasons should stay balanced: baseline=${baseline84Plus}, year5=${end84Plus}`
    );

    // Youth prospect generator stays calibrated
    const samples = Array.from({ length: 40 }, () => generateYouthPlayer('Top', 10, 'ARG', LeagueId.LIGA_ARGENTINA));
    const over76Init = samples.filter(s => s.rating > 76).length;
    assert.equal(over76Init, 0, 'Generated Top youth should not start >76 OVR at age 16-18');
});
