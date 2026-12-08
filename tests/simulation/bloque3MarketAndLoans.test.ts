import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId, Player } from '../../types';
import { calculateIntrinsicPlayerValue } from '../../services/marketValuation';
import { initializeGame } from '../../services/gameFactory';
import { gameReducer } from '../../state/reducer';
import {
    processFullSeasonSquadProgression,
    replenishAIClubBudgets,
} from '../../services/squadProgressionService';
import {
    computeSuggestedLoanTerms,
    evaluateLoanProposal,
    findLoanDestinationsForPlayer,
    getUserLoanedOutPlayers,
    processSeasonLoans,
} from '../../services/loanService';
import { generateScout } from '../../services/staffService';
import { createMockPlayer } from '../helpers/testMocks';

test('Bloque 3 — Intrinsic valuation fixes lower-league veterans & scales stars across leagues', () => {
    const serieB30yo: Player = {
        ...createMockPlayer(9001, 'CEN', 80),
        age: 30,
        potential: 80,
        contractYears: 2,
    };
    const cesenaVal = calculateIntrinsicPlayerValue(serieB30yo, {
        leagueId: LeagueId.SERIE_B_ITA,
        teamTier: 'Mid',
        contractYears: 2,
    });
    assert.ok(cesenaVal >= 3_000_000 && cesenaVal <= 8_000_000, `30yo 80 OVR in Serie B must not inflate to 36M (got ${cesenaVal})`);

    const almadaArg: Player = {
        ...createMockPlayer(9002, 'CEN', 83),
        age: 25,
        potential: 88,
        contractYears: 4,
    };
    const argVal = calculateIntrinsicPlayerValue(almadaArg, {
        leagueId: LeagueId.LIGA_ARGENTINA,
        teamTier: 'Top',
        contractYears: 4,
    });
    const portoVal = calculateIntrinsicPlayerValue(almadaArg, {
        leagueId: LeagueId.PRIMEIRA_LIGA,
        teamTier: 'Top',
        contractYears: 4,
    });
    const premierVal = calculateIntrinsicPlayerValue(almadaArg, {
        leagueId: LeagueId.PREMIER_LEAGUE,
        teamTier: 'Top',
        contractYears: 4,
    });

    assert.ok(portoVal > argVal * 1.3, `Moving from ARG to Primeira Liga raises valuation (${argVal} -> ${portoVal})`);
    assert.ok(premierVal > portoVal * 1.2, `Premier valuation sits above Primeira Liga (${portoVal} -> ${premierVal})`);

    // Real catalog Cesena club starts without €30M+ generic distortion
    const cesena = TEAMS.find(t => /Cesena/i.test(t.name))!;
    const maxCesenaVal = Math.max(...cesena.squad.map(p => p.value));
    assert.ok(maxCesenaVal <= 12_000_000, `Cesena initial squad max value should stay realistic (got ${maxCesenaVal})`);
});

test('Bloque 3 — AI budget replenishment restores liquidity for drained Top clubs', () => {
    const bayern = TEAMS.find(t => t.id === 401)!;
    const drained = { ...bayern, budget: 800_000, transferBudget: 200_000 };
    const standings = new Map([[bayern.id, { position: 1, total: 18 }]]);

    const [replenished] = replenishAIClubBudgets([drained], 9999, standings);
    assert.ok(replenished.budget >= 35_000_000, `Bayern champion must replenish realistic budget (got ${replenished.budget})`);
    assert.ok(replenished.transferBudget >= 20_000_000, `Transfer budget must also recover (got ${replenished.transferBudget})`);
});

