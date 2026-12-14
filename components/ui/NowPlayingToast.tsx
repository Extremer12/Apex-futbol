import React, { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Disc3, SkipForward } from 'lucide-react';
import {
    getAudioSnapshot,
    nextTrack,
    playTabClick,
    subscribeAudioState,
} from '../../services/soundService';

export const NowPlayingToast: React.FC = () => {
    const audio = useSyncExternalStore(subscribeAudioState, getAudioSnapshot, getAudioSnapshot);
    const [visible, setVisible] = useState(false);
    const lastShownTrackIdRef = useRef<string | null>(null);
    const hideTimerRef = useRef<number | null>(null);

    useEffect(() => {
        if (!audio.musicEnabled || !audio.isPlaying || !audio.currentTrack || audio.scene !== 'menu') {
            setVisible(false);
            return;
        }

        if (lastShownTrackIdRef.current === audio.currentTrack.id) return;
        lastShownTrackIdRef.current = audio.currentTrack.id;
        setVisible(true);

        if (hideTimerRef.current) {
            window.clearTimeout(hideTimerRef.current);
        }
        hideTimerRef.current = window.setTimeout(() => {
            setVisible(false);
        }, 4200);

        return () => {
            if (hideTimerRef.current) {
                window.clearTimeout(hideTimerRef.current);
            }
        };
    }, [audio.musicEnabled, audio.isPlaying, audio.currentTrack, audio.scene]);

    const handleNext = () => {
        playTabClick();
        lastShownTrackIdRef.current = null;
        void nextTrack();
    };

    return (
        <AnimatePresence>
            {visible && audio.currentTrack && (
                <motion.div
                    key={audio.currentTrack.id}
                    initial={{ opacity: 0, y: -16, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -12, scale: 0.96 }}
                    transition={{ duration: 0.24, ease: 'easeOut' }}
                    className="fixed top-16 right-3 sm:top-20 sm:right-6 z-40 max-w-[280px] sm:max-w-xs pointer-events-auto"
                >
                    <div className="flex items-center gap-3 pl-3 pr-2 py-2 rounded-2xl bg-[#0B1222]/92 backdrop-blur-xl border border-[var(--apex-gold)]/30 shadow-[0_12px_32px_rgba(0,0,0,0.65)]">
                        <div className="w-8 h-8 rounded-xl bg-[var(--apex-gold)]/15 border border-[var(--apex-gold)]/30 flex items-center justify-center shrink-0 text-[var(--apex-gold)]">
                            <Disc3 className="w-4 h-4 animate-spin" style={{ animationDuration: '4s' }} />
                        </div>
                        <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-1.5">
                                <span className="flex items-end gap-[2px] h-2.5">
                                    <span className="w-[2px] h-2 bg-[var(--apex-gold)] rounded-full animate-pulse" />
                                    <span className="w-[2px] h-2.5 bg-emerald-400 rounded-full animate-pulse" style={{ animationDelay: '150ms' }} />
                                    <span className="w-[2px] h-1.5 bg-[var(--apex-gold)] rounded-full animate-pulse" style={{ animationDelay: '300ms' }} />
                                </span>
                                <span className="text-[9px] font-black uppercase tracking-[0.18em] text-[var(--apex-gold)]">
                                    Apex Trax
                                </span>
                            </div>
                            <p className="text-xs font-extrabold text-white truncate leading-tight">
                                {audio.currentTrack.title}
                            </p>
                            <p className="text-[10px] text-slate-400 truncate">
                                {audio.currentTrack.genre}
                            </p>
                        </div>
                        <button
                            type="button"
                            onClick={handleNext}
                            data-audio="none"
                            aria-label="Siguiente canción"
                            title="Siguiente pista"
                            className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white transition-colors shrink-0 cursor-pointer"
                        >
                            <SkipForward className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
};
