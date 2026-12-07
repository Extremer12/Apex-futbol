import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { CupCompetition, CwcCycleState, LeagueId, LeagueTableRow, Match, Team } from '../../types';
import { getTeamConfederationAndCountry } from '../../data/teams/worldCwcClubs';
import {
    recordContinentalSeasonIntoCycle,
    resolveCwc32Qualifiers,
    compareCwcCycleEntries,
} from '../../services/cwcCycleTracker';
import {
    generateClubWorldCupGroups,
    sortClubWorldCupGroupTable,
    initializeClubWorldCupSeason,
} from '../../services/clubWorldCupEngine';
import { progressInternationalCup } from '../../services/simulation/cupGenerator';

test('CWC PART 2: Exact UEFA (+2/+1/+4/+5/+1) vs FIFA (+3/+1/+3/+3) 90-min scoring & EL/Sudamericana 0 pts', () => {
    const madrid = TEAMS.find(t => t.id === 201)!;   // ESP UEFA
    const city = TEAMS.find(t => t.id === 5)!;       // ENG UEFA
    const river = TEAMS.find(t => t.id === 702)!;    // ARG CONMEBOL
    const boca = TEAMS.find(t => t.id === 701)!;     // ARG CONMEBOL
    const sevilla = TEAMS.find(t => t.id === 210)!;  // ESP in Europa League (must get 0 pts)

    const baseCycle: CwcCycleState = {
        cycleStartSeason: 2025,
        cycleEndSeason: 2028,
        targetTournamentSeason: 2029,
        hostCountry: 'ESP',
        champions: [],
        clubEntries: {},
    };

    const ucl: CupCompetition = {
        id: 'champions_league',
        name: 'UEFA Champions League',
        type: 'swiss',
        phase: 'finished',
        winnerId: madrid.id,
        swissTable: [
            { teamId: madrid.id, position: 1, played: 1, won: 1, drawn: 0, lost: 0, goalsFor: 2, goalsAgainst: 0, goalDifference: 2, points: 3 },
            { teamId: city.id, position: 2, played: 1, won: 0, drawn: 0, lost: 1, goalsFor: 0, goalsAgainst: 2, goalDifference: -2, points: 0 },
        ],
        swissFixtures: [
            { week: 4, homeTeamId: madrid.id, awayTeamId: city.id, result: { homeScore: 2, awayScore: 0, ninetyMinScore: { home: 2, away: 0 } } },
        ],
        rounds: [
            {
                name: 'Playoffs 16vos',
                completed: true,
                fixtures: [
                    // Preliminary playoff round: must grant 0 match pts under UEFA CWC coefficient rules
                    { week: 22, homeTeamId: city.id, awayTeamId: madrid.id, result: { homeScore: 3, awayScore: 0 } },
                ],
            },
            {
                name: 'Round of 16',
                completed: true,
                fixtures: [{ week: 26, homeTeamId: madrid.id, awayTeamId: city.id, result: { homeScore: 1, awayScore: 1 } }],
            },
            {
                name: 'Quarter-Final',
                completed: true,
                fixtures: [{ week: 30, homeTeamId: madrid.id, awayTeamId: city.id, result: { homeScore: 1, awayScore: 0 } }],
            },
            {
                name: 'Semi-Final',
                completed: true,
                fixtures: [{ week: 34, homeTeamId: madrid.id, awayTeamId: city.id, result: { homeScore: 0, awayScore: 0 } }],
            },
            {
                // 0-0 at 90 minutes, won 2-0 in Extra Time -> must score ONLY +1 draw for 90' result!
                name: 'Final',
                completed: true,
                fixtures: [{
                    week: 37,
                    homeTeamId: madrid.id,
                    awayTeamId: city.id,
                    result: { homeScore: 2, awayScore: 0, ninetyMinScore: { home: 0, away: 0 } },
                }],
            },
        ],
        currentRoundIndex: 4,
    };

    const lib: CupCompetition = {
        id: 'copa_libertadores',
        name: 'Copa Libertadores',
        type: 'groups',
        phase: 'finished',
        winnerId: river.id,
        groups: [
            {
                id: 'lib_g1',
                name: 'Grupo A',
                teams: [river.id, boca.id],
                table: [],
                fixtures: [
                    { week: 6, homeTeamId: river.id, awayTeamId: boca.id, result: { homeScore: 2, awayScore: 1, ninetyMinScore: { home: 2, away: 1 } } },
                ],
            },
        ],
        rounds: [
            {
                name: 'Phase 3',
                completed: true,
                // Preliminary phase: 0 points!
                fixtures: [{ week: 2, homeTeamId: boca.id, awayTeamId: river.id, result: { homeScore: 4, awayScore: 0 } }],
            },
            {
                name: 'Round of 16',
                completed: true,
                fixtures: [{ week: 22, homeTeamId: river.id, awayTeamId: boca.id, result: { homeScore: 1, awayScore: 0 } }],
            },
        ],
        currentRoundIndex: 1,
    };

    const elCup: CupCompetition = {
        id: 'europa_league',
        name: 'UEFA Europa League',
        type: 'swiss',
        phase: 'finished',
        winnerId: sevilla.id,
        swissTable: [{ teamId: sevilla.id, position: 1, played: 1, won: 1, drawn: 0, lost: 0, goalsFor: 3, goalsAgainst: 0, goalDifference: 3, points: 3 }],
        swissFixtures: [],
        rounds: [],
        currentRoundIndex: 0,
    };

    const updated = recordContinentalSeasonIntoCycle(
        baseCycle,
        { championsLeague: ucl, copaLibertadores: lib, europaLeague: elCup } as any,
        {},
        TEAMS,
        2026
    );

    // Real Madrid expected UEFA points:
    // +4 League Phase + 2 (W vs City) + 5 (R16) + 1 (D in R16) + 1 (QF) + 2 (W in QF) + 1 (SF) + 1 (D in SF) + 1 (Final) + 1 (90' Draw in Final) = 19
    assert.equal(updated.clubEntries[madrid.id]?.seasonPoints[2026], 19, 'UEFA scoring formula exact at 90 minutes');
    assert.equal(updated.clubEntries[sevilla.id], undefined, 'Europa League must award 0 CWC points');

    // River expected Libertadores points:
    // +3 Group + 3 (W vs Boca) + 3 (R16 reached) + 3 (W in R16) = 12 (Phase 3 ignored!)
    assert.equal(updated.clubEntries[river.id]?.seasonPoints[2026], 12, 'Libertadores must ignore Phase 3 and apply +3W/+3Group/+3KO');

    // 4-year ranking tiebreakers: highest single-season score beats earlier points
    const e1 = {
        teamId: 10, teamName: 'A', confederation: 'UEFA' as const, country: 'ENG',
        totalPoints: 50, seasonPoints: { 2025: 25, 2026: 25, 2027: 0, 2028: 0 },
        bestSingleSeasonPoints: 25, mostRecentSeasonPoints: 25, goalDifference: 10, goalsFor: 30, continentalTitlesInCycle: []
    };
    const e2 = {
        teamId: 11, teamName: 'B', confederation: 'UEFA' as const, country: 'ESP',
        totalPoints: 50, seasonPoints: { 2025: 10, 2026: 10, 2027: 30, 2028: 0 },
        bestSingleSeasonPoints: 30, mostRecentSeasonPoints: 30, goalDifference: 5, goalsFor: 20, continentalTitlesInCycle: []
    };
    assert.ok(compareCwcCycleEntries(e1, e2, 2028, 2025) > 0, 'Tiebreaker 1: higher single-season score (30 vs 25) must rank first');
});

