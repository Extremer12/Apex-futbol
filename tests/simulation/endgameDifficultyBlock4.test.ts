import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { initializeGame } from '../../services/gameFactory';
import { gameReducer } from '../../state/reducer';
import {
    calculateFanApproval,
    getDynastyExpectationPenalty,
    updateFanApprovalAfterMatch,
} from '../../services/political';

test('BLOQUE 4: Rejecting Top-5 European raid for 80+ OVR South American star drops morale and generates pressure news', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const realMadrid = TEAMS.find(t => t.id === 201)!;
    const state = initializeGame({ selectedTeam: boca });

    const star = { ...state.team.squad[0], rating: 83, value: 25_000_000, wage: 18_000, morale: 'Feliz' as const };
    const patchedState = {
        ...state,
        team: { ...state.team, squad: [star, ...state.team.squad.slice(1)] },
        incomingOffers: [{
            id: 'euro_raid_1',
            playerId: star.id,
            offeringTeamId: realMadrid.id,
            offeringTeamName: realMadrid.name,
            offerValue: 26_000_000,
            createdWeek: 1,
            expiresWeek: 3,
            message: 'Oferta oficial europea',
            isSpontaneous: true,
        }],
    };

    const afterReject = gameReducer(patchedState, {
        type: 'REJECT_OFFER',
        payload: { offerId: 'euro_raid_1' },
    });

    const updatedStar = afterReject.team.squad.find(p => p.id === star.id)!;
    assert.equal(updatedStar.morale, 'Contento', 'Morale must drop one step after blocking European Top-5 move');
    assert.ok(
        afterReject.newsFeed.some(n => n.headline.includes('Tensión por') && n.playerId === star.id),
        'Press must report player wage/transfer tension'
    );
});

test('BLOQUE 4: Dynasty hegemony bar raises political expectations and punishes slips', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const state = initializeGame({ selectedTeam: boca });

    // Base approval with 0 trophies
    const baseApproval = calculateFanApproval(state);
    assert.equal(getDynastyExpectationPenalty(state), 0);

    // Dynasty with 15 trophies sitting in 4th place
    const dynastyTeam = {
        ...state.team,
        trophyCabinet: Array.from({ length: 15 }, (_, i) => ({
            id: `tr_${i}`,
            name: `Título ${i + 1}`,
            season: 2026 + i,
            type: 'cup' as const,
        })),
    };
    const dynastyTable = state.leagueTables[state.team.leagueId].map((r, idx) =>
        r.teamId === state.team.id
            ? { ...r, position: 4, played: 12, won: 6, drawn: 3, lost: 3 }
            : { ...r, position: idx === 3 ? 1 : idx + 1 }
    );
    const dynastyState = {
        ...state,
        team: dynastyTeam,
        leagueTables: {
            ...state.leagueTables,
            [state.team.leagueId]: dynastyTable,
        },
    };

    const penalty = getDynastyExpectationPenalty(dynastyState);
    assert.ok(penalty >= 10, `Expected dynasty expectation penalty >= 10 for 15 titles, got ${penalty}`);

    const dynastyApproval = calculateFanApproval(dynastyState);
    assert.ok(
        dynastyApproval.rating < baseApproval.rating,
        `Dynasty outside Top 2 (${dynastyApproval.rating}) must have lower approval than fresh club (${baseApproval.rating})`
    );

    const lossDelta = updateFanApprovalAfterMatch(dynastyState, false, false, TEAMS.find(t => t.id === 703));
    assert.ok(lossDelta.delta <= -4, `Dynasty defeat must hurt at least -4 approval (got ${lossDelta.delta})`);
});
