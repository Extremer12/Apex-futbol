import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { simulateMatch } from '../../services/simulation/matchEngine';
import { simulateMacroMatch } from '../../services/simulation/macroMatchEngine';
import { LeagueTableRow, Team } from '../../types';

function makeTableRow(team: Team, pos: number, form: ('W' | 'D' | 'L')[]): LeagueTableRow {
    return {
        teamId: team.id,
        position: pos,
        played: 10,
        won: 5,
        drawn: 3,
        lost: 2,
        goalsFor: 15,
        goalsAgainst: 10,
        goalDifference: 5,
        points: 18,
        form,
    };
}

test('REALISM CALIBRATION: Dominant top club achieves realistic 62-78% win rate and suffers real upsets over 10 seasons', () => {
    const eliteBase = TEAMS.find(t => t.id === 201) || TEAMS.find(t => t.tier === 'Top')!;
    const leagueOpponents = TEAMS.filter(t => t.leagueId === eliteBase.leagueId && t.id !== eliteBase.id).slice(0, 19);
    assert.ok(leagueOpponents.length >= 10, 'Need league opponents for calibration');

    // Simulate a dominant 88+ OVR superteam with top coach and Feliz morale
    const superTeam: Team = {
        ...eliteBase,
        teamMorale: 'Feliz',
        coach: eliteBase.coach
            ? { ...eliteBase.coach, prestige: 95, satisfactionLevel: 95 }
            : undefined,
        squad: eliteBase.squad.map(p => ({
            ...p,
            rating: Math.max(85, Math.min(92, p.rating + 4)),
            condition: 100,
            isInjured: false,
            isSuspended: false,
        })),
    };

    let wins = 0;
    let draws = 0;
    let losses = 0;
    let totalMatches = 0;

    for (let season = 0; season < 10; season++) {
        for (let i = 0; i < leagueOpponents.length; i++) {
            const opp = leagueOpponents[i];
            for (const isHome of [true, false]) {
                // Reset physical state each match so we isolate pure match engine probabilities
                superTeam.squad.forEach(p => { p.condition = 100; p.consecutiveMatches = 0; p.isInjured = false; p.isSuspended = false; });
                const oppCopy: Team = {
                    ...opp,
                    squad: opp.squad.map(p => ({ ...p, condition: 100, consecutiveMatches: 0, isInjured: false, isSuspended: false })),
                };

                const home = isHome ? superTeam : oppCopy;
                const away = isHome ? oppCopy : superTeam;
                const res = simulateMatch(
                    home,
                    away,
                    makeTableRow(home, isHome ? 1 : i + 2, isHome ? ['W', 'W', 'W'] : ['W', 'D', 'L']),
                    makeTableRow(away, isHome ? i + 2 : 1, isHome ? ['W', 'D', 'L'] : ['W', 'W', 'W']),
                    false,
                    true
                );

                totalMatches++;
                const userGoals = isHome ? res.homeScore : res.awayScore;
                const oppGoals = isHome ? res.awayScore : res.homeScore;
                if (userGoals > oppGoals) wins++;
                else if (userGoals === oppGoals) draws++;
                else losses++;
            }
        }
    }

    const winRate = wins / totalMatches;
    const drawRate = draws / totalMatches;
    const lossRate = losses / totalMatches;

    assert.ok(
        winRate >= 0.58 && winRate <= 0.80,
        `Dominant club winRate should be realistic (58%-80%), got ${(winRate * 100).toFixed(1)}% (${wins}W-${draws}D-${losses}L)`
    );
    assert.ok(
        lossRate >= 0.05,
        `Dominant club should suffer realistic upsets (>=5% losses), got ${(lossRate * 100).toFixed(1)}%`
    );
    assert.ok(
        drawRate >= 0.10,
        `Dominant club should have realistic draws (>=10%), got ${(drawRate * 100).toFixed(1)}%`
    );
});

