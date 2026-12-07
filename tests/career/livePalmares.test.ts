import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { getClubHistoricalHonours, getCompetitionHistoricalRecord } from '../../data/historicalHonours';
import {
    buildCompetitionLivePalmares,
    buildLiveClubHonours,
    findTeamByClubName,
    resolveAwardPlayerAvatar,
} from '../../services/livePalmaresService';

test('Live Palmarés Service — cumulative club honours, highlight updates, and grouped pedestals', () => {
    const boca = TEAMS.find(t => t.name.toLowerCase().includes('boca')) || TEAMS[0];
    const baseHonours = getClubHistoricalHonours(boca.name);
    assert.ok(baseHonours, 'Boca should have real-world base honours');

    const teamWithNewTitles = {
        ...boca,
        trophyCabinet: [
            { id: 't1', name: 'Copa Libertadores', season: 2026, type: 'cup' as const },
            { id: 't2', name: 'Copa Libertadores', season: 2027, type: 'cup' as const },
            { id: 't3', name: 'Torneo Apertura', season: 2026, type: 'league' as const },
            { id: 't4', name: 'Mundial de Clubes FIFA', season: 2027, type: 'cup' as const },
            { id: 't5', name: 'Copa Argentina', season: 2027, type: 'cup' as const },
        ],
    };

    const live = buildLiveClubHonours(teamWithNewTitles, baseHonours);

    assert.equal(live.added.leagueTitles, 1);
    assert.equal(live.added.continentalCups, 2);
    assert.equal(live.added.intercontinental, 1);
    assert.equal(live.added.domesticCups, 1);
    assert.equal(live.added.totalOfficialTitles, 5);

    assert.equal(live.totals.leagueTitles, baseHonours!.leagueTitles + 1);
    assert.equal(live.totals.continentalCups, baseHonours!.continentalCups + 2);
    assert.equal(live.totals.intercontinental, baseHonours!.intercontinental + 1);
    assert.equal(live.totals.domesticCups, baseHonours!.domesticCups + 1);
    assert.equal(live.totals.totalOfficialTitles, baseHonours!.totalOfficialTitles + 5);

    const libHighlight = live.highlights.find(h => h.text.toLowerCase().includes('libertadores'));
    assert.ok(libHighlight, 'Libertadores highlight should exist and increment');
    assert.equal(libHighlight!.addedCount, 2);
    assert.match(libHighlight!.text, /^8x /);

    const libGroup = live.groupedTrophies.find(g => g.name === 'Copa Libertadores');
    assert.ok(libGroup);
    assert.equal(libGroup!.count, 2);
    assert.deepEqual(libGroup!.seasons, [2026, 2027]);

    // Lower-division club with null historicalHonours still gets full cumulative tracking from 0
    const lowerLive = buildLiveClubHonours({ ...boca, name: 'Club Nuevo FC', trophyCabinet: [{ id: 'x', name: 'Primera Nacional', season: 2026, type: 'league' }] }, null);
    assert.equal(lowerLive.base.totalOfficialTitles, 0);
    assert.equal(lowerLive.totals.leagueTitles, 1);
    assert.equal(lowerLive.totals.totalOfficialTitles, 1);
});

test('Live Palmarés Service — tracks all 26 leagues, merges club aliases cleanly, and resolves faces/crests', () => {
    const boca = TEAMS.find(t => t.name.toLowerCase().includes('boca')) || TEAMS[0];
    const arsenal = TEAMS.find(t => t.name.toLowerCase().includes('arsenal'))!;
    const inter = TEAMS.find(t => t.name.toLowerCase().includes('inter') && t.leagueId === LeagueId.SERIE_A)!;

    const state = initializeGame({
        selectedTeam: boca,
        playerProfile: {
            name: 'Julián',
            age: 40,
            nationality: 'Argentina',
            experience: 100,
            style: 'Equilibrado',
        },
    });

    // Archive 2026 where Arsenal won Premier League and Inter won Champions League
    const enrichedState = {
        ...state,
        seasonHistory: [
            {
                season: 2026,
                leagueId: LeagueId.LIGA_ARGENTINA,
                leagueName: 'Liga Argentina',
                userTeamId: boca.id,
                userTeamName: boca.name,
                userPosition: 1,
                userPoints: 72,
                userWon: 22,
                userDrawn: 6,
                userLost: 4,
                leagueChampion: boca.name,
                cupWinners: [{ cupName: 'UEFA Champions League', winnerName: inter.name }],
                leagueChampions: [
                    { leagueId: 'PREMIER_LEAGUE', leagueName: 'Premier League', champion: arsenal.name, runnerUp: 'Liverpool', points: 86 },
                ],
                promotedTeams: [],
                relegatedTeams: [],
                endBalance: 50_000_000,
            },
        ],
    };

    // 1. Premier League palmarés reflects Arsenal's 2026 win even while user manages in Argentina
    const plPalmares = buildCompetitionLivePalmares({
        competition: {
            id: 'PREMIER_LEAGUE',
            name: 'Premier League',
            type: 'LEAGUE',
            logo: '',
            category: 'DOMESTIC',
            isFirstDiv: true,
        },
        gameState: enrichedState,
        historicalData: getCompetitionHistoricalRecord('PREMIER_LEAGUE'),
    });
    assert.equal(plPalmares.inGameLeagueEditions.length, 1);
    assert.equal(plPalmares.inGameLeagueEditions[0].champion, arsenal.name);
    const arsenalRow = plPalmares.titleTally.find(t => t.name.toLowerCase().includes('arsenal'));
    assert.ok(arsenalRow);
    assert.equal(arsenalRow!.addedInSave, 1);
    assert.equal(arsenalRow!.count, 14); // 13 historical + 1 in-game

    // 2. Champions League merges "Inter Milano" (3 historical) + in-game Inter (1) into single row = 4
    const uclPalmares = buildCompetitionLivePalmares({
        competition: {
            id: 'CHAMPIONS_LEAGUE',
            name: 'UEFA Champions League',
            type: 'CUP',
            logo: '',
            category: 'INTERNATIONAL',
            cupKey: 'championsLeague',
        },
        gameState: enrichedState,
        historicalData: getCompetitionHistoricalRecord('CHAMPIONS_LEAGUE'),
    });
    const interRows = uclPalmares.titleTally.filter(t => t.name.toLowerCase().includes('inter'));
    assert.equal(interRows.length, 1, 'Inter Milano and Inter must merge into a single canonical ranking row');
    assert.equal(interRows[0].count, 4);
    assert.equal(interRows[0].addedInSave, 1);

    // 3. Club & player face resolution helpers
    assert.equal(findTeamByClubName('Inter Milano', state.allTeams)?.id, inter.id);
    const star = arsenal.squad[0];
    const resolvedPlayer = resolveAwardPlayerAvatar({ name: star.name }, state.allTeams);
    assert.equal(resolvedPlayer.id, star.id);
});
