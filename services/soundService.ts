import { MUSIC_PLAYLIST, MusicTrack, SFX_CATALOG, SfxId } from '../data/audioCatalog';

/**
 * Hybrid Audio Engine for Apex Football AI:
 * - Layer 1: Zero-latency Web Audio API SFX (preloaded MP3 AudioBuffers with leading-silence trim + synth fallback)
 * - Layer 2: Streaming HTML5 Music Director ("Apex Trax") with smooth fades, smart shuffle & scene ducking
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

let musicAudio: HTMLAudioElement | null = null;
let stingerAudio: HTMLAudioElement | null = null;
let anthemAudio: HTMLAudioElement | null = null;
let fadeRafId: number | null = null;

let currentScene: AudioScene = 'menu';
let currentTrackIndex = 0;
let isMusicActuallyPlaying = false;
let isAudioUnlocked = false;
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

function getAudioContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return null;
    if (!audioCtx) {
        audioCtx = new Ctx();
    }
    if (audioCtx.state === 'suspended') {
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
    const cached = decodedSfxCache.get(id);
    if (cached) return cached;

    const existingPromise = pendingSfxLoads.get(id);
    if (existingPromise) return existingPromise;

    const ctx = getAudioContext();
    if (!ctx || typeof fetch === 'undefined') return null;

    const spec = SFX_CATALOG[id];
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
        .catch(() => null)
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
        if (SFX_CATALOG[id].preloadBuffer) {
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
    }
    notifyListeners();
}

export function getSfxVolume(): number {
    return readFloat(SFX_VOLUME_KEY, DEFAULT_SFX_VOLUME);
}

export function setSfxVolume(volume: number): void {
    const next = clamp01(volume);
    writeStorage(SFX_VOLUME_KEY, next.toFixed(2));
    if (stingerAudio) stingerAudio.volume = Math.min(1, SFX_CATALOG.matchTunnel.gain * next);
    if (anthemAudio) anthemAudio.volume = Math.min(1, SFX_CATALOG.trophyAnthem.gain * next);
    notifyListeners();
}

export function isMusicEnabled(): boolean {
    return readBool(MUSIC_ENABLED_KEY, true);
}

export function setMusicEnabled(enabled: boolean): void {
    writeStorage(MUSIC_ENABLED_KEY, String(enabled));
    if (!enabled) {
        fadeOutAndPauseMusic(280);
    } else if (shouldMusicPlayInScene(currentScene)) {
        void playMusic(true);
    }
    notifyListeners();
}

export function getMusicVolume(): number {
    return readFloat(MUSIC_VOLUME_KEY, DEFAULT_MUSIC_VOLUME);
}

export function setMusicVolume(volume: number): void {
    const next = clamp01(volume);
    writeStorage(MUSIC_VOLUME_KEY, next.toFixed(2));
    if (musicAudio && !musicAudio.paused) {
        cancelMusicFade();
        musicAudio.volume = targetMusicVolumeForScene(currentScene, next);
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
        return false; // Keep at least 1 track active in rotation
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
    if (!isSoundEnabled()) return;
    const ctx = getAudioContext();
    if (!ctx) return;

    const scaledGain = Math.max(0.002, peakGain * getSfxVolume());
    try {
        const start = ctx.currentTime + delaySec;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, start);

        gain.gain.setValueAtTime(0.001, start);
        gain.gain.exponentialRampToValueAtTime(scaledGain, start + 0.015);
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
    if (!isSoundEnabled()) return;
    if (!canPlayWithCooldown(id, options?.cooldownMs ?? 45)) return;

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
        const targetGain = clamp01(SFX_CATALOG[id].gain * getSfxVolume());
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
        fallback: () => playTone(540, 0.055, 'triangle', 0.05),
    });
}

export function playTabClick(): void {
    const rate = 0.98 + Math.random() * 0.04;
    playDecodedSfx('uiTab', {
        playbackRate: rate,
        maxDurationSec: 0.32,
        cooldownMs: 45,
        fallback: () => playTone(460, 0.045, 'triangle', 0.045),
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
    if (!canPlayWithCooldown('whistle', 160)) return;
    playTone(2680, 0.12, 'sine', 0.055, 0);
    playTone(2820, 0.22, 'sine', 0.06, 0.14);
}

export function playGoalChime(): void {
    markPrioritySfx();
    if (!canPlayWithCooldown('goal', 180)) return;
    playTone(523.25, 0.14, 'triangle', 0.085, 0);
    playTone(659.25, 0.14, 'triangle', 0.085, 0.11);
    playTone(783.99, 0.28, 'triangle', 0.095, 0.22);
}

export function playAlertTone(): void {
    playErrorSound();
}

export function playMatchTunnelStinger(): void {
    if (!isSoundEnabled() || typeof Audio === 'undefined') return;
    if (!canPlayWithCooldown('matchTunnel', 1500)) return;
    stopMatchTunnelStinger();
    try {
        const audio = new Audio(SFX_CATALOG.matchTunnel.url);
        audio.volume = clamp01(SFX_CATALOG.matchTunnel.gain * getSfxVolume());
        stingerAudio = audio;
        audio.addEventListener('ended', () => {
            if (stingerAudio === audio) stingerAudio = null;
        });
        void audio.play().catch(() => {
            if (stingerAudio === audio) stingerAudio = null;
        });
    } catch {
        // ignore playback errors
    }
}

export function stopMatchTunnelStinger(): void {
    if (!stingerAudio) return;
    try {
        stingerAudio.pause();
        stingerAudio.currentTime = 0;
    } catch {
        // ignore
    }
    stingerAudio = null;
}

export function playTrophyFanfare(): void {
    markPrioritySfx();
    if (!isSoundEnabled()) return;
    if (!canPlayWithCooldown('trophyAnthem', 1200)) return;

    if (typeof Audio === 'undefined') {
        playTone(523.25, 0.14, 'triangle', 0.065, 0);
        playTone(659.25, 0.14, 'triangle', 0.065, 0.12);
        playTone(783.99, 0.16, 'triangle', 0.075, 0.24);
        playTone(1046.5, 0.42, 'sine', 0.08, 0.36);
        return;
    }

    stopTrophyFanfare();
    try {
        const audio = new Audio(SFX_CATALOG.trophyAnthem.url);
        audio.volume = clamp01(SFX_CATALOG.trophyAnthem.gain * getSfxVolume());
        anthemAudio = audio;
        audio.addEventListener('ended', () => {
            if (anthemAudio === audio) anthemAudio = null;
        });
        void audio.play().catch(() => {
            if (anthemAudio === audio) anthemAudio = null;
            playTone(523.25, 0.14, 'triangle', 0.065, 0);
            playTone(659.25, 0.14, 'triangle', 0.065, 0.12);
            playTone(783.99, 0.16, 'triangle', 0.075, 0.24);
            playTone(1046.5, 0.42, 'sine', 0.08, 0.36);
        });
    } catch {
        // ignore
    }
}

export function stopTrophyFanfare(): void {
    if (!anthemAudio) return;
    try {
        anthemAudio.pause();
        anthemAudio.currentTime = 0;
    } catch {
        // ignore
    }
    anthemAudio = null;
}

// --- Music Director ("Apex Trax") ---

function shouldMusicPlayInScene(scene: AudioScene): boolean {
    return scene === 'menu' || scene === 'pre_match';
}

function targetMusicVolumeForScene(scene: AudioScene, baseVolume = getMusicVolume()): number {
    if (scene === 'pre_match') return clamp01(baseVolume * 0.25);
    if (scene === 'menu') return clamp01(baseVolume);
    return 0;
}

function cancelMusicFade(): void {
    if (fadeRafId !== null && typeof cancelAnimationFrame !== 'undefined') {
        cancelAnimationFrame(fadeRafId);
        fadeRafId = null;
    }
}

function animateMusicVolume(targetVol: number, durationMs: number, onComplete?: () => void): void {
    if (!musicAudio || typeof performance === 'undefined' || typeof requestAnimationFrame === 'undefined') {
        if (musicAudio) musicAudio.volume = clamp01(targetVol);
        onComplete?.();
        return;
    }
    cancelMusicFade();
    const audio = musicAudio;
    const startVol = audio.volume;
    const startTime = performance.now();

    const step = (now: number) => {
        const progress = Math.min(1, (now - startTime) / Math.max(1, durationMs));
        audio.volume = clamp01(startVol + (targetVol - startVol) * progress);
        if (progress < 1) {
            fadeRafId = requestAnimationFrame(step);
        } else {
            fadeRafId = null;
            onComplete?.();
        }
    };
    fadeRafId = requestAnimationFrame(step);
}

function fadeOutAndPauseMusic(durationMs = 600): void {
    if (!musicAudio || musicAudio.paused) {
        isMusicActuallyPlaying = false;
        notifyListeners();
        return;
    }
    const audio = musicAudio;
    animateMusicVolume(0, durationMs, () => {
        audio.pause();
        isMusicActuallyPlaying = false;
        notifyListeners();
    });
}

function ensureMusicElement(): HTMLAudioElement | null {
    if (typeof Audio === 'undefined') return null;
    if (musicAudio) return musicAudio;

    const audio = new Audio();
    audio.preload = 'none';
    audio.volume = 0;

    audio.addEventListener('ended', () => {
        void nextTrack(true);
    });
    audio.addEventListener('play', () => {
        isMusicActuallyPlaying = true;
        notifyListeners();
    });
    audio.addEventListener('pause', () => {
        isMusicActuallyPlaying = false;
        notifyListeners();
    });

    musicAudio = audio;
    return audio;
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

export async function playMusic(fadeIn = true): Promise<void> {
    if (!isMusicEnabled()) return;
    const audio = ensureMusicElement();
    if (!audio) return;

    const enabledIds = readEnabledTrackIds();
    const activeTrack = MUSIC_PLAYLIST[currentTrackIndex];
    if (!activeTrack || !enabledIds.includes(activeTrack.id)) {
        currentTrackIndex = pickNextTrackIndex(false);
    }

    const track = MUSIC_PLAYLIST[currentTrackIndex];
    if (!track) return;

    if (!audio.src || !audio.src.endsWith(track.url)) {
        audio.src = track.url;
    }

    const targetVol = targetMusicVolumeForScene(currentScene);
    try {
        if (fadeIn) audio.volume = 0;
        await audio.play();
        isAudioUnlocked = true;
        animateMusicVolume(targetVol, fadeIn ? 900 : 180);
        notifyListeners();
    } catch {
        // Browser autoplay blocked until user gesture
        isMusicActuallyPlaying = false;
        notifyListeners();
    }
}

export function pauseMusic(): void {
    fadeOutAndPauseMusic(240);
}

export function toggleMusicPlayback(): void {
    if (isMusicActuallyPlaying) {
        pauseMusic();
    } else {
        if (!isMusicEnabled()) {
            writeStorage(MUSIC_ENABLED_KEY, 'true');
        }
        void playMusic(true);
    }
}

export async function nextTrack(fromAutoEnd = false): Promise<void> {
    currentTrackIndex = pickNextTrackIndex(true);
    const track = MUSIC_PLAYLIST[currentTrackIndex];
    const audio = ensureMusicElement();
    if (!audio || !track) return;

    audio.src = track.url;
    if (isMusicEnabled() && (fromAutoEnd || shouldMusicPlayInScene(currentScene))) {
        await playMusic(true);
    } else {
        notifyListeners();
    }
}

export async function prevTrack(): Promise<void> {
    const enabled = new Set(readEnabledTrackIds());
    const pool = MUSIC_PLAYLIST
        .map((t, idx) => ({ t, idx }))
        .filter(({ t }) => enabled.has(t.id));
    const list = pool.length > 0 ? pool : MUSIC_PLAYLIST.map((t, idx) => ({ t, idx }));
    const pos = list.findIndex(item => item.idx === currentTrackIndex);
    const prevPos = (pos - 1 + list.length) % list.length;
    currentTrackIndex = list[prevPos].idx;

    const track = MUSIC_PLAYLIST[currentTrackIndex];
    const audio = ensureMusicElement();
    if (!audio || !track) return;

    audio.src = track.url;
    if (isMusicEnabled() && shouldMusicPlayInScene(currentScene)) {
        await playMusic(true);
    } else {
        notifyListeners();
    }
}

export async function playTrackById(trackId: string): Promise<void> {
    const idx = MUSIC_PLAYLIST.findIndex(t => t.id === trackId);
    if (idx === -1) return;
    currentTrackIndex = idx;
    if (!isMusicEnabled()) {
        writeStorage(MUSIC_ENABLED_KEY, 'true');
    }
    const audio = ensureMusicElement();
    if (!audio) return;
    audio.src = MUSIC_PLAYLIST[idx].url;
    await playMusic(true);
}

export function setAudioScene(scene: AudioScene): void {
    if (currentScene === scene) return;
    const prevScene = currentScene;
    currentScene = scene;

    if (prevScene === 'pre_match' && scene !== 'pre_match') {
        stopMatchTunnelStinger();
    }
    if (prevScene === 'celebration' && scene !== 'celebration') {
        stopTrophyFanfare();
    }

    if (!isMusicEnabled()) {
        notifyListeners();
        return;
    }

    if (shouldMusicPlayInScene(scene)) {
        if (musicAudio && !musicAudio.paused) {
            animateMusicVolume(targetMusicVolumeForScene(scene), 650);
        } else if (isAudioUnlocked) {
            void playMusic(true);
        }
    } else {
        fadeOutAndPauseMusic(scene === 'celebration' ? 250 : 750);
    }
    notifyListeners();
}

export function unlockAudioOnFirstGesture(): void {
    if (isAudioUnlocked) return;
    isAudioUnlocked = true;
    getAudioContext();
    preloadCoreSfx();
    if (isMusicEnabled() && shouldMusicPlayInScene(currentScene) && (!musicAudio || musicAudio.paused)) {
        void playMusic(true);
    }
    notifyListeners();
}

/**
 * Installs a smart global listener so every button and tab in the app gets crisp audio feedback
 * without duplicating onClick handlers across dozens of screens.
 */
