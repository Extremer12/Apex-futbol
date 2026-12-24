import React, { useMemo } from 'react';
import { Offer, Player, Team } from '../../../types';
import { LoadingSpinner } from '../../icons';
import { Modal } from '../../ui/Modal';
import { Minus, Plus } from 'lucide-react';
import { PlayerPhoto, TeamLogo } from '../../../data/teams/helpers';
import { formatTransferFee, normalizeMonetaryValue } from '../../../utils';
import { evaluateIncomingCounterOfferRisk } from '../../../services/negotiationEngine';

interface CounterOfferModalProps {
    data: { offer: Offer; player: Player; buyer: Team };
    counterValue: number;
    setCounterValue: React.Dispatch<React.SetStateAction<number>>;
    isEvaluatingCounter: boolean;
    onSendCounterToBuyer: () => void;
    onClose: () => void;
}

export const CounterOfferModal: React.FC<CounterOfferModalProps> = ({
    data,
    counterValue,
    setCounterValue,
    isEvaluatingCounter,
    onSendCounterToBuyer,
    onClose,
}) => {
    const rawInitialOffer = normalizeMonetaryValue(data.offer.offerValue);
    const playerValue = normalizeMonetaryValue(data.player.value);
    const minVal = Math.max(100_000, Math.round((rawInitialOffer * 0.9) / 100_000) * 100_000);
    const maxVal = Math.max(minVal + 500_000, Math.round((Math.max(rawInitialOffer * 1.9, playerValue * 1.95)) / 100_000) * 100_000);
    const stepVal = playerValue < 2_000_000 ? 100_000 : playerValue < 15_000_000 ? 250_000 : 1_000_000;

    const risk = useMemo(
        () => evaluateIncomingCounterOfferRisk({
            player: data.player,
            counterValue,
            originalOffer: rawInitialOffer,
            buyerTeam: data.buyer,
        }),
        [data.player, data.buyer, counterValue, rawInitialOffer]
    );

    const setPercentageAbove = (percent: number) => {
        const calculated = Math.round((rawInitialOffer * (1 + percent / 100)) / 100_000) * 100_000;
        setCounterValue(Math.max(minVal, Math.min(maxVal, calculated)));
    };

    const barColor = risk.level === 'safe' ? 'bg-emerald-400' : risk.level === 'tense' ? 'bg-amber-400' : 'bg-rose-500';
    const textTone = risk.level === 'safe' ? 'text-emerald-300' : risk.level === 'tense' ? 'text-amber-300' : 'text-rose-300';
    const sliderColor = risk.level === 'safe' ? '#34d399' : risk.level === 'tense' ? '#fbbf24' : '#f43f5e';

    return (
        <Modal isOpen title={`Contraoferta: ${data.player.name}`} onClose={onClose} maxWidth="max-w-lg" hideHeader>
            <div className="bg-[#0B0F19] text-white">
                {/* Symmetrical Header */}
                <div className="px-4 sm:px-5 pt-4 pb-3.5 pr-12 border-b border-white/10 bg-[#0F1523] flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                        <PlayerPhoto player={data.player} className="w-11 h-11 rounded-xl border border-white/15 shrink-0" />
                        <div className="min-w-0">
                            <h2 className="text-base font-black text-white truncate">{data.player.name}</h2>
                            <span className="text-xs text-slate-300 font-bold tabular-nums">OVR {data.player.rating}</span>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <span className="w-6 h-6 inline-flex"><TeamLogo team={data.buyer} /></span>
                        <span className="text-xs font-black text-slate-200 max-w-[110px] truncate">{data.buyer.shortName || data.buyer.name}</span>
                    </div>
                </div>

                <div className="p-4 sm:p-5 space-y-4">
                    {/* 3-Column Metrics */}
                    <div className="grid grid-cols-3 gap-2 text-center">
                        <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                            <span className="text-xs text-slate-400 block">Valor</span>
                            <span className="text-sm font-black text-white tabular-nums">{formatTransferFee(playerValue)}</span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                            <span className="text-xs text-slate-400 block">Oferta</span>
                            <span className="text-sm font-black text-emerald-300 tabular-nums">{formatTransferFee(rawInitialOffer)}</span>
                        </div>
                        <div className="p-2.5 rounded-xl bg-white/[0.03] border border-white/10">
                            <span className="text-xs text-slate-400 block">Tu petición</span>
                            <span className="text-sm font-black text-[var(--apex-gold)] tabular-nums">{formatTransferFee(counterValue)}</span>
                        </div>
                    </div>

                    {/* Buyer Acceptance Risk Gauge */}
                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-bold">
                            <span className={textTone}>{risk.label}</span>
                            <span className={`tabular-nums font-black ${textTone}`}>{risk.acceptanceScore}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div className={`h-full rounded-full transition-all duration-200 ${barColor}`} style={{ width: `${risk.acceptanceScore}%` }} />
                        </div>
                    </div>

                    {/* Slider & Quick Chips */}
                    <div className="p-3.5 rounded-xl bg-white/[0.03] border border-white/10 space-y-3">
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                aria-label="Reducir contraoferta"
                                onClick={() => setCounterValue(prev => Math.max(minVal, prev - stepVal))}
                                className="w-10 h-10 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                                <Minus className="w-4 h-4" />
                            </button>
                            <input
                                aria-label="Monto de contraoferta"
                                type="range"
                                min={minVal}
                                max={maxVal}
                                step={stepVal}
                                value={Math.min(maxVal, Math.max(minVal, counterValue))}
                                aria-valuetext={formatTransferFee(counterValue)}
                                onChange={e => setCounterValue(Number(e.target.value))}
                                style={{
                                    ['--attr-min' as string]: minVal,
                                    ['--attr-max' as string]: maxVal,
                                    ['--control-value' as string]: Math.min(maxVal, Math.max(minVal, counterValue)),
                                    ['--slider-fill-color' as string]: sliderColor,
                                }}
                                className="apex-range flex-1"
                            />
                            <button
                                type="button"
                                aria-label="Aumentar contraoferta"
                                onClick={() => setCounterValue(prev => Math.min(maxVal, prev + stepVal))}
                                className="w-10 h-10 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                            >
                                <Plus className="w-4 h-4" />
                            </button>
                        </div>

                        <div className="grid grid-cols-4 gap-2">
                            {[10, 20, 35, 50].map(pct => (
                                <button
                                    key={pct}
                                    type="button"
                                    onClick={() => setPercentageAbove(pct)}
                                    className="h-9 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                                >
                                    +{pct}%
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                        <button
                            type="button"
                            onClick={onClose}
                            className="h-11 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 font-bold text-xs uppercase tracking-wider cursor-pointer"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={onSendCounterToBuyer}
                            disabled={isEvaluatingCounter || counterValue <= 0}
                            className="h-11 rounded-xl bg-[var(--apex-gold)] hover:brightness-105 text-slate-950 font-black text-xs uppercase tracking-wider disabled:opacity-40 flex items-center justify-center cursor-pointer"
                        >
                            {isEvaluatingCounter ? <LoadingSpinner /> : `Enviar ${formatTransferFee(counterValue)}`}
                        </button>
                    </div>
                </div>
            </div>
        </Modal>
    );
};
