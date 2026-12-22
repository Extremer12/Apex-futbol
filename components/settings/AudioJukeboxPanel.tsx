import React, { useSyncExternalStore } from 'react';
import {
    Check,
    Disc3,
    Music,
    Pause,
    Play,
    Shuffle,
    SkipBack,
    SkipForward,
    Volume2,
    VolumeX,
} from 'lucide-react';
import { MUSIC_PLAYLIST } from '../../data/audioCatalog';
import {
    getAudioSnapshot,
    nextTrack,
    playTabClick,
    playTrackById,
    playUiClick,
    prevTrack,
    setMusicEnabled,
    setMusicVolume,
    setSfxVolume,
    setShuffleEnabled,
    setSoundEnabled,
    subscribeAudioState,
    toggleMusicPlayback,
    toggleTrackEnabled,
} from '../../services/soundService';

interface AudioJukeboxPanelProps {
    compact?: boolean;
}

interface MixerChannelProps {
    label: string;
    enabled: boolean;
    volumePct: number;
    accent: 'emerald' | 'gold';
    icon: React.ReactNode;
    ariaLabel: string;
    onToggle: () => void;
    onVolumeChange: (pct: number) => void;
}

const MixerChannelCard: React.FC<MixerChannelProps> = ({
    label,
    enabled,
    volumePct,
    accent,
    icon,
    ariaLabel,
    onToggle,
    onVolumeChange,
}) => {
    const isGold = accent === 'gold';
    const fillClass = isGold
        ? 'bg-gradient-to-r from-amber-500 to-[var(--apex-gold)]'
        : 'bg-gradient-to-r from-emerald-500 to-emerald-400';
    const iconBoxClass = enabled
        ? isGold
            ? 'bg-[var(--apex-gold)]/15 text-[var(--apex-gold)] border-[var(--apex-gold)]/30'
            : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/30'
        : 'bg-white/5 text-slate-400 border-white/10';
    const toggleClass = enabled
        ? isGold
            ? 'bg-[var(--apex-gold)] text-slate-950'
            : 'bg-emerald-400 text-slate-950'
        : 'bg-white/10 text-slate-300 hover:bg-white/15';

    return (
        <div className="rounded-2xl bg-white/[0.03] border border-white/10 p-3.5 flex flex-col justify-between gap-3">
            <div className="flex items-center justify-between gap-2.5">
                <div className="flex items-center gap-2.5 min-w-0">
                    <div className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${iconBoxClass}`}>
                        {icon}
                    </div>
                    <div className="min-w-0">
                        <p className="text-xs font-extrabold text-white truncate">{label}</p>
                        <p className="text-xs font-bold text-slate-300 tabular-nums">
                            {enabled ? `${volumePct}%` : 'Silenciado'}
                        </p>
                    </div>
                </div>

                <button
                    type="button"
                    onClick={onToggle}
                    aria-pressed={enabled}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-black uppercase tracking-wider cursor-pointer transition-colors shrink-0 ${toggleClass}`}
                >
                    {enabled ? 'ON' : 'OFF'}
                </button>
            </div>

            {/* Sleek Custom Slider with accessible native range overlay */}
            <div className={`relative h-7 flex items-center ${!enabled ? 'opacity-40' : ''}`}>
                <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                        className={`h-full rounded-full transition-all duration-150 ${fillClass}`}
                        style={{ width: `${enabled ? volumePct : 0}%` }}
                    />
                </div>
                <div
                    aria-hidden="true"
                    className={`w-4 h-4 rounded-full border-2 border-slate-950 shadow-md absolute pointer-events-none transition-all duration-150 -translate-x-1/2 ${
                        isGold ? 'bg-[var(--apex-gold)]' : 'bg-emerald-300'
                    }`}
                    style={{ left: `${enabled ? volumePct : 0}%` }}
                />
                <input
                    type="range"
                    min={0}
                    max={100}
                    value={volumePct}
                    disabled={!enabled}
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    aria-label={ariaLabel}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                />
            </div>
        </div>
    );
};