test('CWC PART 2: Repeat champion spillover, 2-per-country cap, and 3-4 champion exception', () => {
    const brazilClubs = TEAMS.filter(t => t.leagueId === LeagueId.BRASILEIRAO);
    const argClubs = TEAMS.filter(t => t.leagueId === LeagueId.LIGA_ARGENTINA);
    const engClubs = TEAMS.filter(t => t.leagueId === LeagueId.PREMIER_LEAGUE);

    // Scenario A: Real Madrid & Man City repeat UCL; Arsenal & Liverpool follow in England ranking ->
    // 2nd repeat frees slot to ranking, EXCEPT England hits strict 2-per-country cap (Arsenal blocked!)
    const madrid = TEAMS.find(t => t.id === 201)!;
    const barca = TEAMS.find(t => t.id === 202)!;
    const city = engClubs[0];
    const liverpool = engClubs[1];
    const arsenal = engClubs[2]; // 3rd English club must be BLOCKED!
    const chelsea = engClubs[3]; // 4th English club must ALSO be BLOCKED!

    const cycleA: CwcCycleState = {
        cycleStartSeason: 2025,
        cycleEndSeason: 2028,
        targetTournamentSeason: 2029,
        hostCountry: 'ESP',
        champions: [
            // UEFA: Madrid repeats twice, City once, Barca once (4 titles = 3 unique clubs -> 1 spillover!)
            { season: 2025, confederation: 'UEFA', teamId: madrid.id, teamName: madrid.name, country: 'ESP' },
            { season: 2026, confederation: 'UEFA', teamId: madrid.id, teamName: madrid.name, country: 'ESP' },
            { season: 2027, confederation: 'UEFA', teamId: city.id, teamName: city.name, country: 'ENG' },
            { season: 2028, confederation: 'UEFA', teamId: barca.id, teamName: barca.name, country: 'ESP' },
            // CONMEBOL Exception: 4 DIFFERENT Brazilian clubs win Libertadores 2025-2028!
            { season: 2025, confederation: 'CONMEBOL', teamId: brazilClubs[0].id, teamName: brazilClubs[0].name, country: 'BRA' },
            { season: 2026, confederation: 'CONMEBOL', teamId: brazilClubs[1].id, teamName: brazilClubs[1].name, country: 'BRA' },
            { season: 2027, confederation: 'CONMEBOL', teamId: brazilClubs[2].id, teamName: brazilClubs[2].name, country: 'BRA' },
            { season: 2028, confederation: 'CONMEBOL', teamId: brazilClubs[3].id, teamName: brazilClubs[3].name, country: 'BRA' },
        ],
        clubEntries: {},
    };

    const makeEntry = (t: Team, pts: number) => {
        const meta = getTeamConfederationAndCountry(t);
        cycleA.clubEntries[t.id] = {
            teamId: t.id, teamName: t.name, confederation: meta.confederation, country: meta.country,
            totalPoints: pts, seasonPoints: { 2028: pts }, bestSingleSeasonPoints: pts, mostRecentSeasonPoints: pts,
            goalDifference: 20, goalsFor: 40, continentalTitlesInCycle: [],
        };
    };

    // Rank English & Brazilian ranking contenders ridiculously high to test country cap blocking
    makeEntry(liverpool, 200);
    makeEntry(arsenal, 199);
    makeEntry(chelsea, 198);
    makeEntry(brazilClubs[4], 300); // 5th Brazilian club must be BLOCKED by cap!
    makeEntry(argClubs[0], 90);
    makeEntry(argClubs[1], 88);
    makeEntry(argClubs[2], 87);     // 3rd Argentine club blocked by 2-per-country cap!

    const resA = resolveCwc32Qualifiers(cycleA, TEAMS, undefined, 2029);
    const qualifiedIds = new Set(resA.qualifiers.map(q => q.team.id));

    assert.equal(resA.qualifiers.length, 32);
    // All 4 distinct Brazilian continental champions qualify under the sole 3-4 champions exception
    for (let i = 0; i < 4; i++) {
        assert.equal(qualifiedIds.has(brazilClubs[i].id), true, `Brazilian champion ${brazilClubs[i].name} must qualify`);
    }
    assert.equal(qualifiedIds.has(brazilClubs[4].id), false, '5th Brazilian club must be blocked from ranking once cap reached');

    // England: City (champion) + Liverpool (#1 ranking) = 2/2 -> Arsenal & Chelsea MUST be blocked!
    assert.equal(qualifiedIds.has(city.id), true);
    assert.equal(qualifiedIds.has(liverpool.id), true);
    assert.equal(qualifiedIds.has(arsenal.id), false, '3rd English club via ranking must be blocked by 2-per-country cap');
    assert.equal(qualifiedIds.has(chelsea.id), false, '4th English club via ranking must be blocked by 2-per-country cap');

    // Argentina gets the 2 ranking CONMEBOL spots capped at 2
    assert.equal(qualifiedIds.has(argClubs[0].id), true);
    assert.equal(qualifiedIds.has(argClubs[1].id), true);
    assert.equal(qualifiedIds.has(argClubs[2].id), false, '3rd Argentine club blocked by 2-per-country cap');
});

