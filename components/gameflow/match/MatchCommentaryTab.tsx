import React from 'react';
import { Shield } from 'lucide-react';
import { Team } from '../../../types';
import { TeamLogo } from '../../../data/teams/helpers';
import { ParsedEvent } from './matchSimHelpers';

interface MatchCommentaryTabProps {
    commentary: ParsedEvent[];
    activeTab: 'ticker' | 'stats';
    tickerContainerRef: React.RefObject<HTMLDivElement | null>;
    homeTeam: Team;
    awayTeam: Team;
    homeColor: string;
    awayColor: string;
}

export const MatchCommentaryTab: React.FC<MatchCommentaryTabProps> = React.memo(({
    commentary,
    activeTab,
    tickerContainerRef,
    homeTeam,
    awayTeam,
    homeColor,
    awayColor,
}) => {
    return (
        <div
            className={`md:col-span-7 apex-card flex flex-col overflow-hidden min-h-0 ${
                activeTab !== 'ticker' ? 'hidden md:flex' : 'flex'
            }`}
        >
            <div className="px-4 py-2.5 border-b border-white/[0.07] bg-black/25 flex items-center justify-between shrink-0">
                <span className="font-display text-sm font-extrabold uppercase tracking-wider text-white flex items-center gap-2">
                    <span className="apex-live-dot" />
                    Relato en Directo
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--apex-text-muted)] tabular">
                    {commentary.length} acciones
                </span>
            </div>

            <div
                ref={tickerContainerRef}
                className="flex-1 p-3.5 sm:p-4 overflow-y-auto space-y-2.5"
            >
                {commentary.length === 0 ? (
                    <div className="h-full flex flex-col items-center justify-center text-[var(--apex-text-muted)] py-12">
                        <div className="w-8 h-8 border-2 border-white/10 border-t-[var(--apex-brand)] rounded-full animate-spin mb-3" />
                        <p className="text-xs font-extrabold uppercase tracking-widest text-white/80">
                            Equipos en el campo
                        </p>
                        <p className="text-[11px] text-[var(--apex-text-muted)] mt-0.5">
                            Aguardando el pitido inicial…
                        </p>
                    </div>
                ) : (
                    commentary.map((evt, idx) => {
                        const evtTeam = evt.isHome ? homeTeam : awayTeam;
                        const evtColor = evt.isHome ? homeColor : awayColor;

                        if (evt.type === 'goal') {
                            return (
                                <div
                                    key={idx}
                                    className="relative overflow-hidden rounded-xl p-3.5 border border-[var(--apex-gold)]/45 animate-fade-in"
                                    style={{
                                        background: `radial-gradient(120% 100% at 0% 0%, color-mix(in srgb, ${evtColor} 24%, transparent), transparent 65%), linear-gradient(165deg, rgba(255, 201, 64, 0.14), rgba(10, 15, 30, 0.95))`,
                                    }}
                                >
                                    <div className="flex items-center justify-between gap-2 mb-1.5">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <div className="w-5 h-5 shrink-0 flex items-center justify-center">
                                                <TeamLogo team={evtTeam} className="w-full h-full object-contain" />
                                            </div>
                                            <span className="font-display text-sm font-extrabold italic uppercase tracking-wider text-[var(--apex-gold-light)]">
                                                ¡Gol de {evtTeam.name}!
                                            </span>
                                        </div>
                                        <span className="px-2 py-0.5 rounded-md bg-[var(--apex-gold)] text-[#1A1204] font-display tabular text-xs font-extrabold shrink-0">
                                            {evt.minute}&apos;
                                        </span>
                                    </div>
                                    <p className="text-xs font-semibold text-white leading-relaxed">
                                        {evt.cleanText}
                                    </p>
                                </div>
                            );
                        }

                        if (evt.type === 'whistle') {
                            return (
                                <div
                                    key={idx}
                                    className="py-2.5 px-4 rounded-xl bg-white/[0.06] border border-white/15 text-center animate-fade-in"
                                >
                                    <span className="font-display text-sm font-extrabold uppercase tracking-wider text-[var(--apex-gold-light)]">
                                        {evt.cleanText}
                                    </span>
                                </div>
                            );
                        }

                        const isYellow = evt.type === 'yellow_card';
                        const isRed = evt.type === 'red_card';
                        const isSave = evt.type === 'save';

                        return (
                            <div
                                key={idx}
                                className={`flex items-start gap-3 px-3 py-2.5 rounded-xl border transition-colors animate-fade-in ${
                                    isRed
                                        ? 'bg-[var(--apex-red)]/10 border-[var(--apex-red)]/35'
                                        : isYellow
                                        ? 'bg-[var(--apex-gold)]/[0.07] border-[var(--apex-gold)]/25'
                                        : isSave
                                        ? 'bg-[var(--apex-brand)]/[0.07] border-[var(--apex-brand)]/25'
                                        : 'bg-white/[0.025] border-white/[0.06]'
                                }`}
                            >
                                {/* Clean Single Minute Badge */}
                                <span className="font-display tabular text-sm font-extrabold text-[var(--apex-text-secondary)] w-8 shrink-0 pt-0.5">
                                    {evt.minute}&apos;
                                </span>

                                {/* Custom Graphic Indicator (No Emojis / No Broken Glyphs) */}
                                <div className="pt-1 shrink-0">
                                    {isYellow ? (
                                        <span
                                            aria-label="Tarjeta amarilla"
                                            className="block w-3 h-4 rounded-[2px] bg-[#FACC15] shadow-[0_0_8px_rgba(250,204,21,0.55)]"
                                        />
                                    ) : isRed ? (
                                        <span
                                            aria-label="Tarjeta roja"
                                            className="block w-3 h-4 rounded-[2px] bg-[#FF3D6E] shadow-[0_0_8px_rgba(255,61,110,0.65)]"
                                        />
                                    ) : isSave ? (
                                        <Shield className="w-3.5 h-3.5 text-[var(--apex-brand)]" />
                                    ) : (
                                        <span
                                            className="block w-1.5 h-1.5 rounded-full mt-1"
                                            style={{ background: evtColor }}
                                        />
                                    )}
                                </div>

                                <p className="flex-1 text-xs text-slate-200 leading-relaxed">
                                    {evt.cleanText}
                                </p>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
});
