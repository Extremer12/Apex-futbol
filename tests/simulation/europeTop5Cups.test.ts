import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { CupCompetition, LeagueId, Match } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { buildSeasonCompetitions } from '../../services/competitionFactory';
import {
    getCupDrawMode,
    hasExtraTimeBeforePenalties,
    isNeutralVenueMatch,
    shouldRedrawCupRound
} from '../../services/competitionRules';
import { handleCupProgression } from '../../services/simulation/cupProgressionHandler';

const mkCupWithFinal = (id: string, name: string, winnerId: number, runnerUpId: number): CupCompetition => ({
    id,
    name,
    type: 'knockout',
    phase: 'finished',
    winnerId,
    currentRoundIndex: 0,
    rounds: [
        {
            name: 'Final',
            completed: true,
            fixtures: [
                {
                    week: 35,
                    homeTeamId: winnerId,
                    awayTeamId: runnerUpId,
                    competition: 'Copa_del_Rey',
                    isCupMatch: true,
                    isMidweek: true,
                    result: { homeScore: 2, awayScore: 1, scorers: [] },
                },
            ],
        },
    ],
    statistics: { topScorers: [], championsHistory: [] },
});

test('EUROPE TOP 5 (1): Coupe de France draws Ligue 1 + Ligue 2, uses open redraw, 90+pens before Final, and qualifies winner to Europa League', () => {
    const frenchFirst = TEAMS.find(t => t.leagueId === LeagueId.LIGUE_1)!;
    const state = initializeGame({ selectedTeam: frenchFirst });
    const allTeams = state.allTeams;

    assert.ok(state.cups.coupeDeFrance, 'Coupe de France should be initialized');
    assert.equal(getCupDrawMode('Coupe_de_France'), 'open_redraw');
    assert.equal(shouldRedrawCupRound('coupe_de_france', 0), true);
    assert.equal(hasExtraTimeBeforePenalties('Coupe_de_France', 'Round 1'), false);
    assert.equal(hasExtraTimeBeforePenalties('Coupe_de_France', 'Final'), true);

    const frenchIds = new Set(
        allTeams.filter(t => t.leagueId === LeagueId.LIGUE_1 || t.leagueId === LeagueId.LIGUE_2).map(t => t.id)
    );
    const r1Fixtures = state.cups.coupeDeFrance.rounds[0]?.fixtures || [];
    assert.ok(r1Fixtures.length >= 16, `Expected >=16 Round 1 fixtures for 36 French teams, got ${r1Fixtures.length}`);
    for (const fix of r1Fixtures) {
        assert.ok(frenchIds.has(fix.homeTeamId) && frenchIds.has(fix.awayTeamId), 'All Coupe de France clubs must be Ligue 1 or Ligue 2');
    }

    // Verify Coupe de France winner qualifies for Europa League next season
    const ligue2ChampCandidate = allTeams.find(t => t.leagueId === LeagueId.LIGUE_2)!;
    const nextSeason = buildSeasonCompetitions({
        allTeams,
        playerTeamId: frenchFirst.id,
        leagueTables: state.leagueTables,
        previousCups: {
            ...state.cups,
            coupeDeFrance: mkCupWithFinal('coupe_de_france', 'Coupe de France', ligue2ChampCandidate.id, frenchFirst.id),
        },
        completedSeason: 2026,
        season: 2027,
    });
    const elTeams = nextSeason.cups.europaLeague?.swissTable?.map(r => r.teamId) || [];
    assert.ok(elTeams.includes(ligue2ChampCandidate.id), 'Coupe de France winner must qualify for UEFA Europa League');
});

