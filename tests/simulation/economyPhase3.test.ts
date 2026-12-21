import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { initializeGame } from '../../services/gameFactory';
import { gameReducer } from '../../state/reducer';
import {
    evaluateFinancialFairPlay,
    FFP_WAGE_WARNING_RATIO,
    MAX_LEDGER_ENTRIES,
    appendLedgerEntry,
    getFacilityUpgradeCost,
} from '../../services/economy';

test('Phase 3 Economy — Gradual Financial Fair Play (Warning -> Embargo -> Ultimatum) & Instant Recovery', () => {
    const club = TEAMS.find(t => t.id === 701) || TEAMS[0];
    let state = initializeGame({ selectedTeam: club, playerProfile: { name: 'Auditor FFP', gameMode: 'REALISTIC' } });

    assert.equal(state.finances.ffp?.status, 'compliant', 'Club starts FFP compliant');
    assert.equal(state.finances.ffp?.embargoActive, false);
    assert.ok((state.finances.ledger?.length || 0) >= 1, 'Initial ledger entry created on club kickoff');

    // Pure FFP progression unit test: high wage ratio (80% > 72%) + gradual week streak
    let ffpState = state.finances.ffp;
    for (let wk = 1; wk <= 3; wk++) {
        const evalRes = evaluateFinancialFairPlay({
            balance: 2_000_000,
            committedWages: 800_000,
            weeklyRecurringRevenue: 1_000_000,
            totalDebt: 0,
            leagueId: club.leagueId,
            previousFfp: ffpState,
            advanceWeekStreak: true,
        });
        ffpState = evalRes.ffp;
        assert.equal(ffpState.status, 'warning', `Week ${wk} stays in Warning stage`);
        assert.equal(ffpState.embargoActive, false);
    }

    // Week 4 triggers Embargo
    const wk4 = evaluateFinancialFairPlay({
        balance: 2_000_000,
        committedWages: 800_000,
        weeklyRecurringRevenue: 1_000_000,
        totalDebt: 0,
        leagueId: club.leagueId,
        previousFfp: ffpState,
        advanceWeekStreak: true,
    });
    assert.equal(wk4.ffp.status, 'embargo', 'Week 4 continuous violation triggers Transfer Embargo');
    assert.equal(wk4.ffp.embargoActive, true);
    assert.ok(wk4.ffp.wageToRevenueRatio > FFP_WAGE_WARNING_RATIO);

    // Advance weeks through reducer until Ultimatum arrives cleanly under severe wage overrun + deficit
    const inflatedSquad = state.team.squad.map(p => ({ ...p, wage: 120_000 }));
    const inflatedTeam = { ...state.team, squad: inflatedSquad };
    state = {
        ...state,
        team: inflatedTeam,
        allTeams: state.allTeams.map(t => (t.id === inflatedTeam.id ? inflatedTeam : t)),
        boardConfidence: 85,
        finances: {
            ...state.finances,
            balance: -3_500_000,
            transferBudget: 5_000_000,
            wageBudget: inflatedSquad.reduce((s, p) => s + p.wage, 0) + 500_000,
            ffp: {
                status: 'embargo',
                consecutiveViolationWeeks: 7,
                wageToRevenueRatio: 1.5,
                embargoActive: true,
                reason: 'Masa salarial excedida y descubierto',
            },
        },
    };

    const targetFromRival = state.allTeams
        .find(t => t.id !== state.team.id && t.squad.length > 0)!
        .squad[0];

    // Under active Embargo: paid transfer fee is BLOCKED
    const blockedPaidBuy = gameReducer(state, {
        type: 'SIGN_PLAYER',
        payload: {
            player: targetFromRival,
            fee: 1_000_000,
            wage: 20_000,
            contractYears: 2,
            signingBonus: 0,
        },
    })!;
    assert.equal(blockedPaidBuy.team.squad.length, state.team.squad.length, 'Paid signing blocked under FFP Embargo');

    // Under active Embargo: renewal wage increase & bonus are BLOCKED
    const blockedRenew = gameReducer(state, {
        type: 'RENEW_PLAYER_CONTRACT',
        payload: {
            playerId: state.team.squad[0].id,
            contractYearsBonus: 2,
            newWage: state.team.squad[0].wage + 10_000,
            renewalBonus: 100_000,
        },
    })!;
    assert.equal(
        blockedRenew.team.squad[0].wage,
        state.team.squad[0].wage,
        'Wage raise under FFP Embargo is blocked'
    );

    // Advance 1 weekend turn (streak 7 -> 8) -> escalates to ULTIMATUM + boardConfidence drops sharply
    const confidenceBefore = state.boardConfidence;
    state = { ...state, currentTurn: 'weekend' };
    state = gameReducer(state, {
        type: 'ADVANCE_WEEK_SUCCESS',
        payload: {
            newsItems: [],
            newSchedule: state.schedule,
            newLeagueTables: state.leagueTables,
            newAllTeams: state.allTeams,
            newConfidence: state.boardConfidence,
            newOffers: state.incomingOffers,
        },
    })!;

    assert.equal(state.finances.ffp?.status, 'ultimatum', '8th violation week escalates to Solvency Ultimatum');
    assert.equal(state.finances.ffp?.embargoActive, true);
    assert.ok(state.boardConfidence < confidenceBefore, 'Board confidence drops on Solvency Ultimatum');
    assert.ok(state.newsFeed.some(n => n.headline.includes('Ultimátum de Solvencia')), 'Ultimatum news emitted');
});

