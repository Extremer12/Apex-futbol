import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LEAGUE_COUNTRY, LeagueId } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { LEAGUE_REGISTRY } from '../../services/simulation/leagueRegistry';
import { generateSeasonSchedule } from '../../services/simulation/scheduleGenerator';
import { getSeasonSummaryData } from '../../services/seasonUtils';
import { finalizeTablesAndCups } from '../../services/season/seasonMatchFinalizer';
import { handleCupProgression } from '../../services/simulation/cupProgressionHandler';

const REGION_TO_COUNTRY: Record<string, string[]> = {
    Inglaterra: ['ENG'],
    España: ['ESP'],
    Alemania: ['GER'],
    Italia: ['ITA'],
    Francia: ['FRA'],
    Portugal: ['POR'],
    'Países Bajos': ['NED'],
    Argentina: ['ARG'],
    Brasil: ['BRA'],
    Paraguay: ['PAR'],
    Chile: ['CHI'],
    Colombia: ['COL'],
    México: ['MEX'],
    'EE.UU.': ['USA'],
    Uruguay: ['URU'],
    Ecuador: ['ECU'],
};

const COMP_ALLOWED_LEAGUES: Record<string, LeagueId[]> = {
    'Playoffs Championship': [LeagueId.CHAMPIONSHIP],
    'Playoffs Segunda División': [LeagueId.SEGUNDA_DIVISION_ESP],
    'Playoffs Serie B': [LeagueId.SERIE_B_ITA],
    'Promoción Bundesliga': [LeagueId.BUNDESLIGA, LeagueId.ZWEITE_BUNDESLIGA],
    'Promoción Eredivisie': [LeagueId.EREDIVISIE, LeagueId.EERSTEDIVISIE],
    'Promoción Primeira Liga': [LeagueId.PRIMEIRA_LIGA, LeagueId.LIGA_PORTUGAL_2],
    'Playoffs Segunda División Uruguay': [LeagueId.SEGUNDA_DIVISION_URU],
    'Primera Nacional (1º Ascenso)': [LeagueId.PRIMERA_NACIONAL],
    'Primera Nacional (Reducido)': [LeagueId.PRIMERA_NACIONAL],
    'Torneo Apertura': [LeagueId.LIGA_ARGENTINA],
    'Torneo Clausura': [LeagueId.LIGA_ARGENTINA],
    'Liguilla Liga MX': [LeagueId.LIGA_MX],
    'MLS Cup Playoffs': [LeagueId.MLS],
};

