import {
    CinematicEvent,
    CupCompetition,
    CupKey,
    GameState,
    LeagueId,
    Match,
    NewsItem,
    Offer,
    Player,
    PlayerMatchResult,
    Team
} from '../../types';
import { generateTransferOffer } from '../gameLogic';
import {
    buildContextualClubNews,
    buildMatchPreviewNews,
    buildPlayerOfTheWeekNews,
    buildPostMatchNews,
    cleanHeadlineText,
    dedupeNewsFeed,
    getRegionalMediaSource
} from '../newsEngine';
import {
    analyzeChampionMilestone,
    computeMatchContextStats,
    formatCompetitionDisplayName,
    resolveMatchCupContext,
    translateStageName
} from '../newsHistoryAnalyzer';
import { checkDerbyMatch } from './derbyRegistry';
import {
    formatDate,
    isExtraordinaryCwcTransferWindowOpen,
    isTransferWindowOpen,
    normalizeMonetaryValue
} from '../../utils';
import { MAX_OFFERS_PER_PLAYER, MAX_TOTAL_ACTIVE_OFFERS, OFFER_EXPIRY_WEEKS } from '../squadRules';
import { isGuestConfederationLeagueId } from '../../data/teams/worldCwcClubs';

export interface WeeklyNewsAndOffersResult {
    newsToAdd: NewsItem[];
    generatedOffers: Offer[];
}

export interface GenerateWeeklyNewsOptions {
    updatedCups?: GameState['cups'];
    updatedLeagueTables?: GameState['leagueTables'];
}

const INTERNATIONAL_CUP_KEYS = new Set<CupKey>([
    'championsLeague',
    'copaLibertadores',
    'copaSudamericana',
    'europaLeague',
    'recopaSudamericana',
    'uefaSuperCup',
    'copaIntercontinental',
    'clubWorldCup',
]);

const ALL_CUP_KEYS: CupKey[] = [
    'championsLeague',
    'copaLibertadores',
    'copaSudamericana',
    'europaLeague',
    'recopaSudamericana',
    'uefaSuperCup',
    'copaIntercontinental',
    'clubWorldCup',
    'aperturaPlayoffs',
    'clausuraPlayoffs',
    'nacionalPrimerAscenso',
    'nacionalReducido',
    'faCup',
    'carabaoCup',
    'copaDelRey',
    'dfbPokal',
    'coppaItalia',
    'coupeDeFrance',
    'communityShield',
    'supercopaEspana',
    'dflSupercup',
    'supercoppaItaliana',
    'tropheeDesChampions',
    'copaDoBrasil',
    'supercopaDoBrasil',
    'copaColombia',
    'superligaColombia',
    'copaChile',
    'supercopaChile',
    'tacaPortugal',
    'supertacaPortugal',
    'knvbBeker',
    'johanCruyffShield',
    'copaParaguay',
    'supercopaParaguay',
    'copaUruguay',
    'supercopaUruguay',
    'copaEcuador',
    'supercopaEcuador',
    'usOpenCup',
    'mlsCupPlayoffs',
    'liguillaMx',
    'campeonDeCampeones',
    'championshipPlayoffs',
    'segundaEspPlayoffs',
    'serieBItaPlayoffs',
    'bundesligaRelegationPlayoff',
    'eredivisieRelegationPlayoff',
    'primeiraLigaRelegationPlayoff',
    'uruguayPlayoffs',
    'copaArgentina',
    'trofeoCampeones',
    'supercopaArgentina',
    'supercopaInternacional',
    'copaMx',
];

function extractFinalDetails(cup: CupCompetition | undefined, winnerId: number, teams: Team[]) {
    if (!cup?.rounds?.length) {
        return { runnerUpTeam: null as Team | null, finalScoreText: undefined as string | undefined, penaltiesText: undefined as string | undefined };
    }
    const lastRound = cup.rounds[cup.rounds.length - 1];
    const finalMatch = lastRound.secondLegFixtures?.[0] || lastRound.fixtures?.[0];
    if (!finalMatch) {
        return { runnerUpTeam: null, finalScoreText: undefined, penaltiesText: undefined };
    }
    const runnerUpId = finalMatch.homeTeamId === winnerId ? finalMatch.awayTeamId : finalMatch.homeTeamId;
    const runnerUpTeam = teams.find(t => t.id === runnerUpId) || null;
    const finalScoreText = finalMatch.result
        ? `${finalMatch.result.homeScore}-${finalMatch.result.awayScore}`
        : undefined;
    const pens = finalMatch.penalties || finalMatch.result?.penalties;
    const penaltiesText = pens ? `${pens.home}-${pens.away}` : undefined;
    return { runnerUpTeam, finalScoreText, penaltiesText };
}

