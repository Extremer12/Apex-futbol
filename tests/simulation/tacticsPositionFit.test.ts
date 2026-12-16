import test from 'node:test';
import assert from 'node:assert/strict';
import { Player } from '../../types';
import {
    computeAlternativeXI,
    computeBestXI,
    computeRotatedXI,
    FORMATION_SLOTS,
    getPlayerPosition,
} from '../../services/tacticsService';
import { createMockPlayer } from '../helpers/testMocks';

function buildRealisticSquad(): Player[] {
    return [
        // 2 POR
        { ...createMockPlayer(1, 'POR', 82), condition: 95 },
        { ...createMockPlayer(2, 'POR', 74), condition: 100 },
        // 7 DEF (4 fatigued starters + 3 backups at 74%..98%)
        { ...createMockPlayer(3, 'DEF', 82), condition: 62, consecutiveMatches: 3 },
        { ...createMockPlayer(4, 'DEF', 81), condition: 64, consecutiveMatches: 3 },
        { ...createMockPlayer(5, 'DEF', 80), condition: 92 },
        { ...createMockPlayer(6, 'DEF', 79), condition: 90 },
        { ...createMockPlayer(7, 'DEF', 74), condition: 75 }, // 75% (<78%!) backup DEF
        { ...createMockPlayer(8, 'DEF', 73), condition: 95 },
        { ...createMockPlayer(9, 'DEF', 72), condition: 96 },
        // 7 CEN
        { ...createMockPlayer(10, 'CEN', 84), condition: 60, consecutiveMatches: 4 },
        { ...createMockPlayer(11, 'CEN', 82), condition: 94 },
        { ...createMockPlayer(12, 'CEN', 81), condition: 92 },
        { ...createMockPlayer(13, 'CEN', 76), condition: 96 },
        { ...createMockPlayer(14, 'CEN', 75), condition: 95 },
        { ...createMockPlayer(15, 'CEN', 74), condition: 98 },
        { ...createMockPlayer(16, 'CEN', 73), condition: 97 },
        // 6 DEL (high-OVR fresh strikers on bench)
        { ...createMockPlayer(17, 'DEL', 85), condition: 95 },
        { ...createMockPlayer(18, 'DEL', 83), condition: 94 },
        { ...createMockPlayer(19, 'DEL', 81), condition: 92 },
        { ...createMockPlayer(20, 'DEL', 80), condition: 99 },
        { ...createMockPlayer(21, 'DEL', 79), condition: 99 },
        { ...createMockPlayer(22, 'DEL', 78), condition: 99 },
    ];
}

test('TACTICS: computeBestXI, computeRotatedXI and computeAlternativeXI never place DEL in DEF when DEF substitutes exist', () => {
    const squad = buildRealisticSquad();
    const squadMap = new Map(squad.map(p => [p.id, p]));
    const slots = FORMATION_SLOTS['4-3-3'];

    const best = computeBestXI(squad, '4-3-3');
    best.starterIds.forEach((id, idx) => {
        const p = squadMap.get(id)!;
        assert.equal(getPlayerPosition(p), slots[idx].positionType, `BestXI slot ${slots[idx].role} must receive natural ${slots[idx].positionType}, got ${p.position}`);
    });

    const rotated = computeRotatedXI(squad, '4-3-3', best.starterIds, 76);
    rotated.starterIds.forEach((id, idx) => {
        const p = squadMap.get(id)!;
        assert.equal(getPlayerPosition(p), slots[idx].positionType, `RotatedXI slot ${slots[idx].role} must receive natural ${slots[idx].positionType}, got ${p.position}`);
    });

    const alt = computeAlternativeXI(squad, '4-3-3', best.starterIds);
    alt.starterIds.forEach((id, idx) => {
        const p = squadMap.get(id)!;
        assert.equal(getPlayerPosition(p), slots[idx].positionType, `AlternativeXI slot ${slots[idx].role} must receive natural ${slots[idx].positionType}, got ${p.position}`);
    });
});
