import { GameMode, PlayerProfile } from '../types';
import { getOfficialPresidentProfile } from './accountProfileService';
import { getPresidentLevelInfo } from './presidentialProgression';
import { canSubmitToLeaderboard } from './squadRules';
const getSupabase = async () => (await import('./supabase')).supabase;

export interface LeaderboardEntry {
    id: string;
    userId?: string;
    managerName: string;
    teamName: string;
    season: number;
    trophiesCount: number;
    clubValue: number;
    fanApproval: number;
    boardConfidence: number;
    score: number;
    createdAt: string;
    avatarUrl?: string;
    nationality?: string;
    presidentLevel: number;
    presidentXp: number;
    winsCount: number;
    leagueTitles: number;
    internationalTitles: number;
    mandatesCompleted: number;
}

/**
 * Computes Official APEX President Ranking Score (matches server-side SQL trigger enforce_leaderboard_score).
 */
export function calculateOfficialProfileScore(profile: Partial<PlayerProfile>): number {
    const xp = Math.max(0, Math.min(50000, Math.round(profile.experience || 0)));
    const level = getPresidentLevelInfo(xp).level;
    const wins = Math.max(0, Math.min(20000, profile.careerWins || 0));
    const intl = Math.max(0, Math.min(500, (profile.continentalTitles || 0) + (profile.worldTitles || 0)));
    const leagues = Math.max(0, Math.min(500, profile.leagueTitles || 0));
    const trophies = Math.max(0, Math.min(2000, profile.trophiesTotal || 0));
    const other = Math.max(0, trophies - intl - leagues);
    const mandates = Math.max(0, Math.min(500, profile.mandatesCompleted || 0));

    return Math.max(
        0,
        Math.round(
            xp * 0.4 +
            level * 25 +
            intl * 220 +
            leagues * 120 +
            other * 45 +
            mandates * 60 +
            wins * 3
        )
    );
}

/**
 * Legacy single-stint score helper kept for SeasonEnd/GameOver display parity.
 */
export function calculatePresidentialScore(
    trophies: number,
    clubValue: number,
    fanApproval: number,
    boardConfidence: number,
    seasons: number
): number {
    const trophyPoints = Math.max(0, trophies) * 120;
    const financialPoints = Math.min(2000, Math.max(0, Math.round(clubValue / 1_000_000)));
    const seasonsManaged = Math.max(1, seasons >= 1900 ? (seasons - 2025) : seasons);
    const seasonBonus = seasonsManaged * 40;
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

    const supabase = await getSupabase();
    const { data: { session } } = await supabase.auth.getSession();
    const user = session?.user;
    if (!user) {
        return false;
    }

    const official = getOfficialPresidentProfile(user.id);
    const xp = Math.round(official?.experience || 0);
    const level = getPresidentLevelInfo(xp).level;
    const intl = (official?.continentalTitles || 0) + (official?.worldTitles || 0);
    const leagues = official?.leagueTitles || 0;
    const totalTrophies = Math.max(data.trophiesCount, official?.trophiesTotal || 0);
    const wins = official?.careerWins || 0;
    const mandates = official?.mandatesCompleted || 0;

    const score = official
        ? calculateOfficialProfileScore({
            ...official,
            trophiesTotal: totalTrophies,
        })
        : calculatePresidentialScore(
            data.trophiesCount,
            data.clubValue,
            data.fanApproval,
            data.boardConfidence,
            data.season
        );

    const safeAvatar = official?.photo && official.photo.length <= 25_000
        ? official.photo
        : null;

    const payload = {
        user_id: user.id,
        manager_name: official?.name || data.managerName,
        team_name: data.teamName,
        season: data.season,
        trophies_count: totalTrophies,
        club_value: data.clubValue,
        fan_approval: data.fanApproval,
        board_confidence: data.boardConfidence,
        avatar_url: safeAvatar,
        nationality: official?.nationality || 'Argentina',
        president_level: level,
        president_xp: xp,
        wins_count: wins,
        league_titles: leagues,
        international_titles: intl,
        mandates_completed: mandates,
        score,
    };

    const { error } = await supabase
        .from('leaderboards')
        .upsert(payload, { onConflict: 'user_id' });

    if (error) {
        console.error('Error submitting score to leaderboard:', error);
        return false;
    }
    return true;
}

function mapLeaderboardRow(row: any): LeaderboardEntry {
    return {
        id: row.id,
        userId: row.user_id,
        managerName: row.manager_name,
        teamName: row.team_name,
        season: row.season,
        trophiesCount: row.trophies_count || 0,
        clubValue: Number(row.club_value) || 0,
        fanApproval: row.fan_approval || 50,
        boardConfidence: row.board_confidence || 50,
        score: row.score || 0,
        createdAt: row.created_at,
        avatarUrl: row.avatar_url || undefined,
        nationality: row.nationality || 'Argentina',
        presidentLevel: row.president_level || 1,
        presidentXp: row.president_xp || 0,
        winsCount: row.wins_count || 0,
        leagueTitles: row.league_titles || 0,
        internationalTitles: row.international_titles || 0,
        mandatesCompleted: row.mandates_completed || 0,
    };
}

export async function getGlobalLeaderboard(limit = 50): Promise<LeaderboardEntry[]> {
    const supabase = await getSupabase();
    const { data, error } = await supabase
        .from('leaderboards')
        .select('*')
        .order('score', { ascending: false })
        .limit(limit);

    if (error) {
        console.error('Error fetching leaderboard:', error);
        return [];
    }

    return (data || []).map(mapLeaderboardRow);
}

