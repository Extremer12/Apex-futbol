import { Player } from '../types';

export type FormationKey = '4-3-3' | '4-4-2' | '4-2-3-1' | '3-5-2' | '5-3-2' | '4-1-4-1' | '3-4-3';

export interface FormationSlot {
    id: string;
    role: string;
    positionType: Player['position'];
    x: number;
    y: number;
}

export interface FormationModifier {
    attackBonus: number;
    midfieldBonus: number;
    defenseBonus: number;
    possessionShift: number;
}

export const FORMATION_MODIFIERS: Record<FormationKey, FormationModifier> = {
    '4-3-3': { attackBonus: 2.2, midfieldBonus: 0, defenseBonus: -0.5, possessionShift: 0.02 },
    '4-4-2': { attackBonus: 0.8, midfieldBonus: 0.5, defenseBonus: 0.8, possessionShift: 0 },
    '4-2-3-1': { attackBonus: 1.0, midfieldBonus: 1.8, defenseBonus: 0.5, possessionShift: 0.03 },
    '3-5-2': { attackBonus: 0.8, midfieldBonus: 2.4, defenseBonus: 0.2, possessionShift: 0.04 },
    '5-3-2': { attackBonus: -1.2, midfieldBonus: -0.5, defenseBonus: 3.0, possessionShift: -0.04 },
    '4-1-4-1': { attackBonus: -0.5, midfieldBonus: 2.0, defenseBonus: 1.5, possessionShift: 0.02 },
    '3-4-3': { attackBonus: 2.8, midfieldBonus: 0.5, defenseBonus: -1.5, possessionShift: 0.02 },
};