export const AudioJukeboxPanel: React.FC<AudioJukeboxPanelProps> = ({ compact = false }) => {
    const audio = useSyncExternalStore(subscribeAudioState, getAudioSnapshot, getAudioSnapshot);
    const sfxPct = Math.round(audio.sfxVolume * 100);
    const musicPct = Math.round(audio.musicVolume * 100);
    const activeCount = audio.enabledTrackIds.length;

    return (
        <div className="space-y-3">
            {/* Symmetric 2-Channel Audio Mixer */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <MixerChannelCard
                    label="Efectos (SFX)"
                    enabled={audio.soundEnabled}
                    volumePct={sfxPct}
                    accent="emerald"
                    icon={audio.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                    ariaLabel="Volumen de efectos de sonido"
                    onToggle={() => {
                        const next = !audio.soundEnabled;
                        setSoundEnabled(next);
                        if (next) playUiClick();
                    }}
                    onVolumeChange={(pct) => setSfxVolume(pct / 100)}
                />

                <MixerChannelCard
                    label="Música Apex Trax"
                    enabled={audio.musicEnabled}
                    volumePct={musicPct}
                    accent="gold"
                    icon={<Music className="w-4 h-4" />}
                    ariaLabel="Volumen de música"
                    onToggle={() => {
                        playTabClick();
                        setMusicEnabled(!audio.musicEnabled);
                    }}
                    onVolumeChange={(pct) => setMusicVolume(pct / 100)}
                />
            </div>

            {/* Minimalist Pro Jukebox */}
            <div className="rounded-2xl bg-gradient-to-br from-[#121A2E] via-[#0D1322] to-[#090D18] border border-white/10 overflow-hidden">
                {/* Now Playing + Symmetric Transport Controls */}
                <div className="p-3.5 sm:p-4 border-b border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${
                            audio.isPlaying
                                ? 'bg-[var(--apex-gold)]/15 border-[var(--apex-gold)]/40 text-[var(--apex-gold)]'
                                : 'bg-white/5 border-white/10 text-slate-300'
                        }`}>
                            <Disc3 className={`w-5 h-5 ${audio.isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '5s' }} />
                        </div>
                        <div className="min-w-0">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-[var(--apex-gold)] block">
                                {audio.isPlaying ? 'En reproducción' : 'Banda Sonora'} · {activeCount}/{MUSIC_PLAYLIST.length}
                            </span>
                            <p className="text-sm font-black text-white truncate">
                                {audio.currentTrack?.title || 'Apex Trax'}
                            </p>
                        </div>
                    </div>

                    <div className="grid grid-cols-4 sm:flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                playTabClick();
                                setShuffleEnabled(!audio.shuffleEnabled);
                            }}
                            title={audio.shuffleEnabled ? 'Aleatorio activo' : 'Orden secuencial'}
                            aria-label="Alternar reproducción aleatoria"
                            aria-pressed={audio.shuffleEnabled}
                            className={`h-11 sm:w-11 rounded-xl border flex items-center justify-center transition-colors cursor-pointer ${
                                audio.shuffleEnabled
                                    ? 'bg-[var(--apex-gold)]/20 border-[var(--apex-gold)]/45 text-[var(--apex-gold)]'
                                    : 'bg-white/[0.04] border-white/10 text-slate-300 hover:bg-white/10'
                            }`}
                        >
                            <Shuffle className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                playTabClick();
                                void prevTrack();
                            }}
                            aria-label="Canción anterior"
                            className="h-11 sm:w-11 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-200 cursor-pointer transition-colors"
                        >
                            <SkipBack className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                playTabClick();
                                toggleMusicPlayback();
                            }}
                            aria-label={audio.isPlaying ? 'Pausar música' : 'Reproducir música'}
                            className="h-11 sm:w-11 rounded-xl bg-[var(--apex-gold)] text-slate-950 hover:brightness-110 flex items-center justify-center cursor-pointer transition-all shadow-[0_6px_16px_rgba(255,201,64,0.22)]"
                        >
                            {audio.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 ml-0.5" />}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                playTabClick();
                                void nextTrack();
                            }}
                            aria-label="Siguiente canción"
                            className="h-11 sm:w-11 rounded-xl bg-white/[0.04] hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-200 cursor-pointer transition-colors"
                        >
                            <SkipForward className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {/* Clean Symmetric Tracklist */}
                <div className={`p-2 space-y-1 ${compact ? 'max-h-48 overflow-y-auto' : ''}`}>
                    {MUSIC_PLAYLIST.map((track, idx) => {
                        const isCurrent = audio.currentTrack?.id === track.id;
                        const isIncluded = audio.enabledTrackIds.includes(track.id);
                        const trackNum = String(idx + 1).padStart(2, '0');
                        return (
                            <div
                                key={track.id}
                                className={`flex items-center justify-between gap-2.5 px-2.5 py-1.5 rounded-xl border transition-colors ${
                                    isCurrent
                                        ? 'bg-[var(--apex-gold)]/10 border-[var(--apex-gold)]/35'
                                        : 'bg-transparent border-transparent hover:bg-white/[0.04]'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => void playTrackById(track.id)}
                                    className="flex items-center gap-3 min-w-0 flex-1 min-h-[40px] text-left cursor-pointer"
                                >
                                    <span className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-black tabular-nums shrink-0 ${
                                        isCurrent
                                            ? 'bg-[var(--apex-gold)] text-slate-950'
                                            : 'bg-white/5 text-slate-300'
                                    }`}>
                                        {isCurrent && audio.isPlaying ? <Pause className="w-3.5 h-3.5" /> : trackNum}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className={`text-xs sm:text-sm font-bold truncate ${isCurrent ? 'text-[var(--apex-gold)]' : 'text-white'}`}>
                                            {track.title}
                                        </p>
                                        <p className="text-xs text-slate-300 truncate">
                                            {track.genre} · {track.durationLabel}
                                        </p>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        playTabClick();
                                        toggleTrackEnabled(track.id);
                                    }}
                                    title={isIncluded ? 'Incluida en rotación' : 'Excluida de rotación'}
                                    aria-label={`Incluir ${track.title} en rotación`}
                                    aria-pressed={isIncluded}
                                    className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                        isIncluded
                                            ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                                            : 'bg-white/[0.03] border-white/10 text-slate-400 hover:text-white'
                                    }`}
                                >
                                    <Check className={`w-4 h-4 ${isIncluded ? 'opacity-100' : 'opacity-25'}`} />
                                </button>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};
