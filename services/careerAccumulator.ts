import { CareerContributionSnapshot, GameState, PlayerProfile } from '../types';
import { computeCanonicalCareerSummary } from './careerAnalytics';
import { computeClubNetWorth } from './economy';
import { calculateBaselinePresidentXp } from './presidentialProgression';

export type TrophyHierarchyCategory = 'world' | 'continental' | 'league' | 'promotion' | 'cup';

export function classifyTrophyHierarchy(name: string, type?: string): TrophyHierarchyCategory {
    const n = (name || '').toLowerCase();
    if (/mundial de clubes|club world cup|intercontinental/.test(n)) return 'world';
    if (/libertadores|champions league/.test(n)) return 'continental';
    if (/ascenso|reducido|playoff|promocion|promoción|championship|segunda|serie b|2\. bundesliga|ligue 2|primera b|intermedia|expansión|eerstedivisie|portugal 2/.test(n)) {
        return 'promotion';
    }
    if (type === 'league' || /apertura|clausura|liga|premier|bundesliga|serie a|ligue 1|brasileir|eredivisie|primeira|mls cup/.test(n)) {
        return 'league';
    }
    return 'cup';
}

/**
 * Extracts a deterministic, reload-safe contribution snapshot for a single career (`careerId`).
 */
export function buildCareerContributionSnapshot(state: GameState): CareerContributionSnapshot {
    const canonical = computeCanonicalCareerSummary(state);
    const careerId = state.careerId || `career_legacy_${state.team.id}_${state.currentStintBaseline?.startSeason || state.season}`;

    const cabinet = state.team.trophyCabinet || [];
    let leagueTitles = 0;
    let cupTitles = 0;
    let continentalTitles = 0;
    let worldTitles = 0;
    let promotions = 0;

    for (const t of cabinet) {
        const cat = classifyTrophyHierarchy(t.name, t.type);
        if (cat === 'world') worldTitles++;
        else if (cat === 'continental') continentalTitles++;
        else if (cat === 'promotion') promotions++;
        else if (cat === 'league') leagueTitles++;
        else cupTitles++;
    }

    const pastStints = state.playerProfile?.careerStints || [];
    const clubsSet = new Set<string>([state.team.name]);
    for (const s of pastStints) {
        if (s.clubName) clubsSet.add(s.clubName);
    }

    const currentNetWorth = computeClubNetWorth({
        balance: state.finances.balance,
        team: state.team,
        stadium: state.stadium,
        activeLoans: state.finances.activeLoans || [],
    });

    const mandatesCompleted = Math.max(0, (state.mandate?.totalMandates || 1) - 1);
    const xpEarned = Math.max(
        calculateBaselinePresidentXp(state),
        Math.round(state.playerProfile?.experience || 0)
    );

    return {
        careerId,
        clubName: state.team.name,
        lastSeason: state.season,
        matches: canonical.totalMatches,
        wins: canonical.wins,
        draws: canonical.draws,
        losses: canonical.losses,
        trophiesTotal: leagueTitles + cupTitles + continentalTitles + worldTitles + promotions,
        leagueTitles,
        cupTitles,
        continentalTitles,
        worldTitles,
        promotions,
        mandatesCompleted,
        electionsWon: mandatesCompleted,
        clubsManaged: Array.from(clubsSet),
        peakNetWorth: Math.round(currentNetWorth),
        xpEarned,
        updatedAt: new Date().toISOString(),
    };
}

/**
 * Recomputes global multi-career totals on `PlayerProfile` from its `careerSnapshots` map.
 * Completely idempotent: reloading or re-saving the same career never double-counts.
 */
