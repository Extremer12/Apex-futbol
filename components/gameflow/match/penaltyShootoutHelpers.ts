import { Player, Team } from '../../../types';

export interface ShootoutKick {
    index: number;
    round: number;
    side: 'home' | 'away';
    teamId: number;
    takerName: string;
    scored: boolean;
    homeScoreAfter: number;
    awayScoreAfter: number;
}

const selectPenaltyTakers = (team: Team): string[] => {
    const outfield = (team.squad || [])
        .filter((p: Player) => p.position !== 'POR' && !p.isInjured && !p.isSuspended)
        .sort((a, b) => b.rating - a.rating);
    const pool = outfield.length >= 5
        ? outfield
        : (team.squad || []).filter((p: Player) => p.position !== 'POR').sort((a, b) => b.rating - a.rating);
    const names = pool.map(p => p.name);
    if (names.length === 0) {
        return ['Ejecutante 1', 'Ejecutante 2', 'Ejecutante 3', 'Ejecutante 4', 'Ejecutante 5'];
    }
    return names;
};

const seededFraction = (seed: number, step: number): number => {
    const x = Math.sin(seed * 12.9898 + step * 78.233) * 43758.5453;
    return x - Math.floor(x);
};

/**
 * Builds a realistic FIFA ABAB penalty shootout sequence that sums strictly to
 * (targetHome, targetAway) while honoring mathematical early-clinch in the 5-round stage
 * and round-by-round sudden death beyond 5 kicks.
 */
export const buildPenaltyShootoutSequence = (
    targetHome: number,
    targetAway: number,
    homeTeam: Team,
    awayTeam: Team,
    seed: number = 1
): ShootoutKick[] => {
    const hTarget = Math.max(0, Math.round(targetHome));
    const aTarget = Math.max(0, Math.round(targetAway));

    const hTakers = selectPenaltyTakers(homeTeam);
    const aTakers = selectPenaltyTakers(awayTeam);

    const hPattern: boolean[] = [];
    const aPattern: boolean[] = [];

    const maxScore = Math.max(hTarget, aTarget);
    if (maxScore <= 5 && hTarget !== aTarget) {
        const maxPossibleRounds = 5;
        let roundsNeeded = 5;
        if (Math.abs(hTarget - aTarget) >= 3) {
            roundsNeeded = Math.max(3, maxScore);
        } else if (Math.abs(hTarget - aTarget) === 2) {
            roundsNeeded = Math.max(4, maxScore);
        }

        const buildTeamPattern = (goals: number, totalSlots: number, salt: number): boolean[] => {
            const arr = new Array(maxPossibleRounds).fill(false);
            const activeSlots = Math.min(maxPossibleRounds, Math.max(goals, totalSlots));
            const indices = Array.from({ length: activeSlots }, (_, i) => i);
            for (let i = indices.length - 1; i > 0; i--) {
                const j = Math.floor(seededFraction(seed + salt, i + 1) * (i + 1));
                [indices[i], indices[j]] = [indices[j], indices[i]];
            }
            for (let g = 0; g < Math.min(goals, activeSlots); g++) {
                arr[indices[g]] = true;
            }
            return arr;
        };

        hPattern.push(...buildTeamPattern(hTarget, roundsNeeded, 17));
        aPattern.push(...buildTeamPattern(aTarget, roundsNeeded, 43));

        const simulatePattern = (hp: boolean[], ap: boolean[]) => {
            let hs = 0;
            let as = 0;
            for (let r = 0; r < 5; r++) {
                if (hp[r]) hs++;
                const hLeftAfter = 4 - r;
                const aLeftBefore = 5 - r;
                if (hs > as + aLeftBefore || as > hs + hLeftAfter) return { hs, as };
                if (ap[r]) as++;
                const aLeftAfter = 4 - r;
                if (hs > as + aLeftAfter || as > hs + hLeftAfter) return { hs, as };
            }
            return { hs, as };
        };

        const check = simulatePattern(hPattern, aPattern);
        if (check.hs !== hTarget || check.as !== aTarget) {
            hPattern.fill(false);
            aPattern.fill(false);
            for (let i = 0; i < Math.min(hTarget, 5); i++) hPattern[i] = true;
            for (let i = 0; i < Math.min(aTarget, 5); i++) aPattern[i] = true;
        }
    } else {
        const minTarget = Math.min(hTarget, aTarget);
        const regGoals = Math.min(5, minTarget);
        for (let r = 0; r < 5; r++) {
            const missSlot = r === 2 && regGoals < 5;
            hPattern.push(!missSlot && hPattern.filter(Boolean).length < regGoals);
            aPattern.push(!missSlot && aPattern.filter(Boolean).length < regGoals);
        }
        while (hPattern.filter(Boolean).length < regGoals) {
            const idx = hPattern.indexOf(false);
            if (idx === -1) break;
            hPattern[idx] = true;
        }
        while (aPattern.filter(Boolean).length < regGoals) {
            const idx = aPattern.indexOf(false);
            if (idx === -1) break;
            aPattern[idx] = true;
        }

        let hCur = hPattern.filter(Boolean).length;
        let aCur = aPattern.filter(Boolean).length;
        let guard = 0;
        while ((hCur < hTarget || aCur < aTarget) && guard < 20) {
            const hScores = hCur < hTarget;
            const aScores = aCur < aTarget;
            hPattern.push(hScores);
            aPattern.push(aScores);
            if (hScores) hCur++;
            if (aScores) aCur++;
            guard++;
        }
    }

    const kicks: ShootoutKick[] = [];
    let homeScore = 0;
    let awayScore = 0;
    const totalRounds = Math.max(hPattern.length, aPattern.length);

    for (let r = 0; r < totalRounds; r++) {
        const round = r + 1;
        const hScored = !!hPattern[r];
        if (hScored) homeScore++;
        kicks.push({
            index: kicks.length,
            round,
            side: 'home',
            teamId: homeTeam.id,
            takerName: hTakers[r % hTakers.length],
            scored: hScored,
            homeScoreAfter: homeScore,
            awayScoreAfter: awayScore,
        });

        if (r < 5) {
            const aLeft = 5 - r;
            const hLeft = 5 - (r + 1);
            if (homeScore > awayScore + aLeft || awayScore > homeScore + hLeft) {
                if (homeScore === hTarget && awayScore === aTarget) break;
            }
        }

        const aScored = !!aPattern[r];
        if (aScored) awayScore++;
        kicks.push({
            index: kicks.length,
            round,
            side: 'away',
            teamId: awayTeam.id,
            takerName: aTakers[r % aTakers.length],
            scored: aScored,
            homeScoreAfter: homeScore,
            awayScoreAfter: awayScore,
        });

        if (r < 5) {
            const remaining = 4 - r;
            if (homeScore > awayScore + remaining || awayScore > homeScore + remaining) {
                if (homeScore === hTarget && awayScore === aTarget) break;
            }
        } else if (homeScore !== awayScore && homeScore === hTarget && awayScore === aTarget) {
            break;
        }
    }

    return kicks;
};