test('AUDIT (1): Heidenheim & 22w club never win cross-country playoffs, all 50+ champions match country, and SeasonEndModal matches startNewSeason 100%', () => {
    const heid = TEAMS.find(t => t.name.includes('Heidenheim'))!;
    assert.ok(heid, '1. FC Heidenheim must exist');
    const state = initializeGame({ selectedTeam: heid });
    state.currentWeek = 34;

    const summary = getSeasonSummaryData(state);
    const finalized = finalizeTablesAndCups({
        currentState: state,
        processedTeams: state.allTeams.map(t => ({ ...t })),
        currentSeason: state.season,
    });

    // 1. Heidenheim must never win non-German playoffs
    const heidTitles = summary.allChampions.filter(c => c.team?.id === heid.id).map(c => c.name);
    assert.ok(!heidTitles.includes('Playoffs Championship'), 'Heidenheim cannot win Championship Playoffs');
    assert.ok(!heidTitles.includes('Playoffs Segunda División'), 'Heidenheim cannot win Segunda Espana Playoffs');
    assert.ok(!heidTitles.includes('Playoffs Serie B'), 'Heidenheim cannot win Serie B Playoffs');
    assert.ok(!heidTitles.includes('Promoción Eredivisie'), 'Heidenheim cannot win Eredivisie Playoff');
    assert.ok(!heidTitles.includes('Promoción Primeira Liga'), 'Heidenheim cannot win Primeira Liga Playoff');
    assert.ok(!heidTitles.includes('Playoffs Segunda División Uruguay'), 'Heidenheim cannot win Uruguay Playoffs');
    assert.ok(!heidTitles.includes('MLS Cup Playoffs'), 'Heidenheim cannot win MLS Cup Playoffs');
    assert.ok(!heidTitles.includes('Liguilla Liga MX'), 'Heidenheim cannot win Liguilla Liga MX');

    // 2. Every single domestic champion in summary.allChampions must belong to the right country (and exact league when restricted)
    for (const item of summary.allChampions) {
        assert.ok(item.team, `Competition "${item.name}" must have a crowned champion`);
        if (item.region !== 'Internacional') {
            const expectedCountries = REGION_TO_COUNTRY[item.region];
            const actualCountry = LEAGUE_COUNTRY[item.team!.leagueId as LeagueId];
            assert.ok(
                expectedCountries?.includes(actualCountry),
                `${item.name} (${item.region}) crowned ${item.team!.name} (${actualCountry}) — cross-country leak!`
            );
        }
        const allowed = COMP_ALLOWED_LEAGUES[item.name];
        if (allowed) {
            assert.ok(
                allowed.includes(item.team!.leagueId as LeagueId),
                `${item.name} must crown a club from [${allowed.join(', ')}], got ${item.team!.name} (${item.team!.leagueId})`
            );
        }
    }

    // 3. Deterministic parity between getSeasonSummaryData and finalizeTablesAndCups
    assert.equal(summary.leagueChampion?.id, finalized.workingLeagueTables[LeagueId.BUNDESLIGA]?.[0]?.teamId);
    assert.equal(
        summary.allChampions.find(c => c.name === 'Playoffs Championship')?.team?.id,
        finalized.workingCups.championshipPlayoffs?.winnerId
    );
    assert.equal(
        summary.allChampions.find(c => c.name === 'Promoción Eredivisie')?.team?.id,
        finalized.workingCups.eredivisieRelegationPlayoff?.winnerId
    );

    // 4. Short 22-week league club (Serie B Ecuador) also produces 0 cross-country leaks
    const ecuB = TEAMS.find(t => t.leagueId === LeagueId.SERIE_B_ECU)!;
    const stateShort = initializeGame({ selectedTeam: ecuB });
    stateShort.currentWeek = 22;
    const shortSummary = getSeasonSummaryData(stateShort);
    for (const item of shortSummary.allChampions) {
        if (item.region !== 'Internacional' && item.team) {
            assert.ok(
                REGION_TO_COUNTRY[item.region]?.includes(LEAGUE_COUNTRY[item.team.leagueId as LeagueId]),
                `Short season (W22): ${item.name} leaked ${item.team.name}`
            );
        }
    }
});

test('AUDIT (2): All 31 leagues match registry team counts and exact schedule weeks (MLS 34w, Paraguay 44w, PN 36/38w)', () => {
    const sched = generateSeasonSchedule(TEAMS, 2026);
    for (const lid of Object.values(LeagueId)) {
        const teams = TEAMS.filter(t => t.leagueId === lid);
        const reg = LEAGUE_REGISTRY[lid];
        assert.equal(teams.length, reg.teamsCount, `${lid} team count must match LEAGUE_REGISTRY`);

        const tIds = new Set(teams.map(t => t.id));
        const matches = sched.filter(m => !m.isCupMatch && tIds.has(m.homeTeamId));
        const maxWeek = matches.reduce((mx, m) => Math.max(mx, m.week || 0), 0);

        if (lid === LeagueId.MLS) {
            assert.equal(maxWeek, 34, 'MLS schedule must span exactly 34 weeks');
            assert.equal((matches.length * 2) / teams.length, 34, 'Each MLS club must play 34 regular-season matches');
            // Check 0 same-week team collisions
            const seen = new Set<string>();
            for (const m of matches) {
                const k1 = `${m.week}_${m.homeTeamId}`;
                const k2 = `${m.week}_${m.awayTeamId}`;
                assert.ok(!seen.has(k1) && !seen.has(k2), `MLS week ${m.week} collision`);
                seen.add(k1);
                seen.add(k2);
            }
        } else if (lid === LeagueId.COPA_DE_PRIMERA) {
            assert.equal(maxWeek, 44, 'Paraguay Copa de Primera must span 44 weeks (Apertura + Clausura)');
            assert.equal((matches.length * 2) / teams.length, 44, 'Each Paraguayan club must play 44 league matches');
        } else if (lid === LeagueId.PRIMERA_NACIONAL) {
            assert.equal(teams.length, 36);
            assert.equal(reg.maxWeeks, 38);
            assert.equal(maxWeek, 34);
        }
    }
});

