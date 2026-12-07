import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId, Match } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { startNewSeason } from '../../services/seasonManager';
import { handleCupProgression } from '../../services/simulation/cupProgressionHandler';
import { finalizeSeasonCompetitions } from '../../services/simulation/cupGenerator';
import { selectClubWorldCupParticipants } from '../../services/clubWorldCupEngine';
import { isSeasonCompleted } from '../../services/seasonUtils';
import { getRegionalFinancialScale, isCalendarYearSeasonLeague } from '../../services/economy';
import { getTeamStadium } from '../../data/stadiums';
import { checkDerbyMatch } from '../../services/simulation/derbyRegistry';
import { buildLibertadoresParticipants } from '../../services/libertadoresEngine';
import { getTeamConfederationAndCountry } from '../../data/teams/worldCwcClubs';

test('INTERNATIONAL CUPS: Recopa Sudamericana two-legged final and Quadrennial FIFA Club World Cup lifecycle', () => {
    const boca = TEAMS.find(t => t.id === 701) || TEAMS[0];
    const state = initializeGame({ selectedTeam: boca });

    // 1. Season 1 (2026) initializes Recopa Sudamericana (two-legged final)
    const recopa = state.cups.recopaSudamericana;
    assert.ok(recopa, 'Recopa Sudamericana should exist on initial GameState');
    assert.equal(recopa.id, 'recopa_sudamericana');
    assert.equal(recopa.rounds.length, 1);
    assert.equal(recopa.rounds[0].fixtures.length, 1);
    assert.equal(recopa.rounds[0].secondLegFixtures?.length, 1);
    assert.notEqual(recopa.rounds[0].fixtures[0].homeTeamId, recopa.rounds[0].fixtures[0].awayTeamId);

    // 2. Season 1 (2026) is an off-year qualifying cycle targeting 2029 (0 CWC matches scheduled in 2026)
    const cwc2026 = state.cups.clubWorldCup;
    assert.ok(cwc2026, 'clubWorldCup container should exist in qualifying cycle');
    assert.equal(cwc2026.id, 'club_world_cup');
    assert.equal(cwc2026.phase, 'qualifying');
    assert.equal(cwc2026.targetEditionYear, 2029);
    assert.equal(state.schedule.some(m => m.competition === 'Club_World_Cup'), false, 'Off-year 2026 must schedule 0 CWC matches');

    // Verify 32-team quadrennial selector spans all 6 FIFA confederations (UEFA, CONMEBOL, CONCACAF, AFC, CAF, OFC)
    const selected = selectClubWorldCupParticipants({ allTeams: state.allTeams, season: 2029, leagueTables: state.leagueTables });
    assert.equal(selected.length, 32);
    const confeds = new Set(selected.map(t => getTeamConfederationAndCountry(t).confederation));
    assert.deepEqual(
        ['UEFA', 'CONMEBOL', 'CONCACAF', 'AFC', 'CAF', 'OFC'].every(c => confeds.has(c as any)),
        true,
        'Participants must cover all 6 FIFA confederations'
    );

    // Verify all 26 playable leagues have generated schedules and tables & UCL includes Portugal/Netherlands
    const playableLeagues = Object.values(LeagueId);
    assert.equal(playableLeagues.length, 26);
    for (const lid of playableLeagues) {
        assert.ok(Array.isArray(state.leagueTables[lid]), `Expected league table for ${lid}`);
    }
    for (const newLid of [LeagueId.PRIMEIRA_LIGA, LeagueId.EREDIVISIE, LeagueId.LIGA_URUGUAYA, LeagueId.LIGA_ECUADOR, LeagueId.MLS]) {
        assert.ok((state.leagueTables[newLid] || []).length >= 12, `Expected at least 12 clubs in ${newLid}`);
    }
    const uclTeamIds = new Set((state.cups.championsLeague.swissTable || []).map(r => r.teamId));
    const uclTeams = state.allTeams.filter(t => uclTeamIds.has(t.id));
    assert.ok(uclTeams.some(t => t.leagueId === LeagueId.PRIMEIRA_LIGA), 'Champions League must include Primeira Liga clubs');
    assert.ok(uclTeams.some(t => t.leagueId === LeagueId.EREDIVISIE), 'Champions League must include Eredivisie clubs');

    // Verify Libertadores pulls from newly promoted playable URU and ECU leagues
    const libIds = new Set<number>();
    state.cups.copaLibertadores.groups?.forEach(g => g.teams.forEach(id => libIds.add(id)));
    const libTeams = state.allTeams.filter(t => libIds.has(t.id));
    assert.ok(libTeams.some(t => t.leagueId === LeagueId.LIGA_URUGUAYA), 'Libertadores must include Liga Uruguaya clubs');
    assert.ok(libTeams.some(t => t.leagueId === LeagueId.LIGA_ECUADOR), 'Libertadores must include Liga Ecuador clubs');

    // Verify conflict-free Recopa scheduling in weeks 3 & 5, simulate Leg 1 & Leg 2 and confirm aggregate winner
    assert.equal(recopa.rounds[0].fixtures[0].week, 3);
    assert.equal(recopa.rounds[0].secondLegFixtures![0].week, 5);

    const recopaLeg1 = recopa.rounds[0].fixtures[0];
    const recopaSched = state.schedule.map(m => {
        if (m.competition === 'Recopa_Sudamericana' && m.leg === 1) {
            return { ...m, result: { homeScore: 1, awayScore: 0 } };
        }
        if (m.competition === 'Recopa_Sudamericana' && m.leg === 2) {
            return { ...m, result: { homeScore: 0, awayScore: 1 } };
        }
        return m;
    });

    const progRecopa = handleCupProgression(
        state.cups,
        recopaSched,
        state.allTeams,
        5,
        6,
        state.leagueTables,
        'midweek',
        boca.id
    );
    assert.equal(progRecopa.updatedCups.recopaSudamericana?.winnerId, recopaLeg1.homeTeamId, 'Recopa aggregate 2-0 should crown Leg 1 host');
    assert.equal(progRecopa.updatedCups.recopaSudamericana?.phase, 'finished');

    // Finalizing Season 2026 must NOT invent a CWC champion during qualifying year
    finalizeSeasonCompetitions(progRecopa.updatedCups as any, state.allTeams, progRecopa.updatedSchedule);
    assert.equal(progRecopa.updatedCups.clubWorldCup?.winnerId, undefined, 'Qualifying season 2026 must not crown a fake CWC winner');

    // Transitioning across 2026 -> 2027 -> 2028 -> 2029 launches the official 32-team 2029 FIFA Club World Cup
    let seasonState = startNewSeason({
        ...state,
        cups: progRecopa.updatedCups,
        schedule: progRecopa.updatedSchedule
    });
    assert.equal(seasonState.season, 2027);
    assert.equal(seasonState.cups.clubWorldCup?.phase, 'qualifying');
    assert.equal(seasonState.cups.recopaSudamericana?.statistics?.championsHistory.length, 1);

    seasonState = startNewSeason(seasonState); // 2028
    assert.equal(seasonState.season, 2028);
    assert.equal(seasonState.cups.clubWorldCup?.phase, 'qualifying');

    seasonState = startNewSeason(seasonState); // 2029 -> FIFA Club World Cup Year!
    assert.equal(seasonState.season, 2029);
    const cwc2029 = seasonState.cups.clubWorldCup!;
    assert.equal(cwc2029.phase, 'groups');
    assert.equal(cwc2029.groups?.length, 8);
    const unique2029 = new Set<number>();
    for (const g of cwc2029.groups!) {
        assert.equal(g.teams.length, 4);
        assert.equal(g.fixtures.length, 6);
        assert.ok(g.fixtures.every(f => [21, 23, 25].includes(f.week)), 'Club World Cup group matchdays must run on odd weeks 21, 23, 25');
        g.teams.forEach(id => unique2029.add(id));
    }
    assert.equal(unique2029.size, 32, 'FIFA Club World Cup 2029 must feature 32 unique teams');

    // Simulate 2029 group fixtures -> advances to single-leg Round of 16 -> Quarter -> Semi -> Final
    const cwcSched2029 = seasonState.schedule.map(m =>
        m.competition === 'Club_World_Cup' ? { ...m, result: { homeScore: 2, awayScore: 1 } } as Match : m
    );
    const progOctavos = handleCupProgression(
        seasonState.cups,
        cwcSched2029,
        seasonState.allTeams,
        25,
        26,
        seasonState.leagueTables,
        'midweek',
        boca.id
    );
    const cwcKo = progOctavos.updatedCups.clubWorldCup!;
    assert.equal(cwcKo.phase, 'knockout');
    assert.equal(cwcKo.rounds.length, 1);
    assert.equal(cwcKo.rounds[0].name, 'Round of 16');
    assert.equal(cwcKo.rounds[0].fixtures.length, 8);
    assert.equal(cwcKo.rounds[0].secondLegFixtures, undefined, 'FIFA Club World Cup knockouts must be single-leg');
    assert.equal(cwcKo.rounds[0].fixtures[0].week, 27);

    finalizeSeasonCompetitions(progOctavos.updatedCups as any, seasonState.allTeams, progOctavos.updatedSchedule);
    assert.ok(progOctavos.updatedCups.clubWorldCup?.winnerId, '2029 Club World Cup must crown a champion');
    assert.equal(progOctavos.updatedCups.clubWorldCup?.rounds.length, 4, 'Knockouts must play Octavos -> Cuartos -> Semis -> Final (no 3rd place match)');
});

