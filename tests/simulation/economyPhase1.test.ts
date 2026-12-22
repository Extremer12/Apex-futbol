import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { gameReducer } from '../../state/reducer';
import {
    calculateFinancialBreakdown,
    evaluateSponsorshipClauses,
    getAvailableLoans,
    getCreditLimit,
    getNetWeeklyIncome,
    getTransferRetentionRate,
    getTransferSaleTaxRate,
} from '../../services/economy';
import { generateYouthPlayer } from '../../services/simulation';
import { calculateIntrinsicPlayerValue } from '../../services/marketValuation';
import {
    generateRegenPlayer,
    processPlayerAgingAndProgression,
    simulateAITransferWindow,
} from '../../services/squadProgressionService';
import { eventEngine } from '../../services/eventEngine';
import { SPONSOR_REFRESH_COOLDOWN_WEEKS } from '../../state/reducers/economyReducer';
import { createMockPlayer, createMockTeam } from '../helpers/testMocks';

test('Phase 1 Economy — Single honest treasury: SET_BUDGET_ALLOCATION & REALLOCATE_BUDGET never mint free cash', () => {
    const club = TEAMS.find(t => t.id === 701) || TEAMS[0];
    let state = initializeGame({ selectedTeam: club, playerProfile: { name: 'Auditor Fin', gameMode: 'REALISTIC' } });

    const initialBalance = state.finances.balance;
    const initialTransfer = state.finances.transferBudget;
    const initialWageCap = state.finances.wageBudget!;
    const committedWages = state.team.squad.reduce((s, p) => s + p.wage, 0);
    const initialPool = initialTransfer + (initialWageCap * 52);

    assert.ok(initialWageCap >= committedWages, 'Initial wage cap covers existing squad wages');
    assert.ok(initialTransfer <= initialBalance, 'Initial transfer cap cannot exceed club cash');

    // Shift 2M from transfers into weekly wage cap -> balance untouched, pool conserved
    const shiftToWages = Math.min(2_000_000, initialTransfer);
    const targetWage = initialWageCap + Math.floor(shiftToWages / 52);
    state = gameReducer(state, {
        type: 'SET_BUDGET_ALLOCATION',
        payload: { transferBudget: initialTransfer - shiftToWages, wageBudget: targetWage }
    })!;

    assert.equal(state.finances.balance, initialBalance, 'balance must never change on budget allocation');
    assert.ok((state.finances.wageBudget || 0) >= initialWageCap, 'wageBudget increased');
    const newPool = state.finances.transferBudget + ((state.finances.wageBudget || 0) * 52);
    assert.ok(Math.abs(newPool - initialPool) <= 52, 'Zero-sum pool conserved between transferBudget and wageBudget');

    // Attempt to set wageBudget below committed squad wages -> clamped safely at committedWages
    state = gameReducer(state, {
        type: 'SET_BUDGET_ALLOCATION',
        payload: { transferBudget: 999_999_999, wageBudget: 100 }
    })!;
    assert.equal(state.finances.wageBudget, committedWages, 'Cannot reduce wageBudget below committed squad salaries');
    assert.equal(state.finances.balance, initialBalance, 'Tampered SET_BUDGET_ALLOCATION payload still leaves balance untouched');

    // Legacy REALLOCATE_BUDGET must also preserve balance
    state = gameReducer(state, {
        type: 'REALLOCATE_BUDGET',
        payload: { amount: 500_000, direction: 'to_balance' }
    })!;
    assert.equal(state.finances.balance, initialBalance, 'REALLOCATE_BUDGET can never mint cash into balance');
});

