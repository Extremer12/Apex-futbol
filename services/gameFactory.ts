/**
 * Game Factory Service
 * Handles the initialization of a new game state
 */

import { GameState, Team, Player, PlayerProfile, NewsItem, LeagueId, ElectoralPromise, Match } from '../types';
import { TEAMS } from '../constants';
import { generateRandomCoach, generateCoachMarket } from './coaching';
import { generateYouthPlayer, generateSeasonSchedule, createInitialLeagueTable, sortArgentineZones, isSecondDivisionLeague } from './simulation';
import { buildSeasonCompetitions } from './competitionFactory';
import { getBaseWeeklyIncome, generateStadium, generateSponsor, generateSponsorMarket, isCalendarYearSeasonLeague, computeInitialWageBudget, evaluateClubFfpSnapshot, computeInitialClubFacilities } from './economy';
import { generateClubMembership, calculateMembershipRevenue } from './membership';
import { formatDate } from '../utils';
import { getInitialAchievements } from './achievementService';
import { calculateFanApproval } from './political';
import { calculateSquadPower } from './squadProgressionService';
import { generateInitialClubStaff, generateStaffMarket, generateScoutMarket } from './staffService';
import { generateInitialFreeAgents } from './freeAgentsService';
import { getRegionalMediaSource } from './newsEngine';
import { ensureSquadNationalities, getClubCountryCode } from './nationalityService';
import { GENERIC_GENERATED_PLAYERS } from '../data/teams/squadHelpers';
import type { ElectionResponse } from './gameLogic';
import { createClubBaselineSnapshot } from './presidentialProgression';
import { getClubHistoricalHonours } from '../data/historicalHonours';
import { createInitialCwcCycleState } from './cwcCycleTracker';
import { calculateIntrinsicPlayerValue } from './marketValuation';
import { getPlayerPotential } from '../utils/playerUtils';
import { getInitialCareerReputation } from './careerReputationEngine';
import { INITIAL_PERSONAL_WEALTH, buildPresidentialContract } from './presidentialContractEngine';

interface InitializeGameParams {
    selectedTeam: Team;
    playerProfile?: PlayerProfile;
    initialPromises?: ElectoralPromise[];
    electionOutcome?: ElectionResponse;
}

/**
 * Creates the initial game state for a new game
 */
