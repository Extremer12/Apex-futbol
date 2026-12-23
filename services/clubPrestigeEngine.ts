import {
    ClubMembership,
    CupCompetition,
    GameState,
    LeagueId,
    LeagueTableRow,
    SeasonHistoryRecord,
    Team,
} from '../types';
import { getClubHistoricalHonours } from '../data/historicalHonours';
import { getRegionalFinancialScale } from './economy';
import { isSecondDivisionLeague } from './simulation';
import { applyMembershipEventBoost } from './membership';

export type ContinentalStageReached =
    | 'CHAMPION'
    | 'FINAL_LOSS'
    | 'SEMI_FINAL'
    | 'QUARTER_FINAL'
    | 'ROUND_16'
    | 'GROUP_EXIT'
    | 'NONE';

export interface ContinentalCampaignResult {
    competitionName: string;
    stage: ContinentalStageReached;
    isMajorContinental: boolean; // Libertadores / Champions League
}

export interface TierEvolutionNotice {
    teamId: number;
    teamName: string;
    oldTier: Team['tier'];
    newTier: Team['tier'];
    prestigeScore: number;
    isUserClub: boolean;
}

export interface PoliticalSeasonImpact {
    fanApprovalDelta: number;
    boardConfidenceDelta: number;
    membership: ClubMembership;
    membershipDelta: number;
    membershipNotes: string[];
    headlineNotes: string[];
    firstTimeContinentalName?: string;
    continentalCampaign?: ContinentalCampaignResult;
}

const MAJOR_CONTINENTAL_KEYS = ['copaLibertadores', 'championsLeague'] as const;
const SECONDARY_CONTINENTAL_KEYS = ['copaSudamericana', 'europaLeague', 'conferenceLeague'] as const;

const CONTINENTAL_LABELS: Record<string, string> = {
    copaLibertadores: 'Copa Libertadores',
    championsLeague: 'UEFA Champions League',
    copaSudamericana: 'Copa Sudamericana',
    europaLeague: 'UEFA Europa League',
    conferenceLeague: 'UEFA Conference League',
};

function normClub(name?: string): string {
    return (name || '')
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9]/g, '');
}

/**
 * Inspects a CupCompetition (knockout rounds + group/swiss phase) to find the exact
 * furthest stage reached by a given team.
 */
export function getTeamCupStage(cup: CupCompetition | undefined, teamId: number): ContinentalStageReached {
    if (!cup) return 'NONE';
    if (cup.winnerId === teamId) return 'CHAMPION';

    const rounds = cup.rounds || [];
    for (let i = rounds.length - 1; i >= 0; i--) {
        const round = rounds[i];
        const playedInRound = round.fixtures?.some(f => f.homeTeamId === teamId || f.awayTeamId === teamId);
        if (!playedInRound) continue;

        const rName = (round.name || '').toLowerCase();
        if (rName.includes('final') && !rName.includes('semi') && !rName.includes('cuarto') && !rName.includes('octavo')) {
            return 'FINAL_LOSS';
        }
        if (rName.includes('semi')) return 'SEMI_FINAL';
        if (rName.includes('cuarto') || rName.includes('quarter')) return 'QUARTER_FINAL';
        if (rName.includes('octavo') || rName.includes('16')) return 'ROUND_16';
        return 'ROUND_16';
    }

    const inGroups = cup.groups?.some(g => g.teams.includes(teamId));
    const inSwiss = cup.swissTable?.some(r => r.teamId === teamId);
    if (inGroups || inSwiss) {
        return 'GROUP_EXIT';
    }

    return 'NONE';
}

/**
 * Computes a club's live prestige score (0..100) from:
 * 1) All-time Palmarés (historicalHonours + in-save trophyCabinet)
 * 2) Recent 4-season era (titles, continental pedigree, league standing)
 * 3) Current sporting & economic power (squadPower + regional-scaled budget)
 */
