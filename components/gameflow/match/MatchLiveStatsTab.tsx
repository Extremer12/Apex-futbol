import React from 'react';
import { MatchLiveStats, Team } from '../../../types';

interface MatchLiveStatsTabProps {
    stats: MatchLiveStats;
    momentum: number[];
    activeTab: 'ticker' | 'stats';
    homeTeam: Team;
    awayTeam: Team;
    homeColor: string;
    awayColor: string;
}

export const MatchLiveStatsTab: React.FC<MatchLiveStatsTabProps> = React.memo(({
    stats,
    momentum,
    activeTab,
    homeTeam,
    awayTeam,
    homeColor,
    awayColor,
}) => {
    return (
        <div
            className={`md:col-span-5 flex flex-col gap-3.5 overflow-y-auto min-h-0 ${
                activeTab !== 'stats' ? 'hidden md:flex' : 'flex'
            }`}
        >
            {/* Team Color Legend & Possession */}
            <div className="apex-card p-4 space-y-2.5">
                <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-[var(--apex-text-secondary)]">
                    <span className="flex items-center gap-1.5 truncate">
                        <span className="w-2 h-2 rounded-full" style={{ background: homeColor }} />
                        <span className="truncate">{homeTeam.shortName || homeTeam.name}</span>
                    </span>
                    <span>Posesión</span>
                    <span className="flex items-center gap-1.5 truncate">
                        <span className="truncate">{awayTeam.shortName || awayTeam.name}</span>
                        <span className="w-2 h-2 rounded-full" style={{ background: awayColor }} />
                    </span>
                </div>

                <div className="flex items-baseline justify-between">
                    <span className="font-display tabular text-2xl font-extrabold text-white">
                        {Math.round(stats.homePossession)}%
                    </span>
                    <span className="font-display tabular text-2xl font-extrabold text-white">
                        {Math.round(stats.awayPossession)}%
                    </span>
                </div>

                <div className="h-2.5 bg-black/40 rounded-full overflow-hidden flex p-0.5 gap-1 border border-white/[0.06]">
                    <div
                        className="h-full rounded-l-full transition-all duration-500"
                        style={{ width: `${stats.homePossession}%`, background: homeColor }}
                    />
                    <div
                        className="h-full rounded-r-full transition-all duration-500"
                        style={{ width: `${stats.awayPossession}%`, background: awayColor }}
                    />
                </div>
            </div>

            {/* Comparative Match Metrics */}
            <div className="apex-card p-4 space-y-3.5">
                <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-white">
                    Estadísticas del Encuentro
                </h3>

                {[
                    { label: 'Goles Esperados (xG)', home: Number((stats.homeXg ?? 0).toFixed(2)), away: Number((stats.awayXg ?? 0).toFixed(2)), format: (v: number) => v.toFixed(2) },
                    { label: 'Tiros Totales', home: stats.homeShots, away: stats.awayShots, format: (v: number) => String(v) },
                    { label: 'Tiros al Arco', home: stats.homeShotsOnTarget, away: stats.awayShotsOnTarget, format: (v: number) => String(v) },
                    { label: 'Córners', home: stats.homeCorners ?? 0, away: stats.awayCorners ?? 0, format: (v: number) => String(v) },
                    { label: 'Atajadas', home: stats.homeSaves ?? 0, away: stats.awaySaves ?? 0, format: (v: number) => String(v) },
                    { label: 'Faltas Cometidas', home: stats.homeFouls, away: stats.awayFouls, format: (v: number) => String(v) },
                ].map((row) => {
                    const total = Math.max(0.01, row.home + row.away);
                    const homePct = (row.home / total) * 100;
                    const awayPct = (row.away / total) * 100;
                    return (
                        <div key={row.label} className="space-y-1">
                            <div className="flex items-baseline justify-between text-xs">
                                <span className="font-display tabular text-base font-extrabold text-white">
                                    {row.format(row.home)}
                                </span>
                                <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--apex-text-secondary)]">
                                    {row.label}
                                </span>
                                <span className="font-display tabular text-base font-extrabold text-white">
                                    {row.format(row.away)}
                                </span>
                            </div>
                            <div className="h-1.5 bg-black/40 rounded-full overflow-hidden flex gap-0.5">
                                <div
                                    className="h-full rounded-l-full transition-all duration-300"
                                    style={{ width: `${homePct}%`, background: homeColor }}
                                />
                                <div
                                    className="h-full rounded-r-full transition-all duration-300"
                                    style={{ width: `${awayPct}%`, background: awayColor }}
                                />
                            </div>
                        </div>
                    );
                })}

                {/* Momentum Rhythm */}
                <div className="pt-3 border-t border-white/[0.07]">
                    <div className="flex justify-between text-[9px] font-extrabold text-[var(--apex-text-muted)] uppercase tracking-widest mb-1.5">
                        <span>Dominio {homeTeam.shortName || 'Local'}</span>
                        <span>Dominio {awayTeam.shortName || 'Visita'}</span>
                    </div>
                    <div className="flex items-end justify-center gap-1 h-11 bg-black/35 rounded-xl p-2 border border-white/[0.05]">
                        {momentum.map((val, i) => (
                            <div
                                key={i}
                                className="w-full rounded-sm transition-all duration-300"
                                style={{
                                    height: `${Math.max(12, Math.min(100, Math.abs(val) * 2))}%`,
                                    background: val >= 0 ? homeColor : awayColor,
                                    opacity: 0.35 + (i / momentum.length) * 0.65,
                                }}
                            />
                        ))}
                    </div>
                </div>

                {/* Discipline (Cards) */}
                <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between text-xs">
                    <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-amber-300 font-bold tabular">
                            {stats.homeYellowCards ?? 0}A
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 font-bold tabular">
                            {stats.homeRedCards ?? 0}R
                        </span>
                    </div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-[var(--apex-text-secondary)]">
                        Tarjetas
                    </span>
                    <div className="flex items-center gap-2">
                        <span className="px-1.5 py-0.5 rounded bg-amber-400/20 border border-amber-400/40 text-amber-300 font-bold tabular">
                            {stats.awayYellowCards ?? 0}A
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-red-500/20 border border-red-500/40 text-red-300 font-bold tabular">
                            {stats.awayRedCards ?? 0}R
                        </span>
                    </div>
                </div>

                {/* Tactical Verdict */}
                <div className="pt-3 border-t border-white/[0.07]">
                    <span className="text-[9px] font-extrabold text-[var(--apex-gold)] uppercase tracking-widest block mb-1">
                        Lectura Táctica
                    </span>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                        {(() => {
                            const homeName = homeTeam.shortName || homeTeam.name;
                            const awayName = awayTeam.shortName || awayTeam.name;
                            const possDiff = stats.homePossession - stats.awayPossession;
                            const xgDiff = (stats.homeXg ?? 0) - (stats.awayXg ?? 0);
                            const maxSaves = Math.max(stats.homeSaves ?? 0, stats.awaySaves ?? 0);
                            if (Math.abs(possDiff) >= 12 && (possDiff > 0 ? xgDiff < 0 : xgDiff > 0)) {
                                const dom = possDiff > 0 ? homeName : awayName;
                                const eff = possDiff > 0 ? awayName : homeName;
                                return `${dom} monopolizó la tenencia (${Math.round(Math.max(stats.homePossession, stats.awayPossession))}%), pero ${eff} generó mayor peligro en transición.`;
                            }
                            if (maxSaves >= 5) {
                                const gkTeam = (stats.homeSaves ?? 0) >= (stats.awaySaves ?? 0) ? homeName : awayName;
                                return `El arquero de ${gkTeam} fue determinante bajo los tres palos con ${maxSaves} atajadas clave.`;
                            }
                            if (Math.abs(xgDiff) >= 0.6) {
                                const better = xgDiff > 0 ? homeName : awayName;
                                return `${better} impuso condiciones en área rival con mayor volumen de ocasiones claras (${Math.max(stats.homeXg ?? 0, stats.awayXg ?? 0).toFixed(2)} xG).`;
                            }
                            return `Duelo equilibrado en la zona media entre ${homeName} y ${awayName}, definido por detalles en las áreas.`;
                        })()}
                    </p>
                </div>
            </div>
        </div>
    );
});
