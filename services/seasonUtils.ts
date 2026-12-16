import { CupCompetition, GameState, LeagueId, Team, Match, Player } from '../types';
import { computeArgentineRelegation, computeSouthAmericanQualification } from './argentinaRegulations';
import { finalizeSeasonCompetitions, determineTwoLeggedTieWinner, determineCupWinner } from './simulation';
import { isGuestConfederationLeagueId } from '../data/teams/worldCwcClubs';
import { computeSeasonIndividualAwards } from './seasonAwardsEngine';

export interface CompetitionChampionItem {
    name: string;
    competitionId?: string;
    region: 'Internacional' | 'Argentina' | 'Inglaterra' | 'España' | 'Italia' | 'Alemania' | 'Francia' | 'Portugal' | 'Países Bajos' | 'Brasil' | 'Paraguay' | 'Uruguay' | 'Ecuador' | 'Chile' | 'Colombia' | 'México' | 'EE.UU.';
    category: 'Liga' | 'Copa' | 'Ascenso';
    team: Team | null;
    runnerUp?: Team | null;
    detailText?: string;
    statusBadge?: string;
}

export interface SeasonAwardLeader {
    player: Player;
    team: Team;
    value: number;
    weightedPoints?: number;
    coefficient?: number;
    titlesScore?: number;
}

export interface SeasonSummaryData {
    season: number;
    userTeam: Team;
    userPosition: number;
    userPoints: number;
    userGoalDifference: number;
    leagueChampion: Team | null;
    aperturaChampion: Team | null;
    clausuraChampion: Team | null;
    cupWinners: { cupName: string; winnerTeam: Team | null }[];
    allChampions: CompetitionChampionItem[];
    userTitlesWon: CompetitionChampionItem[];
    seasonAwards: {
        goldenBoot: SeasonAwardLeader | null;
        leagueGoldenBoot: SeasonAwardLeader | null;
        ballonDor: SeasonAwardLeader | null;
    };
    relegatedTeams: Team[];
    promotedTeams: Team[];
    libertadoresQualified: Team[];
    sudamericanaQualified: Team[];
    championsLeagueQualified: Team[];
    europaLeagueQualified: Team[];
    isArgentina: boolean;
}

/**
 * Checks if the current season has finished all matches and competitions.
 * Determines completion based on the user's league context and team schedule,
 * preventing unrelated fixtures in other countries from locking the season transition
 * and guaranteeing that the season strictly culminates without infinite empty weeks.
 */
function getMaxLeagueWeek(userLeagueId: LeagueId | string): number {
    if (userLeagueId === LeagueId.LIGA_ARGENTINA) return 40;
    if (userLeagueId === LeagueId.PRIMERA_NACIONAL) return 38;
    if (userLeagueId === LeagueId.CHAMPIONSHIP) return 46;
    if (userLeagueId === LeagueId.SEGUNDA_DIVISION_ESP) return 42;
    if (userLeagueId === LeagueId.BUNDESLIGA || userLeagueId === LeagueId.ZWEITE_BUNDESLIGA || userLeagueId === LeagueId.LIGUE_1 || userLeagueId === LeagueId.LIGUE_2 || userLeagueId === LeagueId.LIGA_MX || userLeagueId === LeagueId.PRIMEIRA_LIGA || userLeagueId === LeagueId.LIGA_PORTUGAL_2 || userLeagueId === LeagueId.EREDIVISIE) return 34;
    if (userLeagueId === LeagueId.PRIMERA_DIVISION_CHILE || userLeagueId === LeagueId.PRIMERA_B_CHILE || userLeagueId === LeagueId.PRIMERA_B_COLOMBIA || userLeagueId === LeagueId.DIVISION_INTERMEDIA_PAR || userLeagueId === LeagueId.LIGA_URUGUAYA || userLeagueId === LeagueId.LIGA_ECUADOR) return 30;
    if (userLeagueId === LeagueId.COPA_DE_PRIMERA) return 44;
    if (userLeagueId === LeagueId.MLS || userLeagueId === LeagueId.LIGA_EXPANSION_MX || userLeagueId === LeagueId.SEGUNDA_DIVISION_URU) return 26;
    if (userLeagueId === LeagueId.SERIE_B_ECU) return 22;
    return 38;
}