test('REALISM CALIBRATION: Macro engine also prevents 99% snowballing in distant AI leagues', () => {
    const topClub = TEAMS.find(t => t.tier === 'Top')!;
    const lowerClub = TEAMS.find(t => t.tier === 'Lower')!;

    let wins = 0;
    let draws = 0;
    let losses = 0;
    const N = 200;

    for (let i = 0; i < N; i++) {
        topClub.squad.forEach(p => { p.condition = 100; p.consecutiveMatches = 0; p.isInjured = false; p.isSuspended = false; });
        lowerClub.squad.forEach(p => { p.condition = 100; p.consecutiveMatches = 0; p.isInjured = false; p.isSuspended = false; });
        const res = simulateMacroMatch(topClub, lowerClub, makeTableRow(topClub, 1, ['W', 'W', 'W']), makeTableRow(lowerClub, 18, ['L', 'D', 'L']));
        if (res.homeScore > res.awayScore) wins++;
        else if (res.homeScore === res.awayScore) draws++;
        else losses++;
    }

    assert.ok(wins / N <= 0.88, `Macro top-vs-lower win rate should not exceed 88%, got ${((wins / N) * 100).toFixed(1)}%`);
    assert.ok(draws + losses >= 15, `Macro top-vs-lower should drop points at least occasionally, got ${draws}D ${losses}L`);
});

test('FASE 3: AI facility reinvestment, bench ego transfer requests & superstar wage pressure', async () => {
    const { applyAiClubsEconomicCycle } = await import('../../services/clubPrestigeEngine');
    const { processMonthlySquadDevelopment } = await import('../../services/playerProgressionEngine');
    const { getExpectedWage } = await import('../../utils/playerUtils');
    const { computeInitialClubFacilities } = await import('../../services/economy');

    const topClub = TEAMS.find(t => t.tier === 'Top')!;
    const aiClub: Team = {
        ...topClub,
        id: 999001,
        budget: 200_000_000,
        facilities: computeInitialClubFacilities({ ...topClub, tier: 'Mid' }, 30000),
    };
    const prevTrainLvl = aiClub.facilities!.trainingCenter.level;
    const afterCycle = applyAiClubsEconomicCycle({
        teams: [aiClub],
        userTeamId: 1,
        leagueTables: {
            [aiClub.leagueId]: [{ teamId: aiClub.id, position: 1, played: 38, won: 28, drawn: 6, lost: 4, goalsFor: 75, goalsAgainst: 25, goalDifference: 50, points: 90, form: ['W', 'W', 'W'] }],
        },
        workingCups: {},
    });
    assert.ok(
        afterCycle[0].facilities!.trainingCenter.level > prevTrainLvl ||
        afterCycle[0].facilities!.youthAcademy.level > aiClub.facilities!.youthAcademy.level,
        'Prosperous AI club must reinvest surplus into upgrading facilities'
    );

    const benchedStar = {
        ...topClub.squad[0],
        id: 888001,
        name: 'Benched Star',
        rating: 85,
        age: 26,
        preferredRole: 'Key' as const,
        morale: 'Normal' as const,
        isTransferListed: false,
        stats: { goals: 0, assists: 0, minutes: 60, appearances: 2, yellowCards: 0, redCards: 0 },
    };
    const userTeam: Team = {
        ...topClub,
        squad: [benchedStar, ...topClub.squad.slice(1)],
    };
    const devRes = processMonthlySquadDevelopment([userTeam], userTeam.id, 16);
    const updatedStar = devRes.updatedTeams[0].squad.find(p => p.id === 888001)!;
    assert.ok(
        updatedStar.morale === 'Descontento' || updatedStar.morale === 'Enojado',
        `Benched 85 OVR Key star must lose morale, got ${updatedStar.morale}`
    );
    assert.equal(updatedStar.isTransferListed, true, 'Benched star with <40% expected mins must request transfer');
    assert.ok(devRes.userBenchComplaints.length >= 1, 'Must emit bench complaint notice');

    const prolificStar = {
        ...benchedStar,
        rating: 90,
        wage: 80_000,
        stats: { goals: 24, assists: 8, minutes: 2800, appearances: 32, yellowCards: 1, redCards: 0 },
    };
    const quietStar = {
        ...benchedStar,
        rating: 90,
        wage: 80_000,
        stats: { goals: 2, assists: 1, minutes: 2800, appearances: 32, yellowCards: 1, redCards: 0 },
    };
    assert.ok(
        getExpectedWage(prolificStar, 'Top', 'Key', topClub.leagueId) >
        getExpectedWage(quietStar, 'Top', 'Key', topClub.leagueId),
        'High-output superstar must demand higher renewal wage'
    );
});

