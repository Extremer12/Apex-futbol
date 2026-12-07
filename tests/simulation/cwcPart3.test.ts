import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { CupCompetition, Match, Player, Team } from '../../types';
import {
    getNextTransferWindow,
    isExtraordinaryCwcTransferWindowOpen,
    isTransferWindowOpen,
} from '../../utils';
import { ensureCwcSquadListCompliance } from '../../services/cwcSquadRules';
import { applyCwcDisciplinaryAndQuarterFinalReset } from '../../services/cwcDisciplinary';
import { createInitialCwcCycleState, resolveCwc32Qualifiers } from '../../services/cwcCycleTracker';
import { computeFairPlayByTeamId, initializeClubWorldCupSeason } from '../../services/clubWorldCupEngine';

const cloneTeam = (team: Team): Team => ({
    ...team,
    squad: team.squad.map(p => ({ ...p, stats: { ...p.stats } })),
});

test('CWC PART 3: Extraordinary June 1-10 FIFA transfer window opens ONLY in CWC edition years for participating clubs', () => {
    const madrid = TEAMS.find(t => t.id === 201)!;
    const nonParticipant = TEAMS.find(t => t.id === 210)!;

    const cwc2029Cup: CupCompetition = {
        id: 'club_world_cup',
        name: 'Mundial de Clubes FIFA',
        type: 'groups',
        phase: 'groups',
        groups: [
            {
                id: 'cwc_a',
                name: 'Grupo A',
                teams: [madrid.id, 5, 701, 9501],
                table: [],
                fixtures: [],
            },
        ],
        rounds: [],
        currentRoundIndex: 0,
    };

    // 1. Non-CWC year (2026), even June 5 outside W20-24 (e.g. Week 18): MUST remain CLOSED
    assert.equal(
        isExtraordinaryCwcTransferWindowOpen(18, {
            season: 2026,
            currentDate: new Date('2026-06-05T12:00:00'),
            teamId: madrid.id,
        }),
        false
    );
    assert.equal(
        isTransferWindowOpen(18, {
            season: 2026,
            currentDate: new Date('2026-06-05T12:00:00'),
            teamId: madrid.id,
        }),
        false
    );

    // 2. CWC year (2029), June 5, participating club at Week 18 (outside regular W0-4 / W20-24): OPEN!
    const june5Context = {
        season: 2029,
        currentDate: new Date('2029-06-05T12:00:00'),
        teamId: madrid.id,
        clubWorldCup: cwc2029Cup,
    };
    assert.equal(isExtraordinaryCwcTransferWindowOpen(18, june5Context), true);
    assert.equal(isTransferWindowOpen(18, june5Context), true);
    assert.match(getNextTransferWindow(18, june5Context), /Ventana Extraordinaria FIFA/);

    // 3. CWC year (2029), June 5, club NOT in Club World Cup: stays CLOSED
    assert.equal(
        isExtraordinaryCwcTransferWindowOpen(18, {
            ...june5Context,
            teamId: nonParticipant.id,
        }),
        false
    );

    // 4. After June 10 at Week 18 (e.g. June 14): extraordinary window CLOSED
    assert.equal(
        isExtraordinaryCwcTransferWindowOpen(18, {
            season: 2029,
            currentDate: new Date('2029-06-14T12:00:00'),
            teamId: madrid.id,
            clubWorldCup: cwc2029Cup,
        }),
        false
    );
});

test('CWC PART 3: Squad registration list enforces 26-35 players and minimum 3 goalkeepers', () => {
    const baseTeam = cloneTeam(TEAMS.find(t => t.id === 201)!);

    // Scenario A: Thin squad with only 12 players and 1 GK
    const thinTeam: Team = {
        ...baseTeam,
        squad: [
            baseTeam.squad.find(p => p.position === 'POR')!,
            ...baseTeam.squad.filter(p => p.position !== 'POR').slice(0, 11),
        ],
    };
    const reserveGks: Player[] = [
        { ...thinTeam.squad[0], id: 777001, name: 'Reserva POR 1', position: 'POR', rating: 71 },
    ];

    const resThin = ensureCwcSquadListCompliance(thinTeam, reserveGks);
    assert.equal(resThin.wasAdjustedForFifa, true);
    assert.ok(resThin.totalPlayers >= 26 && resThin.totalPlayers <= 35, `Expected 26-35 registered players, got ${resThin.totalPlayers}`);
    assert.ok(resThin.goalkeepersCount >= 3, `Expected >= 3 GKs, got ${resThin.goalkeepersCount}`);
    assert.ok(resThin.registeredPlayerIds.includes(777001), 'Reserve GK must be promoted first before generating academy cover');

    // Scenario B: Oversized squad with 40 players -> capped cleanly at 35 while keeping >= 3 GKs
    const extraOutfield: Player[] = Array.from({ length: 40 }, (_, i) => ({
        ...thinTeam.squad[1],
        id: 888000 + i,
        name: `Oversized ${i}`,
        position: i < 3 ? 'POR' : 'CEN',
        rating: 65 + (i % 15),
    }));
    const bigTeam: Team = { ...baseTeam, squad: extraOutfield };
    const resBig = ensureCwcSquadListCompliance(bigTeam);
    assert.equal(resBig.totalPlayers, 35, 'Registered squad must cap at 35 players');
    assert.ok(resBig.goalkeepersCount >= 3, 'Must preserve minimum 3 GKs when trimming to 35');
});