export const isSeasonCompleted = (gameState: GameState | null): boolean => {
    if (!gameState || !gameState.schedule || gameState.schedule.length === 0) {
        return false;
    }

    const currentWeek = gameState.currentWeek;
    const userLeagueId = gameState.team.leagueId;

    // 1. Must have reached mid-season minimum
    if (currentWeek < 20) {
        return false;
    }

    // 2. Maximum season duration per league
    const maxLeagueWeek = getMaxLeagueWeek(userLeagueId);

    // 3. Check if the user is still alive in an active cup where subsequent rounds must be played
    const userCupActive = Object.values(gameState.cups || {}).some(cup => {
        if (!cup || cup.winnerId || cup.phase === 'finished') return false;
        const isUserInCup = 
            (cup.seededTeamIds && cup.seededTeamIds.includes(gameState.team.id)) ||
            (cup.swissTable && cup.swissTable.some(r => r.teamId === gameState.team.id)) ||
            (cup.groups && cup.groups.some(g => g.teams && g.teams.includes(gameState.team.id))) ||
            (cup.rounds && cup.rounds.some(r => 
                (r.fixtures && r.fixtures.some(f => f.homeTeamId === gameState.team.id || f.awayTeamId === gameState.team.id)) ||
                (r.secondLegFixtures && r.secondLegFixtures.some(f => f.homeTeamId === gameState.team.id || f.awayTeamId === gameState.team.id))
            ));
        if (!isUserInCup) return false;

        // In Swiss or groups: remain active until the cup's final scheduled group/swiss matchday finishes
        if (cup.phase === 'swiss') {
            const fixtures = cup.swissFixtures || [];
            const maxSwissWeek = Math.max(20, ...fixtures.map(f => f.week || 0));
            return currentWeek <= maxSwissWeek && fixtures.some(f => f.result === undefined);
        }
        if (cup.phase === 'groups') {
            const allGroupFixtures = (cup.groups || []).flatMap(g => g.fixtures || []);
            const maxGroupWeek = Math.max(20, ...allGroupFixtures.map(f => f.week || 0));
            return currentWeek <= maxGroupWeek && allGroupFixtures.some(f => f.result === undefined);
        }

        // In knockout, check if user is in current round or won current round
        if (cup.rounds && cup.rounds.length > 0) {
            const isLastRound = cup.currentRoundIndex >= cup.rounds.length - 1;
            const currentRound = cup.rounds[cup.currentRoundIndex];
            if (currentRound) {
                const leg1 = currentRound.fixtures?.find(f => f.homeTeamId === gameState.team.id || f.awayTeamId === gameState.team.id);
                const leg2 = currentRound.secondLegFixtures?.find(f => f.homeTeamId === gameState.team.id || f.awayTeamId === gameState.team.id);

                if (leg1 || leg2) {
                    // If either leg is scheduled for current or future week and not yet played, user is actively alive in this round
                    if (leg1 && leg1.result === undefined && (!leg1.week || leg1.week >= currentWeek)) return true;
                    if (leg2 && leg2.result === undefined && (!leg2.week || leg2.week >= currentWeek)) return true;

                    // If the final round has already concluded for the user, cup has ended for user
                    if (isLastRound) return false;

                    // Both legs (or the single tie) have been played: determine tie winner
                    if (leg1 && leg2) {
                        const winnerId = determineTwoLeggedTieWinner(leg1, leg2);
                        if (winnerId === gameState.team.id) return true;
                    } else if (leg1) {
                        const winnerId = determineCupWinner(leg1);
                        if (winnerId === gameState.team.id) return true;
                    }
                }
            }
        }
        return false;
    });
    if (userCupActive) {
        return false;
    }

    // 4. Absolute hard cap: when maxLeagueWeek is reached and user has no pending match this week
    if (currentWeek >= maxLeagueWeek) {
        const userHasMatchThisWeek = gameState.schedule.some(
            m => (m.homeTeamId === gameState.team.id || m.awayTeamId === gameState.team.id) &&
                 m.week === currentWeek &&
                 m.result === undefined
        );
        if (!userHasMatchThisWeek) {
            return true;
        }
    }

    // 5. Check if the user's team still has any upcoming pending matches in the active season schedule
    const userHasPendingMatches = gameState.schedule.some(
        m => (m.homeTeamId === gameState.team.id || m.awayTeamId === gameState.team.id) &&
             m.week >= currentWeek &&
             (m.week <= maxLeagueWeek || m.isCupMatch) &&
             m.result === undefined
    );
    if (userHasPendingMatches) {
        return false;
    }

    // 6. League-specific completion rules when user has no more pending matches
    if (userLeagueId === LeagueId.LIGA_ARGENTINA) {
        // Regular season ends at week 36 (Apertura 1-16, Clausura 21-36).
        if (currentWeek < 36) {
            return false;
        }

        const clausura = gameState.cups?.clausuraPlayoffs;
        if (clausura && clausura.rounds && clausura.rounds.length > 0) {
            const lastRound = clausura.rounds[clausura.rounds.length - 1];
            const finalFinished = !!clausura.winnerId || (lastRound.fixtures.length > 0 && lastRound.fixtures.every(f => f.result !== undefined));
            if (finalFinished) {
                return true;
            }
            if (currentWeek < 40) {
                return false;
            }
            return true;
        }
        return currentWeek >= 36;
    }

    if (userLeagueId === LeagueId.PRIMERA_NACIONAL) {
        if (currentWeek < 34) {
            return false;
        }
        const reducido = gameState.cups?.nacionalReducido;
        if (reducido && reducido.rounds && reducido.rounds.length > 0) {
            const lastRound = reducido.rounds[reducido.rounds.length - 1];
            const finalFinished = !!reducido.winnerId || (lastRound.fixtures.length > 0 && lastRound.fixtures.every(f => f.result !== undefined));
            if (finalFinished) {
                return true;
            }
            if (currentWeek <= 38) {
                return false;
            }
            return true;
        }
        return currentWeek >= 34;
    }

    return currentWeek >= maxLeagueWeek;
};

/**
 * Extracts complete season recap data for the summary screen and hero card.
 */
/**
 * Accurately determines whether a club has been eliminated from a cup competition.
 * Never treats group/swiss phases or an incomplete two-legged tie (only Leg 1 played) as eliminated.
 */
export function isTeamEliminatedFromCup(cup: CupCompetition | undefined | null, teamId: number): boolean {
    if (!cup) return false;
    if (cup.phase === 'groups' || cup.phase === 'swiss') return false;

    if (cup.phase === 'knockout' && cup.rounds && cup.rounds.length > 0) {
        for (const round of cup.rounds) {
            if (!round) continue;
            const hasSecondLeg = Boolean(round.secondLegFixtures && round.secondLegFixtures.length > 0);
            if (hasSecondLeg) {
                const idx1 = round.fixtures?.findIndex(f => f.homeTeamId === teamId || f.awayTeamId === teamId) ?? -1;
                const leg1 = idx1 >= 0 ? round.fixtures[idx1] : undefined;
                const leg2 = idx1 >= 0
                    ? round.secondLegFixtures?.[idx1]
                    : round.secondLegFixtures?.find(f => f.homeTeamId === teamId || f.awayTeamId === teamId);

                if (leg1 && leg2 && leg1.result !== undefined && leg2.result !== undefined) {
                    const winnerId = determineTwoLeggedTieWinner(leg1, leg2);
                    if (winnerId !== null && winnerId !== teamId) {
                        return true;
                    }
                }
            } else {
                const playedMatch = round.fixtures?.find(
                    f => (f.homeTeamId === teamId || f.awayTeamId === teamId) && f.result !== undefined
                );
                if (playedMatch) {
                    const winnerId = determineCupWinner(playedMatch);
                    if (winnerId !== null && winnerId !== teamId) {
                        return true;
                    }
                }
            }
        }
    }

    return false;
}

function cloneCupsForSummary(cups: GameState['cups']): GameState['cups'] {
    const cloned: Record<string, CupCompetition | undefined> = {};
    for (const [key, cup] of Object.entries(cups || {})) {
        if (!cup) {
            cloned[key] = undefined;
            continue;
        }
        cloned[key] = {
            ...cup,
            rounds: (cup.rounds || []).map(r => ({
                ...r,
                fixtures: (r.fixtures || []).map(f => ({ ...f })),
                secondLegFixtures: r.secondLegFixtures ? r.secondLegFixtures.map(f => ({ ...f })) : undefined
            })),
            groups: cup.groups
                ? cup.groups.map(g => ({
                    ...g,
                    teams: [...g.teams],
                    table: g.table.map(row => ({ ...row, form: [...(row.form || [])] })),
                    fixtures: g.fixtures.map(f => ({ ...f }))
                }))
                : undefined,
            swissTable: cup.swissTable ? cup.swissTable.map(row => ({ ...row })) : undefined,
            swissFixtures: cup.swissFixtures ? cup.swissFixtures.map(f => ({ ...f })) : undefined,
            statistics: cup.statistics
                ? {
                    ...cup.statistics,
                    topScorers: [...(cup.statistics.topScorers || [])],
                    topAssisters: cup.statistics.topAssisters ? [...cup.statistics.topAssisters] : undefined,
                    championsHistory: [...(cup.statistics.championsHistory || [])]
                }
                : undefined
        };
    }
    return cloned as GameState['cups'];
}

