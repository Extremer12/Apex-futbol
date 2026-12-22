import test from 'node:test';
import assert from 'node:assert/strict';
import {
    getOfficialPresidentProfile,
    getOfficialProfileStorageKey,
    saveOfficialPresidentProfile,
} from '../../services/accountProfileService';

test('BLOQUE 1: Single official president profile persists per account and preserves accumulated XP/trophies', () => {
    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, String(v)); },
        removeItem: (k: string) => { store.delete(k); },
    };

    const userId = 'user-abc-123';
    assert.equal(getOfficialPresidentProfile(userId), null);

    const created = saveOfficialPresidentProfile({
        name: 'Cristian Bordón',
        firstName: 'Cristian',
        lastName: 'Bordón',
        age: 38,
        nationality: 'Argentina',
        style: 'Canterano',
        experience: 120,
        trophiesTotal: 4,
    }, userId);

    assert.equal(created.accountProfileId, userId);
    assert.ok(store.has(getOfficialProfileStorageKey(userId)));

    const loaded = getOfficialPresidentProfile(userId)!;
    assert.equal(loaded.name, 'Cristian Bordón');
    assert.equal(loaded.experience, 120);
    assert.equal(loaded.trophiesTotal, 4);
    assert.equal(loaded.style, 'Canterano');
});

test('BLOQUE 2: 100 presidential levels slow curve, all clubs unlocked, and FREE mode awards 0 XP', async () => {
    const {
        PRESIDENT_LEVELS,
        getPresidentLevelInfo,
        getClubRequiredLevel,
        awardPresidentXp,
        getTrophyXpReward,
    } = await import('../../services/presidentialProgression');

    assert.equal(PRESIDENT_LEVELS.length, 100, 'Must have 100 presidential levels');
    assert.equal(PRESIDENT_LEVELS[0].level, 1);
    assert.equal(PRESIDENT_LEVELS[99].level, 100);
    assert.ok(PRESIDENT_LEVELS[4].minXp >= 100 && PRESIDENT_LEVELS[4].minXp <= 180, 'Lv.5 ~2 seasons (~130 XP)');
    assert.ok(PRESIDENT_LEVELS[14].minXp >= 900 && PRESIDENT_LEVELS[14].minXp <= 1300, 'Lv.15 ~12-15 seasons');
    assert.ok(PRESIDENT_LEVELS[99].minXp >= 30_000 && PRESIDENT_LEVELS[99].minXp <= 50_000, 'Lv.100 clean non-million cap');

    assert.equal(getClubRequiredLevel('Top'), 1);
    assert.equal(getClubRequiredLevel('Mid'), 1);
    assert.equal(getClubRequiredLevel('Lower'), 1);

    assert.equal(getTrophyXpReward('Copa Libertadores', 'cup'), 60);
    assert.equal(getTrophyXpReward('Mundial de Clubes FIFA', 'cup'), 80);
    assert.equal(getTrophyXpReward('LaLiga EA Sports', 'league'), 30);
    assert.equal(getTrophyXpReward('Supercopa Argentina', 'cup'), 8);

    const freeProfile = awardPresidentXp({ name: 'Sandbox', experience: 50 }, 100, 'FREE');
    assert.equal(freeProfile.experience, 50, 'FREE mode never awards official XP');
    assert.equal(getPresidentLevelInfo(0).level, 1);
});

test('BLOQUE 3: Multi-career accumulator is idempotent across reloads and aggregates separate careers', async () => {
    const { TEAMS } = await import('../../constants');
    const { initializeGame } = await import('../../services/gameFactory');
    const { syncCareerToOfficialProfile } = await import('../../services/accountProfileService');

    const store = new Map<string, string>();
    (globalThis as any).localStorage = {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, String(v)); },
        removeItem: (k: string) => { store.delete(k); },
    };

    const boca = TEAMS.find(t => t.id === 701)!;
    const depor = TEAMS.find(t => t.id === 909)!;

    const career1 = initializeGame({ selectedTeam: boca, playerProfile: { name: 'Multi Presi', gameMode: 'REALISTIC' } });
    career1.careerId = 'career_boca_1';
    career1.team.trophyCabinet = [
        { id: 't1', name: 'Copa Libertadores', season: 2026, type: 'cup' },
        { id: 't2', name: 'Copa Argentina', season: 2026, type: 'cup' },
    ];
    career1.seasonHistory = [
        {
            season: 2026,
            leagueId: boca.leagueId,
            leagueName: 'Liga Argentina',
            userTeamId: boca.id,
            userTeamName: boca.name,
            userPosition: 1,
            userPoints: 70,
            userWon: 21,
            userDrawn: 7,
            userLost: 4,
            leagueChampion: boca.name,
            cupWinners: [],
            promotedTeams: [],
            relegatedTeams: [],
            endBalance: 50_000_000,
        },
    ];

    // Syncing same career twice must NOT duplicate matches or trophies
    const afterFirstSync = syncCareerToOfficialProfile(career1, 'uid-multi')!;
    const afterDuplicateSync = syncCareerToOfficialProfile(career1, 'uid-multi')!;
    assert.equal(afterDuplicateSync.totalMatches, afterFirstSync.totalMatches);
    assert.equal(afterDuplicateSync.trophiesTotal, 2);
    assert.equal(afterDuplicateSync.continentalTitles, 1);
    assert.equal(afterDuplicateSync.cupTitles, 1);

    // Adding a second Realistic career adds its trophies and distinct club cleanly
    const career2 = initializeGame({ selectedTeam: depor, playerProfile: { name: 'Multi Presi', gameMode: 'REALISTIC' } });
    career2.careerId = 'career_depor_2';
    career2.team.trophyCabinet = [
        { id: 't3', name: 'LaLiga EA Sports', season: 2027, type: 'league' },
    ];
    const combined = syncCareerToOfficialProfile(career2, 'uid-multi')!;
    assert.equal(combined.trophiesTotal, 3);
    assert.equal(combined.leagueTitles, 1);
    assert.equal(combined.continentalTitles, 1);
    assert.equal(combined.cupTitles, 1);
    assert.equal(combined.clubsManaged?.length, 2);

    // FREE mode career must NOT touch official profile
    const freeCareer = initializeGame({ selectedTeam: depor, playerProfile: { name: 'Multi Presi', gameMode: 'FREE' } });
    freeCareer.gameMode = 'FREE';
    assert.equal(syncCareerToOfficialProfile(freeCareer, 'uid-multi'), null);
});

