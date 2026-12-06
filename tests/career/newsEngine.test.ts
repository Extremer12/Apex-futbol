import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { initializeGame } from '../../services/gameFactory';
import {
    buildContextualClubNews,
    buildPostMatchNews,
} from '../../services/newsEngine';
import {
    analyzeChampionMilestone,
    resolveMatchCupContext,
} from '../../services/newsHistoryAnalyzer';
import { generateWeeklyNewsAndOffers } from '../../services/simulation/simulationNewsHandler';
import { checkDerbyMatch } from '../../services/simulation/derbyRegistry';

function findTeam(fragment: string) {
    return TEAMS.find(t => t.name.toLowerCase().includes(fragment.toLowerCase()));
}

test('Apex Press 2.0 — Derby & Cup Derby chronicles never emit league points jargon and track aggregate/penalties', () => {
    const boca = findTeam('Boca Juniors') || TEAMS[0];
    const river = findTeam('River Plate') || TEAMS[1];

    const derbyCheck = checkDerbyMatch(boca, river);
    assert.equal(derbyCheck.isDerby, true);

    // 1. Cup Derby (Superclásico en Semifinal de Copa Libertadores decidido por penales)
    const cupDerbyNews = buildPostMatchNews({
        userTeam: boca,
        opponent: river,
        homeTeamId: boca.id,
        awayTeamId: river.id,
        homeScore: 1,
        awayScore: 1,
        competition: 'Copa_Libertadores',
        scorers: [
            { playerId: boca.squad[0].id, playerName: boca.squad[0].name, minute: 41 },
            { playerId: river.squad[0].id, playerName: river.squad[0].name, minute: 78 },
        ],
        date: new Date('2026-10-28T21:00:00'),
        week: 28,
        season: 2026,
        presidentName: 'Julián',
        stageName: 'Semi-Final',
        leg: 2,
        aggregateScore: { home: 2, away: 2 },
        penalties: { home: 5, away: 4 },
        isCupMatch: true,
        isKnockoutStage: true,
        isFinal: false,
        tieWinnerId: boca.id,
        derbyInfo: { isDerby: true, derbyName: derbyCheck.derbyName, isCupDerby: true },
        h2h: { played: 3, userWins: 2, draws: 1, oppWins: 0, lastMeetingScore: '2-0' },
        scorersInfo: { hatTricks: [], braces: [] },
    });

    assert.equal(cupDerbyNews.badgeLabel, 'CLÁSICO COPERO');
    assert.equal(cupDerbyNews.matchMeta?.isDerby, true);
    assert.equal(cupDerbyNews.matchMeta?.isCupMatch, true);
    assert.equal(cupDerbyNews.matchMeta?.stageName, 'Semifinal');
    assert.deepEqual(cupDerbyNews.matchMeta?.penalties, { home: 5, away: 4 });
    assert.equal(cupDerbyNews.matchMeta?.isUserWin, true);
    assert.ok(!cupDerbyNews.headline.toLowerCase().includes('reparto de puntos'), 'Cup penalty win must never claim a league draw');
    assert.ok(!cupDerbyNews.body.toLowerCase().includes('tabla acumulada'), 'Cup news must not cite domestic league table');
    assert.ok(cupDerbyNews.statCallout?.value.includes('5-4 pen.'));

    // 2. Comeback (Remontada) in two-legged tie even after losing leg 1
    const comebackNews = buildPostMatchNews({
        userTeam: boca,
        opponent: river,
        homeTeamId: boca.id,
        awayTeamId: river.id,
        homeScore: 3,
        awayScore: 0,
        competition: 'Copa_Libertadores',
        date: new Date('2026-11-04T21:00:00'),
        week: 30,
        season: 2026,
        stageName: 'Quarter-Final',
        leg: 2,
        aggregateScore: { home: 3, away: 2 },
        isCupMatch: true,
        isKnockoutStage: true,
        isComeback: true,
        tieWinnerId: boca.id,
        derbyInfo: { isDerby: false, isCupDerby: false },
    });

    assert.match(comebackNews.headline.toLowerCase(), /remontada/);
    assert.equal(comebackNews.statCallout?.detail, 'Clasificación lograda tras remontar la serie');
});

