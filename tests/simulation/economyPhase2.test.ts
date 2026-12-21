import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { CupCompetition, GameState, LeagueId, Match } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { gameReducer } from '../../state/reducer';
import {
    generateInitialFreeAgents,
    MAX_FREE_AGENTS_POOL,
    processSeasonContractExpirations,
} from '../../services/freeAgentsService';
import { calculateCupProgressRewards } from '../../services/cupPrizes';
import {
    calculateFinancialBreakdown,
    calculateMatchdayRevenue,
    computeStadiumMaintenance,
} from '../../services/economy';
import { createMockPlayer, createMockTeam } from '../helpers/testMocks';
import { isTransferWindowOpen } from '../../utils';

test('Phase 2 Economy — Initial Free Agents & Season Contract Expiration (Bosman Rule + Safety Floor)', () => {
    const initialPool = generateInitialFreeAgents(LeagueId.LIGA_ARGENTINA, 'Top', 18);
    assert.equal(initialPool.length, 18, 'Generates requested initial free agent count');
    assert.ok(initialPool.every(p => p.contractYears === 0), 'Every free agent has 0 contractYears');
    assert.ok(initialPool.every(p => p.value > 0), 'Every free agent preserves intrinsic valuation for wage negotiation while transfer fee is €0');

    // User squad with 16 players: 1 expires (leaves 15 >= 14), 1 enters final year (contractYears = 1)
    const userTeam = createMockTeam(901, 'Club Prueba FC', LeagueId.LIGA_ARGENTINA, 76);
    userTeam.squad.push(createMockPlayer(90116, 'CEN', 77));
    userTeam.squad[1].contractYears = 0; // expires now -> freeAgents
    userTeam.squad[2].contractYears = 1; // alert for last year

    // Small 15-player AI club -> safety floor (18 for AI) prevents releasing any expiring AI player
    const smallAi = createMockTeam(902, 'Small AI', LeagueId.LIGA_ARGENTINA, 72);
    smallAi.squad[0].contractYears = 0;

    // Large 20-player AI club -> can release expiring players down to floor 18
    const largeAi = createMockTeam(903, 'Large AI', LeagueId.LIGA_ARGENTINA, 74);
    for (let i = 16; i <= 20; i++) {
        largeAi.squad.push(createMockPlayer(90300 + i, 'DEF', 74));
    }
    largeAi.squad[18].contractYears = 0;
    largeAi.squad[18].age = 35;
    largeAi.squad[19].contractYears = 0;
    largeAi.squad[19].age = 35;

    const result = processSeasonContractExpirations({
        allTeams: [userTeam, smallAi, largeAi],
        userTeamId: userTeam.id,
        userReserve: [],
        existingFreeAgents: initialPool,
        userLeagueId: LeagueId.LIGA_ARGENTINA,
        userTier: 'Top',
    });

    const updatedUser = result.updatedTeams.find(t => t.id === userTeam.id)!;
    const updatedSmallAi = result.updatedTeams.find(t => t.id === smallAi.id)!;
    const updatedLargeAi = result.updatedTeams.find(t => t.id === largeAi.id)!;

    assert.equal(result.expiredUserPlayers.length, 1, 'One expired user player released');
    assert.equal(result.expiredUserPlayers[0].id, userTeam.squad[1].id);
    assert.equal(updatedUser.squad.length, 15, 'User squad decreased by 1 after Bosman exit');
    assert.equal(result.expiringNextYearUserPlayers.length, 1, 'Detects player with 1 contract year left');
    assert.equal(result.expiringNextYearUserPlayers[0].id, userTeam.squad[2].id);

    assert.equal(updatedSmallAi.squad.length, 15, 'AI squad below floor retains its own players');
    assert.ok((updatedSmallAi.squad[0].contractYears || 0) >= 1, 'Retained floor player gets renewed contract');
    assert.equal(updatedLargeAi.squad.length, 18, 'Large AI club releases surplus down to minimum 18-player floor');

    assert.ok(result.updatedFreeAgents.length <= MAX_FREE_AGENTS_POOL, 'Free agent pool capped at MAX_FREE_AGENTS_POOL');
    assert.ok(
        result.updatedFreeAgents.some(p => p.id === userTeam.squad[1].id && p.contractYears === 0),
        'Expired user player appears in freeAgents with 0 contractYears (€0 transfer fee)'
    );
});

