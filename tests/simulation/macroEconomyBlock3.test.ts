import test from 'node:test';
import assert from 'node:assert/strict';
import { LeagueId, Stadium, Team } from '../../types';
import {
    applyDynastyWageInflation,
    computeClubNetWorth,
    getMaxStadiumCapacity,
    getNextStadiumExpansionCapacity,
    getStadiumExpansionCost,
    getTransferSaleTaxRate,
} from '../../services/economy';
import {
    applyMembershipEventBoost,
    generateClubMembership,
    processWeeklyMembershipUpdate,
} from '../../services/membership';
import { TEAMS } from '../../constants';

test('BLOQUE 3: computeClubNetWorth computes real patrimonio (cash + squad + stadium - debt)', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const stadium: Stadium = {
        name: 'La Bombonera',
        capacity: 54_000,
        ticketPrice: 30,
        maintenanceCost: 80_000,
        expansionCost: 25_000_000,
        expansionCapacity: 64_800,
        facilityLevel: 4,
    };

    const netWorth = computeClubNetWorth({
        balance: 400_000_000,
        team: boca,
        stadium,
        activeLoans: [{ id: 'l1', name: 'Loan', principal: 10_000_000, remainingAmount: 10_000_000, weeklyPayment: 500_000, remainingWeeks: 20, interestRate: 0.05 }],
    });

    assert.ok(netWorth > 400_000_000, `Net worth (${netWorth}) must reflect cash + squad + stadium minus debt instead of €10M`);
});

test('BLOQUE 3: Socios S-curve saturates realistically below 430k worldwide', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    let membership = generateClubMembership(boca);
    assert.equal(membership.activeMembers, 323_000);

    for (let w = 0; w < 120; w++) {
        membership = processWeeklyMembershipUpdate({
            membership,
            fanApprovalRating: 98,
            leaguePosition: 1,
            totalTeamsInLeague: 30,
            stadiumCapacity: 88_000,
            facilityLevel: 5,
            matchOutcome: 'win',
            wasDerby: w % 15 === 0,
        }).updatedMembership;
    }

    for (let t = 0; t < 10; t++) {
        membership = applyMembershipEventBoost(membership, 'CONTINENTAL_WIN', 'Libertadores').updatedMembership;
    }

    assert.ok(
        membership.activeMembers <= 430_000,
        `Active members (${membership.activeMembers}) must stay <= 430,000 demographic ceiling`
    );
    assert.ok(
        membership.activeMembers > 350_000,
        `Successful club should still grow above initial 323k (${membership.activeMembers})`
    );
});

test('BLOQUE 3: Global 120k stadium cap and exponential tranche expansion costs', () => {
    assert.equal(getMaxStadiumCapacity(LeagueId.LIGA_ARGENTINA), 120_000);
    assert.equal(getMaxStadiumCapacity(LeagueId.PREMIER_LEAGUE), 120_000);

    const nextArg = getNextStadiumExpansionCapacity(80_000, LeagueId.LIGA_ARGENTINA);
    assert.ok(nextArg > 80_000 && nextArg <= 120_000, `Next expansion from 80k must advance toward 120k cap, got ${nextArg}`);

    const cost50k = getStadiumExpansionCost(50_000, 'Top', LeagueId.LIGA_ARGENTINA);
    const cost82k = getStadiumExpansionCost(82_000, 'Top', LeagueId.LIGA_ARGENTINA);
    assert.ok(
        cost82k > cost50k * 2,
        `Mega-stadium expansion at 82k (${cost82k}) must scale steeply vs 50k (${cost50k})`
    );
});

test('BLOQUE 3: Transfer sale tax (15%-22%) and dynasty wage inflation', () => {
    const taxNormal = getTransferSaleTaxRate(LeagueId.LIGA_ARGENTINA, 2_000_000);
    const taxMega = getTransferSaleTaxRate(LeagueId.PREMIER_LEAGUE, 50_000_000);
    assert.ok(taxNormal >= 0.15 && taxNormal <= 0.22, `Expected 15%-22% tax, got ${taxNormal}`);
    assert.ok(taxMega >= 0.15 && taxMega <= 0.22, `Expected 15%-22% mega tax, got ${taxMega}`);
    assert.ok(taxMega > taxNormal);

    const boca = { ...TEAMS.find(t => t.id === 701)! };
    boca.trophyCabinet = [
        { id: '1', name: 'Copa Libertadores', season: 2026, type: 'cup' },
        { id: '2', name: 'Torneo Apertura', season: 2026, type: 'league' },
        { id: '3', name: 'Copa Argentina', season: 2027, type: 'cup' },
        { id: '4', name: 'Torneo Clausura', season: 2027, type: 'league' },
        { id: '5', name: 'Copa Libertadores', season: 2028, type: 'cup' },
        { id: '6', name: 'Recopa Sudamericana', season: 2029, type: 'cup' },
    ];
    const baseTotalWages = boca.squad.reduce((s, p) => s + p.wage, 0);
    const { updatedTeam, inflationPct } = applyDynastyWageInflation(boca as Team, 350_000_000, LeagueId.LIGA_ARGENTINA);
    const inflatedWages = updatedTeam.squad.reduce((s, p) => s + p.wage, 0);

    assert.ok(inflationPct > 0.08, `Expected significant dynasty wage inflation, got ${inflationPct}`);
    assert.ok(inflatedWages > baseTotalWages, 'Total wages must increase under mega-surplus + dynasty');
});
