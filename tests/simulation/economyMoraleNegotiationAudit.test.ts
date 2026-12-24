import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId, Player, Team } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { gameReducer } from '../../state/reducer';
import {
    MAX_CONCURRENT_COMPLEX_WORKS,
    countActiveComplexConstructions,
    getComplexPrestigeRequirement,
    getComplexUpgradeBuildWeeks,
    getComplexUpgradeCost,
    getEliteInfrastructureScale,
    getFacilityUpgradeBuildWeeks,
    getFacilityUpgradeCost,
} from '../../services/economy';
import {
    computeSellOnEffectiveOffer,
    evaluateAgentContractOffer,
    evaluateClubTransferOffer,
    evaluateIncomingCounterOfferRisk,
    getDynamicSigningBonusPresets,
} from '../../services/negotiationEngine';
import { processMonthlySquadDevelopment } from '../../services/playerProgressionEngine';
import { getPlayerReleaseClause } from '../../utils/playerUtils';

test('Economía e Infraestructura: costos élite Nv. 7-10 convergen globalmente y duran más semanas', () => {
    const baseScale = 0.20;
    assert.equal(getEliteInfrastructureScale(baseScale, 6), baseScale);
    assert.ok(getEliteInfrastructureScale(baseScale, 7) > baseScale);
    assert.ok(getEliteInfrastructureScale(baseScale, 10) > 0.80);

    const lv6Cost = getFacilityUpgradeCost(6, 'Top', LeagueId.LIGA_ARGENTINA);
    const lv7Cost = getFacilityUpgradeCost(7, 'Top', LeagueId.LIGA_ARGENTINA);
    const lv10Cost = getFacilityUpgradeCost(10, 'Top', LeagueId.LIGA_ARGENTINA);
    assert.ok(lv7Cost > lv6Cost * 1.5, `Nv7 (${lv7Cost}) debe escalar fuerte sobre Nv6 (${lv6Cost})`);
    assert.ok(lv10Cost >= 30_000_000, `Nv10 (${lv10Cost}) debe exigir inversión élite real en Sudamérica`);

    const complexLv10 = getComplexUpgradeCost('training_center', 10, 'Top', LeagueId.LIGA_ARGENTINA);
    assert.ok(complexLv10 >= 25_000_000, `Complejo Nv10 (${complexLv10}) debe costar escala global`);

    assert.equal(getFacilityUpgradeBuildWeeks(6), 9);
    assert.equal(getFacilityUpgradeBuildWeeks(7), 13);
    assert.equal(getFacilityUpgradeBuildWeeks(10), 28);
    assert.equal(getComplexUpgradeBuildWeeks(9), 22);
    assert.equal(getComplexPrestigeRequirement(8), 0);
    assert.equal(getComplexPrestigeRequirement(9), 74);
    assert.equal(getComplexPrestigeRequirement(10), 82);
    assert.equal(MAX_CONCURRENT_COMPLEX_WORKS, 1);
});

test('Economía e Infraestructura: máximo 1 complejo en obra simultánea en modo Realista', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    let state = initializeGame({ selectedTeam: boca, playerProfile: { name: 'Presidente', gameMode: 'REALISTIC' } });
    state = { ...state, finances: { ...state.finances, balance: 200_000_000 } };

    // Start training center upgrade
    state = gameReducer(state, { type: 'UPGRADE_CLUB_COMPLEX', payload: { complex: 'training_center' } })!;
    assert.equal(countActiveComplexConstructions(state.stadium, state.team.facilities!), 1);

    // Attempting a second simultaneous complex upgrade must be blocked in REALISTIC mode
    const afterSecond = gameReducer(state, { type: 'UPGRADE_CLUB_COMPLEX', payload: { complex: 'medical_center' } })!;
    assert.equal(countActiveComplexConstructions(afterSecond.stadium, afterSecond.team.facilities!), 1);
    assert.equal(afterSecond.team.facilities!.medicalCenter.constructionWeeksRemaining, undefined);
});

