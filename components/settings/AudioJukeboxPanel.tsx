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

export const AudioJukeboxPanel: React.FC<AudioJukeboxPanelProps> = ({ compact = false }) => {
    const audio = useSyncExternalStore(subscribeAudioState, getAudioSnapshot, getAudioSnapshot);
    const sfxPct = Math.round(audio.sfxVolume * 100);
    const musicPct = Math.round(audio.musicVolume * 100);

    return (
        <div className="space-y-3">
            {/* Volume & Master Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {/* SFX Control */}
                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${audio.soundEnabled ? 'bg-emerald-500/15 text-emerald-400' : 'bg-white/5 text-slate-500'}`}>
                                {audio.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-extrabold text-white truncate">Efectos (SFX)</p>
                                <p className="text-[10px] text-slate-400">{audio.soundEnabled ? `${sfxPct}%` : 'Silenciado'}</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                const next = !audio.soundEnabled;
                                setSoundEnabled(next);
                                if (next) playUiClick();
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors ${
                                audio.soundEnabled
                                    ? 'bg-emerald-500 text-slate-950'
                                    : 'bg-white/10 text-slate-300 hover:bg-white/15'
                            }`}
                        >
                            {audio.soundEnabled ? 'ON' : 'OFF'}
                        </button>
                    </div>
                    <input
                        type="range"
                        min={0}
                        max={100}
                        value={sfxPct}
                        disabled={!audio.soundEnabled}
                        onChange={(e) => setSfxVolume(Number(e.target.value) / 100)}
                        aria-label="Volumen de efectos de sonido"
                        className="w-full accent-emerald-400 h-1.5 bg-white/10 rounded-lg cursor-pointer disabled:opacity-40"
                    />
                </div>

                {/* Music Control */}
                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                            <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${audio.musicEnabled ? 'bg-[var(--apex-gold)]/15 text-[var(--apex-gold)]' : 'bg-white/5 text-slate-500'}`}>
                                <Music className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="text-xs font-extrabold text-white truncate">Música Apex Trax</p>
                                <p className="text-[10px] text-slate-400">{audio.musicEnabled ? `${musicPct}%` : 'Apagada'}</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                playTabClick();
                                setMusicEnabled(!audio.musicEnabled);
                            }}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors ${
                                audio.musicEnabled
                                    ? 'bg-[var(--apex-gold)] text-slate-950'
                                    : 'bg-white/10 text-slate-300 hover:bg-white/15'
                            }`}
                        >
                            {audio.musicEnabled ? 'ON' : 'OFF'}
                        </button>
                    </div>
                    <input
                        type="range"
                        min={0}
                        max={100}
                        value={musicPct}
                        disabled={!audio.musicEnabled}
                        onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
                        aria-label="Volumen de música"
                        className="w-full accent-[var(--apex-gold)] h-1.5 bg-white/10 rounded-lg cursor-pointer disabled:opacity-40"
                    />
                </div>
            </div>

            {/* Jukebox Player & Playlist */}
            <div className="p-3.5 rounded-2xl bg-gradient-to-br from-white/[0.05] to-white/[0.02] border border-white/10 space-y-3">
                <div className="flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-9 h-9 rounded-xl bg-[var(--apex-gold)]/15 border border-[var(--apex-gold)]/25 flex items-center justify-center shrink-0 text-[var(--apex-gold)]">
                            <Disc3 className={`w-4 h-4 ${audio.isPlaying ? 'animate-spin' : ''}`} style={{ animationDuration: '4s' }} />
                        </div>
                        <div className="min-w-0">
                            <p className="text-[10px] font-black uppercase tracking-[0.16em] text-[var(--apex-gold)]">
                                {audio.isPlaying ? 'Reproduciendo ahora' : 'Banda Sonora'}
                            </p>
                            <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                                {audio.currentTrack?.title || 'Apex Trax'}
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                        <button
                            type="button"
                            onClick={() => {
                                playTabClick();
                                setShuffleEnabled(!audio.shuffleEnabled);
                            }}
                            title={audio.shuffleEnabled ? 'Aleatorio activo' : 'Orden secuencial'}
                            aria-label="Alternar reproducción aleatoria"
                            className={`w-8 h-8 rounded-lg flex items-center justify-center border transition-colors cursor-pointer ${
                                audio.shuffleEnabled
                                    ? 'bg-[var(--apex-gold)]/20 border-[var(--apex-gold)]/40 text-[var(--apex-gold)]'
                                    : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                            }`}
                        >
                            <Shuffle className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                playTabClick();
                                void prevTrack();
                            }}
                            aria-label="Canción anterior"
                            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                        >
                            <SkipBack className="w-3.5 h-3.5" />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                playTabClick();
                                toggleMusicPlayback();
                            }}
                            aria-label={audio.isPlaying ? 'Pausar música' : 'Reproducir música'}
                            className="w-8 h-8 rounded-lg bg-[var(--apex-gold)] text-slate-950 hover:brightness-110 flex items-center justify-center cursor-pointer"
                        >
                            {audio.isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 ml-0.5" />}
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                playTabClick();
                                void nextTrack();
                            }}
                            aria-label="Siguiente canción"
                            className="w-8 h-8 rounded-lg bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white cursor-pointer"
                        >
                            <SkipForward className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>

                {/* Tracklist */}
                <div className={`space-y-1.5 ${compact ? 'max-h-40 overflow-y-auto pr-1' : ''}`}>
                    {MUSIC_PLAYLIST.map((track) => {
                        const isCurrent = audio.currentTrack?.id === track.id;
                        const isIncluded = audio.enabledTrackIds.includes(track.id);
                        return (
                            <div
                                key={track.id}
                                className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border transition-colors ${
                                    isCurrent
                                        ? 'bg-[var(--apex-gold)]/12 border-[var(--apex-gold)]/35'
                                        : 'bg-white/[0.025] border-white/5 hover:bg-white/[0.05]'
                                }`}
                            >
                                <button
                                    type="button"
                                    onClick={() => void playTrackById(track.id)}
                                    className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                                >
                                    <span className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                                        isCurrent && audio.isPlaying
                                            ? 'bg-[var(--apex-gold)] text-slate-950'
                                            : 'bg-white/5 text-slate-400'
                                    }`}>
                                        <Play className="w-3 h-3 ml-0.5" />
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className={`text-xs font-bold truncate ${isCurrent ? 'text-[var(--apex-gold)]' : 'text-white'}`}>
                                            {track.title}
                                        </p>
                                        <p className="text-[10px] text-slate-400 truncate">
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
                                    className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 cursor-pointer transition-colors ${
                                        isIncluded
                                            ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-400'
                                            : 'bg-white/5 border-white/10 text-slate-600 hover:text-slate-400'
                                    }`}
                                >
                                    {isIncluded && <Check className="w-3.5 h-3.5" />}
                                </button>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
};
