import { Team, LeagueTableRow, LeagueId, GameState } from '../../types';
import { computeArgentineRelegation } from '../argentinaRegulations';

// Map of all promotion/relegation pairs: [First Division, Second Division]
export const PROMOTION_RELEGATION_PAIRS: [LeagueId, LeagueId][] = [
    [LeagueId.PREMIER_LEAGUE, LeagueId.CHAMPIONSHIP],
    [LeagueId.LA_LIGA, LeagueId.SEGUNDA_DIVISION_ESP],
    [LeagueId.BUNDESLIGA, LeagueId.ZWEITE_BUNDESLIGA],
    [LeagueId.SERIE_A, LeagueId.SERIE_B_ITA],
    [LeagueId.LIGUE_1, LeagueId.LIGUE_2],
    [LeagueId.LIGA_ARGENTINA, LeagueId.PRIMERA_NACIONAL],
    [LeagueId.BRASILEIRAO, LeagueId.SERIE_B_BR],
    [LeagueId.COPA_DE_PRIMERA, LeagueId.DIVISION_INTERMEDIA_PAR],
    [LeagueId.LIGA_MX, LeagueId.LIGA_EXPANSION_MX],
    [LeagueId.PRIMERA_DIVISION_CHILE, LeagueId.PRIMERA_B_CHILE],
    [LeagueId.PRIMERA_A_COLOMBIA, LeagueId.PRIMERA_B_COLOMBIA],
    [LeagueId.LIGA_URUGUAYA, LeagueId.SEGUNDA_DIVISION_URU],
    [LeagueId.LIGA_ECUADOR, LeagueId.SERIE_B_ECU],
    [LeagueId.EREDIVISIE, LeagueId.EERSTEDIVISIE],
    [LeagueId.PRIMEIRA_LIGA, LeagueId.LIGA_PORTUGAL_2],
];

const SECOND_DIVISION_LEAGUE_SET = new Set<LeagueId>(
    PROMOTION_RELEGATION_PAIRS.map(([, div2]) => div2)
);

export const isSecondDivisionLeague = (leagueId?: string): boolean => {
    if (!leagueId) return false;
    return SECOND_DIVISION_LEAGUE_SET.has(leagueId as LeagueId);
};

export const getPromotionRelegationSlots = (div1: LeagueId): number => {
    if (div1 === LeagueId.LIGA_ARGENTINA) return 2;
    if (div1 === LeagueId.BRASILEIRAO) return 4;
    if ([
        LeagueId.PRIMERA_DIVISION_CHILE,
        LeagueId.PRIMERA_A_COLOMBIA,
        LeagueId.LIGA_MX,
        LeagueId.COPA_DE_PRIMERA,
        LeagueId.LIGA_ECUADOR,
        LeagueId.BUNDESLIGA,
        LeagueId.LIGUE_1
    ].includes(div1)) {
        return 2;
    }
    return 3;
};

