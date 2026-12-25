import React, { useEffect, useRef, useState } from 'react';
import { Screen } from '../../../types';
import { formatCurrencyShort } from '../../../utils';
import { Minus, TrendingDown, TrendingUp } from 'lucide-react';

interface DashboardMetricsStripProps {
    balance: number;
    fanApproval: number;
    fanTrend?: 'rising' | 'stable' | 'falling';
    boardConfidence: number;
    onNavigate: (screen: Screen) => void;
}

function useAnimatedNumber(target: number, durationMs = 280): number {
    const [display, setDisplay] = useState(target);
    const prevRef = useRef(target);

    useEffect(() => {
        const start = prevRef.current;
        if (start === target) return;

        const prefersReduced = typeof window !== 'undefined'
            && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        if (prefersReduced) {
            prevRef.current = target;
            setDisplay(target);
            return;
        }

        let raf = 0;
        const startTime = performance.now();
        const tick = (now: number) => {
            const p = Math.min(1, (now - startTime) / durationMs);
            const eased = 1 - Math.pow(1 - p, 3);
            setDisplay(Math.round(start + (target - start) * eased));
            if (p < 1) {
                raf = requestAnimationFrame(tick);
            } else {
                prevRef.current = target;
            }
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [target, durationMs]);

    return display;
}

export const DashboardMetricsStrip: React.FC<DashboardMetricsStripProps> = React.memo(({
    balance,
    fanApproval,
    fanTrend = 'stable',
    boardConfidence,
    onNavigate,
}) => {
    const prevBalanceRef = useRef(balance);
    const [balanceDir, setBalanceDir] = useState<'up' | 'down' | 'flat'>('flat');
    const prevBoardRef = useRef(boardConfidence);
    const [boardDir, setBoardDir] = useState<'up' | 'down' | 'flat'>('flat');

    useEffect(() => {
        if (balance > prevBalanceRef.current) setBalanceDir('up');
        else if (balance < prevBalanceRef.current) setBalanceDir('down');
        prevBalanceRef.current = balance;
    }, [balance]);

    useEffect(() => {
        if (boardConfidence > prevBoardRef.current) setBoardDir('up');
        else if (boardConfidence < prevBoardRef.current) setBoardDir('down');
        prevBoardRef.current = boardConfidence;
    }, [boardConfidence]);

    const animBalance = useAnimatedNumber(Math.round(balance));
    const animFans = useAnimatedNumber(Math.round(fanApproval));
    const animBoard = useAnimatedNumber(Math.round(boardConfidence));

    const fanDir = fanTrend === 'rising' ? 'up' : fanTrend === 'falling' ? 'down' : 'flat';
    const isPositive = balance >= 0;

    const renderTrend = (dir: 'up' | 'down' | 'flat') => {
        if (dir === 'up') return <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />;
        if (dir === 'down') return <TrendingDown className="w-3.5 h-3.5 text-rose-400 shrink-0" aria-hidden="true" />;
        return <Minus className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />;
    };

    return (
        <div className="grid grid-cols-3 gap-3">
            {/* Caja */}
            <button
                type="button"
                onClick={() => onNavigate(Screen.Finances)}
                className="relative overflow-hidden rounded-2xl bg-[#0D1322] border border-white/10 hover:border-[var(--apex-gold)]/40 px-3 py-2.5 text-left transition-colors cursor-pointer active:scale-[0.98]"
            >
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block leading-none mb-1.5">
                    Caja
                </span>
                <div className="flex items-center justify-between gap-1">
                    <span className={`text-base sm:text-lg font-black tabular-nums leading-none truncate ${isPositive ? 'text-white' : 'text-rose-400'}`}>
                        {formatCurrencyShort(animBalance)}
                    </span>
                    {renderTrend(balanceDir)}
                </div>
                <div
                    className="absolute inset-x-0 bottom-0 h-[3px]"
                    style={{ backgroundColor: isPositive ? '#D4AF37' : '#F43F5E' }}
                />
            </button>

            {/* Socios */}
            <button
                type="button"
                onClick={() => onNavigate(Screen.Profile)}
                className="relative overflow-hidden rounded-2xl bg-[#0D1322] border border-white/10 hover:border-emerald-400/40 px-3 py-2.5 text-left transition-colors cursor-pointer active:scale-[0.98]"
            >
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block leading-none mb-1.5">
                    Socios
                </span>
                <div className="flex items-center justify-between gap-1">
                    <span className="text-base sm:text-lg font-black text-white tabular-nums leading-none">
                        {animFans}%
                    </span>
                    {renderTrend(fanDir)}
                </div>
                <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/10">
                    <div
                        className="h-full bg-[#22D3A0] transition-all duration-300"
                        style={{ width: `${Math.max(4, Math.min(100, animFans))}%` }}
                    />
                </div>
            </button>

            {/* Junta */}
            <button
                type="button"
                onClick={() => onNavigate(Screen.Profile)}
                className="relative overflow-hidden rounded-2xl bg-[#0D1322] border border-white/10 hover:border-sky-400/40 px-3 py-2.5 text-left transition-colors cursor-pointer active:scale-[0.98]"
            >
                <span className="text-xs font-bold uppercase tracking-wider text-slate-400 block leading-none mb-1.5">
                    Junta
                </span>
                <div className="flex items-center justify-between gap-1">
                    <span className="text-base sm:text-lg font-black text-white tabular-nums leading-none">
                        {animBoard}%
                    </span>
                    {renderTrend(boardDir)}
                </div>
                <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/10">
                    <div
                        className="h-full bg-[#4DA3FF] transition-all duration-300"
                        style={{ width: `${Math.max(4, Math.min(100, animBoard))}%` }}
                    />
                </div>
            </button>
        </div>
    );
});
