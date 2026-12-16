import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId, LeagueTableRow, Match } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { isNeutralVenueMatch, isTwoLeggedRound } from '../../services/competitionRules';
import { handleCupProgression } from '../../services/simulation/cupProgressionHandler';
import { handlePromotionRelegation } from '../../services/simulation/promotionRelegation';
import { LEAGUE_REGISTRY } from '../../services/simulation/leagueRegistry';

const buildSortedTable = (teams: { id: number }[]): LeagueTableRow[] =>
    teams.map((t, idx) => ({
        teamId: t.id,
        position: idx + 1,
        played: 34,
        won: 25 - Math.min(20, idx),
        drawn: 5,
        lost: 4 + Math.min(20, idx),
        goalsFor: 60 - idx,
        goalsAgainst: 20 + idx,
        goalDifference: 40 - idx * 2,
        points: 80 - idx * 2,
        form: [],
    }));

test('FASE 4 (1): Championship, Segunda Espana & Serie B Playoffs promote 1st, 2nd + 3rd-6th Playoff winner', () => {
    const engTeam = TEAMS.find(t => t.leagueId === LeagueId.PREMIER_LEAGUE)!;
    const state = initializeGame({ selectedTeam: engTeam });
    const allTeams = state.allTeams;

    assert.equal(isTwoLeggedRound('championship_playoffs', 'Semi-Finals', 4), true);
    assert.equal(isTwoLeggedRound('championship_playoffs', 'Final', 2), false);
    assert.equal(isNeutralVenueMatch('championship_playoffs', 'Final'), true);

    const cases = [
        { key: 'championshipPlayoffs' as const, div1: LeagueId.PREMIER_LEAGUE, div2: LeagueId.CHAMPIONSHIP, triggerWeek: 46 },
        { key: 'segundaEspPlayoffs' as const, div1: LeagueId.LA_LIGA, div2: LeagueId.SEGUNDA_DIVISION_ESP, triggerWeek: 42 },
        { key: 'serieBItaPlayoffs' as const, div1: LeagueId.SERIE_A, div2: LeagueId.SERIE_B_ITA, triggerWeek: 38 },
    ];

    for (const c of cases) {
        const div1Teams = allTeams.filter(t => t.leagueId === c.div1);
        const div2Teams = allTeams.filter(t => t.leagueId === c.div2);
        const tables = {
            ...state.leagueTables,
            [c.div1]: buildSortedTable(div1Teams),
            [c.div2]: buildSortedTable(div2Teams),
        };

        // Trigger Semi-Finals (two-legged)
        const afterTrigger = handleCupProgression(
            state.cups,
            [],
            allTeams,
            c.triggerWeek,
            c.triggerWeek + 1,
            tables,
            'weekend',
            engTeam.id,
            state.season
        );
        const po = afterTrigger.updatedCups[c.key]!;
        assert.equal(po.rounds.length, 1);
        assert.equal(po.rounds[0].name, 'Semi-Finals');
        assert.equal(po.rounds[0].fixtures.length, 2);
        assert.equal(po.rounds[0].secondLegFixtures?.length, 2);

        // Make 6th & 5th win Semi-Finals on aggregate (away wins)
        const leg1Played: Match[] = po.rounds[0].fixtures.map(f => ({ ...f, result: { homeScore: 2, awayScore: 0, scorers: [] } }));
        const leg2Played: Match[] = po.rounds[0].secondLegFixtures!.map(f => ({ ...f, result: { homeScore: 0, awayScore: 1, scorers: [] } }));

        const afterSemis = handleCupProgression(
            afterTrigger.updatedCups,
            [...leg1Played, ...leg2Played],
            allTeams,
            c.triggerWeek + 2,
            c.triggerWeek + 3,
            tables,
            'weekend',
            engTeam.id,
            state.season
        );
        assert.equal(afterSemis.updatedCups[c.key]?.rounds.length, 2);
        const finalFix = afterSemis.updatedCups[c.key]!.rounds[1].fixtures[0];
        const expectedPlayoffChampId = finalFix.homeTeamId; // 6th place
        const finalPlayed: Match = { ...finalFix, result: { homeScore: 2, awayScore: 1, scorers: [] } };

        const afterFinal = handleCupProgression(
            afterSemis.updatedCups,
            [finalPlayed],
            allTeams,
            c.triggerWeek + 3,
            c.triggerWeek + 3,
            tables,
            'weekend',
            engTeam.id,
            state.season
        );
        assert.equal(afterFinal.updatedCups[c.key]?.winnerId, expectedPlayoffChampId);

        // Verify promotionRelegation promotes 1st, 2nd AND expectedPlayoffChampId (6th)
        const updatedTeams = handlePromotionRelegation(allTeams, tables, afterFinal.updatedCups);
        assert.equal(updatedTeams.find(t => t.id === expectedPlayoffChampId)?.leagueId, c.div1);
        assert.equal(updatedTeams.find(t => t.id === div2Teams[0].id)?.leagueId, c.div1);
        assert.equal(updatedTeams.find(t => t.id === div2Teams[1].id)?.leagueId, c.div1);
        // 3rd place stays in div2 because 6th won the playoff
        assert.equal(updatedTeams.find(t => t.id === div2Teams[2].id)?.leagueId, c.div2);
    }
});