test('CWC PART 2: Geographic draw constraints, recursive H2H + Fair Play tiebreakers, and non-crossing Octavos bracket', () => {
    // 1. Geographic draw under non-UEFA host (USA 2025): 12 UEFA total -> 4 groups with 2 UEFA, 4 with 1 UEFA, 0 same-country
    const init2025 = initializeClubWorldCupSeason({ allTeams: TEAMS, season: 2025, startWeek: 21 });
    assert.equal(init2025.qualifiers.length, 32);
    assert.equal(init2025.cup.groups?.length, 8);
    let groupsWithTwoUefa = 0;
    for (const g of init2025.cup.groups!) {
        const gTeams = g.teams.map(id => TEAMS.find(t => t.id === id)!);
        const countries = new Set<string>();
        const nonUefaConfeds = new Set<string>();
        let uefaCount = 0;
        for (const t of gTeams) {
            const meta = getTeamConfederationAndCountry(t);
            assert.equal(countries.has(meta.country), false, `Group ${g.name} must never contain two clubs from ${meta.country}`);
            countries.add(meta.country);
            if (meta.confederation === 'UEFA') {
                uefaCount++;
            } else {
                assert.equal(nonUefaConfeds.has(meta.confederation), false, `Group ${g.name} must never repeat ${meta.confederation}`);
                nonUefaConfeds.add(meta.confederation);
            }
        }
        assert.ok(uefaCount >= 1 && uefaCount <= 2, `Group ${g.name} must have 1 or 2 UEFA teams, got ${uefaCount}`);
        if (uefaCount === 2) groupsWithTwoUefa++;
    }
    assert.equal(groupsWithTwoUefa, 4, 'With 12 UEFA clubs, exactly 4 of 8 groups must contain 2 UEFA clubs');

    // 2. Recursive H2H tiebreaker: 3 teams tied on 6 pts where overall GD favors Team C,
    //    H2H reduces 3-way tie to 2-way tie, and recursive H2H picks Team A over Team B!
    const tA = 1, tB = 2, tC = 3, tD = 4;
    // Matches among A, B, C (D lost all 3 matches):
    // A beat B 1-0 (+1 GD for A vs B!), B beat C 2-0, C beat A 1-0:
    // H2H mini-league among (A,B,C):
    //   A: 3 pts, GD 0 (1-1), GF 1
    //   B: 3 pts, GD +1 (2-1), GF 2 -> B tops the 3-way H2H mini-league!
    //   C: 3 pts, GD -1 (1-2), GF 1 -> wait make A & C both GD -1 -> actually make:
    //   A beat B 2-1 (A:3 pts, 2GF/1GA), B beat C 1-0, C beat A 2-1 -> wait make H2H GD identical for B and C!
    // Let's craft an exact FIFA 3-way->2-way reduction:
    //   A beat C 3-0 (but wait: B vs C):
    //   Suppose A, B, C all beat D so all 3 finish on 6 pts.
    //   In matches among A, B, C:
    //     A beat B 1-0; C beat A 2-0; B beat C 1-0? No, make B beat A and A beat C...
    //   Even cleaner:
    //     A beats B 1-0; A loses to C 0-1 (A: 3 pts, 1GF, 1GA, GD 0)
    //     B beats C 2-1; B loses to A 0-1 (B: 3 pts, 2GF, 2GA, GD 0)
    //     C beats A 1-0; C loses to B 1-2 (C: 3 pts, 2GF, 2GA, GD 0) -> ALL THREE have 3 pts & GD 0,
    //     Step 3 (H2H GF): B (2) and C (2) stay TIED, while A (1) drops to 3rd!!
    //     FIFA Rule: Now REAPPLY Steps 1-3 strictly between {B, C}: B beat C 2-1 -> B MUST rank #1 ahead of C (#2), even if C had higher overall GD against D!!
    const groupFixtures: Match[] = [
        { week: 21, homeTeamId: tA, awayTeamId: tB, result: { homeScore: 1, awayScore: 0 } },
        { week: 23, homeTeamId: tB, awayTeamId: tC, result: { homeScore: 2, awayScore: 1 } },
        { week: 25, homeTeamId: tC, awayTeamId: tA, result: { homeScore: 1, awayScore: 0 } },
        { week: 21, homeTeamId: tC, awayTeamId: tD, result: { homeScore: 8, awayScore: 0 } }, // Huge overall GD for C!
        { week: 23, homeTeamId: tA, awayTeamId: tD, result: { homeScore: 5, awayScore: 0 } },
        { week: 25, homeTeamId: tB, awayTeamId: tD, result: { homeScore: 1, awayScore: 0 } },
    ];
    const rawTable: LeagueTableRow[] = [
        { teamId: tC, position: 1, played: 3, won: 2, drawn: 0, lost: 1, goalsFor: 10, goalsAgainst: 2, goalDifference: 8, points: 6, form: [] },
        { teamId: tA, position: 2, played: 3, won: 2, drawn: 0, lost: 1, goalsFor: 6, goalsAgainst: 1, goalDifference: 5, points: 6, form: [] },
        { teamId: tB, position: 3, played: 3, won: 2, drawn: 0, lost: 1, goalsFor: 3, goalsAgainst: 2, goalDifference: 1, points: 6, form: [] },
        { teamId: tD, position: 4, played: 3, won: 0, drawn: 0, lost: 3, goalsFor: 0, goalsAgainst: 14, goalDifference: -14, points: 0, form: [] },
    ];

    const h2hSorted = sortClubWorldCupGroupTable(rawTable, groupFixtures);
    assert.deepEqual(
        h2hSorted.map(r => r.teamId),
        [tB, tC, tA, tD],
        'Recursive FIFA H2H: B & C (2 H2H GF) beat A (1 H2H GF), then B beats C via direct 2-1 H2H win despite C having +8 overall GD!'
    );

    // 3. Fair Play tiebreaker: Two teams deadlocked in everything (0-0 H2H, identical overall GD & GF),
    //    Team 1 got 1 Direct Red (-4) + 1 Yellow (-1) = -5; Team 2 got 2nd Yellow / Indirect Red (-3) -> Team 2 wins!
    const fpFixtures: Match[] = [
        {
            week: 21, homeTeamId: 101, awayTeamId: 102,
            result: {
                homeScore: 1, awayScore: 1,
                cardEvents: [
                    { teamId: 101, playerId: 1, week: 21, type: 'YELLOW_AND_DIRECT_RED' }, // -5
                    { teamId: 102, playerId: 2, week: 21, type: 'SECOND_YELLOW' },          // -3
                ],
            },
        },
    ];
    const fpTable: LeagueTableRow[] = [
        { teamId: 101, position: 1, played: 1, won: 0, drawn: 1, lost: 0, goalsFor: 1, goalsAgainst: 1, goalDifference: 0, points: 1, form: [] },
        { teamId: 102, position: 2, played: 1, won: 0, drawn: 1, lost: 0, goalsFor: 1, goalsAgainst: 1, goalDifference: 0, points: 1, form: [] },
    ];
    const fpSorted = sortClubWorldCupGroupTable(fpTable, fpFixtures);
    assert.equal(fpSorted[0].teamId, 102, 'Fair Play (-3 vs -5) must rank Indirect Red above Yellow+Direct Red');

    // 4. Knockout Bracket Mapping: 1st & 2nd of the SAME group must stay on OPPOSITE halves (cannot meet in QF or SF!)
    const cupGroupDone: CupCompetition = {
        ...init2025.cup,
        groups: init2025.cup.groups!.map(g => ({
            ...g,
            fixtures: g.fixtures.map(f => ({ ...f, result: { homeScore: 2, awayScore: 0 } })),
        })),
    };
    const koResult = progressInternationalCup(cupGroupDone, TEAMS, 27, cupGroupDone.groups!.flatMap(g => g.fixtures));
    const r16 = koResult.rounds[0].fixtures;
    assert.equal(r16.length, 8);
    // Group A winner (1A) is home in fixture[0] (Left Half: slots 0..3), Group A runner-up (2A) is away in fixture[4] (Right Half: slots 4..7)!
    const groupA = koResult.groups![0];
    const winA = groupA.table[0].teamId;
    const secA = groupA.table[1].teamId;
    assert.equal(r16[0].homeTeamId, winA, '1A must sit in slot 0 (Left Half)');
    assert.equal(r16[4].awayTeamId, secA, '2A must sit in slot 4 (Right Half) so 1A & 2A can only meet in the Final');
});