export const getSeasonSummaryData = (gameState: GameState): SeasonSummaryData => {
    // Clone cups & schedule before finalizing so React renders never mutate live GameState
    const workingCups = cloneCupsForSummary(gameState.cups);
    const workingSchedule = (gameState.schedule || []).map(m => ({ ...m }));
    finalizeSeasonCompetitions(workingCups, gameState.allTeams, workingSchedule, gameState.season);

    const isArgentina = gameState.team.leagueId === LeagueId.LIGA_ARGENTINA;
    const userLeagueId = gameState.team.leagueId;
    const table = (!isGuestConfederationLeagueId(userLeagueId) ? gameState.leagueTables[userLeagueId] : []) || [];
    const sortedTable = [...table].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference);
    
    const userRowIndex = sortedTable.findIndex(r => r.teamId === gameState.team.id);
    const userPosition = userRowIndex >= 0 ? userRowIndex + 1 : 1;
    const userRow = userRowIndex >= 0 ? sortedTable[userRowIndex] : null;

    const findTeam = (id?: number | null): Team | null => {
        if (!id) return null;
        return gameState.allTeams.find(t => t.id === id) || null;
    };

    const getLeagueSummary = (leagueId: LeagueId): { team: Team | null; runnerUp: Team | null; detailText?: string } => {
        const leagueTable = gameState.leagueTables?.[leagueId];
        if (!leagueTable || leagueTable.length === 0) return { team: null, runnerUp: null };
        const sorted = [...leagueTable].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference);
        const champRow = sorted[0];
        const runnerRow = sorted[1];
        const team = findTeam(champRow?.teamId);
        const runnerUp = findTeam(runnerRow?.teamId);
        const detailText = champRow ? `${champRow.points} pts${champRow.goalDifference !== undefined ? ` • DG ${champRow.goalDifference >= 0 ? `+${champRow.goalDifference}` : champRow.goalDifference}` : ''}` : undefined;
        return { team, runnerUp, detailText };
    };

    const getLeagueWinner = (leagueId: LeagueId): Team | null => getLeagueSummary(leagueId).team;

    // Champions
    const leagueChampion = !isGuestConfederationLeagueId(userLeagueId) ? getLeagueWinner(userLeagueId) : null;

    const resolveCupSummary = (cup?: CupCompetition): { team: Team | null; runnerUp: Team | null; detailText?: string } => {
        if (!cup || cup.phase === 'qualifying') return { team: null, runnerUp: null };
        let championTeam: Team | null = cup.winnerId ? findTeam(cup.winnerId) : null;
        let runnerUp: Team | null = null;
        let detailText: string | undefined;

        if (cup.rounds && cup.rounds.length > 0) {
            const lastRound = cup.rounds[cup.rounds.length - 1];
            if (lastRound.fixtures?.length === 1 && lastRound.fixtures[0].result) {
                const finalMatch = lastRound.fixtures[0];
                const hScore = finalMatch.result.homeScore;
                const aScore = finalMatch.result.awayScore;
                const pens = finalMatch.penalties || finalMatch.result.penalties;
                let champId = cup.winnerId || 0;
                if (!champId) {
                    if (hScore > aScore) champId = finalMatch.homeTeamId;
                    else if (aScore > hScore) champId = finalMatch.awayTeamId;
                    else if (pens) {
                        champId = pens.home > pens.away ? finalMatch.homeTeamId : finalMatch.awayTeamId;
                    }
                    if (champId) cup.winnerId = champId;
                }
                if (champId) {
                    championTeam = championTeam || findTeam(champId);
                    const runnerId = champId === finalMatch.homeTeamId ? finalMatch.awayTeamId : finalMatch.homeTeamId;
                    runnerUp = findTeam(runnerId);
                    const champGoals = champId === finalMatch.homeTeamId ? hScore : aScore;
                    const runnerGoals = champId === finalMatch.homeTeamId ? aScore : hScore;
                    if (pens && hScore === aScore) {
                        const champPens = champId === finalMatch.homeTeamId ? pens.home : pens.away;
                        const runnerPens = champId === finalMatch.homeTeamId ? pens.away : pens.home;
                        detailText = `Final ${champGoals}-${runnerGoals} (${champPens}-${runnerPens} pen.)`;
                    } else {
                        detailText = `Final ${champGoals}-${runnerGoals}`;
                    }
                }
            }
        }

        if (!championTeam) {
            const historyWinner = cup.statistics?.championsHistory?.[0];
            if (historyWinner?.winnerId) {
                championTeam = findTeam(historyWinner.winnerId);
            } else if (historyWinner?.winnerName) {
                championTeam = (gameState.allTeams || []).find(team => team.name.toLowerCase() === historyWinner.winnerName.toLowerCase()) || null;
            }
        }

        return { team: championTeam, runnerUp, detailText };
    };

    const resolveCupChampion = (cup?: CupCompetition): Team | null => resolveCupSummary(cup).team;

    const aperturaSummary = resolveCupSummary(workingCups?.aperturaPlayoffs);
    const clausuraSummary = resolveCupSummary(workingCups?.clausuraPlayoffs);
    const aperturaChampion = aperturaSummary.team;
    const clausuraChampion = clausuraSummary.team;

    // Cups
    const cupsToCheck: [string, CupCompetition | undefined][] = [
        ['Copa Argentina', workingCups?.copaArgentina],
        ['Copa MX', workingCups?.copaMx],
        ['FA Cup', workingCups?.faCup],
        ['Carabao Cup', workingCups?.carabaoCup],
        ['Copa del Rey', workingCups?.copaDelRey],
        ['DFB-Pokal', workingCups?.dfbPokal],
        ['Coppa Italia', workingCups?.coppaItalia],
        ['Copa Libertadores', workingCups?.copaLibertadores],
        ['Copa Sudamericana', workingCups?.copaSudamericana],
        ['UEFA Champions League', workingCups?.championsLeague],
        ['UEFA Europa League', workingCups?.europaLeague],
        ['Recopa Sudamericana', workingCups?.recopaSudamericana],
        ['UEFA Super Cup', workingCups?.uefaSuperCup],
        ['Trofeo de Campeones LPF', workingCups?.trofeoCampeones],
        ['Supercopa Argentina', workingCups?.supercopaArgentina],
        ['Supercopa Internacional', workingCups?.supercopaInternacional],
        ['Coupe de France', workingCups?.coupeDeFrance],
        ['FA Community Shield', workingCups?.communityShield],
        ['Supercopa de España', workingCups?.supercopaEspana],
        ['DFL-Supercup', workingCups?.dflSupercup],
        ['Supercoppa Italiana', workingCups?.supercoppaItaliana],
        ['Trophée des Champions', workingCups?.tropheeDesChampions],
        ['Copa do Brasil', workingCups?.copaDoBrasil],
        ['Supercopa do Brasil', workingCups?.supercopaDoBrasil],
        ['Copa Colombia', workingCups?.copaColombia],
        ['Superliga de Colombia', workingCups?.superligaColombia],
        ['Copa Chile', workingCups?.copaChile],
        ['Supercopa de Chile', workingCups?.supercopaChile],
        ['Taça de Portugal', workingCups?.tacaPortugal],
        ['Supertaça de Portugal', workingCups?.supertacaPortugal],
        ['KNVB Beker', workingCups?.knvbBeker],
        ['Johan Cruyff Shield', workingCups?.johanCruyffShield],
        ['Copa Paraguay', workingCups?.copaParaguay],
        ['Supercopa Paraguay', workingCups?.supercopaParaguay],
        ['Copa AUF Uruguay', workingCups?.copaUruguay],
        ['Supercopa Uruguaya', workingCups?.supercopaUruguay],
        ['Copa Ecuador', workingCups?.copaEcuador],
        ['Supercopa Ecuador', workingCups?.supercopaEcuador],
        ['U.S. Open Cup', workingCups?.usOpenCup],
        ['MLS Cup Playoffs', workingCups?.mlsCupPlayoffs],
        ['Liguilla Liga MX', workingCups?.liguillaMx],
        ['Campeón de Campeones', workingCups?.campeonDeCampeones],
        ['Playoffs Championship', workingCups?.championshipPlayoffs],
        ['Playoffs Segunda División', workingCups?.segundaEspPlayoffs],
        ['Playoffs Serie B', workingCups?.serieBItaPlayoffs],
        ['Promoción Bundesliga', workingCups?.bundesligaRelegationPlayoff],
        ['Promoción Eredivisie', workingCups?.eredivisieRelegationPlayoff],
        ['Promoción Primeira Liga', workingCups?.primeiraLigaRelegationPlayoff],
        ['Playoffs Segunda División Uruguay', workingCups?.uruguayPlayoffs],
        ['Mundial de Clubes FIFA', workingCups?.clubWorldCup],
        ['Copa Intercontinental', workingCups?.copaIntercontinental],
    ];

    const cupWinners: { cupName: string; winnerTeam: Team | null }[] = [];
    cupsToCheck.forEach(([name, cup]) => {
        const champ = resolveCupChampion(cup);
        if (champ) {
            cupWinners.push({ cupName: name, winnerTeam: champ });
        }
    });

    const buildLeagueChamp = (
        name: string,
        region: CompetitionChampionItem['region'],
        category: CompetitionChampionItem['category'],
        leagueId: LeagueId,
        statusBadge: string
    ): CompetitionChampionItem => {
        const res = getLeagueSummary(leagueId);
        return {
            name,
            competitionId: leagueId,
            region,
            category,
            team: res.team,
            runnerUp: res.runnerUp,
            detailText: res.detailText,
            statusBadge
        };
    };

    const buildCupChamp = (
        name: string,
        competitionId: string,
        region: CompetitionChampionItem['region'],
        category: CompetitionChampionItem['category'],
        cup: CupCompetition | undefined,
        statusBadge: string
    ): CompetitionChampionItem => {
        const res = resolveCupSummary(cup);
        return {
            name,
            competitionId,
            region,
            category,
            team: res.team,
            runnerUp: res.runnerUp,
            detailText: res.detailText,
            statusBadge
        };
    };

    const primerAscensoSummary = resolveCupSummary(workingCups?.nacionalPrimerAscenso);
    const pnLeagueSummary = getLeagueSummary(LeagueId.PRIMERA_NACIONAL);

    const allChampions: CompetitionChampionItem[] = [
        // Internacionales
        buildCupChamp('Copa Libertadores', 'COPA_LIBERTADORES', 'Internacional', 'Copa', workingCups?.copaLibertadores, 'Gloria Eterna'),
        buildCupChamp('Copa Sudamericana', 'COPA_SUDAMERICANA', 'Internacional', 'Copa', workingCups?.copaSudamericana, 'La Gran Conquista'),
        buildCupChamp('Recopa Sudamericana', 'RECOPA_SUDAMERICANA', 'Internacional', 'Copa', workingCups?.recopaSudamericana, 'Campeón Recopa'),
        buildCupChamp('UEFA Champions League', 'CHAMPIONS_LEAGUE', 'Internacional', 'Copa', workingCups?.championsLeague, 'Campeón Europeo'),
        buildCupChamp('UEFA Europa League', 'EUROPA_LEAGUE', 'Internacional', 'Copa', workingCups?.europaLeague, 'Campeón'),
        buildCupChamp('UEFA Super Cup', 'UEFA_SUPER_CUP', 'Internacional', 'Copa', workingCups?.uefaSuperCup, 'Supercampeón UEFA'),
        ...(workingCups?.clubWorldCup && workingCups.clubWorldCup.phase !== 'qualifying'
            ? [buildCupChamp('Mundial de Clubes FIFA', 'CLUB_WORLD_CUP', 'Internacional', 'Copa', workingCups.clubWorldCup, 'Campeón Mundial')]
            : []),
        buildCupChamp('Copa Intercontinental', 'COPA_INTERCONTINENTAL', 'Internacional', 'Copa', workingCups?.copaIntercontinental, 'Campeón Intercontinental'),

        // Argentina
        buildCupChamp('Torneo Apertura', 'LIGA_ARGENTINA', 'Argentina', 'Liga', workingCups?.aperturaPlayoffs, 'Campeón Apertura'),
        buildCupChamp('Torneo Clausura', 'LIGA_ARGENTINA', 'Argentina', 'Liga', workingCups?.clausuraPlayoffs, 'Campeón Clausura'),
        buildCupChamp('Copa Argentina', 'COPA_ARGENTINA', 'Argentina', 'Copa', workingCups?.copaArgentina, 'Campeón Copa'),
        buildCupChamp('Trofeo de Campeones LPF', 'TROFEO_DE_CAMPEONES', 'Argentina', 'Copa', workingCups?.trofeoCampeones, 'Supercampeón LPF'),
        buildCupChamp('Supercopa Argentina', 'SUPERCOPA_ARGENTINA', 'Argentina', 'Copa', workingCups?.supercopaArgentina, 'Supercampeón'),
        buildCupChamp('Supercopa Internacional', 'SUPERCOPA_INTERNACIONAL', 'Argentina', 'Copa', workingCups?.supercopaInternacional, 'Campeón Internacional'),
        buildLeagueChamp('Liga Argentina (Tabla Anual)', 'Argentina', 'Liga', LeagueId.LIGA_ARGENTINA, '1º Tabla Anual'),
        {
            name: 'Primera Nacional (1º Ascenso)',
            competitionId: 'PRIMERA_NACIONAL',
            region: 'Argentina',
            category: 'Ascenso',
            team: primerAscensoSummary.team || pnLeagueSummary.team,
            runnerUp: primerAscensoSummary.runnerUp || pnLeagueSummary.runnerUp,
            detailText: primerAscensoSummary.detailText || pnLeagueSummary.detailText,
            statusBadge: 'Campeón Ascenso'
        },
        buildCupChamp('Primera Nacional (Reducido)', 'PRIMERA_NACIONAL', 'Argentina', 'Ascenso', workingCups?.nacionalReducido, '2º Ascenso'),

        // Inglaterra
        buildLeagueChamp('Premier League', 'Inglaterra', 'Liga', LeagueId.PREMIER_LEAGUE, 'Campeón'),
        buildCupChamp('FA Cup', 'FA_CUP', 'Inglaterra', 'Copa', workingCups?.faCup, 'Campeón'),
        buildCupChamp('Carabao Cup', 'CARABAO_CUP', 'Inglaterra', 'Copa', workingCups?.carabaoCup, 'Campeón'),
        buildCupChamp('FA Community Shield', 'COMMUNITY_SHIELD', 'Inglaterra', 'Copa', workingCups?.communityShield, 'Supercampeón'),
        buildLeagueChamp('Championship', 'Inglaterra', 'Liga', LeagueId.CHAMPIONSHIP, 'Campeón'),
        buildCupChamp('Playoffs Championship', 'CHAMPIONSHIP_PLAYOFFS', 'Inglaterra', 'Ascenso', workingCups?.championshipPlayoffs, '3º Ascenso'),

        // España
        buildLeagueChamp('LaLiga EA Sports', 'España', 'Liga', LeagueId.LA_LIGA, 'Campeón'),
        buildCupChamp('Copa del Rey', 'COPA_DEL_REY', 'España', 'Copa', workingCups?.copaDelRey, 'Campeón'),
        buildCupChamp('Supercopa de España', 'SUPERCOPA_ESPANA', 'España', 'Copa', workingCups?.supercopaEspana, 'Supercampeón'),
        buildLeagueChamp('LaLiga Hypermotion', 'España', 'Liga', LeagueId.SEGUNDA_DIVISION_ESP, 'Campeón'),
        buildCupChamp('Playoffs Segunda División', 'SEGUNDA_ESP_PLAYOFFS', 'España', 'Ascenso', workingCups?.segundaEspPlayoffs, '3º Ascenso'),

        // Italia
        buildLeagueChamp('Serie A', 'Italia', 'Liga', LeagueId.SERIE_A, 'Scudetto'),
        buildCupChamp('Coppa Italia', 'COPPA_ITALIA', 'Italia', 'Copa', workingCups?.coppaItalia, 'Campeón'),
        buildCupChamp('Supercoppa Italiana', 'SUPERCOPPA_ITALIANA', 'Italia', 'Copa', workingCups?.supercoppaItaliana, 'Supercampeón'),
        buildLeagueChamp('Serie B', 'Italia', 'Liga', LeagueId.SERIE_B_ITA, 'Campeón'),
        buildCupChamp('Playoffs Serie B', 'SERIE_B_ITA_PLAYOFFS', 'Italia', 'Ascenso', workingCups?.serieBItaPlayoffs, '3º Ascenso'),

        // Alemania
        buildLeagueChamp('Bundesliga', 'Alemania', 'Liga', LeagueId.BUNDESLIGA, 'Meisterschale'),
        buildCupChamp('DFB-Pokal', 'DFB_POKAL', 'Alemania', 'Copa', workingCups?.dfbPokal, 'Campeón'),
        buildCupChamp('DFL-Supercup', 'DFL_SUPERCUP', 'Alemania', 'Copa', workingCups?.dflSupercup, 'Supercampeón'),
        buildCupChamp('Promoción Bundesliga', 'BUNDESLIGA_RELEGATION_PLAYOFF', 'Alemania', 'Ascenso', workingCups?.bundesligaRelegationPlayoff, 'Relegation'),
        buildLeagueChamp('2. Bundesliga', 'Alemania', 'Liga', LeagueId.ZWEITE_BUNDESLIGA, 'Campeón'),

        // Francia
        buildLeagueChamp('Ligue 1', 'Francia', 'Liga', LeagueId.LIGUE_1, 'Campeón'),
        buildCupChamp('Coupe de France', 'COUPE_DE_FRANCE', 'Francia', 'Copa', workingCups?.coupeDeFrance, 'Campeón'),
        buildCupChamp('Trophée des Champions', 'TROPHEE_DES_CHAMPIONS', 'Francia', 'Copa', workingCups?.tropheeDesChampions, 'Supercampeón'),
        buildLeagueChamp('Ligue 2', 'Francia', 'Liga', LeagueId.LIGUE_2, 'Campeón'),

        // Brasil
        buildLeagueChamp('Brasileirão Série A', 'Brasil', 'Liga', LeagueId.BRASILEIRAO, 'Campeão'),
        buildCupChamp('Copa do Brasil', 'COPA_DO_BRASIL', 'Brasil', 'Copa', workingCups?.copaDoBrasil, 'Campeão'),
        buildCupChamp('Supercopa do Brasil', 'SUPERCOPA_DO_BRASIL', 'Brasil', 'Copa', workingCups?.supercopaDoBrasil, 'Supercampeão'),
        buildLeagueChamp('Brasileirão Série B', 'Brasil', 'Liga', LeagueId.SERIE_B_BR, 'Campeón'),

        // Paraguay
        buildLeagueChamp('Copa de Primera', 'Paraguay', 'Liga', LeagueId.COPA_DE_PRIMERA, 'Campeón'),
        buildLeagueChamp('División Intermedia', 'Paraguay', 'Ascenso', LeagueId.DIVISION_INTERMEDIA_PAR, 'Campeón Ascenso'),
        buildCupChamp('Copa Paraguay', 'COPA_PARAGUAY', 'Paraguay', 'Copa', workingCups?.copaParaguay, 'Campeón'),
        buildCupChamp('Supercopa Paraguay', 'SUPERCOPA_PARAGUAY', 'Paraguay', 'Copa', workingCups?.supercopaParaguay, 'Supercampeón'),

        // Chile
        buildLeagueChamp('Primera División de Chile', 'Chile', 'Liga', LeagueId.PRIMERA_DIVISION_CHILE, 'Campeón'),
        buildCupChamp('Copa Chile', 'COPA_CHILE', 'Chile', 'Copa', workingCups?.copaChile, 'Campeón'),
        buildCupChamp('Supercopa de Chile', 'SUPERCOPA_CHILE', 'Chile', 'Copa', workingCups?.supercopaChile, 'Supercampeón'),
        buildLeagueChamp('Primera B de Chile', 'Chile', 'Ascenso', LeagueId.PRIMERA_B_CHILE, 'Campeón Ascenso'),

        // Colombia
        buildLeagueChamp('Liga BetPlay (Primera A)', 'Colombia', 'Liga', LeagueId.PRIMERA_A_COLOMBIA, 'Campeón'),
        buildCupChamp('Copa Colombia', 'COPA_COLOMBIA', 'Colombia', 'Copa', workingCups?.copaColombia, 'Campeón'),
        buildCupChamp('Superliga de Colombia', 'SUPERLIGA_COLOMBIA', 'Colombia', 'Copa', workingCups?.superligaColombia, 'Supercampeón'),
        buildLeagueChamp('Torneo BetPlay (Primera B)', 'Colombia', 'Ascenso', LeagueId.PRIMERA_B_COLOMBIA, 'Campeón Ascenso'),

        // México & EE.UU.
        buildLeagueChamp('Liga MX', 'México', 'Liga', LeagueId.LIGA_MX, 'Campeón'),
        buildCupChamp('Liguilla Liga MX', 'LIGUILLA_LIGA_MX', 'México', 'Liga', workingCups?.liguillaMx, 'Campeón Liguilla'),
        buildLeagueChamp('Liga de Expansión MX', 'México', 'Ascenso', LeagueId.LIGA_EXPANSION_MX, 'Campeón Ascenso'),
        buildCupChamp('Copa MX', 'COPA_MX', 'México', 'Copa', (workingCups as any)?.copaMx, 'Campeón Copa'),
        buildCupChamp('Campeón de Campeones', 'CAMPEON_DE_CAMPEONES', 'México', 'Copa', workingCups?.campeonDeCampeones, 'Supercampeón'),
        buildLeagueChamp('Major League Soccer', 'EE.UU.', 'Liga', LeagueId.MLS, 'Supporters Shield'),
        buildCupChamp('MLS Cup Playoffs', 'MLS_CUP_PLAYOFFS', 'EE.UU.', 'Liga', workingCups?.mlsCupPlayoffs, 'MLS Cup'),
        buildCupChamp('U.S. Open Cup', 'US_OPEN_CUP', 'EE.UU.', 'Copa', workingCups?.usOpenCup, 'Campeón'),

        // Portugal & Países Bajos
        buildLeagueChamp('Liga Portugal Betclic', 'Portugal', 'Liga', LeagueId.PRIMEIRA_LIGA, 'Campeão'),
        buildCupChamp('Taça de Portugal', 'TACA_DE_PORTUGAL', 'Portugal', 'Copa', workingCups?.tacaPortugal, 'Campeão'),
        buildCupChamp('Supertaça de Portugal', 'SUPERTACA_PORTUGAL', 'Portugal', 'Copa', workingCups?.supertacaPortugal, 'Supercampeão'),
        buildLeagueChamp('Liga Portugal 2', 'Portugal', 'Ascenso', LeagueId.LIGA_PORTUGAL_2, 'Campeão Ascenso'),
        buildCupChamp('Promoción Primeira Liga', 'PRIMEIRA_LIGA_RELEGATION_PLAYOFF', 'Portugal', 'Ascenso', workingCups?.primeiraLigaRelegationPlayoff, 'Permanencia / Ascenso'),
        buildLeagueChamp('Eredivisie', 'Países Bajos', 'Liga', LeagueId.EREDIVISIE, 'Kampioen'),
        buildCupChamp('KNVB Beker', 'KNVB_BEKER', 'Países Bajos', 'Copa', workingCups?.knvbBeker, 'Campeón'),
        buildCupChamp('Johan Cruyff Shield', 'JOHAN_CRUYFF_SHIELD', 'Países Bajos', 'Copa', workingCups?.johanCruyffShield, 'Supercampeón'),
        buildLeagueChamp('Keuken Kampioen Divisie', 'Países Bajos', 'Ascenso', LeagueId.EERSTEDIVISIE, 'Campeón Ascenso'),
        buildCupChamp('Promoción Eredivisie', 'EREDIVISIE_RELEGATION_PLAYOFF', 'Países Bajos', 'Ascenso', workingCups?.eredivisieRelegationPlayoff, 'Permanencia / Ascenso'),

        // Uruguay & Ecuador
        buildLeagueChamp('Liga AUF Uruguaya', 'Uruguay', 'Liga', LeagueId.LIGA_URUGUAYA, 'Campeón Uruguayo'),
        buildCupChamp('Copa AUF Uruguay', 'COPA_URUGUAY', 'Uruguay', 'Copa', workingCups?.copaUruguay, 'Campeón'),
        buildCupChamp('Supercopa Uruguaya', 'SUPERCOPA_URUGUAY', 'Uruguay', 'Copa', workingCups?.supercopaUruguay, 'Supercampeón'),
        buildLeagueChamp('Segunda División Profesional', 'Uruguay', 'Ascenso', LeagueId.SEGUNDA_DIVISION_URU, 'Campeón Ascenso'),
        buildCupChamp('Playoffs Segunda División Uruguay', 'URUGUAY_PLAYOFFS', 'Uruguay', 'Ascenso', workingCups?.uruguayPlayoffs, '3º Ascenso'),
        buildLeagueChamp('LigaPro Serie A', 'Ecuador', 'Liga', LeagueId.LIGA_ECUADOR, 'Campeón Ecuador'),
        buildCupChamp('Copa Ecuador', 'COPA_ECUADOR', 'Ecuador', 'Copa', workingCups?.copaEcuador, 'Campeón'),
        buildCupChamp('Supercopa Ecuador', 'SUPERCOPA_ECUADOR', 'Ecuador', 'Copa', workingCups?.supercopaEcuador, 'Supercampeón'),
        buildLeagueChamp('LigaPro Serie B', 'Ecuador', 'Ascenso', LeagueId.SERIE_B_ECU, 'Campeón Ascenso'),
    ];

    // Ascensos y Descensos calculation specifically for active context
    let relegatedTeams: Team[] = [];
    let promotedTeams: Team[] = [];

    if (userLeagueId === LeagueId.LIGA_ARGENTINA || userLeagueId === LeagueId.PRIMERA_NACIONAL) {
        const argTable = gameState.leagueTables[LeagueId.LIGA_ARGENTINA] || [];
        const pnTable = gameState.leagueTables[LeagueId.PRIMERA_NACIONAL] || [];
        const sortedPn = [...pnTable].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference);

        // Exact AFA relegation (1 Promedios + 1 Tabla Anual with priority shift)
        const relResult = computeArgentineRelegation(argTable);
        relegatedTeams = relResult.relegatedIds.map(id => findTeam(id)).filter(Boolean) as Team[];

        // Promoted from Primera Nacional
        const primerAscensoId = workingCups.nacionalPrimerAscenso?.winnerId;
        const reducidoId = workingCups.nacionalReducido?.winnerId;

        const promo1 = findTeam(primerAscensoId) || findTeam(sortedPn[0]?.teamId);
        let promo2 = findTeam(reducidoId);
        if (!promo2 || promo2.id === promo1?.id) {
            promo2 = findTeam(sortedPn.find(r => r.teamId !== promo1?.id)?.teamId);
        }

        if (promo1) promotedTeams.push(promo1);
        if (promo2 && promo2.id !== promo1?.id) promotedTeams.push(promo2);
    } else {
        const div1Table = gameState.leagueTables[userLeagueId] || [];
        const lowerLeagueMap: Record<string, LeagueId> = {
            [LeagueId.PREMIER_LEAGUE]: LeagueId.CHAMPIONSHIP,
            [LeagueId.LA_LIGA]: LeagueId.SEGUNDA_DIVISION_ESP,
            [LeagueId.BUNDESLIGA]: LeagueId.ZWEITE_BUNDESLIGA,
            [LeagueId.SERIE_A]: LeagueId.SERIE_B_ITA,
            [LeagueId.LIGUE_1]: LeagueId.LIGUE_2,
            [LeagueId.BRASILEIRAO]: LeagueId.SERIE_B_BR,
            [LeagueId.COPA_DE_PRIMERA]: LeagueId.DIVISION_INTERMEDIA_PAR,
            [LeagueId.LIGA_MX]: LeagueId.LIGA_EXPANSION_MX,
            [LeagueId.PRIMERA_DIVISION_CHILE]: LeagueId.PRIMERA_B_CHILE,
            [LeagueId.PRIMERA_A_COLOMBIA]: LeagueId.PRIMERA_B_COLOMBIA,
            [LeagueId.LIGA_URUGUAYA]: LeagueId.SEGUNDA_DIVISION_URU,
            [LeagueId.LIGA_ECUADOR]: LeagueId.SERIE_B_ECU,
            [LeagueId.PRIMEIRA_LIGA]: LeagueId.LIGA_PORTUGAL_2,
            [LeagueId.EREDIVISIE]: LeagueId.EERSTEDIVISIE,
        };
        const lowerLeagueId = lowerLeagueMap[userLeagueId];
        const div2Table = lowerLeagueId ? (gameState.leagueTables[lowerLeagueId] || []) : [];

        const sortedDiv1 = [...div1Table].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference);
        const sortedDiv2 = [...div2Table].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference);

        const slots = [
            LeagueId.PRIMERA_DIVISION_CHILE,
            LeagueId.PRIMERA_A_COLOMBIA,
            LeagueId.LIGA_ECUADOR,
            LeagueId.LIGA_MX,
            LeagueId.BUNDESLIGA,
            LeagueId.LIGUE_1,
            LeagueId.EREDIVISIE,
            LeagueId.PRIMEIRA_LIGA
        ].includes(userLeagueId as LeagueId) ? 2 : (userLeagueId === LeagueId.BRASILEIRAO ? 4 : 3);

        if (lowerLeagueId && sortedDiv2.length > 0) {
            relegatedTeams = sortedDiv1.slice(-slots).map(r => findTeam(r.teamId)).filter(Boolean) as Team[];
            if (userLeagueId === LeagueId.LIGA_URUGUAYA) {
                const direct2 = sortedDiv2.slice(0, 2).map(r => findTeam(r.teamId)).filter(Boolean) as Team[];
                const poWinner = findTeam(workingCups?.uruguayPlayoffs?.winnerId) || findTeam(sortedDiv2[2]?.teamId);
                promotedTeams = poWinner && !direct2.some(t => t.id === poWinner.id) ? [...direct2, poWinner] : sortedDiv2.slice(0, 3).map(r => findTeam(r.teamId)).filter(Boolean) as Team[];
            } else {
                promotedTeams = sortedDiv2.slice(0, slots).map(r => findTeam(r.teamId)).filter(Boolean) as Team[];
            }
        }
    }

    // International qualifications
    const libertadoresQualified: Team[] = [];
    const sudamericanaQualified: Team[] = [];
    const championsLeagueQualified: Team[] = [];
    const europaLeagueQualified: Team[] = [];

    const isSouthAmericanFirstDiv = [
        LeagueId.LIGA_ARGENTINA,
        LeagueId.BRASILEIRAO,
        LeagueId.COPA_DE_PRIMERA,
        LeagueId.PRIMERA_DIVISION_CHILE,
        LeagueId.PRIMERA_A_COLOMBIA,
        LeagueId.LIGA_URUGUAYA,
        LeagueId.LIGA_ECUADOR,
    ].includes(userLeagueId as LeagueId);

    const isEuropeanFirstDiv = [
        LeagueId.PREMIER_LEAGUE,
        LeagueId.LA_LIGA,
        LeagueId.BUNDESLIGA,
        LeagueId.SERIE_A,
        LeagueId.LIGUE_1,
        LeagueId.PRIMEIRA_LIGA,
        LeagueId.EREDIVISIE,
    ].includes(userLeagueId as LeagueId);

    if (isSouthAmericanFirstDiv) {
        const saTable = gameState.leagueTables[userLeagueId] || [];
        const qualification = computeSouthAmericanQualification(userLeagueId, saTable, workingCups);
        qualification.libertadores.forEach(entry => {
            const t = findTeam(entry.teamId);
            if (t && !libertadoresQualified.some(q => q.id === t.id)) libertadoresQualified.push(t);
        });
        qualification.sudamericana.forEach(entry => {
            const t = findTeam(entry.teamId);
            if (t && !sudamericanaQualified.some(q => q.id === t.id)) sudamericanaQualified.push(t);
        });
    } else if (isEuropeanFirstDiv) {
        const baseClSlots =
            userLeagueId === LeagueId.LIGUE_1
                ? 3
                : (userLeagueId === LeagueId.PRIMEIRA_LIGA || userLeagueId === LeagueId.EREDIVISIE)
                    ? 2
                    : 4;
        const clSet = new Set<number>();
        const addCl = (id?: number) => {
            if (!id || clSet.has(id)) return;
            const t = findTeam(id);
            if (t) {
                clSet.add(id);
                championsLeagueQualified.push(t);
            }
        };

        sortedTable.slice(0, baseClSlots).forEach(r => addCl(r.teamId));

        // Title-holder extra CL spots (UCL / UEL winners from this league outside base CL positions)
        const clWinTeam = findTeam(workingCups?.championsLeague?.winnerId);
        if (clWinTeam && clWinTeam.leagueId === userLeagueId) addCl(clWinTeam.id);
        const elWinTeam = findTeam(workingCups?.europaLeague?.winnerId);
        if (elWinTeam && elWinTeam.leagueId === userLeagueId) addCl(elWinTeam.id);

        // UEFA Europa League spots: domestic cup winner + next league standings
        const elSet = new Set<number>();
        const addEl = (id?: number) => {
            if (!id || clSet.has(id) || elSet.has(id)) return;
            const t = findTeam(id);
            if (t) {
                elSet.add(id);
                europaLeagueQualified.push(t);
            }
        };

        const domesticCupByLeague: Partial<Record<LeagueId, CupCompetition | undefined>> = {
            [LeagueId.PREMIER_LEAGUE]: workingCups?.faCup,
            [LeagueId.LA_LIGA]: workingCups?.copaDelRey,
            [LeagueId.BUNDESLIGA]: workingCups?.dfbPokal,
            [LeagueId.SERIE_A]: workingCups?.coppaItalia,
            [LeagueId.LIGUE_1]: workingCups?.coupeDeFrance,
            [LeagueId.PRIMEIRA_LIGA]: workingCups?.tacaPortugal,
            [LeagueId.EREDIVISIE]: workingCups?.knvbBeker,
        };
        const domCup = domesticCupByLeague[userLeagueId as LeagueId];
        const domCupWinner = findTeam(domCup?.winnerId);
        if (domCupWinner && domCupWinner.leagueId === userLeagueId) {
            addEl(domCupWinner.id);
        }

        const targetElSlots = (userLeagueId === LeagueId.PRIMEIRA_LIGA || userLeagueId === LeagueId.EREDIVISIE) ? 1 : 2;
        for (const r of sortedTable) {
            if (europaLeagueQualified.length >= targetElSlots) break;
            addEl(r.teamId);
        }
    }

    // Titles won specifically by the user's club this season
    const userTitlesWon = allChampions.filter(item => item.team?.id === gameState.team.id);

    // Individual awards preview (before START_NEW_SEASON resets stats)
    const { goldenBoot, leagueGoldenBoot, ballonDor } = computeSeasonIndividualAwards({
        teams: gameState.allTeams || [],
        userLeagueId,
        leagueTables: gameState.leagueTables,
        cups: workingCups,
    });

    return {
        season: gameState.season,
        userTeam: gameState.team,
        userPosition,
        userPoints: userRow?.points || 0,
        userGoalDifference: userRow?.goalDifference || 0,
        leagueChampion,
        aperturaChampion,
        clausuraChampion,
        cupWinners,
        allChampions,
        userTitlesWon,
        seasonAwards: {
            goldenBoot,
            leagueGoldenBoot,
            ballonDor,
        },
        relegatedTeams,
        promotedTeams,
        libertadoresQualified,
        sudamericanaQualified,
        championsLeagueQualified,
        europaLeagueQualified,
        isArgentina
    };
};

