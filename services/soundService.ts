import { MUSIC_PLAYLIST, MusicTrack, SFX_CATALOG, SfxId } from '../data/audioCatalog';

/**
 * Hybrid Web Audio Engine for Apex Football AI:
 * - Layer 1: Zero-latency Web Audio API SFX (preloaded MP3 AudioBuffers with leading-silence trim + synth fallback)
 * - Layer 2: Web Audio API Music Director ("Apex Trax") using AudioBufferSourceNode + GainNode
 *   (No HTMLAudioElement -> prevents OS lock-screen / notification-shade media controls on mobile,
 *    and guarantees instant hardware-level AudioContext.suspend() when backgrounding the app).
 */

export type AudioScene = 'menu' | 'pre_match' | 'match_live' | 'penalties' | 'celebration';

export interface AudioStateSnapshot {
    soundEnabled: boolean;
    sfxVolume: number;
    musicEnabled: boolean;
    musicVolume: number;
    shuffleEnabled: boolean;
    enabledTrackIds: string[];
    currentTrack: MusicTrack | null;
    isPlaying: boolean;
    scene: AudioScene;
    unlocked: boolean;
}

const SOUND_STORAGE_KEY = 'apex_sound_enabled';
const SFX_VOLUME_KEY = 'apex_sfx_volume';
const MUSIC_ENABLED_KEY = 'apex_music_enabled';
const MUSIC_VOLUME_KEY = 'apex_music_volume';
const MUSIC_SHUFFLE_KEY = 'apex_music_shuffle';
const MUSIC_TRACKS_KEY = 'apex_music_enabled_tracks';

const DEFAULT_SFX_VOLUME = 0.78;
const DEFAULT_MUSIC_VOLUME = 0.42;

let audioCtx: AudioContext | null = null;
const decodedSfxCache = new Map<SfxId, { buffer: AudioBuffer; trimStartSec: number }>();
const pendingSfxLoads = new Map<SfxId, Promise<{ buffer: AudioBuffer; trimStartSec: number } | null>>();
const failedSfxIds = new Set<SfxId>();

// Music Web Audio state (kept small in memory: max 3 decoded tracks)
const decodedMusicCache = new Map<string, AudioBuffer>();
const pendingMusicLoads = new Map<string, Promise<AudioBuffer | null>>();
let musicSourceNode: AudioBufferSourceNode | null = null;
let musicGainNode: GainNode | null = null;
let musicStartCtxTime = 0;
let musicStartOffsetSec = 0;
let musicPausedOffsetSec = 0;
let musicPausedTrackId: string | null = null;
let musicLoadSeq = 0;
let fadeOutTimerId: number | null = null;

// Optional long SFX nodes (stinger / anthem / crowd ambient)
let activeStingerSource: AudioBufferSourceNode | null = null;
let activeAnthemSource: AudioBufferSourceNode | null = null;
let crowdSourceNode: AudioBufferSourceNode | null = null;
let crowdGainNode: GainNode | null = null;
let crowdAmbientWanted = false;

let currentScene: AudioScene = 'menu';
let currentTrackIndex = 0;
let isMusicActuallyPlaying = false;
let isMusicLoading = false;
let userManuallyPaused = false;
let isAudioUnlocked = false;
let isAppBackgrounded = false;
let wasPlayingBeforeHide = false;
let preloadStarted = false;
let globalListenerInstalled = false;

const lastSfxPlayedAt = new Map<SfxId | 'whistle' | 'goal', number>();
let suppressGenericClickUntil = 0;

const listeners = new Set<() => void>();

function clamp01(value: number): number {
    if (!Number.isFinite(value)) return 0.5;
    return Math.min(1, Math.max(0, value));
}

/** Converts a 0..1 UI slider value into a perceptual Web Audio amplitude gain (quadratic curve). */
function toPerceptualGain(sliderValue: number): number {
    const v = clamp01(sliderValue);
    if (v <= 0.001) return 0;
    return v * v;
}

function readBool(key: string, fallback: boolean): boolean {
    if (typeof window === 'undefined') return fallback;
    try {
        const raw = localStorage.getItem(key);
        if (raw === null) return fallback;
        return raw !== 'false';
    } catch {
        return fallback;
    }
}

function readFloat(key: string, fallback: number): number {
    if (typeof window === 'undefined') return fallback;
    try {
        const raw = localStorage.getItem(key);
        if (raw === null) return fallback;
        const parsed = Number.parseFloat(raw);
        return Number.isFinite(parsed) ? clamp01(parsed) : fallback;
    } catch {
        return fallback;
    }
}

function writeStorage(key: string, value: string): void {
    if (typeof window === 'undefined') return;
    try {
        localStorage.setItem(key, value);
    } catch {
        // ignore storage quota errors
    }
}

