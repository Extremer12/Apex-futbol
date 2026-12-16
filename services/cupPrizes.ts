import { CupCompetition, GameState, Match, Team } from '../types';
import { getRegionalFinancialScale } from './economy';

export interface CupPrizeAward {
    totalPrizeMoney: number;
    entries: Array<{
        competition: string;
        reason: string;
        amount: number;
    }>;
}

const MATCH_RESULT_BONUSES: Record<string, { name: string; win: number; draw: number }> = {
    Champions_League: { name: 'UEFA Champions League', win: 2_100_000, draw: 700_000 },
    Europa_League: { name: 'UEFA Europa League', win: 450_000, draw: 150_000 },
    Copa_Libertadores: { name: 'Copa Libertadores', win: 330_000, draw: 0 },
    Copa_Sudamericana: { name: 'Copa Sudamericana', win: 115_000, draw: 0 },
    Club_World_Cup: { name: 'Mundial de Clubes FIFA', win: 1_800_000, draw: 900_000 },
};

function getRoundAdvancementPrize(
    cupKey: keyof GameState['cups'],
    cup: CupCompetition,
    leagueScale: number
): { label: string; amount: number } | null {
    const latestRound = cup.rounds?.[cup.rounds.length - 1];
    const roundName = latestRound?.name || '';
    const teamsInRound = latestRound?.fixtures?.length ? latestRound.fixtures.length * 2 : 0;

    switch (cupKey) {
        case 'championsLeague': {
            if (teamsInRound >= 16) return { label: 'Clasificación a Octavos / Playoffs', amount: 11_000_000 };
            if (teamsInRound === 8 || roundName.includes('Quarter')) return { label: 'Clasificación a Cuartos de Final', amount: 12_500_000 };
            if (teamsInRound === 4 || roundName.includes('Semi')) return { label: 'Clasificación a Semifinales', amount: 15_000_000 };
            if (teamsInRound === 2 || roundName === 'Final') return { label: 'Clasificación a la Gran Final', amount: 18_500_000 };
            return { label: 'Avance de fase', amount: 4_000_000 };
        }
        case 'europaLeague': {
            if (teamsInRound >= 16) return { label: 'Clasificación a Octavos / Playoffs', amount: 1_750_000 };
            if (teamsInRound === 8 || roundName.includes('Quarter')) return { label: 'Clasificación a Cuartos de Final', amount: 2_500_000 };
            if (teamsInRound === 4 || roundName.includes('Semi')) return { label: 'Clasificación a Semifinales', amount: 4_200_000 };
            if (teamsInRound === 2 || roundName === 'Final') return { label: 'Clasificación a la Gran Final', amount: 7_000_000 };
            return { label: 'Avance de fase', amount: 1_000_000 };
        }
        case 'copaLibertadores': {
            if (teamsInRound === 16 || roundName.includes('16')) return { label: 'Clasificación a Octavos de Final', amount: 1_250_000 };
            if (teamsInRound === 8 || roundName.includes('Quarter')) return { label: 'Clasificación a Cuartos de Final', amount: 1_700_000 };
            if (teamsInRound === 4 || roundName.includes('Semi')) return { label: 'Clasificación a Semifinales', amount: 2_300_000 };
            if (teamsInRound === 2 || roundName === 'Final') return { label: 'Clasificación a la Final', amount: 7_000_000 };
            return { label: 'Avance de ronda', amount: 800_000 };
        }
        case 'copaSudamericana': {
            if (roundName.includes('Playoff')) return { label: 'Clasificación a Playoff de Octavos', amount: 500_000 };
            if (teamsInRound === 16 || roundName.includes('16')) return { label: 'Clasificación a Octavos de Final', amount: 600_000 };
            if (teamsInRound === 8 || roundName.includes('Quarter')) return { label: 'Clasificación a Cuartos de Final', amount: 700_000 };
            if (teamsInRound === 4 || roundName.includes('Semi')) return { label: 'Clasificación a Semifinales', amount: 800_000 };
            if (teamsInRound === 2 || roundName === 'Final') return { label: 'Clasificación a la Final', amount: 2_000_000 };
            return { label: 'Avance de ronda', amount: 400_000 };
        }
        case 'clubWorldCup': {
            if (teamsInRound === 16 || roundName.includes('16')) return { label: 'Octavos del Mundial de Clubes', amount: 7_500_000 };
            if (teamsInRound === 8 || roundName.includes('Quarter')) return { label: 'Cuartos del Mundial de Clubes', amount: 13_125_000 };
            if (teamsInRound === 4 || roundName.includes('Semi')) return { label: 'Semifinales del Mundial de Clubes', amount: 21_000_000 };
            if (teamsInRound === 2 || roundName === 'Final') return { label: 'Final del Mundial de Clubes', amount: 30_000_000 };
            return { label: 'Avance en Mundial de Clubes', amount: 5_000_000 };
        }
        case 'recopaSudamericana':
        case 'copaIntercontinental':
            return { label: 'Participación en Final Internacional', amount: 1_500_000 };
        case 'uefaSuperCup':
            return { label: 'Participación en Supercopa de Europa', amount: 4_000_000 };
        case 'trofeoCampeones':
            return { label: 'Final Trofeo de Campeones LPF', amount: 500_000 };
        case 'supercopaArgentina':
            return { label: 'Final Supercopa Argentina', amount: 400_000 };
        case 'supercopaInternacional':
            return { label: 'Final Supercopa Internacional', amount: 800_000 };
        case 'communityShield':
        case 'dflSupercup':
        case 'tropheeDesChampions':
            return { label: 'Participación en Supercopa Nacional', amount: 1_500_000 };
        case 'supercopaDoBrasil':
            return { label: 'Final Supercopa do Brasil', amount: 1_000_000 };
        case 'superligaColombia':
        case 'supercopaChile':
        case 'supertacaPortugal':
        case 'johanCruyffShield':
        case 'supercopaParaguay':
        case 'supercopaUruguay':
        case 'supercopaEcuador':
        case 'campeonDeCampeones':
            return { label: 'Final de Supercopa Nacional', amount: 350_000 };
        case 'supercopaEspana':
        case 'supercoppaItaliana':
            return {
                label: (teamsInRound === 2 || roundName === 'Final') ? 'Final de Supercopa Nacional' : 'Semifinal de Supercopa Nacional',
                amount: (teamsInRound === 2 || roundName === 'Final') ? 2_500_000 : 1_200_000
            };
        default: {
            // Domestic cups & playoffs scaled regionally
            if (teamsInRound === 2 || roundName === 'Final') {
                return { label: 'Final de Copa Nacional', amount: Math.max(150_000, Math.round(1_500_000 * leagueScale)) };
            }
            if (teamsInRound === 4 || roundName.includes('Semi')) {
                return { label: 'Semifinales de Copa Nacional', amount: Math.max(100_000, Math.round(750_000 * leagueScale)) };
            }
            if (teamsInRound === 8 || roundName.includes('Quarter')) {
                return { label: 'Cuartos de Copa Nacional', amount: Math.max(60_000, Math.round(400_000 * leagueScale)) };
            }
            return { label: 'Avance de ronda en Copa Nacional', amount: Math.max(40_000, Math.round(220_000 * leagueScale)) };
        }
    }
}