export function computeClubPrestigeScore(
    team: Team,
    context: {
        recentLeagueTitles: number;
        recentCupTitles: number;
        recentContinentalTitles: number;
        leaguePosition?: number;
        leagueSize?: number;
        treasuryBalance?: number;
        isContinentalParticipant?: boolean;
    }
): number {
    const hist = getClubHistoricalHonours(team.name);
    const saveTrophies = team.trophyCabinet || [];
    const totalTitles = (hist?.totalOfficialTitles || 0) + saveTrophies.length;
    const intlTitles =
        (hist?.continentalCups || 0) +
        (hist?.intercontinental || 0) +
        saveTrophies.filter(t => /libertadores|champions|sudamericana|europa league|mundial|intercontinental/i.test(t.name)).length;

    // 1. Historical Palmarés component (0..32)
    const historyScore = Math.min(20, totalTitles * 0.45) + Math.min(12, intlTitles * 2.4);

    // 2. Recent 4-season sporting era (0..30)
    const recentEraScore = Math.min(
        30,
        context.recentLeagueTitles * 7 +
        context.recentCupTitles * 3.5 +
        context.recentContinentalTitles * 11
    );

    // 3. Current squad & economic strength (0..38)
    const ovr = team.squadPower?.overall || 70;
    const ovrScore = Math.max(0, Math.min(24, (ovr - 62) * 1.05));
    const finScale = Math.max(0.15, getRegionalFinancialScale(team.leagueId));
    const effectiveBudget = Math.max(team.budget || 0, context.treasuryBalance ?? 0);
    const scaledBudget = effectiveBudget / finScale;
    const econScore = scaledBudget >= 80_000_000 ? 10 : scaledBudget >= 35_000_000 ? 7 : scaledBudget >= 12_000_000 ? 4 : 1;
    const continentalBonus = context.isContinentalParticipant ? 5 : 0;

    let standingAdj = 0;
    if (context.leaguePosition && context.leagueSize && context.leagueSize >= 10) {
        if (context.leaguePosition <= 3) standingAdj = 4;
        else if (context.leaguePosition <= Math.ceil(context.leagueSize * 0.4)) standingAdj = 2;
        else if (context.leaguePosition > Math.floor(context.leagueSize * 0.75)) standingAdj = -4;
    }

    return Math.max(0, Math.min(100, Math.round(historyScore + recentEraScore + ovrScore + econScore + standingAdj + continentalBonus)));
}

/**
 * Dynamically evolves `team.tier` ('Top' | 'Mid' | 'Lower') across all First Division clubs
 * based on Palmarés + 4-season era + economic & sporting strength, using hysteresis so clubs
 * rise when they build dynasties and fall when giants enter prolonged decline.
 */
