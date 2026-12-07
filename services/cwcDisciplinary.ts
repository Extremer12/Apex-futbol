import { CupCompetition, Match, Team } from '../types';

export interface CwcDisciplinaryResult {
    cup: CupCompetition;
    suspendedPlayerIds: number[];
    yellowResetApplied: boolean;
}

/**
 * Applies FIFA Club World Cup card accumulation rules and Quarter-Final amnesty:
 * - Before Semi-Finals (Groups, Round of 16, Quarter-Finals): 2 accumulated yellows = 1-match ban.
 * - Immediately after Quarter-Finals complete (when entering Semi-Finals): all single yellow cards
 *   are wiped clean (`yellowAccumulatorByPlayerId = {}`) so NO player misses the Final due to
 *   yellow card accumulation (only a direct red or 2nd yellow red card in Semi-Finals suspends).
 */
export function applyCwcDisciplinaryAndQuarterFinalReset(
    cup: CupCompetition,
    justPlayedCwcMatches: Match[],
    teams: Team[],
    enteringSemiFinals: boolean = false
): CwcDisciplinaryResult {
    const accumulator: Record<number, number> = { ...(cup.yellowAccumulatorByPlayerId || {}) };
    const suspendedPlayerIds: number[] = [];
    let yellowResetApplied = Boolean(cup.yellowCardsResetAfterQuarterFinals);

    const activeRoundName = (cup.rounds?.[cup.currentRoundIndex]?.name || '').toLowerCase();
    const isQuarterFinal = activeRoundName.includes('quarter') || activeRoundName.includes('cuartos');
    const isSemiOrFinalStage =
        !isQuarterFinal &&
        (activeRoundName.includes('semi') || /\bfinal\b/.test(activeRoundName));
    // During Quarter-Final completion (enteringSemiFinals=true), those QF matches still count
    // for 2-yellow bans before the post-QF amnesty wipes all remaining single yellows.
    const canAccumulateYellows =
        !cup.yellowCardsResetAfterQuarterFinals && (enteringSemiFinals || !isSemiOrFinalStage);

    const suspendPlayerOnTeams = (playerId: number) => {
        suspendedPlayerIds.push(playerId);
        for (const t of teams) {
            const p = t.squad.find(pl => pl.id === playerId);
            if (p) {
                p.isSuspended = true;
                p.suspensionWeeksRemaining = Math.max(p.suspensionWeeksRemaining || 0, 1);
                break;
            }
        }
    };

    for (const match of justPlayedCwcMatches) {
        const events = match.result?.cardEvents;
        if (!events || events.length === 0) continue;

        for (const ev of events) {
            if (ev.type === 'YELLOW') {
                if (canAccumulateYellows) {
                    const nextCount = (accumulator[ev.playerId] || 0) + 1;
                    if (nextCount >= 2) {
                        accumulator[ev.playerId] = 0;
                        // If 2nd yellow happened during Quarter-Final AND QF is completing now,
                        // under FIFA rules 2nd accumulated yellow in QF misses Semi-Final!
                        suspendPlayerOnTeams(ev.playerId);
                    } else {
                        accumulator[ev.playerId] = nextCount;
                    }
                }
            } else {
                // Direct Red, Second Yellow, or Yellow + Direct Red ALWAYS yields 1-match suspension
                // (even in Semi-Finals -> misses the Final!)
                suspendPlayerOnTeams(ev.playerId);
            }
        }
    }

    // FIFA Amnesty: wipe ALL single carried yellow cards after Quarter-Finals conclude!
    if (enteringSemiFinals && !yellowResetApplied) {
        for (const key of Object.keys(accumulator)) {
            delete accumulator[Number(key)];
        }
        yellowResetApplied = true;
    }

    return {
        cup: {
            ...cup,
            yellowAccumulatorByPlayerId: accumulator,
            yellowCardsResetAfterQuarterFinals: yellowResetApplied,
        },
        suspendedPlayerIds,
        yellowResetApplied,
    };
}
