import React, { useState, useMemo } from 'react';
import { Sponsor } from '../../../types';
import { formatCurrencyShort } from '../../../utils';
import { SPONSOR_SLOTS, getSectorLabel } from './financesUiTypes';
import { ApexSponsorIcon } from './FinancesIcons';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { EmptyState } from '../transfers/TransferUI';

interface FinancesSponsorsTabProps {
    sponsors: Sponsor[];
    availableSponsors: Sponsor[];
    refreshCooldownWeeks?: number;
    onStartNegotiation: (sponsor: Sponsor) => void;
    onRequestTermination: (sponsor: Sponsor) => void;
    onRefreshMarket: () => void;
}

const SLOT_FILTERS: { key: Sponsor['type'] | 'all'; label: string }[] = [
    { key: 'all', label: 'Todos' },
    { key: 'shirt', label: 'Camiseta' },
    { key: 'kit', label: 'Indumentaria' },
    { key: 'stadium', label: 'Estadio' },
    { key: 'training', label: 'Manga' },
];

export const FinancesSponsorsTab: React.FC<FinancesSponsorsTabProps> = React.memo(({
    sponsors,
    availableSponsors,
    refreshCooldownWeeks = 0,
    onStartNegotiation,
    onRequestTermination,
    onRefreshMarket
}) => {
    const canRefresh = refreshCooldownWeeks <= 0;
    const [selectedSlotFilter, setSelectedSlotFilter] = useState<Sponsor['type'] | 'all'>('all');

    const filteredOffers = useMemo(() => {
        if (selectedSlotFilter === 'all') return availableSponsors;
        return availableSponsors.filter(s => s.type === selectedSlotFilter);
    }, [availableSponsors, selectedSlotFilter]);

    return (
        <div className="space-y-4">
            {/* 1. 4 ESPACIOS DEL CLUB EN MOSAICOS */}
            <section className="space-y-2.5">
                <div className="flex items-center justify-between px-1">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                        Espacios ({sponsors.length}/4)
                    </h3>
                </div>

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                    {SPONSOR_SLOTS.map(slotMeta => {
                        const activeSponsor = sponsors.find(s => s.type === slotMeta.type);
                        const accent = activeSponsor ? (activeSponsor.brandColor || slotMeta.accentColor) : 'rgba(255,255,255,0.12)';

                        return (
                            <div
                                key={slotMeta.type}
                                className="apex-card p-3.5 rounded-2xl flex flex-col justify-between gap-3 border-t-2"
                                style={{ borderTopColor: accent }}
                            >
                                <div className="space-y-1.5 min-w-0">
                                    <div className="flex items-center justify-between gap-1">
                                        <span className="text-xs font-bold uppercase tracking-wider text-slate-400 truncate">
                                            {slotMeta.title}
                                        </span>
                                        <ApexSponsorIcon className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                                    </div>

                                    {activeSponsor ? (
                                        <>
                                            <div className="text-sm font-black text-white truncate">{activeSponsor.name}</div>
                                            <div className="text-xs font-bold text-emerald-400 tabular-nums">
                                                {formatCurrencyShort(activeSponsor.weeklyIncome)}/sem · {activeSponsor.duration}s
                                            </div>
                                        </>
                                    ) : (
                                        <>
                                            <div className="text-sm font-bold text-slate-300">Disponible</div>
                                            <div className="text-xs text-slate-400">Sin contrato</div>
                                        </>
                                    )}
                                </div>

                                {activeSponsor ? (
                                    <button
                                        type="button"
                                        onClick={() => onRequestTermination(activeSponsor)}
                                        className="w-full min-h-[40px] rounded-xl bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 text-xs font-black uppercase tracking-wider cursor-pointer"
                                    >
                                        Rescindir
                                    </button>
                                ) : (
                                    <button
                                        type="button"
                                        onClick={() => setSelectedSlotFilter(slotMeta.type)}
                                        className="w-full min-h-[40px] rounded-xl bg-[var(--apex-gold)]/15 hover:bg-[var(--apex-gold)]/25 text-[var(--apex-gold)] border border-[var(--apex-gold)]/30 text-xs font-black uppercase tracking-wider cursor-pointer"
                                    >
                                        Ver ofertas
                                    </button>
                                )}
                            </div>
                        );
                    })}
                </div>
            </section>

            {/* 2. LISTA COMPACTA DE OFERTAS */}
            <section className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                        Ofertas ({filteredOffers.length})
                    </h3>
                    <button
                        type="button"
                        onClick={onRefreshMarket}
                        disabled={!canRefresh}
                        className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 rounded-xl border text-xs font-bold ${
                            canRefresh
                                ? 'bg-white/5 hover:bg-white/10 text-slate-200 hover:text-white border-white/10 cursor-pointer'
                                : 'bg-white/[0.02] text-slate-400 border-white/10 cursor-not-allowed'
                        }`}
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>{canRefresh ? 'Renovar' : `En ${refreshCooldownWeeks} sem`}</span>
                    </button>
                </div>

                {/* Slot Filter Pills */}
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
                    {SLOT_FILTERS.map(f => {
                        const active = selectedSlotFilter === f.key;
                        return (
                            <button
                                key={f.key}
                                type="button"
                                onClick={() => setSelectedSlotFilter(f.key)}
                                className={`min-h-[38px] px-3.5 rounded-full text-xs whitespace-nowrap transition-colors cursor-pointer ${
                                    active
                                        ? 'bg-[var(--apex-gold)] text-slate-950 font-black'
                                        : 'bg-white/5 text-slate-300 hover:text-white font-bold'
                                }`}
                            >
                                {f.label}
                            </button>
                        );
                    })}
                </div>

                {filteredOffers.length > 0 ? (
                    <div className="apex-card rounded-2xl divide-y divide-white/10 overflow-hidden">
                        {filteredOffers.map(offer => {
                            const slotLabel =
                                offer.type === 'shirt' ? 'Camiseta' :
                                offer.type === 'kit' ? 'Indumentaria' :
                                offer.type === 'stadium' ? 'Estadio' : 'Manga';
                            return (
                                <button
                                    key={offer.id}
                                    type="button"
                                    onClick={() => onStartNegotiation(offer)}
                                    className="w-full min-h-[56px] px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-white/[0.04] transition-colors cursor-pointer group"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div
                                            className="w-9 h-9 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center font-black text-sm shrink-0"
                                            style={{ color: offer.brandColor || '#FFC940' }}
                                        >
                                            {offer.name.charAt(0)}
                                        </div>
                                        <div className="min-w-0">
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm font-black text-white group-hover:text-[var(--apex-gold)] truncate">
                                                    {offer.name}
                                                </span>
                                                <span className="text-xs font-bold px-2 py-0.5 rounded bg-white/5 text-slate-300 shrink-0">
                                                    {slotLabel}
                                                </span>
                                            </div>
                                            <div className="text-xs text-slate-400 truncate">
                                                {getSectorLabel(offer.sector)} · Bono {formatCurrencyShort(offer.signingBonus || offer.weeklyIncome * 4)} · {offer.duration || 52} sem
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-2 shrink-0">
                                        <div className="text-right">
                                            <div className="text-sm font-black text-emerald-400 tabular-nums">
                                                {formatCurrencyShort(offer.weeklyIncome)}
                                            </div>
                                            <div className="text-xs text-slate-400">/sem</div>
                                        </div>
                                        <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-white" />
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                ) : (
                    <div className="apex-card rounded-2xl">
                        <EmptyState
                            icon={<ApexSponsorIcon className="w-6 h-6" />}
                            title="Sin propuestas en esta categoría"
                            text="Prueba otro filtro o renueva el mercado."
                            action={
                                <button
                                    type="button"
                                    onClick={onRefreshMarket}
                                    disabled={!canRefresh}
                                    className={`min-h-[44px] px-4 rounded-xl text-xs font-black uppercase tracking-wider ${
                                        canRefresh
                                            ? 'bg-[var(--apex-gold)] text-slate-950 cursor-pointer'
                                            : 'bg-white/5 text-slate-400 cursor-not-allowed'
                                    }`}
                                >
                                    {canRefresh ? 'Renovar mercado' : `En ${refreshCooldownWeeks} sem`}
                                </button>
                            }
                        />
                    </div>
                )}
            </section>
        </div>
    );
});