function getChampionBonus(cupKey: keyof GameState['cups'], leagueScale: number): number {
    switch (cupKey) {
        case 'championsLeague': return 6_500_000;
        case 'europaLeague': return 6_000_000;
        case 'copaLibertadores': return 16_000_000;
        case 'copaSudamericana': return 4_000_000;
        case 'clubWorldCup': return 40_000_000;
        case 'recopaSudamericana': return 2_000_000;
        case 'uefaSuperCup': return 5_000_000;
        case 'trofeoCampeones': return 1_200_000;
        case 'supercopaArgentina': return 1_000_000;
        case 'supercopaInternacional': return 1_800_000;
        case 'communityShield': return 2_000_000;
        case 'dflSupercup': return 2_200_000;
        case 'tropheeDesChampions': return 2_000_000;
        case 'supercopaEspana': return 3_500_000;
        case 'supercoppaItaliana': return 3_200_000;
        case 'supercopaDoBrasil': return 2_000_000;
        case 'superligaColombia': return 700_000;
        case 'supercopaChile': return 650_000;
        case 'supertacaPortugal': return 900_000;
        case 'johanCruyffShield': return 900_000;
        case 'supercopaParaguay': return 500_000;
        case 'supercopaUruguay': return 500_000;
        case 'supercopaEcuador': return 500_000;
        case 'campeonDeCampeones': return 800_000;
        case 'mlsCupPlayoffs': return 2_500_000;
        case 'liguillaMx': return 2_500_000;
        case 'championshipPlayoffs': return 5_000_000;
        case 'segundaEspPlayoffs': return 3_000_000;
        case 'serieBItaPlayoffs': return 3_000_000;
        case 'bundesligaRelegationPlayoff': return 2_500_000;
        case 'eredivisieRelegationPlayoff': return 1_800_000;
        case 'primeiraLigaRelegationPlayoff': return 1_800_000;
        case 'uruguayPlayoffs': return 800_000;
        case 'copaIntercontinental': return 5_000_000;
        default:
            return Math.max(250_000, Math.round(2_200_000 * leagueScale));
    }
}