function findNextUpcomingUserMatch(
    schedule: Match[],
    userTeamId: number,
    simulatedWeek: number,
    isMidweek: boolean
): Match | undefined {
    const nextTurnIsMidweek = !isMidweek;
    const nextTurnWeek = isMidweek ? simulatedWeek + 1 : simulatedWeek;

    const exactNext = schedule.find(m =>
        !m.result &&
        (m.homeTeamId === userTeamId || m.awayTeamId === userTeamId) &&
        m.week === nextTurnWeek &&
        Boolean(m.isMidweek) === nextTurnIsMidweek
    );
    if (exactNext) return exactNext;

    return schedule
        .filter(m =>
            !m.result &&
            (m.homeTeamId === userTeamId || m.awayTeamId === userTeamId) &&
            (m.week > simulatedWeek || (m.week === simulatedWeek && !isMidweek && Boolean(m.isMidweek)))
        )
        .sort((a, b) => (a.week - b.week) || ((a.isMidweek ? 1 : 0) - (b.isMidweek ? 1 : 0)))[0];
}

function findLeg1GoalsForUser(
    match: Match,
    cups: GameState['cups'] | undefined,
    userTeamId: number
): { userGoals: number; oppGoals: number } | undefined {
    if (!match.competition || !cups) return undefined;
    for (const key of ALL_CUP_KEYS) {
        const cup = cups[key];
        if (!cup?.rounds?.length) continue;
        for (const round of cup.rounds) {
            if (!round.secondLegFixtures?.length) continue;
            const idx2 = round.secondLegFixtures.findIndex(f =>
                (f.id && match.id && f.id === match.id) ||
                (f.homeTeamId === match.homeTeamId && f.awayTeamId === match.awayTeamId && f.week === match.week)
            );
            if (idx2 >= 0) {
                const leg1 = round.fixtures[idx2];
                if (leg1?.result) {
                    const isUserHomeLeg1 = leg1.homeTeamId === userTeamId;
                    return {
                        userGoals: isUserHomeLeg1 ? leg1.result.homeScore : leg1.result.awayScore,
                        oppGoals: isUserHomeLeg1 ? leg1.result.awayScore : leg1.result.homeScore,
                    };
                }
            }
        }
    }
    return undefined;
}