function readEnabledTrackIds(): string[] {
    const allIds = MUSIC_PLAYLIST.map(t => t.id);
    if (typeof window === 'undefined') return allIds;
    try {
        const raw = localStorage.getItem(MUSIC_TRACKS_KEY);
        if (!raw) return allIds;
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) return allIds;
        const valid = parsed.filter((id): id is string => typeof id === 'string' && allIds.includes(id));
        return valid.length > 0 ? valid : allIds;
    } catch {
        return allIds;
    }
}

let cachedSnapshot: AudioStateSnapshot | null = null;

function notifyListeners(): void {
    cachedSnapshot = null;
    listeners.forEach(fn => {
        try {
            fn();
        } catch {
            // ignore subscriber errors
        }
    });
}

export function getAudioSnapshot(): AudioStateSnapshot {
    if (cachedSnapshot) return cachedSnapshot;
    const enabledTrackIds = readEnabledTrackIds();
    const currentTrack = MUSIC_PLAYLIST[currentTrackIndex] || MUSIC_PLAYLIST[0] || null;
    cachedSnapshot = {
        soundEnabled: isSoundEnabled(),
        sfxVolume: getSfxVolume(),
        musicEnabled: isMusicEnabled(),
        musicVolume: getMusicVolume(),
        shuffleEnabled: isShuffleEnabled(),
        enabledTrackIds,
        currentTrack,
        isPlaying: isMusicActuallyPlaying,
        scene: currentScene,
        unlocked: isAudioUnlocked,
    };
    return cachedSnapshot;
}

export function subscribeAudioState(listener: () => void): () => void {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function getAudioContext(resumeIfActive = true): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
        audioCtx = new Ctx();
    }
    if (resumeIfActive && !isAppBackgrounded && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
    return audioCtx;
}

/**
 * Scans PCM samples to skip encoder padding / leading silence for zero-latency clicks.
 */
function detectLeadingSilenceSec(buffer: AudioBuffer, threshold = 0.008): number {
    const data = buffer.getChannelData(0);
    const maxScan = Math.min(data.length, Math.floor(buffer.sampleRate * 0.25));
    for (let i = 0; i < maxScan; i++) {
        if (Math.abs(data[i]) >= threshold) {
            return Math.max(0, (i / buffer.sampleRate) - 0.004);
        }
    }
    return 0;
}

async function loadSfxBuffer(id: SfxId): Promise<{ buffer: AudioBuffer; trimStartSec: number } | null> {
    const spec = SFX_CATALOG[id];
    if (!spec || spec.hasAssetFile === false || failedSfxIds.has(id)) return null;

    const cached = decodedSfxCache.get(id);
    if (cached) return cached;

    const existingPromise = pendingSfxLoads.get(id);
    if (existingPromise) return existingPromise;

    const ctx = getAudioContext(false);
    if (!ctx || typeof fetch === 'undefined') return null;

    const promise = fetch(spec.url)
        .then(res => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.arrayBuffer();
        })
        .then(ab => ctx.decodeAudioData(ab))
        .then(buffer => {
            const entry = {
                buffer,
                trimStartSec: spec.trimSilence ? detectLeadingSilenceSec(buffer) : 0,
            };
            decodedSfxCache.set(id, entry);
            return entry;
        })
        .catch(() => {
            failedSfxIds.add(id);
            return null;
        })
        .finally(() => {
            pendingSfxLoads.delete(id);
        });

    pendingSfxLoads.set(id, promise);
    return promise;
}

function preloadCoreSfx(): void {
    if (preloadStarted || typeof window === 'undefined') return;
    preloadStarted = true;
    (Object.keys(SFX_CATALOG) as SfxId[]).forEach(id => {
        if (SFX_CATALOG[id].preloadBuffer && SFX_CATALOG[id].hasAssetFile !== false) {
            void loadSfxBuffer(id);
        }
    });
}

// --- Settings Getters / Setters ---

export function isSoundEnabled(): boolean {
    return readBool(SOUND_STORAGE_KEY, true);
}

export function setSoundEnabled(enabled: boolean): void {
    writeStorage(SOUND_STORAGE_KEY, String(enabled));
    if (!enabled) {
        stopMatchTunnelStinger();
        stopTrophyFanfare();
        stopCrowdAmbient();
    }
    notifyListeners();
}

export function getSfxVolume(): number {
    return readFloat(SFX_VOLUME_KEY, DEFAULT_SFX_VOLUME);
}