export const FORMATION_SLOTS: Record<FormationKey, FormationSlot[]> = {
    '4-3-3': [
        { id: 'por', role: 'POR', positionType: 'POR', x: 50, y: 86 },
        { id: 'li', role: 'LI', positionType: 'DEF', x: 18, y: 70 },
        { id: 'dci', role: 'DCI', positionType: 'DEF', x: 38, y: 73 },
        { id: 'dcd', role: 'DCD', positionType: 'DEF', x: 62, y: 73 },
        { id: 'ld', role: 'LD', positionType: 'DEF', x: 82, y: 70 },
        { id: 'mcd', role: 'MCD', positionType: 'CEN', x: 50, y: 55 },
        { id: 'mci', role: 'MC', positionType: 'CEN', x: 32, y: 44 },
        { id: 'mcd_der', role: 'MC', positionType: 'CEN', x: 68, y: 44 },
        { id: 'ei', role: 'EI', positionType: 'DEL', x: 22, y: 22 },
        { id: 'dc', role: 'DC', positionType: 'DEL', x: 50, y: 17 },
        { id: 'ed', role: 'ED', positionType: 'DEL', x: 78, y: 22 },
    ],
    '4-4-2': [
        { id: 'por', role: 'POR', positionType: 'POR', x: 50, y: 86 },
        { id: 'li', role: 'LI', positionType: 'DEF', x: 18, y: 71 },
        { id: 'dci', role: 'DCI', positionType: 'DEF', x: 38, y: 73 },
        { id: 'dcd', role: 'DCD', positionType: 'DEF', x: 62, y: 73 },
        { id: 'ld', role: 'LD', positionType: 'DEF', x: 82, y: 71 },
        { id: 'mi', role: 'MI', positionType: 'CEN', x: 18, y: 46 },
        { id: 'mci', role: 'MC', positionType: 'CEN', x: 39, y: 49 },
        { id: 'mcd', role: 'MC', positionType: 'CEN', x: 61, y: 49 },
        { id: 'md', role: 'MD', positionType: 'CEN', x: 82, y: 46 },
        { id: 'dc1', role: 'DC', positionType: 'DEL', x: 37, y: 20 },
        { id: 'dc2', role: 'DC', positionType: 'DEL', x: 63, y: 20 },
    ],
    '4-2-3-1': [
        { id: 'por', role: 'POR', positionType: 'POR', x: 50, y: 86 },
        { id: 'li', role: 'LI', positionType: 'DEF', x: 18, y: 72 },
        { id: 'dci', role: 'DCI', positionType: 'DEF', x: 38, y: 74 },
        { id: 'dcd', role: 'DCD', positionType: 'DEF', x: 62, y: 74 },
        { id: 'ld', role: 'LD', positionType: 'DEF', x: 82, y: 72 },
        { id: 'mcd1', role: 'MCD', positionType: 'CEN', x: 36, y: 57 },
        { id: 'mcd2', role: 'MCD', positionType: 'CEN', x: 64, y: 57 },
        { id: 'mi', role: 'MI', positionType: 'CEN', x: 20, y: 38 },
        { id: 'mco', role: 'MCO', positionType: 'CEN', x: 50, y: 35 },
        { id: 'md', role: 'MD', positionType: 'CEN', x: 80, y: 38 },
        { id: 'dc', role: 'DC', positionType: 'DEL', x: 50, y: 17 },
    ],
    '3-5-2': [
        { id: 'por', role: 'POR', positionType: 'POR', x: 50, y: 86 },
        { id: 'dci', role: 'DFC', positionType: 'DEF', x: 28, y: 72 },
        { id: 'dfc', role: 'DFC', positionType: 'DEF', x: 50, y: 74 },
        { id: 'dcd', role: 'DFC', positionType: 'DEF', x: 72, y: 72 },
        { id: 'cai', role: 'CAI', positionType: 'CEN', x: 18, y: 48 },
        { id: 'mcd', role: 'MCD', positionType: 'CEN', x: 50, y: 56 },
        { id: 'mci', role: 'MC', positionType: 'CEN', x: 35, y: 46 },
        { id: 'mcd_der', role: 'MC', positionType: 'CEN', x: 65, y: 46 },
        { id: 'cad', role: 'CAD', positionType: 'CEN', x: 82, y: 48 },
        { id: 'dc1', role: 'DC', positionType: 'DEL', x: 37, y: 20 },
        { id: 'dc2', role: 'DC', positionType: 'DEL', x: 63, y: 20 },
    ],
    '5-3-2': [
        { id: 'por', role: 'POR', positionType: 'POR', x: 50, y: 86 },
        { id: 'li', role: 'LI', positionType: 'DEF', x: 17, y: 67 },
        { id: 'dci', role: 'DFC', positionType: 'DEF', x: 33, y: 73 },
        { id: 'dfc', role: 'DFC', positionType: 'DEF', x: 50, y: 75 },
        { id: 'dcd', role: 'DFC', positionType: 'DEF', x: 67, y: 73 },
        { id: 'ld', role: 'LD', positionType: 'DEF', x: 83, y: 67 },
        { id: 'mci', role: 'MC', positionType: 'CEN', x: 32, y: 48 },
        { id: 'mcd', role: 'MCD', positionType: 'CEN', x: 50, y: 53 },
        { id: 'mcd_der', role: 'MC', positionType: 'CEN', x: 68, y: 48 },
        { id: 'dc1', role: 'DC', positionType: 'DEL', x: 37, y: 20 },
        { id: 'dc2', role: 'DC', positionType: 'DEL', x: 63, y: 20 },
    ],
    '4-1-4-1': [
        { id: 'por', role: 'POR', positionType: 'POR', x: 50, y: 86 },
        { id: 'li', role: 'LI', positionType: 'DEF', x: 18, y: 71 },
        { id: 'dci', role: 'DCI', positionType: 'DEF', x: 38, y: 73 },
        { id: 'dcd', role: 'DCD', positionType: 'DEF', x: 62, y: 73 },
        { id: 'ld', role: 'LD', positionType: 'DEF', x: 82, y: 71 },
        { id: 'mcd', role: 'MCD', positionType: 'CEN', x: 50, y: 57 },
        { id: 'mi', role: 'MI', positionType: 'CEN', x: 18, y: 41 },
        { id: 'mci', role: 'MC', positionType: 'CEN', x: 39, y: 43 },
        { id: 'mcd_der', role: 'MC', positionType: 'CEN', x: 61, y: 43 },
        { id: 'md', role: 'MD', positionType: 'CEN', x: 82, y: 41 },
        { id: 'dc', role: 'DC', positionType: 'DEL', x: 50, y: 18 },
    ],
    '3-4-3': [
        { id: 'por', role: 'POR', positionType: 'POR', x: 50, y: 86 },
        { id: 'dci', role: 'DFC', positionType: 'DEF', x: 28, y: 72 },
        { id: 'dfc', role: 'DFC', positionType: 'DEF', x: 50, y: 74 },
        { id: 'dcd', role: 'DFC', positionType: 'DEF', x: 72, y: 72 },
        { id: 'mi', role: 'MI', positionType: 'CEN', x: 18, y: 48 },
        { id: 'mc1', role: 'MC', positionType: 'CEN', x: 39, y: 50 },
        { id: 'mc2', role: 'MC', positionType: 'CEN', x: 61, y: 50 },
        { id: 'md', role: 'MD', positionType: 'CEN', x: 82, y: 48 },
        { id: 'ei', role: 'EI', positionType: 'DEL', x: 22, y: 22 },
        { id: 'dc', role: 'DC', positionType: 'DEL', x: 50, y: 17 },
        { id: 'ed', role: 'ED', positionType: 'DEL', x: 78, y: 22 },
    ]
};