test('FASE 4 (2): Bundesliga Relegation Playoff (16th vs 3rd two-legged) promotes/relegates only when 3rd wins', () => {
    const gerTeam = TEAMS.find(t => t.leagueId === LeagueId.BUNDESLIGA)!;
    const state = initializeGame({ selectedTeam: gerTeam });
    const allTeams = state.allTeams;

    assert.equal(isTwoLeggedRound('bundesliga_relegation_playoff', 'Final', 2), true);

    const bundTeams = allTeams.filter(t => t.leagueId === LeagueId.BUNDESLIGA);
    const zweTeams = allTeams.filter(t => t.leagueId === LeagueId.ZWEITE_BUNDESLIGA);
    const tables = {
        ...state.leagueTables,
        [LeagueId.BUNDESLIGA]: buildSortedTable(bundTeams),
        [LeagueId.ZWEITE_BUNDESLIGA]: buildSortedTable(zweTeams),
    };

    const afterW34 = handleCupProgression(state.cups, [], allTeams, 34, 35, tables, 'weekend', gerTeam.id, state.season);
    const rel = afterW34.updatedCups.bundesligaRelegationPlayoff!;
    assert.equal(rel.rounds[0].fixtures[0].homeTeamId, bundTeams[15].id);
    assert.equal(rel.rounds[0].fixtures[0].awayTeamId, zweTeams[2].id);

    const freshCupsForCaseA = structuredClone(afterW34.updatedCups);
    const freshCupsForCaseB = structuredClone(afterW34.updatedCups);

    // Case A: 2. Bundesliga 3rd wins on aggregate
    const leg1Win3rd: Match = { ...rel.rounds[0].fixtures[0], result: { homeScore: 0, awayScore: 2, scorers: [] } };
    const leg2Win3rd: Match = { ...rel.rounds[0].secondLegFixtures![0], result: { homeScore: 1, awayScore: 1, scorers: [] } };
    const after3rdWins = handleCupProgression(freshCupsForCaseA, [leg1Win3rd, leg2Win3rd], allTeams, 36, 36, tables, 'weekend', gerTeam.id, state.season);
    assert.equal(after3rdWins.updatedCups.bundesligaRelegationPlayoff?.winnerId, zweTeams[2].id);

    const teamsAfter3rdWin = handlePromotionRelegation(allTeams, tables, after3rdWins.updatedCups);
    assert.equal(teamsAfter3rdWin.find(t => t.id === zweTeams[2].id)?.leagueId, LeagueId.BUNDESLIGA);
    assert.equal(teamsAfter3rdWin.find(t => t.id === bundTeams[15].id)?.leagueId, LeagueId.ZWEITE_BUNDESLIGA);

    // Case B: Bundesliga 16th wins on aggregate -> both remain in their divisions
    const leg1Win16th: Match = { ...rel.rounds[0].fixtures[0], result: { homeScore: 3, awayScore: 0, scorers: [] } };
    const leg2Win16th: Match = { ...rel.rounds[0].secondLegFixtures![0], result: { homeScore: 1, awayScore: 1, scorers: [] } };
    const after16thWins = handleCupProgression(freshCupsForCaseB, [leg1Win16th, leg2Win16th], allTeams, 36, 36, tables, 'weekend', gerTeam.id, state.season);
    assert.equal(after16thWins.updatedCups.bundesligaRelegationPlayoff?.winnerId, bundTeams[15].id);

    const teamsAfter16thWin = handlePromotionRelegation(allTeams, tables, after16thWins.updatedCups);
    assert.equal(teamsAfter16thWin.find(t => t.id === bundTeams[15].id)?.leagueId, LeagueId.BUNDESLIGA);
    assert.equal(teamsAfter16thWin.find(t => t.id === zweTeams[2].id)?.leagueId, LeagueId.ZWEITE_BUNDESLIGA);
});