export function setSfxVolume(volume: number): void {
    const next = clamp01(volume);
    writeStorage(SFX_VOLUME_KEY, next.toFixed(2));
    if (crowdGainNode && audioCtx) {
        crowdGainNode.gain.setValueAtTime(
            clamp01(SFX_CATALOG.crowdAmbient.gain * toPerceptualGain(next)),
            audioCtx.currentTime
        );
    }
    notifyListeners();
}

export function isMusicEnabled(): boolean {
    return readBool(MUSIC_ENABLED_KEY, true);
}

export function setMusicEnabled(enabled: boolean): void {
    writeStorage(MUSIC_ENABLED_KEY, String(enabled));
    if (!enabled) {
        fadeOutAndPauseMusic(260);
    } else {
        userManuallyPaused = false;
        if (!isAppBackgrounded && shouldMusicPlayInScene(currentScene)) {
            void playMusic(true, true);
        }
    }
    notifyListeners();
}

export function getMusicVolume(): number {
    return readFloat(MUSIC_VOLUME_KEY, DEFAULT_MUSIC_VOLUME);
}

export function setMusicVolume(volume: number): void {
    const next = clamp01(volume);
    writeStorage(MUSIC_VOLUME_KEY, next.toFixed(2));
    const ctx = getAudioContext(false);
    if (musicGainNode && ctx && isMusicActuallyPlaying) {
        const target = targetMusicVolumeForScene(currentScene, next);
        musicGainNode.gain.cancelScheduledValues(ctx.currentTime);
        musicGainNode.gain.setValueAtTime(musicGainNode.gain.value, ctx.currentTime);
        musicGainNode.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.08);
    }
    notifyListeners();
}

export function isShuffleEnabled(): boolean {
    return readBool(MUSIC_SHUFFLE_KEY, true);
}

export function setShuffleEnabled(enabled: boolean): void {
    writeStorage(MUSIC_SHUFFLE_KEY, String(enabled));
    notifyListeners();
}

export function getEnabledTrackIds(): string[] {
    return readEnabledTrackIds();
}

export function toggleTrackEnabled(trackId: string): boolean {
    const current = readEnabledTrackIds();
    const exists = current.includes(trackId);
    if (exists && current.length <= 1) {
        return false;
    }
    const next = exists ? current.filter(id => id !== trackId) : [...current, trackId];
    writeStorage(MUSIC_TRACKS_KEY, JSON.stringify(next));
    if (exists && MUSIC_PLAYLIST[currentTrackIndex]?.id === trackId && isMusicActuallyPlaying) {
        void nextTrack();
    } else {
        notifyListeners();
    }
    return true;
}

// --- Web Audio Synth Fallbacks ---

function playTone(freq: number, durationSec: number, type: OscillatorType = 'sine', peakGain = 0.08, delaySec = 0): void {
    const sfxGainScale = toPerceptualGain(getSfxVolume());
    if (!isSoundEnabled() || isAppBackgrounded || sfxGainScale <= 0) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const scaledGain = Math.max(0.002, peakGain * sfxGainScale);
    try {
        const start = ctx.currentTime + delaySec;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(scaledGain, start + 0.012);
        gain.gain.exponentialRampToValueAtTime(0.001, start + durationSec);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + durationSec + 0.02);
    } catch {
        // Ignore audio playback errors in locked autoplay contexts
    }
}

function canPlayWithCooldown(key: SfxId | 'whistle' | 'goal', cooldownMs: number): boolean {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const prev = lastSfxPlayedAt.get(key) ?? 0;
    if (now - prev < cooldownMs) return false;
    lastSfxPlayedAt.set(key, now);
    return true;
}

function markPrioritySfx(ms = 90): void {
    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    suppressGenericClickUntil = now + ms;
}

function playDecodedSfx(
    id: SfxId,
    options?: { playbackRate?: number; maxDurationSec?: number; fallback?: () => void; cooldownMs?: number }
): void {
    const sfxGainScale = toPerceptualGain(getSfxVolume());
    if (!isSoundEnabled() || isAppBackgrounded || sfxGainScale <= 0) return;
    if (!canPlayWithCooldown(id, options?.cooldownMs ?? 45)) return;

    const spec = SFX_CATALOG[id];
    if (!spec || spec.hasAssetFile === false || failedSfxIds.has(id)) {
        options?.fallback?.();
        return;
    }

    const cached = decodedSfxCache.get(id);
    const ctx = getAudioContext();
    if (!cached || !ctx) {
        options?.fallback?.();
        void loadSfxBuffer(id);
        return;
    }

    try {
        const source = ctx.createBufferSource();
        source.buffer = cached.buffer;
        if (options?.playbackRate) {
            source.playbackRate.value = options.playbackRate;
        }
        const gainNode = ctx.createGain();
        const targetGain = clamp01(spec.gain * sfxGainScale);
        gainNode.gain.setValueAtTime(targetGain, ctx.currentTime);

        source.connect(gainNode);
        gainNode.connect(ctx.destination);

        const remaining = Math.max(0.05, cached.buffer.duration - cached.trimStartSec);
        const playDur = options?.maxDurationSec ? Math.min(remaining, options.maxDurationSec) : remaining;
        if (options?.maxDurationSec && playDur > 0.08) {
            const fadeAt = ctx.currentTime + playDur - 0.06;
            gainNode.gain.setValueAtTime(targetGain, fadeAt);
            gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + playDur);
        }
        source.start(ctx.currentTime, cached.trimStartSec, playDur);
    } catch {
        options?.fallback?.();
    }
}

