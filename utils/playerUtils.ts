import { Player, PotentialTier, SquadRole, Team } from '../types';
import { getRegionalWageScale } from '../services/economy';

export const getPlayerAge = (player: Player): number => {
    return player.age || 24;
};

export const getPlayerPotential = (player: Player): number => {
    if (player.potential && player.potential > 0) {
        return Math.min(99, Math.max(player.rating, player.potential));
    }
    const age = getPlayerAge(player);
    const idSeed = (player.id * 17) % 9; // 0..8 pseudo-deterministic seed
    const isRareHiddenGem = (player.id * 37) % 50 === 0; // ~2% rare gem

    if (age <= 20) {
        // Real proven teenage prodigies (e.g. Yamal 87, Cubarsí 81, Endrick 80) project to elite ceilings
        if (player.rating >= 82) {
            return Math.min(96, Math.max(player.rating + 5, 91 + (idSeed % 5)));
        }
        if (player.rating >= 77) {
            return Math.min(92, Math.max(player.rating + 6, 86 + (idSeed % 5)));
        }
        if (isRareHiddenGem) {
            return Math.min(88, Math.max(player.rating + 8, 84 + (idSeed % 4)));
        }
        // Standard U20 squad filler projects realistically without mass 88-POT inflation
        const boost = 4 + Math.min(6, Math.round((21 - age) * 1.5)) + (idSeed % 3);
        return Math.min(82, Math.max(player.rating + 2, player.rating + boost));
    } else if (age <= 23) {
        if (player.rating >= 84) {
            return Math.min(95, player.rating + 3 + (idSeed % 3));
        }
        const boost = 2 + Math.round((24 - age) * 1.2) + (idSeed % 3);
        return Math.min(88, Math.max(player.rating + 1, player.rating + boost));
    } else if (age <= 26) {
        const boost = Math.max(0, Math.round((27 - age) * 0.8));
        return Math.min(92, Math.max(player.rating, player.rating + boost));
    }
    return player.rating;
};

export const getPlayerPotentialTier = (player: Player): PotentialTier => {
    if (player.potentialTier) return player.potentialTier;
    const age = getPlayerAge(player);
    const pot = getPlayerPotential(player);

    if (pot >= 86 && age <= 22) return 'Wonderkid';
    if (pot >= 84 || player.rating >= 84) return 'Star';
    if (age >= 30) return 'Veteran';
    return 'Solid';
};

export const getTierBadge = (tier: PotentialTier) => {
    switch (tier) {
        case 'Wonderkid':
            return {
                label: 'Promesa',
                longLabel: 'Promesa Mundial',
                color: 'text-amber-400 bg-amber-500/10 border-amber-500/30',
                icon: ''
            };
        case 'Star':
            return {
                label: 'Estrella',
                longLabel: 'Clase Mundial',
                color: 'text-purple-400 bg-purple-500/10 border-purple-500/30',
                icon: ''
            };
        case 'Veteran':
            return {
                label: 'Veterano',
                longLabel: 'Líder Veterano',
                color: 'text-slate-300 bg-slate-500/10 border-slate-500/30',
                icon: ''
            };
        case 'Solid':
        default:
            return {
                label: 'Titular',
                longLabel: 'Jugador de Club',
                color: 'text-emerald-400 bg-emerald-500/10 border-emerald-500/20',
                icon: ''
            };
    }
};

export const getExpectedWage = (
    player: Player, 
    buyerTier: Team['tier'] = 'Mid',
    proposedRole: SquadRole = 'FirstTeam',
    leagueId?: string
): number => {
    // Base wage computation based on rating & elite status
    let base = 5000;
    const r = Math.max(player.rating, Math.round((player.peakRating ?? player.rating) * 0.96));

    if (r >= 90) base = 275000 + (r - 90) * 50000;
    else if (r >= 85) base = 135000 + (r - 85) * 28000;
    else if (r >= 80) base = 60000 + (r - 80) * 15000;
    else if (r >= 75) base = 24000 + (r - 75) * 7000;
    else if (r >= 70) base = 10000 + (r - 70) * 2600;
    else base = Math.max(3000, 3000 + (r - 60) * 700);

    const regionScale = leagueId ? getRegionalWageScale(leagueId, buyerTier) : 1.0;
    base *= regionScale;

    // Seasonal output / superstar leverage bonus
    const seasonContrib = (player.stats?.goals ?? 0) + (player.stats?.assists ?? 0) * 0.7;
    if (seasonContrib >= 22) base *= 1.22;
    else if (seasonContrib >= 14) base *= 1.12;

    // Established stars expect meaningful raises on renewal/transfer
    const raiseFloorMult = r >= 85 ? 1.18 : r >= 80 ? 1.12 : 1.08;
    if (player.wage && player.wage > base * 0.8) {
        base = Math.max(base, player.wage * raiseFloorMult);
    }

    // Role modifier
    const roleMultipliers: Record<SquadRole, number> = {
        Key: 1.25,
        FirstTeam: 1.0,
        Rotation: 0.85,
        Prospect: 0.70
    };
    base *= roleMultipliers[proposedRole] || 1.0;

    // Buyer tier compensation: Lower tier clubs must offer extra incentive to convince players
    if (buyerTier === 'Lower') base *= 1.25;
    else if (buyerTier === 'Mid' && player.rating >= 82) base *= 1.15;

    return Math.max(1000, Math.round(base / 500) * 500); // Round to nearest 500
};

export const getPlayerReleaseClause = (player: Player): number => {
    if (player.releaseClause) return player.releaseClause;
    const multiplier = player.rating >= 88 ? 3.0 : player.rating >= 82 ? 2.2 : 1.6;
    return Math.round(player.value * multiplier * 10) / 10;
};