test('Phase 2 Economy — Contract Renewal Negotiation & €0 Free Agent Signing Outside Transfer Window', () => {
    const club = TEAMS.find(t => t.id === 701) || TEAMS[0];
    let state = initializeGame({ selectedTeam: club, playerProfile: { name: 'Director Deportivo', gameMode: 'REALISTIC' } });

    assert.ok((state.freeAgents?.length || 0) > 0, 'initializeGame seeds initial freeAgents pool');

    const targetRenewal = { ...state.team.squad[0], contractYears: 1 };
    const slimSquad = [targetRenewal, ...state.team.squad.slice(1, 20)];
    const currentWages = slimSquad.reduce((s, p) => s + p.wage, 0);

    // Pick a closed transfer window week to verify Free Agents are signable anytime
    let closedWeek = 12;
    for (let w = 10; w <= 30; w++) {
        if (!isTransferWindowOpen(w)) {
            closedWeek = w;
            break;
        }
    }

    state = {
        ...state,
        currentWeek: closedWeek,
        team: { ...state.team, squad: slimSquad },
        finances: {
            ...state.finances,
            balance: 15_000_000,
            transferBudget: 5_000_000,
            wageBudget: currentWages + 80_000,
            weeklyWages: currentWages,
        },
    };

    const newWage = targetRenewal.wage + 12_000;
    const renewalBonus = 250_000;
    const balanceBeforeRenew = state.finances.balance;

    state = gameReducer(state, {
        type: 'RENEW_PLAYER_CONTRACT',
        payload: {
            playerId: targetRenewal.id,
            contractYearsBonus: 3,
            newWage,
            role: 'Key',
            renewalBonus,
        },
    })!;

    const renewedPlayer = state.team.squad.find(p => p.id === targetRenewal.id)!;
    assert.equal(renewedPlayer.contractYears, 4, 'Contract extended by 3 years');
    assert.equal(renewedPlayer.wage, newWage, 'Negotiated salary applied');
    assert.equal(renewedPlayer.preferredRole, 'Key', 'Negotiated squad role applied');
    assert.equal(state.finances.balance, balanceBeforeRenew - renewalBonus, 'Renewal bonus deducted from balance');
    assert.equal(
        state.finances.weeklyWages,
        state.team.squad.reduce((s, p) => s + p.wage, 0),
        'weeklyWages recalculated after renewal'
    );

    // Reject renewal exceeding wageBudget in REALISTIC mode
    const excessiveWage = newWage + 500_000;
    const stateRejected = gameReducer(state, {
        type: 'RENEW_PLAYER_CONTRACT',
        payload: {
            playerId: targetRenewal.id,
            contractYearsBonus: 1,
            newWage: excessiveWage,
            renewalBonus: 0,
        },
    })!;
    assert.equal(
        stateRejected.team.squad.find(p => p.id === targetRenewal.id)!.wage,
        newWage,
        'Renewal exceeding wageBudget is blocked in REALISTIC mode'
    );

    // Sign a Free Agent while regular transfer window is CLOSED (fee €0)
    const freeAgent = state.freeAgents![0];
    const freeAgentCountBefore = state.freeAgents!.length;
    const squadCountBefore = state.team.squad.length;
    const balanceBeforeFA = state.finances.balance;
    const faWage = Math.min(freeAgent.wage || 8_000, 15_000);
    const faBonus = 100_000;

    state = gameReducer(state, {
        type: 'SIGN_PLAYER',
        payload: {
            player: freeAgent,
            fee: 0,
            wage: faWage,
            contractYears: 2,
            role: 'Rotation',
            signingBonus: faBonus,
        },
    })!;

    assert.equal(state.team.squad.length, squadCountBefore + 1, 'Free agent joins user squad outside transfer window');
    assert.equal(state.freeAgents!.length, freeAgentCountBefore - 1, 'Signed free agent removed from freeAgents pool');
    assert.ok(!state.freeAgents!.some(p => p.id === freeAgent.id));
    assert.equal(state.finances.balance, balanceBeforeFA - faBonus, 'Only signing bonus deducted on €0 free transfer');
    assert.ok(state.newsFeed.some(n => n.headline.includes('FICHAJE LIBRE')), 'Free transfer news generated');
});

