import {
    ClubBaselineSnapshot,
    FinancialLedgerEntry,
    GameState,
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
    const wonTitlesCount = (state.team.trophyCabinet || []).length;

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

    // Include cups already crowned in the current active season (e.g. when exporting before START_NEW_SEASON)
    const currentSeasonCupWinners: Array<{ cupName: string; winnerName: string; isUserClub: boolean }> = [];
    const seasonArchivedAlready = allSeasons.some(s => s.season === state.season);
    Object.values(state.cups || {}).forEach(cup => {
        if (!cup?.winnerId) return;
        const winnerTeam = (state.allTeams || []).find(t => t.id === cup.winnerId);
        if (!winnerTeam) return;
        currentSeasonCupWinners.push({
            cupName: cup.name,
            winnerName: winnerTeam.name,
            isUserClub: winnerTeam.id === state.team.id,
        });
        if (!seasonArchivedAlready) {
            bumpDynasty(winnerTeam.name, 'cup');
        }
    });

    const baseCabinet = [...(state.team.trophyCabinet || [])];
    for (const cw of currentSeasonCupWinners) {
        if (!cw.isUserClub) continue;
        const alreadyInCabinet = baseCabinet.some(
            t => t.season === state.season && t.name.toLowerCase() === cw.cupName.toLowerCase()
        );
        if (!alreadyInCabinet) {
            baseCabinet.push({ id: `live_${state.season}_${cw.cupName.toLowerCase().replace(/\s+/g, '_')}`, name: cw.cupName, season: state.season, type: 'cup' });
        }
    }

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
            careerTrophiesCount: trophiesTotal,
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
        lines.push(`- **Trofeos Oficiales Ganados en este Ciclo (${dossier.currentClub.trophiesWonInCycle.length} total: ${cycleLeagueCount} ligas/torneos · ${cycleCupCount} copas/supercopas)**: ${dossier.currentClub.trophiesWonInCycle.map(t => `${t.name} (${t.season})`).join(' · ')}`);
    } else {
        lines.push(`- **Trofeos Ganados en este Ciclo**: Ninguno aún.`);
    }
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

    lines.push(`## 3. HISTORIAL Y EVOLUCIÓN DEL MUNDO POR TEMPORADA (Mostrando ${dossier.seasons.length} de ${dossier.totalArchivedSeasonsCount} temporadas archivadas)`);
    if (dossier.currentSeasonCupWinners.length > 0) {
        lines.push(`### Copas Definidas en la Temporada en Curso (${dossier.season})`);
        lines.push(`- **Campeones de Copas (${dossier.season})**: ${dossier.currentSeasonCupWinners.map(c => `${c.cupName}: ${c.winnerName}${c.isUserClub ? ' [TU CLUB]' : ''}`).join(' · ')}`);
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
