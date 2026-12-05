import test from 'node:test';
import assert from 'node:assert/strict';
import { createMockTeam, createMockPlayer } from '../helpers/testMocks';
import {
    simulateMatch,
    simulateMacroMatch,
    selectMatchSquad,
    getTeamStatsFromSquad,
    createInitialLeagueTable,
    determineCupWinner
} from '../../services/simulation';
import { computeRotatedXI, getPositionPenalty } from '../../services/tacticsService';
import { initializeGame } from '../../services/gameFactory';
import { isTeamEliminatedFromCup } from '../../services/seasonUtils';
import { gameReducer } from '../../state/reducer';
import { TEAMS } from '../../constants';
import { CupCompetition, LeagueId, Match } from '../../types';

const addDepthPlayers = (team: ReturnType<typeof createMockTeam>, baseRating: number) => {
    const extra = [
        createMockPlayer(team.id * 100 + 16, 'DEF', baseRating - 4),
        createMockPlayer(team.id * 100 + 17, 'DEF', baseRating - 4),
        createMockPlayer(team.id * 100 + 18, 'CEN', baseRating - 4),
        createMockPlayer(team.id * 100 + 19, 'CEN', baseRating - 4),
        createMockPlayer(team.id * 100 + 20, 'DEL', baseRating - 4),
    ];
    team.squad.push(...extra);
    return team;
};

test('AUDIT FIX 1: Player fatigue accumulates over consecutive midweek+weekend congestion and computeRotatedXI rotates tired starters', () => {
    const homeTeam = addDepthPlayers(createMockTeam(1, 'Home FC', LeagueId.LIGA_ARGENTINA, 82), 82);
    const awayTeam = addDepthPlayers(createMockTeam(2, 'Away FC', LeagueId.LIGA_ARGENTINA, 78), 78);

    const fixedStarterIds = homeTeam.squad.slice(0, 11).map(p => p.id);
    const benchIds = homeTeam.squad.slice(11, 18).map(p => p.id);
    homeTeam.customLineup = {
        formation: '4-4-2',
        starterIds: fixedStarterIds,
        benchIds,
        autoRotateTired: false,
    };

    const table = createInitialLeagueTable([homeTeam, awayTeam]);
    const homeRow = table[0];
    const awayRow = table[1];

    const initialStats = getTeamStatsFromSquad(homeTeam.squad.slice(0, 11), homeTeam.coach, '4-4-2');
    const initialAvg = (initialStats.attack + initialStats.midfield + initialStats.defense) / 3;

    // Simulate 4 congested turns: Sat -> Wed -> Sat -> Wed with realistic turn recovery (no fitness coach bonus)
    for (let turn = 0; turn < 4; turn++) {
        // Keep away team fresh and keep fixed home XI eligible to test pure fatigue accumulation
        awayTeam.squad.forEach(p => {
            p.condition = 98;
            p.isInjured = false;
            p.isSuspended = false;
            p.consecutiveMatches = 0;
        });
        homeTeam.squad.forEach(p => {
            p.isInjured = false;
            p.isSuspended = false;
        });

        simulateMatch(homeTeam, awayTeam, homeRow, awayRow, false, true);

        if (turn < 3) {
            const share = turn % 2 === 0 ? 3 / 7 : 4 / 7; // Sat->Wed = 3/7, Wed->Sat = 4/7
            const rec = Math.round(16 * share);
            homeTeam.squad.forEach(p => {
                p.condition = Math.min(100, (p.condition ?? 100) + rec);
            });
        }
    }

    const starterPlayers = fixedStarterIds.map(id => homeTeam.squad.find(p => p.id === id)!);
    const avgCondition = starterPlayers.reduce((sum, p) => sum + (p.condition ?? 100), 0) / starterPlayers.length;
    const minStreak = Math.min(...starterPlayers.map(p => p.consecutiveMatches ?? 0));

    assert.ok(avgCondition < 65, `Expected avg condition < 65 after 4 consecutive starts, got ${avgCondition.toFixed(1)}`);
    assert.ok(minStreak >= 3, `Expected consecutiveMatches >= 3 on unrotated starters, got ${minStreak}`);

    const fatiguedStats = getTeamStatsFromSquad(starterPlayers, homeTeam.coach, '4-4-2');
    const fatiguedAvg = (fatiguedStats.attack + fatiguedStats.midfield + fatiguedStats.defense) / 3;
    assert.ok(fatiguedAvg < initialAvg - 5, `Expected clear line drop from fatigue (${initialAvg.toFixed(1)} -> ${fatiguedAvg.toFixed(1)})`);

    // Make sure bench backups are fresh, then test computeRotatedXI
    homeTeam.squad.slice(11).forEach(p => {
        p.condition = 96;
        p.consecutiveMatches = 0;
    });
    const rotated = computeRotatedXI(homeTeam.squad, '4-4-2', fixedStarterIds, 76);
    const swappedOutCount = fixedStarterIds.filter(id => !rotated.starterIds.includes(id)).length;
    assert.ok(swappedOutCount >= 5, `Expected computeRotatedXI to rotate tired/overloaded starters, rotated ${swappedOutCount}`);
});