export function resolveFormationKey(formation?: string): FormationKey {
    if (formation && formation in FORMATION_SLOTS) {
        return formation as FormationKey;
    }
    return '4-4-2';
}

export function getPlayerPosition(player: Player): Player['position'] {
    if (!player) return 'CEN';
    const norm = (player.name || '').toLowerCase();
    if (
        player.id === 70115 ||
        player.id === 30405 ||
        norm.includes('paredes') ||
        norm.includes('battaglia') ||
        norm.includes('belmonte') ||
        norm.includes('alarcon') ||
        norm.includes('alarcón') ||
        norm.includes('delgado') ||
        norm.includes('domenech') ||
        norm.includes('ascacibar') ||
        (norm.includes('ramirez') && (player.id === 70114 || player.rating === 76))
    ) {
        if (player.position === 'DEF') {
            return 'CEN';
        }
    }
    return player.position;
}

export function getPositionPenalty(playerPos: Player['position'], slotPos: Player['position']): number {
    if (playerPos === slotPos) return 0;
    if (playerPos === 'POR' || slotPos === 'POR') return 35;
    if ((playerPos === 'DEL' && slotPos === 'DEF') || (playerPos === 'DEF' && slotPos === 'DEL')) return 16;
    if (playerPos === 'DEL' && slotPos === 'CEN') return 10;
    if (playerPos === 'CEN' && slotPos === 'DEL') return 8;
    if (playerPos === 'CEN' && slotPos === 'DEF') return 8;
    if (playerPos === 'DEF' && slotPos === 'CEN') return 8;
    return 10;
}

/**
 * Non-linear physical fatigue multiplier:
 * Fresh players (>=85%) perform at 100%, heavy legs (<70%) drop sharply,
 * and exhausted players (<55%) suffer severe performance collapse.
 */
export function getConditionMultiplier(condition?: number): number {
    const c = Math.max(10, Math.min(100, condition ?? 100));
    if (c >= 85) return 1.0;
    if (c >= 70) return 0.92 + ((c - 70) / 15) * 0.08;
    if (c >= 55) return 0.76 + ((c - 55) / 15) * 0.16;
    return 0.52 + (Math.max(10, c) / 55) * 0.24;
}

export function getEffectivePlayerRating(
    player: Player,
    slotPos: Player['position'],
    includeCondition: boolean = false
): number {
    const actualPos = getPlayerPosition(player);
    const penalty = getPositionPenalty(actualPos, slotPos);
    const baseEff = Math.max(30, player.rating - penalty);
    if (!includeCondition) return baseEff;

    const conditionScaled = baseEff * getConditionMultiplier(player.condition ?? 100);
    const overloadPenalty = (player.consecutiveMatches ?? 0) >= 4 ? 2 : 0;
    const moralePenalty = player.morale === 'Enojado' ? 3.5 : player.morale === 'Descontento' ? 1.5 : 0;
    return Math.max(25, Math.round(conditionScaled - overloadPenalty - moralePenalty));
}

