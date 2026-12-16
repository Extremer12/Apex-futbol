import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { computeCanonicalCareerSummary } from '../../services/careerAnalytics';
import { buildCareerDossierData } from '../../services/dossierReportService';

test('CAREER ANALYTICS (1): Re-election never hides prior seasons of the same continuous presidency in CURRENT_STINT', () => {
    const utd = TEAMS.find(t => t.leagueId === LeagueId.PREMIER_LEAGUE)!;
    const state = initializeGame({ selectedTeam: utd });

    state.season = 2031;
    state.mandate = {
        ...state.mandate,
        startYear: 2030, // Simulates re-election in 2030
        currentYear: 2,
        totalMandates: 2,
    };
    state.currentStintBaseline = {
        clubId: utd.id,
        clubName: utd.name,
        leagueId: utd.leagueId,
        startSeason: 2026,
        initialBalance: 650_000_000,
        initialDebt: 0,
        initialWeeklyWages: 4_000_000,
        initialActiveMembers: 210_000,
        initialStadiumCapacity: 74_310,
        initialFacilityLevel: 3,
        initialSquadOvr: 83,
        historicalTitlesBefore: 68,
        initialRosterSize: 25,
    };
    state.seasonHistory = [2026, 2027, 2028, 2029, 2030].map(yr => ({
        season: yr,
        leagueId: utd.leagueId,
        leagueName: 'Premier League',
        userTeamId: utd.id,
        userTeamName: utd.name,
        userPosition: 2,
        userPoints: 88,
        userWon: 27,
        userDrawn: 7,
        userLost: 4,
        leagueChampion: 'Arsenal',
        cupWinners: [],
        promotedTeams: [],
        relegatedTeams: [],
        endBalance: 500_000_000,
    }));

    const summary = computeCanonicalCareerSummary(state);
    assert.equal(summary.currentStintStartSeason, 2026);
    assert.equal(summary.seasonsManagedInCycle, 5);

    const dossier = buildCareerDossierData(state, { scope: 'CURRENT_STINT' });
    assert.equal(dossier.seasons.length, 5, 'CURRENT_STINT dossier must preserve all 5 seasons (2026-2030) after re-election');
    assert.equal(dossier.president.totalMatches, summary.totalMatches);
});

test('CAREER ANALYTICS (2): Canonical summary includes live cup matches, trophyCabinet, fanApproval.rating, netWorth, and FFP diagnosis', () => {
    const utd = TEAMS.find(t => t.leagueId === LeagueId.PREMIER_LEAGUE)!;
    const state = initializeGame({ selectedTeam: utd });

    state.team.trophyCabinet = Array.from({ length: 9 }, (_, i) => ({
        id: `t_${i}`,
        name: `Título ${i + 1}`,
        season: 2028 + (i % 3),
        type: 'cup' as const,
    }));
    state.fanApproval = { ...state.fanApproval, rating: 95 };
    state.boardConfidence = 0;
    state.finances.ffp = {
        status: 'ultimatum',
        consecutiveViolationWeeks: 8,
        wageToRevenueRatio: 0.97,
        reason: 'Masa salarial en 97% de ingresos',
        embargoActive: true,
        ultimatumWeeksLeft: 0,
    };

    // Add 2 played cup matches in live schedule
    state.schedule.push(
        {
            week: 5,
            homeTeamId: utd.id,
            awayTeamId: utd.id + 1,
            competition: 'FA_Cup',
            isCupMatch: true,
            isMidweek: true,
            result: { homeScore: 2, awayScore: 0, scorers: [] },
        },
        {
            week: 9,
            homeTeamId: utd.id + 2,
            awayTeamId: utd.id,
            competition: 'Carabao_Cup',
            isCupMatch: true,
            isMidweek: true,
            result: { homeScore: 1, awayScore: 1, scorers: [] },
        }
    );

    const summary = computeCanonicalCareerSummary(state);
    assert.equal(summary.totalCareerTrophiesCount, 9);
    assert.equal(summary.fanApprovalRating, 95);
    assert.equal(summary.boardConfidence, 0);
    assert.equal(summary.cupMatchesPlayedThisSeason, 2);
    assert.equal(summary.wins, 1);
    assert.equal(summary.draws, 1);
    assert.equal(summary.totalMatches, 2);
    assert.ok(summary.netWorth > 10_000_000);
    assert.equal(summary.dismissalDiagnosis.category, 'ffp');

    const dossier = buildCareerDossierData(state, { scope: 'FULL_CAREER' });
    assert.equal(dossier.president.careerTrophiesCount, 9);
    assert.equal(dossier.president.totalMatches, summary.totalMatches);
});
