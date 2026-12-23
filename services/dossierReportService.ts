import {
    ClubBaselineSnapshot,
    FinancialLedgerEntry,
    GameState,
    LeagueId,
    PresidentialStint,
    SeasonHistoryRecord,
    WorldTransferRecord,
} from '../types';
import { getClubHistoricalHonours, ClubHonours } from '../data/historicalHonours';
import { formatCurrency, formatCurrencyShort, formatDate, formatWeeklyWage } from '../utils';
import { calculateBaselinePresidentXp, getPresidentLevelInfo } from './presidentialProgression';
import { computeClubNetWorth, evaluateClubFfpSnapshot, isSouthAmericanClubLeague } from './economy';
import { computeCanonicalCareerSummary } from './careerAnalytics';
import { computeClubPrestigeScore } from './clubPrestigeEngine';
import { getCareerReputationLabel, getInitialCareerReputation } from './careerReputationEngine';
import { INITIAL_PERSONAL_WEALTH } from './presidentialContractEngine';
import { LEAGUE_TROPHY_NAMES } from './season/seasonMatchFinalizer';
import { resolveOfficialCupWinner } from './simulation/cupGenerator';
import { isTeamEliminatedFromCup } from './seasonUtils';
import { UEFA_EXTRA_TEAMS } from '../data/teams/uefaExtraClubs';
import { SOUTH_AMERICAN_EXTRA_TEAMS } from '../data/teams/southAmericanClubs';

export type DossierScope = 'LATEST_SEASON' | 'CURRENT_STINT' | 'FULL_CAREER';
export type DossierAiPersona = 'ANALYST' | 'JOURNALIST' | 'HISTORIAN';

export interface BeforeAfterMetricRow {
    label: string;
    before: string;
    after: string;
    delta: string;
}

export interface DynastyLeaderRow {
    clubName: string;
    leagueTitles: number;
    cupTitles: number;
    totalTitles: number;
}

export type CompetitionPrestigeTier = 'S' | 'A' | 'B' | 'C' | 'D';