/**
 * Builds a balanced 7-man bench (1 POR, 2 DEF, 2 CEN, 2 DEL) from remaining available squad members.
 */
export function buildBalancedBenchIds(squad: Player[], usedStarterIds: Set<number>): number[] {
    const available = squad
        .filter(p => !usedStarterIds.has(p.id) && !p.isInjured && !p.isSuspended)
        .sort((a, b) => getEffectivePlayerRating(b, getPlayerPosition(b), true) - getEffectivePlayerRating(a, getPlayerPosition(a), true));

    const benchIds: number[] = [];
    const benchSet = new Set<number>();
    const quotas: Array<[Player['position'], number]> = [
        ['POR', 1],
        ['DEF', 2],
        ['CEN', 2],
        ['DEL', 2],
    ];

    for (const [pos, quota] of quotas) {
        let count = 0;
        for (const p of available) {
            if (count >= quota) break;
            if (!benchSet.has(p.id) && getPlayerPosition(p) === pos) {
                benchIds.push(p.id);
                benchSet.add(p.id);
                count++;
            }
        }
    }

    for (const p of available) {
        if (benchIds.length >= 7) break;
        if (!benchSet.has(p.id)) {
            benchIds.push(p.id);
            benchSet.add(p.id);
        }
    }

    return benchIds.slice(0, 7);
}

/**
 * Positional compatibility tier so natural-position players are ALWAYS preferred
 * before adjacent lines, and opposite lines (e.g. DEL in DEF) are only used as last resort.
 * 0 = exact natural position, 1 = adjacent outfield line, 2 = opposite line / GK out of goal.
 */
function getPositionalFitTier(player: Player, slotPos: Player['position']): number {
    const actualPos = getPlayerPosition(player);
    if (actualPos === slotPos) return 0;
    if (actualPos === 'POR' || slotPos === 'POR') return 2;
    if (getPositionPenalty(actualPos, slotPos) <= 10) return 1;
    return 2;
}

function pickBestCandidateForSlot(
    candidates: Player[],
    slotPos: Player['position'],
    scoreFn: (p: Player) => number
): Player | undefined {
    if (candidates.length === 0) return undefined;
    const sorted = [...candidates].sort((a, b) => {
        const tierDiff = getPositionalFitTier(a, slotPos) - getPositionalFitTier(b, slotPos);
        if (tierDiff !== 0) return tierDiff;
        return scoreFn(b) - scoreFn(a);
    });
    return sorted[0];
}

/**
 * Picks the strongest available XI considering position fit, current physical condition,
 * and neuromuscular overload, plus a balanced 7-man bench.
 */
export function computeBestXI(
    squad: Player[],
    formation: FormationKey
): { starterIds: number[]; benchIds: number[] } {
    const slots = FORMATION_SLOTS[resolveFormationKey(formation)];
    let availablePool = squad.filter(p => !p.isInjured && !p.isSuspended);
    if (availablePool.length < slots.length) {
        availablePool = squad.filter(p => !p.isSuspended);
    }
    if (availablePool.length < slots.length) {
        availablePool = [...squad];
    }

    const remaining = [...availablePool];
    const starterIds: number[] = [];
    const usedIds = new Set<number>();

    slots.forEach(slot => {
        const picked = pickBestCandidateForSlot(
            remaining,
            slot.positionType,
            (p) => getEffectivePlayerRating(p, slot.positionType, true)
        );
        if (!picked) return;
        const idx = remaining.findIndex(p => p.id === picked.id);
        if (idx >= 0) remaining.splice(idx, 1);
        starterIds.push(picked.id);
        usedIds.add(picked.id);
    });

    if (starterIds.length < slots.length) {
        for (const p of squad) {
            if (starterIds.length >= slots.length) break;
            if (!usedIds.has(p.id)) {
                starterIds.push(p.id);
                usedIds.add(p.id);
            }
        }
    }

    return {
        starterIds,
        benchIds: buildBalancedBenchIds(squad, usedIds),
    };
}

