import React from 'react';
import { GameState } from '../../../types';
import { calculateMatchdayRevenue } from '../../../services/economy';
import { calculateMembershipRevenue, generateClubMembership } from '../../../services/membership';
import { formatCurrencyShort } from '../../../utils';
import { Landmark, Users, Ticket, Megaphone, ShoppingBag } from 'lucide-react';

interface StadiumRevenueCardProps {
    gameState: GameState;
}

export const StadiumRevenueCard: React.FC<StadiumRevenueCardProps> = React.memo(({ gameState }) => {
    const stadium = gameState.stadium;
    const team = gameState.team;
    const membership = gameState.membership || generateClubMembership(team, stadium);
    const membershipPolicy = gameState.finances?.membershipPolicy || 'standard';

    const currentTable = gameState.leagueTables[team.leagueId] || [];
    const leaguePosition = currentTable.find(r => r.teamId === team.id)?.position || (team.tier === 'Top' ? 2 : team.tier === 'Mid' ? 8 : 15);

    const singleMatchdayRevenue = calculateMatchdayRevenue(stadium, leaguePosition, false, gameState.finances?.ticketPolicy || 'standard');
    const monthlyMatchday = singleMatchdayRevenue * 2;

    const monthlyMembership = calculateMembershipRevenue(membership, membershipPolicy) * 4;

    const weeklySponsors = (gameState.sponsors || []).reduce((sum, s) => sum + s.weeklyIncome, 0);
    const monthlyCommercial = weeklySponsors > 0
        ? weeklySponsors * 4
        : Math.floor(monthlyMatchday * 0.45);

    const facilityMultiplier = 1 + ((stadium.facilityLevel || 1) - 1) * 0.15;
    const monthlyConcessions = Math.floor(stadium.capacity * 6.5 * facilityMultiplier * 2);
    const totalMonthly = monthlyMatchday + monthlyMembership + monthlyCommercial + monthlyConcessions;

    const incomeTiles = [
        { label: 'Socios', value: monthlyMembership, color: '#22D3A0', icon: Users },
        { label: 'Taquilla', value: monthlyMatchday, color: '#4DA3FF', icon: Ticket },
        { label: 'Sponsors', value: monthlyCommercial, color: '#B48CFF', icon: Megaphone },
        { label: 'VIP y Tienda', value: monthlyConcessions, color: '#FFC940', icon: ShoppingBag },
    ];

    return (
        <div
            className="relative overflow-hidden rounded-2xl border border-[var(--apex-gold)]/30 p-4 sm:p-5"
            style={{
                background: 'linear-gradient(135deg, rgba(255,201,64,0.16) 0%, #0E1527 50%, #0A1020 100%)',
                boxShadow: '0 10px 30px -14px rgba(255,201,64,0.45), inset 0 1px 0 rgba(255,255,255,0.06)'
            }}
        >
            <div aria-hidden className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-[var(--apex-gold)] to-transparent" />
            <Landmark aria-hidden className="absolute -right-4 -top-4 w-28 h-28 text-[var(--apex-gold)] opacity-[0.07] pointer-events-none" />

            <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-2">
                        <span className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 border border-[var(--apex-gold)]/50 bg-[var(--apex-gold)]/15 text-[var(--apex-gold)]">
                            <Landmark className="w-4 h-4" />
                        </span>
                        <div className="min-w-0">
                            <span className="text-xs font-black tracking-wide text-white uppercase block leading-tight">Estadio e Ingresos</span>
                            <span className="text-[11px] font-semibold text-slate-400 block leading-snug break-words">
                                {stadium.name}
                            </span>
                        </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5 mb-3">
                        <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-white/5 border border-white/10 text-slate-200">
                            {stadium.capacity.toLocaleString()} localidades
                        </span>
                        <span className="text-[10px] font-bold px-2 py-1 rounded-lg bg-emerald-500/10 border border-emerald-400/25 text-emerald-300">
                            {membership.activeMembers.toLocaleString()} socios
                        </span>
                    </div>
                    <div className="flex items-baseline gap-2 flex-wrap">
                        <span
                            className="text-4xl font-black text-white tracking-tighter tabular-nums leading-none"
                            style={{ textShadow: '0 0 24px rgba(255,201,64,0.45)' }}
                        >
                            {formatCurrencyShort(totalMonthly)}
                        </span>
                        <span className="text-xs font-bold text-[var(--apex-gold)] uppercase tracking-wide">ingresos est. / mes</span>
                    </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 sm:gap-2.5 w-full lg:w-auto lg:min-w-[440px]">
                    {incomeTiles.map(t => {
                        const TileIcon = t.icon;
                        return (
                            <div
                                key={t.label}
                                className="rounded-xl px-3 py-2.5 border"
                                style={{ borderColor: `${t.color}40`, background: `linear-gradient(160deg, ${t.color}1F, rgba(0,0,0,0.35))` }}
                            >
                                <span className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wide" style={{ color: t.color }}>
                                    <TileIcon className="w-3 h-3" />
                                    {t.label}
                                </span>
                                <span className="text-base font-black text-white tabular-nums block mt-1">{formatCurrencyShort(t.value)}</span>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
});
