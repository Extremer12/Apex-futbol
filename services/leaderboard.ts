import { GameMode } from '../types';
import { canSubmitToLeaderboard } from './squadRules';
import { supabase } from './supabase';

export interface LeaderboardEntry {
    id: string;
    managerName: string;
    teamName: string;
    season: number;
    trophiesCount: number;
    clubValue: number;
    fanApproval: number;
    boardConfidence: number;
    score: number;
    createdAt: string;
}

/**
 * Calculates a clean, readable presidential score (typically 100 – 15,000 pts)
 * based on trophies, club net worth, seasons managed, and political stability.
 */
export function calculatePresidentialScore(
    trophies: number,
    clubValue: number,
    fanApproval: number,
    boardConfidence: number,
    seasons: number
): number {
    // 120 points per official trophy won
    const trophyPoints = Math.max(0, trophies) * 120;
    // 1 point per €1M in club net worth (capped at 2,000 so wealth alone never beats silverware)
    const financialPoints = Math.min(2000, Math.max(0, Math.round(clubValue / 1_000_000)));
    // Convert calendar year (e.g. 2026..2035) into actual seasons managed if passed as a year
    const seasonsManaged = Math.max(1, seasons >= 1900 ? (seasons - 2025) : seasons);
    const seasonBonus = seasonsManaged * 40;
    // Political stability multiplier (0.60x to 1.20x)
    const clampedStability = Math.max(0, Math.min(200, (fanApproval || 0) + (boardConfidence || 0)));
    const politicalMultiplier = 0.6 + (clampedStability / 200) * 0.6;

    return Math.round((trophyPoints + financialPoints + seasonBonus) * politicalMultiplier);
}

export async function submitPresidentialScore(data: {
    managerName: string;
    teamName: string;
    season: number;
    trophiesCount: number;
    clubValue: number;
    fanApproval: number;
    boardConfidence: number;
    gameMode?: GameMode;
    careerId?: string;
}): Promise<boolean> {
    if (!canSubmitToLeaderboard(data.gameMode)) {
        return false;
    }

    // Use local cached session first to avoid unauthenticated HTTP roundtrips
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) {
        return false;
    }

    const score = calculatePresidentialScore(
        data.trophiesCount,
        data.clubValue,
        data.fanApproval,
        data.boardConfidence,
        data.season
    );

    const payload = {
        user_id: user.id,
        career_id: data.careerId || null,
        manager_name: data.managerName,
        team_name: data.teamName,
        season: data.season,
        trophies_count: data.trophiesCount,
        club_value: data.clubValue,
        fan_approval: data.fanApproval,
        board_confidence: data.boardConfidence,
        score,
    };

    const { error } = data.careerId
        ? await supabase.from('leaderboards').upsert(payload, { onConflict: 'user_id,career_id' })
        : await supabase.from('leaderboards').insert(payload);

    if (error) {
        console.error('Error submitting score to leaderboard:', error);
        return false;
    }
    return true;
}

export async function getGlobalLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
    const { data, error } = await supabase
        .from('leaderboards')
        .select('*')
        .order('score', { ascending: false })
        .limit(limit);

    if (error) {
        console.error('Error fetching leaderboard:', error);
        return [];
    }

    return (data || []).map((row) => ({
        id: row.id,
        managerName: row.manager_name,
        teamName: row.team_name,
        season: row.season,
        trophiesCount: row.trophies_count || 0,
        clubValue: Number(row.club_value) || 0,
        fanApproval: row.fan_approval || 50,
        boardConfidence: row.board_confidence || 50,
        score: row.score,
        createdAt: row.created_at,
    }));
}