/**
 * Keeps fresh starters (condition >= conditionThreshold and < 3 consecutive matches)
 * and replaces fatigued or overloaded starters with the best fresh substitutes per natural position.
 */
export function computeRotatedXI(
    squad: Player[],
    formation: FormationKey,
    currentStarterIds: number[],
    conditionThreshold: number = 76
): { starterIds: number[]; benchIds: number[] } {
    const slots = FORMATION_SLOTS[resolveFormationKey(formation)];
    const squadMap = new Map(squad.map(p => [p.id, p]));
    const nextStarterIds: number[] = new Array(slots.length).fill(-1);
    const usedIds = new Set<number>();

    // Pass 1: Lock healthy, fresh starters in their current slots
    slots.forEach((slot, idx) => {
        const id = currentStarterIds[idx];
        const p = id !== undefined ? squadMap.get(id) : undefined;
        if (!p || p.isInjured || p.isSuspended || usedIds.has(p.id)) return;
        const cond = p.condition ?? 100;
        const streak = p.consecutiveMatches ?? 0;
        if (cond >= conditionThreshold && streak < 3) {
            nextStarterIds[idx] = p.id;
            usedIds.add(p.id);
        }
    });

    // Pass 2: Fill vacated slots strictly preferring natural position first, then freshness & rating
    slots.forEach((slot, idx) => {
        if (nextStarterIds[idx] !== -1) return;
        const available = squad.filter(p => !usedIds.has(p.id) && !p.isInjured && !p.isSuspended);
        const picked = pickBestCandidateForSlot(available, slot.positionType, (p) => {
            const isFresh = (p.condition ?? 100) >= 78 && (p.consecutiveMatches ?? 0) < 3 ? 25 : 0;
            return isFresh + getEffectivePlayerRating(p, slot.positionType, true) + ((p.condition ?? 100) * 0.25);
        });

        if (picked) {
            nextStarterIds[idx] = picked.id;
            usedIds.add(picked.id);
        } else {
            const fallback = pickBestCandidateForSlot(
                squad.filter(p => !usedIds.has(p.id)),
                slot.positionType,
                (p) => getEffectivePlayerRating(p, slot.positionType, true)
            );
            if (fallback) {
                nextStarterIds[idx] = fallback.id;
                usedIds.add(fallback.id);
            }
        }
    });

    const cleanStarters = nextStarterIds.filter(id => id !== -1);
    return {
        starterIds: cleanStarters,
        benchIds: buildBalancedBenchIds(squad, new Set(cleanStarters)),
    };
}

/**
 * Builds an alternative / backup XI prioritizing rested players not in primaryStarterIds
 * while strictly respecting natural positions whenever available.
 */
export function computeAlternativeXI(
    squad: Player[],
    formation: FormationKey,
    primaryStarterIds: number[]
): { starterIds: number[]; benchIds: number[] } {
    const slots = FORMATION_SLOTS[resolveFormationKey(formation)];
    const primarySet = new Set(primaryStarterIds);
    const available = squad.filter(p => !p.isInjured && !p.isSuspended);
    const pool = available.length >= slots.length ? [...available] : [...squad];

    const starterIds: number[] = [];
    const usedIds = new Set<number>();

    slots.forEach(slot => {
        const candidates = pool.filter(p => !usedIds.has(p.id));
        const picked = pickBestCandidateForSlot(candidates, slot.positionType, (p) => {
            const backupBonus = primarySet.has(p.id) ? 0 : 25;
            return backupBonus + getEffectivePlayerRating(p, slot.positionType, true) + ((p.condition ?? 100) * 0.2);
        });

        if (picked) {
            starterIds.push(picked.id);
            usedIds.add(picked.id);
        }
    });

    return {
        starterIds,
        benchIds: buildBalancedBenchIds(squad, usedIds),
    };
}