test('FASE 4 (3): All 16 countries have complete leagues, domestic cups, supercups, and playoffs initialized', () => {
    const argTeam = TEAMS.find(t => t.leagueId === LeagueId.LIGA_ARGENTINA)!;
    const state = initializeGame({ selectedTeam: argTeam });

    const expectedCupKeys = [
        // Europe Top 5
        'faCup', 'carabaoCup', 'communityShield', 'championshipPlayoffs',
        'copaDelRey', 'supercopaEspana', 'segundaEspPlayoffs',
        'dfbPokal', 'dflSupercup', 'bundesligaRelegationPlayoff',
        'coppaItalia', 'supercoppaItaliana', 'serieBItaPlayoffs',
        'coupeDeFrance', 'tropheeDesChampions',
        // Europe Mid
        'tacaPortugal', 'supertacaPortugal', 'knvbBeker', 'johanCruyffShield',
        // South America
        'copaArgentina', 'aperturaPlayoffs', 'clausuraPlayoffs', 'nacionalPrimerAscenso', 'nacionalReducido',
        'trofeoCampeones', 'supercopaArgentina', 'supercopaInternacional',
        'copaDoBrasil', 'supercopaDoBrasil',
        'copaColombia', 'superligaColombia',
        'copaChile', 'supercopaChile',
        'copaParaguay', 'supercopaParaguay',
        'copaUruguay', 'supercopaUruguay',
        'copaEcuador', 'supercopaEcuador',
        // Concacaf
        'copaMx', 'liguillaMx', 'campeonDeCampeones',
        'usOpenCup', 'mlsCupPlayoffs',
        // International
        'championsLeague', 'europaLeague', 'uefaSuperCup',
        'copaLibertadores', 'copaSudamericana', 'recopaSudamericana', 'copaIntercontinental',
    ] as const;

    for (const key of expectedCupKeys) {
        assert.ok(state.cups[key], `Expected GameState.cups.${key} to be initialized`);
    }

    // Verify all 16 countries are represented in LEAGUE_REGISTRY
    const countries = new Set(Object.values(LEAGUE_REGISTRY).map(l => l.country));
    for (const code of ['ARG', 'ENG', 'ESP', 'GER', 'ITA', 'FRA', 'BRA', 'COL', 'CHI', 'POR', 'NED', 'PAR', 'URU', 'ECU', 'MEX', 'USA'] as const) {
        assert.ok(countries.has(code), `Country ${code} must exist in LEAGUE_REGISTRY`);
    }
});
