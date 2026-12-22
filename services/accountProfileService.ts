import { GameState, PlayerProfile } from '../types';
import {
    buildCareerContributionSnapshot,
    mergeCareerSnapshotIntoProfile,
    mergeOfficialProfiles,
} from './careerAccumulator';

const PROFILE_STORAGE_PREFIX = 'apex_official_president_profile_v1_';
const LEGACY_PROFILE_KEY = 'apex_last_player_profile';

export function getOfficialProfileStorageKey(userId?: string | null): string {
    return `${PROFILE_STORAGE_PREFIX}${userId || 'local'}`;
}

/**
 * Compresses an uploaded president avatar DataURL to a lightweight 160x160 JPEG (~6-12 KB)
 * so localStorage and Supabase profile sync remain fast and well within quota.
 */
export async function optimizePresidentPhotoDataUrl(dataUrl: string): Promise<string> {
    if (!dataUrl || !dataUrl.startsWith('data:image/') || typeof document === 'undefined') {
        return dataUrl;
    }
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            try {
                const size = 160;
                const canvas = document.createElement('canvas');
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    resolve(dataUrl);
                    return;
                }
                const minSide = Math.min(img.width, img.height);
                const sx = Math.max(0, (img.width - minSide) / 2);
                const sy = Math.max(0, (img.height - minSide) / 2);
                ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
                const compressed = canvas.toDataURL('image/jpeg', 0.78);
                resolve(compressed.length < dataUrl.length ? compressed : dataUrl);
            } catch {
                resolve(dataUrl);
            }
        };
        img.onerror = () => resolve(dataUrl);
        img.src = dataUrl;
    });
}

export function getOfficialPresidentProfile(userId?: string | null): PlayerProfile | null {
    if (typeof localStorage === 'undefined') return null;
    try {
        const key = getOfficialProfileStorageKey(userId);
        const raw = localStorage.getItem(key);
        if (raw) {
            const parsed = JSON.parse(raw) as PlayerProfile;
            if (parsed && parsed.name) return parsed;
        }
        // Seamless one-time migration from legacy key or local key when signing in
        const fallbackRaw =
            (userId ? localStorage.getItem(getOfficialProfileStorageKey(null)) : null) ||
            localStorage.getItem(LEGACY_PROFILE_KEY);
        if (fallbackRaw) {
            const parsed = JSON.parse(fallbackRaw) as PlayerProfile;
            if (parsed && parsed.name) {
                const normalized: PlayerProfile = {
                    ...parsed,
                    accountProfileId: userId || parsed.accountProfileId || 'local',
                    experience: parsed.experience ?? 0,
                    style: parsed.style || 'Equilibrado',
                };
                localStorage.setItem(key, JSON.stringify(normalized));
                return normalized;
            }
        }
    } catch {
        // Ignore malformed storage
    }
    return null;
}

export function saveOfficialPresidentProfile(
    profile: PlayerProfile,
    userId?: string | null
): PlayerProfile {
    const normalized: PlayerProfile = {
        ...profile,
        accountProfileId: userId || profile.accountProfileId || 'local',
        experience: profile.experience ?? 0,
        style: profile.style || 'Equilibrado',
        updatedAt: new Date().toISOString(),
    };

    if (typeof localStorage !== 'undefined') {
        try {
            localStorage.setItem(getOfficialProfileStorageKey(userId), JSON.stringify(normalized));
            localStorage.setItem(LEGACY_PROFILE_KEY, JSON.stringify(normalized));
        } catch {
            // Quota fallback without photo if oversized
            try {
                const slim = { ...normalized, photo: undefined };
                localStorage.setItem(getOfficialProfileStorageKey(userId), JSON.stringify(slim));
            } catch {
                // Ignore
            }
        }
    }

    if (userId && typeof window !== 'undefined') {
        const safeAvatar = normalized.photo && normalized.photo.length <= 25_000
            ? normalized.photo
            : undefined;
        const cloudPayload = {
            ...normalized,
            photo: safeAvatar || (normalized.photo && normalized.photo.startsWith('http') ? normalized.photo : undefined),
        };
        void import('./supabase').then(({ supabase }) =>
            supabase
                .from('profiles')
                .update({
                    full_name: normalized.name,
                    ...(safeAvatar ? { avatar_url: safeAvatar } : {}),
                    president_career_data: cloudPayload as any,
                    updated_at: new Date().toISOString(),
                })
                .eq('id', userId)
                .then(({ error }) => {
                    if (error) {
                        console.warn('No se pudo sincronizar perfil en Supabase:', error.message);
                    }
                })
        );
    }

    return normalized;
}

/**
 * Idempotently syncs the current Realistic career's stats, trophies, mandates & peak net worth
 * into the user's single Official President Profile (localStorage + Supabase).
 */
export function syncCareerToOfficialProfile(
    gameState: GameState | null | undefined,
    userId?: string | null
): PlayerProfile | null {
    if (!gameState || gameState.gameMode === 'FREE') return null;

    const baseProfile =
        getOfficialPresidentProfile(userId) ||
        gameState.playerProfile ||
        { name: 'Presidente', experience: 0, style: 'Equilibrado' };

    const snapshot = buildCareerContributionSnapshot(gameState);
    const merged = mergeCareerSnapshotIntoProfile(baseProfile, snapshot);
    return saveOfficialPresidentProfile(merged, userId);
}

/**
 * Hydrates and merges local + cloud president career data on login/device switch.
 */
export function hydrateOfficialProfileFromCloud(
    cloudAuthProfile: { full_name?: string | null; avatar_url?: string | null; president_career_data?: unknown } | null | undefined,
    userId?: string | null
): PlayerProfile | null {
    const local = getOfficialPresidentProfile(userId);
    const cloudRaw = cloudAuthProfile?.president_career_data as PlayerProfile | null | undefined;
    const cloudProfile: PlayerProfile | null = cloudRaw && cloudRaw.name
        ? cloudRaw
        : cloudAuthProfile?.full_name
            ? {
                name: cloudAuthProfile.full_name,
                nationality: 'Argentina',
                age: 38,
                style: 'Equilibrado',
                experience: 0,
                photo: cloudAuthProfile.avatar_url || undefined,
            }
            : null;

    const merged = mergeOfficialProfiles(local, cloudProfile);
    if (!merged) return null;
    return saveOfficialPresidentProfile(merged, userId);
}
