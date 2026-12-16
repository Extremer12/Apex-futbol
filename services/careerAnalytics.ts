import { GameState, Match } from '../types';
import { computeClubNetWorth } from './economy/bankingAndFfp';

export interface DismissalDiagnosis {
    category: 'ffp' | 'political' | 'sporting';
    headline: string;
    reason: string;
}

export interface CanonicalCareerSummary {
    currentStintStartSeason: number;
    seasonsManagedInCycle: number;
    totalSeasonsManaged: number;
    currentStintTrophiesCount: number;
    totalCareerTrophiesCount: number;
    wins: number;
    draws: number;
    losses: number;
    totalMatches: number;
    winRate: number;
    cupMatchesPlayedThisSeason: number;
    netWorth: number;
    fanApprovalRating: number;
    boardConfidence: number;
    dismissalDiagnosis: DismissalDiagnosis;
}

function computeMatchOutcomeForTeam(m: Match, teamId: number): 'W' | 'D' | 'L' | null {
    if (!m.result) return null;
    if (m.homeTeamId !== teamId && m.awayTeamId !== teamId) return null;
    const isHome = m.homeTeamId === teamId;
    const myScore = isHome ? m.result.homeScore : m.result.awayScore;
    const oppScore = isHome ? m.result.awayScore : m.result.homeScore;
    if (myScore > oppScore) return 'W';
    if (myScore < oppScore) return 'L';
    return 'D';
}

export function buildDismissalDiagnosis(state: GameState): DismissalDiagnosis {
    const ffp = state.finances?.ffp;
    const fanRating = Math.round(state.fanApproval?.rating ?? 50);
    const wagePct = Math.round((ffp?.wageToRevenueRatio || 0) * 100);

    if (ffp?.status === 'ultimatum' || wagePct >= 85) {
        return {
            category: 'ffp',
            headline: 'Ultimátum de Solvencia y Fair Play Financiero',
            reason: `La masa salarial alcanzó el ${wagePct}% de los ingresos recurrentes${ffp?.reason ? ` (${ffp.reason})` : ''}, provocando la intervención económica de la Junta Directiva.`
        };
    }

    if (fanRating < 35) {
        return {
            category: 'political',
            headline: 'Pérdida de Respaldo en Asamblea de Socios',
            reason: `El apoyo social cayó al ${fanRating}% tras una serie de promesas y resultados adversos, forzando la revocación del mandato.`
        };
    }

    return {
        category: 'sporting',
        headline: 'Pérdida de Confianza de la Junta Directiva',
        reason: 'La Comisión Directiva resolvió finalizar el ciclo presidencial por incumplimiento de objetivos deportivos e institucionales.'
    };
}

/**
 * Single canonical source of truth for career totals, stint boundaries,
 * net worth, trophies, and dismissal diagnosis across GameOverScreen,
 * ProfileScreen, TrophyRoomScreen, and CareerDossier.
 */
export function computeCanonicalCareerSummary(state: GameState): CanonicalCareerSummary {
    const teamId = state.team.id;
    const allSeasons = state.seasonHistory || [];
    const pastStints = state.playerProfile?.careerStints || [];

    const firstArchivedForClub = allSeasons.find(s => s.userTeamId === teamId)?.season;
    const currentStintStartSeason =
        state.currentStintBaseline?.startSeason
        ?? firstArchivedForClub
        ?? state.mandate?.startYear
        ?? state.season;

    // Prior stints strictly before the current continuous stint
    const distinctPriorStints = pastStints.filter(
        s => s.clubId !== teamId || (s.endSeason ?? 0) < currentStintStartSeason
    );

    let wins = 0;
    let draws = 0;
    let losses = 0;
    let totalMatches = 0;
    let priorTrophies = 0;
    let priorSeasons = 0;

    for (const stint of distinctPriorStints) {
        wins += stint.wins || 0;
        draws += stint.draws || 0;
        losses += stint.losses || 0;
        totalMatches += stint.totalMatches || ((stint.wins || 0) + (stint.draws || 0) + (stint.losses || 0));
        priorTrophies += stint.trophiesWon?.length || 0;
        priorSeasons += stint.seasonsManaged || 0;
    }

    const currentClubArchived = allSeasons.filter(
        rec => rec.userTeamId === teamId && rec.season >= currentStintStartSeason
    );
    for (const rec of currentClubArchived) {
        wins += rec.userWon || 0;
        draws += rec.userDrawn || 0;
        losses += rec.userLost || 0;
        totalMatches += (rec.userWon || 0) + (rec.userDrawn || 0) + (rec.userLost || 0);
    }

    // Live season league matches
    const liveTable = state.leagueTables?.[state.team.leagueId] || [];
    const liveRow = liveTable.find(r => r.teamId === teamId);
    const currentSeasonAlreadyArchived = currentClubArchived.some(rec => rec.season === state.season);

    if (liveRow && !currentSeasonAlreadyArchived) {
        wins += liveRow.won || 0;
        draws += liveRow.drawn || 0;
        losses += liveRow.lost || 0;
        totalMatches += liveRow.played || 0;
    }

    // Live season cup matches played by user
    let cupMatchesPlayedThisSeason = 0;
    if (!currentSeasonAlreadyArchived) {
        for (const m of state.schedule || []) {
            if (!m.isCupMatch || !m.result) continue;
            const outcome = computeMatchOutcomeForTeam(m, teamId);
            if (!outcome) continue;
            cupMatchesPlayedThisSeason++;
            totalMatches++;
            if (outcome === 'W') wins++;
            else if (outcome === 'D') draws++;
            else losses++;
        }
    }

    const hasLiveMatches = (liveRow?.played || 0) > 0 || cupMatchesPlayedThisSeason > 0;
    const seasonsManagedInCycle = Math.max(
        1,
        currentClubArchived.length + (hasLiveMatches && !currentSeasonAlreadyArchived ? 1 : 0)
    );
    const totalSeasonsManaged = Math.max(1, priorSeasons + seasonsManagedInCycle);

    const currentStintTrophiesCount = (state.team.trophyCabinet || []).length;
    const totalCareerTrophiesCount = priorTrophies + currentStintTrophiesCount;
    const winRate = totalMatches > 0 ? Math.round((wins / totalMatches) * 100) : 0;

    const netWorth = computeClubNetWorth({
        balance: state.finances?.balance ?? 0,
        team: state.team,
        stadium: state.stadium,
        activeLoans: state.finances?.activeLoans || [],
    });

    const fanApprovalRating = Math.round(state.fanApproval?.rating ?? 50);
    const boardConfidence = Math.round(state.boardConfidence ?? 0);

    return {
        currentStintStartSeason,
        seasonsManagedInCycle,
        totalSeasonsManaged,
        currentStintTrophiesCount,
        totalCareerTrophiesCount,
        wins,
        draws,
        losses,
        totalMatches,
        winRate,
        cupMatchesPlayedThisSeason,
        netWorth,
        fanApprovalRating,
        boardConfidence,
        dismissalDiagnosis: buildDismissalDiagnosis(state),
    };
}