test('AUDIT FIX 2: Tactical formation modifiers, out-of-position GK penalty, benchIds order, and autoRotateTired', () => {
    const team = addDepthPlayers(createMockTeam(10, 'Tactics FC', LeagueId.PREMIER_LEAGUE, 80), 80);

    // Give uniform 80 rating to top 15 players so formation shape isolates attack/defense modifiers
    team.squad.forEach(p => {
        p.rating = 80;
        p.condition = 100;
    });

    team.customLineup = { formation: '4-3-3', starterIds: [] };
    const sq433 = selectMatchSquad({ ...team, coach: { ...team.coach!, preferredFormation: '4-3-3' }, customLineup: undefined });
    const stats433 = getTeamStatsFromSquad(sq433.starters, team.coach, '4-3-3');

    const sq532 = selectMatchSquad({ ...team, coach: { ...team.coach!, preferredFormation: '5-3-2' }, customLineup: undefined });
    const stats532 = getTeamStatsFromSquad(sq532.starters, team.coach, '5-3-2');

    assert.ok(stats433.attack > stats532.attack, `Expected 4-3-3 attack (${stats433.attack}) > 5-3-2 attack (${stats532.attack})`);
    assert.ok(stats532.defense > stats433.defense, `Expected 5-3-2 defense (${stats532.defense}) > 4-3-3 defense (${stats433.defense})`);

    // Out-of-position penalty: placing a striker (DEL) in POR slot (index 0)
    assert.equal(getPositionPenalty('DEL', 'POR'), 35);
    const gk = team.squad.find(p => p.position === 'POR')!;
    const del = team.squad.find(p => p.position === 'DEL')!;
    const normalIds = sq433.starters.map(p => p.id);
    const normalStats = getTeamStatsFromSquad(sq433.starters, team.coach, '4-3-3');

    const cursedIds = [del.id, ...normalIds.slice(1).map(id => (id === del.id ? gk.id : id))];
    const cursedStarters = cursedIds.map(id => team.squad.find(p => p.id === id)!);
    const cursedStats = getTeamStatsFromSquad(cursedStarters, team.coach, '4-3-3');
    assert.ok(
        cursedStats.defense < normalStats.defense - 5,
        `Expected striker in GK slot to heavily hurt defense (${normalStats.defense.toFixed(1)} -> ${cursedStats.defense.toFixed(1)})`
    );

    // benchIds priority & autoRotateTired
    const tiredStarterId = normalIds[1];
    const tiredPlayer = team.squad.find(p => p.id === tiredStarterId)!;
    tiredPlayer.condition = 55;

    const freshSamePos = team.squad.find(p => !normalIds.includes(p.id) && p.position === tiredPlayer.position)!;
    freshSamePos.condition = 95;

    const customBenchOrder = [
        freshSamePos.id,
        ...team.squad.filter(p => !normalIds.includes(p.id) && p.id !== freshSamePos.id).slice(0, 4).map(p => p.id)
    ];

    // Without autoRotateTired, tired starter stays & bench order is respected
    team.customLineup = {
        formation: '4-3-3',
        starterIds: normalIds,
        benchIds: customBenchOrder,
        autoRotateTired: false,
    };
    const nonRotated = selectMatchSquad(team);
    assert.ok(nonRotated.starters.some(p => p.id === tiredStarterId), 'Tired starter should remain when autoRotateTired is false');
    assert.equal(nonRotated.subs[0]?.id, customBenchOrder[0], 'First bench sub should respect custom benchIds order');

    // With autoRotateTired, tired (<65%) starter is swapped out for fresh (>=78%) same-position fit
    team.customLineup = {
        formation: '4-3-3',
        starterIds: normalIds,
        benchIds: customBenchOrder,
        autoRotateTired: true,
    };
    const autoRotated = selectMatchSquad(team);
    assert.ok(!autoRotated.starters.some(p => p.id === tiredStarterId), 'autoRotateTired should replace <65% starter');
    assert.ok(autoRotated.starters.some(p => p.id === freshSamePos.id), 'autoRotateTired should promote fresh same-position player');
});