test('Apex Press 2.0 — Historical Milestone Analyzer detects first-ever Champions/Libertadores, droughts & records', () => {
    const arsenal = findTeam('Arsenal');
    const feyenoord = findTeam('Feyenoord');
    const realMadrid = findTeam('Real Madrid');
    const boca = findTeam('Boca Juniors');

    assert.ok(arsenal && feyenoord && realMadrid && boca, 'Expected major clubs in TEAMS');

    // 1. Arsenal winning Champions League for the very first time
    const firstUcl = analyzeChampionMilestone({
        winnerTeam: arsenal!,
        runnerUpTeam: realMadrid!,
        competitionKey: 'championsLeague',
        currentSeason: 2026,
        finalScoreText: '2-1',
    });
    assert.equal(firstUcl.isFirstEverInCompetition, true);
    assert.equal(firstUcl.totalTitlesAfter, 1);
    assert.equal(firstUcl.badgeLabel, 'PRIMERA VEZ EN LA HISTORIA');
    assert.match(firstUcl.headline, /primera UEFA Champions League/i);

    // 2. Feyenoord breaking a 56-year drought in Champions League (last won 1970)
    const droughtUcl = analyzeChampionMilestone({
        winnerTeam: feyenoord!,
        runnerUpTeam: arsenal!,
        competitionKey: 'championsLeague',
        currentSeason: 2026,
        finalScoreText: '1-0',
    });
    assert.equal(droughtUcl.isFirstEverInCompetition, false);
    assert.equal(droughtUcl.brokeDrought, true);
    assert.equal(droughtUcl.yearsSinceLastWin, 56);
    assert.match(droughtUcl.headline, /56 años después/i);

    // 3. Real Madrid extending all-time UCL record (15 -> 16)
    const recordUcl = analyzeChampionMilestone({
        winnerTeam: realMadrid!,
        competitionKey: 'championsLeague',
        currentSeason: 2026,
    });
    assert.equal(recordUcl.totalTitlesAfter, 16);
    assert.equal(recordUcl.surpassedAllTimeRecord, true);
    assert.equal(recordUcl.badgeLabel, 'RÉCORD ABSOLUTO');

    // 4. Boca Juniors winning 7th Libertadores (tying Independiente's all-time 7)
    const seventhLib = analyzeChampionMilestone({
        winnerTeam: boca!,
        competitionKey: 'copaLibertadores',
        currentSeason: 2026,
    });
    assert.equal(seventhLib.totalTitlesAfter, 7);
    assert.equal(seventhLib.tiedAllTimeRecord, true);
    assert.match(seventhLib.headline, /iguala a Independiente con 7 títulos/i);

    // 5. Back-to-back champion in season 2027 via seasonHistory
    const backToBack = analyzeChampionMilestone({
        winnerTeam: arsenal!,
        competitionKey: 'championsLeague',
        currentSeason: 2027,
        seasonHistory: [
            {
                season: 2026,
                leagueId: arsenal!.leagueId,
                leagueName: 'Premier League',
                userTeamId: arsenal!.id,
                userTeamName: arsenal!.name,
                userPosition: 1,
                userPoints: 88,
                userWon: 28,
                userDrawn: 4,
                userLost: 6,
                leagueChampion: arsenal!.name,
                cupWinners: [{ cupName: 'UEFA Champions League', winnerName: arsenal!.name }],
                promotedTeams: [],
                relegatedTeams: [],
                endBalance: 50_000_000,
            },
        ],
    });
    assert.equal(backToBack.consecutiveStreak, 2);
    assert.equal(backToBack.totalTitlesAfter, 2);
    assert.equal(backToBack.badgeLabel, 'BICAMPEÓN');
});

