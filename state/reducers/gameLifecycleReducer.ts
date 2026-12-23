// FIX: Import React to enable JSX, which is used for the team logo fallback when rehydrating game state.
import React from 'react';
import { GameState, Team, PlayerProfile, NewsItem, Player, Match, LeagueTableRow, Offer, LeagueId, GuestConfederationLeagueId, CupCompetition } from '../../types';
import { generateRandomCoach, generateCoachMarket } from '../../services/coaching';
import {
    generateStadium,
    generateSponsorMarket,
    calculateFinancialBreakdown,
    getNetWeeklyIncome,
    generateSponsor,
    getBaseWeeklyIncome,
    computeInitialWageBudget,
    computeStadiumMaintenance,
    computeInitialStadiumFacilityLevel,
    evaluateClubFfpSnapshot,
    resolveInternationalCompetitionFlags,
    appendLedgerEntry,
    CLUB_COMPLEX_META,
    CLUB_COMPLEX_PROP,
    resolveClubFacilities,
} from '../../services/economy';
import { getLiveClubPrestigeScore } from '../../services/clubPrestigeEngine';
import { generateInitialFreeAgents } from '../../services/freeAgentsService';
import { generateClubMembership, calculateMembershipRevenue, processWeeklyMembershipUpdate } from '../../services/membership';
import { checkDerbyMatch } from '../../services/simulation/derbyRegistry';
import { initializeGame } from '../../services/gameFactory';
import { generateInitialClubStaff, generateStaffMarket, generateScoutMarket } from '../../services/staffService';
import { generateScoutRecommendations } from '../../services/scoutingMissionEngine';
import { getTrainingRegimeMeta } from '../../services/trainingRegimeEngine';
import { generateYouthPlayer } from '../../services/simulation';
import { startNewSeason } from '../../services/seasonManager';
import { evaluateAchievements } from '../../services/achievementService';
import { calculateFanApproval } from '../../services/political';
import {
    awardPresidentXp,
    buildCurrentStintArchive,
    calculateBaselinePresidentXp,
    createClubBaselineSnapshot,
    getPresidentialStyleModifiers
} from '../../services/presidentialProgression';
import { formatCurrency, formatDate, isTransferWindowOpen } from '../../utils';
import { ensureSquadNationalities, getLeagueCountryCode } from '../../services/nationalityService';
import { sanitizeIncomingOffers } from '../../services/squadRules';
import { getRegisteredTeams } from '../../services/teamCatalogRegistry';
import { dedupeNewsFeed } from '../../services/newsEngine';
import { getClubHistoricalHonours } from '../../data/historicalHonours';
import { createInitialCwcCycleState } from '../../services/cwcCycleTracker';
import { WORLD_CWC_GUEST_CLUBS } from '../../data/teams/worldCwcClubs';
import { recordRivalryMatch, isCupFinalMatch } from '../../services/rivalryHistory';
import { getInitialCareerReputation } from '../../services/careerReputationEngine';
import {
    INITIAL_PERSONAL_WEALTH,
    buildPresidentialContract,
    computeRescueApprovalBonus,
} from '../../services/presidentialContractEngine';
import type { GameAction } from '../reducer';

// Actions handled by this reducer
type GameLifecycleAction = Extract<GameAction,
    | { type: 'INITIALIZE_GAME' }
    | { type: 'LOAD_GAME' }
    | { type: 'RESET_GAME' }
    | { type: 'ADVANCE_WEEK_SUCCESS' }
    | { type: 'START_NEW_SEASON' }
    | { type: 'APPLY_NEW_SEASON_STATE' }
    | { type: 'UPDATE_PLAYER_PROFILE' }
    | { type: 'SWITCH_CLUB' }
>;