export function getCompetitionPrestigeInfo(
    compName: string,
    type?: string
): { tier: CompetitionPrestigeTier; label: string; weightNote: string } {
    const lower = (compName || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();

    if (
        lower.includes('mundial de clubes') ||
        lower.includes('club world cup') ||
        lower.includes('intercontinental')
    ) {
        return { tier: 'S', label: 'Tier S · Cumbre Mundial', weightNote: 'Máximo prestigio planetario' };
    }
    if (
        lower.includes('champions league') ||
        lower.includes('libertadores')
    ) {
        return { tier: 'A', label: 'Tier A · Gloria Continental Mayor', weightNote: 'Máximo título de clubes del continente' };
    }
    if (
        lower.includes('supercopa') ||
        lower.includes('supercoppa') ||
        lower.includes('supertaca') ||
        lower.includes('superliga') ||
        lower.includes('community shield') ||
        lower.includes('dfl-supercup') ||
        lower.includes('dfl supercup') ||
        lower.includes('trophee des champions') ||
        lower.includes('johan cruyff') ||
        lower.includes('trofeo de campeones') ||
        lower.includes('campeon de campeones') ||
        lower.includes('carabao') ||
        lower.includes('championship') ||
        lower.includes('hypermotion') ||
        lower.includes('2. bundesliga') ||
        lower.includes('serie b') ||
        lower.includes('ligue 2') ||
        lower.includes('primera nacional') ||
        lower.includes('primera b') ||
        lower.includes('liga portugal 2') ||
        lower.includes('eerste') ||
        lower.includes('segunda division') ||
        lower.includes('expansion') ||
        lower.includes('intermedia') ||
        lower.includes('playoff') ||
        lower.includes('promocion') ||
        lower.includes('reducido') ||
        lower.includes('ascenso')
    ) {
        if (lower.includes('uefa super cup') || lower.includes('recopa')) {
            return { tier: 'C', label: 'Tier C · Supercopa Continental', weightNote: 'Final entre campeones continentales' };
        }
        return { tier: 'D', label: 'Tier D · Supercopa Nacional / Copa de Liga / 2ª Div.', weightNote: 'Título menor o de ascenso' };
    }
    if (
        lower.includes('uefa super cup') ||
        lower.includes('recopa') ||
        lower.includes('tabla anual') ||
        lower.includes('fa cup') ||
        lower.includes('copa del rey') ||
        lower.includes('dfb-pokal') ||
        lower.includes('dfb pokal') ||
        lower.includes('coppa italia') ||
        lower.includes('coupe de france') ||
        lower.includes('copa do brasil') ||
        lower.includes('copa argentina') ||
        lower.includes('taca de portugal') ||
        lower.includes('knvb beker') ||
        lower.includes('copa colombia') ||
        lower.includes('copa chile') ||
        lower.includes('copa paraguay') ||
        lower.includes('copa auf uruguay') ||
        lower.includes('copa uruguay') ||
        lower.includes('copa ecuador') ||
        lower.includes('open cup') ||
        lower.includes('copa mx') ||
        type === 'cup'
    ) {
        return { tier: 'C', label: 'Tier C · Copa Nacional Principal / Supercopa Cont.', weightNote: 'Copa nacional tradicional o supercopa continental' };
    }
    return { tier: 'B', label: 'Tier B · Liga 1.ª División / Continental Secundaria', weightNote: 'Liga oficial de primera división o copa continental secundaria' };
}

export interface LiveSeasonSnapshot {
    careerReputation: number;
    careerReputationLabel: string;
    personalWealth: number;
    contractRegimeLabel: string;
    contractWeeklySalary: number;
    contractTitleBonus: number;
    userLeagueName: string;
    userLeaguePosition: number;
    userLeaguePoints: number;
    userLeaguePlayed: number;
    userLeagueGoalDiff: number;
    userLeagueClinched: boolean;
    liveStandingsTop5: Array<{ position: number; teamName: string; played: number; points: number; goalDifference: number; isUser: boolean }>;
    currentSeasonLeagueChampions: Array<{ leagueName: string; championName: string; points: number; isUserClub: boolean; prestigeTier: CompetitionPrestigeTier }>;
    userLiveWonTitles: Array<{ name: string; type: 'league' | 'cup'; prestigeTier: CompetitionPrestigeTier }>;
    userCupStatuses: Array<{ cupName: string; status: string; prestigeTier: CompetitionPrestigeTier }>;
}

export interface CareerDossierData {
    generatedAt: string;
    gameDate: string;
    season: number;
    currentWeek: number;
    scope: DossierScope;
    totalArchivedSeasonsCount: number;
    president: {
        name: string;
        photo?: string;
        nationality: string;
        age?: number;
        style: string;
        level: number;
        levelTitle: string;
        xp: number;
        totalMatches: number;
        wins: number;
        draws: number;
        losses: number;
        winRate: number;
        pointsEfficiency: number;
        careerTrophiesCount: number;
    };
    currentClub: {
        id: number;
        name: string;
        leagueId: string;
        tier: string;
        prestigeScore: number;
        mandateStartSeason: number;
        mandateYear: number;
        totalMandates: number;
        boardConfidence: number;
        fanApproval: number;
        ffpStatus: string;
        ffpRatioPct: number;
        transferBudget: number;
        wageBudget: number;
        weeklyWages: number;
        squadSize: number;
        reserveSize: number;
        squadAvgAge: number;
        coachName?: string;
        coachPrestige?: number;
        stadiumMaxCapacity: number;
        membersMaxCap: number;
        keyPlayers: Array<{ name: string; position: string; age: number; rating: number; potential?: number; contractYears: number; goals: number; assists: number }>;
        topProspects: Array<{ name: string; position: string; age: number; rating: number; potential?: number; inReserve: boolean }>;
        trophiesWonInCycle: Array<{ name: string; season: number; type: string }>;
        inheritedHonours?: ClubHonours | null;
        baseline?: ClubBaselineSnapshot;
        beforeAfterRows: BeforeAfterMetricRow[];
        liveStandingsPosition?: number;
        liveStandingsPoints?: number;
        liveTopScorer?: { name: string; goals: number };
        promisesFulfilled: number;
        promisesPending: Array<{ description: string; deadline: number }>;
        recentLedger: FinancialLedgerEntry[];
    };
    pastStints: PresidentialStint[];
    seasons: SeasonHistoryRecord[];
    currentSeasonCupWinners: Array<{ cupName: string; winnerName: string; isUserClub: boolean }>;
    liveSnapshot?: LiveSeasonSnapshot;
    worldRecords: {
        topTransfersAllTime: WorldTransferRecord[];
        userBiggestSigning?: WorldTransferRecord;
        userBiggestSale?: WorldTransferRecord;
        dynastyLeaders: DynastyLeaderRow[];
        ballonDorHistory: Array<{ season: number; playerName: string; teamName: string; rating: number }>;
        goldenBootHistory: Array<{ season: number; playerName: string; teamName: string; goals: number }>;
    };
}

function formatSignedDelta(num: number, formatter: (v: number) => string): string {
    if (num === 0) return 'Sin cambios';
    const prefix = num > 0 ? '+' : '-';
    return `${prefix}${formatter(Math.abs(num))}`;
}

export function buildCareerDossierData(
    state: GameState,
    options: { scope?: DossierScope } = {}
): CareerDossierData {
    const scope: DossierScope = options.scope || 'FULL_CAREER';
    const profile = state.playerProfile;
    const rawXp = profile?.experience ?? calculateBaselinePresidentXp(state);
    const levelInfo = getPresidentLevelInfo(rawXp);

    const canonical = computeCanonicalCareerSummary(state);
    const allSeasons = state.seasonHistory || [];
    const pastStints = profile?.careerStints || [];
    const liveTable = state.leagueTables?.[state.team.leagueId] || [];
    const liveRow = liveTable.find(r => r.teamId === state.team.id);
    const currentCycleStart = canonical.currentStintStartSeason;

    let filteredSeasons: SeasonHistoryRecord[] = allSeasons;
    if (scope === 'LATEST_SEASON') {
        filteredSeasons = allSeasons.length > 0 ? [allSeasons[allSeasons.length - 1]] : [];
    } else if (scope === 'CURRENT_STINT') {
        filteredSeasons = allSeasons.filter(
            s => s.userTeamId === state.team.id && s.season >= currentCycleStart
        );
    }

    const totalMatches = canonical.totalMatches;
    const wins = canonical.wins;
    const draws = canonical.draws;
    const losses = canonical.losses;
    const trophiesTotal = canonical.totalCareerTrophiesCount;
    const winRate = totalMatches > 0 ? Math.round((wins / totalMatches) * 1000) / 10 : canonical.winRate;
    const pointsEfficiency = totalMatches > 0 ? Math.round((((wins * 3) + draws) / (totalMatches * 3)) * 1000) / 10 : 0;

    // Inherited historical honours & before/after comparison
    const inheritedHonours = getClubHistoricalHonours(state.team.name);
    const currentDebt = (state.finances.activeLoans || []).reduce((sum, l) => sum + (l.remainingAmount || 0), 0);
    const currentWages = (state.team.squad || []).reduce((sum, p) => sum + (p.wage || 0), 0);
    const currentOvr = state.team.squadPower?.overall || (
        state.team.squad.length > 0
            ? Math.round(state.team.squad.reduce((sum, p) => sum + p.rating, 0) / state.team.squad.length)
            : 70
    );
    const currentMembers = state.membership?.activeMembers ?? state.stadium.capacity;
    const baseline = state.currentStintBaseline;
    const historicalTitlesCount =
        baseline?.historicalTitlesBefore && baseline.historicalTitlesBefore > 0
            ? baseline.historicalTitlesBefore
            : (inheritedHonours?.totalOfficialTitles || 0);
    const allTeamsPool = [
        ...(state.allTeams || []),
        ...UEFA_EXTRA_TEAMS,
        ...SOUTH_AMERICAN_EXTRA_TEAMS,
    ];
    const teamById = new Map(allTeamsPool.map(t => [t.id, t]));

    // Detect in-real-time any league already finished or mathematically clinched in the current season
    const currentSeasonLeagueChampions: LiveSeasonSnapshot['currentSeasonLeagueChampions'] = [];
    const schedule = state.schedule || [];
    Object.entries(state.leagueTables || {}).forEach(([lid, rows]) => {
        if (!rows || rows.length === 0 || lid === LeagueId.PRIMERA_NACIONAL) return;
        const sorted = [...rows].sort(
            (a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
        );
        const top1 = sorted[0];
        const top2 = sorted[1];
        if (!top1 || top1.played <= 0) return;

        const unplayedInLeague = schedule.filter(
            m => !m.isCupMatch && !m.result && rows.some(r => r.teamId === m.homeTeamId)
        ).length;
        const remainingForSecond = top2
            ? schedule.filter(m => !m.isCupMatch && !m.result && (m.homeTeamId === top2.teamId || m.awayTeamId === top2.teamId)).length
            : 0;

        const clinched =
            unplayedInLeague === 0 ||
            (top2 ? (top1.points - top2.points > remainingForSecond * 3) : false);

        if (clinched) {
            const champTeam = teamById.get(top1.teamId);
            if (champTeam) {
                const leagueName = LEAGUE_TROPHY_NAMES[lid] || lid.replace(/_/g, ' ');
                const prestigeTier = getCompetitionPrestigeInfo(leagueName, 'league').tier;
                currentSeasonLeagueChampions.push({
                    leagueName,
                    championName: champTeam.name,
                    points: top1.points,
                    isUserClub: champTeam.id === state.team.id,
                    prestigeTier,
                });
            }
        }
    });

    // Live cups already crowned in the current active season (even before START_NEW_SEASON)
    const currentSeasonCupWinners: Array<{ cupName: string; winnerName: string; isUserClub: boolean }> = [];
    Object.values(state.cups || {}).forEach(cup => {
        if (!cup || cup.phase === 'qualifying') return;
        const winnerId = resolveOfficialCupWinner(cup);
        if (!winnerId) return;
        const winnerTeam = teamById.get(winnerId);
        if (!winnerTeam) return;
        currentSeasonCupWinners.push({
            cupName: cup.name,
            winnerName: winnerTeam.name,
            isUserClub: winnerTeam.id === state.team.id,
        });
    });

    // Merge trophyCabinet + newly won live titles (not yet archived in cabinet)
    const baseCabinet = [...(state.team.trophyCabinet || [])];
    const userLiveWonTitles: LiveSeasonSnapshot['userLiveWonTitles'] = [];
    const seasonArchivedAlready = allSeasons.some(s => s.season === state.season);

    for (const cw of currentSeasonCupWinners) {
        if (!cw.isUserClub) continue;
        const pInfo = getCompetitionPrestigeInfo(cw.cupName, 'cup');
        userLiveWonTitles.push({ name: cw.cupName, type: 'cup', prestigeTier: pInfo.tier });
        const alreadyInCabinet = baseCabinet.some(
            t => t.season === state.season && t.name.toLowerCase() === cw.cupName.toLowerCase()
        );
        if (!alreadyInCabinet) {
            baseCabinet.push({
                id: `live_cup_${state.season}_${cw.cupName.toLowerCase().replace(/\s+/g, '_')}`,
                name: cw.cupName,
                season: state.season,
                type: 'cup',
            });
        }
    }

    for (const lc of currentSeasonLeagueChampions) {
        if (!lc.isUserClub) continue;
        userLiveWonTitles.push({ name: lc.leagueName, type: 'league', prestigeTier: lc.prestigeTier });
        const alreadyInCabinet = baseCabinet.some(
            t => t.season === state.season && (
                t.name.toLowerCase() === lc.leagueName.toLowerCase() ||
                (t.type === 'league' && lc.leagueName.toLowerCase().includes('tabla anual') && t.name.toLowerCase().includes('tabla anual'))
            )
        );
        if (!alreadyInCabinet) {
            baseCabinet.push({
                id: `live_league_${state.season}_${lc.leagueName.toLowerCase().replace(/\s+/g, '_')}`,
                name: lc.leagueName,
                season: state.season,
                type: 'league',
            });
        }
    }

    const wonTitlesCount = baseCabinet.length;
    const liveNewTrophiesCount = Math.max(0, wonTitlesCount - (state.team.trophyCabinet || []).length);
    const effectiveCareerTrophiesTotal = trophiesTotal + liveNewTrophiesCount;

    const netWorth = computeClubNetWorth({
        balance: state.finances.balance,
        team: state.team,
        stadium: state.stadium,
        activeLoans: state.finances.activeLoans || [],
    });

    const beforeAfterRows: BeforeAfterMetricRow[] = baseline
        ? [
            {
                label: 'Tesorería / Caja',
                before: formatCurrency(baseline.initialBalance),
                after: formatCurrency(state.finances.balance),
                delta: formatSignedDelta(state.finances.balance - baseline.initialBalance, formatCurrency),
            },
            {
                label: 'Patrimonio Neto',
                before: 'Base',
                after: formatCurrency(netWorth),
                delta: 'Caja + Plantel + Estadio - Deuda',
            },
            {
                label: 'Deuda Bancaria',
                before: formatCurrencyShort(baseline.initialDebt),
                after: formatCurrencyShort(currentDebt),
                delta: formatSignedDelta(currentDebt - baseline.initialDebt, formatCurrencyShort),
            },
            {
                label: 'Masa Salarial / sem',
                before: formatWeeklyWage(baseline.initialWeeklyWages),
                after: formatWeeklyWage(currentWages),
                delta: formatSignedDelta(currentWages - baseline.initialWeeklyWages, formatWeeklyWage),
            },
            {
                label: 'Padrón de Socios',
                before: baseline.initialActiveMembers.toLocaleString('es-ES'),
                after: currentMembers.toLocaleString('es-ES'),
                delta: formatSignedDelta(currentMembers - baseline.initialActiveMembers, v => v.toLocaleString('es-ES')),
            },
            {
                label: 'Estadio (Aforo / Infraestructura)',
                before: `${baseline.initialStadiumCapacity.toLocaleString('es-ES')} · Nv.${baseline.initialFacilityLevel}`,
                after: `${state.stadium.capacity.toLocaleString('es-ES')} · Nv.${state.stadium.facilityLevel}`,
                delta: `${formatSignedDelta(state.stadium.capacity - baseline.initialStadiumCapacity, v => v.toLocaleString('es-ES'))} esp. (Nv.${state.stadium.facilityLevel}: palcos VIP, servicios e ingresos matchday)`,
            },
            {
                label: 'Valoración Plantel (OVR)',
                before: `${baseline.initialSquadOvr} OVR`,
                after: `${currentOvr} OVR`,
                delta: formatSignedDelta(currentOvr - baseline.initialSquadOvr, v => `${v} pts`),
            },
            {
                label: 'Títulos del Club',
                before: `${historicalTitlesCount} previos`,
                after: `${historicalTitlesCount + wonTitlesCount} totales (+${wonTitlesCount} en tu ciclo)`,
                delta: `+${wonTitlesCount} conquistados`,
            },
        ]
        : [
            {
                label: 'Tesorería Actual',
                before: 'N/D',
                after: formatCurrencyShort(state.finances.balance),
                delta: '-',
            },
            {
                label: 'Títulos del Club',
                before: `${historicalTitlesCount} previos`,
                after: `${historicalTitlesCount + wonTitlesCount} totales`,
                delta: `+${wonTitlesCount} en tu ciclo`,
            },
        ];

    const ffpSnap = state.finances.ffp || evaluateClubFfpSnapshot(state, false).ffp;
    const ffpLabelMap: Record<string, string> = {
        compliant: 'En Regla',
        warning: 'Advertencia FFP',
        embargo: 'Embargo de Fichajes',
        ultimatum: 'Ultimátum de Solvencia',
    };

    const liveScorers = [...(state.team.squad || [])].sort((a, b) => (b.stats?.goals || 0) - (a.stats?.goals || 0));
    const liveTopScorer = (liveScorers[0]?.stats?.goals || 0) > 0
        ? { name: liveScorers[0].name, goals: liveScorers[0].stats!.goals }
        : undefined;

    const squadList = state.team.squad || [];
    const reserveList = state.youthAcademy || [];
    const squadAvgAge = squadList.length > 0
        ? Math.round((squadList.reduce((sum, p) => sum + (p.age || 25), 0) / squadList.length) * 10) / 10
        : 25;
    const keyPlayers = [...squadList]
        .sort((a, b) => b.rating - a.rating)
        .slice(0, 4)
        .map(p => ({
            name: p.name,
            position: p.position,
            age: p.age || 25,
            rating: p.rating,
            potential: p.potential,
            contractYears: p.contractYears,
            goals: p.stats?.goals || 0,
            assists: p.stats?.assists || 0,
        }));
    const topProspects = [
        ...squadList.map(p => ({ p, inReserve: false })),
        ...reserveList.map(p => ({ p, inReserve: true })),
    ]
        .filter(({ p }) => (p.age || 25) <= 21)
        .sort((a, b) => (b.p.potential || b.p.rating) - (a.p.potential || a.p.rating) || b.p.rating - a.p.rating)
        .slice(0, 4)
        .map(({ p, inReserve }) => ({
            name: p.name,
            position: p.position,
            age: p.age || 18,
            rating: p.rating,
            potential: p.potential,
            inReserve,
        }));

    const isSouthAmClub = isSouthAmericanClubLeague(state.team.leagueId);
    const stadiumMaxCapacity = isSouthAmClub ? 88_000 : 105_000;
    const membersMaxCap = isSouthAmClub ? 413_440 : 430_000;
    const recentSeasonsForPrestige = allSeasons.slice(-4);
    const normClub = (n?: string) => (n || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
    const clubNorm = normClub(state.team.name);
    let recentLeagueTitles = 0;
    let recentCupTitles = 0;
    let recentContinentalTitles = 0;
    recentSeasonsForPrestige.forEach(rec => {
        if (rec.leagueChampions?.some(lc => normClub(lc.champion) === clubNorm) || normClub(rec.leagueChampion) === clubNorm) {
            recentLeagueTitles += 1;
        }
        (rec.cupWinners || []).forEach(cw => {
            if (normClub(cw.winnerName) === clubNorm) {
                recentCupTitles += 1;
                if (/libertadores|champions|sudamericana|europa league|mundial|intercontinental/i.test(cw.cupName)) {
                    recentContinentalTitles += 1;
                }
            }
        });
    });
    const prestigeScore = computeClubPrestigeScore(state.team, {
        recentLeagueTitles,
        recentCupTitles,
        recentContinentalTitles,
        leaguePosition: liveRow?.position,
        leagueSize: liveTable.length,
    });

    // Consolidate world transfer records (from state.worldTransferRecords + archived seasons)
    const transferPool: WorldTransferRecord[] = [...(state.worldTransferRecords || [])];
    allSeasons.forEach(rec => {
        (rec.worldTransfers || []).forEach(wt => {
            if (!transferPool.some(x => x.season === wt.season && x.playerName === wt.playerName && x.toTeam === wt.toTeam)) {
                transferPool.push(wt);
            }
        });
    });
    const topTransfersAllTime = transferPool.sort((a, b) => b.fee - a.fee).slice(0, 20);
    const userDeals = topTransfersAllTime.filter(t => t.isUserClub || t.toTeam === state.team.name || t.fromTeam === state.team.name);
    const userBiggestSigning = userDeals.find(t => t.toTeam === state.team.name);
    const userBiggestSale = userDeals.find(t => t.fromTeam === state.team.name);

    // Dynasty leaderboard computed across all archived seasons
    const dynastyMap = new Map<string, DynastyLeaderRow>();
    const bumpDynasty = (clubName: string, kind: 'league' | 'cup') => {
        if (!clubName || clubName === 'Desconocido') return;
        const cur = dynastyMap.get(clubName) || { clubName, leagueTitles: 0, cupTitles: 0, totalTitles: 0 };
        if (kind === 'league') cur.leagueTitles += 1;
        else cur.cupTitles += 1;
        cur.totalTitles += 1;
        dynastyMap.set(clubName, cur);
    };

    allSeasons.forEach(rec => {
        if (rec.leagueChampions?.length) {
            rec.leagueChampions.forEach(lc => bumpDynasty(lc.champion, 'league'));
        } else if (rec.leagueChampion) {
            bumpDynasty(rec.leagueChampion, 'league');
        }
        (rec.cupWinners || []).forEach(cw => bumpDynasty(cw.winnerName, 'cup'));
    });

    // Include cups & clinched leagues already crowned in the current active season (e.g. before START_NEW_SEASON)
    if (!seasonArchivedAlready) {
        currentSeasonCupWinners.forEach(cw => bumpDynasty(cw.winnerName, 'cup'));
        currentSeasonLeagueChampions.forEach(lc => bumpDynasty(lc.championName, 'league'));
    }

    const sortedLiveLeague = [...liveTable].sort(
        (a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
    );
    const liveUserIdx = sortedLiveLeague.findIndex(r => r.teamId === state.team.id);
    const liveUserRow = liveUserIdx >= 0 ? sortedLiveLeague[liveUserIdx] : liveRow;
    const userLeagueClinched = currentSeasonLeagueChampions.some(
        lc => lc.isUserClub && (lc.leagueName === (LEAGUE_TROPHY_NAMES[state.team.leagueId] || state.team.leagueId.replace(/_/g, ' ')))
    );
    const liveStandingsTop5 = sortedLiveLeague.slice(0, 5).map((r, idx) => ({
        position: idx + 1,
        teamName: teamById.get(r.teamId)?.name || 'Club',
        played: r.played,
        points: r.points,
        goalDifference: r.goalDifference,
        isUser: r.teamId === state.team.id,
    }));

    const userCupStatuses: LiveSeasonSnapshot['userCupStatuses'] = [];
    Object.values(state.cups || {}).forEach(cup => {
        if (!cup || cup.phase === 'qualifying') return;
        const winnerId = resolveOfficialCupWinner(cup);
        const userInCup =
            winnerId === state.team.id ||
            cup.swissTable?.some(r => r.teamId === state.team.id) ||
            cup.groups?.some(g => g.teams.includes(state.team.id)) ||
            cup.rounds?.some(r =>
                r.fixtures?.some(f => f.homeTeamId === state.team.id || f.awayTeamId === state.team.id) ||
                r.secondLegFixtures?.some(f => f.homeTeamId === state.team.id || f.awayTeamId === state.team.id)
            );
        if (!userInCup) return;

        let status = 'En disputa';
        if (winnerId === state.team.id) {
            status = 'CAMPEÓN';
        } else if (winnerId) {
            const champName = teamById.get(winnerId)?.name || 'Otro club';
            status = `Finalizada (Campeón: ${champName})`;
        } else if (isTeamEliminatedFromCup(cup, state.team.id)) {
            status = 'Eliminado';
        } else if (cup.phase === 'groups') {
            status = 'En Fase de Grupos';
        } else if (cup.phase === 'swiss') {
            status = 'En Fase de Liga';
        } else if (cup.rounds?.length) {
            const rName = cup.rounds[cup.currentRoundIndex]?.name || cup.rounds[cup.rounds.length - 1]?.name || 'Eliminatoria';
            status = `En carrera (${rName})`;
        }
        userCupStatuses.push({
            cupName: cup.name,
            status,
            prestigeTier: getCompetitionPrestigeInfo(cup.name, 'cup').tier,
        });
    });

    const contract = state.presidentialContract;
    const contractRegimeLabel = contract?.regime === 'HIGH_BONUS'
        ? 'Alto + Bono por Títulos'
        : contract?.regime === 'AD_HONOREM'
            ? 'Ad-Honorem (€0)'
            : 'Ejecutivo Estándar';
    const careerRep = state.careerReputation ?? getInitialCareerReputation(state.team);

    const liveSnapshot: LiveSeasonSnapshot = {
        careerReputation: careerRep,
        careerReputationLabel: getCareerReputationLabel(careerRep),
        personalWealth: state.personalWealth ?? INITIAL_PERSONAL_WEALTH,
        contractRegimeLabel,
        contractWeeklySalary: contract?.weeklySalary ?? 0,
        contractTitleBonus: contract?.titleBonus ?? 0,
        userLeagueName: LEAGUE_TROPHY_NAMES[state.team.leagueId] || state.team.leagueId.replace(/_/g, ' '),
        userLeaguePosition: liveUserIdx >= 0 ? liveUserIdx + 1 : (liveUserRow?.position || 0),
        userLeaguePoints: liveUserRow?.points || 0,
        userLeaguePlayed: liveUserRow?.played || 0,
        userLeagueGoalDiff: liveUserRow?.goalDifference || 0,
        userLeagueClinched,
        liveStandingsTop5,
        currentSeasonLeagueChampions,
        userLiveWonTitles,
        userCupStatuses,
    };

    const dynastyLeaders = Array.from(dynastyMap.values())
        .sort((a, b) => b.totalTitles - a.totalTitles || b.leagueTitles - a.leagueTitles)
        .slice(0, 15);

    const ballonDorHistory = allSeasons
        .filter(s => s.ballonDorWinner)
        .map(s => ({
            season: s.season,
            playerName: s.ballonDorWinner!.name,
            teamName: s.ballonDorWinner!.teamName,
            rating: s.ballonDorWinner!.rating,
        }));

    const goldenBootHistory = allSeasons
        .filter(s => s.goldenBootWinner)
        .map(s => ({
            season: s.season,
            playerName: s.goldenBootWinner!.name,
            teamName: s.goldenBootWinner!.teamName,
            goals: s.goldenBootWinner!.goals,
        }));

    return {
        generatedAt: new Date().toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' }),
        gameDate: formatDate(new Date(state.currentDate)),
        season: state.season,
        currentWeek: state.currentWeek,
        scope,
        totalArchivedSeasonsCount: allSeasons.length,
        president: {
            name: profile?.name || 'Presidente',
            photo: profile?.photo,
            nationality: profile?.nationality || profile?.country || 'Argentina',
            age: profile?.age,
            style: profile?.style || 'Equilibrado',
            level: levelInfo.level,
            levelTitle: levelInfo.title,
            xp: levelInfo.currentXp,
            totalMatches,
            wins,
            draws,
            losses,
            winRate,
            pointsEfficiency,
            careerTrophiesCount: effectiveCareerTrophiesTotal,
        },
        currentClub: {
            id: state.team.id,
            name: state.team.name,
            leagueId: state.team.leagueId,
            tier: state.team.tier,
            prestigeScore,
            mandateStartSeason: currentCycleStart,
            mandateYear: state.mandate?.currentYear || 1,
            totalMandates: state.mandate?.totalMandates || 1,
            boardConfidence: Math.round(state.boardConfidence || 0),
            fanApproval: Math.round(state.fanApproval?.rating || 0),
            ffpStatus: ffpLabelMap[ffpSnap.status] || ffpSnap.status,
            ffpRatioPct: Math.round((ffpSnap.wageToRevenueRatio || 0) * 100),
            transferBudget: state.finances.transferBudget || 0,
            wageBudget: state.finances.wageBudget || currentWages,
            weeklyWages: currentWages,
            squadSize: squadList.length,
            reserveSize: reserveList.length,
            squadAvgAge,
            coachName: state.team.coach?.name,
            coachPrestige: state.team.coach?.prestige,
            stadiumMaxCapacity,
            membersMaxCap,
            keyPlayers,
            topProspects,
            trophiesWonInCycle: baseCabinet,
            inheritedHonours,
            baseline,
            beforeAfterRows,
            liveStandingsPosition: liveRow?.position,
            liveStandingsPoints: liveRow?.points,
            liveTopScorer,
            promisesFulfilled: (state.electoralPromises || []).filter(p => p.fulfilled).length,
            promisesPending: (state.electoralPromises || [])
                .filter(p => !p.fulfilled)
                .map(p => ({ description: p.description, deadline: p.deadline })),
            recentLedger: (state.finances.ledger || []).slice(0, 12),
        },
        pastStints,
        seasons: filteredSeasons,
        currentSeasonCupWinners,
        liveSnapshot,
        worldRecords: {
            topTransfersAllTime,
            userBiggestSigning,
            userBiggestSale,
            dynastyLeaders,
            ballonDorHistory,
            goldenBootHistory,
        },
    };
}

export function getAiPersonaInstruction(persona: DossierAiPersona): string {
    switch (persona) {
        case 'JOURNALIST':
            return 'Actúa como un periodista deportivo incisivo y apasionado. Redacta una crónica con opinión firme sobre el mandato del presidente, celebrando títulos, señalando fracasos o ventas polémicas y analizando cómo cambió el orden del fútbol mundial.';
        case 'HISTORIAN':
            return 'Actúa como un historiador y estadístico del fútbol mundial. Analiza las dinastías emergentes, las sorpresas en copas/ligas, descensos resonantes, Balones de Oro, fichajes récord y dónde se ubica el ciclo del presidente dentro de la historia del club.';
        case 'ANALYST':
        default:
            return 'Actúa como un auditor institucional y director deportivo de élite. Evalúa con rigor la evolución Antes vs. Después del club (finanzas, FFP, socios, infraestructura, OVR, títulos), califica del 1 al 10 la gestión presidencial y sugiere recomendaciones estratégicas para la próxima temporada.';
    }
}

export function formatDossierForAiMarkdown(
    dossier: CareerDossierData,
    persona: DossierAiPersona = 'ANALYST'
): string {
    const lines: string[] = [];
    lines.push(`# INSTRUCCIÓN PARA LA IA`);
    lines.push(getAiPersonaInstruction(persona));
    lines.push('');
    const scopeLabel = dossier.scope === 'LATEST_SEASON'
        ? 'Última Temporada'
        : dossier.scope === 'CURRENT_STINT'
            ? 'Ciclo Actual'
            : 'Carrera Completa';
    lines.push(`# MEMORIA Y BALANCE PRESIDENCIAL · ANUARIO MUNDIAL (APEX FÚTBOL)`);
    lines.push(`- **Corte del Informe**: Temporada ${dossier.season}, Semana ${dossier.currentWeek} · Fecha juego: ${dossier.gameDate} · Alcance exportado: ${scopeLabel} (${dossier.seasons.length} de ${dossier.totalArchivedSeasonsCount} temporadas archivadas)`);
    lines.push(`- **Presidente**: ${dossier.president.name} (${dossier.president.nationality}${dossier.president.age ? `, ${dossier.president.age} años` : ''})`);
    lines.push(`- **Estilo y Rango**: ${dossier.president.style} · Nivel ${dossier.president.level} (${dossier.president.levelTitle}, ${dossier.president.xp} XP)`);
    lines.push(`- **Club Actual**: ${dossier.currentClub.name} · Categoría: **${dossier.currentClub.tier}** (Prestigio Mundial: ${dossier.currentClub.prestigeScore}/100) · Mandato #${dossier.currentClub.totalMandates} (Año ${dossier.currentClub.mandateYear}/4, desde Temp. ${dossier.currentClub.mandateStartSeason})`);
    lines.push(`- **Cuerpo Técnico**: DT ${dossier.currentClub.coachName || 'N/D'} (Prestigio ${dossier.currentClub.coachPrestige ?? '-'})`);
    lines.push(`- **Balance Global de Carrera**: ${dossier.president.totalMatches} PJ (${dossier.president.wins}G / ${dossier.president.draws}E / ${dossier.president.losses}P · ${dossier.president.winRate}% victorias · ${dossier.president.pointsEfficiency}% efectividad de puntos) · ${dossier.president.careerTrophiesCount} títulos oficiales en carrera`);
    lines.push('');

    lines.push(`## 1. HERENCIA RECIBIDA VS. LEGADO ACTUAL (${dossier.currentClub.name})`);
    lines.push(`- **Confianza Junta**: ${dossier.currentClub.boardConfidence}% | **Aprobación Socios**: ${dossier.currentClub.fanApproval}% | **FFP**: ${dossier.currentClub.ffpStatus} (${dossier.currentClub.ffpRatioPct}% masa salarial/ingresos)`);
    lines.push(`- **Presupuestos Separados**: Presupuesto de Fichajes: ${formatCurrencyShort(dossier.currentClub.transferBudget)} | Masa Salarial: ${formatWeeklyWage(dossier.currentClub.weeklyWages)} / Tope ${formatWeeklyWage(dossier.currentClub.wageBudget)} | Topes Regionales (Aforo máx. ${dossier.currentClub.stadiumMaxCapacity.toLocaleString('es-ES')} · Padrón máx. ${dossier.currentClub.membersMaxCap.toLocaleString('es-ES')})`);
    if (dossier.currentClub.inheritedHonours) {
        const h = dossier.currentClub.inheritedHonours;
        lines.push(`- **Palmarés Histórico Previo al Asumir**: ${h.totalOfficialTitles} títulos oficiales (${h.highlights.slice(0, 6).join(', ')})`);
    }
    if (dossier.currentClub.trophiesWonInCycle.length > 0) {
        const cycleLeagueCount = dossier.currentClub.trophiesWonInCycle.filter(t => t.type === 'league').length;
        const cycleCupCount = dossier.currentClub.trophiesWonInCycle.length - cycleLeagueCount;
        const byTier: Record<CompetitionPrestigeTier, string[]> = { S: [], A: [], B: [], C: [], D: [] };
        dossier.currentClub.trophiesWonInCycle.forEach(t => {
            const p = getCompetitionPrestigeInfo(t.name, t.type);
            byTier[p.tier].push(`${t.name} (${t.season})`);
        });
        lines.push(`- **Trofeos Oficiales Ganados en este Ciclo (${dossier.currentClub.trophiesWonInCycle.length} total: ${cycleLeagueCount} ligas/torneos · ${cycleCupCount} copas/supercopas)**:`);
        if (byTier.S.length) lines.push(`  - **Tier S (Cumbre Mundial)**: ${byTier.S.join(' · ')}`);
        if (byTier.A.length) lines.push(`  - **Tier A (Gloria Continental Mayor)**: ${byTier.A.join(' · ')}`);
        if (byTier.B.length) lines.push(`  - **Tier B (Ligas 1.ª Div. / Cont. Secundarias)**: ${byTier.B.join(' · ')}`);
        if (byTier.C.length) lines.push(`  - **Tier C (Copas Nac. / Supercopas Cont. / Tabla Anual)**: ${byTier.C.join(' · ')}`);
        if (byTier.D.length) lines.push(`  - **Tier D (Supercopas Nac. / Copas de Liga / 2.ª Div.)**: ${byTier.D.join(' · ')}`);
    } else {
        lines.push(`- **Trofeos Ganados en este Ciclo**: Ninguno aún.`);
    }
    lines.push(`- **Escala de Prestigio para Evaluación IA**: Tier S (Mundial de Clubes, Intercontinental) > Tier A (Champions League, Libertadores) > Tier B (Ligas 1.ª Div., Apertura/Clausura, Europa League, Sudamericana) > Tier C (Copas Nacionales principales, UEFA Super Cup, Recopa, Tabla Anual) > Tier D (Supercopas Nacionales, Copas de Liga, Ascensos/2.ª Div.).`);
    lines.push(`- **Radiografía del Plantel**: ${dossier.currentClub.squadSize} jugadores en Primera (${dossier.currentClub.squadAvgAge} años prom.) · ${dossier.currentClub.reserveSize} en Reserva/Cantera`);
    if (dossier.currentClub.keyPlayers.length > 0) {
        lines.push(`  - **Figuras Actuales**: ${dossier.currentClub.keyPlayers.map(p => `${p.name} (${p.position}, ${p.age} años, ${p.rating} OVR${p.potential ? `/Pot ${p.potential}` : ''}, ${p.contractYears}a contr., ${p.goals}G/${p.assists}A)`).join(' · ')}`);
    }
    if (dossier.currentClub.topProspects.length > 0) {
        lines.push(`  - **Promesas U21**: ${dossier.currentClub.topProspects.map(p => `${p.name} (${p.position}, ${p.age} años, ${p.rating}→${p.potential || p.rating}${p.inReserve ? ' [Reserva]' : ''})`).join(' · ')}`);
    }
    lines.push('');
    lines.push(`| Indicador | Al Asumir | Estado Actual | Variación |`);
    lines.push(`| :--- | :--- | :--- | :--- |`);
    dossier.currentClub.beforeAfterRows.forEach(r => {
        lines.push(`| ${r.label} | ${r.before} | ${r.after} | ${r.delta} |`);
    });
    lines.push('');

    if (dossier.pastStints.length > 0) {
        lines.push(`## 2. CICLOS ANTERIORES EN OTROS CLUBES`);
        dossier.pastStints.forEach(s => {
            lines.push(`- **${s.clubName}** (Temp. ${s.startSeason}-${s.endSeason || '?'} · ${s.status}): ${s.wins}G-${s.draws}E-${s.losses}P (${s.winPercentage}%), ${s.trophiesWon.length} títulos [${s.trophiesWon.join(', ') || 'Sin títulos'}]${s.baseline ? ` | Saldo: ${formatCurrencyShort(s.baseline.initialBalance)} -> ${formatCurrencyShort(s.finalBalance ?? 0)}` : ''}`);
        });
        lines.push('');
    }

    if (dossier.liveSnapshot) {
        const snap = dossier.liveSnapshot;
        lines.push(`## 2B. ESTADO EN VIVO AL MOMENTO DE COPIAR (Temporada ${dossier.season}, Semana ${dossier.currentWeek})`);
        lines.push(`- **Reputación Dirigencial**: ${snap.careerReputation}/100 (${snap.careerReputationLabel}) | **Patrimonio Personal**: ${formatCurrencyShort(snap.personalWealth)} | **Contrato**: ${snap.contractRegimeLabel} (${snap.contractWeeklySalary === 0 ? '€0/sem' : `${formatCurrencyShort(snap.contractWeeklySalary)}/sem`}${snap.contractTitleBonus > 0 ? `, bono +${formatCurrencyShort(snap.contractTitleBonus)}` : ''})`);
        lines.push(`- **Liga Actual (${snap.userLeagueName})**: ${snap.userLeaguePosition}º puesto · ${snap.userLeaguePoints} pts (${snap.userLeaguePlayed} PJ, DG ${snap.userLeagueGoalDiff >= 0 ? `+${snap.userLeagueGoalDiff}` : snap.userLeagueGoalDiff})${snap.userLeagueClinched ? ' — **[CAMPEÓN CONSAGRADO EN CURSO]**' : ''}`);
        if (snap.liveStandingsTop5.length > 0) {
            lines.push(`  - **Top 5 Tabla en Vivo**: ${snap.liveStandingsTop5.map(r => `${r.position}º ${r.teamName} (${r.points} pts${r.isUser ? ' [TU CLUB]' : ''})`).join(' | ')}`);
        }
        if (snap.userLiveWonTitles.length > 0) {
            lines.push(`- **Títulos Ya Ganados en Temporada ${dossier.season} (sin archivar aún)**: ${snap.userLiveWonTitles.map(t => `[Tier ${t.prestigeTier}] ${t.name}`).join(' · ')}`);
        }
        if (snap.userCupStatuses.length > 0) {
            lines.push(`- **Situación en Copas (${dossier.season})**: ${snap.userCupStatuses.map(c => `[Tier ${c.prestigeTier}] ${c.cupName}: ${c.status}`).join(' | ')}`);
        }
        if (snap.currentSeasonLeagueChampions.length > 0) {
            lines.push(`- **Ligas Ya Definidas en Temporada ${dossier.season}**: ${snap.currentSeasonLeagueChampions.map(l => `[Tier ${l.prestigeTier}] ${l.leagueName}: ${l.championName} (${l.points} pts)${l.isUserClub ? ' [TU CLUB]' : ''}`).join(' | ')}`);
        }
        lines.push('');
    }

    lines.push(`## 3. HISTORIAL Y EVOLUCIÓN DEL MUNDO POR TEMPORADA (Mostrando ${dossier.seasons.length} de ${dossier.totalArchivedSeasonsCount} temporadas archivadas)`);
    if (dossier.currentSeasonCupWinners.length > 0) {
        lines.push(`### Copas Definidas en la Temporada en Curso (${dossier.season})`);
        lines.push(`- **Campeones de Copas (${dossier.season})**: ${dossier.currentSeasonCupWinners.map(c => `[Tier ${getCompetitionPrestigeInfo(c.cupName, 'cup').tier}] ${c.cupName}: ${c.winnerName}${c.isUserClub ? ' [TU CLUB]' : ''}`).join(' · ')}`);
        lines.push('');
    }
    if (dossier.seasons.length === 0) {
        lines.push(`- Temporada inaugural en curso (${dossier.season}). Posición actual: ${dossier.currentClub.liveStandingsPosition || '-'}º (${dossier.currentClub.liveStandingsPoints ?? 0} pts).`);
    } else {
        dossier.seasons.forEach(rec => {
            lines.push(`### Temporada ${rec.season} — ${rec.userTeamName} (${rec.leagueName})`);
            lines.push(`- **Campaña del Club (Liga)**: ${rec.userPosition}º puesto · ${rec.userPoints} pts (${rec.userWon}G/${rec.userDrawn}E/${rec.userLost}P) · Saldo cierre de campaña: ${formatCurrencyShort(rec.endBalance)}`);
            if (rec.userClubAwards?.topScorer || rec.userClubAwards?.bestPlayer) {
                lines.push(`- **Destacados del Plantel (Todas las Competencias)**: Goleador: ${rec.userClubAwards.topScorer ? `${rec.userClubAwards.topScorer.name} (${rec.userClubAwards.topScorer.goals} goles oficiales)` : 'N/D'} | Figura: ${rec.userClubAwards.bestPlayer ? `${rec.userClubAwards.bestPlayer.name} (${rec.userClubAwards.bestPlayer.rating} OVR)` : 'N/D'}`);
            }
            if (rec.ballonDorWinner || rec.goldenBootWinner) {
                lines.push(`- **Premios Mundiales (Todas las Competencias Oficiales: Liga + Copas Nacionales + Internacionales)**: Balón de Oro: ${rec.ballonDorWinner ? `${rec.ballonDorWinner.name} (${rec.ballonDorWinner.teamName}, ${rec.ballonDorWinner.rating} OVR)` : 'N/D'} | Bota de Oro Mundial: ${rec.goldenBootWinner ? `${rec.goldenBootWinner.name} (${rec.goldenBootWinner.teamName}, ${rec.goldenBootWinner.goals} goles totales)` : 'N/D'}`);
            }
            if (rec.cupWinners?.length) {
                lines.push(`- **Campeones de Copas**: ${rec.cupWinners.map(c => `${c.cupName}: ${c.winnerName}`).join(' · ')}`);
            }
            if (rec.leagueChampions?.length) {
                lines.push(`- **Campeones de Todas las Ligas**: ${rec.leagueChampions.map(l => `${l.leagueName}: ${l.champion}${l.runnerUp ? ` (Sub: ${l.runnerUp})` : ''}`).join(' | ')}`);
            } else {
                lines.push(`- **Campeón Liga Principal**: ${rec.leagueChampion}`);
            }
            if (rec.promotionRelegationMap?.length) {
                lines.push(`- **Ascensos y Descensos Globales**:`);
                rec.promotionRelegationMap.forEach(pr => {
                    lines.push(`  - ${pr.leagueName}: Ascensos [${pr.promoted.join(', ') || '-'}] | Descensos [${pr.relegated.join(', ') || '-'}]`);
                });
            } else if (rec.promotedTeams?.length || rec.relegatedTeams?.length) {
                lines.push(`- **Movimientos**: Ascensos [${rec.promotedTeams.join(', ') || '-'}] | Descensos [${rec.relegatedTeams.join(', ') || '-'}]`);
            }
            if (rec.worldTransfers?.length) {
                lines.push(`- **Fichajes Destacados del Año**: ${rec.worldTransfers.slice(0, 8).map(t => `${t.playerName} (${t.rating}) ${t.fromTeam} -> ${t.toTeam} (${formatCurrencyShort(t.fee)})${t.isUserClub ? ' [TU CLUB]' : ''}`).join(' · ')}`);
            }
            if (rec.retiredLegends?.length) {
                lines.push(`- **Retiros Históricos**: ${rec.retiredLegends.slice(0, 6).map(r => `${r.name} (${r.teamName}, ${r.age} años, ${r.rating} OVR)`).join(' · ')}`);
            }
            lines.push('');
        });
    }

    lines.push(`## 4. RÉCORDS HISTÓRICOS DEL MUNDO FICTICIO`);
    if (dossier.worldRecords.topTransfersAllTime.length > 0) {
        lines.push(`### Top Fichajes Más Caros de la Historia`);
        dossier.worldRecords.topTransfersAllTime.slice(0, 12).forEach((t, idx) => {
            lines.push(`${idx + 1}. **${t.playerName}** (${t.rating} OVR): ${t.fromTeam} -> ${t.toTeam} por **${formatCurrencyShort(t.fee)}** (Temp. ${t.season})${t.isUserClub ? ' **[TU CLUB]**' : ''}`);
        });
        lines.push('');
    }
    if (dossier.worldRecords.dynastyLeaders.length > 0) {
        lines.push(`### Dinastías Mundiales (Acumulado de ${dossier.totalArchivedSeasonsCount} Temporadas Archivadas · Ligas + Copas Nacionales/Internacionales)`);
        dossier.worldRecords.dynastyLeaders.slice(0, 10).forEach((d, idx) => {
            lines.push(`${idx + 1}. **${d.clubName}**: ${d.totalTitles} títulos (${d.leagueTitles} ligas · ${d.cupTitles} copas)`);
        });
        lines.push('');
    }
    if (dossier.worldRecords.ballonDorHistory.length > 0) {
        lines.push(`### Historial Balón de Oro`);
        dossier.worldRecords.ballonDorHistory.forEach(b => {
            lines.push(`- Temp. ${b.season}: **${b.playerName}** (${b.teamName}, ${b.rating} OVR)`);
        });
        lines.push('');
    }
    if (dossier.currentClub.recentLedger.length > 0) {
        lines.push(`### Últimos Movimientos Contables del Club`);
        dossier.currentClub.recentLedger.slice(0, 8).forEach(l => {
            lines.push(`- S${l.week} (${l.date}): ${l.label} -> ${l.amount >= 0 ? '+' : ''}${formatCurrencyShort(l.amount)} (Saldo: ${formatCurrencyShort(l.balanceAfter)})`);
        });
    }

    return lines.join('\n');
}
