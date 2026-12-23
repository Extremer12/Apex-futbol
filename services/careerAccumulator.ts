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
    const baselineXp = Math.max(0, Math.round(calculateBaselinePresidentXp(state)));
    const rawCareerXp = Math.max(0, Math.round(state.playerProfile?.experience || 0));
    const plausibleMaxCareerXp = Math.round(
        baselineXp * 1.25 + Math.max(30, canonical.totalMatches * 0.6)
    );
    const xpEarned = rawCareerXp > 0 && rawCareerXp <= plausibleMaxCareerXp
        ? Math.max(baselineXp, rawCareerXp)
        : baselineXp;

    return {
        careerId,
        clubId: state.team.id,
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
 * Computes canonical baseline XP and plausible upper bound for a serialized career snapshot,
 * repairing any legacy-scale or duplicated XP values automatically.
 */
export function sanitizeCareerSnapshot(snap: CareerContributionSnapshot): CareerContributionSnapshot {
    const wins = Math.max(0, Math.round(snap.wins || 0));
    const draws = Math.max(0, Math.round(snap.draws || 0));
    const matches = Math.max(wins + draws, Math.round(snap.matches || 0));
    const worldTitles = Math.max(0, Math.round(snap.worldTitles || 0));
    const continentalTitles = Math.max(0, Math.round(snap.continentalTitles || 0));
    const leagueTitles = Math.max(0, Math.round(snap.leagueTitles || 0));
    const promotions = Math.max(0, Math.round(snap.promotions || 0));
    const cupTitles = Math.max(0, Math.round(snap.cupTitles || 0));
    const mandatesCompleted = Math.max(0, Math.round(snap.mandatesCompleted || 0));

    const canonicalBaseXp =
        wins * 2 +
        draws +
        worldTitles * 80 +
        continentalTitles * 60 +
        leagueTitles * 30 +
        promotions * 20 +
        cupTitles * 15 +
        mandatesCompleted * 25;

    const plausibleMaxXp = Math.round(
        canonicalBaseXp * 1.25 + Math.max(30, matches * 0.6)
    );
    const rawXp = Math.max(0, Math.round(snap.xpEarned || 0));
    const safeXp = rawXp > 0 && rawXp <= plausibleMaxXp
        ? Math.max(canonicalBaseXp, rawXp)
        : canonicalBaseXp;

    return {
        ...snap,
        xpEarned: safeXp,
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
    const sanitizedMap: Record<string, CareerContributionSnapshot> = {};
    for (const [cid, rawSnap] of Object.entries(snapshots)) {
        sanitizedMap[cid] = sanitizeCareerSnapshot(rawSnap);
    }

    const list = Object.values(sanitizedMap);
    if (list.length === 0) return { ...profile, careerSnapshots: sanitizedMap };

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
        careerSnapshots: sanitizedMap,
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
        experience: totalXp,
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
    if (!local && !cloud) return null;
    if (!local) {
        return cloud?.careerSnapshots
            ? recomputeProfileTotalsFromSnapshots(cloud, cloud.careerSnapshots)
            : cloud;
    }
    if (!cloud) {
        return local.careerSnapshots
            ? recomputeProfileTotalsFromSnapshots(local, local.careerSnapshots)
            : local;
    }

    const mergedSnapshots: Record<string, CareerContributionSnapshot> = {};
    for (const [cid, cSnap] of Object.entries(cloud.careerSnapshots || {})) {
        mergedSnapshots[cid] = sanitizeCareerSnapshot(cSnap);
    }
    for (const [cid, rawLocalSnap] of Object.entries(local.careerSnapshots || {})) {
        const localSnap = sanitizeCareerSnapshot(rawLocalSnap);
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
