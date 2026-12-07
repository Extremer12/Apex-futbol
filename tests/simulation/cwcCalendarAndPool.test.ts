import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId } from '../../types';
import {
    CWC_CONFEDERATION_QUOTAS,
    CWC_FAIR_PLAY_PENALTIES,
    CWC_TOTAL_TEAMS,
    getContributionCycleForSeason,
    getCwcHostConfig,
    getNextClubWorldCupSeason,
    getQualifyingCycleForEdition,
    isClubWorldCupPreTournamentWindowOpen,
    isClubWorldCupSeason,
} from '../../services/cwcCalendar';
import {
    WORLD_CWC_GUEST_CLUBS,
    getTeamConfederationAndCountry,
    isGuestConfederationLeagueId,
} from '../../data/teams/worldCwcClubs';
import { getTeamStadium } from '../../data/stadiums';
import { initializeGame } from '../../services/gameFactory';

test('CWC PART 1: Official quadrennial calendar, cycle windows, host rotation, and quotas', () => {
    assert.equal(isClubWorldCupSeason(2025), true);
    assert.equal(isClubWorldCupSeason(2026), false);
    assert.equal(isClubWorldCupSeason(2027), false);
    assert.equal(isClubWorldCupSeason(2028), false);
    assert.equal(isClubWorldCupSeason(2029), true);
    assert.equal(isClubWorldCupSeason(2030), false);
    assert.equal(isClubWorldCupSeason(2033), true);
    assert.equal(isClubWorldCupSeason(2037), true);

    assert.equal(getNextClubWorldCupSeason(2026), 2029);
    assert.equal(getNextClubWorldCupSeason(2028), 2029);
    assert.equal(getNextClubWorldCupSeason(2029), 2029);
    assert.equal(getNextClubWorldCupSeason(2030), 2033);

    const cycle2029 = getQualifyingCycleForEdition(2029);
    assert.deepEqual(cycle2029, { startSeason: 2025, endSeason: 2028, editionSeason: 2029 });

    assert.equal(getContributionCycleForSeason(2025).targetTournamentSeason, 2029);
    assert.equal(getContributionCycleForSeason(2028).targetTournamentSeason, 2029);
    assert.equal(getContributionCycleForSeason(2029).targetTournamentSeason, 2033);

    const quotaTotal = Object.values(CWC_CONFEDERATION_QUOTAS).reduce((sum, n) => sum + n, 0);
    assert.equal(quotaTotal, CWC_TOTAL_TEAMS);
    assert.equal(CWC_CONFEDERATION_QUOTAS.UEFA, 12);
    assert.equal(CWC_CONFEDERATION_QUOTAS.CONMEBOL, 6);
    assert.equal(CWC_CONFEDERATION_QUOTAS.CONCACAF, 4);
    assert.equal(CWC_CONFEDERATION_QUOTAS.AFC, 4);
    assert.equal(CWC_CONFEDERATION_QUOTAS.CAF, 4);
    assert.equal(CWC_CONFEDERATION_QUOTAS.OFC, 1);
    assert.equal(CWC_CONFEDERATION_QUOTAS.HOST, 1);

    assert.deepEqual(CWC_FAIR_PLAY_PENALTIES, {
        YELLOW: -1,
        SECOND_YELLOW: -3,
        DIRECT_RED: -4,
        YELLOW_AND_DIRECT_RED: -5,
    });

    assert.equal(getCwcHostConfig(2025).countryCode, 'USA');
    assert.equal(getCwcHostConfig(2029).countryCode, 'ESP');
    assert.equal(getCwcHostConfig(2033).countryCode, 'BRA');

    assert.equal(isClubWorldCupPreTournamentWindowOpen(2026, new Date('2026-06-05T12:00:00')), false);
    assert.equal(isClubWorldCupPreTournamentWindowOpen(2029, new Date('2029-06-05T12:00:00')), true);
    assert.equal(isClubWorldCupPreTournamentWindowOpen(2029, new Date('2029-06-15T12:00:00')), false);
});

test('CWC PART 1: Global AFC/CAF/OFC club pool integrity, unique IDs, 6 confederations, and zero league contamination', () => {
    // 1. No duplicate Team IDs or Player IDs across entire catalog
    const seenTeamIds = new Set<number>();
    const seenPlayerIds = new Set<number>();
    for (const team of TEAMS) {
        assert.equal(seenTeamIds.has(team.id), false, `Duplicate team id ${team.id} (${team.name})`);
        seenTeamIds.add(team.id);
        for (const p of team.squad) {
            assert.equal(seenPlayerIds.has(p.id), false, `Duplicate player id ${p.id} in ${team.name}`);
            seenPlayerIds.add(p.id);
        }
    }

    // 2. All 6 FIFA confederations present & guest clubs resolve stadiums/countries cleanly
    const confedsSeen = new Set<string>();
    for (const team of TEAMS) {
        confedsSeen.add(getTeamConfederationAndCountry(team).confederation);
    }
    assert.deepEqual(
        ['UEFA', 'CONMEBOL', 'CONCACAF', 'AFC', 'CAF', 'OFC'].every(c => confedsSeen.has(c)),
        true
    );

    const toronto = TEAMS.find(t => t.id === 2414);
    assert.ok(toronto, 'Toronto FC must exist in MLS');
    assert.deepEqual(getTeamConfederationAndCountry(toronto!), { confederation: 'CONCACAF', country: 'CAN' });

    for (const guest of WORLD_CWC_GUEST_CLUBS) {
        assert.equal(isGuestConfederationLeagueId(guest.leagueId), true);
        const stadium = getTeamStadium(guest);
        assert.ok(stadium.name && !stadium.name.endsWith('Stadium Stadium'), `Authentic stadium for ${guest.name}`);
    }

    // 3. Domestic league tables on initializeGame contain zero guest clubs
    const realMadrid = TEAMS.find(t => t.id === 201)!;
    const state = initializeGame({ selectedTeam: realMadrid });
    const playableLeagues = Object.values(LeagueId);
    assert.equal(Object.keys(state.leagueTables).length, playableLeagues.length);
    const guestIdSet = new Set(WORLD_CWC_GUEST_CLUBS.map(g => g.id));
    for (const lid of playableLeagues) {
        const rows = state.leagueTables[lid];
        assert.equal(rows.some(r => guestIdSet.has(r.teamId)), false, `Guest club leaked into ${lid}`);
    }
});