// --- Public SFX API ---

export function playUiClick(): void {
    const rate = 0.98 + Math.random() * 0.04;
    playDecodedSfx('uiClick', {
        playbackRate: rate,
        maxDurationSec: 0.35,
        cooldownMs: 35,
        fallback: () => playTone(380, 0.028, 'triangle', 0.025),
    });
}

export function playTabClick(): void {
    const rate = 0.98 + Math.random() * 0.04;
    playDecodedSfx('uiTab', {
        playbackRate: rate,
        maxDurationSec: 0.32,
        cooldownMs: 45,
        fallback: () => playTone(460, 0.045, 'triangle', 0.04),
    });
}

export function playConfirmSound(): void {
    markPrioritySfx();
    playDecodedSfx('uiConfirm', {
        maxDurationSec: 0.75,
        cooldownMs: 120,
        fallback: () => {
            playTone(523.25, 0.09, 'triangle', 0.065, 0);
            playTone(659.25, 0.14, 'triangle', 0.075, 0.07);
        },
    });
}

export function playErrorSound(): void {
    markPrioritySfx();
    playDecodedSfx('uiError', {
        maxDurationSec: 0.85,
        cooldownMs: 150,
        fallback: () => {
            playTone(320, 0.1, 'sawtooth', 0.045, 0);
            playTone(220, 0.18, 'sawtooth', 0.045, 0.09);
        },
    });
}

export function playCashTransfer(): void {
    markPrioritySfx();
    playDecodedSfx('cashTransfer', {
        maxDurationSec: 2.2,
        cooldownMs: 180,
        fallback: () => {
            playTone(880, 0.08, 'triangle', 0.07, 0);
            playTone(1318.5, 0.18, 'triangle', 0.08, 0.07);
        },
    });
}

export function playWhistle(): void {
    markPrioritySfx();
    playDecodedSfx('whistleKickoff', {
        maxDurationSec: 1.0,
        cooldownMs: 180,
        fallback: () => {
            playTone(2680, 0.12, 'sine', 0.055, 0);
            playTone(2820, 0.22, 'sine', 0.06, 0.14);
        },
    });
}

export function playFullTimeWhistle(): void {
    markPrioritySfx();
    playDecodedSfx('whistleFulltime', {
        cooldownMs: 300,
        fallback: () => {
            playTone(2680, 0.12, 'sine', 0.055, 0);
            playTone(2680, 0.12, 'sine', 0.055, 0.18);
            playTone(2820, 0.28, 'sine', 0.065, 0.36);
        },
    });
}

export function playGoalChime(): void {
    markPrioritySfx();
    playDecodedSfx('goalRoar', {
        maxDurationSec: 3.4,
        cooldownMs: 250,
        fallback: () => {
            playTone(523.25, 0.14, 'triangle', 0.085, 0);
            playTone(659.25, 0.14, 'triangle', 0.085, 0.11);
            playTone(783.99, 0.28, 'triangle', 0.095, 0.22);
        },
    });
}

export function playGoalMiss(): void {
    markPrioritySfx();
    playDecodedSfx('goalMiss', {
        maxDurationSec: 1.6,
        cooldownMs: 220,
        fallback: () => {
            playTone(290, 0.16, 'triangle', 0.05, 0);
            playTone(210, 0.24, 'triangle', 0.045, 0.14);
        },
    });
}

export function playCardWhistle(): void {
    playDecodedSfx('cardWhistle', {
        maxDurationSec: 0.7,
        cooldownMs: 180,
        fallback: () => playTone(2850, 0.14, 'sine', 0.05, 0),
    });
}

export function playPenaltyKick(): void {
    markPrioritySfx();
    playDecodedSfx('penaltyKick', {
        maxDurationSec: 0.65,
        cooldownMs: 120,
        fallback: () => playTone(140, 0.09, 'triangle', 0.07, 0),
    });
}

