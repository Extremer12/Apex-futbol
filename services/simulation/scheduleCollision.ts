import { Match } from '../../types';

/**
 * Ensures no club is scheduled for two unplayed matches on the exact same (week, isMidweek) turn.
 * Shifts colliding newly-created fixtures to the next available turn for both clubs,
 * updating `match.week` in-place on the newly constructed match objects so cup objects stay in sync.
 */
export function preventSameTurnTeamCollisions(
    existingSchedule: Match[],
    newMatches: Match[],
    maxWeek: number = 46
): Match[] {
    const occupied = new Set<string>();
    const addKey = (teamId: number, week: number, isMidweek: boolean) => {
        occupied.add(`${teamId}_${week}_${isMidweek ? 1 : 0}`);
    };
    const isOccupied = (teamId: number, week: number, isMidweek: boolean) =>
        occupied.has(`${teamId}_${week}_${isMidweek ? 1 : 0}`);

    for (const m of existingSchedule) {
        if (m.result !== undefined) continue;
        const mid = Boolean(m.isMidweek);
        addKey(m.homeTeamId, m.week, mid);
        addKey(m.awayTeamId, m.week, mid);
    }

    for (const m of newMatches) {
        if (m.result !== undefined) continue;
        const mid = Boolean(m.isMidweek);
        let candidateWeek = m.week;
        while (
            candidateWeek < maxWeek &&
            (isOccupied(m.homeTeamId, candidateWeek, mid) || isOccupied(m.awayTeamId, candidateWeek, mid))
        ) {
            candidateWeek += 1;
        }
        if (candidateWeek !== m.week) {
            m.week = candidateWeek;
        }
        addKey(m.homeTeamId, m.week, mid);
        addKey(m.awayTeamId, m.week, mid);
    }

    return newMatches;
}