export function initializeGame({ selectedTeam, playerProfile, initialPromises, electionOutcome }: InitializeGameParams): GameState {
    const isSouthAmerica = isCalendarYearSeasonLeague(selectedTeam.leagueId);

    const now = isSouthAmerica ? new Date('2026-01-15T12:00:00') : new Date('2026-08-10T12:00:00');

    // Clone teams, assign authentic stadiums, ages, nationalities and coaches
    const allTeamsCopy = TEAMS.map(t => {
        const s = generateStadium(t);
        const clubCountry = getClubCountryCode(t);
        const genericCount = t.squad.filter(p => GENERIC_GENERATED_PLAYERS.has(p)).length;
        const isGenericClub = t.squad.length > 0 && genericCount >= Math.ceil(t.squad.length * 0.5);
        const clonedSquad = t.squad.map(player => {
            const copy = {
                ...player,
                stats: { goals: 0, assists: 0, minutes: 0, appearances: 0, yellowCards: 0, redCards: 0 },
                condition: 100,
                isInjured: false,
                isSuspended: false
            };
            if (GENERIC_GENERATED_PLAYERS.has(player)) {
                GENERIC_GENERATED_PLAYERS.add(copy);
            }
            return copy;
        });
        const preparedSquad = ensureSquadNationalities(
            clonedSquad,
            t.leagueId,
            { isGenericClub, clubCountry, seasonOffset: 0, forceBase2026Age: true }
        );
        // Ensure 2nd-division clubs with only 11-15 bespoke starters have realistic 65-70 OVR bench depth up to 18 players
        if (isSecondDivisionLeague(t.leagueId) && preparedSquad.length < 18) {
            const needed = 18 - preparedSquad.length;
            const hasTwoGk = preparedSquad.filter(p => p.position === 'POR').length >= 2;
            for (let i = 0; i < needed; i++) {
                const sub = generateYouthPlayer('Lower', 0, clubCountry, t.leagueId);
                const subPos: Player['position'] = !hasTwoGk && i === 0
                    ? 'POR'
                    : (['DEF', 'CEN', 'DEL'] as const)[i % 3];
                const benchRating = 65 + (i % 5); // 65-69 OVR realistic 2nd-div depth
                const benchAge = 20 + (i % 7);
                preparedSquad.push({
                    ...sub,
                    position: subPos,
                    rating: benchRating,
                    potential: Math.max(benchRating + 3, Math.min(76, benchRating + 6)),
                    age: benchAge,
                });
            }
        }
        // Normalize market value & potential from day 1 using dual present+future & age depreciation curve
        const valuedSquad = preparedSquad.map(p => {
            const resolvedPot = getPlayerPotential(p);
            const resolvedVal = calculateIntrinsicPlayerValue(
                { ...p, potential: resolvedPot },
                { leagueId: t.leagueId, teamTier: t.tier, contractYears: p.contractYears ?? 3 }
            );
            return {
                ...p,
                potential: resolvedPot,
                value: resolvedVal,
            };
        });
        const teamObj: Team = {
            ...t,
            stadiumName: s.name,
            stadiumCapacity: s.capacity,
            city: s.city,
            squad: valuedSquad,
            coach: t.coach ? { ...t.coach } : generateRandomCoach(t.tier, t.leagueId, clubCountry),
            clubStaff: t.clubStaff ? { ...t.clubStaff } : generateInitialClubStaff(t.tier, t.leagueId, clubCountry),
            facilities: t.facilities ? { ...t.facilities } : computeInitialClubFacilities(t, s.capacity),
        };
        teamObj.squadPower = calculateSquadPower(teamObj);
        return teamObj;
    });

    const playerTeamCopy = allTeamsCopy.find(t => t.id === selectedTeam.id)!;
    const homeCountry = getClubCountryCode(playerTeamCopy);

    // Create initial youth academy / reserve matching club's nation & academy level
    const initAcademyLevel = playerTeamCopy.facilities?.youthAcademy?.level ?? 2;
    const initialYouthAcademy: Player[] = Array.from(
        { length: 4 },
        () => generateYouthPlayer(playerTeamCopy.tier, 0, homeCountry, playerTeamCopy.leagueId, initAcademyLevel)
    );

    // Calculate initial finances & membership
    const totalWages = playerTeamCopy.squad.reduce((sum, player) => sum + player.wage, 0);
    const initialWageBudget = computeInitialWageBudget(playerTeamCopy, selectedTeam.leagueId);
    const initialStadium = generateStadium(playerTeamCopy);
    const initialMembership = generateClubMembership(playerTeamCopy, initialStadium);
    const weeklyIncome = getBaseWeeklyIncome(selectedTeam.leagueId) + calculateMembershipRevenue(initialMembership, 'standard');

    // Generate club-tailored initial news
    const starPlayer = [...playerTeamCopy.squad].sort((a, b) => b.rating - a.rating)[0];

    const presidentName = playerProfile?.name || 'su nuevo presidente';
    const initialNews: NewsItem[] = [
        {
            id: `init-news-1-${Date.now()}`,
            headline: `${playerTeamCopy.name} inicia una nueva era bajo la presidencia de ${presidentName}`,
            subheadline: 'La nueva conducción asume oficialmente el mando deportivo e institucional del club.',
            body: `La afición y la junta directiva de ${playerTeamCopy.name} dan la bienvenida al nuevo proyecto institucional encabezado por ${presidentName}.\n\nSe abre una etapa con máxima exigencia competitiva en la liga y foco en la estabilidad financiera del club.`,
            quote: `"Venimos a trabajar con seriedad, ambición deportiva y respeto por la historia de ${playerTeamCopy.name}."`,
            quoteAuthor: presidentName,
            date: formatDate(now),
            type: 'institutional',
            sourceName: 'Comunicado Oficial',
            isBreaking: true,
            tags: ['Nuevo Mandato', playerTeamCopy.shortName || playerTeamCopy.name],
            teamId: playerTeamCopy.id
        },
        {
            id: `init-news-2-${Date.now()}`,
            headline: `El ${initialStadium.name} se prepara para el estreno oficial`,
            subheadline: `Expectativa alta en las gradas con aforo habilitado para ${initialStadium.capacity.toLocaleString()} espectadores.`,
            body: `El estadio de ${playerTeamCopy.name} ultima los preparativos logísticos y comerciales para recibir a la hinchada en el debut oficial de la temporada.\n\nLa directiva confía en lograr una fuerte recaudación desde las primeras jornadas.`,
            date: formatDate(now),
            type: 'institutional',
            sourceName: getRegionalMediaSource(playerTeamCopy.leagueId, 'standard', 1),
            tags: ['Estadio', 'Taquilla'],
            teamId: playerTeamCopy.id
        },
        {
            id: `init-news-3-${Date.now()}`,
            headline: `${starPlayer ? starPlayer.name : 'La plantilla'} asume el liderazgo futbolístico en ${playerTeamCopy.name}`,
            subheadline: `El referente del plantel (${starPlayer ? `${starPlayer.rating} OVR` : 'titular'}) concentra las miradas antes del debut.`,
            body: `Las expectativas deportivas recaen sobre ${starPlayer ? starPlayer.name : 'las figuras del equipo'} para marcar diferencias desde la fecha inaugural.\n\nEl cuerpo técnico destaca la predisposición del vestuario durante la pretemporada.`,
            date: formatDate(now),
            type: 'achievement',
            sourceName: getRegionalMediaSource(playerTeamCopy.leagueId, 'achievement', 2),
            tags: ['Plantel', 'Figura'],
            teamId: playerTeamCopy.id,
            playerId: starPlayer?.id,
            playerName: starPlayer?.name,
            playerPhoto: starPlayer?.photo
        },
        {
            id: `init-news-4-${Date.now()}`,
            headline: 'La Cantera y el Ojeo afinan el radar de mercado',
            subheadline: 'Juveniles promovidos al radar del primer equipo y seguimiento de oportunidades.',
            body: `Se han incorporado jóvenes promesas a las divisiones inferiores y el departamento de scouting ya monitorea posibles refuerzos estratégicos en caso de abrirse vacantes en el plantel.`,
            date: formatDate(now),
            type: 'transfer',
            sourceName: getRegionalMediaSource(playerTeamCopy.leagueId, 'transfer', 3),
            tags: ['Cantera', 'Scouting'],
            teamId: playerTeamCopy.id
        },
    ];

    // Initial board confidence based on team tier
    const initialConfidence = { 'Top': 65, 'Mid': 75, 'Lower': 80 };

    // Separate teams by league for schedule and initial tables
    const plTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.PREMIER_LEAGUE);
    const chTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.CHAMPIONSHIP);
    const laTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.LA_LIGA);
    const seg2EspTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.SEGUNDA_DIVISION_ESP);
    const gerTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.BUNDESLIGA);
    const zweiteTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.ZWEITE_BUNDESLIGA);
    const itaTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.SERIE_A);
    const serieBItaTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.SERIE_B_ITA);
    const ligue1Teams = allTeamsCopy.filter(t => t.leagueId === LeagueId.LIGUE_1);
    const ligue2Teams = allTeamsCopy.filter(t => t.leagueId === LeagueId.LIGUE_2);
    const ligaArgTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.LIGA_ARGENTINA);
    // Authentic AFA zone lottery: fixed rivalry pairings (e.g. Boca vs River) distributed 50/50 across Zona A and B
    sortArgentineZones(ligaArgTeams);
    const primeraNacTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.PRIMERA_NACIONAL);
    const brasileiraoTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.BRASILEIRAO);
    const serieBBrTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.SERIE_B_BR);
    const paraguayTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.COPA_DE_PRIMERA);
    const paraguayIntermediaTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.DIVISION_INTERMEDIA_PAR);
    const ligaMxTeamsList = allTeamsCopy.filter(t => t.leagueId === LeagueId.LIGA_MX);
    const expansionMxTeamsList = allTeamsCopy.filter(t => t.leagueId === LeagueId.LIGA_EXPANSION_MX);
    const chileanTeamsList = allTeamsCopy.filter(t => t.leagueId === LeagueId.PRIMERA_DIVISION_CHILE);
    const expansionChileTeamsList = allTeamsCopy.filter(t => t.leagueId === LeagueId.PRIMERA_B_CHILE);
    const colombianTeamsList = allTeamsCopy.filter(t => t.leagueId === LeagueId.PRIMERA_A_COLOMBIA);
    const expansionColombianTeamsList = allTeamsCopy.filter(t => t.leagueId === LeagueId.PRIMERA_B_COLOMBIA);
    const primeiraTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.PRIMEIRA_LIGA);
    const ligaPortugal2TeamsList = allTeamsCopy.filter(t => t.leagueId === LeagueId.LIGA_PORTUGAL_2);
    const eredivisieTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.EREDIVISIE);
    const eersteDivisieTeamsList = allTeamsCopy.filter(t => t.leagueId === LeagueId.EERSTEDIVISIE);
    const uruguayTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.LIGA_URUGUAYA);
    const uruguay2Teams = allTeamsCopy.filter(t => t.leagueId === LeagueId.SEGUNDA_DIVISION_URU);
    const ecuadorTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.LIGA_ECUADOR);
    const ecuadorBTeams = allTeamsCopy.filter(t => t.leagueId === LeagueId.SERIE_B_ECU);
    const mlsTeamsList = allTeamsCopy.filter(t => t.leagueId === LeagueId.MLS);

    const initialCwcCycle = createInitialCwcCycleState(allTeamsCopy, 2026);
    const { cups: initialCups, competitionFixtures } = buildSeasonCompetitions({
        allTeams: allTeamsCopy,
        playerTeamId: playerTeamCopy.id,
        season: 2026,
        cwcCycle: initialCwcCycle
    });

    // Full Season Schedule
    const initialSchedule = [
        ...generateSeasonSchedule(allTeamsCopy, 2026),
        ...competitionFixtures
    ];

    // Build initial staff and coach
    const initialStaff = generateInitialClubStaff(playerTeamCopy.tier, playerTeamCopy.leagueId);
    if (!playerTeamCopy.coach) {
        playerTeamCopy.coach = generateRandomCoach(playerTeamCopy.tier, playerTeamCopy.leagueId, homeCountry);
    }
    playerTeamCopy.clubStaff = initialStaff;

    // Build and return the initial game state
    const initialState: GameState = {
        currentTurn: 'weekend',
        team: playerTeamCopy,
        allTeams: allTeamsCopy,
        currentDate: now,
        currentWeek: 0,
        season: 2026,
        newsFeed: initialNews,
        schedule: initialSchedule,
        leagueTables: {
            [LeagueId.PREMIER_LEAGUE]: createInitialLeagueTable(plTeams),
            [LeagueId.CHAMPIONSHIP]: createInitialLeagueTable(chTeams),
            [LeagueId.LA_LIGA]: createInitialLeagueTable(laTeams),
            [LeagueId.SEGUNDA_DIVISION_ESP]: createInitialLeagueTable(seg2EspTeams),
            [LeagueId.BUNDESLIGA]: createInitialLeagueTable(gerTeams),
            [LeagueId.ZWEITE_BUNDESLIGA]: createInitialLeagueTable(zweiteTeams),
            [LeagueId.SERIE_A]: createInitialLeagueTable(itaTeams),
            [LeagueId.SERIE_B_ITA]: createInitialLeagueTable(serieBItaTeams),
            [LeagueId.LIGUE_1]: createInitialLeagueTable(ligue1Teams),
            [LeagueId.LIGUE_2]: createInitialLeagueTable(ligue2Teams),
            [LeagueId.LIGA_ARGENTINA]: createInitialLeagueTable(ligaArgTeams),
            [LeagueId.PRIMERA_NACIONAL]: createInitialLeagueTable(primeraNacTeams),
            [LeagueId.BRASILEIRAO]: createInitialLeagueTable(brasileiraoTeams),
            [LeagueId.SERIE_B_BR]: createInitialLeagueTable(serieBBrTeams),
            [LeagueId.COPA_DE_PRIMERA]: createInitialLeagueTable(paraguayTeams),
            [LeagueId.DIVISION_INTERMEDIA_PAR]: createInitialLeagueTable(paraguayIntermediaTeams),
            [LeagueId.LIGA_MX]: createInitialLeagueTable(ligaMxTeamsList),
            [LeagueId.LIGA_EXPANSION_MX]: createInitialLeagueTable(expansionMxTeamsList),
            [LeagueId.PRIMERA_DIVISION_CHILE]: createInitialLeagueTable(chileanTeamsList),
            [LeagueId.PRIMERA_B_CHILE]: createInitialLeagueTable(expansionChileTeamsList),
            [LeagueId.PRIMERA_A_COLOMBIA]: createInitialLeagueTable(colombianTeamsList),
            [LeagueId.PRIMERA_B_COLOMBIA]: createInitialLeagueTable(expansionColombianTeamsList),
            [LeagueId.PRIMEIRA_LIGA]: createInitialLeagueTable(primeiraTeams),
            [LeagueId.LIGA_PORTUGAL_2]: createInitialLeagueTable(ligaPortugal2TeamsList),
            [LeagueId.EREDIVISIE]: createInitialLeagueTable(eredivisieTeams),
            [LeagueId.EERSTEDIVISIE]: createInitialLeagueTable(eersteDivisieTeamsList),
            [LeagueId.LIGA_URUGUAYA]: createInitialLeagueTable(uruguayTeams),
            [LeagueId.SEGUNDA_DIVISION_URU]: createInitialLeagueTable(uruguay2Teams),
            [LeagueId.LIGA_ECUADOR]: createInitialLeagueTable(ecuadorTeams),
            [LeagueId.SERIE_B_ECU]: createInitialLeagueTable(ecuadorBTeams),
            [LeagueId.MLS]: createInitialLeagueTable(mlsTeamsList),
        },
        finances: {
            balance: selectedTeam.budget,
            transferBudget: Math.min(selectedTeam.budget, selectedTeam.transferBudget),
            wageBudget: initialWageBudget,
            weeklyIncome,
            weeklyWages: totalWages,
            balanceHistory: [selectedTeam.budget],
            ticketPolicy: 'standard',
            membershipPolicy: 'standard'
        },
        boardConfidence: Math.max(25, Math.min(95, initialConfidence[selectedTeam.tier] + (electionOutcome?.boardConfidenceDelta ?? 0))),
        fanApproval: {
            rating: 60,
            trend: 'stable' as const,
            factors: {
                results: 0,
                transfers: 0,
                finances: 0,
                promises: 0
            }
        },
        mandate: {
            startYear: 2026,
            currentYear: 1,
            nextElectionSeason: 2030,
            isElectionYear: false,
            totalMandates: 1
        },
        electoralPromises: initialPromises || [],
        incomingOffers: [],
        youthAcademy: initialYouthAcademy,
        freeAgents: generateInitialFreeAgents(playerTeamCopy.leagueId, playerTeamCopy.tier, 24),
        cups: initialCups,
        availableCoaches: generateCoachMarket(5, playerTeamCopy.leagueId, playerTeamCopy.tier),
        clubStaff: initialStaff,
        availableStaff: generateStaffMarket(playerTeamCopy.tier, playerTeamCopy.leagueId),
        availableScouts: generateScoutMarket(playerTeamCopy.tier, playerTeamCopy.leagueId),
        stadium: initialStadium,
        membership: initialMembership,
        sponsors: [
            generateSponsor('shirt', playerTeamCopy.tier, playerTeamCopy.leagueId),
            generateSponsor('kit', playerTeamCopy.tier, playerTeamCopy.leagueId)
        ],
        availableSponsors: generateSponsorMarket(playerTeamCopy.tier, playerTeamCopy.leagueId),
        scouts: [],
        scoutedPlayerIds: {},
        cinematicQueue: [],  // No international draws in season 1
        preferredCurrency: 'EUR',
        preferredLanguage: 'es',
        gameMode: playerProfile?.gameMode || 'REALISTIC',
        achievements: getInitialAchievements(),
        seasonHistory: [],
        worldTransferRecords: [],
        cwcCycle: initialCwcCycle,
        currentStintBaseline: createClubBaselineSnapshot({
            team: playerTeamCopy,
            stadium: initialStadium,
            balance: selectedTeam.budget,
            debt: 0,
            weeklyWages: totalWages,
            membership: initialMembership,
            startSeason: 2026,
            historicalTitlesBefore: getClubHistoricalHonours(playerTeamCopy.name)?.totalOfficialTitles || 0,
        }),
        playerProfile: playerProfile
            ? {
                ...playerProfile,
                experience: 0,
                careerSnapshots: undefined,
                style: playerProfile.style || electionOutcome?.suggestedStyle,
            }
            : undefined,
        careerReputation: getInitialCareerReputation(playerTeamCopy),
        personalWealth: INITIAL_PERSONAL_WEALTH,
        presidentialContract: buildPresidentialContract(playerTeamCopy, 'STANDARD', 2026),
        careerId: `career_${playerTeamCopy.id}_${Date.now()}`,
    };

    // Calculate initial FFP snapshot & opening treasury ledger
    const initialFfp = evaluateClubFfpSnapshot(initialState, false).ffp;
    initialState.finances = {
        ...initialState.finances,
        ffp: initialFfp,
        ledger: [{
            id: `ledger_init_${Date.now()}`,
            week: 0,
            date: formatDate(now),
            category: 'weekly_close',
            label: `Balance inicial de mandato (${playerTeamCopy.name})`,
            amount: selectedTeam.budget,
            balanceAfter: selectedTeam.budget
        }]
    };

    // Calculate dynamic initial fan approval and apply electoral mandate momentum
    const computedApproval = calculateFanApproval(initialState);
    const electionFanDelta = electionOutcome?.fanApprovalDelta ?? 0;
    initialState.fanApproval = {
        ...computedApproval,
        rating: Math.max(30, Math.min(95, computedApproval.rating + electionFanDelta)),
        trend: electionFanDelta >= 5 ? 'rising' : electionFanDelta <= -3 ? 'falling' : computedApproval.trend,
    };

    return initialState;
}