test('Phase 3 Economy — Audited Financial Ledger & Sale Lifting FFP Embargo Immediately', () => {
    const club = TEAMS.find(t => t.id === 701) || TEAMS[0];
    let state = initializeGame({ selectedTeam: club, playerProfile: { name: 'Tesorero Pro', gameMode: 'REALISTIC' } });

    const buyer = state.allTeams.find(t => t.id !== state.team.id)!;
    const starToSell = state.team.squad[0];

    // Place club in FFP Embargo due solely to a cash deficit that selling a player will clear
    state = {
        ...state,
        team: { ...state.team, squad: state.team.squad.slice(0, 22) },
        finances: {
            ...state.finances,
            balance: -1_000_000,
            ffp: {
                status: 'embargo',
                consecutiveViolationWeeks: 5,
                wageToRevenueRatio: 0.55,
                embargoActive: true,
                reason: 'Tesorería en descubierto',
            },
        },
    };

    state = gameReducer(state, {
        type: 'ADD_OFFER',
        payload: {
            id: 'ffp_lifter_sale',
            playerId: starToSell.id,
            offeringTeamId: buyer.id,
            offerValue: 10_000_000,
            message: 'Oferta salvadora',
        },
    })!;

    const balanceBeforeSale = state.finances.balance;
    state = gameReducer(state, {
        type: 'ACCEPT_OFFER',
        payload: { offerId: 'ffp_lifter_sale' },
    })!;

    assert.ok(state.finances.balance > 5_000_000, 'Player sale restores positive balance');
    assert.equal(state.finances.ffp?.status, 'compliant', 'Restoring solvency via sale lifts FFP status immediately');
    assert.equal(state.finances.ffp?.embargoActive, false, 'Transfer embargo lifted immediately once solvent');

    const latestLedger = state.finances.ledger![0];
    assert.equal(latestLedger.category, 'transfer_out', 'Sale logged to audited ledger');
    assert.equal(latestLedger.amount, state.finances.balance - balanceBeforeSale);
    assert.equal(latestLedger.balanceAfter, state.finances.balance);

    // Stadium upgrade & loan actions also write audited entries cleanly and cap length at MAX_LEDGER_ENTRIES
    const expectedUpgradeCost = getFacilityUpgradeCost(state.stadium.facilityLevel + 1, state.team.tier, state.team.leagueId);
    state = gameReducer(state, {
        type: 'UPGRADE_FACILITY',
        payload: { cost: expectedUpgradeCost },
    })!;
    assert.equal(state.finances.ledger![0].category, 'stadium', 'VIP stadium upgrade logged to ledger');
    assert.equal(state.finances.ledger![0].amount, -expectedUpgradeCost);

    let bigLedger = state.finances.ledger;
    for (let i = 0; i < 60; i++) {
        bigLedger = appendLedgerEntry(bigLedger, {
            id: `led_cap_${i}`,
            week: i,
            date: '01/01/2026',
            category: 'weekly_close',
            label: `Cierre #${i}`,
            amount: 10_000,
            balanceAfter: 10_000,
        });
    }
    assert.equal(bigLedger.length, MAX_LEDGER_ENTRIES, `Ledger stays bounded at ${MAX_LEDGER_ENTRIES} entries`);
});