export const handlePromotionRelegation = (
    allTeams: Team[],
    leagueTables: Record<LeagueId, LeagueTableRow[]>,
    cups?: Partial<GameState['cups']>
): Team[] => {
    let updatedTeams = [...allTeams];

    for (const [div1, div2] of PROMOTION_RELEGATION_PAIRS) {
        const div1Table = leagueTables[div1] || [];
        const div2Table = leagueTables[div2] || [];

        if (!div1Table.length || !div2Table.length) continue;

        const sortTable = (table: LeagueTableRow[]) => [...table].sort((a, b) => {
            if (b.points !== a.points) return b.points - a.points;
            if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
            return b.goalsFor - a.goalsFor;
        });

        const sortedDiv1 = sortTable(div1Table);
        const sortedDiv2 = sortTable(div2Table);

        let relegatedIds: number[] = [];
        let promotedIds: number[] = [];

        if (div1 === LeagueId.LIGA_ARGENTINA) {
            // Official AFA regulation: 2 descensos (Promedios + Tabla Anual con prioridad de Promedios)
            const argRelegation = computeArgentineRelegation(div1Table);
            relegatedIds = [...argRelegation.relegatedIds];

            // Official AFA Primera Nacional: 1st Promotion (Final 1º Ascenso winner) + 2nd Promotion (Torneo Reducido winner)
            const zoneATable = div2Table.filter(r => r.zone === 'A').sort((a, b) => b.points - a.points);
            const zoneBTable = div2Table.filter(r => r.zone === 'B').sort((a, b) => b.points - a.points);

            const primerAscensoWinnerId = cups?.nacionalPrimerAscenso?.winnerId;
            const reducidoWinnerId = cups?.nacionalReducido?.winnerId;

            const promo1 = (primerAscensoWinnerId && div2Table.some(r => r.teamId === primerAscensoWinnerId) ? primerAscensoWinnerId : undefined)
                || zoneATable[0]?.teamId
                || sortedDiv2[0]?.teamId;
            const promo2 = (reducidoWinnerId && reducidoWinnerId !== promo1 && div2Table.some(r => r.teamId === reducidoWinnerId) ? reducidoWinnerId : undefined)
                || (zoneBTable[0]?.teamId !== promo1 ? zoneBTable[0]?.teamId : undefined)
                || sortedDiv2.find(r => r.teamId !== promo1)?.teamId;
            if (promo1) promotedIds.push(promo1);
            if (promo2 && promo2 !== promo1) promotedIds.push(promo2);
        } else if (
            div1 === LeagueId.PREMIER_LEAGUE ||
            div1 === LeagueId.LA_LIGA ||
            div1 === LeagueId.SERIE_A ||
            div1 === LeagueId.LIGA_URUGUAYA
        ) {
            // Top 2 direct + 3rd-6th Playoff Winner
            relegatedIds = sortedDiv1.slice(-3).map(r => r.teamId);
            const playoffCup =
                div1 === LeagueId.PREMIER_LEAGUE
                    ? cups?.championshipPlayoffs
                    : div1 === LeagueId.LA_LIGA
                        ? cups?.segundaEspPlayoffs
                        : div1 === LeagueId.SERIE_A
                            ? cups?.serieBItaPlayoffs
                            : cups?.uruguayPlayoffs;
            const directPromoted = sortedDiv2.slice(0, 2).map(r => r.teamId);
            const playoffWinnerId = playoffCup?.winnerId;
            const thirdPromoted = (
                playoffWinnerId &&
                !directPromoted.includes(playoffWinnerId) &&
                div2Table.some(r => r.teamId === playoffWinnerId)
            )
                ? playoffWinnerId
                : sortedDiv2[2]?.teamId;
            promotedIds = thirdPromoted ? [...directPromoted, thirdPromoted] : directPromoted;
        } else if (
            div1 === LeagueId.BUNDESLIGA ||
            div1 === LeagueId.EREDIVISIE ||
            div1 === LeagueId.PRIMEIRA_LIGA
        ) {
            // Bottom 2 direct + 16th vs 3rd Relegation Playoff
            relegatedIds = sortedDiv1.slice(-2).map(r => r.teamId);
            promotedIds = sortedDiv2.slice(0, 2).map(r => r.teamId);
            const div1_16th = sortedDiv1[15]?.teamId;
            const div2_3rd = sortedDiv2[2]?.teamId;
            const relPlayoffWinner = div1 === LeagueId.BUNDESLIGA
                ? cups?.bundesligaRelegationPlayoff?.winnerId
                : div1 === LeagueId.EREDIVISIE
                    ? cups?.eredivisieRelegationPlayoff?.winnerId
                    : cups?.primeiraLigaRelegationPlayoff?.winnerId;
            if (div1_16th && div2_3rd && relPlayoffWinner === div2_3rd) {
                relegatedIds.push(div1_16th);
                promotedIds.push(div2_3rd);
            }
        } else {
            const slots = getPromotionRelegationSlots(div1);

            relegatedIds = sortedDiv1.slice(-slots).map(r => r.teamId);
            promotedIds = sortedDiv2.slice(0, slots).map(r => r.teamId);
        }

        // Preserve zone balance for Liga Argentina (15 in A, 15 in B) and Primera Nacional (19 in A, 19 in B)
        const relegatedZones = relegatedIds.map(id => allTeams.find(t => t.id === id)?.zone || 'A');
        const promotedZones = promotedIds.map(id => allTeams.find(t => t.id === id)?.zone || 'A');

        const relZoneMap = new Map<number, 'A' | 'B'>();
        const promZoneMap = new Map<number, 'A' | 'B'>();

        // Promoted teams take the zones vacated by relegated teams in div1
        promotedIds.forEach((pId, idx) => {
            promZoneMap.set(pId, (relegatedZones[idx] || (idx % 2 === 0 ? 'A' : 'B')) as 'A' | 'B');
        });

        // Relegated teams take the zones vacated by promoted teams in div2
        relegatedIds.forEach((rId, idx) => {
            relZoneMap.set(rId, (promotedZones[idx] || (idx % 2 === 0 ? 'A' : 'B')) as 'A' | 'B');
        });

        updatedTeams = updatedTeams.map(team => {
            if (relegatedIds.includes(team.id)) {
                const newZone = div1 === LeagueId.LIGA_ARGENTINA ? relZoneMap.get(team.id) || 'A' : team.zone;
                const nextTier: Team['tier'] = team.tier === 'Top' ? 'Mid' : 'Lower';
                const scaledBudget = Math.max(2_000_000, Math.round((team.budget || 10_000_000) * 0.45));
                const scaledTransfer = Math.max(500_000, Math.round((team.transferBudget || 3_000_000) * 0.40));
                return {
                    ...team,
                    leagueId: div2,
                    zone: newZone,
                    tier: nextTier,
                    budget: scaledBudget,
                    transferBudget: scaledTransfer,
                };
            }
            if (promotedIds.includes(team.id)) {
                const assignedZone = div1 === LeagueId.LIGA_ARGENTINA ? promZoneMap.get(team.id) || 'A' : undefined;
                // Newly promoted clubs enter 1st division as 'Lower' (survival/adaptation status)
                return {
                    ...team,
                    leagueId: div1,
                    zone: assignedZone,
                    tier: 'Lower',
                };
            }
            return team;
        });
    }

    return updatedTeams;
};