test('Phase 1 Economy — Sales retention by solvency and hard transfer/wage caps on SIGN_PLAYER', () => {
    const club = TEAMS.find(t => t.id === 701) || TEAMS[0];
    let state = initializeGame({ selectedTeam: club, playerProfile: { name: 'Auditor Mercado', gameMode: 'REALISTIC' } });

    // Slim squad slightly so registration has room
    const buyerClub = state.allTeams.find(t => t.id !== state.team.id)!;
    const starForSale = { ...state.team.squad[0] };
    state = {
        ...state,
        team: { ...state.team, squad: state.team.squad.slice(0, 22) },
        finances: {
            ...state.finances,
            balance: -1_000_000, // C rating deficit
            transferBudget: 1_000_000,
            wageBudget: state.team.squad.slice(0, 22).reduce((s, p) => s + p.wage, 0) + 10_000,
        }
    };

    const saleFee = 10_000_000;
    state = gameReducer(state, {
        type: 'ADD_OFFER',
        payload: {
            id: 'offer_audit_sale',
            playerId: starForSale.id,
            offeringTeamId: buyerClub.id,
            offerValue: saleFee,
            message: 'Oferta auditoría'
        }
    })!;
    state = gameReducer(state, { type: 'ACCEPT_OFFER', payload: { offerId: 'offer_audit_sale' } })!;

    const netProceeds = Math.round(saleFee * (1 - getTransferSaleTaxRate(state.team.leagueId, saleFee)));
    const cRetention = getTransferRetentionRate('C'); // 0.30
    assert.equal(state.finances.balance, -1_000_000 + netProceeds, 'Balance receives net sale proceeds once');
    assert.equal(
        state.finances.transferBudget,
        1_000_000 + Math.round(netProceeds * cRetention),
        'Transfer budget receives only solvency-adjusted retention percentage (C = 30%)'
    );

    // SIGN_PLAYER blocked if fee exceeds transferBudget or wage exceeds wageBudget
    const expensiveTarget = { ...createMockPlayer(888001, 'DEL', 84), value: 5_000_000 };
    state = {
        ...state,
        allTeams: state.allTeams.map(t => t.id === buyerClub.id ? { ...t, squad: [...t.squad, expensiveTarget] } : t),
        finances: { ...state.finances, balance: 50_000_000, transferBudget: 2_000_000 }
    };

    const countBefore = state.team.squad.length;
    // Exceeds transferBudget (5M > 2M)
    state = gameReducer(state, {
        type: 'SIGN_PLAYER',
        payload: { player: expensiveTarget, fee: 5_000_000, wage: 5_000, contractYears: 3, role: 'FirstTeam', signingBonus: 0 }
    })!;
    assert.equal(state.team.squad.length, countBefore, 'SIGN_PLAYER must block fee exceeding transferBudget in REALISTIC mode');

    // Within transferBudget (1M <= 2M), but exceeds remaining wageBudget headroom
    state = gameReducer(state, {
        type: 'SIGN_PLAYER',
        payload: { player: expensiveTarget, fee: 1_000_000, wage: 200_000, contractYears: 3, role: 'FirstTeam', signingBonus: 0 }
    })!;
    assert.equal(state.team.squad.length, countBefore, 'SIGN_PLAYER must block wage exceeding wageBudget in REALISTIC mode');

    // Within both caps -> succeeds cleanly
    state = gameReducer(state, {
        type: 'SIGN_PLAYER',
        payload: { player: expensiveTarget, fee: 1_000_000, wage: 5_000, contractYears: 3, role: 'FirstTeam', signingBonus: 0 }
    })!;
    assert.equal(state.team.squad.length, countBefore + 1, 'SIGN_PLAYER succeeds within both transferBudget and wageBudget');
});

