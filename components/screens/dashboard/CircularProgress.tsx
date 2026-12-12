import React from 'react';
import type { LucideIcon } from 'lucide-react';
import { Target } from 'lucide-react';

interface CircularProgressProps {
    value: number;
    label: string;
    color: string;
    status: string;
    icon?: LucideIcon;
    /** Minimum healthy level, shown as a marker on the bar */
    goal?: number;
}

const SEGMENTS = 20;

/**
 * KPI card (fan approval, board confidence): large glowing value, per-metric accent color,
 * segmented gauge with a visible objective marker.
 */
export const CircularProgress: React.FC<CircularProgressProps> = React.memo(({
    value,
    label,
    color,
    status,
    icon: Icon,
    goal = 50
}) => {
    const clamped = Math.max(0, Math.min(100, value));
    const filled = Math.round((clamped / 100) * SEGMENTS);
    const meetsGoal = clamped >= goal;

    return (
        <div
            className="relative overflow-hidden rounded-2xl border p-4 sm:p-5 flex flex-col justify-between min-h-[168px]"
            style={{
                borderColor: `${color}40`,
                background: `linear-gradient(145deg, ${color}26 0%, #0E1527 55%, #0A1020 100%)`,
                boxShadow: `0 10px 30px -14px ${color}66, inset 0 1px 0 rgba(255,255,255,0.06)`
            }}
        >
            {/* Accent stripe */}
            <div
                aria-hidden
                className="absolute left-0 top-0 bottom-0 w-1"
                style={{ background: `linear-gradient(180deg, ${color}, ${color}00)` }}
            />
            {/* Watermark icon */}
            {Icon && (
                <Icon
                    aria-hidden
                    className="absolute -right-3 -bottom-3 w-24 h-24 pointer-events-none"
                    style={{ color, opacity: 0.1 }}
                />
            )}

            <div className="relative flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    {Icon && (
                        <span
                            className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border"
                            style={{ backgroundColor: `${color}22`, borderColor: `${color}55`, color }}
                        >
                            <Icon className="w-4 h-4" />
                        </span>
                    )}
                    <span className="text-xs font-black tracking-wide text-white uppercase leading-tight">{label}</span>
                </div>
                <span
                    className="text-[10px] font-black uppercase px-2.5 py-1 rounded-full border shrink-0"
                    style={{ color, borderColor: `${color}66`, backgroundColor: `${color}1F` }}
                >
                    {status}
                </span>
            </div>

            <div className="relative flex items-end justify-between gap-2 mt-3">
                <span
                    className="text-5xl font-black tracking-tighter leading-none tabular-nums text-white"
                    style={{ textShadow: `0 0 24px ${color}88` }}
                >
                    {clamped}
                    <span className="text-2xl align-top ml-0.5" style={{ color }}>%</span>
                </span>
                <span
                    className={`inline-flex items-center gap-1 text-[10px] font-bold px-2 py-1 rounded-lg ${
                        meetsGoal ? 'bg-emerald-500/15 text-emerald-300' : 'bg-rose-500/15 text-rose-300'
                    }`}
                >
                    <Target className="w-3 h-3" />
                    Meta {goal}%
                </span>
            </div>

            {/* Segmented gauge */}
            <div className="relative mt-4" role="img" aria-label={`${label}: ${clamped}%, meta ${goal}%`}>
                <div className="flex gap-[3px]">
                    {Array.from({ length: SEGMENTS }).map((_, i) => (
                        <span
                            key={i}
                            className="h-2.5 flex-1 rounded-[3px]"
                            style={
                                i < filled
                                    ? { backgroundColor: color, boxShadow: `0 0 8px ${color}99` }
                                    : { backgroundColor: 'rgba(255,255,255,0.07)' }
                            }
                        />
                    ))}
                </div>
                <span
                    aria-hidden
                    className="absolute -top-1 -bottom-1 w-0.5 bg-white/70 rounded"
                    style={{ left: `${goal}%` }}
                />
            </div>
        </div>
    );
});
