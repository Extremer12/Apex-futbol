/**
 * Season Manager Service
 * Orchestrates end-of-season closure and next-season initialization via cohesive submodules.
 */

import { GameState, CupCompetition, LeagueId, LeagueTableRow, Player } from '../types';
import {
    generateYouthPlayer,
    generateSeasonSchedule,
    createInitialLeagueTable,
    handlePromotionRelegation,
    sortArgentineZones,
    PROMOTION_RELEGATION_PAIRS,
} from './simulation';
import {
    calculatePrizeMoney,
    evaluateSponsorshipClauses,
    generateSponsorMarket,
    isCalendarYearSeasonLeague,
    isSouthAmericanClubLeague,
    isNorthAmericanClubLeague,
    computeInitialWageBudget,
    computeBudgetSafetyReserve,
    applyDynastyWageInflation,
    computeClubNetWorth,
    resolveClubFacilities,
} from './economy';
import { generateClubMembership, applyMembershipEventBoost } from './membership';
import { generateCoachMarket } from './coaching';
import { generateStaffMarket, generateScoutMarket, getGlobalScoutDirectorEffect, advanceStaffContractsForNewSeason } from './staffService';
import { awardPresidentXp, getPresidentialStyleModifiers, getTrophyXpReward } from './presidentialProgression';
import { formatDate, formatCurrency } from '../utils';
import { evaluateAchievements } from './achievementService';
import { buildSeasonCompetitions } from './competitionFactory';
import { isGuestConfederationLeagueId } from '../data/teams/worldCwcClubs';
import { processFullSeasonSquadProgression, calculateSquadPower, generateRegenPlayer } from './squadProgressionService';
import { processSeasonContractExpirations } from './freeAgentsService';
import { getClubCountryCode, getRegenDestinationCountries, resolvePlayerNationality } from './nationalityService';
import { evolveCareerReputationForSeason, getInitialCareerReputation } from './careerReputationEngine';
import { INITIAL_PERSONAL_WEALTH } from './presidentialContractEngine';
import { MAX_FIRST_TEAM_SIZE, getMaxReserveCapacity } from './squadRules';
import { advanceCwcCycleAtSeasonEnd } from './cwcCycleTracker';
import { getCwcHostConfig, isClubWorldCupSeason } from './cwcCalendar';
import {
    finalizeTablesAndCups,
    getCupWinnerId,
    processEndOfSeasonAwardsAndReset,
} from './season/seasonMatchFinalizer';
import {
    applyAiClubsEconomicCycle,
    evolveDynamicClubTiers,
    evaluateSeasonPoliticalAndContinentalImpact,
    getLiveClubPrestigeScore,
} from './clubPrestigeEngine';
import {
    appendSeasonDrawCinematics,
    buildSeasonHistoryAndTransfers,
    buildSeasonNewsItems,
    collectPromotionRelegationSummary,
    settleElectoralPromises,
} from './season/seasonMovementAndRecap';

/**
 * Processes the transition to a new season:
 * aging, retirements, regens, contract expirations, table/cup settlement,
 * promotion/relegation, CWC 4-year cycle tracking, finances, and next-season schedules.
 */
