import test from 'node:test';
import assert from 'node:assert/strict';
import { Player, Team } from '../../types';
import { pickWeightedAssister, pickWeightedScorer } from '../../services/simulation/matchEngine';
import { simulateMacroMatch } from '../../services/simulation/macroMatchEngine';

const mkPlayer = (id: number, position: Player['position'], rating: number, extra?: Partial<Player>): Player => ({
    id,
    name: `Player ${id}`,
    position,
    rating,
    age: 25,
    nationality: 'ARG',
    value: 5_000_000,
    wage: 15_000,
    contractYears: 3,
    morale: 'Normal',
    condition: 100,
    isInjured: false,
    isSuspended: false,
    stats: { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 },
    ...extra,
});

test('BLOQUE 1: Strikers (DEL) dominate goal scoring and Midfielders (CEN) lead assists', () => {
    const lineup: Player[] = [
        mkPlayer(1, 'POR', 80),
        mkPlayer(2, 'DEF', 78),
        mkPlayer(3, 'DEF', 78),
        mkPlayer(4, 'DEF', 78),
        mkPlayer(5, 'DEF', 78),
        mkPlayer(6, 'CEN', 82),
        mkPlayer(7, 'CEN', 80),
        mkPlayer(8, 'CEN', 79),
        mkPlayer(9, 'DEL', 80),
        mkPlayer(10, 'DEL', 79),
        mkPlayer(11, 'DEL', 78),
    ];

    const goalCounts = { DEL: 0, CEN: 0, DEF: 0, POR: 0 };
    const assistCounts = { DEL: 0, CEN: 0, DEF: 0, POR: 0 };

    for (let i = 0; i < 2000; i++) {
        const scorer = pickWeightedScorer(lineup);
        goalCounts[scorer.position]++;
        const assister = pickWeightedAssister(lineup, scorer.id);
        if (assister) assistCounts[assister.position]++;
    }

    assert.equal(goalCounts.POR, 0, 'Goalkeepers must never score from open play');
    assert.equal(assistCounts.POR, 0, 'Goalkeepers must not be selected in outfield assister pool');
    assert.ok(goalCounts.DEL > goalCounts.CEN * 2.5, `Expected DEL (${goalCounts.DEL}) to far outscore CEN (${goalCounts.CEN})`);
    assert.ok(goalCounts.DEF > 0 && goalCounts.DEF < goalCounts.CEN, `Expected DEF (${goalCounts.DEF}) to score occasional set-piece goals below CEN (${goalCounts.CEN})`);
    assert.ok(assistCounts.CEN > assistCounts.DEL, `Expected CEN (${assistCounts.CEN}) to lead assists over DEL (${assistCounts.DEL})`);
    assert.ok(assistCounts.DEL > assistCounts.DEF, `Expected DEL (${assistCounts.DEL}) to assist more than DEF (${assistCounts.DEF})`);
});

test('BLOQUE 1: simulateMacroMatch never awards goals or assists to injured/suspended/benched players', () => {
    const buildSquad = (baseId: number): Team['squad'] => [
        mkPlayer(baseId + 1, 'POR', 82),
        mkPlayer(baseId + 2, 'DEF', 80),
        mkPlayer(baseId + 3, 'DEF', 80),
        mkPlayer(baseId + 4, 'DEF', 80),
        mkPlayer(baseId + 5, 'DEF', 80),
        mkPlayer(baseId + 6, 'CEN', 82),
        mkPlayer(baseId + 7, 'CEN', 81),
        mkPlayer(baseId + 8, 'CEN', 80),
        mkPlayer(baseId + 9, 'DEL', 84),
        mkPlayer(baseId + 10, 'DEL', 82),
        mkPlayer(baseId + 11, 'DEL', 80),
        // Injured & suspended superstars who MUST NOT play or score
        mkPlayer(baseId + 12, 'DEL', 95, { isInjured: true, injuryWeeksRemaining: 3 }),
        mkPlayer(baseId + 13, 'CEN', 95, { isSuspended: true, suspensionWeeksRemaining: 1 }),
    ];

    const homeTeam = {
        id: 9001,
        name: 'Macro Home FC',
        leagueId: 'PREMIER_LEAGUE',
        tier: 'Top',
        budget: 50_000_000,
        squad: buildSquad(100),
    } as unknown as Team;

    const awayTeam = {
        id: 9002,
        name: 'Macro Away FC',
        leagueId: 'PREMIER_LEAGUE',
        tier: 'Lower',
        budget: 10_000_000,
        squad: buildSquad(200),
    } as unknown as Team;

    for (let i = 0; i < 40; i++) {
        simulateMacroMatch(homeTeam, awayTeam);
    }

    for (const t of [homeTeam, awayTeam]) {
        const injuredStar = t.squad.find(p => p.isInjured)!;
        const suspendedStar = t.squad.find(p => p.isSuspended)!;
        assert.equal(injuredStar.stats?.appearances || 0, 0, 'Injured player must have 0 appearances');
        assert.equal(injuredStar.stats?.goals || 0, 0, 'Injured player must have 0 goals');
        assert.equal(injuredStar.stats?.assists || 0, 0, 'Injured player must have 0 assists');
        assert.equal(suspendedStar.stats?.appearances || 0, 0, 'Suspended player must have 0 appearances');
        assert.equal(suspendedStar.stats?.goals || 0, 0, 'Suspended player must have 0 goals');
        assert.equal(suspendedStar.stats?.assists || 0, 0, 'Suspended player must have 0 assists');
    }
});