export function evolveDynamicClubTiers(
    teams: Team[],
    params: {
        seasonHistory?: SeasonHistoryRecord[];
        leagueTables?: Record<LeagueId, LeagueTableRow[]>;
        cups?: GameState['cups'];
        userTeamId: number;
        userTreasuryBalance?: number;
    }
): {
    updatedTeams: Team[];
    tierChanges: TierEvolutionNotice[];
} {
    const recentSeasons = (params.seasonHistory || []).slice(-4);
    const recentLeagueMap = new Map<string, number>();
    const recentCupMap = new Map<string, number>();
    const recentContMap = new Map<string, number>();

    for (const rec of recentSeasons) {
        if (rec.leagueChampions?.length) {
            for (const lc of rec.leagueChampions) {
                const k = normClub(lc.champion);
                recentLeagueMap.set(k, (recentLeagueMap.get(k) || 0) + 1);
            }
        } else if (rec.leagueChampion) {
            const k = normClub(rec.leagueChampion);
            recentLeagueMap.set(k, (recentLeagueMap.get(k) || 0) + 1);
        }
        for (const cw of rec.cupWinners || []) {
            const k = normClub(cw.winnerName);
            recentCupMap.set(k, (recentCupMap.get(k) || 0) + 1);
            if (/libertadores|champions|sudamericana|europa league|mundial|intercontinental/i.test(cw.cupName)) {
                recentContMap.set(k, (recentContMap.get(k) || 0) + 1);
            }
        }
    }

    // Also include current-season cup winners from params.cups
    Object.entries(params.cups || {}).forEach(([key, cup]) => {
        const winnerId = (cup as CupCompetition | undefined)?.winnerId;
        if (!winnerId) return;
        const winnerTeam = teams.find(t => t.id === winnerId);
        if (!winnerTeam) return;
        const k = normClub(winnerTeam.name);
        recentCupMap.set(k, (recentCupMap.get(k) || 0) + 1);
        if (/libertadores|champions|sudamericana|europa|intercontinental|clubworld/i.test(key.toLowerCase())) {
            recentContMap.set(k, (recentContMap.get(k) || 0) + 1);
        }
    });

    // Include just-crowned first-division league champions from current season tables
    const currentSeasonChampions = new Set<number>();
    Object.entries(params.leagueTables || {}).forEach(([lid, rows]) => {
        if (isSecondDivisionLeague(lid as LeagueId) || lid === LeagueId.LIGA_ARGENTINA) return;
        if (!Array.isArray(rows) || rows.length === 0) return;
        const sorted = [...rows].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor);
        const champId = sorted[0]?.teamId;
        const champTeam = champId ? teams.find(t => t.id === champId) : undefined;
        if (champTeam) {
            currentSeasonChampions.add(champTeam.id);
            const k = normClub(champTeam.name);
            recentLeagueMap.set(k, (recentLeagueMap.get(k) || 0) + 1);
        }
    });

    // League standing lookup
    const standingMap = new Map<number, { position: number; size: number }>();
    Object.values(params.leagueTables || {}).forEach(rows => {
        if (!Array.isArray(rows)) return;
        rows.forEach((r, idx) => standingMap.set(r.teamId, { position: idx + 1, size: rows.length }));
    });

    const tierChanges: TierEvolutionNotice[] = [];

    const updatedTeams = teams.map(team => {
        // 2nd divisions are governed by promotion/relegation rules
        if (isSecondDivisionLeague(team.leagueId)) return team;

        const key = normClub(team.name);
        const standing = standingMap.get(team.id);
        const score = computeClubPrestigeScore(team, {
            recentLeagueTitles: recentLeagueMap.get(key) || 0,
            recentCupTitles: recentCupMap.get(key) || 0,
            recentContinentalTitles: recentContMap.get(key) || 0,
            leaguePosition: standing?.position,
            leagueSize: standing?.size,
            treasuryBalance: team.id === params.userTeamId ? params.userTreasuryBalance : undefined,
        });

        let nextTier: Team['tier'] = team.tier;
        const isCurrentChamp = currentSeasonChampions.has(team.id);

        // Hysteresis thresholds prevent year-to-year flip-flopping,
        // while a current league champion can jump directly to Mid or Top
        if (score >= 58) {
            nextTier = 'Top';
        } else if (team.tier === 'Lower' && (score >= 36 || isCurrentChamp)) {
            nextTier = 'Mid';
        } else if (team.tier === 'Mid') {
            if (score <= 22 && !isCurrentChamp) nextTier = 'Lower';
        } else if (team.tier === 'Top' && score <= 42 && !isCurrentChamp) {
            nextTier = 'Mid';
        }

        if (nextTier !== team.tier) {
            tierChanges.push({
                teamId: team.id,
                teamName: team.name,
                oldTier: team.tier,
                newTier: nextTier,
                prestigeScore: score,
                isUserClub: team.id === params.userTeamId,
            });
            return { ...team, tier: nextTier };
        }
        return team;
    });

    return { updatedTeams, tierChanges };
}

/**
 * Evaluates end-of-season fan approval, board confidence, and societary boosts
 * considering club tier, exact continental stage reached (e.g. losing Final vs Group Exit),
 * and historic first-ever continental qualification.
 */