/**
 * Computes round-by-round tournament progression prizes, group-stage match merit bonuses,
 * and championship payouts earned by the user's club on this turn.
 */
export function calculateCupProgressRewards(
    prevCups: GameState['cups'],
    nextCups: GameState['cups'],
    justPlayedMatches: Match[],
    teams: Team[],
    playerTeamId?: number
): CupPrizeAward {
    if (!playerTeamId) return { totalPrizeMoney: 0, entries: [] };

    const userTeam = teams.find(t => t.id === playerTeamId);
    const leagueScale = getRegionalFinancialScale(userTeam?.leagueId);
    const entries: CupPrizeAward['entries'] = [];

    // 1. Group / Swiss stage match merit rewards (Win / Draw cash prizes in CONMEBOL / UEFA / CWC)
    for (const m of justPlayedMatches) {
        if (!m.result || !m.competition) continue;
        if (m.homeTeamId !== playerTeamId && m.awayTeamId !== playerTeamId) continue;

        const spec = MATCH_RESULT_BONUSES[m.competition];
        if (!spec) continue;

        // Only pay merit match bonuses during groups/swiss (knockouts pay on round advancement)
        const isGroupOrSwiss =
            (m.competition === 'Champions_League' && prevCups.championsLeague?.phase === 'swiss') ||
            (m.competition === 'Europa_League' && prevCups.europaLeague?.phase === 'swiss') ||
            (m.competition === 'Copa_Libertadores' && prevCups.copaLibertadores?.phase === 'groups') ||
            (m.competition === 'Copa_Sudamericana' && prevCups.copaSudamericana?.phase === 'groups') ||
            (m.competition === 'Club_World_Cup' && prevCups.clubWorldCup?.phase === 'groups');

        if (!isGroupOrSwiss) continue;

        const isHome = m.homeTeamId === playerTeamId;
        const myScore = isHome ? m.result.homeScore : m.result.awayScore;
        const oppScore = isHome ? m.result.awayScore : m.result.homeScore;

        if (myScore > oppScore && spec.win > 0) {
            entries.push({
                competition: spec.name,
                reason: 'Premio por victoria en fase inicial',
                amount: spec.win
            });
        } else if (myScore === oppScore && spec.draw > 0) {
            entries.push({
                competition: spec.name,
                reason: 'Premio por empate en fase inicial',
                amount: spec.draw
            });
        }
    }

    // 2. Round progression & champion bonuses across all cups
    const cupKeys = Object.keys(nextCups) as Array<keyof GameState['cups']>;
    for (const cupKey of cupKeys) {
        const prevCup = prevCups[cupKey];
        const nextCup = nextCups[cupKey];
        if (!nextCup) continue;

        const prevRoundCount = prevCup?.rounds?.length || 0;
        const nextRoundCount = nextCup.rounds?.length || 0;

        if (nextRoundCount > prevRoundCount) {
            const latestRound = nextCup.rounds[nextRoundCount - 1];
            const isUserInNewRound = [
                ...(latestRound?.fixtures || []),
                ...(latestRound?.secondLegFixtures || [])
            ].some(f => f.homeTeamId === playerTeamId || f.awayTeamId === playerTeamId);

            if (isUserInNewRound) {
                const roundPrize = getRoundAdvancementPrize(cupKey, nextCup, leagueScale);
                if (roundPrize) {
                    entries.push({
                        competition: nextCup.name,
                        reason: roundPrize.label,
                        amount: roundPrize.amount
                    });
                }
            }
        }

        // Champion payout triggered exactly on the turn winnerId is crowned
        if (!prevCup?.winnerId && nextCup.winnerId === playerTeamId) {
            entries.push({
                competition: nextCup.name,
                reason: `Bono por Título de ${nextCup.name}`,
                amount: getChampionBonus(cupKey, leagueScale)
            });
        }
    }

    const totalPrizeMoney = entries.reduce((sum, e) => sum + e.amount, 0);
    return { totalPrizeMoney, entries };
}