test('Moral y Vestuario: jugador Enojado bloquea renovación, Descontento exige prima y TALK tiene cooldown', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    let state = initializeGame({ selectedTeam: boca, playerProfile: { name: 'Presidente', gameMode: 'REALISTIC' } });
    const target = state.team.squad[0];

    const angryPlayer: Player = { ...target, morale: 'Enojado', requestedTransfer: true };
    const refused = evaluateAgentContractOffer({
        player: angryPlayer,
        wageOffer: target.wage * 3,
        contractYears: 3,
        role: 'Key',
        signingBonus: 1_000_000,
        buyingTeam: state.team,
        gameMode: 'REALISTIC',
        isRenewal: true,
    });
    assert.equal(refused.decision, 'rejected');
    assert.equal(refused.patienceRemaining, 0);

    const unhappyPlayer: Player = { ...target, morale: 'Descontento', requestedTransfer: false };
    const happyRes = evaluateAgentContractOffer({
        player: { ...target, morale: 'Feliz', requestedTransfer: false },
        wageOffer: Math.max(target.wage * 1.15, 25_000),
        contractYears: 3,
        role: 'FirstTeam',
        signingBonus: 0,
        buyingTeam: state.team,
        gameMode: 'REALISTIC',
        isRenewal: true,
    });
    const unhappyRes = evaluateAgentContractOffer({
        player: unhappyPlayer,
        wageOffer: Math.max(target.wage * 1.15, 25_000),
        contractYears: 3,
        role: 'FirstTeam',
        signingBonus: 0,
        buyingTeam: state.team,
        gameMode: 'REALISTIC',
        isRenewal: true,
    });
    assert.notEqual(unhappyRes.decision, 'accepted', 'Jugador Descontento no acepta sin prima salarial +22% y bonus');
    assert.ok(happyRes.decision === 'accepted' || happyRes.decision === 'counter');

    // TALK_TO_PLAYER enforces 6-week cooldown
    state = {
        ...state,
        currentWeek: 10,
        team: {
            ...state.team,
            squad: state.team.squad.map((p, i) => (i === 0 ? { ...p, morale: 'Enojado', requestedTransfer: true } : p)),
        },
    };
    state = gameReducer(state, { type: 'TALK_TO_PLAYER', payload: { playerId: target.id } })!;
    assert.equal(state.team.squad[0].morale, 'Descontento');
    assert.equal(state.team.squad[0].lastMoraleTalkWeek, 10);
    assert.equal(state.team.squad[0].requestedTransfer, true, 'Sigue pidiendo salir hasta recuperar protagonismo');

    // Spamming TALK in week 12 must have zero effect
    state = { ...state, currentWeek: 12 };
    state = gameReducer(state, { type: 'TALK_TO_PLAYER', payload: { playerId: target.id } })!;
    assert.equal(state.team.squad[0].morale, 'Descontento', 'Cooldown bloquea segunda charla en 2 semanas');
});

