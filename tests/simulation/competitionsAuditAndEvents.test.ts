import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { CupCompetition, LeagueId } from '../../types';
import { eventEngine } from '../../services/eventEngine';
import { initializeGame } from '../../services/gameFactory';
import { startNewSeason } from '../../services/seasonManager';
import { buildSeasonCompetitions } from '../../services/competitionFactory';
import { handleCupProgression } from '../../services/simulation/cupProgressionHandler';
import { computeArgentineInternationalQualification } from '../../services/argentinaRegulations';
import { getTeamConmebolMeta } from '../../data/teams/southAmericanClubs';

test('AUDIT: Random emerging events are permanently disabled while applyEffects stays intact', () => {
    const team = TEAMS.find(t => t.id === 701) || TEAMS[0];
    const gs = initializeGame({ selectedTeam: team });
    gs.currentTurn = 'weekend';
    gs.currentWeek = 12;

    for (let i = 0; i < 200; i++) {
        assert.equal(eventEngine.triggerEvent(gs), null, 'eventEngine.triggerEvent must always return null');
    }

    const updates = eventEngine.applyEffects({ teamMorale: 5 }, gs);
    assert.ok(updates.team, 'applyEffects remains intact for backwards compatibility');
});

test('AUDIT: Equal points/GD/GF in Libertadores Group uses CONMEBOL Ranking uniformly and prevents Sudamericana->Libertadores R16 crossover', () => {
    const { cups, competitionFixtures } = buildSeasonCompetitions({
        allTeams: TEAMS,
        season: 2026,
    });

    const schedule = [...competitionFixtures];
    const lib = cups.copaLibertadores!;
    const sud = cups.copaSudamericana!;

    // Set every group fixture result deterministically first
    for (const g of lib.groups!) {
        for (const f of g.fixtures) {
            f.result = { homeScore: 1, awayScore: 0 };
            const schedMatch = schedule.find(
                m => m.competition === f.competition && m.week === f.week && m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId
            );
            if (schedMatch) schedMatch.result = { ...f.result };
        }
    }
    for (const g of sud.groups!) {
        for (const f of g.fixtures) {
            f.result = { homeScore: 1, awayScore: 0 };
            const schedMatch = schedule.find(
                m => m.competition === f.competition && m.week === f.week && m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId
            );
            if (schedMatch) schedMatch.result = { ...f.result };
        }
    }

    // Engineer Group A of Libertadores so team #1 & team #2 (ordered by CONMEBOL ranking) tie on EXACTLY Pts, GD, and GF
    const groupA = lib.groups![0];
    const [t0, t1, t2, t3] = groupA.teams.map(id => TEAMS.find(t => t.id === id)!);
    const higherRankedTied = getTeamConmebolMeta(t1).conmebolRanking <= getTeamConmebolMeta(t2).conmebolRanking ? t1 : t2;
    const lowerRankedTied = higherRankedTied.id === t1.id ? t2 : t1;

    // Make t0 win all 6 matches (18 pts), and make t1/t2 beat t3 identically and split 1-0 / 0-1 with each other (exact tie in Pts=6, GD, GF!)
    groupA.fixtures.forEach(f => {
        const h = f.homeTeamId;
        const a = f.awayTeamId;
        if (h === t0.id) f.result = { homeScore: 3, awayScore: 0 };
        else if (a === t0.id) f.result = { homeScore: 0, awayScore: 3 };
        else if (h === t3.id) f.result = { homeScore: 0, awayScore: 2 };
        else if (a === t3.id) f.result = { homeScore: 2, awayScore: 0 };
        else {
            // t1 vs t2: both home teams win 1-0 -> exact 100% tie in Pts (6), GD (-4), GF (5), GA (9)
            f.result = { homeScore: 1, awayScore: 0 };
        }
        const schedMatch = schedule.find(
            m => m.competition === f.competition && m.week === f.week && m.homeTeamId === f.homeTeamId && m.awayTeamId === f.awayTeamId
        );
        if (schedMatch) schedMatch.result = { ...f.result };
    });

    const prog = handleCupProgression(cups, schedule, TEAMS, 18, 19, {} as any, 'midweek');
    const libR16Ids = new Set<number>();
    prog.updatedCups.copaLibertadores?.rounds?.[0]?.fixtures.forEach(f => {
        libR16Ids.add(f.homeTeamId);
        libR16Ids.add(f.awayTeamId);
    });
    const sudPlayoffIds = new Set<number>();
    prog.updatedCups.copaSudamericana?.rounds?.[0]?.fixtures.forEach(f => {
        sudPlayoffIds.add(f.homeTeamId);
        sudPlayoffIds.add(f.awayTeamId);
    });

    const overlap = [...libR16Ids].filter(id => sudPlayoffIds.has(id));
    assert.equal(overlap.length, 0, 'Zero clubs may appear in both Libertadores R16 and Sudamericana Playoff Octavos');
    assert.equal(libR16Ids.has(higherRankedTied.id), true, 'Higher CONMEBOL-ranked tied club must advance to Libertadores R16');
    assert.equal(sudPlayoffIds.has(higherRankedTied.id), false, 'Higher CONMEBOL-ranked tied club must NOT enter Sudamericana Playoff');
    assert.equal(sudPlayoffIds.has(lowerRankedTied.id), true, 'Lower CONMEBOL-ranked tied club must transfer to Sudamericana Playoff');
    assert.equal(libR16Ids.has(lowerRankedTied.id), false, 'Lower CONMEBOL-ranked tied club must NOT enter Libertadores R16');
});