test('AUDIT FIX 3: Coach satisfaction does not cripple strong squads, favorites dominate macro cup ties, UCL excludes Championship and completes 8 Swiss rounds', () => {
    const giant = createMockTeam(20, 'Giant 82 FC', LeagueId.PREMIER_LEAGUE, 82);
    giant.coach!.satisfactionLevel = 60;
    const minnow = createMockTeam(21, 'Minnow 68 FC', LeagueId.PRIMERA_NACIONAL, 68);
    minnow.coach!.satisfactionLevel = 95;

    const giantStats = getTeamStatsFromSquad(giant.squad.slice(0, 11), giant.coach, '4-4-2');
    const minnowStats = getTeamStatsFromSquad(minnow.squad.slice(0, 11), minnow.coach, '4-4-2');
    assert.ok(giantStats.attack > minnowStats.attack + 8);
    assert.ok(giantStats.midfield > minnowStats.midfield + 8);
    assert.ok(giantStats.defense > minnowStats.defense + 8);

    // 40 knockout cup ties between 85 OVR Top club vs 66 OVR Lower club via simulateMacroMatch
    const elite = createMockTeam(22, 'Elite 85', LeagueId.PREMIER_LEAGUE, 85);
    elite.tier = 'Top';
    const under = createMockTeam(23, 'Lower 66', LeagueId.PRIMERA_NACIONAL, 66);
    under.tier = 'Lower';

    let eliteAdvances = 0;
    for (let i = 0; i < 40; i++) {
        elite.squad.forEach(p => { p.condition = 95; p.consecutiveMatches = 0; });
        under.squad.forEach(p => { p.condition = 95; p.consecutiveMatches = 0; });
        const res = simulateMacroMatch(elite, under, undefined, undefined, true);
        const fx: Match = {
            id: `tie_${i}`,
            week: 10,
            homeTeamId: elite.id,
            awayTeamId: under.id,
            result: { homeScore: res.homeScore, awayScore: res.awayScore },
            penalties: res.penalties,
        };
        if (determineCupWinner(fx) === elite.id) {
            eliteAdvances++;
        }
    }
    assert.ok(eliteAdvances >= 28, `Expected 85 OVR side to advance >= 28/40 cup ties vs 66 OVR side, got ${eliteAdvances}/40`);

    const boca = TEAMS.find(t => t.id === 701)!;
    assert.ok(boca, 'Boca Juniors (701) must exist in TEAMS');
    const state = initializeGame({ selectedTeam: boca });

    const uclTeams = (state.cups.championsLeague.swissTable || []).map(r => state.allTeams.find(t => t.id === r.teamId)!);
    const uelTeams = (state.cups.europaLeague.swissTable || []).map(r => state.allTeams.find(t => t.id === r.teamId)!);
    assert.equal(uclTeams.filter(t => t.leagueId === LeagueId.CHAMPIONSHIP).length, 0, 'UCL must contain 0 Championship clubs');
    assert.equal(uelTeams.filter(t => t.leagueId === LeagueId.CHAMPIONSHIP).length, 0, 'UEL must contain 0 Championship clubs');

    // Every UCL Swiss participant (36 clubs) must appear in exactly 8 fixtures
    const matchCounts = new Map<number, number>();
    for (const r of state.cups.championsLeague.swissTable || []) {
        matchCounts.set(r.teamId, 0);
    }
    for (const f of state.cups.championsLeague.swissFixtures || []) {
        matchCounts.set(f.homeTeamId, (matchCounts.get(f.homeTeamId) || 0) + 1);
        matchCounts.set(f.awayTeamId, (matchCounts.get(f.awayTeamId) || 0) + 1);
    }
    assert.equal(matchCounts.size, 36);
    for (const [tid, count] of matchCounts.entries()) {
        assert.equal(count, 8, `Expected UCL Swiss team ${tid} to have 8 matches, got ${count}`);
    }

    // Copa Argentina includes Boca (701) and River (702)
    const caRound0 = state.cups.copaArgentina?.rounds?.[0];
    assert.ok(caRound0, 'Copa Argentina R1 should exist');
    const caIds = new Set<number>();
    caRound0.fixtures.forEach(f => {
        caIds.add(f.homeTeamId);
        caIds.add(f.awayTeamId);
    });
    assert.ok(caIds.has(701), 'Copa Argentina R1 must include Boca Juniors (701)');
    assert.ok(caIds.has(702), 'Copa Argentina R1 must include River Plate (702)');
});

