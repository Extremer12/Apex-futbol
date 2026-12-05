import React, { useState, useMemo, useId } from 'react';
import { FinancialLedgerCategory, FinancialLedgerEntry } from '../../../types';
import { formatCurrencyShort } from '../../../utils';
import { BookOpen } from 'lucide-react';

interface FinancialLedgerCardProps {
    ledger: FinancialLedgerEntry[];
}

type LedgerFilter = 'ALL' | 'INCOME' | 'EXPENSE' | 'TRANSFERS';

const CATEGORY_LABELS: Record<FinancialLedgerCategory, string> = {
    matchday: 'Taquilla',
    transfer_in: 'Fichaje',
    transfer_out: 'Venta',
    contract: 'Contrato',
    sponsor: 'Sponsor',
    loan: 'Banca',
    stadium: 'Estadio',
    prize: 'Premio',
    weekly_close: 'Cierre Sem.',
};

export const FinancialLedgerCard: React.FC<FinancialLedgerCardProps> = React.memo(({ ledger }) => {
    const captionId = useId();
    const [filter, setFilter] = useState<LedgerFilter>('ALL');

    const filteredEntries = useMemo(() => {
        const list = ledger || [];
        if (filter === 'INCOME') return list.filter(e => e.amount > 0);
        if (filter === 'EXPENSE') return list.filter(e => e.amount < 0);
        if (filter === 'TRANSFERS') return list.filter(e => e.category === 'transfer_in' || e.category === 'transfer_out' || e.category === 'contract');
        return list;
    }, [ledger, filter]);

    return (
        <div className="apex-card p-4 sm:p-5 rounded-2xl space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b border-white/10">
                <div className="flex items-center gap-2">
                    <BookOpen className="w-4 h-4 text-[var(--apex-gold)] shrink-0" />
                    <div>
                        <h3 className="text-xs font-black uppercase tracking-wider text-white">
                            Libro Mayor de Movimientos
                        </h3>
                        <p className="text-[10px] text-slate-400">
                            Registro contable auditado de los últimos movimientos de tesorería
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-1 overflow-x-auto no-scrollbar">
                    {([
                        { id: 'ALL', label: 'Todos' },
                        { id: 'INCOME', label: 'Ingresos' },
                        { id: 'EXPENSE', label: 'Gastos' },
                        { id: 'TRANSFERS', label: 'Mercado' },
                    ] as const).map(f => (
                        <button
                            key={f.id}
                            type="button"
                            onClick={() => setFilter(f.id)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider cursor-pointer transition-colors ${
                                filter === f.id
                                    ? 'bg-[var(--apex-gold)] text-slate-950'
                                    : 'bg-white/5 text-slate-400 hover:text-white'
                            }`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>
            </div>

            {filteredEntries.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-500">
                    Sin movimientos contables registrados en esta categoría todavía.
                </div>
            ) : (
                <div
                    tabIndex={0}
                    role="region"
                    aria-labelledby={captionId}
                    className="apex-ledger-wrapper"
                >
                    <table className="apex-ledger-table">
                        <caption id={captionId} className="sr-only">
                            Libro Mayor de Movimientos recientes del club
                        </caption>
                        <thead>
                            <tr className="text-[10px] font-black uppercase tracking-wider text-slate-400 border-b border-white/10">
                                <th scope="col" className="py-2 px-2.5">Concepto</th>
                                <th scope="col" className="py-2 px-2.5">Fecha</th>
                                <th scope="col" className="py-2 px-2.5">Rubro</th>
                                <th scope="col" className="py-2 px-2.5 text-right">Importe</th>
                                <th scope="col" className="py-2 px-2.5 text-right">Saldo Final</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5 text-xs">
                            {filteredEntries.slice(0, 20).map(entry => {
                                const isPositive = entry.amount >= 0;
                                return (
                                    <tr key={entry.id} className="hover:bg-white/[0.02]">
                                        <th scope="row" className="py-2.5 px-2.5 font-bold text-white max-w-[240px] truncate">
                                            {entry.label}
                                        </th>
                                        <td className="py-2.5 px-2.5 text-[11px] text-slate-400 whitespace-nowrap">
                                            S{entry.week} · {entry.date}
                                        </td>
                                        <td className="py-2.5 px-2.5 whitespace-nowrap">
                                            <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-white/5 border border-white/10 text-slate-300">
                                                {CATEGORY_LABELS[entry.category] || 'Otro'}
                                            </span>
                                        </td>
                                        <td className={`py-2.5 px-2.5 font-black text-right whitespace-nowrap tabular-nums ${
                                            isPositive ? 'text-emerald-400' : 'text-rose-400'
                                        }`}>
                                            {isPositive ? '+' : ''}{formatCurrencyShort(entry.amount)}
                                        </td>
                                        <td className="py-2.5 px-2.5 font-bold text-slate-300 text-right whitespace-nowrap tabular-nums">
                                            {formatCurrencyShort(entry.balanceAfter)}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
});