export async function getGlobalLeaderboardWithUserRank(limit = 50): Promise<{
    entries: LeaderboardEntry[];
    currentUserId: string | null;
    userRank: { rank: number; entry: LeaderboardEntry } | null;
}> {
    const supabase = await getSupabase();
    const [{ data: { session } }, entries] = await Promise.all([
        supabase.auth.getSession(),
        getGlobalLeaderboard(limit),
    ]);
    const currentUserId = session?.user?.id || null;
    if (!currentUserId) {
        return { entries, currentUserId: null, userRank: null };
    }

    const idx = entries.findIndex(e => e.userId === currentUserId);
    if (idx >= 0) {
        return {
            entries,
            currentUserId,
            userRank: { rank: idx + 1, entry: entries[idx] },
        };
    }

    const { data: ownRow } = await supabase
        .from('leaderboards')
        .select('*')
        .eq('user_id', currentUserId)
        .maybeSingle();

    if (!ownRow) {
        return { entries, currentUserId, userRank: null };
    }

    const mapped = mapLeaderboardRow(ownRow);
    const { count } = await supabase
        .from('leaderboards')
        .select('*', { count: 'exact', head: true })
        .gt('score', mapped.score);

    return {
        entries,
        currentUserId,
        userRank: { rank: (count || entries.length) + 1, entry: mapped },
    };
}

/**
 * Builds a fallback PlayerProfile immediately from a LeaderboardEntry so the UI opens with zero delay.
 */
export function buildProfileFromLeaderboardEntry(entry: LeaderboardEntry): PlayerProfile {
    const otherCups = Math.max(
        0,
        (entry.trophiesCount || 0) - (entry.leagueTitles || 0) - (entry.internationalTitles || 0)
    );
    return {
        name: entry.managerName || 'Presidente',
        nationality: entry.nationality || 'Argentina',
        photo: entry.avatarUrl,
        style: 'Equilibrado',
        experience: entry.presidentXp || 0,
        careerWins: entry.winsCount || 0,
        totalMatches: entry.winsCount || 0,
        trophiesTotal: entry.trophiesCount || 0,
        leagueTitles: entry.leagueTitles || 0,
        continentalTitles: entry.internationalTitles || 0,
        worldTitles: 0,
        cupTitles: otherCups,
        promotions: 0,
        mandatesCompleted: entry.mandatesCompleted || 0,
        electionsWon: entry.mandatesCompleted || 0,
        clubsManaged: entry.teamName ? [entry.teamName] : [],
        peakNetWorth: entry.clubValue || 0,
    };
}

/**
 * Fetches another president's full non-PII public profile (trophies, career breakdown, clubs & prestige).
 */
export async function getPublicPresidentProfile(entry: LeaderboardEntry): Promise<PlayerProfile> {
    const fallback = buildProfileFromLeaderboardEntry(entry);
    if (!entry.userId) return fallback;

    try {
        const supabase = await getSupabase();
        const { data, error } = await supabase.rpc('get_public_president_profile', {
            p_user_id: entry.userId,
        });

        if (error || !data || typeof data !== 'object') {
            return fallback;
        }

        const raw = data as Record<string, any>;
        const wins = typeof raw.careerWins === 'number' ? raw.careerWins : (entry.winsCount || 0);
        const draws = typeof raw.careerDraws === 'number' ? raw.careerDraws : 0;
        const losses = typeof raw.careerLosses === 'number' ? raw.careerLosses : 0;
        const totalMatches = typeof raw.totalMatches === 'number'
            ? raw.totalMatches
            : wins + draws + losses;

        return {
            ...fallback,
            name: typeof raw.managerName === 'string' && raw.managerName ? raw.managerName : fallback.name,
            nationality: typeof raw.nationality === 'string' && raw.nationality ? raw.nationality : fallback.nationality,
            photo: typeof raw.avatarUrl === 'string' && raw.avatarUrl ? raw.avatarUrl : fallback.photo,
            age: typeof raw.age === 'number' ? raw.age : undefined,
            style: typeof raw.style === 'string' && raw.style ? raw.style : fallback.style,
            experience: typeof raw.presidentXp === 'number' ? raw.presidentXp : fallback.experience,
            totalMatches,
            careerWins: wins,
            careerDraws: draws,
            careerLosses: losses,
            trophiesTotal: typeof raw.trophiesCount === 'number' ? raw.trophiesCount : fallback.trophiesTotal,
            leagueTitles: typeof raw.leagueTitles === 'number' ? raw.leagueTitles : fallback.leagueTitles,
            continentalTitles: typeof raw.continentalTitles === 'number' ? raw.continentalTitles : fallback.continentalTitles,
            worldTitles: typeof raw.worldTitles === 'number' ? raw.worldTitles : 0,
            cupTitles: typeof raw.cupTitles === 'number' ? raw.cupTitles : fallback.cupTitles,
            promotions: typeof raw.promotions === 'number' ? raw.promotions : 0,
            mandatesCompleted: typeof raw.mandatesCompleted === 'number' ? raw.mandatesCompleted : fallback.mandatesCompleted,
            electionsWon: typeof raw.electionsWon === 'number' ? raw.electionsWon : fallback.electionsWon,
            peakNetWorth: typeof raw.peakNetWorth === 'number' ? raw.peakNetWorth : fallback.peakNetWorth,
            clubsManaged: Array.isArray(raw.clubsManaged) ? raw.clubsManaged : fallback.clubsManaged,
            careerSnapshots: raw.careerSnapshots && typeof raw.careerSnapshots === 'object'
                ? raw.careerSnapshots
                : undefined,
        };
    } catch {
        return fallback;
    }
}