export async function generateWeeklyNewsAndOffers(
    gameState: GameState,
    updatedSchedule: Match[],
    updatedAllTeams: Team[],
    playerMatchResult: PlayerMatchResult | null,
    simulatedWeek: number,
    newDate: Date,
    cinematicEvents: CinematicEvent[],
    isMidweek: boolean = false,
    options?: GenerateWeeklyNewsOptions
): Promise<WeeklyNewsAndOffersResult> {
    const newsToAdd: NewsItem[] = [];
    const cupsSnapshot = options?.updatedCups || gameState.cups;
    const prevCupsSnapshot = gameState.cups;
    const leagueTablesSnapshot = options?.updatedLeagueTables || gameState.leagueTables;
    const currentSeason = gameState.season || newDate.getFullYear();

    // 1. Single unified post-match news report for user's match (with full derby, cup, aggregate & H2H awareness)
    const playerScheduleMatch = updatedSchedule.find(
        m => m.week === simulatedWeek &&
            (m.isMidweek === undefined || !!m.isMidweek === isMidweek) &&
            (m.homeTeamId === gameState.team.id || m.awayTeamId === gameState.team.id) &&
            m.result
    );

    const hasUserMatch = !!(playerMatchResult || (playerScheduleMatch && playerScheduleMatch.result));

    if (hasUserMatch) {
        const homeTeamId = playerMatchResult?.homeTeamId ?? playerScheduleMatch?.homeTeamId ?? gameState.team.id;
        const awayTeamId = playerMatchResult?.awayTeamId ?? playerScheduleMatch?.awayTeamId ?? 0;
        const isHome = homeTeamId === gameState.team.id;
        const opponentId = isHome ? awayTeamId : homeTeamId;
        const opponent = updatedAllTeams.find(t => t.id === opponentId) || gameState.allTeams.find(t => t.id === opponentId);

        const homeScore = playerMatchResult?.homeScore ?? playerScheduleMatch?.result?.homeScore ?? 0;
        const awayScore = playerMatchResult?.awayScore ?? playerScheduleMatch?.result?.awayScore ?? 0;
        const scorers = playerMatchResult?.scorers ?? playerScheduleMatch?.result?.scorers ?? [];
        const competition = playerMatchResult?.competition ?? playerScheduleMatch?.competition;
        const penalties = playerMatchResult?.penalties ?? playerScheduleMatch?.penalties ?? playerScheduleMatch?.result?.penalties;

        const cupCtx = resolveMatchCupContext(
            {
                ...(playerScheduleMatch || {}),
                homeTeamId,
                awayTeamId,
                week: playerMatchResult?.week ?? playerScheduleMatch?.week ?? simulatedWeek,
                competition,
                penalties,
                leg: (playerMatchResult?.leg as 1 | 2 | undefined) ?? playerScheduleMatch?.leg,
                aggregateScore: playerMatchResult?.aggregateScore ?? playerScheduleMatch?.aggregateScore,
                result: { homeScore, awayScore, scorers, penalties },
            },
            cupsSnapshot
        );

        const matchStats = computeMatchContextStats({
            userTeam: gameState.team,
            opponent,
            homeTeamId,
            awayTeamId,
            isCupMatch: cupCtx.isCupMatch,
            schedule: updatedSchedule,
            scorers,
            simulatedWeek,
        });

        const leagueTable = !isGuestConfederationLeagueId(gameState.team.leagueId) ? (leagueTablesSnapshot?.[gameState.team.leagueId] || []) : [];
        const sorted = [...leagueTable].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference);
        const posIdx = sorted.findIndex(r => r.teamId === gameState.team.id);
        const leaguePosition = posIdx >= 0 ? posIdx + 1 : undefined;
        const leaguePoints = posIdx >= 0 ? sorted[posIdx].points : undefined;

        const matchChronicle = buildPostMatchNews({
            userTeam: gameState.team,
            opponent,
            homeTeamId,
            awayTeamId,
            homeScore,
            awayScore,
            competition,
            scorers,
            date: newDate,
            leaguePosition,
            leaguePoints,
            week: simulatedWeek,
            season: currentSeason,
            presidentName: gameState.playerProfile?.name,
            stageName: cupCtx.stageName,
            leg: cupCtx.leg,
            aggregateScore: cupCtx.aggregateScore,
            penalties: cupCtx.penalties,
            isCupMatch: cupCtx.isCupMatch,
            isKnockoutStage: cupCtx.isKnockoutStage,
            isFinal: cupCtx.isFinal,
            isComeback: cupCtx.isComeback,
            tieWinnerId: cupCtx.tieWinnerId,
            derbyInfo: matchStats.derbyInfo,
            h2h: matchStats.h2h,
            streak: matchStats.streak,
            scorersInfo: matchStats.scorersInfo,
        });
        newsToAdd.push(matchChronicle);
    } else {
        const streakStats = computeMatchContextStats({
            userTeam: gameState.team,
            opponent: null,
            homeTeamId: gameState.team.id,
            awayTeamId: 0,
            isCupMatch: false,
            schedule: updatedSchedule,
            simulatedWeek,
        });
        newsToAdd.push(buildContextualClubNews(gameState, newDate, streakStats.streak));
    }

    // 1.5. Pre-Match Preview ("Previa") if the user's very next scheduled match is a Derby or Cup Knockout tie
    const nextUserMatch = findNextUpcomingUserMatch(updatedSchedule, gameState.team.id, simulatedWeek, isMidweek);
    if (nextUserMatch) {
        const isUserHomeNext = nextUserMatch.homeTeamId === gameState.team.id;
        const nextOppId = isUserHomeNext ? nextUserMatch.awayTeamId : nextUserMatch.homeTeamId;
        const nextOpponent = updatedAllTeams.find(t => t.id === nextOppId) || gameState.allTeams.find(t => t.id === nextOppId);
        if (nextOpponent) {
            const nextCupCtx = resolveMatchCupContext(nextUserMatch, cupsSnapshot);
            const rawNextDerby = checkDerbyMatch(gameState.team, nextOpponent);
            if (rawNextDerby.isDerby || nextCupCtx.isKnockoutStage || nextCupCtx.isFinal) {
                const nextStats = computeMatchContextStats({
                    userTeam: gameState.team,
                    opponent: nextOpponent,
                    homeTeamId: nextUserMatch.homeTeamId,
                    awayTeamId: nextUserMatch.awayTeamId,
                    isCupMatch: nextCupCtx.isCupMatch,
                    schedule: updatedSchedule,
                    simulatedWeek,
                });
                const leg1Goals = nextCupCtx.leg === 2
                    ? findLeg1GoalsForUser(nextUserMatch, cupsSnapshot, gameState.team.id)
                    : undefined;
                const leagueTable = !isGuestConfederationLeagueId(gameState.team.leagueId) ? (leagueTablesSnapshot?.[gameState.team.leagueId] || []) : [];
                const sorted = [...leagueTable].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference);
                const userPos = sorted.findIndex(r => r.teamId === gameState.team.id);
                const oppPos = sorted.findIndex(r => r.teamId === nextOpponent.id);

                newsToAdd.push(buildMatchPreviewNews({
                    userTeam: gameState.team,
                    opponent: nextOpponent,
                    isHome: isUserHomeNext,
                    competition: nextUserMatch.competition,
                    stageName: nextCupCtx.stageName,
                    leg: nextCupCtx.leg,
                    leg1ScoreForUser: leg1Goals,
                    derbyInfo: nextStats.derbyInfo,
                    h2h: nextStats.h2h,
                    userPosition: userPos >= 0 ? userPos + 1 : undefined,
                    oppPosition: oppPos >= 0 ? oppPos + 1 : undefined,
                    date: newDate,
                    week: nextUserMatch.week,
                    isCupMatch: nextCupCtx.isCupMatch,
                    isKnockoutStage: nextCupCtx.isKnockoutStage,
                    isFinal: nextCupCtx.isFinal,
                }));
            }
        }
    }

    // 2. Real Match-Driven Player of the Week News
    const matchesThisWeek = updatedSchedule.filter(
        m => m.week === simulatedWeek &&
            (m.isMidweek === undefined || !!m.isMidweek === isMidweek) &&
            m.result
    );
    if (matchesThisWeek.length > 0 && Math.random() < 0.40) {
        const teamMap = new Map(updatedAllTeams.map(t => [t.id, t]));
        type PotwCandidate = {
            player: Player;
            team: Team;
            opponentName: string;
            resultString: string;
            goalsInMatch: number;
            competition?: string;
            isDerby: boolean;
            impactScore: number;
        };
        const candidates: PotwCandidate[] = [];

        for (const match of matchesThisWeek) {
            if (!match.result) continue;
            const { homeScore, awayScore, scorers = [] } = match.result;
            const homeTeam = teamMap.get(match.homeTeamId);
            const awayTeam = teamMap.get(match.awayTeamId);
            if (!homeTeam || !awayTeam) continue;

            const winningTeam = homeScore > awayScore ? homeTeam : awayScore > homeScore ? awayTeam : null;
            if (!winningTeam) continue;
            const losingTeam = winningTeam.id === homeTeam.id ? awayTeam : homeTeam;
            const isDerby = checkDerbyMatch(homeTeam, awayTeam).isDerby;
            const isCup = Boolean(match.isCupMatch);

            // Tally goals per player in this match for the winning team
            const squadById = new Map(winningTeam.squad.map(p => [p.id, p]));
            const squadByName = new Map(winningTeam.squad.map(p => [p.name, p]));
            const goalMap = new Map<Player, number>();

            for (const s of scorers) {
                const pl = (s.playerId ? squadById.get(s.playerId) : undefined) || squadByName.get(s.playerName);
                if (pl) {
                    goalMap.set(pl, (goalMap.get(pl) || 0) + 1);
                }
            }

            if (goalMap.size > 0) {
                goalMap.forEach((goals, player) => {
                    if (goals >= 2 || player.rating >= 80 || isDerby || isCup) {
                        const impactScore =
                            goals * 50 +
                            player.rating +
                            (isDerby ? 30 : 0) +
                            (isCup ? 18 : 0) +
                            (winningTeam.id === awayTeam.id ? 8 : 0);
                        candidates.push({
                            player,
                            team: winningTeam,
                            opponentName: losingTeam.name,
                            resultString: `${homeTeam.name} ${homeScore}-${awayScore} ${awayTeam.name}`,
                            goalsInMatch: goals,
                            competition: match.competition,
                            isDerby,
                            impactScore,
                        });
                    }
                });
            } else {
                // Clean sheet / midfield star fallback on winning side
                const star = [...winningTeam.squad].sort((a, b) => b.rating - a.rating)[0];
                if (star && star.rating >= 83) {
                    candidates.push({
                        player: star,
                        team: winningTeam,
                        opponentName: losingTeam.name,
                        resultString: `${homeTeam.name} ${homeScore}-${awayScore} ${awayTeam.name}`,
                        goalsInMatch: 0,
                        competition: match.competition,
                        isDerby,
                        impactScore: star.rating + (isDerby ? 25 : 0),
                    });
                }
            }
        }

        if (candidates.length > 0) {
            candidates.sort((a, b) => b.impactScore - a.impactScore);
            const topPool = candidates.slice(0, Math.min(3, candidates.length));
            const picked = topPool[Math.floor(Math.random() * topPool.length)];
            newsToAdd.push(
                buildPlayerOfTheWeekNews(
                    picked.player,
                    picked.team,
                    picked.opponentName,
                    picked.resultString,
                    newDate,
                    {
                        goalsInMatch: picked.goalsInMatch,
                        competition: picked.competition,
                        isDerby: picked.isDerby,
                    }
                )
            );
        }
    }

    // 2.5. World & Continental Cup Champions (with historical 1st-ever, droughts & record milestones!)
    const handledCupChampKeys = new Set<string>();
    if (cupsSnapshot && prevCupsSnapshot) {
        const teamMap = new Map(updatedAllTeams.map(t => [t.id, t]));
        for (const cupKey of ALL_CUP_KEYS) {
            const upCup = cupsSnapshot[cupKey];
            const prevCup = prevCupsSnapshot[cupKey];
            if (!upCup?.winnerId || prevCup?.winnerId) continue;

            const isUserWinner = upCup.winnerId === gameState.team.id;
            const isInternational = INTERNATIONAL_CUP_KEYS.has(cupKey);
            const winnerTeam = teamMap.get(upCup.winnerId);
            if (!winnerTeam) continue;

            // Publish for ALL international cups + any cup won by the user or involving user's league clubs
            const isSameLeague = winnerTeam.leagueId === gameState.team.leagueId;
            if (!isInternational && !isUserWinner && !isSameLeague) continue;

            const { runnerUpTeam, finalScoreText, penaltiesText } = extractFinalDetails(upCup, upCup.winnerId, updatedAllTeams);
            const finalDerby = (winnerTeam && runnerUpTeam)
                ? checkDerbyMatch(winnerTeam, runnerUpTeam)
                : { isDerby: false as const, derbyName: undefined };

            const analysis = analyzeChampionMilestone({
                winnerTeam,
                runnerUpTeam,
                competitionKey: cupKey,
                competitionName: formatCompetitionDisplayName(cupKey),
                currentSeason,
                seasonHistory: gameState.seasonHistory,
                cup: upCup,
                previousCup: prevCup,
                finalScoreText,
                penaltiesText,
                isUserClub: isUserWinner,
                wasDerbyFinal: finalDerby.isDerby,
                derbyName: finalDerby.derbyName,
            });

            handledCupChampKeys.add(cupKey);
            newsToAdd.unshift({
                id: `champ_milestone_${cupKey}_${currentSeason}_${Date.now()}`,
                headline: analysis.headline,
                subheadline: analysis.subheadline,
                body: analysis.body,
                quote: isUserWinner && gameState.playerProfile?.name
                    ? `"Este título refleja la visión deportiva y el esfuerzo de toda la institución. ¡Salud campeones!"`
                    : `"Trabajamos todo el año para vivir una noche así. Es un título que quedará en la memoria del club."`,
                quoteAuthor: isUserWinner ? (gameState.playerProfile?.name || winnerTeam.coach?.name) : winnerTeam.coach?.name,
                date: formatDate(newDate),
                type: 'achievement',
                badgeLabel: analysis.badgeLabel,
                statCallout: analysis.statCallout,
                sourceName: isInternational ? 'Apex Global Wire' : getRegionalMediaSource(winnerTeam.leagueId, 'achievement', currentSeason),
                isBreaking: true,
                tags: analysis.tags,
                teamId: winnerTeam.id,
            });
        }
    }

    // 2.6. International Cup Derby Spotlight (non-user derbies played in Champions / Libertadores / CWC)
    if (matchesThisWeek.length > 0) {
        const teamMap = new Map(updatedAllTeams.map(t => [t.id, t]));
        for (const m of matchesThisWeek) {
            if (!m.result || !m.isCupMatch) continue;
            if (m.homeTeamId === gameState.team.id || m.awayTeamId === gameState.team.id) continue;
            const cupCtx = resolveMatchCupContext(m, cupsSnapshot);
            if (!cupCtx.isKnockoutStage) continue;
            const home = teamMap.get(m.homeTeamId);
            const away = teamMap.get(m.awayTeamId);
            if (!home || !away) continue;
            const derby = checkDerbyMatch(home, away);
            if (!derby.isDerby) continue;

            const compLabel = formatCompetitionDisplayName(m.competition);
            const pens = m.penalties || m.result.penalties;
            const penStr = pens ? ` (${pens.home}-${pens.away} pen.)` : '';
            newsToAdd.push({
                id: `world_derby_${m.competition}_${home.id}_${away.id}_${simulatedWeek}`,
                headline: `${derby.derbyName || 'Clásico'} en ${compLabel}: ${home.name} ${m.result.homeScore}-${m.result.awayScore} ${away.name}${penStr}`,
                subheadline: `Choque de gigantes rivales en ${cupCtx.stageName || 'instancia decisiva'} del certamen.`,
                body: `El fútbol internacional vibró con una nueva edición del ${derby.derbyName || 'clásico'} trasladada al escenario de ${compLabel} (${cupCtx.stageName || 'eliminatoria'}).\n\n${home.name} y ${away.name} cerraron el marcador en ${m.result.homeScore}-${m.result.awayScore}${penStr}.`,
                date: formatDate(newDate),
                type: 'match',
                badgeLabel: 'CLÁSICO EN EL MUNDO',
                statCallout: {
                    label: `${cupCtx.stageName || 'Copa'} · ${compLabel}`,
                    value: `${home.shortName || home.name} ${m.result.homeScore}-${m.result.awayScore} ${away.shortName || away.name}`,
                    detail: derby.derbyName,
                },
                sourceName: 'World Football Desk',
                tags: [compLabel, derby.derbyName || 'Clásico'],
                matchMeta: {
                    homeTeamId: home.id,
                    awayTeamId: away.id,
                    homeTeamName: home.name,
                    awayTeamName: away.name,
                    homeScore: m.result.homeScore,
                    awayScore: m.result.awayScore,
                    competition: compLabel,
                    stageName: translateStageName(cupCtx.stageName),
                    penalties: pens,
                    isDerby: true,
                    derbyName: derby.derbyName,
                    isCupMatch: true,
                },
            });
            break;
        }
    }

    // 3. AI Transfer Offers for Listed Players & Spontaneous Inquiries (Once per week, regulated to avoid spam)
    const generatedOffers: Offer[] = [];
    const windowOpenNow = isTransferWindowOpen(gameState.currentWeek, {
        season: gameState.season,
        currentDate: newDate,
        teamId: gameState.team.id,
        clubWorldCup: cupsSnapshot?.clubWorldCup,
    });
    if (!isMidweek && windowOpenNow) {
        const potentialBuyers = gameState.allTeams.filter(t => t.id !== gameState.team.id);
        const existingOffers = gameState.incomingOffers || [];
        const allUserPlayers = [...gameState.team.squad, ...(gameState.youthAcademy || [])];

        const totalActiveAfterNew = () => existingOffers.length + generatedOffers.length;
        const countAndClubCheck = (playerId: number) => {
            const activeForPlayer = existingOffers.filter(o => o.playerId === playerId);
            const newForPlayer = generatedOffers.filter(o => o.playerId === playerId);
            const combined = [...activeForPlayer, ...newForPlayer];
            const usedClubs = new Set(combined.map(o => o.offeringTeamId));
            return { total: combined.length, usedClubs };
        };

        const transferListedPlayers = allUserPlayers.filter(p => p.isTransferListed && !p.isUntouchable);
        const shuffledListed = [...transferListedPlayers].sort(() => 0.5 - Math.random());
        let listedGeneratedThisWeek = 0;

        for (const player of shuffledListed) {
            if (listedGeneratedThisWeek >= 2 || totalActiveAfterNew() >= MAX_TOTAL_ACTIVE_OFFERS) break;
            const { total, usedClubs } = countAndClubCheck(player.id);
            if (total >= MAX_OFFERS_PER_PLAYER) continue;

            if (Math.random() < (player.requestedTransfer || player.morale === 'Enojado' ? 0.72 : 0.50)) {
                const eligibleBuyers = potentialBuyers.filter(b => !usedClubs.has(b.id));
                const offer = await generateTransferOffer(player, gameState.team, eligibleBuyers);
                if (offer) {
                    const isOpportunistic = Boolean(player.requestedTransfer || player.morale === 'Enojado');
                    const discountMult = isOpportunistic ? (0.72 + Math.random() * 0.14) : 1.0;
                    const finalOfferValue = isOpportunistic
                        ? Math.max(50_000, Math.round((normalizeMonetaryValue(player.value) * discountMult) / 50_000) * 50_000)
                        : offer.offerValue;
                    listedGeneratedThisWeek++;
                    generatedOffers.push({
                        id: `offer_${Date.now()}_${Math.random().toString(36).substring(2, 6)}_${player.id}`,
                        playerId: player.id,
                        createdWeek: simulatedWeek,
                        expiresWeek: simulatedWeek + OFFER_EXPIRY_WEEKS,
                        ...offer,
                        offerValue: finalOfferValue,
                        message: isOpportunistic
                            ? `Ante el conflicto interno de ${player.name}, enviamos una oferta rápida para destrabar su salida.`
                            : offer.message
                    });
                }
            }
        }

        const euroTopLeagues = new Set(['PREMIER_LEAGUE', 'LA_LIGA', 'BUNDESLIGA', 'SERIE_A', 'LIGUE_1']);
        const isSellingLeague = !euroTopLeagues.has(gameState.team.leagueId);
        const raidChance = isSellingLeague ? 0.36 : 0.18;

        if (totalActiveAfterNew() < MAX_TOTAL_ACTIVE_OFFERS && Math.random() < raidChance) {
            const spontaneousTargets = allUserPlayers.filter(p =>
                !p.isTransferListed &&
                (!p.isUntouchable || (isSellingLeague && p.rating >= 80)) &&
                (p.rating >= 78 || (p.age !== undefined && p.age <= 22 && p.rating >= 74))
            );
            const shuffledTargets = [...spontaneousTargets].sort((a, b) => (b.rating - a.rating) + (Math.random() - 0.5) * 4);

            for (const player of shuffledTargets) {
                const { total, usedClubs } = countAndClubCheck(player.id);
                if (total >= MAX_OFFERS_PER_PLAYER) continue;

                const isStarRaid = isSellingLeague && player.rating >= 80;
                const euroGiants = potentialBuyers.filter(b =>
                    !usedClubs.has(b.id) && euroTopLeagues.has(b.leagueId) && b.tier === 'Top'
                );
                const eligibleBuyers = (isStarRaid && euroGiants.length > 0)
                    ? euroGiants
                    : potentialBuyers.filter(b => !usedClubs.has(b.id));
                const offer = await generateTransferOffer(player, gameState.team, eligibleBuyers);
                if (offer) {
                    const boostedValue = isStarRaid
                        ? Math.round(offer.offerValue * 1.15)
                        : offer.offerValue;
                    generatedOffers.push({
                        id: `offer_${Date.now()}_${Math.random().toString(36).substring(2, 6)}_${player.id}`,
                        playerId: player.id,
                        createdWeek: simulatedWeek,
                        expiresWeek: simulatedWeek + OFFER_EXPIRY_WEEKS,
                        ...offer,
                        offerValue: boostedValue
                    });
                    break;
                }
            }
        }
    }

    // 4. Transfer Market Notifications (Jan, Feb, Jul, Sep)
    const prevDate = new Date(gameState.currentDate);
    const currMonth = newDate.getMonth();
    const prevMonth = prevDate.getMonth();

    if (prevMonth !== currMonth) {
        const marketSource = getRegionalMediaSource(gameState.team.leagueId, 'transfer', currMonth);
        if (currMonth === 0) {
            newsToAdd.push({
                id: `market_open_jan_${Date.now()}`,
                headline: 'Mercado de Invierno Abierto: arranca la ventana de pases',
                subheadline: 'Los clubes ya pueden inscribir refuerzos y negociar cesiones o ventas.',
                body: 'Se abre oficialmente la ventana de traspasos de enero. Los directores deportivos y ojeadores intensifican las gestiones para potenciar los planteles de cara al tramo decisivo.',
                date: formatDate(newDate),
                type: 'transfer',
                sourceName: marketSource,
                tags: ['Mercado', 'Ventana Abierta'],
                isBreaking: true
            });
        } else if (currMonth === 1) {
            newsToAdd.push({
                id: `market_close_feb_${Date.now()}`,
                headline: 'Cierre de Mercado: finaliza el periodo invernal',
                subheadline: 'Las plantillas quedan cerradas hasta la apertura de mitad de año.',
                body: 'Concluye la ventana de fichajes de invierno. Los clubes deberán afrontar la competencia oficial con los futbolistas actualmente inscriptos en sus plantillas.',
                date: formatDate(newDate),
                type: 'transfer',
                sourceName: marketSource,
                tags: ['Mercado', 'Cierre']
            });
        } else if (currMonth === 6) {
            newsToAdd.push({
                id: `market_open_jul_${Date.now()}`,
                headline: 'Mercado de Verano Abierto: luz verde a las negociaciones',
                subheadline: 'Comienza el periodo estival de transferencias en el fútbol internacional.',
                body: 'Se inaugura oficialmente la ventana de fichajes de mitad de año. Se esperan movimientos estratégicos, renovaciones y grandes operaciones entre ligas.',
                date: formatDate(newDate),
                type: 'transfer',
                sourceName: marketSource,
                tags: ['Mercado', 'Ventana Abierta'],
                isBreaking: true
            });
        } else if (currMonth === 8) {
            newsToAdd.push({
                id: `market_close_sep_${Date.now()}`,
                headline: 'Deadline Day Finalizado: se cierra el mercado estival',
                subheadline: 'No se admitirán nuevas transferencias hasta la próxima ventana oficial.',
                body: 'El libro de pases ha cerrado sus puertas. A partir de hoy el foco vuelve íntegramente a la competencia en el terreno de juego.',
                date: formatDate(newDate),
                type: 'transfer',
                sourceName: marketSource,
                tags: ['Mercado', 'Deadline Day']
            });
        }
    }

    // 4b. FIFA Extraordinary Pre-CWC Registration Window (June 1-10 in CWC years for participants)
    const extraWindowContext = {
        season: gameState.season,
        currentDate: newDate,
        teamId: gameState.team.id,
        clubWorldCup: cupsSnapshot?.clubWorldCup,
    };
    const wasExtraWindowOpen = isExtraordinaryCwcTransferWindowOpen(
        Math.max(0, simulatedWeek - 1),
        {
            ...extraWindowContext,
            currentDate: prevDate,
        }
    );
    const isExtraWindowNow = isExtraordinaryCwcTransferWindowOpen(simulatedWeek, extraWindowContext);
    if (!wasExtraWindowOpen && isExtraWindowNow) {
        newsToAdd.push({
            id: `cwc_extra_window_${gameState.season}_${Date.now()}`,
            headline: `Ventana Extraordinaria FIFA abierta rumbo al Mundial de Clubes ${gameState.season}`,
            subheadline: `${gameState.team.name} puede inscribir refuerzos del 1 al 10 de junio antes del debut.`,
            body: `La FIFA habilitó el periodo excepcional de inscripción del 1 al 10 de junio previo al Mundial de Clubes ${gameState.season}. Todos los participantes podrán incorporar fichajes antes del torneo y reemplazar futbolistas cuyo contrato venza el 30 de junio.`,
            date: formatDate(newDate),
            type: 'transfer',
            badgeLabel: 'FIFA MUNDIAL',
            sourceName: 'FIFA Transfer Matching System',
            tags: ['Mundial de Clubes', 'Ventana FIFA', 'Mercado'],
            isBreaking: true,
            teamId: gameState.team.id,
        });
    }

    // 5. Enriched Cinematic Headline News (skip cups already published by step 2.5)
    for (const evt of cinematicEvents) {
        const compId = typeof evt.metadata?.competitionId === 'string' ? evt.metadata.competitionId : '';
        const cupKeyForEvent = (Object.keys(cupsSnapshot || {}) as CupKey[]).find(
            k => k.toUpperCase() === compId.replace(/_/g, '').toUpperCase() || compId.toLowerCase().replace(/_/g, '') === k.toLowerCase()
        );
        if (cupKeyForEvent && handledCupChampKeys.has(cupKeyForEvent)) continue;
        if (evt.id.includes('apertura') && handledCupChampKeys.has('aperturaPlayoffs')) continue;
        if (evt.id.includes('clausura') && handledCupChampKeys.has('clausuraPlayoffs')) continue;
        if (evt.id.includes('primer_ascenso') && handledCupChampKeys.has('nacionalPrimerAscenso')) continue;
        if (evt.id.includes('reducido') && handledCupChampKeys.has('nacionalReducido')) continue;

        if (evt.type === 'LEAGUE_WIN') {
            const analysis = analyzeChampionMilestone({
                winnerTeam: gameState.team,
                competitionKey: gameState.team.leagueId,
                competitionName: typeof evt.metadata?.competition === 'string' ? evt.metadata.competition : formatCompetitionDisplayName(gameState.team.leagueId),
                currentSeason,
                seasonHistory: gameState.seasonHistory,
                isUserClub: true,
            });
            newsToAdd.unshift({
                id: `league_event_news_${simulatedWeek}_${Date.now()}`,
                headline: analysis.headline,
                subheadline: analysis.subheadline,
                body: analysis.body,
                quote: `"Coronar la liga premia la regularidad de todo un año. Gracias a los socios por creer en este proyecto."`,
                quoteAuthor: gameState.playerProfile?.name || gameState.team.coach?.name,
                date: formatDate(newDate),
                type: 'achievement',
                badgeLabel: analysis.badgeLabel,
                statCallout: analysis.statCallout,
                sourceName: getRegionalMediaSource(gameState.team.leagueId, 'achievement', currentSeason),
                isBreaking: true,
                tags: analysis.tags,
                teamId: gameState.team.id
            });
            continue;
        }

        const isTitleOrPromo = evt.type === 'CUP_WIN' || evt.type === 'PROMOTION';
        newsToAdd.unshift({
            id: `cup_event_news_${simulatedWeek}_${evt.id}_${Date.now()}`,
            headline: cleanHeadlineText(evt.title),
            subheadline: evt.subtitle,
            body: `${evt.subtitle}\n\nUn momento trascendental para la historia institucional de ${gameState.team.name} y sus socios.`,
            date: formatDate(newDate),
            type: isTitleOrPromo ? 'achievement' : evt.type === 'RELEGATION' ? 'warning' : 'institutional',
            badgeLabel: evt.type === 'PROMOTION' ? 'ASCENSO HISTÓRICO' : evt.type === 'CUP_KICKOFF' ? 'DEBUT DE COPA' : undefined,
            sourceName: isTitleOrPromo ? 'Apex Global Wire' : 'Comunicado Oficial',
            isBreaking: evt.type !== 'CUP_KICKOFF',
            tags: [typeof evt.metadata?.competition === 'string' ? evt.metadata.competition : 'Oficial'],
            teamId: gameState.team.id
        });
    }

    const existingHeadlines = new Set(
        (gameState.newsFeed || []).map(n => cleanHeadlineText(n.headline).toLowerCase())
    );
    const filteredNews = dedupeNewsFeed(newsToAdd).filter(
        n => !existingHeadlines.has(cleanHeadlineText(n.headline).toLowerCase())
    );

    return {
        newsToAdd: filteredNews,
        generatedOffers
    };
}
