import { GameState, Match, RivalryHeadToHeadRecord, Team } from '../types';
import { checkDerbyMatch } from './simulation/derbyRegistry';
import { resolveMatchStageDetails } from './matchdayHelpers';

export interface OpponentContextSnapshot {
    position: number | null;
    points: number | null;
    form: Array<'W' | 'D' | 'L'>;
    unavailableCount: number;
    unavailableNames: string[];
    h2h: RivalryHeadToHeadRecord | null;
    isDerby: boolean;
    derbyName?: string;
}

/**
 * Updates the club's persistent head-to-head rivalry history after a played match.
 */
export function recordRivalryMatch(params: {
    prevHistory?: Record<number, RivalryHeadToHeadRecord>;
    userTeam: Team;
    opponentTeam?: Team;
    match: Match;
    season: number;
    isFinalMatch?: boolean;
}): Record<number, RivalryHeadToHeadRecord> {
    const { prevHistory = {}, userTeam, opponentTeam, match, season, isFinalMatch = false } = params;
    if (!opponentTeam || !match.result) return prevHistory;

    const isHome = match.homeTeamId === userTeam.id;
    const myScore = isHome ? match.result.homeScore : match.result.awayScore;
    const oppScore = isHome ? match.result.awayScore : match.result.homeScore;
    const pens = match.penalties || match.result.penalties;
    const penWon = pens
        ? (isHome ? pens.home > pens.away : pens.away > pens.home)
        : false;

    const outcome: 'W' | 'D' | 'L' =
        myScore > oppScore || (myScore === oppScore && penWon)
            ? 'W'
            : myScore === oppScore
                ? 'D'
                : 'L';

    const derbyInfo = checkDerbyMatch(userTeam, opponentTeam);
    const prev = prevHistory[opponentTeam.id];

    const diff = myScore - oppScore;
    const scoreStr = `${myScore}-${oppScore}`;

    const parseMargin = (s?: string): number => {
        if (!s) return -1;
        const [a, b] = s.split('-').map(Number);
        return Math.abs((a || 0) - (b || 0));
    };

    let biggestWin = prev?.biggestWin;
    if (diff > 0 && (!biggestWin || diff > parseMargin(biggestWin.score))) {
        biggestWin = { score: scoreStr, season };
    }

    let biggestLoss = prev?.biggestLoss;
    if (diff < 0 && (!biggestLoss || Math.abs(diff) > parseMargin(biggestLoss.score))) {
        biggestLoss = { score: scoreStr, season };
    }

    const prevStreak = prev?.currentStreak;
    const currentStreak =
        prevStreak && prevStreak.type === outcome
            ? { type: outcome, count: prevStreak.count + 1 }
            : { type: outcome, count: 1 };

    const nextResults = [
        {
            season,
            week: match.week,
            competition: match.competition,
            homeScore: match.result.homeScore,
            awayScore: match.result.awayScore,
            wasHome: isHome,
            outcome,
        },
        ...(prev?.lastResults || []),
    ].slice(0, 6);

    return {
        ...prevHistory,
        [opponentTeam.id]: {
            opponentId: opponentTeam.id,
            opponentName: opponentTeam.shortName || opponentTeam.name,
            isDerby: derbyInfo.isDerby || Boolean(prev?.isDerby),
            derbyName: derbyInfo.derbyName || prev?.derbyName,
            played: (prev?.played || 0) + 1,
            wins: (prev?.wins || 0) + (outcome === 'W' ? 1 : 0),
            draws: (prev?.draws || 0) + (outcome === 'D' ? 1 : 0),
            losses: (prev?.losses || 0) + (outcome === 'L' ? 1 : 0),
            goalsFor: (prev?.goalsFor || 0) + myScore,
            goalsAgainst: (prev?.goalsAgainst || 0) + oppScore,
            finalsPlayed: (prev?.finalsPlayed || 0) + (isFinalMatch ? 1 : 0),
            finalsWon: (prev?.finalsWon || 0) + (isFinalMatch && outcome === 'W' ? 1 : 0),
            biggestWin,
            biggestLoss,
            currentStreak,
            lastResults: nextResults,
        },
    };
}

/**
 * Builds live opponent context for the Dashboard Next Match card:
 * league position, recent form, unavailable players (injured/suspended) and H2H derby record.
 */
export function getOpponentContextSnapshot(gameState: GameState, opponent?: Team): OpponentContextSnapshot {
    if (!opponent) {
        return {
            position: null,
            points: null,
            form: [],
            unavailableCount: 0,
            unavailableNames: [],
            h2h: null,
            isDerby: false,
        };
    }

    const oppTable = gameState.leagueTables?.[opponent.leagueId] || [];
    const sorted = [...oppTable].sort(
        (a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
    );
    const rowIdx = sorted.findIndex(r => r.teamId === opponent.id);
    const row = rowIdx >= 0 ? sorted[rowIdx] : undefined;

    const unavailable = (opponent.squad || []).filter(p => p.isInjured || p.isSuspended);
    const unavailableNames = unavailable
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 2)
        .map(p => p.name);

    const derbyInfo = checkDerbyMatch(gameState.team, opponent);
    const h2h = gameState.rivalryHistory?.[opponent.id] || null;

    return {
        position: rowIdx >= 0 ? rowIdx + 1 : null,
        points: row ? row.points : null,
        form: (row?.form || []).slice(0, 5),
        unavailableCount: unavailable.length,
        unavailableNames,
        h2h,
        isDerby: derbyInfo.isDerby || Boolean(h2h?.isDerby),
        derbyName: derbyInfo.derbyName || h2h?.derbyName,
    };
}

export function isCupFinalMatch(match: Match, gameState: GameState): boolean {
    if (!match.isCupMatch) return false;
    return resolveMatchStageDetails(match, gameState).isFinal;
}