test('CWC PART 3: Disciplinary yellow accumulation, Quarter-Final amnesty, and Semi-Final red card suspension', () => {
    const madrid = cloneTeam(TEAMS.find(t => t.id === 201)!);
    const city = cloneTeam(TEAMS.find(t => t.id === 5)!);
    const pAcc = madrid.squad[0];
    const pCleared = madrid.squad[1];
    const pSemiRed = city.squad[0];

    pAcc.isSuspended = false;
    pAcc.suspensionWeeksRemaining = 0;
    pCleared.isSuspended = false;
    pCleared.suspensionWeeksRemaining = 0;
    pSemiRed.isSuspended = false;
    pSemiRed.suspensionWeeksRemaining = 0;

    let cup: CupCompetition = {
        id: 'club_world_cup',
        name: 'Mundial de Clubes FIFA',
        type: 'groups',
        phase: 'knockout',
        rounds: [
            { name: 'Round of 16', completed: true, fixtures: [] },
            { name: 'Quarter-Final', completed: false, fixtures: [] },
        ],
        currentRoundIndex: 0,
    };

    // 1. Two yellow cards in Round of 16 -> 1-match ban
    const r16Match: Match = {
        week: 28,
        homeTeamId: madrid.id,
        awayTeamId: city.id,
        result: {
            homeScore: 2,
            awayScore: 1,
            cardEvents: [
                { teamId: madrid.id, playerId: pAcc.id, week: 28, type: 'YELLOW' },
                { teamId: madrid.id, playerId: pCleared.id, week: 28, type: 'YELLOW' },
            ],
        },
    };
    let dRes = applyCwcDisciplinaryAndQuarterFinalReset(cup, [r16Match], [madrid, city], false);
    cup = dRes.cup;
    assert.equal(cup.yellowAccumulatorByPlayerId?.[pAcc.id], 1);
    assert.equal(cup.yellowAccumulatorByPlayerId?.[pCleared.id], 1);

    // 2nd yellow for pAcc in Quarter-Final (even when progressed cup already points to 'Semi-Final' index):
    // under FIFA rules, 2nd accumulated yellow in QF suspends for Semi-Final, THEN amnesty wipes single yellows!
    cup.rounds.push({ name: 'Semi-Final', completed: false, fixtures: [] });
    cup.currentRoundIndex = 2;
    const qfMatch: Match = {
        week: 30,
        homeTeamId: madrid.id,
        awayTeamId: city.id,
        result: {
            homeScore: 1,
            awayScore: 0,
            cardEvents: [
                { teamId: madrid.id, playerId: pAcc.id, week: 30, type: 'YELLOW' },
            ],
        },
    };
    dRes = applyCwcDisciplinaryAndQuarterFinalReset(cup, [qfMatch], [madrid, city], true);
    cup = dRes.cup;
    assert.equal(pAcc.isSuspended, true, '2nd accumulated yellow up through QF suspends player for Semi-Final');
    assert.equal(pAcc.suspensionWeeksRemaining, 1);
    assert.equal(cup.yellowCardsResetAfterQuarterFinals, true);
    assert.deepEqual(cup.yellowAccumulatorByPlayerId, {}, 'FIFA Amnesty: single carried yellow cards MUST be wiped after Quarter-Finals');

    // 3. Semi-Final: single yellow for pCleared does NOT ban for Final; DIRECT_RED for pSemiRed DOES ban for Final!
    const sfMatch: Match = {
        week: 32,
        homeTeamId: madrid.id,
        awayTeamId: city.id,
        result: {
            homeScore: 1,
            awayScore: 0,
            cardEvents: [
                { teamId: madrid.id, playerId: pCleared.id, week: 32, type: 'YELLOW' },
                { teamId: city.id, playerId: pSemiRed.id, week: 32, type: 'DIRECT_RED' },
            ],
        },
    };
    dRes = applyCwcDisciplinaryAndQuarterFinalReset(cup, [sfMatch], [madrid, city], false);
    assert.equal(pCleared.isSuspended, false, 'Yellow in Semi-Finals must never suspend a player for the Final');
    assert.equal(pSemiRed.isSuspended, true, 'Direct red in Semi-Finals MUST suspend the player for the Final');
    assert.equal(dRes.suspendedPlayerIds.includes(pSemiRed.id), true);
});

test('CWC PART 3: Qualification hub breakdown & Fair Play scoreboard helper produce complete 32-club data', () => {
    const cycle = createInitialCwcCycleState(TEAMS, 2025);
    const breakdown = resolveCwc32Qualifiers(cycle, TEAMS, undefined, 2029);
    assert.equal(breakdown.qualifiers.length, 32);
    assert.equal(breakdown.byConfederation.UEFA.filter(r => r.status.startsWith('QUALIFIED_')).length >= 12, true);

    const init = initializeClubWorldCupSeason({ allTeams: TEAMS, season: 2029, cwcCycle: cycle, startWeek: 21 });
    const sampleGroup = init.cup.groups![0];
    const [t1, t2] = sampleGroup.teams;
    const fp = computeFairPlayByTeamId([
        {
            week: 21,
            homeTeamId: t1,
            awayTeamId: t2,
            result: {
                homeScore: 0,
                awayScore: 0,
                cardEvents: [
                    { teamId: t1, playerId: 1, week: 21, type: 'YELLOW' },
                    { teamId: t2, playerId: 2, week: 21, type: 'DIRECT_RED' },
                ],
            },
        },
    ]);
    assert.equal(fp[t1], -1);
    assert.equal(fp[t2], -4);
});
