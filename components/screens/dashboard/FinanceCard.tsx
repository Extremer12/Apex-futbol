import React from 'react';
import { formatCurrencyShort } from '../../../utils';
import { Wallet, ArrowLeftRight, TrendingUp, TrendingDown } from 'lucide-react';

interface FinanceCardProps {
    balance: number;
    budget: number;
}

export const FinanceCard: React.FC<FinanceCardProps> = React.memo(({ balance, budget }) => {
    const isPositive = balance >= 0;
    const accent = isPositive ? '#FFC940' : '#FB7185';
    const StatusIcon = isPositive ? TrendingUp : TrendingDown;
    const budgetShare = balance > 0 ? Math.max(0, Math.min(100, Math.round((budget / balance) * 100))) : 0;

    return (
        <div
            className="relative overflow-hidden rounded-2xl border p-4 sm:p-5 flex flex-col justify-between min-h-[168px]"
            style={{
                borderColor: `${accent}45`,
                background: `linear-gradient(145deg, ${accent}2A 0%, #0E1527 55%, #0A1020 100%)`,
                boxShadow: `0 10px 30px -14px ${accent}77, inset 0 1px 0 rgba(255,255,255,0.06)`
            }}
        >
            <div
                aria-hidden
                className="absolute left-0 top-0 bottom-0 w-1"
                style={{ background: `linear-gradient(180deg, ${accent}, ${accent}00)` }}
            />
            <Wallet
                aria-hidden
                className="absolute -right-3 -bottom-3 w-24 h-24 pointer-events-none"
                style={{ color: accent, opacity: 0.1 }}
            />

            <div className="relative flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                    <span
                        className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border"
                        style={{ backgroundColor: `${accent}22`, borderColor: `${accent}55`, color: accent }}
                    >
                        <Wallet className="w-4 h-4" />
                    </span>
                    <span className="text-xs font-black tracking-wide text-white uppercase leading-tight">Finanzas</span>
                </div>
                <span
                    className={`inline-flex items-center gap-1 text-[10px] font-black uppercase px-2.5 py-1 rounded-full border shrink-0 ${
                        isPositive
                            ? 'text-emerald-300 bg-emerald-500/15 border-emerald-400/40'
                            : 'text-rose-300 bg-rose-500/15 border-rose-400/40'
                    }`}
                >
                    <StatusIcon className="w-3 h-3" />
                    {isPositive ? 'Solvencia' : 'Déficit'}
                </span>
            </div>

            <div className="relative mt-3">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block mb-1">Balance en caja</span>
                <div
                    className="text-4xl sm:text-[2.6rem] font-black tracking-tighter leading-none tabular-nums text-white"
                    style={{ textShadow: `0 0 24px ${accent}77` }}
                >
                    {formatCurrencyShort(balance)}
                </div>
            </div>

            <div className="relative mt-4 rounded-xl bg-black/35 border border-white/10 px-3 py-2.5">
                <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-300">
                        <ArrowLeftRight className="w-3 h-3 text-[var(--apex-gold)]" />
                        Para fichajes
                    </span>
                    <span className="text-sm font-black tabular-nums text-[var(--apex-gold)]">{formatCurrencyShort(budget)}</span>
                </div>
                <div className="mt-2 h-1.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                        className="h-full rounded-full"
                        style={{ width: `${budgetShare}%`, background: 'linear-gradient(90deg, #F59E0B, #FFE27A)' }}
                    />
                </div>
            </div>
        </div>
    );
});