test('Apex Press 2.0 — Weekly Handler publishes previews, AI continental champions, and cup context', async () => {
    const boca = findTeam('Boca Juniors') || TEAMS[0];
    const river = findTeam('River Plate') || TEAMS[1];
    const arsenal = findTeam('Arsenal') || TEAMS[2];
    const inter = findTeam('Inter') || TEAMS[3];

    const state = initializeGame({
        selectedTeam: boca,
        playerProfile: {
            name: 'Julián Presi',
            age: 40,
            nationality: 'Argentina',
            experience: 100,
            style: 'Equilibrado',
        },
    });

    // Inject upcoming Superclásico in week 2 + simulated AI Champions League Final in updatedCups
    const testSchedule = [
        {
            id: 'test_lib_leg2',
            week: 1,
            isMidweek: true,
            homeTeamId: boca.id,
            awayTeamId: river.id,
            competition: 'Copa_Libertadores' as const,
            isCupMatch: true,
            leg: 2 as const,
            stageName: 'Semi-Final',
            result: {
                homeScore: 2,
                awayScore: 0,
                scorers: [{ playerId: boca.squad[0].id, playerName: boca.squad[0].name, minute: 90 }],
            },
        },
        {
            id: 'test_next_derby',
            week: 2,
            isMidweek: false,
            homeTeamId: river.id,
            awayTeamId: boca.id,
            competition: 'Torneo_Apertura' as const,
        },
    ];

    const updatedCups = {
        ...state.cups,
        championsLeague: {
            ...(state.cups.championsLeague || {
                id: 'champions_league',
                name: 'UEFA Champions League',
                type: 'swiss' as const,
                rounds: [],
                currentRoundIndex: 0,
            }),
            phase: 'finished' as const,
            winnerId: arsenal.id,
            rounds: [
                {
                    name: 'Final',
                    completed: true,
                    fixtures: [
                        {
                            week: 35,
                            homeTeamId: arsenal.id,
                            awayTeamId: inter.id,
                            competition: 'Champions_League' as const,
                            isCupMatch: true,
                            result: { homeScore: 2, awayScore: 1, scorers: [] },
                        },
                    ],
                },
            ],
        },
    };

    const resolvedCtx = resolveMatchCupContext(
        {
            homeTeamId: arsenal.id,
            awayTeamId: inter.id,
            competition: 'Champions_League',
            isCupMatch: true,
            result: { homeScore: 2, awayScore: 1, scorers: [] },
        },
        updatedCups
    );
    assert.equal(resolvedCtx.stageName, 'Gran Final');
    assert.equal(resolvedCtx.isFinal, true);

    const { newsToAdd } = await generateWeeklyNewsAndOffers(
        state,
        testSchedule,
        state.allTeams,
        {
            homeTeamId: boca.id,
            awayTeamId: river.id,
            competition: 'Copa_Libertadores',
            homeScore: 2,
            awayScore: 0,
            leg: 2,
            scorers: [{ playerId: boca.squad[0].id, playerName: boca.squad[0].name, minute: 90 }],
        },
        1,
        new Date('2026-05-06T20:00:00'),
        [],
        true,
        { updatedCups, updatedLeagueTables: state.leagueTables }
    );

    const matchStory = newsToAdd.find(n => n.id.startsWith('match_'));
    assert.ok(matchStory, 'Must publish post-match story');
    assert.equal(matchStory!.badgeLabel, 'CLÁSICO COPERO');

    const previewStory = newsToAdd.find(n => n.id.startsWith('preview_'));
    assert.ok(previewStory, 'Must publish Previa before upcoming Superclásico');
    assert.equal(previewStory!.badgeLabel, 'PREVIA DEL CLÁSICO');

    const aiUclChampStory = newsToAdd.find(n => n.id.startsWith('champ_milestone_championsLeague'));
    assert.ok(aiUclChampStory, 'Must publish historical news when AI club wins Champions League');
    assert.equal(aiUclChampStory!.badgeLabel, 'PRIMERA VEZ EN LA HISTORIA');
    assert.match(aiUclChampStory!.headline, /Arsenal/);

    // Contextual news rotates headlines cleanly across weeks without collapsing
    const ctxWeek5 = buildContextualClubNews({ ...state, currentWeek: 5 });
    const ctxWeek6 = buildContextualClubNews({ ...state, currentWeek: 6, newsFeed: [ctxWeek5, ...state.newsFeed] });
    assert.notEqual(ctxWeek5.headline, ctxWeek6.headline);
});