export function handleGameLifecycleAction(state: GameState | null, action: GameLifecycleAction): GameState | null {
    switch (action.type) {
        case 'INITIALIZE_GAME': {
            const { team, playerProfile, initialPromises, electionOutcome } = action.payload;
            return initializeGame({ selectedTeam: team, playerProfile, initialPromises, electionOutcome });
        }

        case 'LOAD_GAME': {
            const loadedState = action.payload;

            // MIGRATION: Ensure all new fields exist for legacy saves
            const currentTurn = loadedState.currentTurn || 'weekend';
            const preferredLanguage = loadedState.preferredLanguage || 'es'; // Default to Spanish as requested

            // 1. Political System Migration
            const mandate = loadedState.mandate || {
                startYear: loadedState.season || 2024,
                currentYear: 1,
                nextElectionSeason: (loadedState.season || 2024) + 3,
                isElectionYear: false,
                totalMandates: 1
            };

            const fanApproval = loadedState.fanApproval || {
                rating: 60,
                trend: 'stable',
                factors: { results: 0, transfers: 0, finances: 0, promises: 0 }
            };

            const electoralPromises = loadedState.electoralPromises || [];
            const boardConfidence = loadedState.boardConfidence !== undefined ? loadedState.boardConfidence : ((loadedState as any).chairmanConfidence || 50);

            // 2. Coach & Player Stats System Migration
            const playerTeamRaw = loadedState.team;
            const availableCoaches = loadedState.availableCoaches || generateCoachMarket(5, playerTeamRaw?.leagueId, playerTeamRaw?.tier);
            const seasonOffset = Math.max(0, (loadedState.season || 2026) - 2026);
            const originalById = new Map<number, { player: Player; leagueId: LeagueId | GuestConfederationLeagueId; isGeneric: boolean }>();
            for (const baseTeam of getRegisteredTeams()) {
                const isGen = baseTeam.squad.length > 0 && (baseTeam.squad[0].id === baseTeam.id * 100 || baseTeam.squad[0].id === baseTeam.id);
                for (const bp of baseTeam.squad) {
                    originalById.set(bp.id, { player: bp, leagueId: baseTeam.leagueId, isGeneric: isGen });
                }
            }

            // Ensure all teams have a coach, facilities, trophyCabinet, and all players have stats/condition/real 2026 nationality & age
            const allTeamsWithCoaches = loadedState.allTeams.map(t => ({
                ...t,
                coach: t.coach || generateRandomCoach(t.tier),
                facilities: t.facilities || resolveClubFacilities(t),
                trophyCabinet: t.trophyCabinet || [],
                squad: ensureSquadNationalities(
                    t.squad.map(p => ({
                        ...p,
                        stats: p.stats || { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 },
                        condition: p.condition ?? 100,
                        consecutiveMatches: p.consecutiveMatches ?? 0,
                        isInjured: p.isInjured || false,
                        isSuspended: p.isSuspended || false
                    })),
                    t.leagueId,
                    { originalById, seasonOffset }
                )
            }));
            const playerTeamWithCoach = allTeamsWithCoaches.find(t => t.id === loadedState.team.id)!;
            const migratedReserve = ensureSquadNationalities(
                loadedState.youthAcademy || [],
                playerTeamWithCoach.leagueId,
                { originalById, seasonOffset }
            );

            // 2b. Club Staff Migration
            const clubStaff = loadedState.clubStaff || playerTeamWithCoach.clubStaff || generateInitialClubStaff(playerTeamWithCoach.tier, playerTeamWithCoach.leagueId);
            const availableStaff = loadedState.availableStaff || generateStaffMarket(playerTeamWithCoach.tier, playerTeamWithCoach.leagueId);
            const availableScouts = loadedState.availableScouts || generateScoutMarket(playerTeamWithCoach.tier, playerTeamWithCoach.leagueId);
            playerTeamWithCoach.clubStaff = clubStaff;

            // 3. Economy System Migration (including Phase 1 1-10 stadium scale & Phase 2 facilities)
            const rawStadium = loadedState.stadium || generateStadium(playerTeamWithCoach);
            const authenticMinLevel = computeInitialStadiumFacilityLevel(playerTeamWithCoach, rawStadium.capacity);
            const migratedFacilityLevel = Math.max(rawStadium.facilityLevel || 1, authenticMinLevel);
            const stadium = {
                ...rawStadium,
                facilityLevel: migratedFacilityLevel,
                maintenanceCost: computeStadiumMaintenance(rawStadium.capacity, playerTeamWithCoach.leagueId, migratedFacilityLevel),
            };
            playerTeamWithCoach.facilities = resolveClubFacilities(playerTeamWithCoach, stadium);
            const membership = loadedState.membership || generateClubMembership(playerTeamWithCoach, stadium);
            const sponsors = loadedState.sponsors || [];
            const availableSponsors = loadedState.availableSponsors || generateSponsorMarket(playerTeamWithCoach.tier);

            // Ensure finances has breakdown, wageBudget & ledger if missing (legacy save migration)
            const finances = {
                ...loadedState.finances,
                wageBudget: loadedState.finances.wageBudget ?? computeInitialWageBudget(playerTeamWithCoach, playerTeamWithCoach.leagueId),
                membershipPolicy: loadedState.finances.membershipPolicy || 'standard',
                breakdown: loadedState.finances.breakdown || undefined,
                ledger: loadedState.finances.ledger || [],
            };

            const currentStintBaseline = loadedState.currentStintBaseline || createClubBaselineSnapshot({
                team: playerTeamWithCoach,
                stadium,
                balance: finances.balance,
                debt: (finances.activeLoans || []).reduce((sum, l) => sum + (l.remainingAmount || 0), 0),
                weeklyWages: finances.weeklyWages,
                membership,
                startSeason: loadedState.mandate?.startYear || loadedState.season || 2026,
                historicalTitlesBefore: getClubHistoricalHonours(playerTeamWithCoach.name)?.totalOfficialTitles || 0,
            });

            // 4. League Tables Migration
            // @ts-ignore - Handling legacy migration where these properties might exist on loadedState but not on GameState type
            // Ensure all leagues are present in leagueTables for state stability
            const leagueTables = (loadedState.leagueTables || {}) as GameState['leagueTables'];
            Object.values(LeagueId).forEach(leagueId => {
                if (!leagueTables[leagueId]) {
                    // Try to recover from legacy fields if it's one of the original 3
                    if (leagueId === LeagueId.PREMIER_LEAGUE && (loadedState as any).leagueTable) {
                        leagueTables[leagueId] = (loadedState as any).leagueTable;
                    } else if (leagueId === LeagueId.CHAMPIONSHIP && (loadedState as any).championshipTable) {
                        leagueTables[leagueId] = (loadedState as any).championshipTable;
                    } else if (leagueId === LeagueId.LA_LIGA && (loadedState as any).laLigaTable) {
                        leagueTables[leagueId] = (loadedState as any).laLigaTable;
                    } else {
                        leagueTables[leagueId] = [];
                    }
                }
            });

            // 5. Cups Migration
            const cups = loadedState.cups || {} as any;
            const fullCups: GameState['cups'] = {
                faCup: cups.faCup || { id: 'fa_cup', name: 'FA Cup', type: 'knockout', phase: 'knockout', rounds: [], currentRoundIndex: 0, statistics: { topScorers: [], championsHistory: [] } },
                carabaoCup: cups.carabaoCup || { id: 'carabao_cup', name: 'Carabao Cup', type: 'knockout', phase: 'knockout', rounds: [], currentRoundIndex: 0, statistics: { topScorers: [], championsHistory: [] } },
                copaDelRey: cups.copaDelRey || { id: 'copa_del_rey', name: 'Copa del Rey', type: 'knockout', phase: 'knockout', rounds: [], currentRoundIndex: 0, statistics: { topScorers: [], championsHistory: [] } },
                dfbPokal: cups.dfbPokal || { id: 'dfb_pokal', name: 'DFB-Pokal', type: 'knockout', phase: 'knockout', rounds: [], currentRoundIndex: 0, statistics: { topScorers: [], championsHistory: [] } },
                coppaItalia: cups.coppaItalia || { id: 'coppa_italia', name: 'Coppa Italia', type: 'knockout', phase: 'knockout', rounds: [], currentRoundIndex: 0, statistics: { topScorers: [], championsHistory: [] } },
                copaArgentina: cups.copaArgentina,
                copaMx: cups.copaMx,
                aperturaPlayoffs: cups.aperturaPlayoffs,
                clausuraPlayoffs: cups.clausuraPlayoffs,
                nacionalPrimerAscenso: cups.nacionalPrimerAscenso,
                nacionalReducido: cups.nacionalReducido,
                championsLeague: cups.championsLeague || { id: 'champions_league', name: 'Champions League', type: 'swiss', phase: 'finished', rounds: [], currentRoundIndex: 0, statistics: { topScorers: [], championsHistory: [] } },
                europaLeague: cups.europaLeague || { id: 'europa_league', name: 'Europa League', type: 'swiss', phase: 'finished', rounds: [], currentRoundIndex: 0, statistics: { topScorers: [], championsHistory: [] } },
                copaLibertadores: cups.copaLibertadores || { id: 'copa_libertadores', name: 'Copa Libertadores', type: 'groups', phase: 'finished', rounds: [], currentRoundIndex: 0, statistics: { topScorers: [], championsHistory: [] } },
                copaSudamericana: cups.copaSudamericana || { id: 'copa_sudamericana', name: 'Copa Sudamericana', type: 'groups', phase: 'finished', rounds: [], currentRoundIndex: 0, statistics: { topScorers: [], championsHistory: [] } },
                recopaSudamericana: cups.recopaSudamericana,
                copaIntercontinental: cups.copaIntercontinental || { id: 'copa_intercontinental', name: 'Copa Intercontinental', type: 'knockout', phase: 'finished', rounds: [], currentRoundIndex: 0, statistics: { topScorers: [], championsHistory: [] } },
                clubWorldCup: cups.clubWorldCup,
            };

            const cinematicQueue = loadedState.cinematicQueue || [];

            // Backfill AFC/CAF/OFC Club World Cup guest clubs for legacy saves
            const existingIds = new Set(allTeamsWithCoaches.map(t => t.id));
            for (const guest of WORLD_CWC_GUEST_CLUBS) {
                if (!existingIds.has(guest.id)) {
                    allTeamsWithCoaches.push({
                        ...guest,
                        coach: generateRandomCoach(guest.tier),
                        facilities: resolveClubFacilities(guest),
                        trophyCabinet: [],
                    });
                }
            }

            const rehydratedState: GameState = {
                ...loadedState,
                currentTurn,
                team: playerTeamWithCoach,
                allTeams: allTeamsWithCoaches,
                mandate,
                fanApproval,
                electoralPromises,
                boardConfidence,
                availableCoaches,
                clubStaff,
                currentStintBaseline,
                worldTransferRecords: loadedState.worldTransferRecords || [],
                cwcCycle: loadedState.cwcCycle || createInitialCwcCycleState(allTeamsWithCoaches, loadedState.season || 2026),
                availableStaff,
                availableScouts,
                stadium,
                membership,
                sponsors,
                availableSponsors,
                finances,
                leagueTables,
                cups: fullCups,
                cinematicQueue,
                freeAgents: loadedState.freeAgents || generateInitialFreeAgents(playerTeamWithCoach.leagueId, playerTeamWithCoach.tier, 20),
                preferredCurrency: loadedState.preferredCurrency || 'EUR',
                preferredLanguage,
                gameMode: loadedState.gameMode || loadedState.playerProfile?.gameMode || 'REALISTIC',
                youthAcademy: migratedReserve,
                playerProfile: loadedState.playerProfile || undefined,
                careerReputation: loadedState.careerReputation ?? getInitialCareerReputation(playerTeamWithCoach),
                personalWealth: loadedState.personalWealth ?? INITIAL_PERSONAL_WEALTH,
                presidentialContract: loadedState.presidentialContract || buildPresidentialContract(playerTeamWithCoach, 'STANDARD', loadedState.season || 2026),
                careerId: loadedState.careerId || (loadedState as any).id || `career_${playerTeamWithCoach.id}_legacy`,
            };

            // If fanApproval factors were all 0, compute realistic factors immediately
            if (
                !rehydratedState.fanApproval ||
                (rehydratedState.fanApproval.factors.results === 0 &&
                    rehydratedState.fanApproval.factors.transfers === 0 &&
                    rehydratedState.fanApproval.factors.finances === 0 &&
                    rehydratedState.fanApproval.factors.promises === 0)
            ) {
                rehydratedState.fanApproval = calculateFanApproval(rehydratedState);
            }

            // Hydrate president XP retroactively for legacy saves with 0 / missing XP
            if (rehydratedState.playerProfile && (rehydratedState.playerProfile.experience ?? 0) === 0) {
                const baselineXp = calculateBaselinePresidentXp(rehydratedState);
                if (baselineXp > 0) {
                    rehydratedState.playerProfile = {
                        ...rehydratedState.playerProfile,
                        experience: baselineXp
                    };
                }
            }

            return rehydratedState;
        }

        case 'RESET_GAME':
            return null;

        case 'ADVANCE_WEEK_SUCCESS': {
            if (!state) return null;
            const { newsItems, newSchedule, newLeagueTables, newAllTeams, newConfidence, newOffers, newCups, newScoutedPlayerIds } = action.payload;

            // Update player team from newAllTeams
            let updatedPlayerTeam = newAllTeams.find(t => t.id === state.team.id)!;
            let updatedAllTeams = newAllTeams;

            // Apply weekly training regime recovery & infiltration relapse check
            const regimeMeta = getTrainingRegimeMeta(state.trainingRegime);
            if (updatedPlayerTeam && (regimeMeta.recoveryDelta !== 0 || updatedPlayerTeam.squad.some(p => (p.infiltratedRelapseRisk || 0) > 0))) {
                const nextSquad = updatedPlayerTeam.squad.map((p) => {
                    let nextPlayer = p;
                    if (!p.isInjured && regimeMeta.recoveryDelta !== 0) {
                        nextPlayer = {
                            ...nextPlayer,
                            condition: Math.max(25, Math.min(100, Math.round((p.condition ?? 100) + regimeMeta.recoveryDelta))),
                        };
                    }
                    if ((p.infiltratedRelapseRisk || 0) > 0) {
                        const relapsed = Math.random() * 100 < (p.infiltratedRelapseRisk || 0);
                        nextPlayer = {
                            ...nextPlayer,
                            infiltratedRelapseRisk: undefined,
                            ...(relapsed ? { isInjured: true, injuryWeeksRemaining: 2 } : {}),
                        };
                    }
                    return nextPlayer;
                });
                updatedPlayerTeam = { ...updatedPlayerTeam, squad: nextSquad };
                updatedAllTeams = updatedAllTeams.map((t) => (t.id === updatedPlayerTeam.id ? updatedPlayerTeam : t));
            }

            // Calculate financial breakdown for the week
            const playerLeagueId = state.team.leagueId;
            const playerTable = newLeagueTables[playerLeagueId] || [];
            const playerPosition = playerTable.find(row => row.teamId === state.team.id)?.position || 10;

            // Check if there was a home match in this specific turn (weekend vs midweek)
            const isMidweekTurn = state.currentTurn === 'midweek';
            const currentMatch = state.schedule.find(m =>
                m.week === state.currentWeek &&
                Boolean(m.isMidweek) === isMidweekTurn &&
                (m.homeTeamId === state.team.id || m.awayTeamId === state.team.id)
            );
            const wasHomeMatch = currentMatch?.homeTeamId === state.team.id;
            const styleMods = getPresidentialStyleModifiers(state.playerProfile?.style);

            // Award match XP and apply presidential style confidence modifiers BEFORE breakdown
            // so match outcome (win bonuses) and cup status feed directly into weekly finances
            const playedMatch = newSchedule.find(m =>
                m.week === state.currentWeek &&
                Boolean(m.isMidweek) === isMidweekTurn &&
                (m.homeTeamId === state.team.id || m.awayTeamId === state.team.id)
            );
            let matchXpDelta = 0;
            let adjustedConfidence = newConfidence;
            let matchOutcome: 'win' | 'draw' | 'loss' | null = null;
            let wasDerbyMatch = false;
            let beatTopRival = false;
            let updatedRivalryHistory = state.rivalryHistory;
            if (playedMatch?.result) {
                const isHome = playedMatch.homeTeamId === state.team.id;
                const myScore = isHome ? playedMatch.result.homeScore : playedMatch.result.awayScore;
                const oppScore = isHome ? playedMatch.result.awayScore : playedMatch.result.homeScore;
                const penWon = playedMatch.penalties
                    ? (isHome ? playedMatch.penalties.home > playedMatch.penalties.away : playedMatch.penalties.away > playedMatch.penalties.home)
                    : false;
                const oppId = isHome ? playedMatch.awayTeamId : playedMatch.homeTeamId;
                const oppTeam = newAllTeams.find(t => t.id === oppId);
                updatedRivalryHistory = recordRivalryMatch({
                    prevHistory: state.rivalryHistory,
                    userTeam: updatedPlayerTeam,
                    opponentTeam: oppTeam,
                    match: playedMatch,
                    season: state.season,
                    isFinalMatch: isCupFinalMatch(playedMatch, state),
                });
                const homeT = isHome ? updatedPlayerTeam : oppTeam;
                const awayT = isHome ? oppTeam : updatedPlayerTeam;
                if (homeT && awayT) {
                    wasDerbyMatch = checkDerbyMatch(homeT, awayT).isDerby;
                }
                if (myScore > oppScore || (myScore === oppScore && penWon)) {
                    matchOutcome = 'win';
                    beatTopRival = oppTeam?.tier === 'Top';
                    matchXpDelta = Math.max(2, Math.round(2 * styleMods.xpWinMultiplier));
                    adjustedConfidence = Math.min(100, adjustedConfidence + styleMods.winConfidenceBonus);
                } else if (myScore === oppScore) {
                    matchOutcome = 'draw';
                    matchXpDelta = 1;
                } else {
                    matchOutcome = 'loss';
                    matchXpDelta = 0;
                    adjustedConfidence = Math.max(0, Math.min(100, adjustedConfidence + styleMods.lossConfidenceBuffer));
                }
            }

            const activeMembership = state.membership || generateClubMembership(updatedPlayerTeam, state.stadium);
            const membershipPolicy = state.finances.membershipPolicy || 'standard';
            const livePrestigeScore = getLiveClubPrestigeScore({
                team: updatedPlayerTeam,
                seasonHistory: state.seasonHistory,
                leagueTables: newLeagueTables,
            });
            const { isPlayingContinental, isPlayingCwc } = resolveInternationalCompetitionFlags(
                newCups || state.cups,
                updatedPlayerTeam.id
            );
            const breakdown = calculateFinancialBreakdown(
                updatedPlayerTeam,
                state.stadium,
                state.sponsors,
                playerPosition,
                { bought: 0, sold: 0 },
                wasHomeMatch,
                playerLeagueId,
                state.finances.ticketPolicy,
                state.finances.activeLoans,
                state.finances.clubDirectives,
                state.scouts,
                state.playerProfile?.style,
                activeMembership,
                membershipPolicy,
                {
                    didWinMatch: matchOutcome === 'win',
                    isCupMatch: Boolean(playedMatch?.isCupMatch || currentMatch?.isCupMatch),
                    attendanceOverride: action.payload.playerMatchAttendance,
                    cupPrizeMoney: action.payload.cupPrizeMoney || 0,
                    activeMembers: activeMembership.activeMembers,
                    prestigeScore: livePrestigeScore,
                    isPlayingContinental,
                    isPlayingCwc,
                    presidentSalaryExpenses: state.presidentialContract?.weeklySalary || 0,
                    activeEventEffects: state.finances.activeEventEffects
                }
            );

            // Update balance based on breakdown
            const netIncome = getNetWeeklyIncome(breakdown);
            // Salarios, mantenimiento, derechos de TV y patrocinios se liquidan en el fin de semana (semanalmente).
            // En el turno midweek se liquida taquilla local + premios de ronda de copa ganados - primas de victoria.
            const midweekMatchdayCash = (wasHomeMatch ? breakdown.matchdayRevenue : 0) + (breakdown.prizeMoneyRevenue || 0) - (breakdown.winBonusExpenses || 0);
            const incomeToApply = state.currentTurn === 'weekend' ? netIncome : midweekMatchdayCash;
            const newBalance = state.finances.balance + incomeToApply;

            // Process Loans, Sponsors & Stadium Construction on weekend turn
            let updatedLoans = state.finances.activeLoans || [];
            let updatedSponsors = state.sponsors;
            let updatedAvailableSponsors = state.availableSponsors;
            let updatedStadium = state.stadium;
            const financialNews: NewsItem[] = [];

            if ((action.payload.cupPrizeMoney || 0) > 0) {
                const notes = action.payload.cupPrizeNotes?.length
                    ? `\n${action.payload.cupPrizeNotes.join('\n')}`
                    : '';
                financialNews.push({
                    id: `cup_prize_${Date.now()}_${state.currentWeek}`,
                    headline: `Premio Económico de Copa (+${formatCurrency(action.payload.cupPrizeMoney || 0)})`,
                    body: `La confederación acreditó ${formatCurrency(action.payload.cupPrizeMoney || 0)} en tesorería por mérito deportivo.${notes}`,
                    date: formatDate(state.currentDate),
                    type: 'achievement',
                    sourceName: 'Tesorería del Club'
                });
            }

            if (state.currentTurn === 'weekend') {
                // 0. Advance stadium & VIP construction timers
                if ((updatedStadium.constructionWeeksRemaining || 0) > 0) {
                    const rem = (updatedStadium.constructionWeeksRemaining || 1) - 1;
                    if (rem <= 0 && updatedStadium.pendingExpansionCapacity) {
                        const completedCap = updatedStadium.pendingExpansionCapacity;
                        updatedStadium = {
                            ...updatedStadium,
                            capacity: completedCap,
                            maintenanceCost: computeStadiumMaintenance(completedCap, playerLeagueId, updatedStadium.facilityLevel),
                            constructionWeeksRemaining: undefined,
                            constructionTotalWeeks: undefined,
                            pendingExpansionCapacity: undefined,
                            expansionCost: undefined,
                            expansionCapacity: undefined
                        };
                        financialNews.push({
                            id: `stadium_done_${Date.now()}`,
                            headline: '¡Ampliación del Estadio Inaugurada!',
                            body: `Las nuevas tribunas de ${updatedStadium.name} están operativas: aforo elevado a ${completedCap.toLocaleString()} espectadores.`,
                            date: formatDate(state.currentDate),
                            type: 'achievement',
                            sourceName: 'Infraestructura'
                        });
                    } else {
                        updatedStadium = { ...updatedStadium, constructionWeeksRemaining: rem };
                    }
                }

                if ((updatedStadium.facilityConstructionWeeks || 0) > 0) {
                    const rem = (updatedStadium.facilityConstructionWeeks || 1) - 1;
                    if (rem <= 0 && updatedStadium.pendingFacilityLevel) {
                        const completedLvl = updatedStadium.pendingFacilityLevel;
                        updatedStadium = {
                            ...updatedStadium,
                            facilityLevel: completedLvl,
                            maintenanceCost: computeStadiumMaintenance(updatedStadium.capacity, playerLeagueId, completedLvl),
                            facilityConstructionWeeks: undefined,
                            facilityTotalWeeks: undefined,
                            pendingFacilityLevel: undefined
                        };
                        financialNews.push({
                            id: `vip_done_${Date.now()}`,
                            headline: `¡Estadio Nivel ${completedLvl}/10 Inaugurado!`,
                            body: `La modernización de infraestructura y hospitalidad VIP de ${updatedStadium.name} ha concluido (+8% recaudación por nivel).`,
                            date: formatDate(state.currentDate),
                            type: 'achievement',
                            sourceName: 'Infraestructura'
                        });
                    } else {
                        updatedStadium = { ...updatedStadium, facilityConstructionWeeks: rem };
                    }
                }

                // 0b. Advance the 4 Club Complexes construction timers
                const currentFacilities = resolveClubFacilities(updatedPlayerTeam, updatedStadium);
                let facilitiesChanged = false;
                const nextFacilities = { ...currentFacilities };
                (['training_center', 'youth_academy', 'medical_center', 'commercial_complex'] as const).forEach(complexKey => {
                    const prop = CLUB_COMPLEX_PROP[complexKey];
                    const slot = nextFacilities[prop];
                    if ((slot.constructionWeeksRemaining || 0) > 0) {
                        facilitiesChanged = true;
                        const rem = (slot.constructionWeeksRemaining || 1) - 1;
                        if (rem <= 0 && slot.pendingLevel) {
                            const completedLvl = slot.pendingLevel;
                            nextFacilities[prop] = { level: completedLvl };
                            const meta = CLUB_COMPLEX_META[complexKey];
                            financialNews.push({
                                id: `complex_done_${complexKey}_${Date.now()}`,
                                headline: `¡${meta.title} Nivel ${completedLvl}/10 Inaugurado!`,
                                body: `Concluyeron las obras en ${meta.title}: ${meta.effectLabel}.`,
                                date: formatDate(state.currentDate),
                                type: 'achievement',
                                sourceName: 'Infraestructura'
                            });
                        } else {
                            nextFacilities[prop] = { ...slot, constructionWeeksRemaining: rem };
                        }
                    }
                });
                if (facilitiesChanged) {
                    updatedPlayerTeam = { ...updatedPlayerTeam, facilities: nextFacilities };
                    updatedAllTeams = updatedAllTeams.map(t => t.id === updatedPlayerTeam.id ? updatedPlayerTeam : t);
                }
                // 1. Process active loans
                if (updatedLoans.length > 0) {
                    const remainingLoans: typeof updatedLoans = [];
                    for (const loan of updatedLoans) {
                        const newWeeks = loan.remainingWeeks - 1;
                        const newRemAmt = loan.remainingAmount - loan.weeklyPayment;
                        if (newWeeks <= 0 || newRemAmt <= 0) {
                            financialNews.push({
                                id: `loan_finished_${Date.now()}_${loan.id}`,
                                headline: 'Préstamo Amortizado por Completo',
                                body: `El club ha finalizado la devolución completa del préstamo bancario "${loan.name}". Se suprime la cuota semanal de tesorería.`,
                                date: formatDate(state.currentDate),
                                type: 'achievement',
                                sourceName: 'Comunicado Oficial'
                            });
                        } else {
                            remainingLoans.push({
                                ...loan,
                                remainingWeeks: newWeeks,
                                remainingAmount: Math.max(0, newRemAmt)
                            });
                        }
                    }
                    updatedLoans = remainingLoans;
                }

                // 2. Decrement active sponsors duration
                const activeSponsorsRemaining: typeof state.sponsors = [];
                for (const sp of state.sponsors) {
                    const newDur = (sp.duration || 52) - 1;
                    if (newDur <= 0) {
                        financialNews.push({
                            id: `sponsor_expired_${Date.now()}_${sp.id}`,
                            headline: 'Contrato Comercial Expirado',
                            body: `Ha finalizado el vínculo contractual con el patrocinador ${sp.name}. El espacio comercial queda libre para evaluar nuevas propuestas.`,
                            date: formatDate(state.currentDate),
                            type: 'warning',
                            sourceName: 'Comunicado Oficial'
                        });
                        // Generate replacement offer for that slot
                        const newOffer = generateSponsor(sp.type, updatedPlayerTeam.tier, playerLeagueId);
                        updatedAvailableSponsors = [...updatedAvailableSponsors, newOffer];
                    } else {
                        activeSponsorsRemaining.push({
                            ...sp,
                            duration: newDur
                        });
                    }
                }
                updatedSponsors = activeSponsorsRemaining;
            }

            const nextTurn = state.currentTurn === 'weekend' ? 'midweek' : 'weekend';
            const nextWeek = state.currentTurn === 'midweek' ? state.currentWeek + 1 : state.currentWeek;
            const daysToAdd = state.currentTurn === 'weekend' ? 3 : 4; // Sat -> Wed (3), Wed -> Sat (4)

            const totalWeeklyInc = breakdown.matchdayRevenue + breakdown.sponsorshipRevenue + breakdown.tvRevenue + (breakdown.membershipRevenue || 0) + breakdown.prizeMoneyRevenue + breakdown.transferRevenue + (breakdown.merchandisingRevenue || 0);
            const totalWeeklyExp = breakdown.wageExpenses + breakdown.coachExpenses + breakdown.stadiumExpenses + (breakdown.facilitiesExpenses || 0) + breakdown.operationalExpenses + breakdown.transferExpenses + (breakdown.loanExpenses || 0) + (breakdown.youthAcademyExpenses || 0) + (breakdown.merchandisingExpenses || 0) + (breakdown.winBonusExpenses || 0) + (breakdown.presidentSalaryExpenses || 0);

            // Evaluate Active Financial Fair Play rules (progresses once per full week on weekend turns)
            const baseFinancesAfterTurn = {
                ...state.finances,
                balance: newBalance,
                weeklyIncome: totalWeeklyInc,
                weeklyWages: totalWeeklyExp,
                balanceHistory: [...state.finances.balanceHistory, newBalance].slice(-52),
                breakdown,
                activeLoans: updatedLoans
            };
            const windowOpenNow = isTransferWindowOpen(state.currentWeek, {
                season: state.season,
                currentDate: state.currentDate,
                teamId: updatedPlayerTeam.id,
                clubWorldCup: newCups?.clubWorldCup || state.cups?.clubWorldCup,
            });
            const ffpResult = evaluateClubFfpSnapshot({
                team: updatedPlayerTeam,
                stadium: updatedStadium,
                sponsors: updatedSponsors,
                leagueTables: newLeagueTables,
                cups: newCups || state.cups,
                prestigeScore: livePrestigeScore,
                scouts: state.scouts,
                playerProfile: state.playerProfile,
                membership: activeMembership,
                gameMode: state.gameMode,
                finances: baseFinancesAfterTurn
            }, state.currentTurn === 'weekend', windowOpenNow);

            const finalBoardConfidence = Math.max(0, Math.min(100, adjustedConfidence + ffpResult.boardConfidenceDelta));

            if (ffpResult.stageChanged) {
                if (ffpResult.ffp.status === 'warning') {
                    financialNews.push({
                        id: `ffp_warn_${Date.now()}_${state.currentWeek}`,
                        headline: 'Advertencia Oficial de Fair Play Financiero',
                        body: `El comité financiero advirtió al ${updatedPlayerTeam.name}: ${ffpResult.ffp.reason || 'ratio salarial por encima del límite'}. Corrige salarios o ingresos antes de sufrir un embargo.`,
                        date: formatDate(state.currentDate),
                        type: 'warning',
                        sourceName: 'Comité Fair Play Financiero'
                    });
                } else if (ffpResult.ffp.status === 'embargo') {
                    financialNews.push({
                        id: `ffp_embargo_${Date.now()}_${state.currentWeek}`,
                        headline: 'SANCIÓN: Embargo de Fichajes Activo',
                        body: `Tras reincidir en el incumplimiento del Fair Play Financiero (${ffpResult.ffp.reason}), el club queda bajo embargo: bloqueados fichajes pagos, primas y aumentos salariales hasta sanear las cuentas.`,
                        date: formatDate(state.currentDate),
                        type: 'warning',
                        sourceName: 'Comité Fair Play Financiero'
                    });
                } else if (ffpResult.ffp.status === 'ultimatum') {
                    financialNews.push({
                        id: `ffp_ultimatum_${Date.now()}_${state.currentWeek}`,
                        headline: 'CRISIS: Ultimátum de Solvencia de la Junta',
                        body: `La Junta Directiva dio un ultimátum final (${ffpResult.ffp.ultimatumWeeksLeft ?? 3} sem.) ante la crisis financiera prolongada. De no revertirse el rojo/exceso salarial, tu cargo corre serio peligro.`,
                        date: formatDate(state.currentDate),
                        type: 'warning',
                        sourceName: 'Junta Directiva'
                    });
                } else if (ffpResult.ffp.status === 'compliant') {
                    financialNews.push({
                        id: `ffp_ok_${Date.now()}_${state.currentWeek}`,
                        headline: 'Fair Play Financiero Regularizado',
                        body: `Las cuentas de ${updatedPlayerTeam.name} volvieron a parámetros saludables. Se levanta cualquier restricción o embargo en el mercado.`,
                        date: formatDate(state.currentDate),
                        type: 'achievement',
                        sourceName: 'Comité Fair Play Financiero'
                    });
                }
            }

            let updatedLedger = state.finances.ledger || [];
            if ((action.payload.cupPrizeMoney || 0) > 0) {
                updatedLedger = appendLedgerEntry(updatedLedger, {
                    id: `led_cup_${Date.now()}_${state.currentWeek}`,
                    week: state.currentWeek,
                    date: formatDate(state.currentDate),
                    category: 'prize',
                    label: action.payload.cupPrizeNotes?.[0] || 'Premio Económico de Copa',
                    amount: action.payload.cupPrizeMoney || 0,
                    balanceAfter: newBalance
                });
            } else if (state.currentTurn === 'weekend') {
                updatedLedger = appendLedgerEntry(updatedLedger, {
                    id: `led_wk_${Date.now()}_${state.currentWeek}`,
                    week: state.currentWeek,
                    date: formatDate(state.currentDate),
                    category: 'weekly_close',
                    label: `Cierre Sem. ${state.currentWeek} (${wasHomeMatch ? 'Taquilla + TV/Socios' : 'Operación semanal'})`,
                    amount: incomeToApply,
                    balanceAfter: newBalance
                });
            }

            const updatedFinances = {
                ...baseFinancesAfterTurn,
                ffp: ffpResult.ffp,
                ledger: updatedLedger
            };

            const interimState: GameState = {
                ...state,
                currentDate: new Date(state.currentDate.getTime() + daysToAdd * 24 * 60 * 60 * 1000),
                currentWeek: nextWeek,
                currentTurn: nextTurn,
                newsFeed: dedupeNewsFeed([...financialNews, ...newsItems, ...state.newsFeed], 45),
                schedule: newSchedule,
                leagueTables: newLeagueTables,
                allTeams: updatedAllTeams,
                team: {
                    ...updatedPlayerTeam,
                    coach: (updatedPlayerTeam.coach && action.payload.coachReport) ? {
                        ...updatedPlayerTeam.coach,
                        satisfactionLevel: action.payload.coachReport.satisfaction
                    } : updatedPlayerTeam.coach
                },
                boardConfidence: finalBoardConfidence,
                personalWealth: (state.personalWealth ?? INITIAL_PERSONAL_WEALTH) + (
                    state.currentTurn === 'weekend' ? (state.presidentialContract?.weeklySalary || 0) : 0
                ),
                playerProfile: matchXpDelta > 0
                    ? awardPresidentXp(state.playerProfile, matchXpDelta, state.gameMode)
                    : state.playerProfile,
                incomingOffers: sanitizeIncomingOffers(
                    [...state.incomingOffers, ...newOffers],
                    [...updatedPlayerTeam.squad, ...(state.youthAcademy || [])],
                    nextWeek,
                    isTransferWindowOpen(nextWeek, {
                        season: state.season,
                        currentDate: state.currentDate,
                        teamId: updatedPlayerTeam.id,
                        clubWorldCup: newCups?.clubWorldCup || state.cups?.clubWorldCup,
                    })
                ),
                cups: newCups || state.cups,
                stadium: updatedStadium,
                finances: updatedFinances,
                sponsors: updatedSponsors,
                availableSponsors: updatedAvailableSponsors,
                scoutedPlayerIds: newScoutedPlayerIds || state.scoutedPlayerIds,
                scoutRecommendations: generateScoutRecommendations({
                    scouts: state.scouts || [],
                    allTeams: updatedAllTeams,
                    userTeam: updatedPlayerTeam,
                    globalScoutDirector: state.clubStaff?.globalScoutDirector,
                    currentWeek: state.currentWeek + 1,
                    existingRecommendations: state.scoutRecommendations,
                }),
                coachReport: action.payload.coachReport || state.coachReport,
                cinematicQueue: action.payload.cinematicEvents && action.payload.cinematicEvents.length > 0
                    ? [...state.cinematicQueue, ...action.payload.cinematicEvents]
                    : state.cinematicQueue,
            };

            // Dynamically recalculate fan approval with new league table, finances & squad
            const liveFanApproval = calculateFanApproval(interimState);

            // Update club membership (Socios) weekly on weekend turns based on approval, results & fee policy
            let updatedMembership = activeMembership;
            let membershipNewsFeed = interimState.newsFeed;
            if (state.currentTurn === 'weekend') {
                const memUpdate = processWeeklyMembershipUpdate({
                    membership: activeMembership,
                    fanApprovalRating: liveFanApproval.rating,
                    leaguePosition: playerPosition,
                    totalTeamsInLeague: playerTable.length || 20,
                    policy: membershipPolicy,
                    stadiumCapacity: state.stadium.capacity,
                    facilityLevel: state.stadium.facilityLevel,
                    matchOutcome,
                    wasDerby: wasDerbyMatch,
                    beatTopRival
                });
                updatedMembership = memUpdate.updatedMembership;

                const notableThreshold = Math.max(800, Math.round(activeMembership.baseMembers * 0.01));
                if (Math.abs(memUpdate.delta) >= notableThreshold) {
                    membershipNewsFeed = [{
                        id: `membership_shift_${Date.now()}`,
                        headline: memUpdate.delta > 0 ? 'Campaña de Socios en Alza' : 'Alerta en el Padrón de Socios',
                        body: `${memUpdate.reason}. Variación semanal: ${memUpdate.delta > 0 ? '+' : ''}${memUpdate.delta.toLocaleString()} socios activos.`,
                        date: formatDate(state.currentDate),
                        type: memUpdate.delta > 0 ? ('institutional' as const) : ('warning' as const),
                        sourceName: 'Departamento de Socios'
                    }, ...membershipNewsFeed].slice(0, 30);
                }
            }

            const incomingAiTransfers = action.payload.aiTransfers || [];
            const updatedWorldTransferRecords = incomingAiTransfers.length > 0
                ? [...(state.worldTransferRecords || []), ...incomingAiTransfers]
                    .filter((item, idx, arr) =>
                        arr.findIndex(x => x.season === item.season && x.playerName === item.playerName && x.toTeam === item.toTeam) === idx
                    )
                    .sort((a, b) => b.fee - a.fee)
                    .slice(0, 30)
                : state.worldTransferRecords;

            const stateWithFanApproval: GameState = {
                ...interimState,
                fanApproval: liveFanApproval,
                membership: updatedMembership,
                newsFeed: membershipNewsFeed,
                worldTransferRecords: updatedWorldTransferRecords,
                rivalryHistory: updatedRivalryHistory
            };

            const { updatedAchievements } = evaluateAchievements(stateWithFanApproval);

            return {
                ...stateWithFanApproval,
                activeDilemma: null,
                achievements: updatedAchievements
            };
        }

        case 'START_NEW_SEASON': {
            if (!state) return null;
            try {
                return startNewSeason(state);
            } catch (error) {
                console.error("Error crítico al iniciar nueva temporada:", error);
                return state;
            }
        }

        case 'APPLY_NEW_SEASON_STATE': {
            return action.payload || state;
        }

        case 'UPDATE_PLAYER_PROFILE': {
            if (!state) return null;
            return {
                ...state,
                playerProfile: {
                    ...(state.playerProfile || { name: 'Presidente' }),
                    ...action.payload
                }
            };
        }

        case 'SWITCH_CLUB': {
            if (!state) return null;
            const {
                clubId,
                exitReason = 'RESIGNED',
                reputationDelta = 0,
                salaryRegime = 'STANDARD',
                personalRescueAmount = 0,
                personalWealthCost = 0,
            } = action.payload;
            if (clubId === state.team.id) return state;

            const targetClubBase = state.allTeams.find(t => t.id === clubId);
            if (!targetClubBase) return state;

            const currentWealth = state.personalWealth ?? INITIAL_PERSONAL_WEALTH;
            const actualCost = Math.min(currentWealth, Math.max(0, Math.round(personalWealthCost)));
            const remainingWealthAfterCost = Math.max(0, currentWealth - actualCost);
            const actualRescue = Math.min(remainingWealthAfterCost, Math.max(0, Math.round(personalRescueAmount)));
            const nextPersonalWealth = Math.max(0, remainingWealthAfterCost - actualRescue);
            const newContract = buildPresidentialContract(targetClubBase, salaryRegime, state.season);
            const adHonoremBonus = salaryRegime === 'AD_HONOREM' ? 6 : 0;
            const rescueApprovalBonus = computeRescueApprovalBonus(actualRescue, targetClubBase.leagueId);

            const archivedStint = buildCurrentStintArchive(state, exitReason);
            const nextCareerRep = Math.max(
                0,
                Math.min(100, Math.round((state.careerReputation ?? getInitialCareerReputation(state.team)) + reputationDelta))
            );
            const existingStints = state.playerProfile?.careerStints || [];
            const updatedProfile: PlayerProfile = {
                ...(state.playerProfile || { name: 'Presidente', experience: 0 }),
                careerStints: [archivedStint, ...existingStints]
            };

            const newStaff = targetClubBase.clubStaff || generateInitialClubStaff(targetClubBase.tier, targetClubBase.leagueId);
            const newCoach = targetClubBase.coach || generateRandomCoach(targetClubBase.tier, targetClubBase.leagueId);
            const targetClub: Team = {
                ...targetClubBase,
                coach: newCoach,
                clubStaff: newStaff
            };

            const syncedAllTeams = state.allTeams.map(t => {
                if (t.id === state.team.id) return state.team;
                if (t.id === targetClub.id) return targetClub;
                return t;
            });

            const newStadium = generateStadium(targetClub);
            const newMembership = generateClubMembership(targetClub, newStadium);
            const newSponsors = [
                generateSponsor('shirt', targetClub.tier, targetClub.leagueId),
                generateSponsor('kit', targetClub.tier, targetClub.leagueId)
            ];
            const totalWages = targetClub.squad.reduce((sum, p) => sum + p.wage, 0) + newCoach.salary;
            const newWeeklyIncome = getBaseWeeklyIncome(targetClub.leagueId) + calculateMembershipRevenue(newMembership, 'standard');

            const startingClubBalance = targetClub.budget + actualRescue;
            const nextState: GameState = {
                ...state,
                team: targetClub,
                allTeams: syncedAllTeams,
                clubStaff: newStaff,
                availableCoaches: generateCoachMarket(5, targetClub.leagueId, targetClub.tier),
                availableStaff: generateStaffMarket(targetClub.tier, targetClub.leagueId),
                availableScouts: generateScoutMarket(targetClub.tier, targetClub.leagueId),
                scouts: [],
                stadium: newStadium,
                membership: newMembership,
                sponsors: newSponsors,
                availableSponsors: generateSponsorMarket(targetClub.tier, targetClub.leagueId),
                youthAcademy: Array.from(
                    { length: 4 },
                    () => generateYouthPlayer(targetClub.tier, 0, getLeagueCountryCode(targetClub.leagueId), targetClub.leagueId)
                ),
                freeAgents: generateInitialFreeAgents(targetClub.leagueId, targetClub.tier, 24),
                finances: {
                    balance: startingClubBalance,
                    transferBudget: Math.min(startingClubBalance, targetClub.transferBudget + Math.round(actualRescue * 0.5)),
                    wageBudget: computeInitialWageBudget(targetClub, targetClub.leagueId),
                    weeklyIncome: newWeeklyIncome,
                    weeklyWages: totalWages,
                    balanceHistory: [startingClubBalance],
                    ticketPolicy: 'standard',
                    membershipPolicy: 'standard',
                    activeLoans: [],
                    clubDirectives: state.finances.clubDirectives,
                    activeEventEffects: undefined
                },
                boardConfidence: Math.min(
                    100,
                    (targetClub.tier === 'Top' ? 65 : targetClub.tier === 'Mid' ? 75 : 80) + adHonoremBonus + rescueApprovalBonus
                ),
                mandate: {
                    startYear: state.season,
                    currentYear: 1,
                    nextElectionSeason: state.season + 4,
                    isElectionYear: false,
                    totalMandates: 1
                },
                electoralPromises: [],
                incomingOffers: [],
                coachReport: undefined,
                lastStaffMarketRefreshWeek: undefined,
                lastSponsorMarketRefreshWeek: undefined,
                playerProfile: updatedProfile,
                careerReputation: nextCareerRep,
                personalWealth: nextPersonalWealth,
                presidentialContract: newContract,
                currentStintBaseline: createClubBaselineSnapshot({
                    team: targetClub,
                    stadium: newStadium,
                    balance: startingClubBalance,
                    debt: 0,
                    weeklyWages: totalWages,
                    membership: newMembership,
                    startSeason: state.season,
                    historicalTitlesBefore: getClubHistoricalHonours(targetClub.name)?.totalOfficialTitles || 0,
                }),
                newsFeed: [{
                    id: `switch_club_${Date.now()}`,
                    headline: `Nuevo Ciclo Presidencial en ${targetClub.name}`,
                    body: `${updatedProfile.name} asume oficialmente la presidencia de ${targetClub.name} tras cerrar su etapa en ${state.team.name}.${salaryRegime === 'AD_HONOREM' ? ' Asumió Ad-Honorem (+6% respaldo social).' : ''}${actualRescue > 0 ? ` Inyectó ${formatCurrency(actualRescue)} de patrimonio personal al club.` : ''}`,
                    date: formatDate(state.currentDate),
                    type: 'achievement' as const
                }, ...state.newsFeed].slice(0, 25)
            };

            const baseSwitchApproval = calculateFanApproval(nextState);
            const extraApproval = adHonoremBonus + rescueApprovalBonus;
            nextState.fanApproval = extraApproval > 0
                ? { ...baseSwitchApproval, rating: Math.min(100, baseSwitchApproval.rating + extraApproval) }
                : baseSwitchApproval;
            return nextState;
        }

        default:
            return state;
    }
}