export function startCrowdAmbient(): void {
    crowdAmbientWanted = true;
    if (!isSoundEnabled() || isAppBackgrounded) return;
    if (crowdSourceNode) return;

    void loadSfxBuffer('crowdAmbient').then(entry => {
        if (!entry || !crowdAmbientWanted || !isSoundEnabled() || isAppBackgrounded || crowdSourceNode) return;
        const ctx = getAudioContext();
        if (!ctx) return;
        try {
            const source = ctx.createBufferSource();
            source.buffer = entry.buffer;
            source.loop = true;
            const gain = ctx.createGain();
            const target = clamp01(SFX_CATALOG.crowdAmbient.gain * toPerceptualGain(getSfxVolume()));
            gain.gain.setValueAtTime(0.001, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.8);
            source.connect(gain);
            gain.connect(ctx.destination);
            crowdSourceNode = source;
            crowdGainNode = gain;
            source.start(ctx.currentTime);
        } catch {
            // ignore
        }
    });
}

export function stopCrowdAmbient(clearWanted = true): void {
    if (clearWanted) crowdAmbientWanted = false;
    if (crowdSourceNode) {
        try {
            crowdSourceNode.stop();
            crowdSourceNode.disconnect();
        } catch {
            // ignore
        }
        crowdSourceNode = null;
    }
    if (crowdGainNode) {
        try {
            crowdGainNode.disconnect();
        } catch {
            // ignore
        }
        crowdGainNode = null;
    }
}

export function playAlertTone(): void {
    playErrorSound();
}

export function playMatchTunnelStinger(): void {
    // Intentionally kept as no-op unless explicitly requested; menu music stays continuous into pre-match.
}

export function stopMatchTunnelStinger(): void {
    if (!activeStingerSource) return;
    try {
        activeStingerSource.stop();
        activeStingerSource.disconnect();
    } catch {
        // ignore
    }
    activeStingerSource = null;
}

export function playTrophyFanfare(): void {
    markPrioritySfx();
    if (!isSoundEnabled() || isAppBackgrounded) return;
    if (!canPlayWithCooldown('trophyAnthem', 1200)) return;

    const spec = SFX_CATALOG.trophyAnthem;
    if (!spec || spec.hasAssetFile === false || failedSfxIds.has('trophyAnthem')) {
        playTone(523.25, 0.14, 'triangle', 0.065, 0);
        playTone(659.25, 0.14, 'triangle', 0.065, 0.12);
        playTone(783.99, 0.16, 'triangle', 0.075, 0.24);
        playTone(1046.5, 0.42, 'sine', 0.08, 0.36);
        return;
    }

    void loadSfxBuffer('trophyAnthem').then(entry => {
        if (!entry || !isSoundEnabled() || isAppBackgrounded) return;
        const ctx = getAudioContext();
        if (!ctx) return;
        stopTrophyFanfare();
        try {
            const source = ctx.createBufferSource();
            source.buffer = entry.buffer;
            const gain = ctx.createGain();
            gain.gain.setValueAtTime(clamp01(spec.gain * toPerceptualGain(getSfxVolume())), ctx.currentTime);
            source.connect(gain);
            gain.connect(ctx.destination);
            source.onended = () => {
                if (activeAnthemSource === source) activeAnthemSource = null;
            };
            activeAnthemSource = source;
            source.start(ctx.currentTime, entry.trimStartSec);
        } catch {
            // ignore
        }
    });
}

export function stopTrophyFanfare(): void {
    if (!activeAnthemSource) return;
    try {
        activeAnthemSource.stop();
        activeAnthemSource.disconnect();
    } catch {
        // ignore
    }
    activeAnthemSource = null;
}

// --- Web Audio Music Director ("Apex Trax") ---

function shouldMusicPlayInScene(scene: AudioScene): boolean {
    return scene === 'menu' || scene === 'pre_match';
}

function targetMusicVolumeForScene(scene: AudioScene, baseVolume = getMusicVolume()): number {
    if (shouldMusicPlayInScene(scene)) return clamp01(baseVolume);
    return 0;
}

async function loadMusicBuffer(track: MusicTrack): Promise<AudioBuffer | null> {
    const cached = decodedMusicCache.get(track.id);
    if (cached) return cached;

    const pending = pendingMusicLoads.get(track.id);
    if (pending) return pending;

    const ctx = getAudioContext(false);
    if (!ctx || typeof fetch === 'undefined') return null;

    const promise = fetch(track.url)
        .then(res => {
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.arrayBuffer();
        })
        .then(ab => ctx.decodeAudioData(ab))
        .then(buffer => {
            if (decodedMusicCache.size >= 3) {
                const oldestKey = decodedMusicCache.keys().next().value;
                if (oldestKey && oldestKey !== track.id) {
                    decodedMusicCache.delete(oldestKey);
                }
            }
            decodedMusicCache.set(track.id, buffer);
            return buffer;
        })
        .catch(() => null)
        .finally(() => {
            pendingMusicLoads.delete(track.id);
        });

    pendingMusicLoads.set(track.id, promise);
    return promise;
}