test('AUDIT: Multi-season CONMEBOL integrity, AFA Sudamericana champion cascade, and UEFA defending champions slots', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const platense = TEAMS.find(t => t.id === 720) || TEAMS.filter(t => t.leagueId === LeagueId.LIGA_ARGENTINA).slice(-1)[0];
    const villa = TEAMS.find(t => t.leagueId === LeagueId.PREMIER_LEAGUE && t.tier === 'Lower') || TEAMS.find(t => t.leagueId === LeagueId.PREMIER_LEAGUE)!;

    let gs = initializeGame({ selectedTeam: boca });
    for (let s = 0; s < 4; s++) {
        const libGroups = new Set<number>();
        gs.cups.copaLibertadores?.groups?.forEach(g => g.teams.forEach(id => libGroups.add(id)));
        const sudGroups = new Set<number>();
        gs.cups.copaSudamericana?.groups?.forEach(g => g.teams.forEach(id => sudGroups.add(id)));

        const groupOverlap = [...libGroups].filter(id => sudGroups.has(id));
        assert.equal(groupOverlap.length, 0, `Season ${gs.season}: Zero overlap allowed between Libertadores and Sudamericana groups`);

        for (let w = 1; w <= 38; w++) {
            for (const turn of ['weekend', 'midweek'] as const) {
                const isMid = turn === 'midweek';
                gs.schedule.forEach(m => {
                    if (!m.result && m.week === w && Boolean(m.isMidweek) === isMid) {
                        m.result = { homeScore: 2, awayScore: 1 };
                    }
                });
                const prog = handleCupProgression(gs.cups, gs.schedule, gs.allTeams, w, isMid ? w + 1 : w, gs.leagueTables, turn, boca.id);
                gs.cups = prog.updatedCups;
                gs.schedule = prog.updatedSchedule;
            }
        }

        const libKoIds = new Set<number>();
        gs.cups.copaLibertadores?.rounds?.forEach(r => {
            [...(r.fixtures || []), ...(r.secondLegFixtures || [])].forEach(f => {
                libKoIds.add(f.homeTeamId);
                libKoIds.add(f.awayTeamId);
            });
        });
        const sudPlayedIds = new Set<number>();
        gs.schedule
            .filter(m => m.competition === 'Copa_Sudamericana')
            .forEach(m => {
                sudPlayedIds.add(m.homeTeamId);
                sudPlayedIds.add(m.awayTeamId);
            });

        const crossed = [...sudPlayedIds].filter(id => libKoIds.has(id));
        assert.equal(crossed.length, 0, `Season ${gs.season}: No club playing Sudamericana may cross into Libertadores KO`);

        gs = startNewSeason(gs);
    }

    // AFA cascade: Sudamericana Argentine champion must qualify for Copa Libertadores, NOT remain outside Libertadores
    const argTable = gs.leagueTables[LeagueId.LIGA_ARGENTINA];
    const argQual = computeArgentineInternationalQualification(argTable, {
        copaLibertadores: { id: 'copa_libertadores', name: 'Copa Libertadores', type: 'groups', phase: 'finished', winnerId: boca.id, rounds: [], currentRoundIndex: 0 },
        copaSudamericana: { id: 'copa_sudamericana', name: 'Copa Sudamericana', type: 'groups', phase: 'finished', winnerId: platense.id, rounds: [], currentRoundIndex: 0 },
    });
    assert.equal(
        argQual.libertadores.some(q => q.teamId === platense.id),
        true,
        'Argentine Copa Sudamericana winner must earn Libertadores slot in AFA cascade'
    );
    assert.equal(
        argQual.sudamericana.some(q => q.teamId === platense.id),
        false,
        'Argentine Copa Sudamericana winner must not be duplicated into Sudamericana qualification list'
    );

    // UEFA defending UCL / UEL winners retain Champions League slot even if bottom of domestic table
    const bottomTable = TEAMS.filter(t => t.leagueId === LeagueId.PREMIER_LEAGUE).map((t, idx) => ({
        teamId: t.id,
        position: idx + 1,
        played: 38,
        won: t.id === villa.id ? 2 : 20,
        drawn: 5,
        lost: 13,
        goalsFor: 40,
        goalsAgainst: 40,
        goalDifference: 0,
        points: t.id === villa.id ? 11 : 65,
        form: [] as ('W' | 'D' | 'L')[],
    }));
    const prevElWinnerCup: CupCompetition = {
        id: 'europa_league',
        name: 'UEFA Europa League',
        type: 'swiss',
        phase: 'finished',
        winnerId: villa.id,
        rounds: [],
        currentRoundIndex: 0,
    };
    const nextEuro = buildSeasonCompetitions({
        allTeams: TEAMS,
        leagueTables: { ...gs.leagueTables, [LeagueId.PREMIER_LEAGUE]: bottomTable },
        previousCups: { ...gs.cups, europaLeague: prevElWinnerCup },
        completedSeason: 2029,
        season: 2030,
    });
    assert.equal(
        nextEuro.cups.championsLeague.swissTable?.some(r => r.teamId === villa.id),
        true,
        'Defending UEFA Europa League champion must earn direct Champions League slot'
    );
});