test('Phase 1 Economy — Banking guardrails: unique loan IDs, no stacking, credit limit & grade-based rates', () => {
    const team = TEAMS.find(t => t.id === 1) || TEAMS[0]; // Top Euro club
    let state = initializeGame({ selectedTeam: team, playerProfile: { name: 'Auditor Banca' } });

    const aaaLoans = getAvailableLoans(state.team, state.team.leagueId, 'AAA');
    const cLoans = getAvailableLoans(state.team, state.team.leagueId, 'C');
    assert.ok(aaaLoans[0].interestRate < cLoans[0].interestRate, 'AAA credit score gets cheaper interest rates than C');

    const microLoan = aaaLoans.find(l => l.lineId === 'loan_micro')!;
    const balanceBefore = state.finances.balance;

    // Take micro loan once -> succeeds with unique instance ID
    state = gameReducer(state, { type: 'TAKE_LOAN', payload: { loan: microLoan } })!;
    assert.equal(state.finances.activeLoans?.length, 1);
    assert.equal(state.finances.balance, balanceBefore + microLoan.principal);
    const takenId = state.finances.activeLoans![0].id;
    assert.notEqual(takenId, 'loan_micro', 'Taken loan instance uses unique ID');

    // Taking same credit line twice is blocked
    state = gameReducer(state, { type: 'TAKE_LOAN', payload: { loan: microLoan } })!;
    assert.equal(state.finances.activeLoans?.length, 1, 'Cannot stack multiple active loans on the same line');

    // Structural loan exceeding C credit limit is blocked
    const cLimit = getCreditLimit(state.team, state.team.leagueId, 'C');
    const structuralC = cLoans.find(l => l.lineId === 'loan_structural')!;
    assert.ok(structuralC.remainingAmount > cLimit, 'Structural loan alone exceeds C-grade borrowing limit');
    const cState = { ...state, finances: { ...state.finances, balance: -1_000_000 } };
    const afterC = gameReducer(cState, { type: 'TAKE_LOAN', payload: { loan: structuralC } })!;
    assert.equal(afterC.finances.activeLoans?.length, 1, 'Credit limit blocks excessive borrowing during crisis');

    // Repaying unique loan ID removes only that loan and deducts exact remainingAmount
    const preRepayBal = state.finances.balance;
    state = gameReducer(state, { type: 'REPAY_LOAN', payload: { loanId: takenId } })!;
    assert.equal(state.finances.activeLoans?.length, 0);
    assert.equal(state.finances.balance, preRepayBal - microLoan.remainingAmount);
});

test('Phase 1 Economy — Normalized EUR integer values in youth, regens, aging and AI transfers', () => {
    const argYouth = generateYouthPlayer('Top', 5, 'ARG', LeagueId.LIGA_ARGENTINA);
    const engYouth = generateYouthPlayer('Top', 5, 'ENG', LeagueId.PREMIER_LEAGUE);
    assert.ok(argYouth.value >= 150_000, `South American youth value must be >= 150k EUR, got ${argYouth.value}`);
    const sameProfile = { rating: 68, potential: 84, age: 17, position: 'CEN' as const, contractYears: 3, value: 500_000 };
    const argScaled = calculateIntrinsicPlayerValue(sameProfile, { leagueId: LeagueId.LIGA_ARGENTINA, teamTier: 'Top', contractYears: 3 });
    const engScaled = calculateIntrinsicPlayerValue(sameProfile, { leagueId: LeagueId.PREMIER_LEAGUE, teamTier: 'Top', contractYears: 3 });
    assert.ok(engScaled > argScaled * 1.5, 'European youth market value scales above South America for identical profile');

    const retired = { ...createMockPlayer(100, 'DEL', 88), age: 37, potential: 90, value: 12_000_000 };
    const regen = generateRegenPlayer(retired, 'Top', 'ESP', LeagueId.LA_LIGA);
    assert.ok(regen.value >= 150_000, `Regen value must be full EUR integer (>=150k), got ${regen.value}`);

    // Aging youngster stays normalized (never drops to compact float)
    const aged = processPlayerAgingAndProgression(argYouth);
    assert.ok(aged.updatedPlayer.value >= 150_000, `Aged youth value stayed normalized: ${aged.updatedPlayer.value}`);

    // AI transfers keep full integer budgets & values in Argentina as well as Europe
    const buyer = createMockTeam(901, 'Buyer ARG', LeagueId.LIGA_ARGENTINA, 76);
    const seller = createMockTeam(902, 'Seller ARG', LeagueId.LIGA_ARGENTINA, 74);
    buyer.budget = 4_000_000;
    seller.budget = 2_000_000;
    seller.squad[0].value = 1_200_000;
    seller.squad[0].age = 24;
    const { updatedTeams } = simulateAITransferWindow([buyer, seller], 999, 3);
    updatedTeams.forEach(t => {
        assert.ok(t.budget >= 250_000, 'AI club budget remains realistic EUR integer');
    });
});

