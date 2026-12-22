/**
 * Simulates an authentic FIFA ABAB penalty shootout:
 * - Best-of-5 initial stage stops immediately as soon as either team achieves an insurmountable lead
 *   (e.g. 3-0, 3-1, 4-1, 4-2, etc. — never 5-1 or 5-0).
 * - If tied after 5 kicks each, proceeds round-by-round in sudden death until one team leads after equal kicks.
 */
export function simulateFifaPenaltyShootout(
    homePenProb: number,
    awayPenProb: number,
    rng: () => number = Math.random
): { home: number; away: number } {
    let homePens = 0;
    let awayPens = 0;

    // 5-kick regulation stage (ABAB)
    for (let round = 0; round < 5; round++) {
        if (rng() < homePenProb) homePens++;
        const homeLeftAfter = 4 - round;
        const awayLeftBefore = 5 - round;
        if (homePens > awayPens + awayLeftBefore || awayPens > homePens + homeLeftAfter) {
            return { home: homePens, away: awayPens };
        }

        if (rng() < awayPenProb) awayPens++;
        const awayLeftAfter = 4 - round;
        if (homePens > awayPens + awayLeftAfter || awayPens > homePens + homeLeftAfter) {
            return { home: homePens, away: awayPens };
        }
    }

    // Sudden death (1 kick each per round)
    let suddenDeath = 0;
    while (homePens === awayPens && suddenDeath < 30) {
        if (rng() < homePenProb) homePens++;
        if (rng() < awayPenProb) awayPens++;
        suddenDeath++;
    }

    if (homePens === awayPens) {
        const total = homePenProb + awayPenProb;
        if (rng() < (total > 0 ? homePenProb / total : 0.5)) {
            homePens++;
        } else {
            awayPens++;
        }
    }

    return { home: homePens, away: awayPens };
}

/**
 * Validates whether a (home, away) penalty shootout score is mathematically reachable under FIFA ABAB rules.
 */
export function isValidFifaShootoutScore(home: number, away: number): boolean {
    if (home === away || home < 0 || away < 0) return false;
    const max = Math.max(home, away);
    const min = Math.min(home, away);
    if (max > 5) {
        return max - min === 1;
    }
    const diff = max - min;
    if (diff === 1) return max >= 1 && max <= 5;
    if (diff === 2) return max >= 2 && (max <= 4 || (max === 5 && home > away));
    if (diff === 3) return max === 3 || max === 4;
    return false;
}