test('Phase 2 Economy — Round-by-Round Cup Prizes (Group Merit + Knockout Advancement + Champion)', () => {
    const club = TEAMS.find(t => t.id === 701) || TEAMS[0];
    let state = initializeGame({ selectedTeam: club, playerProfile: { name: 'Copa Fin', gameMode: 'REALISTIC' } });

    const libGroupMatch: Match = {
        id: 'lib_g1',
        week: state.currentWeek,
        homeTeamId: club.id,
        awayTeamId: 702,
        competition: 'Copa_Libertadores',
        result: {
            homeScore: 2,
            awayScore: 0,
            events: [],
        },
    };

    const prevLib: CupCompetition = {
        id: 'copa_lib_prev',
        name: 'Copa Libertadores',
        type: 'groups',
        phase: 'groups',
        currentRoundIndex: 0,
        rounds: [],
    };
    const nextLibFinal: CupCompetition = {
        ...prevLib,
        phase: 'knockout',
        winnerId: club.id,
        rounds: [
            {
                name: 'Final',
                fixtures: [{ ...libGroupMatch, id: 'lib_final', result: undefined }],
                completed: true,
            },
        ],
    };

    const prevCups: GameState['cups'] = {
        ...state.cups,
        copaLibertadores: prevLib,
    };
    const nextCups: GameState['cups'] = {
        ...state.cups,
        copaLibertadores: nextLibFinal,
    };

    const award = calculateCupProgressRewards(prevCups, nextCups, [libGroupMatch], state.allTeams, club.id);
    // Libertadores group win ($330k) + Final advancement ($7M) + Champion ($16M) = $23,330,000
    assert.equal(award.totalPrizeMoney, 330_000 + 7_000_000 + 16_000_000, 'Computes exact Libertadores win + final + title payout');
    assert.equal(award.entries.length, 3, 'Lists 3 distinct cup prize entries');

    // Verify reducer credits cupPrizeMoney directly into finances.balance and breakdown
    const balanceBeforeCup = state.finances.balance;
    state = gameReducer(state, {
        type: 'ADVANCE_WEEK_SUCCESS',
        payload: {
            newsItems: [],
            newSchedule: state.schedule,
            newLeagueTables: state.leagueTables,
            newAllTeams: state.allTeams,
            newConfidence: state.boardConfidence,
            newOffers: state.incomingOffers,
            cupPrizeMoney: 1_250_000,
            cupPrizeNotes: ['Copa Libertadores: Clasificación a Octavos de Final (+€1,250,000)'],
        },
    })!;

    assert.equal(state.finances.breakdown?.prizeMoneyRevenue, 1_250_000, 'Weekly prize money breakdown reflects cup prize');
    assert.ok(state.finances.balance > balanceBeforeCup + 500_000, 'Cup prize credited to treasury balance');
    assert.ok(state.newsFeed.some(n => n.headline.includes('Premio Económico de Copa')), 'Cup prize news added to inbox');
});