test('Phase 1 Economy — Win bonuses, attendance override, sponsor cooldown/objectives & event persistence', () => {
    const club = TEAMS.find(t => t.id === 1) || TEAMS[0];
    let state = initializeGame({ selectedTeam: club, playerProfile: { name: 'Auditor Extras' } });

    // 1. Win bonuses only charged on victories
    const bdWin = calculateFinancialBreakdown(
        state.team, state.stadium, state.sponsors, 2,
        { bought: 0, sold: 0 }, true, state.team.leagueId,
        'standard', [], { youthInvestment: 'low', globalMarketing: false, winBonuses: 'high' },
        [], state.playerProfile?.style, state.membership, 'standard',
        { didWinMatch: true, attendanceOverride: state.stadium.capacity, isCupMatch: true }
    );
    const bdLoss = calculateFinancialBreakdown(
        state.team, state.stadium, state.sponsors, 2,
        { bought: 0, sold: 0 }, true, state.team.leagueId,
        'standard', [], { youthInvestment: 'low', globalMarketing: false, winBonuses: 'high' },
        [], state.playerProfile?.style, state.membership, 'standard',
        { didWinMatch: false, attendanceOverride: Math.floor(state.stadium.capacity * 0.5) }
    );
    assert.ok((bdWin.winBonusExpenses || 0) > 0, 'Win bonus expense is charged on wins');
    assert.equal(bdLoss.winBonusExpenses || 0, 0, 'Win bonus expense is 0 on non-wins');
    assert.ok(bdWin.matchdayRevenue > bdLoss.matchdayRevenue, 'Full attendanceOverride yields higher matchday revenue than 50%');

    // 2. Event effects persist in activeEventEffects and modify weekly breakdown
    const fxUpdates = eventEngine.applyEffects({ sponsorRevenue: -0.25, weeklyWages: 0.10 }, state);
    assert.equal(fxUpdates.finances?.activeEventEffects?.sponsorRevenuePct, -0.25);
    assert.equal(fxUpdates.finances?.activeEventEffects?.weeklyWagesPct, 0.10);

    const bdWithEvent = calculateFinancialBreakdown(
        state.team, state.stadium, state.sponsors, 2,
        { bought: 0, sold: 0 }, false, state.team.leagueId,
        'standard', [], undefined, [], state.playerProfile?.style, state.membership, 'standard',
        { activeEventEffects: fxUpdates.finances?.activeEventEffects }
    );
    assert.ok(bdWithEvent.sponsorshipRevenue < bdLoss.sponsorshipRevenue, 'Sponsor penalty persists in breakdown');
    assert.ok(bdWithEvent.wageExpenses > bdLoss.wageExpenses, 'Wage hike persists in breakdown');

    // 3. Sponsor market refresh respects cooldown & performanceCommitment penalizes missed goals
    state = gameReducer(state, { type: 'REFRESH_SPONSOR_MARKET' })!;
    const firstRefreshOffers = state.availableSponsors.map(s => s.id);
    assert.equal(state.lastSponsorMarketRefreshWeek, state.currentWeek);
    // Same week refresh blocked
    state = gameReducer(state, { type: 'REFRESH_SPONSOR_MARKET' })!;
    assert.deepEqual(state.availableSponsors.map(s => s.id), firstRefreshOffers, 'Sponsor refresh blocked inside cooldown');
    // After cooldown elapsed -> refreshes
    state = { ...state, currentWeek: state.currentWeek + SPONSOR_REFRESH_COOLDOWN_WEEKS };
    state = gameReducer(state, { type: 'REFRESH_SPONSOR_MARKET' })!;
    assert.equal(state.lastSponsorMarketRefreshWeek, state.currentWeek, 'Sponsor refresh succeeds after cooldown');

    const settlement = evaluateSponsorshipClauses(
        [{
            id: 'perf_sp',
            name: 'Nike',
            type: 'kit',
            weeklyIncome: 100_000,
            duration: 52,
            performanceCommitment: true,
            bonus: { condition: 'top4', amount: 800_000 }
        }],
        {
            playerPosition: 12,
            totalTeamsInLeague: 20,
            isSecondDivision: false,
            wasPromoted: false,
            wasRelegated: false,
            qualifiedContinental: false,
            wonAnyCup: false,
            reachedDomesticCupLateStage: false,
            endBalanceBeforeClauses: 10_000_000,
            squadAvgAge: 25,
            fanApprovalRating: 60,
            stadiumFacilityLevel: 2
        }
    );
    assert.ok(settlement.totalPenalties > 0, 'Missing objective on performanceCommitment sponsor applies financial penalty');
});