export function startNewSeason(currentState: GameState): GameState {
    const isSouthAmerica = isCalendarYearSeasonLeague(currentState.team.leagueId);
    const currentSeason = currentState.season;
    const newSeasonYear = currentSeason + 1;
    const newDate = isSouthAmerica
        ? new Date(`${newSeasonYear}-01-15T12:00:00`)
        : new Date(`${newSeasonYear}-08-10T12:00:00`);

    // 1. Aging, decline, retirements, regens & AI transfers
    const {
        updatedTeams: rawProcessedTeams,
        updatedUserReserve: rawUpdatedReserve,
        retiredLegends,
        notableTransfers,
    } = processFullSeasonSquadProgression(
        currentState.allTeams,
        currentState.team.id,
        currentState.youthAcademy || [],
        {
            leagueTables: currentState.leagueTables,
            userFacilityLevel: currentState.stadium?.facilityLevel
        }
    );

    // 1b. Contract Expirations -> Free Agents
    const {
        updatedTeams: postExpiryTeams,
        updatedUserReserve: postExpiryReserve,
        updatedFreeAgents,
        expiredUserPlayers,
        expiringNextYearUserPlayers,
        retiredFreeAgents = []
    } = processSeasonContractExpirations({
        allTeams: rawProcessedTeams,
        userTeamId: currentState.team.id,
        userReserve: rawUpdatedReserve,
        existingFreeAgents: currentState.freeAgents || [],
        userLeagueId: currentState.team.leagueId,
        userTier: currentState.team.tier
    });

    const processedTeams = postExpiryTeams.map(t =>
        t.id === currentState.team.id ? { ...t, squadPower: calculateSquadPower(t) } : t
    );

    const updatedPlayerTeam = processedTeams.find(t => t.id === currentState.team.id)!;
    const homeCountry = getClubCountryCode(updatedPlayerTeam);

    const academyLevel = resolveClubFacilities(updatedPlayerTeam, currentState.stadium).youthAcademy.level;
    const reserveCapacity = getMaxReserveCapacity(academyLevel);

    // 2. Refresh Reserve & Academy: preserve existing reserve players cleanly without deleting legacy saves
    const updatedAcademy: Player[] = [...postExpiryReserve];
    let youthBlockedByFullRoster = false;

    for (const rfa of retiredFreeAgents) {
        if (rfa.isAcademyProduct) continue;
        const nat = resolvePlayerNationality(rfa, updatedPlayerTeam.leagueId, { clubCountry: homeCountry });
        const reborn = generateRegenPlayer(
            { ...rfa, nationality: nat },
            updatedPlayerTeam.tier,
            homeCountry,
            updatedPlayerTeam.leagueId
        );
        const destCountries = getRegenDestinationCountries(nat);
        const userMatches = nat === homeCountry || (destCountries as string[]).includes(homeCountry);
        if (userMatches && updatedAcademy.length < reserveCapacity && Math.random() < 0.25) {
            updatedAcademy.push(reborn);
            continue;
        }
        const candidates = processedTeams.filter(
            t => t.id !== currentState.team.id && t.squad.length < MAX_FIRST_TEAM_SIZE && getClubCountryCode(t) === nat
        );
        const fallbackCandidates = candidates.length > 0
            ? candidates
            : processedTeams.filter(t => t.id !== currentState.team.id && t.squad.length < MAX_FIRST_TEAM_SIZE);
        if (fallbackCandidates.length > 0) {
            fallbackCandidates.sort((a, b) => a.squad.length - b.squad.length);
            fallbackCandidates[0].squad.push(reborn);
        }
    }

    const youthCoach = currentState.team.clubStaff?.youthCoach || updatedPlayerTeam.clubStaff?.youthCoach;
    const globalScoutDirector = currentState.team.clubStaff?.globalScoutDirector || updatedPlayerTeam.clubStaff?.globalScoutDirector;
    const youthBonus = youthCoach ? Math.max(0, Math.min(12, Math.round(((youthCoach.power - 50) / 50) * 10))) : 0;
    const globalScoutBonus = getGlobalScoutDirectorEffect(globalScoutDirector).youthDiscoveryBonus;
    const youthInvestment = currentState.finances?.clubDirectives?.youthInvestment;
    const directiveBonus = youthInvestment === 'high' ? 6 : youthInvestment === 'medium' ? 3 : 0;
    const styleYouthBonus = getPresidentialStyleModifiers(currentState.playerProfile?.style).youthBonus;
    const totalYouthBonus = youthBonus + globalScoutBonus + directiveBonus + styleYouthBonus;
    const desiredProspects = (youthInvestment === 'high' && academyLevel >= 8) ? 3 : (youthInvestment === 'high' || academyLevel >= 6) ? 2 : 1;

    if (updatedPlayerTeam.squad.length >= MAX_FIRST_TEAM_SIZE && updatedAcademy.length >= reserveCapacity) {
        youthBlockedByFullRoster = true;
    } else {
        for (let i = 0; i < desiredProspects; i++) {
            if (updatedAcademy.length >= reserveCapacity) break;
            updatedAcademy.push(
                generateYouthPlayer(
                    updatedPlayerTeam.tier,
                    totalYouthBonus,
                    homeCountry,
                    updatedPlayerTeam.leagueId,
                    academyLevel,
                    currentState.academyFocus || 'BALANCED'
                )
            );
        }
    }

    // 2.1 - 2.3 Resolve remaining league fixtures, settle all cups, and award official trophies
    const { workingLeagueTables, workingCups, trophiesToAward } = finalizeTablesAndCups({
        currentState,
        processedTeams,
        currentSeason,
    });

    // 2.4 Process global individual awards & stats reset
    const {
        ballonDorWinner,
        ballonDorTeamName,
        ballonDorGoals,
        ballonDorAssists,
        goldenBootWinner,
        goldenBootTeamName,
        maxGoals,
        userTopScorer,
        userBestPlayer,
    } = processEndOfSeasonAwardsAndReset({
        processedTeams,
        userTeamId: currentState.team.id,
        leagueTables: workingLeagueTables,
        cups: workingCups,
    });

    const updatedPlayerTeamWithTrophies = processedTeams.find(t => t.id === currentState.team.id)!;

    // 3. Evolve dynamic club tiers first, then process Promotion / Relegation
    // so newly promoted clubs always start their first top-flight season as 'Lower'
    const { updatedTeams: teamsAfterTierEvo, tierChanges } = evolveDynamicClubTiers(processedTeams, {
        seasonHistory: currentState.seasonHistory,
        leagueTables: workingLeagueTables,
        cups: workingCups,
        userTeamId: currentState.team.id,
        userTreasuryBalance: currentState.finances?.balance,
    });
    const teamsAfterProRelRaw = handlePromotionRelegation(teamsAfterTierEvo, workingLeagueTables, workingCups);
    const teamsAfterProRel = applyAiClubsEconomicCycle({
        teams: teamsAfterProRelRaw,
        userTeamId: currentState.team.id,
        leagueTables: workingLeagueTables,
        workingCups,
    });
    const evolvedUserTeam = teamsAfterProRel.find(t => t.id === currentState.team.id);
    if (evolvedUserTeam && evolvedUserTeam.tier !== updatedPlayerTeamWithTrophies.tier) {
        updatedPlayerTeamWithTrophies.tier = evolvedUserTeam.tier;
    }
    if ((currentState.finances?.balance || 0) > (updatedPlayerTeamWithTrophies.budget || 0)) {
        updatedPlayerTeamWithTrophies.budget = Math.round(currentState.finances.balance);
    }
    const userLeagueId = currentState.team.leagueId;
    const {
        allMovementNews,
        promotionRelegationMap,
        promotedTeamNames,
        relegatedTeamNames,
    } = collectPromotionRelegationSummary({
        processedTeams,
        workingLeagueTables,
        workingCups,
        userLeagueId,
    });

    // 4. Generate next season schedule and reset league tables
    const argTeams = teamsAfterProRel.filter(t => t.leagueId === LeagueId.LIGA_ARGENTINA);
    sortArgentineZones(argTeams);
    const newSeasonSchedule = generateSeasonSchedule(teamsAfterProRel, newSeasonYear);

    const newLeagueTables: Record<LeagueId, LeagueTableRow[]> = {} as Record<LeagueId, LeagueTableRow[]>;
    Object.values(LeagueId).forEach(lid => {
        const teams = teamsAfterProRel.filter(t => t.leagueId === lid);
        const initialTable = createInitialLeagueTable(teams);
        if (lid === LeagueId.LIGA_ARGENTINA) {
            const prevArgTable = workingLeagueTables[LeagueId.LIGA_ARGENTINA] || [];
            initialTable.forEach(row => {
                const prevRow = prevArgTable.find(r => r.teamId === row.teamId);
                if (prevRow) {
                    let playedTotal = (prevRow.playedTotal || 0) + prevRow.played;
                    let pointsTotal = (prevRow.pointsTotal || 0) + prevRow.points;
                    if (playedTotal > 96) {
                        const factor = 96 / playedTotal;
                        playedTotal = 96;
                        pointsTotal = Math.round(pointsTotal * factor);
                    }
                    row.playedTotal = playedTotal;
                    row.pointsTotal = pointsTotal;
                    row.promedio = playedTotal > 0 ? Number((pointsTotal / playedTotal).toFixed(3)) : 0;
                } else {
                    row.playedTotal = 0;
                    row.pointsTotal = 0;
                    row.promedio = 0;
                }
            });
        }
        newLeagueTables[lid] = initialTable;
    });

    // 5. Advance 4-year CWC Ranking Cycle & build new season competitions
    const updatedCwcCycle = advanceCwcCycleAtSeasonEnd(
        currentState.cwcCycle,
        workingCups,
        workingLeagueTables,
        teamsAfterProRel,
        currentSeason
    );

    const { cups: newSeasonCups, competitionFixtures } = buildSeasonCompetitions({
        allTeams: teamsAfterProRel,
        playerTeamId: currentState.team?.id,
        leagueTables: workingLeagueTables,
        previousCups: workingCups,
        completedSeason: currentSeason,
        season: newSeasonYear,
        cwcCycle: updatedCwcCycle
    });

    const fullSchedule = [...newSeasonSchedule, ...competitionFixtures];

    // 6. Fan approval, Board confidence, Continental stage & Electoral promises
    const playerLeagueTable = (!isGuestConfederationLeagueId(updatedPlayerTeam.leagueId) ? workingLeagueTables[updatedPlayerTeam.leagueId] : []) || [];
    const playerPosition = playerLeagueTable.findIndex(row => row.teamId === updatedPlayerTeam.id) + 1 || 10;

    const postProRelTeam = teamsAfterProRel.find(t => t.id === currentState.team.id);
    const nextLeagueId = postProRelTeam?.leagueId;
    const wasPromoted = Boolean(nextLeagueId && nextLeagueId !== userLeagueId && PROMOTION_RELEGATION_PAIRS.some(([d1, d2]) => userLeagueId === d2 && nextLeagueId === d1));
    const wasRelegated = Boolean(nextLeagueId && nextLeagueId !== userLeagueId && PROMOTION_RELEGATION_PAIRS.some(([d1, d2]) => userLeagueId === d1 && nextLeagueId === d2));
    const isSecondDivision = (PROMOTION_RELEGATION_PAIRS.map(p => p[1]) as string[]).includes(userLeagueId);

    const baseMembership = currentState.membership || generateClubMembership(updatedPlayerTeamWithTrophies, currentState.stadium);
    const politicalImpact = evaluateSeasonPoliticalAndContinentalImpact({
        team: updatedPlayerTeamWithTrophies,
        preProRelLeagueId: userLeagueId,
        workingCups,
        newSeasonCups,
        leagueTable: playerLeagueTable,
        playerPosition,
        wasPromoted,
        wasRelegated,
        seasonHistory: currentState.seasonHistory,
        membership: baseMembership,
    });

    let approvalDelta = politicalImpact.fanApprovalDelta;
    const boardConfidenceDelta = politicalImpact.boardConfidenceDelta;

    const qualifiedContinental = Boolean(
        newSeasonCups.championsLeague?.swissTable?.some(r => r.teamId === updatedPlayerTeam.id) ||
        newSeasonCups.europaLeague?.swissTable?.some(r => r.teamId === updatedPlayerTeam.id) ||
        newSeasonCups.copaLibertadores?.groups?.some(g => g.teams.includes(updatedPlayerTeam.id)) ||
        newSeasonCups.copaSudamericana?.groups?.some(g => g.teams.includes(updatedPlayerTeam.id))
    );

    const {
        updatedPromises,
        promisesDelta,
        newlyFulfilledPromisesCount,
        promiseNewsBody,
    } = settleElectoralPromises({
        promises: currentState.electoralPromises,
        cups: currentState.cups,
        workingCups,
        stadium: currentState.stadium,
        updatedPlayerTeam: updatedPlayerTeamWithTrophies,
        playerPosition,
        currentSeason,
        wasPromoted,
        qualifiedContinental,
        balance: currentState.finances?.balance ?? 0,
        activeLoansCount: (currentState.finances?.activeLoans || []).length,
    });
    approvalDelta += promisesDelta;

    const prizeMoney = calculatePrizeMoney(currentState.team.leagueId, playerPosition);
    const wonAnyCup = Object.values(workingCups || {}).some(c => getCupWinnerId(c as CupCompetition) === currentState.team.id);
    const reachedDomesticCupLateStage = [
        workingCups.faCup, workingCups.carabaoCup, workingCups.copaDelRey,
        workingCups.dfbPokal, workingCups.coppaItalia, workingCups.copaArgentina, workingCups.copaMx
    ].some(c => c?.rounds?.slice(-2).some(r =>
        r.fixtures?.some(f => f.homeTeamId === currentState.team.id || f.awayTeamId === currentState.team.id)
    ));
    const squadAvgAge = updatedPlayerTeamWithTrophies.squad.length > 0
        ? updatedPlayerTeamWithTrophies.squad.reduce((sum, p) => sum + (p.age || 25), 0) / updatedPlayerTeamWithTrophies.squad.length
        : 25;

    const sponsorSettlement = evaluateSponsorshipClauses(
        currentState.sponsors,
        {
            playerPosition,
            totalTeamsInLeague: playerLeagueTable.length || 20,
            isSecondDivision,
            wasPromoted,
            wasRelegated,
            qualifiedContinental,
            wonAnyCup,
            reachedDomesticCupLateStage,
            endBalanceBeforeClauses: currentState.finances.balance + prizeMoney,
            squadAvgAge,
            fanApprovalRating: currentState.fanApproval?.rating ?? 60,
            stadiumFacilityLevel: currentState.stadium?.facilityLevel ?? 1
        },
        formatCurrency
    );

    const totalEndSeasonIncome = prizeMoney + sponsorSettlement.netAdjustment;
    const newBalance = currentState.finances.balance + totalEndSeasonIncome;
    const bonusMessages = [...sponsorSettlement.bonusMessages, ...sponsorSettlement.penaltyMessages];

    // 7. Update Club Membership (Socios)
    let updatedMembership = politicalImpact.membership;
    let seasonMembershipDelta = politicalImpact.membershipDelta;
    const seasonMembershipNotes: string[] = [...politicalImpact.membershipNotes];

    const userSeasonTrophies = trophiesToAward.filter(t => t.teamId === updatedPlayerTeam.id);
    for (const tr of userSeasonTrophies) {
        const isContinentalMajor = tr.name === 'UEFA Champions League' || tr.name === 'Copa Libertadores';
        const evType = isContinentalMajor ? 'CONTINENTAL_WIN' : tr.type === 'league' ? 'LEAGUE_WIN' : 'CUP_WIN';
        const res = applyMembershipEventBoost(updatedMembership, evType, tr.name);
        updatedMembership = res.updatedMembership;
        seasonMembershipDelta += res.delta;
        if (res.delta !== 0) seasonMembershipNotes.push(`${tr.name}: +${res.delta.toLocaleString()} socios`);
    }

    if (wasPromoted) {
        const res = applyMembershipEventBoost(updatedMembership, 'PROMOTION');
        updatedMembership = res.updatedMembership;
        seasonMembershipDelta += res.delta;
        if (res.delta !== 0) seasonMembershipNotes.push(`Ascenso: +${res.delta.toLocaleString()} socios`);
    } else if (wasRelegated) {
        const res = applyMembershipEventBoost(updatedMembership, 'RELEGATION');
        updatedMembership = res.updatedMembership;
        seasonMembershipDelta += res.delta;
        if (res.delta !== 0) seasonMembershipNotes.push(`Descenso: ${res.delta.toLocaleString()} socios`);
    }
    if (seasonMembershipDelta !== 0) {
        updatedMembership = {
            ...updatedMembership,
            lastWeeklyDelta: seasonMembershipDelta,
            lastDeltaReason: seasonMembershipNotes.join(' · ')
        };
    }

    // 8. News, Cinematics & Season History
    const isCwcSeason = isClubWorldCupSeason(newSeasonYear);
    const cwcHost = getCwcHostConfig(newSeasonYear);

    const trimmedNewsFeed = buildSeasonNewsItems({
        currentState,
        processedTeams,
        updatedPlayerTeam,
        promotionRelegationMap,
        allMovementNews,
        trophiesToAward,
        ballonDorWinner,
        ballonDorTeamName,
        ballonDorGoals,
        ballonDorAssists,
        goldenBootWinner,
        goldenBootTeamName,
        maxGoals,
        retiredLegends,
        notableTransfers,
        promiseNewsBody,
        promisesDelta,
        newSeasonYear,
        currentSeason,
        newDate,
        newSeasonCups,
        prizeMoney,
        playerPosition,
        bonusMessages,
        totalEndSeasonIncome,
        seasonMembershipNotes,
        activeMembers: updatedMembership.activeMembers,
        youthBlockedByFullRoster,
        expiredUserPlayers,
        expiringNextYearUserPlayers,
        formatDateFn: formatDate,
        formatCurrencyFn: formatCurrency,
        isCwcSeason,
        cwcHostCountryName: cwcHost.countryName,
        maxFirstTeamSize: MAX_FIRST_TEAM_SIZE,
        maxReserveSize: reserveCapacity,
    });

    const newCinematicQueue = appendSeasonDrawCinematics({
        baseQueue: currentState.cinematicQueue || [],
        allTeams: currentState.allTeams,
        teamsAfterProRel,
        newSeasonCups,
        updatedPlayerTeam,
        newSeasonYear,
        currentSeason,
        playerPosition,
        promotedTeamNames,
        relegatedTeamNames,
        newBalance,
    });

    const { updatedSeasonHistory, updatedWorldTransferRecords } = buildSeasonHistoryAndTransfers({
        currentState,
        processedTeams,
        workingLeagueTables,
        workingCups,
        notableTransfers,
        retiredLegends,
        currentSeason,
        playerPosition,
        promotedTeamNames,
        relegatedTeamNames,
        promotionRelegationMap,
        newBalance,
        endMembers: updatedMembership.activeMembers,
        updatedPlayerTeamWithTrophies,
        promisesFulfilledCount: updatedPromises.filter(p => p.fulfilled).length,
        promisesTotal: updatedPromises.length,
        ballonDorWinner,
        ballonDorTeamName,
        goldenBootWinner,
        goldenBootTeamName,
        maxGoals,
        userTopScorer,
        userBestPlayer,
    });

    const { updatedAchievements } = evaluateAchievements({
        ...currentState,
        team: updatedPlayerTeamWithTrophies,
        finances: { ...currentState.finances, balance: newBalance },
        seasonHistory: updatedSeasonHistory
    });

    const trophyXpGain = userSeasonTrophies.reduce(
        (sum, t) => sum + getTrophyXpReward(t.name, t.type),
        0
    );
    const seasonXpGain = 10 + trophyXpGain + (newlyFulfilledPromisesCount * 8);
    const updatedProfileWithXp = currentState.playerProfile
        ? awardPresidentXp(currentState.playerProfile, seasonXpGain, currentState.gameMode)
        : undefined;

    const userTierChange = tierChanges.find(tc => tc.isUserClub);
    const prestigeNewsItems = [
        ...politicalImpact.headlineNotes.map((note, idx) => ({
            id: `continental_impact_${newSeasonYear}_${idx}`,
            headline: politicalImpact.firstTimeContinentalName
                ? `¡HITO HISTÓRICO! ${updatedPlayerTeamWithTrophies.name} a la ${politicalImpact.firstTimeContinentalName}`
                : `Balance Continental: ${updatedPlayerTeamWithTrophies.name}`,
            body: note,
            date: formatDate(newDate),
            type: (politicalImpact.firstTimeContinentalName ? 'achievement' : 'institutional') as 'achievement' | 'institutional',
            sourceName: 'Análisis Institucional',
        })),
        ...(userTierChange ? [{
            id: `tier_change_${newSeasonYear}_${userTierChange.teamId}`,
            headline: userTierChange.newTier === 'Top'
                ? `Nueva Potencia: ${userTierChange.teamName} asciende a la élite`
                : `Cambio de Estatus Institucional: ${userTierChange.teamName}`,
            body: `Por su palmarés acumulado, campaña reciente y respaldo económico, ${userTierChange.teamName} pasó de categoría ${userTierChange.oldTier} a ${userTierChange.newTier} (Índice de Prestigio: ${userTierChange.prestigeScore}/100).`,
            date: formatDate(newDate),
            type: 'institutional' as const,
            sourceName: 'Ranking Mundial de Clubes',
        }] : []),
    ];

    const staffSeasonResult = advanceStaffContractsForNewSeason(
        updatedPlayerTeamWithTrophies.coach,
        currentState.clubStaff || updatedPlayerTeamWithTrophies.clubStaff,
        currentState.scouts || []
    );
    const updatedPlayerTeamFinal = {
        ...updatedPlayerTeamWithTrophies,
        coach: staffSeasonResult.nextCoach,
        clubStaff: staffSeasonResult.nextClubStaff,
    };

    const staffRenewalNews = staffSeasonResult.expiringNames.length > 0
        ? [{
            id: `staff_contract_alert_${newSeasonYear}`,
            headline: 'Contratos del Cuerpo Técnico por Vencer',
            body: `Revisá las renovaciones pendientes en Personal: ${staffSeasonResult.expiringNames.join(', ')}.`,
            date: formatDate(newDate),
            type: 'institutional' as const,
            sourceName: 'Recursos Humanos',
        }]
        : [];

    const contract = currentState.presidentialContract;
    const wonAnyOfficialTrophy = userSeasonTrophies.length > 0;
    let contractBalanceDelta = 0;
    let contractWealthDelta = 0;
    let contractApprovalDelta = 0;
    let contractBoardDelta = 0;
    const contractNews: Array<{
        id: string;
        headline: string;
        body: string;
        date: string;
        type: 'achievement' | 'institutional';
        sourceName: string;
    }> = [];

    if (contract?.regime === 'HIGH_BONUS') {
        if (wonAnyOfficialTrophy && contract.titleBonus > 0) {
            contractBalanceDelta = -contract.titleBonus;
            contractWealthDelta = contract.titleBonus;
            contractNews.push({
                id: `pres_title_bonus_${newSeasonYear}`,
                headline: `Bono Presidencial por Título (+${formatCurrency(contract.titleBonus)})`,
                body: `Por tu contrato Alto + Bono, la tesorería liquidó ${formatCurrency(contract.titleBonus)} a tu patrimonio personal tras consagrarte campeón.`,
                date: formatDate(newDate),
                type: 'achievement' as const,
                sourceName: 'Contrato Presidencial',
            });
        } else if (!wonAnyOfficialTrophy && (updatedPlayerTeam.tier === 'Top' || updatedPlayerTeam.tier === 'Mid')) {
            contractApprovalDelta = -4;
            contractBoardDelta = -4;
            contractNews.push({
                id: `pres_no_trophy_${newSeasonYear}`,
                headline: 'Presión por Contrato Alto sin Títulos',
                body: `Los socios cuestionan percibir un sueldo ejecutivo alto sin haber conquistado trofeos en la temporada (-4% respaldo y Junta).`,
                date: formatDate(newDate),
                type: 'institutional' as const,
                sourceName: 'Asamblea de Socios',
            });
        }
    }

    const adjustedSeasonBalance = newBalance + contractBalanceDelta;
    const finalNewsFeed = [...contractNews, ...staffRenewalNews, ...prestigeNewsItems, ...trimmedNewsFeed].slice(0, 20);

    const newRating = Math.max(0, Math.min(100, currentState.fanApproval.rating + approvalDelta + contractApprovalDelta));
    const newBoardConfidence = Math.max(0, Math.min(100, (currentState.boardConfidence ?? 70) + boardConfidenceDelta + contractBoardDelta));
    const trend: 'rising' | 'stable' | 'falling' =
        approvalDelta > 5 ? 'rising' : approvalDelta < -5 ? 'falling' : 'stable';

    return {
        ...currentState,
        playerProfile: updatedProfileWithXp || currentState.playerProfile,
        personalWealth: (currentState.personalWealth ?? INITIAL_PERSONAL_WEALTH) + contractWealthDelta,
        team: updatedPlayerTeamFinal,
        clubStaff: staffSeasonResult.nextClubStaff,
        scouts: staffSeasonResult.nextScouts,
        allTeams: teamsAfterProRel,
        youthAcademy: updatedAcademy,
        freeAgents: updatedFreeAgents,
        incomingOffers: [],
        negotiationLockouts: {},
        season: newSeasonYear,
        currentDate: newDate,
        currentWeek: 0,
        currentTurn: 'weekend',
        schedule: fullSchedule,
        leagueTables: newLeagueTables,
        newsFeed: finalNewsFeed,
        electoralPromises: updatedPromises,
        mandate: {
            ...currentState.mandate,
            currentYear: currentState.mandate.currentYear >= 4
                ? currentState.mandate.currentYear
                : currentState.mandate.currentYear + 1,
            isElectionYear: currentState.mandate.currentYear + 1 > 4,
            nextElectionSeason: currentState.mandate.currentYear + 1 > 4
                ? newSeasonYear
                : currentState.mandate.nextElectionSeason
        },
        boardConfidence: newBoardConfidence,
        fanApproval: {
            ...currentState.fanApproval,
            rating: newRating,
            trend
        },
        cups: newSeasonCups,
        stadium: currentState.stadium,
        membership: updatedMembership,
        finances: (() => {
            const isSouthAm = isSouthAmericanClubLeague(userLeagueId);
            const isNorthAm = isNorthAmericanClubLeague(userLeagueId);
            const { updatedTeam: inflatedUserTeam } = applyDynastyWageInflation(updatedPlayerTeamWithTrophies, newBalance, userLeagueId);
            updatedPlayerTeamWithTrophies.squad = inflatedUserTeam.squad;

            const safetyReserve = computeBudgetSafetyReserve(updatedPlayerTeamWithTrophies);
            const injectableCash = Math.max(0, adjustedSeasonBalance - safetyReserve);
            const baseCap = isSouthAm
                ? (updatedPlayerTeam.tier === 'Top' ? 18_000_000 : updatedPlayerTeam.tier === 'Mid' ? 7_000_000 : 3_000_000)
                : isNorthAm
                    ? (updatedPlayerTeam.tier === 'Top' ? 28_000_000 : updatedPlayerTeam.tier === 'Mid' ? 12_000_000 : 5_000_000)
                    : (updatedPlayerTeam.tier === 'Top' ? 120_000_000 : updatedPlayerTeam.tier === 'Mid' ? 40_000_000 : 14_000_000);

            const cashShare = isSouthAm ? 0.45 : 0.55;
            const boardTransferBudget = Math.max(
                Math.min(baseCap, Math.max(500_000, adjustedSeasonBalance)),
                Math.round(injectableCash * cashShare)
            );

            const baseWageBudget = computeInitialWageBudget(updatedPlayerTeamWithTrophies, userLeagueId);
            const cashWeeklySupport = Math.floor((injectableCash * 0.16) / 52);
            const nextWageBudget = Math.max(baseWageBudget, baseWageBudget + cashWeeklySupport);

            const nextClubValue = computeClubNetWorth({
                balance: adjustedSeasonBalance,
                team: updatedPlayerTeamWithTrophies,
                stadium: currentState.stadium,
                activeLoans: currentState.finances.activeLoans || [],
            });

            return {
                ...currentState.finances,
                balance: adjustedSeasonBalance,
                clubValue: nextClubValue,
                transferBudget: boardTransferBudget,
                wageBudget: nextWageBudget,
                activeEventEffects: undefined
            };
        })(),
        availableSponsors: (() => {
            const prestigeScore = getLiveClubPrestigeScore({
                team: updatedPlayerTeamWithTrophies,
                seasonHistory: updatedSeasonHistory,
                leagueTables: newLeagueTables,
            });
            const qualifiedIntl = Boolean(politicalImpact.continentalCampaign);
            const tableLen = playerLeagueTable.length || 20;
            const sportingAppealFactor = wasRelegated
                ? 0.62
                : !qualifiedIntl && playerPosition > Math.ceil(tableLen * 0.55)
                    ? 0.76
                    : (qualifiedIntl && playerPosition <= 4)
                        ? 1.08
                        : 1.0;
            return generateSponsorMarket(updatedPlayerTeam.tier, userLeagueId, prestigeScore, sportingAppealFactor);
        })(),
        lastSponsorMarketRefreshWeek: undefined,
        availableCoaches: generateCoachMarket(5, userLeagueId, updatedPlayerTeam.tier),
        availableStaff: generateStaffMarket(updatedPlayerTeam.tier, userLeagueId),
        availableScouts: generateScoutMarket(updatedPlayerTeam.tier, userLeagueId),
        coachReport: undefined,
        lastStaffMarketRefreshWeek: undefined,
        cinematicQueue: newCinematicQueue,
        achievements: updatedAchievements,
        seasonHistory: updatedSeasonHistory,
        worldTransferRecords: updatedWorldTransferRecords,
        cwcCycle: updatedCwcCycle,
        careerReputation: evolveCareerReputationForSeason({
            currentRep: currentState.careerReputation ?? getInitialCareerReputation(currentState.team),
            wonLeague: playerPosition === 1,
            wonCup: wonAnyCup,
            wonContinental: Boolean(
                politicalImpact.continentalCampaign?.stage === 'CHAMPION' &&
                politicalImpact.continentalCampaign.isMajorContinental
            ),
            wasPromoted,
            wasRelegated,
            fulfilledPromisesCount: newlyFulfilledPromisesCount,
            netBalancePositive: (currentState.finances?.balance ?? 0) >= 0,
        }),
    };
}