export function evaluateSeasonPoliticalAndContinentalImpact(params: {
    team: Team;
    preProRelLeagueId: Team['leagueId'];
    workingCups: GameState['cups'];
    newSeasonCups: GameState['cups'];
    leagueTable: LeagueTableRow[];
    playerPosition: number;
    wasPromoted: boolean;
    wasRelegated: boolean;
    seasonHistory?: SeasonHistoryRecord[];
    membership: ClubMembership;
}): PoliticalSeasonImpact {
    const {
        team,
        preProRelLeagueId,
        workingCups,
        newSeasonCups,
        leagueTable,
        playerPosition,
        wasPromoted,
        wasRelegated,
        seasonHistory = [],
        membership,
    } = params;

    const leagueSize = Math.max(12, leagueTable.length || 20);
    const isSecondDiv = isSecondDivisionLeague(preProRelLeagueId);
    const tier = team.tier;

    let fanApprovalDelta = 0;
    let boardConfidenceDelta = 0;
    let updatedMembership = membership;
    let membershipDelta = 0;
    const membershipNotes: string[] = [];
    const headlineNotes: string[] = [];

    // 1. Tier-aware Domestic League Standing Evaluation
    if (wasRelegated) {
        fanApprovalDelta -= 22;
        boardConfidenceDelta -= 25;
    } else if (wasPromoted) {
        fanApprovalDelta += 18;
        boardConfidenceDelta += 18;
    } else if (isSecondDiv) {
        if (playerPosition <= 4) {
            fanApprovalDelta += 10;
            boardConfidenceDelta += 10;
        } else if (playerPosition <= Math.ceil(leagueSize * 0.5)) {
            fanApprovalDelta += 3;
            boardConfidenceDelta += 2;
        } else {
            fanApprovalDelta -= 6;
            boardConfidenceDelta -= 8;
        }
    } else if (tier === 'Top') {
        if (playerPosition === 1) { fanApprovalDelta += 14; boardConfidenceDelta += 12; }
        else if (playerPosition <= 4) { fanApprovalDelta += 6; boardConfidenceDelta += 5; }
        else if (playerPosition <= 7) { fanApprovalDelta -= 2; boardConfidenceDelta -= 3; }
        else { fanApprovalDelta -= 10; boardConfidenceDelta -= 12; }
    } else if (tier === 'Mid') {
        if (playerPosition <= 4) { fanApprovalDelta += 14; boardConfidenceDelta += 14; }
        else if (playerPosition <= 8) { fanApprovalDelta += 7; boardConfidenceDelta += 6; }
        else if (playerPosition <= Math.floor(leagueSize * 0.72)) { fanApprovalDelta += 1; boardConfidenceDelta += 0; }
        else { fanApprovalDelta -= 8; boardConfidenceDelta -= 9; }
    } else {
        // Lower / newly promoted club in 1st division
        if (playerPosition <= 6) { fanApprovalDelta += 18; boardConfidenceDelta += 16; }
        else if (playerPosition <= Math.floor(leagueSize * 0.65)) { fanApprovalDelta += 9; boardConfidenceDelta += 8; }
        else if (playerPosition < leagueSize - 2) { fanApprovalDelta += 4; boardConfidenceDelta += 4; }
        else { fanApprovalDelta -= 4; boardConfidenceDelta -= 5; }
    }

    // 2. Exact Continental Cup Stage Evaluation (Group Exit vs Final Loss vs Champion)
    let continentalCampaign: ContinentalCampaignResult | undefined;
    for (const key of MAJOR_CONTINENTAL_KEYS) {
        const cup = workingCups[key];
        const stage = getTeamCupStage(cup, team.id);
        if (stage !== 'NONE') {
            continentalCampaign = {
                competitionName: CONTINENTAL_LABELS[key],
                stage,
                isMajorContinental: true,
            };
            break;
        }
    }
    if (!continentalCampaign) {
        for (const key of SECONDARY_CONTINENTAL_KEYS) {
            const cup = workingCups[key];
            const stage = getTeamCupStage(cup, team.id);
            if (stage !== 'NONE') {
                continentalCampaign = {
                    competitionName: CONTINENTAL_LABELS[key],
                    stage,
                    isMajorContinental: false,
                };
                break;
            }
        }
    }

    if (continentalCampaign) {
        const { competitionName, stage, isMajorContinental } = continentalCampaign;
        if (stage === 'CHAMPION') {
            fanApprovalDelta += isMajorContinental ? 18 : 12;
            boardConfidenceDelta += isMajorContinental ? 18 : 12;
        } else if (stage === 'FINAL_LOSS') {
            if (tier === 'Top') {
                fanApprovalDelta += 2;
                boardConfidenceDelta += 2;
                headlineNotes.push(`Subcampeón de ${competitionName}: campaña competitiva hasta la final.`);
            } else {
                fanApprovalDelta += isMajorContinental ? 20 : 14;
                boardConfidenceDelta += isMajorContinental ? 18 : 13;
                const boost = applyMembershipEventBoost(updatedMembership, 'CONTINENTAL_WIN', `Finalista ${competitionName}`);
                updatedMembership = boost.updatedMembership;
                membershipDelta += boost.delta;
                if (boost.delta > 0) membershipNotes.push(`Final histórica ${competitionName}: +${boost.delta.toLocaleString()} socios`);
                headlineNotes.push(`¡Campaña memorable! Finalista de ${competitionName} siendo un club en crecimiento.`);
            }
        } else if (stage === 'SEMI_FINAL') {
            const pts = tier === 'Top' ? 3 : 13;
            fanApprovalDelta += pts;
            boardConfidenceDelta += pts;
        } else if (stage === 'QUARTER_FINAL' || stage === 'ROUND_16') {
            if (tier === 'Top') {
                fanApprovalDelta += stage === 'QUARTER_FINAL' ? 0 : -4;
                boardConfidenceDelta += stage === 'QUARTER_FINAL' ? 0 : -5;
            } else {
                const pts = stage === 'QUARTER_FINAL' ? 10 : 6;
                fanApprovalDelta += pts;
                boardConfidenceDelta += pts;
            }
        } else if (stage === 'GROUP_EXIT') {
            if (tier === 'Top') {
                fanApprovalDelta -= isMajorContinental ? 11 : 7;
                boardConfidenceDelta -= isMajorContinental ? 15 : 9;
                headlineNotes.push(`Golpe continental: eliminación temprana en fase de grupos de ${competitionName}.`);
            } else if (tier === 'Mid') {
                fanApprovalDelta -= 2;
                boardConfidenceDelta -= 2;
            } else {
                fanApprovalDelta += 3;
                boardConfidenceDelta += 3;
                headlineNotes.push(`Experiencia internacional valiosa en fase de grupos de ${competitionName}.`);
            }
        }
    }

    // 3. First-Time-Ever Continental Qualification ("Primera Vez en la Historia")
    const qualifiedLibertadores = Boolean(newSeasonCups.copaLibertadores?.groups?.some(g => g.teams.includes(team.id)));
    const qualifiedChampions = Boolean(newSeasonCups.championsLeague?.swissTable?.some(r => r.teamId === team.id));
    const qualifiedMajorNext = qualifiedLibertadores ? 'Copa Libertadores' : qualifiedChampions ? 'UEFA Champions League' : undefined;

    let firstTimeContinentalName: string | undefined;
    if (qualifiedMajorNext) {
        const hist = getClubHistoricalHonours(team.name);
        const hasHistoricalContinental =
            ((hist?.continentalCups || 0) + (hist?.intercontinental || 0)) > 0 ||
            (hist?.highlights || []).some(h => /libertadores|champions|sudamericana|europa/i.test(h));
        const hasSaveContinentalHistory =
            (team.trophyCabinet || []).some(t => /libertadores|champions/i.test(t.name)) ||
            seasonHistory.some(rec =>
                rec.userTeamId === team.id &&
                (rec.userPosition <= 4 || (rec.cupWinners || []).some(cw => normClub(cw.winnerName) === normClub(team.name) && /libertadores|champions/i.test(cw.cupName)))
            );

        if (!hasHistoricalContinental && !hasSaveContinentalHistory && (tier === 'Lower' || tier === 'Mid')) {
            firstTimeContinentalName = qualifiedMajorNext;
            fanApprovalDelta += 12;
            boardConfidenceDelta += 12;
            const res = applyMembershipEventBoost(updatedMembership, 'CUP_WIN', `Clasificación Histórica ${qualifiedMajorNext}`);
            updatedMembership = res.updatedMembership;
            membershipDelta += res.delta;
            if (res.delta > 0) membershipNotes.push(`1.ª vez en ${qualifiedMajorNext}: +${res.delta.toLocaleString()} socios`);
            headlineNotes.push(`¡HITO HISTÓRICO! ${team.name} clasifica por primera vez en su historia a la ${qualifiedMajorNext}.`);
        }
    }

    // 4. Dynasty Pressure: After chaining 3+ recent titles, expectations skyrocket
    const recentSeasonsForDynasty = (seasonHistory || []).slice(-3);
    const clubNorm = normClub(team.name);
    let recentTitlesWon = 0;
    for (const rec of recentSeasonsForDynasty) {
        if (rec.leagueChampion && normClub(rec.leagueChampion) === clubNorm) recentTitlesWon++;
        for (const cw of rec.cupWinners || []) {
            if (normClub(cw.winnerName) === clubNorm) recentTitlesWon++;
        }
    }
    if (recentTitlesWon >= 3 && tier === 'Top') {
        if (playerPosition >= 3) {
            fanApprovalDelta -= 5;
            boardConfidenceDelta -= 7;
            headlineNotes.push('Exigencia de Dinastía: la hinchada y la Junta esperaban defender el título de liga.');
        }
        if (continentalCampaign && (continentalCampaign.stage === 'GROUP_EXIT' || continentalCampaign.stage === 'ROUND_16')) {
            fanApprovalDelta -= 4;
            boardConfidenceDelta -= 6;
            headlineNotes.push(`Presión de Dinastía: la eliminación temprana en ${continentalCampaign.competitionName} desgasta el crédito político.`);
        }
    }

    return {
        fanApprovalDelta,
        boardConfidenceDelta,
        membership: updatedMembership,
        membershipDelta,
        membershipNotes,
        headlineNotes,
        firstTimeContinentalName,
        continentalCampaign,
    };
}