function cancelPendingFadeOut(): void {
    if (fadeOutTimerId !== null && typeof window !== 'undefined') {
        window.clearTimeout(fadeOutTimerId);
        fadeOutTimerId = null;
    }
}

function stopCurrentMusicSource(saveOffset: boolean): void {
    cancelPendingFadeOut();
    if (musicSourceNode) {
        const source = musicSourceNode;
        musicSourceNode = null;
        source.onended = null;
        if (saveOffset && audioCtx) {
            const elapsed = Math.max(0, audioCtx.currentTime - musicStartCtxTime);
            musicPausedOffsetSec = musicStartOffsetSec + elapsed;
            musicPausedTrackId = MUSIC_PLAYLIST[currentTrackIndex]?.id || null;
        }
        try {
            source.stop();
            source.disconnect();
        } catch {
            // ignore
        }
    }
    if (musicGainNode) {
        try {
            musicGainNode.disconnect();
        } catch {
            // ignore
        }
        musicGainNode = null;
    }
    isMusicActuallyPlaying = false;
}

function fadeOutAndPauseMusic(durationMs = 450): void {
    if (!musicSourceNode || !musicGainNode || !audioCtx) {
        stopCurrentMusicSource(false);
        notifyListeners();
        return;
    }
    const ctx = audioCtx;
    const gain = musicGainNode;
    const now = ctx.currentTime;
    const durSec = Math.max(0.05, durationMs / 1000);
    gain.gain.cancelScheduledValues(now);
    gain.gain.setValueAtTime(gain.gain.value, now);
    gain.gain.linearRampToValueAtTime(0.0001, now + durSec);

    if (fadeOutTimerId !== null && typeof window !== 'undefined') {
        window.clearTimeout(fadeOutTimerId);
    }
    fadeOutTimerId = window.setTimeout(() => {
        fadeOutTimerId = null;
        stopCurrentMusicSource(true);
        notifyListeners();
    }, durationMs + 30);
}

function pickNextTrackIndex(avoidCurrent: boolean): number {
    const enabled = new Set(readEnabledTrackIds());
    const candidates = MUSIC_PLAYLIST
        .map((t, idx) => ({ t, idx }))
        .filter(({ t }) => enabled.has(t.id));

    const pool = candidates.length > 0 ? candidates : MUSIC_PLAYLIST.map((t, idx) => ({ t, idx }));
    if (pool.length === 1) return pool[0].idx;

    if (isShuffleEnabled()) {
        const filtered = avoidCurrent ? pool.filter(item => item.idx !== currentTrackIndex) : pool;
        const pickFrom = filtered.length > 0 ? filtered : pool;
        return pickFrom[Math.floor(Math.random() * pickFrom.length)].idx;
    }

    const pos = pool.findIndex(item => item.idx === currentTrackIndex);
    return pool[(pos + 1) % pool.length].idx;
}

export async function playMusic(fadeIn = true, resumeFromSavedOffset = false): Promise<void> {
    if (!isMusicEnabled() || isAppBackgrounded || userManuallyPaused) return;
    cancelPendingFadeOut();
    const ctx = getAudioContext(true);
    if (!ctx) return;

    const enabledIds = readEnabledTrackIds();
    const activeTrack = MUSIC_PLAYLIST[currentTrackIndex];
    if (!activeTrack || !enabledIds.includes(activeTrack.id)) {
        currentTrackIndex = pickNextTrackIndex(false);
    }

    const track = MUSIC_PLAYLIST[currentTrackIndex];
    if (!track) return;

    const seq = ++musicLoadSeq;
    isMusicLoading = true;
    let buffer: AudioBuffer | null = null;
    try {
        buffer = await loadMusicBuffer(track);
    } finally {
        if (seq === musicLoadSeq) {
            isMusicLoading = false;
        }
    }
    if (!buffer || seq !== musicLoadSeq || !isMusicEnabled() || isAppBackgrounded || userManuallyPaused || !shouldMusicPlayInScene(currentScene)) {
        return;
    }

    const activeCtx = getAudioContext(true);
    if (!activeCtx || activeCtx.state === 'suspended') {
        try {
            await activeCtx?.resume();
        } catch {
            return;
        }
    }
    if (!activeCtx || isAppBackgrounded) return;

    stopCurrentMusicSource(false);

    const offset =
        resumeFromSavedOffset && musicPausedTrackId === track.id && musicPausedOffsetSec < buffer.duration - 0.5
            ? musicPausedOffsetSec
            : 0;
    musicPausedOffsetSec = 0;
    musicPausedTrackId = null;

    const source = activeCtx.createBufferSource();
    source.buffer = buffer;

    const gain = activeCtx.createGain();
    const targetVol = targetMusicVolumeForScene(currentScene);
    const now = activeCtx.currentTime;
    if (fadeIn) {
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(Math.max(0.001, targetVol), now + 0.75);
    } else {
        gain.gain.setValueAtTime(targetVol, now);
    }

    source.connect(gain);
    gain.connect(activeCtx.destination);

    source.onended = () => {
        if (musicSourceNode !== source) return;
        musicSourceNode = null;
        musicGainNode = null;
        isMusicActuallyPlaying = false;
        if (!isAppBackgrounded && !userManuallyPaused && isMusicEnabled() && shouldMusicPlayInScene(currentScene)) {
            void nextTrack(true);
        } else {
            notifyListeners();
        }
    };

    musicSourceNode = source;
    musicGainNode = gain;
    musicStartCtxTime = now;
    musicStartOffsetSec = offset;
    isMusicActuallyPlaying = true;
    isAudioUnlocked = true;

    source.start(now, offset);
    notifyListeners();
}

