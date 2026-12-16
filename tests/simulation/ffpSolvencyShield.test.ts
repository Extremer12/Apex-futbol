import test from 'node:test';
import assert from 'node:assert/strict';
import { LeagueId } from '../../types';
import { evaluateFinancialFairPlay } from '../../services/economy/bankingAndFfp';

test('FFP SOLVENCY (1): High-cash debt-free club at 97% wage ratio caps at embargo and never triggers express ultimatum', () => {
    let ffpState = undefined as ReturnType<typeof evaluateFinancialFairPlay>['ffp'] | undefined;
    let lastDelta = 0;

    for (let week = 1; week <= 10; week++) {
        const res = evaluateFinancialFairPlay({
            balance: 684_900_000,
            committedWages: 9_000_000,
            weeklyRecurringRevenue: 9_270_000,
            totalDebt: 0,
            leagueId: LeagueId.PREMIER_LEAGUE,
            previousFfp: ffpState,
            gameMode: 'REALISTIC',
            advanceWeekStreak: true,
            transferWindowOpen: false,
        });
        ffpState = res.ffp;
        lastDelta = res.boardConfidenceDelta;
    }

    assert.equal(ffpState?.status, 'embargo', 'Cash-backed club must cap at embargo, not ultimatum');
    assert.equal(ffpState?.embargoActive, true);
    assert.equal(lastDelta, -2, 'Moderate board wear only while cash shield holds');
});

test('FFP SOLVENCY (2): Wage ultimatum freezes countdown and penalty while transfer window is closed', () => {
    const resFrozen = evaluateFinancialFairPlay({
        balance: 2_000_000, // Not enough cash to shield €4M/wk excess
        committedWages: 9_000_000,
        weeklyRecurringRevenue: 9_270_000,
        totalDebt: 0,
        leagueId: LeagueId.PREMIER_LEAGUE,
        previousFfp: {
            status: 'ultimatum',
            consecutiveViolationWeeks: 8,
            wageToRevenueRatio: 0.97,
            reason: 'Masa salarial en 97%',
            embargoActive: true,
            ultimatumWeeksLeft: 3,
        },
        gameMode: 'REALISTIC',
        advanceWeekStreak: true,
        transferWindowOpen: false,
    });

    assert.equal(resFrozen.ffp.status, 'ultimatum');
    assert.equal(resFrozen.ffp.ultimatumWeeksLeft, 3, 'Must NOT decrement ultimatum weeks when window is closed');
    assert.equal(resFrozen.boardConfidenceDelta, 0, 'Must NOT collapse confidence when president cannot sell players');

    const resOpen = evaluateFinancialFairPlay({
        balance: 2_000_000,
        committedWages: 9_000_000,
        weeklyRecurringRevenue: 9_270_000,
        totalDebt: 0,
        leagueId: LeagueId.PREMIER_LEAGUE,
        previousFfp: resFrozen.ffp,
        gameMode: 'REALISTIC',
        advanceWeekStreak: true,
        transferWindowOpen: true,
    });

    assert.equal(resOpen.ffp.ultimatumWeeksLeft, 2, 'Must decrement ultimatum weeks once transfer window opens');
    assert.equal(resOpen.boardConfidenceDelta, -12);
});
