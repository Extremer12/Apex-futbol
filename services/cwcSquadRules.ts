import { Player, Team } from '../types';
import { CWC_SQUAD_LIMITS } from './cwcCalendar';
import { generateNameByNationality, getLeagueCountryCode } from './nationalityService';

export interface CwcSquadRegistrationResult {
    team: Team;
    registeredPlayerIds: number[];
    totalPlayers: number;
    goalkeepersCount: number;
    wasAdjustedForFifa: boolean;
}

/**
 * Ensures any club competing in the FIFA Club World Cup satisfies the official
 * tournament squad registration rules: 26-35 players including at least 3 goalkeepers.
 * Draws first from reserve pool if provided, otherwise calls up academy prospects.
 */
export function ensureCwcSquadListCompliance(
    team: Team,
    reserve: Player[] = []
): CwcSquadRegistrationResult {
    const squad = [...(team.squad || [])];
    const usedIds = new Set(squad.map(p => p.id));
    let wasAdjustedForFifa = false;

    const leagueCountry = getLeagueCountryCode(team.leagueId);
    const baseRating = team.squadPower?.overall
        ?? (squad.length ? Math.round(squad.reduce((s, p) => s + p.rating, 0) / squad.length) : 72);

    const makeAcademyCover = (pos: Player['position'], slotIdx: number): Player => {
        let nextId = 98_000_000 + team.id * 100 + slotIdx;
        while (usedIds.has(nextId)) nextId++;
        usedIds.add(nextId);

        const rating = Math.max(60, Math.min(75, Math.round(baseRating - 8)));
        const value = Math.max(250_000, (rating - 55) * 280_000);
        const wage = Math.max(2_000, (rating - 55) * 450);

        return {
            id: nextId,
            name: generateNameByNationality(leagueCountry),
            position: pos,
            rating,
            potential: Math.min(84, rating + 8),
            value,
            wage,
            morale: 'Contento',
            contractYears: 3,
            age: 19 + (slotIdx % 3),
            nationality: leagueCountry,
            isAcademyProduct: true,
            preferredRole: 'Prospect',
            condition: 100,
            stats: { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 },
        };
    };

    // 1. Guarantee minimum 3 goalkeepers (POR)
    let gkCount = squad.filter(p => p.position === 'POR').length;
    if (gkCount < CWC_SQUAD_LIMITS.MIN_GOALKEEPERS) {
        for (const rPlayer of reserve) {
            if (gkCount >= CWC_SQUAD_LIMITS.MIN_GOALKEEPERS) break;
            if (rPlayer.position === 'POR' && !usedIds.has(rPlayer.id)) {
                squad.push({ ...rPlayer });
                usedIds.add(rPlayer.id);
                gkCount++;
                wasAdjustedForFifa = true;
            }
        }
        let gkSlot = 1;
        while (gkCount < CWC_SQUAD_LIMITS.MIN_GOALKEEPERS) {
            squad.push(makeAcademyCover('POR', gkSlot++));
            gkCount++;
            wasAdjustedForFifa = true;
        }
    }

    // 2. Ensure at least 26 players in registration list (pull reserve -> academy fallback)
    const rotOrder: Player['position'][] = ['DEF', 'CEN', 'DEL', 'DEF', 'CEN'];
    let rotSlot = 10;
    if (squad.length < CWC_SQUAD_LIMITS.MIN_PLAYERS) {
        for (const rPlayer of reserve) {
            if (squad.length >= CWC_SQUAD_LIMITS.MIN_PLAYERS) break;
            if (!usedIds.has(rPlayer.id)) {
                squad.push({ ...rPlayer });
                usedIds.add(rPlayer.id);
                wasAdjustedForFifa = true;
            }
        }
        while (squad.length < CWC_SQUAD_LIMITS.MIN_PLAYERS) {
            const pos = rotOrder[rotSlot % rotOrder.length];
            squad.push(makeAcademyCover(pos, rotSlot++));
            wasAdjustedForFifa = true;
        }
    }

    // 3. Cap registered tournament list at 35 players (prioritizing min 3 GKs + top rated players)
    const gks = squad.filter(p => p.position === 'POR').sort((a, b) => b.rating - a.rating);
    const outfield = squad.filter(p => p.position !== 'POR').sort((a, b) => b.rating - a.rating);
    const minGks = gks.slice(0, CWC_SQUAD_LIMITS.MIN_GOALKEEPERS);
    const extraGks = gks.slice(CWC_SQUAD_LIMITS.MIN_GOALKEEPERS);
    const registeredPool = [
        ...minGks,
        ...[...outfield, ...extraGks].sort((a, b) => b.rating - a.rating),
    ].slice(0, CWC_SQUAD_LIMITS.MAX_PLAYERS);

    return {
        team: { ...team, squad },
        registeredPlayerIds: registeredPool.map(p => p.id),
        totalPlayers: registeredPool.length,
        goalkeepersCount: registeredPool.filter(p => p.position === 'POR').length,
        wasAdjustedForFifa,
    };
}