test('AUDIT FIX 4: Boca Juniors in Season 1 Libertadores (6 group fixtures), no turn collisions, two-legged elimination check, and LOAD_GAME preservation', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const state = initializeGame({ selectedTeam: boca });

    // Boca must be placed directly in Copa Libertadores group stage in Season 1
    const libGroups = state.cups.copaLibertadores.groups || [];
    assert.equal(libGroups.length, 8);
    const bocaGroup = libGroups.find(g => g.teams.includes(701));
    assert.ok(bocaGroup, 'Boca Juniors (701) must be in Season 1 Copa Libertadores group stage');

    const bocaLibMatches = bocaGroup.fixtures.filter(f => f.homeTeamId === 701 || f.awayTeamId === 701);
    assert.equal(bocaLibMatches.length, 6, 'Boca must have 6 Libertadores group fixtures');
    assert.deepEqual(
        bocaLibMatches.map(f => f.week).sort((a, b) => a - b),
        [8, 10, 12, 14, 16, 18],
        'Libertadores group weeks must be 8, 10, 12, 14, 16, 18'
    );

    // 0 of Boca's matches in state.schedule should start pre-played
    const prePlayedBoca = state.schedule.filter(
        m => (m.homeTeamId === 701 || m.awayTeamId === 701) && m.result !== undefined
    );
    assert.equal(prePlayedBoca.length, 0, 'User club must have 0 pre-played fixtures at Season 1 start');

    // No club may have two unplayed fixtures on the exact same (week, Boolean(isMidweek)) turn
    const turnSlots = new Set<string>();
    for (const m of state.schedule) {
        if (m.result !== undefined) continue;
        const mw = m.isMidweek ? 1 : 0;
        const homeKey = `${m.homeTeamId}_${m.week}_${mw}`;
        const awayKey = `${m.awayTeamId}_${m.week}_${mw}`;
        assert.ok(!turnSlots.has(homeKey), `Schedule collision for team ${m.homeTeamId} at week ${m.week} midweek=${mw}`);
        assert.ok(!turnSlots.has(awayKey), `Schedule collision for team ${m.awayTeamId} at week ${m.week} midweek=${mw}`);
        turnSlots.add(homeKey);
        turnSlots.add(awayKey);
    }

    // Two-legged knockout elimination must wait for secondLegFixtures before marking a Leg-1 loser eliminated
    const twoLeggedCup: CupCompetition = {
        id: 'copa_libertadores',
        name: 'Copa Libertadores',
        type: 'groups',
        phase: 'knockout',
        currentRoundIndex: 0,
        statistics: { topScorers: [], championsHistory: [] },
        rounds: [
            {
                name: 'Round of 16',
                completed: false,
                fixtures: [
                    {
                        id: 'leg1',
                        week: 20,
                        isMidweek: true,
                        homeTeamId: 701,
                        awayTeamId: 702,
                        leg: 1,
                        result: { homeScore: 0, awayScore: 2 },
                    },
                ],
                secondLegFixtures: [
                    {
                        id: 'leg2',
                        week: 22,
                        isMidweek: true,
                        homeTeamId: 702,
                        awayTeamId: 701,
                        leg: 2,
                    },
                ],
            },
        ],
    };

    assert.equal(
        isTeamEliminatedFromCup(twoLeggedCup, 701),
        false,
        'Team losing Leg 1 of a two-legged tie must NOT be marked eliminated while Leg 2 is pending'
    );

    twoLeggedCup.rounds[0].secondLegFixtures![0].result = { homeScore: 1, awayScore: 1 };
    assert.equal(
        isTeamEliminatedFromCup(twoLeggedCup, 701),
        true,
        'Team losing aggregate (1-3) after both legs must be marked eliminated'
    );

    // LOAD_GAME preserves recopaSudamericana and clubWorldCup
    const reloaded = gameReducer(state, { type: 'LOAD_GAME', payload: state });
    assert.ok(reloaded.cups.recopaSudamericana, 'LOAD_GAME must preserve recopaSudamericana');
    assert.ok(reloaded.cups.clubWorldCup, 'LOAD_GAME must preserve clubWorldCup');
});