/**
 * Computes a team's live prestige score (0..100) from current save state.
 */
export function getLiveClubPrestigeScore(params: {
    team: Team;
    seasonHistory?: SeasonHistoryRecord[];
    leagueTables?: Partial<Record<LeagueId, LeagueTableRow[]>>;
    treasuryBalance?: number;
    isContinentalParticipant?: boolean;
}): number {
    const { team, seasonHistory = [], leagueTables = {}, treasuryBalance, isContinentalParticipant } = params;
    const recentSeasons = seasonHistory.slice(-4);
    const clubKey = normClub(team.name);
    let recentLeagueTitles = 0;
    let recentCupTitles = 0;
    let recentContinentalTitles = 0;
    for (const rec of recentSeasons) {
        if (normClub(rec.leagueChampion) === clubKey) {
            recentLeagueTitles++;
        } else if (rec.leagueChampions?.some(lc => normClub(lc.champion) === clubKey)) {
            recentLeagueTitles++;
        }
        for (const cw of rec.cupWinners || []) {
            if (normClub(cw.winnerName) === clubKey) {
                if (/libertadores|champions|sudamericana|europa|intercontinental|mundial/i.test(cw.cupName)) {
                    recentContinentalTitles++;
                } else {
                    recentCupTitles++;
                }
            }
        }
    }
    const table = leagueTables[team.leagueId as LeagueId] || [];
    const row = table.find(r => r.teamId === team.id);
    return computeClubPrestigeScore(team, {
        recentLeagueTitles,
        recentCupTitles,
        recentContinentalTitles,
        leaguePosition: row?.position,
        leagueSize: table.length,
        treasuryBalance,
        isContinentalParticipant,
    });
}