test('STABILIZATION: 5 expansion leagues economy, season-end with Club World Cup, dynamic CONMEBOL merit, stadiums & derbies', () => {
    const penarol = TEAMS.find(t => t.id === 9121)!;
    const nacional = TEAMS.find(t => t.id === 9122)!;
    const benfica = TEAMS.find(t => t.id === 2001)!;
    const porto = TEAMS.find(t => t.id === 2003)!;
    const barcelonaSc = TEAMS.find(t => t.id === 9115)!;
    const emelec = TEAMS.find(t => t.id === 9116)!;

    // 1. Unified regional scaling & calendar year leagues
    assert.equal(getRegionalFinancialScale(LeagueId.LIGA_URUGUAYA), 0.20);
    assert.equal(getRegionalFinancialScale(LeagueId.LIGA_ECUADOR), 0.20);
    assert.equal(getRegionalFinancialScale(LeagueId.MLS), 0.42);
    assert.equal(getRegionalFinancialScale(LeagueId.PRIMEIRA_LIGA), 0.50);
    assert.equal(getRegionalFinancialScale(LeagueId.EREDIVISIE), 0.50);
    assert.equal(isCalendarYearSeasonLeague(LeagueId.LIGA_URUGUAYA), true);
    assert.equal(isCalendarYearSeasonLeague(LeagueId.MLS), true);
    assert.equal(isCalendarYearSeasonLeague(LeagueId.PRIMEIRA_LIGA), false);

    // 2. Real stadiums & derbies for new leagues
    assert.equal(getTeamStadium(benfica).name, 'Estádio da Luz');
    assert.equal(checkDerbyMatch(penarol, nacional).isDerby, true);
    assert.equal(checkDerbyMatch(benfica, porto).derbyName, 'O Clássico');
    assert.equal(checkDerbyMatch(barcelonaSc, emelec).derbyName, 'Clásico del Astillero');

    // 3. Season 2029 (Club World Cup year) keeps Uruguay (22 league weeks) active while alive in CWC groups (weeks 21, 23, 25)
    const uruBase = initializeGame({ selectedTeam: penarol });
    assert.equal(uruBase.currentDate.getMonth(), 0, 'Liga Uruguaya must start in January');
    // Launch a 2029 season explicitly with Peñarol placed in CWC groups
    const cwc2029Season = startNewSeason({
        ...uruBase,
        season: 2028,
        cwcCycle: uruBase.cwcCycle ? { ...uruBase.cwcCycle, targetTournamentSeason: 2029 } : undefined
    });
    const cwcGroups = cwc2029Season.cups.clubWorldCup!.groups!;
    const penarolInCwc = cwcGroups.some(g => g.teams.includes(penarol.id));
    if (penarolInCwc) {
        const midSeasonState = {
            ...cwc2029Season,
            currentWeek: 23,
            schedule: cwc2029Season.schedule.map(m => m.week < 23 ? { ...m, result: { homeScore: 1, awayScore: 0 } } : m)
        };
        assert.equal(isSeasonCompleted(midSeasonState), false, 'Season must stay active during CWC matchdays 23/25 even though Liga Uruguaya ends at week 22');
    }

    // 4. Dynamic CONMEBOL sporting merit in Season 2+: #1 club in Liga Uruguaya table qualifies for Libertadores even if its static ranking is low
    const miramar = TEAMS.find(t => t.id === 2204)!;
    const uruTable = uruBase.leagueTables[LeagueId.LIGA_URUGUAYA].map((row, idx) => ({
        ...row,
        played: 22,
        points: row.teamId === miramar.id ? 60 : Math.max(10, 50 - idx * 2),
        goalDifference: row.teamId === miramar.id ? 30 : 5,
    }));
    const libParticipants = buildLibertadoresParticipants({
        allTeams: uruBase.allTeams,
        leagueTables: { ...uruBase.leagueTables, [LeagueId.LIGA_URUGUAYA]: uruTable },
    });
    assert.ok(
        libParticipants.directToGroups.some(t => t.id === miramar.id),
        'Season 2+ Libertadores must qualify league champion Miramar Misiones directly via table merit'
    );
});