export function recomputeProfileTotalsFromSnapshots(
    profile: PlayerProfile,
    snapshots: Record<string, CareerContributionSnapshot>
): PlayerProfile {
    const list = Object.values(snapshots);
    if (list.length === 0) return { ...profile, careerSnapshots: snapshots };

    let totalMatches = 0;
    let careerWins = 0;
    let careerDraws = 0;
    let careerLosses = 0;
    let trophiesTotal = 0;
    let leagueTitles = 0;
    let cupTitles = 0;
    let continentalTitles = 0;
    let worldTitles = 0;
    let promotions = 0;
    let mandatesCompleted = 0;
    let electionsWon = 0;
    let peakNetWorth = 0;
    let totalXp = 0;
    const clubsSet = new Set<string>(profile.clubsManaged || []);

    for (const snap of list) {
        totalMatches += snap.matches || 0;
        careerWins += snap.wins || 0;
        careerDraws += snap.draws || 0;
        careerLosses += snap.losses || 0;
        trophiesTotal += snap.trophiesTotal || 0;
        leagueTitles += snap.leagueTitles || 0;
        cupTitles += snap.cupTitles || 0;
        continentalTitles += snap.continentalTitles || 0;
        worldTitles += snap.worldTitles || 0;
        promotions += snap.promotions || 0;
        mandatesCompleted += snap.mandatesCompleted || 0;
        electionsWon += snap.electionsWon || 0;
        peakNetWorth = Math.max(peakNetWorth, snap.peakNetWorth || 0);
        totalXp += snap.xpEarned || 0;
        for (const c of snap.clubsManaged || []) clubsSet.add(c);
    }

    return {
        ...profile,
        careerSnapshots: snapshots,
        totalMatches,
        careerWins,
        careerDraws,
        careerLosses,
        trophiesTotal,
        leagueTitles,
        cupTitles,
        continentalTitles,
        worldTitles,
        promotions,
        mandatesCompleted,
        electionsWon,
        clubsManaged: Array.from(clubsSet),
        peakNetWorth,
        experience: Math.max(profile.experience || 0, totalXp),
        updatedAt: new Date().toISOString(),
    };
}

export function mergeCareerSnapshotIntoProfile(
    profile: PlayerProfile,
    incoming: CareerContributionSnapshot
): PlayerProfile {
    const prevSnapshots = { ...(profile.careerSnapshots || {}) };
    const prev = prevSnapshots[incoming.careerId];
    prevSnapshots[incoming.careerId] = {
        ...incoming,
        peakNetWorth: Math.max(prev?.peakNetWorth || 0, incoming.peakNetWorth || 0),
        clubsManaged: Array.from(new Set([...(prev?.clubsManaged || []), ...(incoming.clubsManaged || [])])),
    };
    return recomputeProfileTotalsFromSnapshots(profile, prevSnapshots);
}

/**
 * Merges local and cloud official president profiles without losing any career progress.
 */
export function mergeOfficialProfiles(
    local: PlayerProfile | null,
    cloud: PlayerProfile | null
): PlayerProfile | null {
    if (!local) return cloud;
    if (!cloud) return local;

    const mergedSnapshots: Record<string, CareerContributionSnapshot> = {
        ...(cloud.careerSnapshots || {}),
    };
    for (const [cid, localSnap] of Object.entries(local.careerSnapshots || {})) {
        const cloudSnap = mergedSnapshots[cid];
        if (!cloudSnap) {
            mergedSnapshots[cid] = localSnap;
        } else {
            const pickLocal =
                localSnap.matches > cloudSnap.matches ||
                (localSnap.matches === cloudSnap.matches && localSnap.xpEarned >= cloudSnap.xpEarned);
            const chosen = pickLocal ? localSnap : cloudSnap;
            mergedSnapshots[cid] = {
                ...chosen,
                peakNetWorth: Math.max(localSnap.peakNetWorth || 0, cloudSnap.peakNetWorth || 0),
                clubsManaged: Array.from(new Set([...(localSnap.clubsManaged || []), ...(cloudSnap.clubsManaged || [])])),
            };
        }
    }

    const useLocalMeta = (local.updatedAt || '') >= (cloud.updatedAt || '');
    const baseMeta = useLocalMeta ? local : cloud;
    return recomputeProfileTotalsFromSnapshots(baseMeta, mergedSnapshots);
}