/**
 * Applies equivalent boom/maintenance/crisis economic rules to AI clubs at season end:
 * - Successful clubs (continental qualification, titles, top finishes) grow their budget & reinvest.
 * - Clubs with heavy wage bills & high infrastructure that miss continental cups and finish poorly
 *   suffer budget contractions and put high-wage veterans on the transfer list.
 */
export function applyAiClubsEconomicCycle(params: {
    teams: Team[];
    userTeamId: number;
    leagueTables: Partial<Record<LeagueId, LeagueTableRow[]>>;
    workingCups: Record<string, CupCompetition | undefined>;
}): Team[] {
    const { teams, userTeamId, leagueTables, workingCups } = params;

    const standingMap = new Map<number, { position: number; size: number }>();
    Object.values(leagueTables || {}).forEach(rows => {
        if (!Array.isArray(rows)) return;
        rows.forEach((r, idx) => standingMap.set(r.teamId, { position: idx + 1, size: rows.length }));
    });

    const continentalParticipants = new Set<number>();
    const cupWinners = new Set<number>();
    Object.entries(workingCups || {}).forEach(([key, cup]) => {
        if (!cup) return;
        if (cup.winnerId) cupWinners.add(cup.winnerId);
        if (MAJOR_CONTINENTAL_KEYS.includes(key as any) || SECONDARY_CONTINENTAL_KEYS.includes(key as any)) {
            cup.groups?.forEach(g => g.teams.forEach(id => continentalParticipants.add(id)));
            cup.swissTable?.forEach(r => continentalParticipants.add(r.teamId));
            cup.rounds?.forEach(r => r.fixtures?.forEach(f => {
                if (f.homeTeamId) continentalParticipants.add(f.homeTeamId);
                if (f.awayTeamId) continentalParticipants.add(f.awayTeamId);
            }));
        }
    });

    return teams.map(team => {
        if (team.id === userTeamId) return team;

        const scale = Math.max(0.18, getRegionalFinancialScale(team.leagueId));
        const standing = standingMap.get(team.id);
        const pos = standing?.position ?? 10;
        const size = standing?.size ?? 20;
        const inContinental = continentalParticipants.has(team.id);
        const wonCup = cupWinners.has(team.id);
        const wonLeague = pos === 1;

        const annualWages = (team.squad || []).reduce((s, p) => s + (p.wage || 0), 0) * 52;
        const avgFacLvl = team.facilities
            ? (team.facilities.trainingCenter.level + team.facilities.youthAcademy.level + team.facilities.medicalCenter.level + team.facilities.commercialComplex.level) / 4
            : 3;

        let growthMultiplier = 1.0;
        if (wonLeague || wonCup || (inContinental && pos <= Math.ceil(size * 0.25))) {
            growthMultiplier = 1.18 + (wonLeague ? 0.08 : 0) + (wonCup ? 0.06 : 0);
        } else if (inContinental || pos <= Math.ceil(size * 0.40)) {
            growthMultiplier = 1.05;
        } else if (pos > Math.floor(size * 0.60) && !inContinental) {
            // Heavy fixed infrastructure + missing international cups triggers real operating drain
            const infraDrag = avgFacLvl >= 7 ? 0.08 : avgFacLvl >= 5 ? 0.04 : 0;
            const wageDrag = annualWages > team.budget * 0.85 ? 0.07 : 0;
            growthMultiplier = Math.max(0.72, 0.88 - infraDrag - wageDrag);
        }

        const minFloor = Math.round(1_500_000 * scale);
        const maxCeil = Math.round((team.tier === 'Top' ? 320_000_000 : team.tier === 'Mid' ? 110_000_000 : 35_000_000) * scale);
        const nextBudget = Math.max(minFloor, Math.min(maxCeil, Math.round((team.budget || minFloor) * growthMultiplier)));
        const nextTransferBudget = Math.max(
            Math.round(minFloor * 0.4),
            Math.round(nextBudget * (growthMultiplier >= 1.1 ? 0.48 : growthMultiplier < 0.9 ? 0.22 : 0.35))
        );

        // Clubs entering financial contraction list 1-2 high-wage veterans to balance books
        let nextSquad = team.squad;
        if (growthMultiplier < 0.85 && team.squad.length > 18) {
            const veterans = team.squad
                .filter(p => (p.age ?? 25) >= 28 && !p.isTransferListed)
                .sort((a, b) => (b.wage || 0) - (a.wage || 0))
                .slice(0, 2);
            const listIds = new Set(veterans.map(v => v.id));
            if (listIds.size > 0) {
                nextSquad = team.squad.map(p => listIds.has(p.id) ? { ...p, isTransferListed: true } : p);
            }
        }

        // Prosperous AI clubs reinvest surplus into upgrading their infrastructure (up to tier cap)
        let nextFacilities = team.facilities;
        let finalBudget = nextBudget;
        const maxAiFacLevel = team.tier === 'Top' ? 10 : team.tier === 'Mid' ? 8 : 6;
        if (growthMultiplier >= 1.05 && nextFacilities && finalBudget >= minFloor * 4) {
            const facKeys = ['trainingCenter', 'youthAcademy', 'medicalCenter', 'commercialComplex'] as const;
            const mutableFac = { ...nextFacilities };
            let upgradedCount = 0;
            const sortedKeys = [...facKeys].sort(
                (a, b) => (mutableFac[a]?.level ?? 2) - (mutableFac[b]?.level ?? 2)
            );
            for (const fk of sortedKeys) {
                if (upgradedCount >= 2) break;
                const cur = mutableFac[fk];
                if (!cur || cur.level >= maxAiFacLevel) continue;
                const upgradeCost = Math.round(2_400_000 * (cur.level + 1) * scale);
                if (finalBudget - upgradeCost >= minFloor * 2) {
                    mutableFac[fk] = { ...cur, level: cur.level + 1 };
                    finalBudget -= upgradeCost;
                    upgradedCount++;
                }
            }
            if (upgradedCount > 0) {
                nextFacilities = mutableFac;
            }
        }

        return {
            ...team,
            budget: finalBudget,
            transferBudget: nextTransferBudget,
            facilities: nextFacilities,
            squad: nextSquad,
        };
    });
}
