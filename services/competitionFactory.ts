import {
    Team,
    Match,
    CupCompetition,
    CupChampion,
    CwcCycleState,
    LeagueId,
    LeagueTableRow,
    GameState
} from '../types';
import { generateCupDraw, generateSwissPhase, determineCupWinner } from './simulation/cupGenerator';
import { computeArgentineInternationalQualification } from './argentinaRegulations';
import { initializeLibertadoresSeason } from './libertadoresEngine';
import { initializeSudamericanaSeason } from './sudamericanaEngine';
import { initializeClubWorldCupSeason, generateRecopaSudamericanaFixtures } from './clubWorldCupEngine';
import { isClubWorldCupSeason, getNextClubWorldCupSeason, getCwcHostConfig } from './cwcCalendar';
import { BESPOKE_COMPETITION_LOGOS } from '../data/competitionLogoCatalog';
import { ResourceFallback } from './resources/ResourceFallback';
import { preventSameTurnTeamCollisions } from './simulation/scheduleCollision';
import { UEFA_EXTRA_TEAMS } from '../data/teams/uefaExtraClubs';
import { SOUTH_AMERICAN_EXTRA_TEAMS } from '../data/teams/southAmericanClubs';

export { preventSameTurnTeamCollisions };

const resolveCompetitionBadge = (id: string, name: string): string =>
    BESPOKE_COMPETITION_LOGOS[id.toUpperCase()] || ResourceFallback.competitionLogo(name);

export interface SeasonCompetitionsParams {
    allTeams: Team[];
    playerTeamId?: number;
    leagueTables?: Record<LeagueId, LeagueTableRow[]>;
    previousCups?: GameState['cups'];
    completedSeason?: number;
    season?: number;
    cwcCycle?: CwcCycleState;
}

export interface SeasonCompetitionsResult {
    cups: GameState['cups'];
    competitionFixtures: Match[];
}

const getTeamCupWinnerId = (cup?: CupCompetition): number | undefined => {
    if (!cup) return undefined;
    if (cup.winnerId) return cup.winnerId;
    if (cup.rounds && cup.rounds.length > 0) {
        const lastRound = cup.rounds[cup.rounds.length - 1];
        if (lastRound.fixtures?.length === 1 && lastRound.fixtures[0].result) {
            return determineCupWinner(lastRound.fixtures[0]) ?? undefined;
        }
    }
    return undefined;
};

const buildArchiveHistory = (
    cup: CupCompetition | undefined,
    completedSeason: number | undefined,
    allTeams: Team[]
): CupChampion[] => {
    const existing = cup?.statistics?.championsHistory || [];
    if (!cup || completedSeason === undefined) return existing;
    const winnerId = getTeamCupWinnerId(cup);
    if (!winnerId || existing.some(c => c.season === completedSeason)) return existing;
    const winnerTeam = allTeams.find(t => t.id === winnerId);
    return [
        { season: completedSeason, winnerId, winnerName: winnerTeam?.name || 'Desconocido' },
        ...existing
    ].slice(0, 10);
};

const selectClubsByTier = (teams: Team[], start: number, count: number): Team[] => {
    const tierWeight: Record<string, number> = { Top: 3, Mid: 2, Lower: 1 };
    return [...teams]
        .sort((a, b) => {
            const diff = (tierWeight[b.tier] || 1) - (tierWeight[a.tier] || 1);
            return diff !== 0 ? diff : (b.budget || 0) - (a.budget || 0);
        })
        .slice(start, start + count);
};

const selectClubsByTable = (
    table: LeagueTableRow[] | undefined,
    allTeams: Team[],
    start: number,
    count: number
): Team[] => {
    if (!table || table.length === 0) return [];
    return [...table]
        .sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference)
        .slice(start, start + count)
        .map(row => allTeams.find(t => t.id === row.teamId))
        .filter(Boolean) as Team[];
};

const SUPER_CUP_IDS = new Set([
    'copa_intercontinental',
    'recopa_sudamericana',
    'uefa_super_cup',
    'trofeo_de_campeones',
    'supercopa_argentina',
    'supercopa_internacional',
    'community_shield',
    'supercopa_espana',
    'dfl_supercup',
    'supercoppa_italiana',
    'trophee_des_champions',
    'supercopa_do_brasil',
    'superliga_colombia',
    'supercopa_chile',
    'supertaca_portugal',
    'johan_cruyff_shield',
    'supercopa_paraguay',
    'supercopa_uruguay',
    'supercopa_ecuador',
    'campeon_de_campeones',
]);

const buildKnockoutCup = (
    id: string,
    name: string,
    fixtures: Match[],
    championsHistory: CupChampion[],
    secondLegFixtures?: Match[]
): CupCompetition => {
    const roundName = SUPER_CUP_IDS.has(id)
        ? (fixtures.length === 2 ? 'Semi-Finals' : 'Final')
        : 'Round 1';
    const rounds =
        fixtures.length > 0
            ? [{ name: roundName, fixtures, ...(secondLegFixtures ? { secondLegFixtures } : {}), completed: false }]
            : [];
    return {
        id,
        name,
        logo: resolveCompetitionBadge(id, name),
        type: 'knockout',
        phase: 'knockout',
        rounds,
        currentRoundIndex: 0,
        statistics: { topScorers: [], championsHistory }
    };
};

/**
 * Generates all domestic cups, continental competitions, Recopa, Intercontinental,
 * and Club World Cup fixtures on a strictly collision-free 40-week midweek grid.
 * Shared by Season 1 (`gameFactory.ts`) and Season 2+ (`seasonManager.ts`).
 */