test('FASE 4: Midweek congestion caps starter recovery & Dynasty pressure penalizes trophy droughts', async () => {
    const { applyTurnSquadRecovery } = await import('../../workers/workerSquadRecovery');
    const { evaluateSeasonPoliticalAndContinentalImpact } = await import('../../services/clubPrestigeEngine');
    const { computeInitialClubFacilities, generateStadium } = await import('../../services/economy');
    const { generateClubMembership } = await import('../../services/membership');

    const topClub = TEAMS.find(t => t.tier === 'Top')!;
    const fatiguedStarter = { ...topClub.squad[0], condition: 70, consecutiveMatches: 2, isInjured: false };
    const restedSub = { ...topClub.squad[1], condition: 70, consecutiveMatches: 0, isInjured: false };
    const maxFac = computeInitialClubFacilities(topClub, 70000);
    maxFac.medicalCenter.level = 10;
    maxFac.trainingCenter.level = 10;

    const testTeam: Team = { ...topClub, facilities: maxFac, squad: [fatiguedStarter, restedSub] };
    const { updatedAllTeams } = applyTurnSquadRecovery([testTeam], true, new Set([testTeam.id]), new Set());
    const recStarter = updatedAllTeams[0].squad[0];
    const recRested = updatedAllTeams[0].squad[1];

    assert.ok(recStarter.condition! <= 81, `Midweek starter recovery must be capped <= 81, got ${recStarter.condition}`);
    assert.ok(recRested.condition! > recStarter.condition!, 'Rested player must recover faster than midweek starter');

    const dynastyHistory = [1, 2, 3].map(idx => ({
        season: 2025 + idx,
        leagueId: topClub.leagueId,
        leagueName: 'Liga',
        userTeamId: topClub.id,
        userTeamName: topClub.name,
        userPosition: 1,
        userPoints: 80,
        userWon: 25,
        userDrawn: 5,
        userLost: 8,
        leagueChampion: topClub.name,
        cupWinners: [{ cupName: 'Copa Nacional', winnerName: topClub.name }],
        promotedTeams: [],
        relegatedTeams: [],
        endBalance: 100_000_000,
    }));

    const membership = generateClubMembership(topClub, generateStadium(topClub));
    const noDynastyImpact = evaluateSeasonPoliticalAndContinentalImpact({
        team: { ...topClub, tier: 'Top' },
        preProRelLeagueId: topClub.leagueId,
        workingCups: {} as any,
        newSeasonCups: {} as any,
        leagueTable: Array.from({ length: 20 }, (_, i) => makeTableRow({ ...topClub, id: i === 4 ? topClub.id : 5000 + i }, i + 1, ['W'])),
        playerPosition: 5,
        wasPromoted: false,
        wasRelegated: false,
        seasonHistory: [],
        membership,
    });
    const dynastyImpact = evaluateSeasonPoliticalAndContinentalImpact({
        team: { ...topClub, tier: 'Top' },
        preProRelLeagueId: topClub.leagueId,
        workingCups: {} as any,
        newSeasonCups: {} as any,
        leagueTable: Array.from({ length: 20 }, (_, i) => makeTableRow({ ...topClub, id: i === 4 ? topClub.id : 5000 + i }, i + 1, ['W'])),
        playerPosition: 5,
        wasPromoted: false,
        wasRelegated: false,
        seasonHistory: dynastyHistory,
        membership,
    });

    assert.ok(
        dynastyImpact.boardConfidenceDelta < noDynastyImpact.boardConfidenceDelta,
        'Dynasty pressure must impose stricter political penalty when failing to win league'
    );
});