/**
 * Calculates a realistic, authentic kickoff time for any match based on its competition,
 * round/midweek status, and deterministic match seed.
 */
export function getMatchKickoffTime(match: Match): string {
    const comp = match.competition || '';
    const isMidweek = !!match.isMidweek;
    const seed = Math.abs((match.week || 1) * 31 + (match.homeTeamId || 1) * 17 + (match.awayTeamId || 2) * 13);

    // UEFA Competitions
    if (comp === 'Champions_League' || comp === 'Europa_League') {
        const uefaSlots = ['18:45', '21:00', '21:00', '21:00'];
        return uefaSlots[seed % uefaSlots.length];
    }

    // CONMEBOL Competitions
    if (comp === 'Copa_Libertadores' || comp === 'Copa_Sudamericana' || comp === 'Recopa_Sudamericana') {
        const conmebolSlots = ['19:00', '21:00', '21:30', '19:15', '21:30'];
        return conmebolSlots[seed % conmebolSlots.length];
    }

    // FIFA Club World Cup & Intercontinental
    if (comp === 'Club_World_Cup' || comp === 'Copa_Intercontinental') {
        const fifaSlots = ['15:00', '18:00', '21:00'];
        return fifaSlots[seed % fifaSlots.length];
    }

    // Domestic Cups & Midweeks
    if (match.isCupMatch || isMidweek) {
        if (comp === 'Copa_Argentina') {
            const argCupSlots = ['18:10', '20:10', '21:10', '19:00'];
            return argCupSlots[seed % argCupSlots.length];
        }
        if (comp === 'FA_Cup' || comp === 'Carabao_Cup') {
            const engCupSlots = ['19:45', '20:00', '20:15'];
            return engCupSlots[seed % engCupSlots.length];
        }
        if (comp === 'Copa_del_Rey') {
            const spaCupSlots = ['19:00', '21:00', '21:30', '20:00'];
            return spaCupSlots[seed % spaCupSlots.length];
        }
        if (comp === 'DFB_Pokal') {
            const gerCupSlots = ['18:30', '20:45'];
            return gerCupSlots[seed % gerCupSlots.length];
        }
        if (comp === 'Coppa_Italia') {
            const itaCupSlots = ['18:00', '21:00'];
            return itaCupSlots[seed % itaCupSlots.length];
        }
        const defaultMidweekSlots = ['19:00', '20:00', '20:45', '21:00'];
        return defaultMidweekSlots[seed % defaultMidweekSlots.length];
    }

    // Domestic Leagues (Weekend)
    if (comp === 'Premier_League' || comp === 'Championship') {
        const engSlots = ['12:30', '15:00', '15:00', '15:00', '17:30', '14:00', '16:30'];
        return engSlots[seed % engSlots.length];
    }

    if (comp === 'La_Liga' || comp === 'Segunda_Division_Esp') {
        const spaSlots = ['14:00', '16:15', '18:30', '21:00', '18:30', '21:00'];
        return spaSlots[seed % spaSlots.length];
    }

    if (comp === 'Bundesliga' || comp === 'Zweite_Bundesliga') {
        const gerSlots = ['15:30', '15:30', '15:30', '18:30', '17:30'];
        return gerSlots[seed % gerSlots.length];
    }

    if (comp === 'Serie_A' || comp === 'Serie_B_Ita') {
        const itaSlots = ['12:30', '15:00', '18:00', '20:45'];
        return itaSlots[seed % itaSlots.length];
    }

    if (comp === 'Ligue_1' || comp === 'Ligue_2') {
        const fraSlots = ['13:00', '15:00', '17:00', '20:45'];
        return fraSlots[seed % fraSlots.length];
    }

    if (comp === 'Brasileirao' || comp === 'Serie_B_Br') {
        const braSlots = ['16:00', '18:30', '19:00', '21:00'];
        return braSlots[seed % braSlots.length];
    }

    if (comp === 'Liga_MX') {
        const mexSlots = ['17:00', '19:00', '21:00', '21:05'];
        return mexSlots[seed % mexSlots.length];
    }

    if (comp === 'Copa_de_Primera' || comp === 'Liga_Uruguaya' || comp === 'Liga_Ecuador') {
        const conmebolLeagueSlots = ['17:30', '18:00', '20:00', '20:30'];
        return conmebolLeagueSlots[seed % conmebolLeagueSlots.length];
    }

    if (comp === 'Primeira_Liga' || comp === 'Eredivisie') {
        const euroMidSlots = ['16:30', '18:45', '20:00', '21:15'];
        return euroMidSlots[seed % euroMidSlots.length];
    }

    if (comp === 'MLS') {
        const mlsSlots = ['19:30', '20:30', '21:30', '22:00'];
        return mlsSlots[seed % mlsSlots.length];
    }

    // Liga Argentina / Primera Nacional
    const argSlots = ['14:30', '16:45', '19:00', '21:30', '17:00', '19:15', '20:00'];
    return argSlots[seed % argSlots.length];
}