test('Moral y Vestuario: contagio interno y descuento de plusvalía futura al vender', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const happySquad = boca.squad.map((p, i) => ({
        ...p,
        morale: i < 2 ? ('Enojado' as const) : ('Feliz' as const),
        stats: { goals: 0, assists: 0, minutes: 800, appearances: 10, yellowCards: 0, redCards: 0 },
    }));
    const team: Team = { ...boca, squad: happySquad, teamMorale: 'Feliz' };
    const { updatedTeams } = processMonthlySquadDevelopment([team], team.id, 10);
    const updated = updatedTeams[0];
    const downgraded = updated.squad.filter((p, i) => i >= 2 && p.morale !== 'Feliz').length;
    assert.ok(downgraded >= 1, 'Al menos un compañero debe contagiarse de tensión interna');
    assert.notEqual(updated.teamMorale, 'Feliz', 'Moral grupal debe resentirse con 2 jugadores Enojados');

    // Sell-on deduction on outgoing transfer
    let state = initializeGame({ selectedTeam: boca, playerProfile: { name: 'Presidente', gameMode: 'REALISTIC' } });
    const buyer = state.allTeams.find(t => t.id !== state.team.id)!;
    const playerNoClause = { ...state.team.squad[0], futureSellOnPct: 0 };
    const playerWithClause = { ...state.team.squad[0], futureSellOnPct: 20 };

    const sellWith = (p: Player) => {
        const s = {
            ...state,
            team: { ...state.team, squad: [p, ...state.team.squad.slice(1)] },
            incomingOffers: [{ id: 'o1', playerId: p.id, offeringTeamId: buyer.id, offerValue: 10_000_000, message: 'Oferta' }],
        };
        return gameReducer(s, { type: 'ACCEPT_OFFER', payload: { offerId: 'o1' } })!.finances.balance;
    };
    const balNoClause = sellWith(playerNoClause);
    const balWithClause = sellWith(playerWithClause);
    assert.ok(balWithClause < balNoClause, 'Vender con 20% plusvalía futura debe descontar parte al club origen');
});

test('Negociación EA-Style: sell-on %, cláusula de rescisión, paciencia/lockout y riesgo de contraoferta', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const river = TEAMS.find(t => t.id !== 701 && t.leagueId === boca.leagueId)!;
    const youngStar: Player = {
        ...river.squad[0],
        age: 20,
        rating: 78,
        potential: 89,
        value: 8_000_000,
        contractYears: 3,
        isTransferListed: false,
    };

    // Sell-on % raises effective offer value for young players
    const eff0 = computeSellOnEffectiveOffer(youngStar, 7_000_000, 0);
    const eff20 = computeSellOnEffectiveOffer(youngStar, 7_000_000, 20);
    assert.ok(eff20 > eff0 * 1.10);

    // Paying release clause forces immediate acceptance
    const clause = getPlayerReleaseClause(youngStar);
    const clauseRes = evaluateClubTransferOffer({
        player: youngStar,
        offer: clause,
        buyingTeam: boca,
        sellingTeam: river,
        gameMode: 'FREE',
    });
    assert.equal(clauseRes.decision, 'accepted');
    assert.equal(clauseRes.clauseTriggered, true);

    // Insulting offer drops patience to 0 & lockout action records unlock week
    const insultRes = evaluateClubTransferOffer({
        player: youngStar,
        offer: 2_000_000,
        buyingTeam: boca,
        sellingTeam: river,
        gameMode: 'FREE',
    });
    assert.equal(insultRes.decision, 'rejected');
    assert.equal(insultRes.patienceRemaining, 0);

    let state = initializeGame({ selectedTeam: boca, playerProfile: { name: 'Pres', gameMode: 'REALISTIC' } });
    state = { ...state, currentWeek: 5 };
    state = gameReducer(state, { type: 'RECORD_NEGOTIATION_LOCKOUT', payload: { playerId: youngStar.id, weeks: 4 } })!;
    assert.equal(state.negotiationLockouts?.[youngStar.id], 9);

    // Dynamic signing bonus presets scale with expected wage
    const lowPresets = getDynamicSigningBonusPresets(5_000);
    const highPresets = getDynamicSigningBonusPresets(120_000);
    assert.ok(highPresets[3].value > lowPresets[3].value * 10);

    // Incoming counter-offer risk increases sharply on excessive markup
    const safeRisk = evaluateIncomingCounterOfferRisk({
        player: youngStar,
        counterValue: 8_500_000,
        originalOffer: 8_000_000,
        buyerTeam: { ...river, transferBudget: 30_000_000 },
    });
    const dangerRisk = evaluateIncomingCounterOfferRisk({
        player: { ...youngStar, requestedTransfer: true },
        counterValue: 18_000_000,
        originalOffer: 8_000_000,
        buyerTeam: { ...river, transferBudget: 15_000_000 },
    });
    assert.equal(safeRisk.level, 'safe');
    assert.equal(dangerRisk.level, 'danger');
});