test('Bloque 3 — Complete Loan lifecycle: loan in, buy option, loan out development & season return', () => {
    const userClub = TEAMS.find(t => t.id === 1)!; // Arsenal (room below 31-player cap)
    let state = initializeGame({ selectedTeam: userClub, playerProfile: { name: 'Gestor Cesiones' } });
    state = {
        ...state,
        finances: {
            ...state.finances,
            balance: 80_000_000,
            transferBudget: 40_000_000,
            wageBudget: state.finances.weeklyWages + 500_000,
        },
    };

    // 1. Loan IN a U22 prospect from another club with optional buy clause
    const sellerClub = state.allTeams.find(t => t.id !== userClub.id && t.leagueId === LeagueId.PREMIER_LEAGUE && t.squad.length >= 18)!;
    const rawTarget = {
        ...sellerClub.squad.find(p => p.position !== 'POR')!,
        age: 20,
        rating: 74,
        potential: 84,
        wage: 20_000,
        value: 4_000_000,
    };
    state = {
        ...state,
        allTeams: state.allTeams.map(t =>
            t.id === sellerClub.id ? { ...t, squad: t.squad.map(p => (p.id === rawTarget.id ? rawTarget : p)) } : t
        ),
    };

    const terms = computeSuggestedLoanTerms(rawTarget, state.team, sellerClub);
    assert.equal(terms.isLoanEligible, true);
    const evalRes = evaluateLoanProposal(rawTarget, state.team, sellerClub, {
        loanFee: terms.recommendedLoanFee,
        wageSharePct: 50,
        optionToBuyFee: terms.recommendedOptionFee,
    });
    assert.ok(evalRes.decision === 'accepted' || evalRes.decision === 'counter');

    state = gameReducer(state, {
        type: 'LOAN_IN_PLAYER',
        payload: {
            player: rawTarget,
            loanFee: terms.recommendedLoanFee,
            wageSharePct: 50,
            optionToBuyFee: terms.recommendedOptionFee,
        },
    })!;

    const borrowed = state.team.squad.find(p => p.id === rawTarget.id);
    assert.ok(borrowed && borrowed.loan, 'Borrowed player should exist in user squad with loan metadata');
    assert.equal(borrowed.wage, 10_000, '50% wage share should halve effective wage during loan');

    // Cannot transfer-list a loaned player
    const preToggle = state;
    const afterToggle = gameReducer(preToggle, { type: 'TOGGLE_TRANSFER_LIST', payload: borrowed })!;
    assert.equal(afterToggle.team.squad.find(p => p.id === rawTarget.id)?.isTransferListed, false);

    // Exercise purchase option converts into permanent signing
    state = gameReducer(state, {
        type: 'EXERCISE_LOAN_OPTION',
        payload: { playerId: rawTarget.id },
    })!;
    const permanent = state.team.squad.find(p => p.id === rawTarget.id)!;
    assert.equal(permanent.loan, undefined, 'Loan metadata must clear after exercising option to buy');
    assert.equal(permanent.wage, 20_000, 'Full original wage restores on permanent purchase');

    // 2. Loan OUT a youth academy prospect to an AI club -> gets minutes -> evolves -> returns home at season end
    const prospect: Player = {
        ...state.youthAcademy[0],
        age: 18,
        rating: 67,
        potential: 84,
        wage: 5_000,
        loan: undefined,
    };
    state = {
        ...state,
        youthAcademy: [prospect, ...state.youthAcademy.slice(1)],
    };
    const destinations = findLoanDestinationsForPlayer(prospect, state.allTeams, state.team);
    assert.ok(destinations.length > 0, 'Should suggest suitable borrowing destinations');
    const dest = destinations[0];

    state = gameReducer(state, {
        type: 'LOAN_OUT_PLAYER',
        payload: {
            playerId: prospect.id,
            targetTeamId: dest.team.id,
            loanFee: dest.suggestedLoanFee,
            wageSharePct: dest.suggestedWageSharePct,
        },
    })!;

    const loanedTracker = getUserLoanedOutPlayers(state.allTeams, state.team.id);
    assert.equal(loanedTracker.some(x => x.player.id === prospect.id), true, 'Loaned-out tracker must show youngster at borrower');

    // Simulate strong playing season on loan at borrowing AI club before end-of-season processing
    const teamsWithLoanStats = state.allTeams.map(t =>
        t.id === dest.team.id
            ? {
                ...t,
                squad: t.squad.map(p =>
                    p.id === prospect.id
                        ? {
                            ...p,
                            stats: { goals: 9, assists: 5, minutes: 2200, appearances: 26, cleanSheets: 0, yellowCards: 2, redCards: 0 },
                        }
                        : p
                ),
            }
            : t
    );

    const prog = processFullSeasonSquadProgression(teamsWithLoanStats, state.team.id, state.youthAcademy);
    const returnedUserTeam = prog.updatedTeams.find(t => t.id === state.team.id)!;
    const returnedProspect =
        returnedUserTeam.squad.find(p => p.id === prospect.id) ||
        prog.updatedUserReserve.find(p => p.id === prospect.id);

    assert.ok(returnedProspect, 'Loaned-out player must return to parent club after 1 season');
    assert.equal(returnedProspect.loan, undefined, 'Loan badge must clear upon return');
    assert.equal(returnedProspect.wage, 5_000, 'Original parent club wage must restore upon return');
    assert.ok(returnedProspect.rating > 67, `Youngster who played 2200 mins on loan returns improved (was 67, got ${returnedProspect.rating})`);
    assert.equal(processSeasonLoans(prog.updatedTeams, state.team.id, prog.updatedUserReserve).returnedCount, 0);
});

test('Bloque 3 — Progressive scouting speed scales with hired scout efficiency', () => {
    const club = TEAMS.find(t => t.id === 1)!;
    let state = initializeGame({ selectedTeam: club, playerProfile: { name: 'Scout Audit' } });
    const scout = generateScout('Top', LeagueId.PREMIER_LEAGUE);
    state = gameReducer(state, { type: 'HIRE_SCOUT', payload: scout })!;

    const target = state.allTeams.find(t => t.id === 2)!.squad[0];
    state = gameReducer(state, { type: 'SCOUT_PLAYER', payload: { playerId: target.id } })!;

    const lvl = state.scoutedPlayerIds[target.id] || 0;
    assert.ok(lvl >= 40, `Top efficiency scout should accelerate scouting beyond base 25% (got ${lvl}%)`);
});