export function buildSeasonCompetitions(params: SeasonCompetitionsParams): SeasonCompetitionsResult {
    const {
        allTeams,
        playerTeamId,
        leagueTables,
        previousCups,
        completedSeason,
        season = completedSeason !== undefined ? completedSeason + 1 : 2026,
        cwcCycle,
    } = params;

    const byLeague = (lid: LeagueId) => allTeams.filter(t => t.leagueId === lid);

    // 1. Domestic Cups — assigned to non-overlapping odd midweeks avoiding CWC (21..33)
    const englishTeams = [...byLeague(LeagueId.PREMIER_LEAGUE), ...byLeague(LeagueId.CHAMPIONSHIP)];
    const spanishTeams = [...byLeague(LeagueId.LA_LIGA), ...byLeague(LeagueId.SEGUNDA_DIVISION_ESP)];
    const germanTeams = [...byLeague(LeagueId.BUNDESLIGA), ...byLeague(LeagueId.ZWEITE_BUNDESLIGA)];
    const italianTeams = [...byLeague(LeagueId.SERIE_A), ...byLeague(LeagueId.SERIE_B_ITA)];
    const frenchTeams = [...byLeague(LeagueId.LIGUE_1), ...byLeague(LeagueId.LIGUE_2)];
    const brazilianTeams = [...byLeague(LeagueId.BRASILEIRAO), ...byLeague(LeagueId.SERIE_B_BR)];
    const colombianTeams = [...byLeague(LeagueId.PRIMERA_A_COLOMBIA), ...byLeague(LeagueId.PRIMERA_B_COLOMBIA)];
    const chileanTeams = [...byLeague(LeagueId.PRIMERA_DIVISION_CHILE), ...byLeague(LeagueId.PRIMERA_B_CHILE)];
    const portugueseTeams = [...byLeague(LeagueId.PRIMEIRA_LIGA), ...byLeague(LeagueId.LIGA_PORTUGAL_2)];
    const dutchTeams = [...byLeague(LeagueId.EREDIVISIE), ...byLeague(LeagueId.EERSTEDIVISIE)];
    const paraguayanTeams = [...byLeague(LeagueId.COPA_DE_PRIMERA), ...byLeague(LeagueId.DIVISION_INTERMEDIA_PAR)];
    const uruguayanTeams = [...byLeague(LeagueId.LIGA_URUGUAYA), ...byLeague(LeagueId.SEGUNDA_DIVISION_URU)];
    const ecuadorianTeams = [...byLeague(LeagueId.LIGA_ECUADOR), ...byLeague(LeagueId.SERIE_B_ECU)];
    const usaTeams = byLeague(LeagueId.MLS);
    const argentinianTeams = [...byLeague(LeagueId.LIGA_ARGENTINA), ...byLeague(LeagueId.PRIMERA_NACIONAL)];
    const mexicanTeams = [...byLeague(LeagueId.LIGA_MX), ...byLeague(LeagueId.LIGA_EXPANSION_MX)];

    const assignMidweek = (fixtures: Match[], week: number): Match[] =>
        fixtures.map(m => ({ ...m, week, isMidweek: true }));

    const faCupFixtures = assignMidweek(generateCupDraw(englishTeams, 'Round 1', 'FA_Cup', playerTeamId), 5);
    const carabaoCupFixtures = assignMidweek(generateCupDraw(englishTeams, 'Round 1', 'Carabao_Cup', playerTeamId), 3);
    const copaDelReyFixtures = assignMidweek(generateCupDraw(spanishTeams, 'Round 1', 'Copa_del_Rey', playerTeamId), 5);
    const dfbPokalFixtures = assignMidweek(generateCupDraw(germanTeams, 'Round 1', 'DFB_Pokal', playerTeamId), 5);
    const coppaItaliaFixtures = assignMidweek(generateCupDraw(italianTeams, 'Round 1', 'Coppa_Italia', playerTeamId), 5);
    const coupeDeFranceFixtures = assignMidweek(generateCupDraw(frenchTeams, 'Round 1', 'Coupe_de_France', playerTeamId), 5);
    const copaDoBrasilFixtures = assignMidweek(generateCupDraw(brazilianTeams, 'Round 1', 'Copa_do_Brasil', playerTeamId), 5);
    const copaColombiaFixtures = assignMidweek(generateCupDraw(colombianTeams, 'Round 1', 'Copa_Colombia', playerTeamId), 5);
    const copaChileFixtures = assignMidweek(generateCupDraw(chileanTeams, 'Round 1', 'Copa_Chile', playerTeamId), 5);
    const tacaPortugalFixtures = assignMidweek(generateCupDraw(portugueseTeams, 'Round 1', 'Taca_de_Portugal', playerTeamId), 5);
    const knvbBekerFixtures = assignMidweek(generateCupDraw(dutchTeams, 'Round 1', 'KNVB_Beker', playerTeamId), 5);
    const copaParaguayFixtures = assignMidweek(generateCupDraw(paraguayanTeams, 'Round 1', 'Copa_Paraguay', playerTeamId), 5);
    const copaUruguayFixtures = assignMidweek(generateCupDraw(uruguayanTeams, 'Round 1', 'Copa_Uruguay', playerTeamId), 5);
    const copaEcuadorFixtures = assignMidweek(generateCupDraw(ecuadorianTeams, 'Round 1', 'Copa_Ecuador', playerTeamId), 5);
    const usOpenCupFixtures = assignMidweek(generateCupDraw(usaTeams, 'Round 1', 'US_Open_Cup', playerTeamId), 5);
    const copaArgentinaFixtures = assignMidweek(generateCupDraw(argentinianTeams, 'Round 1', 'Copa_Argentina', playerTeamId), 7);
    const copaMxFixtures = assignMidweek(generateCupDraw(mexicanTeams, 'Round 1', 'Copa_MX', playerTeamId), 3);

    // 2. UEFA Champions League & Europa League (36 teams each, even midweeks W4..W18)
    const selectEuro = (lid: LeagueId, start: number, count: number): Team[] => {
        if (leagueTables) {
            const fromTable = selectClubsByTable(leagueTables[lid], allTeams, start, count);
            if (fromTable.length > 0) return fromTable;
        }
        return selectClubsByTier(byLeague(lid), start, count);
    };

    const UEFA_LEAGUES = new Set<LeagueId>([
        LeagueId.PREMIER_LEAGUE,
        LeagueId.LA_LIGA,
        LeagueId.BUNDESLIGA,
        LeagueId.SERIE_A,
        LeagueId.LIGUE_1,
        LeagueId.PRIMEIRA_LIGA,
        LeagueId.EREDIVISIE,
    ]);
    const prevClWinner = previousCups ? getTeamCupWinnerId(previousCups.championsLeague) : 201;
    const prevElWinner = previousCups ? getTeamCupWinnerId(previousCups.europaLeague) : undefined;
    const prevLibWinner = previousCups ? getTeamCupWinnerId(previousCups.copaLibertadores) : 810;
    const prevSudWinner = previousCups ? getTeamCupWinnerId(previousCups.copaSudamericana) : 703;
    const prevCwcWinner = previousCups ? getTeamCupWinnerId(previousCups.clubWorldCup) : undefined;

    const clMap = new Map<number, Team>();
    if (previousCups) {
        [prevClWinner, prevElWinner].forEach(champId => {
            if (!champId) return;
            const champTeam = allTeams.find(t => t.id === champId);
            if (champTeam && (UEFA_LEAGUES.has(champTeam.leagueId as LeagueId) || champTeam.leagueId === 'UEFA')) {
                clMap.set(champTeam.id, champTeam);
            }
        });
    }
    const uefaExtraPool = UEFA_EXTRA_TEAMS.map(e => allTeams.find(t => t.id === e.id) || e);
    const uefaExtraUcl = uefaExtraPool.filter(t => UEFA_EXTRA_TEAMS.find(e => e.id === t.id)?.uefaCompetition === 'UCL');
    const uefaExtraUel = uefaExtraPool.filter(t => UEFA_EXTRA_TEAMS.find(e => e.id === t.id)?.uefaCompetition === 'UEL');

    [
        ...selectEuro(LeagueId.PREMIER_LEAGUE, 0, 4),
        ...selectEuro(LeagueId.LA_LIGA, 0, 4),
        ...selectEuro(LeagueId.BUNDESLIGA, 0, 4),
        ...selectEuro(LeagueId.SERIE_A, 0, 4),
        ...selectEuro(LeagueId.LIGUE_1, 0, 3),
        ...selectEuro(LeagueId.PRIMEIRA_LIGA, 0, 2),
        ...selectEuro(LeagueId.EREDIVISIE, 0, 2),
        ...uefaExtraUcl,
        ...uefaExtraUel,
        ...selectEuro(LeagueId.PREMIER_LEAGUE, 4, 2),
        ...selectEuro(LeagueId.LA_LIGA, 4, 2),
    ].forEach(t => {
        if (clMap.size < 36) clMap.set(t.id, t);
    });
    const clTeams = Array.from(clMap.values()).slice(0, 36);

    const elMap = new Map<number, Team>();
    if (previousCups) {
        [
            getTeamCupWinnerId(previousCups.faCup),
            getTeamCupWinnerId(previousCups.copaDelRey),
            getTeamCupWinnerId(previousCups.dfbPokal),
            getTeamCupWinnerId(previousCups.coppaItalia),
            getTeamCupWinnerId(previousCups.coupeDeFrance),
            getTeamCupWinnerId(previousCups.tacaPortugal),
            getTeamCupWinnerId(previousCups.knvbBeker),
        ].forEach(cupWinnerId => {
            if (!cupWinnerId || clMap.has(cupWinnerId)) return;
            const cupTeam = allTeams.find(t => t.id === cupWinnerId);
            if (cupTeam) {
                elMap.set(cupTeam.id, cupTeam);
            }
        });
    }
    [
        ...selectEuro(LeagueId.PREMIER_LEAGUE, 4, 3),
        ...selectEuro(LeagueId.LA_LIGA, 4, 3),
        ...selectEuro(LeagueId.BUNDESLIGA, 4, 3),
        ...selectEuro(LeagueId.SERIE_A, 4, 3),
        ...selectEuro(LeagueId.LIGUE_1, 3, 3),
        ...selectEuro(LeagueId.PRIMEIRA_LIGA, 2, 2),
        ...selectEuro(LeagueId.EREDIVISIE, 2, 2),
        ...uefaExtraUel,
        ...uefaExtraUcl,
        ...selectEuro(LeagueId.PREMIER_LEAGUE, 7, 3),
        ...selectEuro(LeagueId.LA_LIGA, 7, 3),
        ...selectEuro(LeagueId.BUNDESLIGA, 7, 3),
        ...selectEuro(LeagueId.SERIE_A, 7, 3),
    ]
        .filter(t => !clMap.has(t.id))
        .forEach(t => {
            if (elMap.size < 36) elMap.set(t.id, t);
        });
    const elTeams = Array.from(elMap.values()).slice(0, 36);

    const clSwiss = generateSwissPhase(clTeams, 'Champions_League', 8);
    const elSwiss = generateSwissPhase(elTeams, 'Europa_League', 8);
    const clFixtures = clSwiss.fixtures.map(m => ({ ...m, week: m.week + 2, isMidweek: true }));
    const elFixtures = elSwiss.fixtures.map(m => ({ ...m, week: m.week + 2, isMidweek: true }));

    // 3. CONMEBOL Libertadores & Sudamericana

    let argLibIds = [701, 702, 703, 706, 707, 715];
    let argSudIds = [704, 708, 709, 711, 714, 721];
    if (leagueTables && previousCups) {
        const argQual = computeArgentineInternationalQualification(
            leagueTables[LeagueId.LIGA_ARGENTINA] || [],
            previousCups
        );
        argLibIds = argQual.libertadores.map(q => q.teamId);
        argSudIds = argQual.sudamericana.map(q => q.teamId);
    }

    const libInit = initializeLibertadoresSeason(
        {
            allTeams,
            leagueTables,
            lastLibertadoresWinnerId: prevLibWinner,
            lastSudamericanaWinnerId: prevSudWinner,
            argentineQualifiedIds: argLibIds,
            copaDoBrasilWinnerId: previousCups ? getTeamCupWinnerId(previousCups.copaDoBrasil) : undefined,
            copaChileWinnerId: previousCups ? getTeamCupWinnerId(previousCups.copaChile) : undefined,
            copaParaguayWinnerId: previousCups ? getTeamCupWinnerId(previousCups.copaParaguay) : undefined,
            copaEcuadorWinnerId: previousCups ? getTeamCupWinnerId(previousCups.copaEcuador) : undefined,
            playerTeamId
        },
        previousCups?.copaLibertadores
    );

    const libBlockedForSudamericana = new Set<number>();
    libInit.cup.groups?.forEach(g => g.teams.forEach(id => libBlockedForSudamericana.add(id)));
    libInit.fixtures.forEach(m => {
        libBlockedForSudamericana.add(m.homeTeamId);
        libBlockedForSudamericana.add(m.awayTeamId);
    });
    // Explicitly exempt Phase 3 losers so those 4 clubs enter Sudamericana Bombo 4 cleanly via libertadoresPhase3Losers
    libInit.phase3Losers.forEach(t => libBlockedForSudamericana.delete(t.id));

    const sudInit = initializeSudamericanaSeason(
        {
            allTeams,
            leagueTables,
            lastSudamericanaWinnerId: prevSudWinner,
            argentineQualifiedIds: argSudIds,
            copaColombiaWinnerId: previousCups ? getTeamCupWinnerId(previousCups.copaColombia) : undefined,
            copaUruguayWinnerId: previousCups ? getTeamCupWinnerId(previousCups.copaUruguay) : undefined,
            libertadoresPhase3Losers: libInit.phase3Losers,
            excludedTeamIds: libBlockedForSudamericana,
            playerTeamId
        },
        previousCups?.copaSudamericana
    );

    // 4. Intercontinental (W2), Recopa (W3/W5) & Club World Cup (W21..W33 odd midweeks)
    const continentalPool = [...allTeams, ...UEFA_EXTRA_TEAMS, ...SOUTH_AMERICAN_EXTRA_TEAMS];
    let intercontinentalFixtures: Match[] = [];
    if (prevLibWinner && prevClWinner) {
        const teamA = continentalPool.find(t => t.id === prevLibWinner);
        const teamB = continentalPool.find(t => t.id === prevClWinner);
        if (teamA && teamB) {
            intercontinentalFixtures = [{
                week: 2,
                homeTeamId: teamA.id,
                awayTeamId: teamB.id,
                competition: 'Copa_Intercontinental',
                isCupMatch: true,
                isMidweek: true
            }];
        }
    }

    const recopaFixtures = generateRecopaSudamericanaFixtures(prevLibWinner, prevSudWinner, continentalPool, 3);

    // 4b. UEFA Super Cup (W1): Campeón Champions vs Campeón Europa League
    const uefaSuperCupFixtures: Match[] = [];
    {
        const clTeam = continentalPool.find(t => t.id === prevClWinner) || clTeams[0];
        const elTeam = (prevElWinner ? continentalPool.find(t => t.id === prevElWinner && t.id !== clTeam?.id) : undefined)
            || elTeams.find(t => t.id !== clTeam?.id);
        if (clTeam && elTeam) {
            uefaSuperCupFixtures.push({
                week: 1,
                homeTeamId: clTeam.id,
                awayTeamId: elTeam.id,
                competition: 'UEFA_Super_Cup',
                isCupMatch: true,
                isMidweek: true
            });
        }
    }

    // 4c. Copas Oficiales Argentinas: Trofeo de Campeones LPF (W1), Supercopa Argentina (W9), Supercopa Internacional (se programa tras Trofeo de Campeones)
    const argFirstDiv = byLeague(LeagueId.LIGA_ARGENTINA);
    const tierScore = (t: Team) => (t.tier === 'Top' ? 3 : t.tier === 'Mid' ? 2 : 1);
    const argAnualOrder = (leagueTables?.[LeagueId.LIGA_ARGENTINA]?.length
        ? leagueTables[LeagueId.LIGA_ARGENTINA].map(r => allTeams.find(t => t.id === r.teamId)).filter(Boolean) as Team[]
        : [...argFirstDiv].sort((a, b) => tierScore(b) - tierScore(a) || (b.budget || 0) - (a.budget || 0)));

    const getRunnerUpId = (cup?: CupCompetition, excludeId?: number): number | undefined => {
        if (!cup?.rounds?.length) return undefined;
        const lastRound = cup.rounds[cup.rounds.length - 1];
        const finalFix = lastRound?.fixtures?.[0];
        if (!finalFix) return undefined;
        const candidate = finalFix.homeTeamId === excludeId ? finalFix.awayTeamId : finalFix.homeTeamId;
        return candidate && candidate !== excludeId ? candidate : undefined;
    };

    const prevAperturaWinner = previousCups ? getTeamCupWinnerId(previousCups.aperturaPlayoffs) : argAnualOrder[0]?.id;
    const prevClausuraWinner = previousCups ? getTeamCupWinnerId(previousCups.clausuraPlayoffs) : argAnualOrder[1]?.id;
    const trofeoTeamA = prevAperturaWinner ? allTeams.find(t => t.id === prevAperturaWinner) : argAnualOrder[0];
    const trofeoOpponentId = (prevClausuraWinner && prevClausuraWinner !== trofeoTeamA?.id)
        ? prevClausuraWinner
        : (getRunnerUpId(previousCups?.clausuraPlayoffs, trofeoTeamA?.id) || argAnualOrder.find(t => t.id !== trofeoTeamA?.id)?.id);
    const trofeoTeamB = trofeoOpponentId ? allTeams.find(t => t.id === trofeoOpponentId) : argAnualOrder[1];

    const trofeoCampeonesFixtures: Match[] = (trofeoTeamA && trofeoTeamB && trofeoTeamA.id !== trofeoTeamB.id)
        ? [{
            week: 1,
            homeTeamId: trofeoTeamA.id,
            awayTeamId: trofeoTeamB.id,
            competition: 'Trofeo_de_Campeones',
            isCupMatch: true,
            isMidweek: true
        }]
        : [];

    const prevLigaArgWinner = previousCups
        ? (getTeamCupWinnerId(previousCups.trofeoCampeones) || getTeamCupWinnerId(previousCups.clausuraPlayoffs) || getTeamCupWinnerId(previousCups.aperturaPlayoffs))
        : argAnualOrder[0]?.id;
    const prevCopaArgWinner = previousCups ? getTeamCupWinnerId(previousCups.copaArgentina) : argAnualOrder[2]?.id;
    const supArgTeamA = prevLigaArgWinner ? allTeams.find(t => t.id === prevLigaArgWinner) : argAnualOrder[0];
    const supArgOppId = (prevCopaArgWinner && prevCopaArgWinner !== supArgTeamA?.id)
        ? prevCopaArgWinner
        : (getRunnerUpId(previousCups?.copaArgentina, supArgTeamA?.id) || argAnualOrder.find(t => t.id !== supArgTeamA?.id)?.id);
    const supArgTeamB = supArgOppId ? allTeams.find(t => t.id === supArgOppId) : argAnualOrder[1];

    const supercopaArgentinaFixtures: Match[] = (supArgTeamA && supArgTeamB && supArgTeamA.id !== supArgTeamB.id)
        ? [{
            week: 9,
            homeTeamId: supArgTeamA.id,
            awayTeamId: supArgTeamB.id,
            competition: 'Supercopa_Argentina',
            isCupMatch: true,
            isMidweek: true
        }]
        : [];

    const anualTop1Id = argAnualOrder[0]?.id;
    const anualTop2Id = argAnualOrder[1]?.id;

    // 4d. Supercopas Oficiales Europa Top 5
    const getOrderedLeagueTeams = (leagueId: LeagueId): Team[] => {
        const divTeams = byLeague(leagueId);
        if (leagueTables?.[leagueId]?.length) {
            const ordered = leagueTables[leagueId]
                .map(r => allTeams.find(t => t.id === r.teamId))
                .filter(Boolean) as Team[];
            if (ordered.length >= 4) return ordered;
        }
        return [...divTeams].sort((a, b) => tierScore(b) - tierScore(a) || (b.budget || 0) - (a.budget || 0));
    };

    const buildSingleSuperCupFixtures = (
        leagueId: LeagueId,
        prevCup: CupCompetition | undefined,
        competition: Match['competition'],
        week: number
    ): Match[] => {
        const ordered = getOrderedLeagueTeams(leagueId);
        const champ = ordered[0];
        if (!champ) return [];
        const prevWinnerId = previousCups ? getTeamCupWinnerId(prevCup) : ordered[1]?.id;
        const oppId = (prevWinnerId && prevWinnerId !== champ.id)
            ? prevWinnerId
            : (getRunnerUpId(prevCup, champ.id) || ordered.find(t => t.id !== champ.id)?.id);
        const opponent = oppId ? allTeams.find(t => t.id === oppId) : ordered[1];
        if (!opponent || opponent.id === champ.id) return [];
        return [{ week, homeTeamId: champ.id, awayTeamId: opponent.id, competition, isCupMatch: true, isMidweek: true }];
    };

    const buildFinalFourSuperCupFixtures = (
        leagueId: LeagueId,
        prevCup: CupCompetition | undefined,
        competition: Match['competition'],
        week: number
    ): Match[] => {
        const ordered = getOrderedLeagueTeams(leagueId);
        const participants: Team[] = [];
        const addUnique = (id?: number) => {
            if (!id || participants.some(t => t.id === id)) return;
            const found = allTeams.find(t => t.id === id);
            if (found) participants.push(found);
        };
        const cupWinnerId = previousCups ? getTeamCupWinnerId(prevCup) : undefined;
        const cupRunnerUpId = previousCups ? getRunnerUpId(prevCup, cupWinnerId) : undefined;
        addUnique(ordered[0]?.id);
        addUnique(ordered[1]?.id);
        addUnique(cupWinnerId);
        addUnique(cupRunnerUpId);
        for (const t of ordered) {
            if (participants.length >= 4) break;
            addUnique(t.id);
        }
        if (participants.length < 4) return [];
        return [
            { week, homeTeamId: participants[0].id, awayTeamId: participants[3].id, competition, isCupMatch: true, isMidweek: true },
            { week, homeTeamId: participants[1].id, awayTeamId: participants[2].id, competition, isCupMatch: true, isMidweek: true },
        ];
    };

    const communityShieldFixtures = buildSingleSuperCupFixtures(LeagueId.PREMIER_LEAGUE, previousCups?.faCup, 'Community_Shield', 1);
    const dflSupercupFixtures = buildSingleSuperCupFixtures(LeagueId.BUNDESLIGA, previousCups?.dfbPokal, 'DFL_Supercup', 1);
    const tropheeDesChampionsFixtures = buildSingleSuperCupFixtures(LeagueId.LIGUE_1, previousCups?.coupeDeFrance, 'Trophee_des_Champions', 1);
    const supercopaEspanaFixtures = buildFinalFourSuperCupFixtures(LeagueId.LA_LIGA, previousCups?.copaDelRey, 'Supercopa_Espana', 17);
    const supercoppaItalianaFixtures = buildFinalFourSuperCupFixtures(LeagueId.SERIE_A, previousCups?.coppaItalia, 'Supercoppa_Italiana', 17);
    const supercopaDoBrasilFixtures = buildSingleSuperCupFixtures(LeagueId.BRASILEIRAO, previousCups?.copaDoBrasil, 'Supercopa_do_Brasil', 1);
    const superligaColombiaFixtures = buildSingleSuperCupFixtures(LeagueId.PRIMERA_A_COLOMBIA, previousCups?.copaColombia, 'Superliga_Colombia', 1);
    const supercopaChileFixtures = buildSingleSuperCupFixtures(LeagueId.PRIMERA_DIVISION_CHILE, previousCups?.copaChile, 'Supercopa_Chile', 1);
    const supertacaPortugalFixtures = buildSingleSuperCupFixtures(LeagueId.PRIMEIRA_LIGA, previousCups?.tacaPortugal, 'Supertaca_Portugal', 1);
    const johanCruyffShieldFixtures = buildSingleSuperCupFixtures(LeagueId.EREDIVISIE, previousCups?.knvbBeker, 'Johan_Cruyff_Shield', 1);
    const supercopaParaguayFixtures = buildSingleSuperCupFixtures(LeagueId.COPA_DE_PRIMERA, previousCups?.copaParaguay, 'Supercopa_Paraguay', 1);
    const supercopaUruguayFixtures = buildSingleSuperCupFixtures(LeagueId.LIGA_URUGUAYA, previousCups?.copaUruguay, 'Supercopa_Uruguay', 1);
    const supercopaEcuadorFixtures = buildSingleSuperCupFixtures(LeagueId.LIGA_ECUADOR, previousCups?.copaEcuador, 'Supercopa_Ecuador', 1);
    const campeonDeCampeonesFixtures = buildSingleSuperCupFixtures(LeagueId.LIGA_MX, previousCups?.copaMx, 'Campeon_de_Campeones', 1);

    const isCwcYear = isClubWorldCupSeason(season);
    const cwcInit = isCwcYear
        ? initializeClubWorldCupSeason(
            {
                allTeams,
                leagueTables,
                cwcCycle,
                season,
                championsLeagueWinnerId: prevClWinner,
                europaLeagueWinnerId: prevElWinner,
                libertadoresWinnerId: prevLibWinner,
                sudamericanaWinnerId: prevSudWinner,
                defendingClubWorldCupWinnerId: prevCwcWinner,
                startWeek: 21
            },
            previousCups?.clubWorldCup
        )
        : null;

    const hist = (cup?: CupCompetition) => buildArchiveHistory(cup, completedSeason, allTeams);

    const cups: GameState['cups'] = {
        faCup: buildKnockoutCup('fa_cup', 'FA Cup', faCupFixtures, hist(previousCups?.faCup)),
        carabaoCup: buildKnockoutCup('carabao_cup', 'Carabao Cup', carabaoCupFixtures, hist(previousCups?.carabaoCup)),
        copaDelRey: buildKnockoutCup('copa_del_rey', 'Copa del Rey', copaDelReyFixtures, hist(previousCups?.copaDelRey)),
        dfbPokal: buildKnockoutCup('dfb_pokal', 'DFB-Pokal', dfbPokalFixtures, hist(previousCups?.dfbPokal)),
        coppaItalia: buildKnockoutCup('coppa_italia', 'Coppa Italia', coppaItaliaFixtures, hist(previousCups?.coppaItalia)),
        coupeDeFrance: buildKnockoutCup('coupe_de_france', 'Coupe de France', coupeDeFranceFixtures, hist(previousCups?.coupeDeFrance)),
        communityShield: buildKnockoutCup('community_shield', 'FA Community Shield', communityShieldFixtures, hist(previousCups?.communityShield)),
        supercopaEspana: buildKnockoutCup('supercopa_espana', 'Supercopa de España', supercopaEspanaFixtures, hist(previousCups?.supercopaEspana)),
        dflSupercup: buildKnockoutCup('dfl_supercup', 'DFL-Supercup', dflSupercupFixtures, hist(previousCups?.dflSupercup)),
        supercoppaItaliana: buildKnockoutCup('supercoppa_italiana', 'Supercoppa Italiana', supercoppaItalianaFixtures, hist(previousCups?.supercoppaItaliana)),
        tropheeDesChampions: buildKnockoutCup('trophee_des_champions', 'Trophée des Champions', tropheeDesChampionsFixtures, hist(previousCups?.tropheeDesChampions)),
        copaDoBrasil: buildKnockoutCup('copa_do_brasil', 'Copa do Brasil', copaDoBrasilFixtures, hist(previousCups?.copaDoBrasil)),
        supercopaDoBrasil: buildKnockoutCup('supercopa_do_brasil', 'Supercopa do Brasil', supercopaDoBrasilFixtures, hist(previousCups?.supercopaDoBrasil)),
        copaColombia: buildKnockoutCup('copa_colombia', 'Copa Colombia', copaColombiaFixtures, hist(previousCups?.copaColombia)),
        superligaColombia: buildKnockoutCup('superliga_colombia', 'Superliga de Colombia', superligaColombiaFixtures, hist(previousCups?.superligaColombia)),
        copaChile: buildKnockoutCup('copa_chile', 'Copa Chile', copaChileFixtures, hist(previousCups?.copaChile)),
        supercopaChile: buildKnockoutCup('supercopa_chile', 'Supercopa de Chile', supercopaChileFixtures, hist(previousCups?.supercopaChile)),
        tacaPortugal: buildKnockoutCup('taca_de_portugal', 'Taça de Portugal', tacaPortugalFixtures, hist(previousCups?.tacaPortugal)),
        supertacaPortugal: buildKnockoutCup('supertaca_portugal', 'Supertaça de Portugal', supertacaPortugalFixtures, hist(previousCups?.supertacaPortugal)),
        knvbBeker: buildKnockoutCup('knvb_beker', 'KNVB Beker', knvbBekerFixtures, hist(previousCups?.knvbBeker)),
        johanCruyffShield: buildKnockoutCup('johan_cruyff_shield', 'Johan Cruyff Shield', johanCruyffShieldFixtures, hist(previousCups?.johanCruyffShield)),
        copaParaguay: buildKnockoutCup('copa_paraguay', 'Copa Paraguay', copaParaguayFixtures, hist(previousCups?.copaParaguay)),
        supercopaParaguay: buildKnockoutCup('supercopa_paraguay', 'Supercopa Paraguay', supercopaParaguayFixtures, hist(previousCups?.supercopaParaguay)),
        copaUruguay: buildKnockoutCup('copa_uruguay', 'Copa AUF Uruguay', copaUruguayFixtures, hist(previousCups?.copaUruguay)),
        supercopaUruguay: buildKnockoutCup('supercopa_uruguay', 'Supercopa Uruguaya', supercopaUruguayFixtures, hist(previousCups?.supercopaUruguay)),
        copaEcuador: buildKnockoutCup('copa_ecuador', 'Copa Ecuador', copaEcuadorFixtures, hist(previousCups?.copaEcuador)),
        supercopaEcuador: buildKnockoutCup('supercopa_ecuador', 'Supercopa Ecuador', supercopaEcuadorFixtures, hist(previousCups?.supercopaEcuador)),
        usOpenCup: buildKnockoutCup('us_open_cup', 'U.S. Open Cup', usOpenCupFixtures, hist(previousCups?.usOpenCup)),
        mlsCupPlayoffs: buildKnockoutCup('mls_cup_playoffs', 'MLS Cup Playoffs', [], hist(previousCups?.mlsCupPlayoffs)),
        liguillaMx: buildKnockoutCup('liguilla_liga_mx', 'Liguilla Liga MX', [], hist(previousCups?.liguillaMx)),
        campeonDeCampeones: buildKnockoutCup('campeon_de_campeones', 'Campeón de Campeones', campeonDeCampeonesFixtures, hist(previousCups?.campeonDeCampeones)),
        championshipPlayoffs: buildKnockoutCup('championship_playoffs', 'Playoffs Championship', [], hist(previousCups?.championshipPlayoffs)),
        segundaEspPlayoffs: buildKnockoutCup('segunda_esp_playoffs', 'Playoffs Segunda División', [], hist(previousCups?.segundaEspPlayoffs)),
        serieBItaPlayoffs: buildKnockoutCup('serie_b_ita_playoffs', 'Playoffs Serie B', [], hist(previousCups?.serieBItaPlayoffs)),
        uruguayPlayoffs: buildKnockoutCup('uruguay_playoffs', 'Playoffs Segunda Uruguay', [], hist(previousCups?.uruguayPlayoffs)),
        bundesligaRelegationPlayoff: buildKnockoutCup('bundesliga_relegation_playoff', 'Promoción Bundesliga', [], hist(previousCups?.bundesligaRelegationPlayoff)),
        eredivisieRelegationPlayoff: buildKnockoutCup('eredivisie_relegation_playoff', 'Promoción Eredivisie', [], hist(previousCups?.eredivisieRelegationPlayoff)),
        primeiraLigaRelegationPlayoff: buildKnockoutCup('primeira_liga_relegation_playoff', 'Promoción Primeira Liga', [], hist(previousCups?.primeiraLigaRelegationPlayoff)),
        copaArgentina: buildKnockoutCup('copa_argentina', 'Copa Argentina', copaArgentinaFixtures, hist(previousCups?.copaArgentina)),
        copaMx: buildKnockoutCup('copa_mx', 'Copa MX', copaMxFixtures, hist(previousCups?.copaMx)),
        aperturaPlayoffs: buildKnockoutCup('apertura_playoffs', 'Playoffs Apertura', [], hist(previousCups?.aperturaPlayoffs)),
        clausuraPlayoffs: buildKnockoutCup('clausura_playoffs', 'Playoffs Clausura', [], hist(previousCups?.clausuraPlayoffs)),
        nacionalPrimerAscenso: buildKnockoutCup('nacional_primer_ascenso', 'Final 1º Ascenso', [], hist(previousCups?.nacionalPrimerAscenso)),
        nacionalReducido: buildKnockoutCup('nacional_reducido', 'Torneo Reducido', [], hist(previousCups?.nacionalReducido)),
        copaLibertadores: {
            ...libInit.cup,
            statistics: { topScorers: [], championsHistory: hist(previousCups?.copaLibertadores) }
        },
        copaSudamericana: {
            ...sudInit.cup,
            statistics: { topScorers: [], championsHistory: hist(previousCups?.copaSudamericana) }
        },
        championsLeague: {
            id: 'champions_league',
            name: 'UEFA Champions League',
            logo: resolveCompetitionBadge('champions_league', 'UEFA Champions League'),
            type: 'swiss',
            phase: 'swiss',
            swissTable: clSwiss.table,
            swissFixtures: clFixtures,
            rounds: [],
            currentRoundIndex: 0,
            statistics: { topScorers: [], championsHistory: hist(previousCups?.championsLeague) }
        },
        europaLeague: {
            id: 'europa_league',
            name: 'UEFA Europa League',
            logo: resolveCompetitionBadge('europa_league', 'UEFA Europa League'),
            type: 'swiss',
            phase: 'swiss',
            swissTable: elSwiss.table,
            swissFixtures: elFixtures,
            rounds: [],
            currentRoundIndex: 0,
            statistics: { topScorers: [], championsHistory: hist(previousCups?.europaLeague) }
        },
        copaIntercontinental: buildKnockoutCup(
            'copa_intercontinental',
            'Copa Intercontinental',
            intercontinentalFixtures,
            hist(previousCups?.copaIntercontinental)
        ),
        recopaSudamericana: buildKnockoutCup(
            'recopa_sudamericana',
            'Recopa Sudamericana',
            recopaFixtures.length === 2 ? [recopaFixtures[0]] : [],
            hist(previousCups?.recopaSudamericana),
            recopaFixtures.length === 2 ? [recopaFixtures[1]] : undefined
        ),
        uefaSuperCup: buildKnockoutCup(
            'uefa_super_cup',
            'UEFA Super Cup',
            uefaSuperCupFixtures,
            hist(previousCups?.uefaSuperCup)
        ),
        trofeoCampeones: buildKnockoutCup(
            'trofeo_de_campeones',
            'Trofeo de Campeones LPF',
            trofeoCampeonesFixtures,
            hist(previousCups?.trofeoCampeones)
        ),
        supercopaArgentina: buildKnockoutCup(
            'supercopa_argentina',
            'Supercopa Argentina',
            supercopaArgentinaFixtures,
            hist(previousCups?.supercopaArgentina)
        ),
        supercopaInternacional: {
            ...buildKnockoutCup(
                'supercopa_internacional',
                'Supercopa Internacional',
                [],
                hist(previousCups?.supercopaInternacional)
            ),
            seededTeamIds: [anualTop1Id, anualTop2Id].filter((id): id is number => Boolean(id)),
        },
        clubWorldCup: cwcInit
            ? {
                ...cwcInit.cup,
                logo: resolveCompetitionBadge('club_world_cup', cwcInit.cup.name),
                statistics: { topScorers: [], championsHistory: hist(previousCups?.clubWorldCup) }
            }
            : {
                id: 'club_world_cup',
                name: 'Mundial de Clubes FIFA',
                logo: resolveCompetitionBadge('club_world_cup', 'Mundial de Clubes FIFA'),
                type: 'groups',
                phase: 'qualifying',
                targetEditionYear: getNextClubWorldCupSeason(season),
                hostCountry: getCwcHostConfig(getNextClubWorldCupSeason(season)).countryCode,
                groups: [],
                rounds: [],
                currentRoundIndex: 0,
                statistics: { topScorers: [], championsHistory: hist(previousCups?.clubWorldCup) }
            }
    };

    const rawCompetitionFixtures: Match[] = [
        ...clFixtures,
        ...elFixtures,
        ...libInit.fixtures.filter(f => !playerTeamId || f.result === undefined || (f.homeTeamId !== playerTeamId && f.awayTeamId !== playerTeamId)),
        ...sudInit.fixtures.filter(f => !playerTeamId || f.result === undefined || (f.homeTeamId !== playerTeamId && f.awayTeamId !== playerTeamId)),
        ...(cwcInit ? cwcInit.fixtures : []),
        ...intercontinentalFixtures,
        ...recopaFixtures,
        ...uefaSuperCupFixtures,
        ...trofeoCampeonesFixtures,
        ...supercopaArgentinaFixtures,
        ...faCupFixtures,
        ...carabaoCupFixtures,
        ...copaDelReyFixtures,
        ...dfbPokalFixtures,
        ...coppaItaliaFixtures,
        ...coupeDeFranceFixtures,
        ...communityShieldFixtures,
        ...supercopaEspanaFixtures,
        ...dflSupercupFixtures,
        ...supercoppaItalianaFixtures,
        ...tropheeDesChampionsFixtures,
        ...copaDoBrasilFixtures,
        ...supercopaDoBrasilFixtures,
        ...copaColombiaFixtures,
        ...superligaColombiaFixtures,
        ...copaChileFixtures,
        ...supercopaChileFixtures,
        ...tacaPortugalFixtures,
        ...supertacaPortugalFixtures,
        ...knvbBekerFixtures,
        ...johanCruyffShieldFixtures,
        ...copaParaguayFixtures,
        ...supercopaParaguayFixtures,
        ...copaUruguayFixtures,
        ...supercopaUruguayFixtures,
        ...copaEcuadorFixtures,
        ...supercopaEcuadorFixtures,
        ...usOpenCupFixtures,
        ...campeonDeCampeonesFixtures,
        ...copaArgentinaFixtures,
        ...copaMxFixtures,
    ];

    const competitionFixtures = preventSameTurnTeamCollisions([], rawCompetitionFixtures);

    return { cups, competitionFixtures };
}