test('AUDIT (3): Copa Argentina schedules 6th round (Final) cleanly at Week 39 (never backwards in time)', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const state = initializeGame({ selectedTeam: boca });
    // Force Copa Argentina to roundIndex 4 (Semis played at W35) and advance at W35
    const copa = state.cups.copaArgentina!;
    while (copa.rounds.length < 5) {
        const prev = copa.rounds[copa.rounds.length - 1];
        prev.completed = true;
        prev.fixtures.forEach(f => {
            f.result = { homeScore: 2, awayScore: 1, events: [], scorers: [] };
        });
        const nextFixtures = [];
        for (let i = 0; i < prev.fixtures.length; i += 2) {
            nextFixtures.push({
                week: copa.rounds.length === 4 ? 35 : 15,
                homeTeamId: prev.fixtures[i].homeTeamId,
                awayTeamId: prev.fixtures[i + 1].homeTeamId,
                competition: 'Copa_Argentina' as const,
                isCupMatch: true,
                isMidweek: true,
            });
        }
        copa.rounds.push({ name: copa.rounds.length === 4 ? 'Semi-Final' : 'Round', fixtures: nextFixtures, completed: false });
        copa.currentRoundIndex = copa.rounds.length - 1;
    }
    const semiRound = copa.rounds[4];
    semiRound.fixtures.forEach(f => {
        f.result = { homeScore: 1, awayScore: 0, events: [], scorers: [] };
        state.schedule.push(f);
    });
    const res = handleCupProgression(state.cups, state.schedule, state.allTeams, 35, 36, state.leagueTables, 'midweek', boca.id, state.season);
    const finalRound = res.updatedCups.copaArgentina?.rounds[5];
    assert.ok(finalRound, 'Copa Argentina Final round (index 5) must be scheduled');
    assert.equal(finalRound.fixtures[0].week, 39, 'Copa Argentina Final must be scheduled at Week 39 (> Week 35 Semis)');
});

test('AUDIT (4): UEFA_EXTRA_TEAMS (24 real clubs) integrate cleanly into 36-team Champions League & Europa League with 0 overlap', async () => {
    const { UEFA_EXTRA_TEAMS } = await import('../../data/teams/uefaExtraClubs');
    const { getTeamConfederationAndCountry, isGuestConfederationLeagueId } = await import('../../data/teams/worldCwcClubs');

    assert.equal(UEFA_EXTRA_TEAMS.length, 24, 'UEFA_EXTRA_TEAMS must have 24 clubs');
    assert.equal(isGuestConfederationLeagueId('UEFA'), true, 'UEFA must be recognized as guest confederation leagueId');

    for (const c of UEFA_EXTRA_TEAMS) {
        const meta = getTeamConfederationAndCountry(c);
        assert.equal(meta.confederation, 'UEFA');
        assert.equal(meta.country, c.country);
    }

    const ars = TEAMS.find(t => t.id === 1)!;
    const state = initializeGame({ selectedTeam: ars });
    const clIds = new Set((state.cups.championsLeague.swissTable || []).map(r => r.teamId));
    const elIds = new Set((state.cups.europaLeague.swissTable || []).map(r => r.teamId));

    assert.equal(clIds.size, 36, 'Champions League must have 36 teams');
    assert.equal(elIds.size, 36, 'Europa League must have 36 teams');

    const overlap = [...clIds].filter(id => elIds.has(id));
    assert.equal(overlap.length, 0, 'Champions League and Europa League must have 0 overlapping teams');

    const uefaExtraInCl = UEFA_EXTRA_TEAMS.filter(c => clIds.has(c.id));
    const uefaExtraInEl = UEFA_EXTRA_TEAMS.filter(c => elIds.has(c.id));
    assert.ok(uefaExtraInCl.length >= 10, `Champions League should include >=10 UEFA extra clubs, got ${uefaExtraInCl.length}`);
    assert.ok(uefaExtraInEl.length >= 8, `Europa League should include >=8 UEFA extra clubs, got ${uefaExtraInEl.length}`);
});