export function pauseMusic(): void {
    userManuallyPaused = true;
    ++musicLoadSeq;
    isMusicLoading = false;
    fadeOutAndPauseMusic(220);
}

export function toggleMusicPlayback(): void {
    if (isMusicActuallyPlaying) {
        pauseMusic();
    } else {
        userManuallyPaused = false;
        if (!isMusicEnabled()) {
            writeStorage(MUSIC_ENABLED_KEY, 'true');
        }
        void playMusic(true, true);
    }
}

export async function nextTrack(fromAutoEnd = false): Promise<void> {
    if (!fromAutoEnd) {
        userManuallyPaused = false;
    }
    currentTrackIndex = pickNextTrackIndex(true);
    musicPausedOffsetSec = 0;
    musicPausedTrackId = null;
    if (isMusicEnabled() && !isAppBackgrounded && !userManuallyPaused && (fromAutoEnd || shouldMusicPlayInScene(currentScene))) {
        await playMusic(true, false);
    } else {
        notifyListeners();
    }
}

export async function prevTrack(): Promise<void> {
    userManuallyPaused = false;
    const enabled = new Set(readEnabledTrackIds());
    const pool = MUSIC_PLAYLIST
        .map((t, idx) => ({ t, idx }))
        .filter(({ t }) => enabled.has(t.id));
    const list = pool.length > 0 ? pool : MUSIC_PLAYLIST.map((t, idx) => ({ t, idx }));
    const pos = list.findIndex(item => item.idx === currentTrackIndex);
    const prevPos = (pos - 1 + list.length) % list.length;
    currentTrackIndex = list[prevPos].idx;
    musicPausedOffsetSec = 0;
    musicPausedTrackId = null;

    if (isMusicEnabled() && !isAppBackgrounded && shouldMusicPlayInScene(currentScene)) {
        await playMusic(true, false);
    } else {
        notifyListeners();
    }
}

export async function playTrackById(trackId: string): Promise<void> {
    const idx = MUSIC_PLAYLIST.findIndex(t => t.id === trackId);
    if (idx === -1) return;
    userManuallyPaused = false;
    currentTrackIndex = idx;
    musicPausedOffsetSec = 0;
    musicPausedTrackId = null;
    if (!isMusicEnabled()) {
        writeStorage(MUSIC_ENABLED_KEY, 'true');
    }
    await playMusic(true, false);
}

export function setAudioScene(scene: AudioScene): void {
    if (currentScene === scene) return;
    const prevScene = currentScene;
    currentScene = scene;

    if (prevScene === 'celebration' && scene !== 'celebration') {
        stopTrophyFanfare();
    }

    if (!isMusicEnabled() || isAppBackgrounded) {
        notifyListeners();
        return;
    }

    if (shouldMusicPlayInScene(scene)) {
        cancelPendingFadeOut();
        if (!userManuallyPaused) {
            if (!isMusicActuallyPlaying && isAudioUnlocked) {
                void playMusic(true, true);
            } else if (musicGainNode && audioCtx) {
                const target = targetMusicVolumeForScene(scene);
                musicGainNode.gain.cancelScheduledValues(audioCtx.currentTime);
                musicGainNode.gain.setValueAtTime(musicGainNode.gain.value, audioCtx.currentTime);
                musicGainNode.gain.linearRampToValueAtTime(target, audioCtx.currentTime + 0.5);
            }
        }
    } else {
        fadeOutAndPauseMusic(scene === 'celebration' ? 240 : 650);
    }
    notifyListeners();
}