export function installGlobalUiAudioListener(): () => void {
    if (globalListenerInstalled || typeof document === 'undefined') {
        return () => {};
    }
    globalListenerInstalled = true;

    const onPointerOrKey = (event: Event) => {
        unlockAudioOnFirstGesture();

        if (!isSoundEnabled()) return;
        const target = event.target as HTMLElement | null;
        if (!target) return;

        const interactive = target.closest('button, [role="button"], [role="tab"], a[href]') as HTMLElement | null;
        if (!interactive) return;
        if ((interactive as HTMLButtonElement).disabled || interactive.getAttribute('aria-disabled') === 'true') return;
        if (interactive.dataset.audio === 'none') return;

        const explicitAudio = interactive.dataset.audio;
        // Defer slightly so specific action handlers (cash/confirm/error/whistle) can suppress the generic click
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
            wasPlayingBeforeHide = isMusicActuallyPlaying;
            if (musicAudio && !musicAudio.paused) {
                musicAudio.pause();
            }
            stopMatchTunnelStinger();
            stopTrophyFanfare();
        } else if (wasPlayingBeforeHide && isMusicEnabled() && shouldMusicPlayInScene(currentScene)) {
            wasPlayingBeforeHide = false;
            void playMusic(true);
        }
    };

    document.addEventListener('pointerdown', onPointerOrKey, { capture: true, passive: true });
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
        document.removeEventListener('pointerdown', onPointerOrKey, { capture: true });
        document.removeEventListener('visibilitychange', onVisibilityChange);
        globalListenerInstalled = false;
    };
}