test('EUROPE TOP 5 (2): Community Shield, DFL-Supercup & Trophee des Champions are Week 1 neutral 90+pens Finals', () => {
    const premierTeam = TEAMS.find(t => t.leagueId === LeagueId.PREMIER_LEAGUE)!;
    const state = initializeGame({ selectedTeam: premierTeam });
    const allTeams = state.allTeams;

    const singleSupercups = [
        { key: 'communityShield' as const, comp: 'Community_Shield' as const },
        { key: 'dflSupercup' as const, comp: 'DFL_Supercup' as const },
        { key: 'tropheeDesChampions' as const, comp: 'Trophee_des_Champions' as const },
    ];

    for (const sc of singleSupercups) {
        assert.equal(isNeutralVenueMatch(sc.comp, 'Final'), true);
        assert.equal(hasExtraTimeBeforePenalties(sc.comp, 'Final'), false);
        const cup = state.cups[sc.key];
        assert.ok(cup, `${sc.key} should exist`);
        assert.equal(cup.rounds.length, 1);
        assert.equal(cup.rounds[0].name, 'Final');
        assert.equal(cup.rounds[0].fixtures.length, 1);
        assert.equal(cup.rounds[0].fixtures[0].week, 1);

        const fix = cup.rounds[0].fixtures[0];
        const playedMatch: Match = {
            ...fix,
            result: { homeScore: 2, awayScore: 0, scorers: [] },
        };
        const res = handleCupProgression(
            state.cups,
            [playedMatch],
            allTeams,
            1,
            1,
            state.leagueTables,
            'midweek',
            premierTeam.id,
            state.season
        );
        assert.equal(res.updatedCups[sc.key]?.winnerId, fix.homeTeamId, `${sc.key} should crown its winner`);
    }
});

test('EUROPE TOP 5 (3): Supercopa de Espana & Supercoppa Italiana run official Final Four (4 unique clubs, W17 Semis -> W19 Final -> Champion)', () => {
    const madrid = TEAMS.find(t => t.leagueId === LeagueId.LA_LIGA)!;
    const state = initializeGame({ selectedTeam: madrid });
    const allTeams = state.allTeams;

    for (const ff of [
        { key: 'supercopaEspana' as const, comp: 'Supercopa_Espana' as const },
        { key: 'supercoppaItaliana' as const, comp: 'Supercoppa_Italiana' as const },
    ]) {
        assert.equal(isNeutralVenueMatch(ff.comp, 'Semi-Finals'), true);
        assert.equal(hasExtraTimeBeforePenalties(ff.comp, 'Semi-Finals'), false);
        assert.equal(hasExtraTimeBeforePenalties(ff.comp, 'Final'), false);

        const cup = state.cups[ff.key];
        assert.ok(cup, `${ff.key} should exist`);
        assert.equal(cup.rounds[0].name, 'Semi-Finals');
        assert.equal(cup.rounds[0].fixtures.length, 2);

        const participants = new Set<number>();
        for (const f of cup.rounds[0].fixtures) {
            assert.equal(f.week, 17);
            participants.add(f.homeTeamId);
            participants.add(f.awayTeamId);
        }
        assert.equal(participants.size, 4, `${ff.key} must have 4 unique clubs`);

        // Simulate Semi-Finals (W17)
        const playedSemis: Match[] = cup.rounds[0].fixtures.map(f => ({
            ...f,
            result: { homeScore: 1, awayScore: 0, scorers: [] },
        }));
        const afterSemis = handleCupProgression(
            state.cups,
            playedSemis,
            allTeams,
            17,
            17,
            state.leagueTables,
            'midweek',
            madrid.id,
            state.season
        );
        const updatedCup = afterSemis.updatedCups[ff.key]!;
        assert.equal(updatedCup.rounds.length, 2, `${ff.key} should generate Final round`);
        assert.equal(updatedCup.rounds[1].name, 'Final');
        assert.equal(updatedCup.rounds[1].fixtures.length, 1);
        assert.equal(updatedCup.rounds[1].fixtures[0].week, 19);

        // Simulate Final (W19)
        const finalFix = updatedCup.rounds[1].fixtures[0];
        const playedFinal: Match = {
            ...finalFix,
            result: { homeScore: 3, awayScore: 1, scorers: [] },
        };
        const afterFinal = handleCupProgression(
            afterSemis.updatedCups,
            [playedFinal],
            allTeams,
            19,
            19,
            state.leagueTables,
            'midweek',
            madrid.id,
            state.season
        );
        assert.equal(afterFinal.updatedCups[ff.key]?.winnerId, finalFix.homeTeamId, `${ff.key} should crown Final Four champion`);
    }
});