test('Phase 2 Economy — Stadium Timed Construction, Elastic Attendance & Regional Maintenance', () => {
    const club = TEAMS.find(t => t.id === 701) || TEAMS[0];
    let state = initializeGame({ selectedTeam: club, playerProfile: { name: 'Arquitecto Club', gameMode: 'REALISTIC' } });

    state = {
        ...state,
        stadium: {
            ...state.stadium,
            capacity: 20_000,
            expansionCapacity: 25_000,
            facilityLevel: 1,
        },
        finances: {
            ...state.finances,
            balance: 40_000_000,
        },
    };
    const initialCap = state.stadium.capacity;
    const targetCap = state.stadium.expansionCapacity || (initialCap + 5000);
    const initialFacility = state.stadium.facilityLevel;

    // Start 10-week stadium expansion and 6-week VIP upgrade
    state = gameReducer(state, { type: 'EXPAND_STADIUM' })!;
    assert.equal(state.stadium.constructionWeeksRemaining, 10, 'Stadium expansion starts at 10 weeks');
    assert.equal(state.stadium.pendingExpansionCapacity, targetCap, 'Pending stadium expansion capacity queued');
    assert.equal(state.stadium.capacity, initialCap, 'Capacity stays unchanged during construction');

    state = gameReducer(state, { type: 'UPGRADE_FACILITY', payload: { cost: 2_500_000 } })!;
    assert.equal(state.stadium.facilityConstructionWeeks, 6, 'VIP upgrade starts at 6 weeks');
    assert.equal(state.stadium.pendingFacilityLevel, initialFacility + 1, 'Pending facility level queued');
    assert.equal(state.stadium.facilityLevel, initialFacility, 'Facility level stays unchanged during construction');

    // Simulate 6 full weeks (weekend + midweek turns = 12 advances) -> VIP completes first while expansion keeps ticking
    for (let i = 0; i < 12; i++) {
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
    }
    assert.equal(state.stadium.facilityConstructionWeeks || 0, 0, 'VIP upgrade finishes after 6 weeks');
    assert.equal(state.stadium.facilityLevel, initialFacility + 1, 'Facility level incremented upon completion');
    assert.equal(state.stadium.constructionWeeksRemaining, 4, 'Stadium expansion has 4 weeks remaining');

    // Simulate 4 more full weeks (8 advances) -> stadium expansion completes and updates capacity & maintenance
    for (let i = 0; i < 8; i++) {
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
    }
    assert.equal(state.stadium.constructionWeeksRemaining || 0, 0, 'Stadium expansion completes after 10 weeks');
    assert.equal(state.stadium.capacity, targetCap, 'Capacity expands to queued expansion target on completion');
    assert.equal(
        state.stadium.maintenanceCost,
        computeStadiumMaintenance(state.stadium.capacity, state.team.leagueId, state.stadium.facilityLevel),
        'Maintenance scales proportionally with capacity, region, and facility level'
    );

    // Elastic attendance + South America vs Premier League maintenance check
    const highMemberRevenue = calculateMatchdayRevenue(state.stadium, 1, false, 'standard', undefined, 323_000);
    const lowMemberRevenue = calculateMatchdayRevenue(state.stadium, 1, false, 'standard', undefined, 5_000);
    assert.ok(highMemberRevenue > lowMemberRevenue, 'Higher active membership base lifts matchday elasticity and gate revenue');

    const argMaint = computeStadiumMaintenance(50_000, LeagueId.LIGA_ARGENTINA, 3);
    const engMaint = computeStadiumMaintenance(50_000, LeagueId.PREMIER_LEAGUE, 3);
    assert.ok(argMaint < engMaint, 'South American stadium maintenance reflects regional economic scale');

    // Verify financial breakdown includes cupPrizeMoney accurately
    const bd = calculateFinancialBreakdown(
        state.team,
        state.stadium,
        state.sponsors,
        1,
        { bought: 0, sold: 0 },
        false,
        state.team.leagueId,
        'standard',
        state.finances.activeLoans || [],
        state.finances.clubDirectives,
        state.scouts,
        undefined,
        state.membership,
        state.finances.membershipPolicy || 'standard',
        { cupPrizeMoney: 500_000, activeMembers: 300_000 }
    );
    assert.equal(bd.prizeMoneyRevenue, 500_000, 'Financial breakdown integrates cupPrizeMoney');
});