test('BLOQUE 4: calculateOfficialProfileScore weights international/league titles, mandates, XP and wins', async () => {
    const { calculateOfficialProfileScore } = await import('../../services/leaderboard.ts');
    const { getPresidentLevelInfo } = await import('../../services/presidentialProgression.ts');

    const levelAt100 = getPresidentLevelInfo(100).level;
    const expectedBase = Math.round(100 * 0.4 + levelAt100 * 25 + 10 * 3);

    const base = calculateOfficialProfileScore({
        experience: 100,
        careerWins: 10,
        leagueTitles: 0,
        continentalTitles: 0,
        worldTitles: 0,
        trophiesTotal: 0,
        mandatesCompleted: 0,
    });
    assert.equal(base, expectedBase);

    const withSupercup = calculateOfficialProfileScore({
        experience: 100,
        careerWins: 10,
        trophiesTotal: 1, // 1 other cup = +45
    });
    const withLeague = calculateOfficialProfileScore({
        experience: 100,
        careerWins: 10,
        leagueTitles: 1,
        trophiesTotal: 1, // +120
    });
    const withIntl = calculateOfficialProfileScore({
        experience: 100,
        careerWins: 10,
        continentalTitles: 1,
        trophiesTotal: 1, // +220
    });
    const withMandate = calculateOfficialProfileScore({
        experience: 100,
        careerWins: 10,
        mandatesCompleted: 1, // +60
    });

    assert.equal(withSupercup - base, 45);
    assert.equal(withLeague - base, 120);
    assert.equal(withIntl - base, 220);
    assert.equal(withMandate - base, 60);
    assert.ok(withIntl > withLeague && withLeague > withSupercup);
});

test('SECURITY: New career isolates XP from officialProfile and repairs inflated legacy snapshots', async () => {
    const { TEAMS } = await import('../../constants');
    const { initializeGame } = await import('../../services/gameFactory');
    const { mergeOfficialProfiles } = await import('../../services/careerAccumulator');
    const { PackManifestValidator } = await import('../../services/resources/PackManifest');
    const { sanitizeSvgContent } = await import('../../services/resources/PackManager');

    const boca = TEAMS.find(t => t.id === 701)!;
    const newCareer = initializeGame({
        selectedTeam: boca,
        playerProfile: {
            name: 'Tester',
            gameMode: 'REALISTIC',
            experience: 9322,
            careerSnapshots: {
                old_career: {
                    careerId: 'old_career',
                    clubName: 'Manchester Utd',
                    lastSeason: 2040,
                    matches: 570,
                    wins: 556,
                    draws: 10,
                    losses: 4,
                    trophiesTotal: 78,
                    leagueTitles: 14,
                    cupTitles: 27,
                    continentalTitles: 14,
                    worldTitles: 23,
                    promotions: 0,
                    mandatesCompleted: 3,
                    electionsWon: 3,
                    clubsManaged: ['Manchester Utd'],
                    peakNetWorth: 1000,
                    xpEarned: 4702,
                    updatedAt: new Date().toISOString(),
                },
            },
        },
    });
    assert.equal(newCareer.playerProfile?.experience, 0, 'New career must start with isolated 0 XP');
    assert.equal(newCareer.playerProfile?.careerSnapshots, undefined, 'New career must not embed global careerSnapshots');

    const repaired = mergeOfficialProfiles(null, {
        name: 'J J',
        experience: 401473,
        careerSnapshots: {
            inflated_atleti: {
                careerId: 'inflated_atleti',
                clubName: 'Atlético Madrid',
                lastSeason: 2029,
                matches: 116,
                wins: 100,
                draws: 10,
                losses: 6,
                trophiesTotal: 6,
                leagueTitles: 3,
                cupTitles: 3,
                continentalTitles: 0,
                worldTitles: 0,
                promotions: 0,
                mandatesCompleted: 0,
                electionsWon: 0,
                clubsManaged: ['Atlético Madrid'],
                peakNetWorth: 2000,
                xpEarned: 200982,
                updatedAt: new Date().toISOString(),
            },
        },
    })!;
    assert.equal(repaired.experience, 345, 'Inflated legacy/duplicated snapshot XP must be auto-repaired to canonical 345 XP');

    assert.throws(() => PackManifestValidator.sanitizePath('http://insecure.example.com/logo.png'), /Security Violation/);
    const cleanSvg = sanitizeSvgContent('<svg><use href="javascript:alert(1)"/><rect onload="alert(1)"/></svg>');
    assert.ok(!cleanSvg.includes('<use') && !cleanSvg.includes('onload'));
});