export function unlockAudioOnFirstGesture(): void {
    if (isAppBackgrounded) return;
    const wasUnlocked = isAudioUnlocked;
    isAudioUnlocked = true;
    const ctx = getAudioContext(true);
    if (!wasUnlocked) {
        preloadCoreSfx();
    }
    // Auto-rescue: if music should be playing (enabled, menu scene, not manually paused), ensure it stays playing
    if (isMusicEnabled() && !userManuallyPaused && shouldMusicPlayInScene(currentScene)) {
        cancelPendingFadeOut();
        if (!isMusicActuallyPlaying && !isMusicLoading) {
            void playMusic(true, true);
        } else if (musicGainNode && ctx && isMusicActuallyPlaying) {
            const target = targetMusicVolumeForScene(currentScene);
            if (musicGainNode.gain.value < target * 0.5) {
                musicGainNode.gain.cancelScheduledValues(ctx.currentTime);
                musicGainNode.gain.setValueAtTime(musicGainNode.gain.value, ctx.currentTime);
                musicGainNode.gain.linearRampToValueAtTime(target, ctx.currentTime + 0.35);
            }
        }
    }
    if (!wasUnlocked) {
        notifyListeners();
    }
}

function handleAppEnterBackground(): void {
    if (isAppBackgrounded) return;
    isAppBackgrounded = true;
    ++musicLoadSeq;
    isMusicLoading = false;
    wasPlayingBeforeHide = isMusicActuallyPlaying;
    stopCurrentMusicSource(true);
    stopMatchTunnelStinger();
    stopTrophyFanfare();
    stopCrowdAmbient(false);
    if (audioCtx && audioCtx.state === 'running') {
        audioCtx.suspend().catch(() => {});
    }
    notifyListeners();
}

function handleAppReturnForeground(): void {
    if (!isAppBackgrounded) return;
    if (typeof document !== 'undefined' && document.hidden) return;
    isAppBackgrounded = false;
    if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
    }
    if (crowdAmbientWanted && isSoundEnabled()) {
        startCrowdAmbient();
    }
    if (wasPlayingBeforeHide && !userManuallyPaused && isMusicEnabled() && shouldMusicPlayInScene(currentScene)) {
        wasPlayingBeforeHide = false;
        void playMusic(true, true);
    }
    notifyListeners();
}

/**
 * Installs global UI click delegation and native-style app lifecycle audio suspension.
 */
export function installGlobalUiAudioListener(): () => void {
    if (globalListenerInstalled || typeof document === 'undefined') {
        return () => {};
    }
    globalListenerInstalled = true;

    const onPointerDown = (event: Event) => {
        if (isAppBackgrounded && !document.hidden) {
            handleAppReturnForeground();
        }
        unlockAudioOnFirstGesture();

        if (!isSoundEnabled()) return;
        const target = event.target as HTMLElement | null;
        if (!target) return;

        const interactive = target.closest('button, [role="button"], [role="tab"], a[href]') as HTMLElement | null;
        if (!interactive) return;
        if ((interactive as HTMLButtonElement).disabled || interactive.getAttribute('aria-disabled') === 'true') return;
        if (interactive.dataset.audio === 'none') return;

        const explicitAudio = interactive.dataset.audio;
        queueMicrotask(() => {
            const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
            if (now < suppressGenericClickUntil) return;

            if (explicitAudio === 'tab' || interactive.getAttribute('role') === 'tab' || interactive.closest('nav')) {
                playTabClick();
            } else {
                playUiClick();
            }
        });
    };

    const onVisibilityChange = () => {
        if (document.hidden) {
            handleAppEnterBackground();
        } else {
            handleAppReturnForeground();
        }
    };

    document.addEventListener('pointerdown', onPointerDown, { capture: true, passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('freeze', handleAppEnterBackground);
    document.addEventListener('resume', handleAppReturnForeground);
    document.addEventListener('pause', handleAppEnterBackground); // Cordova / Capacitor WebView
    window.addEventListener('pagehide', handleAppEnterBackground);
    window.addEventListener('pageshow', handleAppReturnForeground);

    return () => {
        document.removeEventListener('pointerdown', onPointerDown, { capture: true });
        document.removeEventListener('visibilitychange', onVisibilityChange);
        document.removeEventListener('freeze', handleAppEnterBackground);
        document.removeEventListener('resume', handleAppReturnForeground);
        document.removeEventListener('pause', handleAppEnterBackground);
        window.removeEventListener('pagehide', handleAppEnterBackground);
        window.removeEventListener('pageshow', handleAppReturnForeground);
        globalListenerInstalled = false;
    };
}
