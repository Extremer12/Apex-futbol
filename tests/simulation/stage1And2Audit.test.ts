import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { CupCompetition, LeagueId } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { startNewSeason } from '../../services/seasonManager';
import { finalizeSeasonCompetitions } from '../../services/simulation/cupGenerator';
import { buildPenaltyShootoutSequence } from '../../components/gameflow/match/penaltyShootoutHelpers';
import {
    BRAND_CATALOG,
    FFP_WAGE_WARNING_RATIO,
    calculateFinancialBreakdown,
    calculateMatchdayRevenue,
    evaluateClubFfpSnapshot,
    evaluateFinancialFairPlay,
    getRegionalFinancialScale,
} from '../../services/economy';

test('AUDIT STAGE 1: Argentina awards Tabla Anual LPF + Apertura/Clausura without duplicating Primera Nacional', () => {
    const argTeam = TEAMS.find(t => t.leagueId === LeagueId.LIGA_ARGENTINA) || TEAMS[0];
    const pnLeader = TEAMS.find(t => t.leagueId === LeagueId.PRIMERA_NACIONAL);
    const gs = initializeGame({ selectedTeam: argTeam });
    gs.season = 2026;

    const next = startNewSeason(gs);
    const allAwardedTrophyNames = next.allTeams.flatMap(t => (t.trophyCabinet || []).map(tr => tr.name));

    assert.equal(
        allAwardedTrophyNames.includes('Liga Argentina (Tabla Anual)'),
        true,
        'Tabla Anual LPF debe otorgar su trofeo oficial en Liga Argentina'
    );
    assert.equal(
        allAwardedTrophyNames.includes('Primera Nacional'),
        false,
        'Debe evitar otorgar trofeo generico duplicado en Primera Nacional (usa 1er Ascenso + Reducido)'
    );
    assert.ok(
        allAwardedTrophyNames.includes('Torneo Apertura'),
        'Torneo Apertura debe seguir otorgando trofeo oficial'
    );
    assert.ok(
        allAwardedTrophyNames.includes('Torneo Clausura'),
        'Torneo Clausura debe seguir otorgando trofeo oficial'
    );
    if (pnLeader) {
        const pnLeaderObj = next.allTeams.find(t => t.id === pnLeader.id) || next.allTeams[0];
        assert.ok(Array.isArray(pnLeaderObj.trophyCabinet || []), 'Trophy cabinets permanecen validos');
    }
});

test('AUDIT STAGE 1: finalizeSeasonCompetitions records explicit in-game season instead of host OS year', () => {
    const teamA = TEAMS[0];
    const teamB = TEAMS[1];
    const cup: CupCompetition = {
        id: 'fa_cup',
        name: 'FA Cup',
        type: 'knockout',
        phase: 'knockout',
        currentRoundIndex: 0,
        rounds: [
            {
                name: 'Final',
                completed: false,
                fixtures: [
                    {
                        week: 35,
                        homeTeamId: teamA.id,
                        awayTeamId: teamB.id,
                        competition: 'FA_Cup',
                        isCupMatch: true,
                        isMidweek: true,
                        result: { homeScore: 2, awayScore: 0 },
                    }
                ]
            }
        ],
        statistics: { topScorers: [], championsHistory: [] }
    };

    const cups: Record<string, CupCompetition | undefined> = { faCup: cup };
    finalizeSeasonCompetitions(cups, TEAMS, [], 2033);

    assert.equal(cups.faCup?.winnerId, teamA.id);
    assert.equal(cups.faCup?.statistics?.championsHistory?.[0]?.season, 2033);
});

test('AUDIT STAGE 2: Penalty shootout sequence builder reproduces exact scorelines (standard, early clinch, sudden death)', () => {
    const homeTeam = TEAMS[0];
    const awayTeam = TEAMS[1];

    const scenarios: Array<{ home: number; away: number }> = [
        { home: 5, away: 4 },
        { home: 3, away: 0 },
        { home: 3, away: 1 },
        { home: 2, away: 4 },
        { home: 7, away: 6 },
        { home: 5, away: 6 },
    ];

    for (const s of scenarios) {
        const kicks = buildPenaltyShootoutSequence(s.home, s.away, homeTeam, awayTeam, 42 + s.home + s.away);
        assert.ok(kicks.length >= 3, `Expected kicks for ${s.home}-${s.away}`);
        const last = kicks[kicks.length - 1];
        assert.equal(last.homeScoreAfter, s.home, `Final home penalties mismatch for ${s.home}-${s.away}`);
        assert.equal(last.awayScoreAfter, s.away, `Final away penalties mismatch for ${s.home}-${s.away}`);
        const scoredHome = kicks.filter(k => k.side === 'home' && k.scored).length;
        const scoredAway = kicks.filter(k => k.side === 'away' && k.scored).length;
        assert.equal(scoredHome, s.home);
        assert.equal(scoredAway, s.away);
    }
});

test('ARCHITECTURE: Modularized economy barrel preserves all public exports cleanly', () => {
    assert.ok(BRAND_CATALOG.length >= 20);
    assert.equal(FFP_WAGE_WARNING_RATIO, 0.72);
    assert.equal(typeof getRegionalFinancialScale, 'function');
    assert.equal(typeof calculateMatchdayRevenue, 'function');
    assert.equal(typeof calculateFinancialBreakdown, 'function');
    assert.equal(typeof evaluateFinancialFairPlay, 'function');
    assert.equal(typeof evaluateClubFfpSnapshot, 'function');
});
