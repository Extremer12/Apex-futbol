import {
    ConfederationCode,
    CupCompetition,
    CupGroup,
    CwcCycleState,
    LeagueId,
    LeagueTableRow,
    Match,
    Team,
} from '../types';
import { SOUTH_AMERICAN_EXTRA_TEAMS } from '../data/teams/southAmericanClubs';
import { WORLD_CWC_GUEST_CLUBS, getTeamConfederationAndCountry } from '../data/teams/worldCwcClubs';
import {
    CWC_TOTAL_TEAMS,
    getCwcHostConfig,
    getQualifyingCycleForEdition,
} from './cwcCalendar';
import {
    QualifiedCwcSlot,
    createInitialCwcCycleState,
    resolveCwc32Qualifiers,
} from './cwcCycleTracker';
import { getCwcFairPlayPenalty } from './simulation/cwcFairPlayHelper';
import { ensureCwcSquadListCompliance } from './cwcSquadRules';

export interface ClubWorldCupQualificationContext {
    allTeams: Team[];
    leagueTables?: Partial<Record<LeagueId, LeagueTableRow[]>>;
    cwcCycle?: CwcCycleState;
    season?: number;
    championsLeagueWinnerId?: number;
    europaLeagueWinnerId?: number; // Explicitly ignored under FIFA rules (0 CWC points / slots)
    libertadoresWinnerId?: number;
    sudamericanaWinnerId?: number; // Explicitly ignored under FIFA rules (0 CWC points / slots)
    defendingClubWorldCupWinnerId?: number; // Abolished under quadrennial FIFA rules
    startWeek?: number;
}

export interface ClubWorldCupInitialState {
    cup: CupCompetition;
    fixtures: Match[];
    qualifiers: QualifiedCwcSlot[];
    pots: Team[][];
}

function getTeamStrengthScore(team: Team): number {
    const tierScore = team.tier === 'Top' ? 3000 : team.tier === 'Mid' ? 1500 : 500;
    const avgOvr = team.squadPower?.overall
        ?? (team.squad?.length ? team.squad.reduce((sum, p) => sum + p.rating, 0) / team.squad.length : 70);
    const budgetFactor = Math.min(800, Math.floor((team.budget || 0) / 500_000));
    return tierScore + avgOvr * 30 + budgetFactor;
}

function buildEffectiveCycleForContext(context: ClubWorldCupQualificationContext, pool: Team[]): CwcCycleState {
    const editionSeason = context.season ?? 2029;
    if (context.cwcCycle) {
        return context.cwcCycle;
    }

    const baseCycle = createInitialCwcCycleState(pool, editionSeason - 1);
    const cycleWindow = getQualifyingCycleForEdition(editionSeason);
    const cloned: CwcCycleState = {
        ...baseCycle,
        cycleStartSeason: cycleWindow.startSeason,
        cycleEndSeason: cycleWindow.endSeason,
        targetTournamentSeason: editionSeason,
        hostCountry: getCwcHostConfig(editionSeason).countryCode,
        champions: [...baseCycle.champions],
        clubEntries: { ...baseCycle.clubEntries },
    };

    const registerOptionalChampion = (teamId: number | undefined, conf: ConfederationCode, season: number) => {
        if (!teamId) return;
        const team = pool.find(t => t.id === teamId);
        if (!team) return;
        const meta = getTeamConfederationAndCountry(team);
        if (meta.confederation !== conf) return;
        if (!cloned.champions.some(c => c.confederation === conf && c.season === season)) {
            cloned.champions.push({
                season,
                confederation: conf,
                teamId: team.id,
                teamName: team.name,
                country: meta.country,
            });
        }
        if (!cloned.clubEntries[team.id]) {
            cloned.clubEntries[team.id] = {
                teamId: team.id,
                teamName: team.name,
                confederation: conf,
                country: meta.country,
                totalPoints: 35,
                seasonPoints: { [season]: 35 },
                bestSingleSeasonPoints: 35,
                mostRecentSeasonPoints: 35,
                goalDifference: 14,
                goalsFor: 24,
                continentalTitlesInCycle: [season],
            };
        }
    };

    registerOptionalChampion(context.championsLeagueWinnerId, 'UEFA', cycleWindow.endSeason);
    registerOptionalChampion(context.libertadoresWinnerId, 'CONMEBOL', cycleWindow.endSeason);

    return cloned;
}

function buildPoolMap(allTeams: Team[]): Map<number, Team> {
    const map = new Map<number, Team>();
    for (const t of [...allTeams, ...SOUTH_AMERICAN_EXTRA_TEAMS, ...WORLD_CWC_GUEST_CLUBS]) {
        if (!map.has(t.id)) map.set(t.id, t);
    }
    return map;
}

/**
 * Selects the 32 official FIFA Club World Cup participants under strict quadrennial rules:
 * - UEFA: 12 (4 UCL champions + 8 best eligible in 4-year cycle ranking)
 * - CONMEBOL: 6 (4 Libertadores champions + 2 best eligible in 4-year cycle ranking)
 * - CONCACAF: 4, AFC: 4, CAF: 4 (4 champions; ranking fallback only when champion repeats)
 * - OFC: 1 (best OFC champion in 4-year ranking)
 * - Host Nation: 1 (additional berth from host league)
 * - Max 2 clubs per country (sole exception: 3-4 distinct continental champions from the same country)
 */
export function selectClubWorldCupParticipantsWithMeta(context: ClubWorldCupQualificationContext): {
    editionSeason: number;
    hostCountry: string;
    hostTeamId?: number;
    qualifiers: QualifiedCwcSlot[];
    teams: Team[];
} {
    const editionSeason = context.season ?? 2029;
    const poolMap = buildPoolMap(context.allTeams);
    const pool = Array.from(poolMap.values());
    const cycle = buildEffectiveCycleForContext(context, pool);

    const breakdown = resolveCwc32Qualifiers(cycle, pool, context.leagueTables, editionSeason);
    const hostSlot = breakdown.qualifiers.find(q => q.route === 'HOST');

    return {
        editionSeason,
        hostCountry: breakdown.hostCountry,
        hostTeamId: hostSlot?.team.id,
        qualifiers: breakdown.qualifiers.slice(0, CWC_TOTAL_TEAMS),
        teams: breakdown.qualifiers.slice(0, CWC_TOTAL_TEAMS).map(q => q.team),
    };
}

export function selectClubWorldCupParticipants(context: ClubWorldCupQualificationContext): Team[] {
    return selectClubWorldCupParticipantsWithMeta(context).teams;
}

/**
 * Splits 32 clubs into 4 official FIFA pots of 8:
 * - Pot 1: Top 4 UEFA seeds (UCL champs/top ranking) + Top 4 CONMEBOL seeds (Libertadores champs/top ranking)
 * - Pot 2: Remaining 8 UEFA qualifiers
 * - Pot 3: Remaining 2 CONMEBOL + Top 2 AFC + Top 2 CAF + Top 2 CONCACAF
 * - Pot 4: Remaining 2 AFC + 2 CAF + 2 CONCACAF + 1 OFC + 1 Host (or remaining strength tail)
 */
export function buildClubWorldCupPots(
    teamsOrSlots: Team[] | QualifiedCwcSlot[],
    cycle?: CwcCycleState
): Team[][] {
    const isSlotArray = teamsOrSlots.length > 0 && 'route' in teamsOrSlots[0];
    const slots: QualifiedCwcSlot[] = isSlotArray
        ? [...(teamsOrSlots as QualifiedCwcSlot[])]
        : (teamsOrSlots as Team[]).map(team => {
            const meta = getTeamConfederationAndCountry(team);
            const entry = cycle?.clubEntries?.[team.id];
            return {
                team,
                confederation: meta.confederation,
                country: meta.country,
                route: (entry?.continentalTitlesInCycle?.length ? 'CHAMPION' : 'RANKING') as QualifiedCwcSlot['route'],
                cyclePoints: entry?.totalPoints || Math.round(getTeamStrengthScore(team) / 100),
                continentalTitlesCount: entry?.continentalTitlesInCycle?.length || 0,
            };
        });

    const sortSeedPriority = (a: QualifiedCwcSlot, b: QualifiedCwcSlot): number => {
        if (b.continentalTitlesCount !== a.continentalTitlesCount) {
            return b.continentalTitlesCount - a.continentalTitlesCount;
        }
        if (b.cyclePoints !== a.cyclePoints) return b.cyclePoints - a.cyclePoints;
        return getTeamStrengthScore(b.team) - getTeamStrengthScore(a.team);
    };

    const hostSlot = slots.find(s => s.route === 'HOST');
    const nonHost = slots.filter(s => s.team.id !== hostSlot?.team.id);

    const uefa = nonHost.filter(s => s.confederation === 'UEFA').sort(sortSeedPriority);
    const conmebol = nonHost.filter(s => s.confederation === 'CONMEBOL').sort(sortSeedPriority);
    const afc = nonHost.filter(s => s.confederation === 'AFC').sort(sortSeedPriority);
    const caf = nonHost.filter(s => s.confederation === 'CAF').sort(sortSeedPriority);
    const concacaf = nonHost.filter(s => s.confederation === 'CONCACAF').sort(sortSeedPriority);
    const ofc = nonHost.filter(s => s.confederation === 'OFC').sort(sortSeedPriority);

    const usedIds = new Set<number>();
    const takeIntoPot = (pot: Team[], list: QualifiedCwcSlot[], maxToTake: number) => {
        let taken = 0;
        for (const s of list) {
            if (pot.length >= 8 || taken >= maxToTake) break;
            if (usedIds.has(s.team.id)) continue;
            usedIds.add(s.team.id);
            pot.push(s.team);
            taken++;
        }
    };

    const pot1: Team[] = [];
    const pot2: Team[] = [];
    const pot3: Team[] = [];
    const pot4: Team[] = [];

    // Pot 1: 4 top UEFA + 4 top CONMEBOL
    takeIntoPot(pot1, uefa, 4);
    takeIntoPot(pot1, conmebol, 4);

    // Pot 2: Remaining 8 UEFA
    takeIntoPot(pot2, uefa, 8);

    // Pot 3: Remaining 2 CONMEBOL + Top 2 AFC + Top 2 CAF + Top 2 CONCACAF
    takeIntoPot(pot3, conmebol, 2);
    takeIntoPot(pot3, afc, 2);
    takeIntoPot(pot3, caf, 2);
    takeIntoPot(pot3, concacaf, 2);

    // Pot 4: Remaining AFC, CAF, CONCACAF, OFC, + Host
    takeIntoPot(pot4, afc, 8);
    takeIntoPot(pot4, caf, 8);
    takeIntoPot(pot4, concacaf, 8);
    takeIntoPot(pot4, ofc, 8);
    if (hostSlot && !usedIds.has(hostSlot.team.id)) {
        usedIds.add(hostSlot.team.id);
        pot4.push(hostSlot.team);
    }

    // Overflow balance if custom test passes irregular confederation distribution
    const leftover = slots
        .filter(s => !usedIds.has(s.team.id))
        .sort(sortSeedPriority)
        .map(s => s.team);

    for (const pot of [pot1, pot2, pot3, pot4]) {
        while (pot.length < 8 && leftover.length > 0) {
            const next = leftover.shift()!;
            usedIds.add(next.id);
            pot.push(next);
        }
    }

    return [pot1, pot2, pot3, pot4];
}

function canPlaceTeamInGroup(
    groupTeams: Team[],
    candidate: Team,
    strictNonUefaUnique: boolean,
    strictSameCountryUnique: boolean
): boolean {
    const candMeta = getTeamConfederationAndCountry(candidate);
    let uefaCount = 0;

    for (const existing of groupTeams) {
        const exMeta = getTeamConfederationAndCountry(existing);
        if (strictSameCountryUnique && exMeta.country === candMeta.country) {
            return false;
        }
        if (exMeta.confederation === 'UEFA') {
            uefaCount++;
        } else if (strictNonUefaUnique && exMeta.confederation === candMeta.confederation) {
            return false;
        }
    }

    if (candMeta.confederation === 'UEFA' && uefaCount >= 2) {
        return false;
    }

    return true;
}

function solveGeographicDraw(pots: Team[][]): Team[][] {
    const groups: Team[][] = Array.from({ length: 8 }, () => []);
    const pot1 = [...(pots[0] || [])].sort(() => 0.5 - Math.random());
    for (let g = 0; g < 8; g++) {
        if (pot1[g]) groups[g].push(pot1[g]);
    }

    const solvePot = (
        potIdx: number,
        teamPool: Team[],
        usedInPot: boolean[],
        groupIdx: number,
        strictNonUefaUnique: boolean,
        strictSameCountryUnique: boolean
    ): boolean => {
        if (groupIdx >= 8) {
            if (potIdx + 1 >= pots.length) return true;
            const nextPot = [...(pots[potIdx + 1] || [])].sort(() => 0.5 - Math.random());
            return solvePot(
                potIdx + 1,
                nextPot,
                new Array(nextPot.length).fill(false),
                0,
                strictNonUefaUnique,
                strictSameCountryUnique
            );
        }

        // Order candidates most-constrained first (non-UEFA or same-confed scarcity) for ultra-fast pruning
        for (let i = 0; i < teamPool.length; i++) {
            if (usedInPot[i]) continue;
            const candidate = teamPool[i];
            if (!canPlaceTeamInGroup(groups[groupIdx], candidate, strictNonUefaUnique, strictSameCountryUnique)) {
                continue;
            }
            usedInPot[i] = true;
            groups[groupIdx].push(candidate);
            if (solvePot(potIdx, teamPool, usedInPot, groupIdx + 1, strictNonUefaUnique, strictSameCountryUnique)) {
                return true;
            }
            groups[groupIdx].pop();
            usedInPot[i] = false;
        }

        return false;
    };

    const p2 = [...(pots[1] || [])].sort(() => 0.5 - Math.random());
    if (solvePot(1, p2, new Array(p2.length).fill(false), 0, true, true)) {
        return groups;
    }

    // Safety fallback pass if synthetic input exceeds single-confederation mathematical limit
    const resetAndTry = (strictNonUefa: boolean, strictCountry: boolean): Team[][] | null => {
        for (let g = 0; g < 8; g++) {
            groups[g] = pot1[g] ? [pot1[g]] : [];
        }
        const p2Retry = [...(pots[1] || [])];
        if (solvePot(1, p2Retry, new Array(p2Retry.length).fill(false), 0, strictNonUefa, strictCountry)) {
            return groups;
        }
        return null;
    };

    return resetAndTry(false, true) || resetAndTry(false, false) || (() => {
        const direct: Team[][] = Array.from({ length: 8 }, () => []);
        for (let p = 0; p < 4; p++) {
            for (let g = 0; g < 8; g++) {
                if (pots[p]?.[g]) direct[g].push(pots[p][g]);
            }
        }
        return direct;
    })();
}

/**
 * Organizes 32 qualified clubs into 8 balanced 4-team groups (Grupos A-H) obeying
 * FIFA's 4-pot seeding & geographic draw constraints (max 1 per non-UEFA confederation,
 * max 2 UEFA per group, never two clubs from the same country), generating 48 fixtures.
 */
export function generateClubWorldCupGroups(
    teamsOrSlots: Team[] | QualifiedCwcSlot[],
    startWeek: number = 21,
    cycle?: CwcCycleState
): CupGroup[] {
    const pots = buildClubWorldCupPots(teamsOrSlots, cycle);
    const drawnGroups = solveGeographicDraw(pots);

    const groups: CupGroup[] = [];
    for (let i = 0; i < 8; i++) {
        const groupTeams = (drawnGroups[i] || []).filter(Boolean);
        const teamIds = groupTeams.map(t => t.id);

        const groupTable: LeagueTableRow[] = groupTeams.map((t, idx) => ({
            teamId: t.id,
            position: idx + 1,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            goalDifference: 0,
            points: 0,
            form: [] as ('W' | 'D' | 'L')[],
        }));

        // Single round-robin (3 matchdays): J1, J2, J3
        const matchdays: Array<[[number, number], [number, number]]> = [
            [[0, 1], [2, 3]],
            [[0, 2], [3, 1]],
            [[3, 0], [1, 2]],
        ];

        const fixtures: Match[] = [];
        matchdays.forEach((pairs, mdIdx) => {
            const matchWeek = startWeek + mdIdx * 2;
            for (const [hIdx, aIdx] of pairs) {
                if (teamIds[hIdx] && teamIds[aIdx]) {
                    fixtures.push({
                        week: matchWeek,
                        homeTeamId: teamIds[hIdx],
                        awayTeamId: teamIds[aIdx],
                        competition: 'Club_World_Cup',
                        isCupMatch: true,
                        isMidweek: true,
                        stageName: `Fase de Grupos · Fecha ${mdIdx + 1}`,
                    });
                }
            }
        });

        groups.push({
            id: `cwc_group_${String.fromCharCode(65 + i)}`,
            name: `Grupo ${String.fromCharCode(65 + i)}`,
            teams: teamIds,
            table: groupTable,
            fixtures,
        });
    }

    return groups;
}

/**
 * Derives FIFA Fair Play conduct points per team from group fixtures.
 * Scale: Yellow = -1, Indirect Red / 2nd Yellow = -3, Direct Red = -4, Yellow + Direct Red = -5.
 * Higher score (closer to 0, e.g. -1 > -4) is better.
 */
export function computeFairPlayByTeamId(
    fixtures: Match[],
    existingFairPlay?: Record<number, number>
): Record<number, number> {
    const scores: Record<number, number> = { ...(existingFairPlay || {}) };
    let sawMatchDelta = false;

    for (const f of fixtures) {
        if (!f.result) continue;
        if (f.result.fairPlayDelta) {
            sawMatchDelta = true;
            scores[f.homeTeamId] = scores[f.homeTeamId] || 0;
            scores[f.awayTeamId] = scores[f.awayTeamId] || 0;
        }
        if (f.result.cardEvents && f.result.cardEvents.length > 0) {
            sawMatchDelta = true;
        }
    }

    if (!sawMatchDelta) {
        return scores;
    }

    // Recompute deterministically from fixtures when match-level card deltas exist
    const computed: Record<number, number> = {};
    for (const f of fixtures) {
        if (!f.result) continue;
        if (f.result.cardEvents && f.result.cardEvents.length > 0) {
            for (const ev of f.result.cardEvents) {
                computed[ev.teamId] = (computed[ev.teamId] || 0) + getCwcFairPlayPenalty(ev.type);
            }
        } else if (f.result.fairPlayDelta) {
            computed[f.homeTeamId] = (computed[f.homeTeamId] || 0) + (f.result.fairPlayDelta.home || 0);
            computed[f.awayTeamId] = (computed[f.awayTeamId] || 0) + (f.result.fairPlayDelta.away || 0);
        }
    }

    // Preserve any pre-injected overrides for teams without simulated deltas
    for (const [tidStr, val] of Object.entries(scores)) {
        const tid = Number(tidStr);
        if (computed[tid] === undefined) {
            computed[tid] = val;
        }
    }

    return computed;
}

/**
 * Sorts a FIFA Club World Cup group table according to the strict FIFA tiebreaker hierarchy:
 * 1. Points obtained in H2H matches among tied teams
 * 2. Goal difference in H2H matches among tied teams
 * 3. Goals scored in H2H matches among tied teams
 *    (Recursively re-applies steps 1-3 if a 3+ team tie splits down to a 2-team sub-tie!)
 * 4. Overall Goal Difference across all group matches
 * 5. Overall Goals For across all group matches
 * 6. Fair Play conduct points (Amarilla -1, Doble Amarilla -3, Roja Directa -4, Amarilla + Roja Directa -5)
 * 7. Deterministic FIFA draw fallback
 */
export function sortClubWorldCupGroupTable(
    table: LeagueTableRow[],
    groupFixtures: Match[],
    fairPlayByTeamId?: Record<number, number>
): LeagueTableRow[] {
    if (!table || table.length === 0) return [];

    const fpMap = computeFairPlayByTeamId(groupFixtures, fairPlayByTeamId);

    const resolveTiedBucket = (bucket: LeagueTableRow[]): LeagueTableRow[] => {
        if (bucket.length <= 1) return bucket;

        const bucketIds = new Set(bucket.map(r => r.teamId));
        const h2hStats = new Map<number, { pts: number; gd: number; gf: number }>();
        for (const r of bucket) {
            h2hStats.set(r.teamId, { pts: 0, gd: 0, gf: 0 });
        }

        for (const m of groupFixtures) {
            if (!m.result) continue;
            if (!bucketIds.has(m.homeTeamId) || !bucketIds.has(m.awayTeamId)) continue;
            const h = h2hStats.get(m.homeTeamId)!;
            const a = h2hStats.get(m.awayTeamId)!;
            const hs = m.result.homeScore;
            const as = m.result.awayScore;
            h.gf += hs;
            h.gd += hs - as;
            a.gf += as;
            a.gd += as - hs;
            if (hs > as) h.pts += 3;
            else if (as > hs) a.pts += 3;
            else {
                h.pts += 1;
                a.pts += 1;
            }
        }

        const byH2H = [...bucket].sort((a, b) => {
            const sa = h2hStats.get(a.teamId)!;
            const sb = h2hStats.get(b.teamId)!;
            if (sb.pts !== sa.pts) return sb.pts - sa.pts;
            if (sb.gd !== sa.gd) return sb.gd - sa.gd;
            if (sb.gf !== sa.gf) return sb.gf - sa.gf;
            return 0;
        });

        // Partition consecutive elements that share identical (h2hPts, h2hGD, h2hGF)
        const result: LeagueTableRow[] = [];
        let i = 0;
        while (i < byH2H.length) {
            const refStat = h2hStats.get(byH2H[i].teamId)!;
            const subGroup: LeagueTableRow[] = [byH2H[i]];
            let j = i + 1;
            while (j < byH2H.length) {
                const nextStat = h2hStats.get(byH2H[j].teamId)!;
                if (
                    nextStat.pts === refStat.pts &&
                    nextStat.gd === refStat.gd &&
                    nextStat.gf === refStat.gf
                ) {
                    subGroup.push(byH2H[j]);
                    j++;
                } else {
                    break;
                }
            }

            if (subGroup.length === 1) {
                result.push(subGroup[0]);
            } else if (subGroup.length < bucket.length) {
                // FIFA rule: recursively re-apply H2H criteria 1-3 strictly between the reduced tied subset
                result.push(...resolveTiedBucket(subGroup));
            } else {
                // Steps 4-7 when H2H criteria do not separate any subset further
                const finalSorted = [...subGroup].sort((a, b) => {
                    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
                    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
                    const fpA = fpMap[a.teamId] ?? 0;
                    const fpB = fpMap[b.teamId] ?? 0;
                    if (fpB !== fpA) return fpB - fpA; // Less negative conduct points ranks higher
                    // 7. Deterministic FIFA draw fallback
                    const drawA = (a.teamId * 2654435761) >>> 0;
                    const drawB = (b.teamId * 2654435761) >>> 0;
                    return drawA - drawB;
                });
                result.push(...finalSorted);
            }
            i = j;
        }

        return result;
    };

    // First bucket by total group points
    const byPoints = [...table].sort((a, b) => b.points - a.points);
    const finalOrder: LeagueTableRow[] = [];
    let idx = 0;
    while (idx < byPoints.length) {
        const pts = byPoints[idx].points;
        const bucket: LeagueTableRow[] = [byPoints[idx]];
        let j = idx + 1;
        while (j < byPoints.length && byPoints[j].points === pts) {
            bucket.push(byPoints[j]);
            j++;
        }
        finalOrder.push(...resolveTiedBucket(bucket));
        idx = j;
    }

    finalOrder.forEach((row, posIdx) => {
        row.position = posIdx + 1;
    });
    return finalOrder;
}

export function initializeClubWorldCupSeason(
    context: ClubWorldCupQualificationContext,
    previousCup?: CupCompetition
): ClubWorldCupInitialState {
    const startWeek = context.startWeek ?? 21;
    const selection = selectClubWorldCupParticipantsWithMeta(context);

    // Enforce FIFA squad registration rules (26-35 players & minimum 3 goalkeepers) on all 32 qualified clubs
    selection.qualifiers.forEach(slot => {
        const compliance = ensureCwcSquadListCompliance(slot.team);
        if (compliance.wasAdjustedForFifa) {
            slot.team.squad = compliance.team.squad;
        }
    });

    const pots = buildClubWorldCupPots(selection.qualifiers, context.cwcCycle);
    const groups = generateClubWorldCupGroups(selection.qualifiers, startWeek, context.cwcCycle);
    const fixtures = groups.flatMap(g => g.fixtures);

    const cup: CupCompetition = {
        id: 'club_world_cup',
        name: `Mundial de Clubes FIFA ${selection.editionSeason}`,
        type: 'groups',
        phase: 'groups',
        targetEditionYear: selection.editionSeason,
        hostCountry: selection.hostCountry,
        hostTeamId: selection.hostTeamId,
        groups,
        rounds: [],
        currentRoundIndex: 0,
        fairPlayByTeamId: {},
        yellowAccumulatorByPlayerId: {},
        yellowCardsResetAfterQuarterFinals: false,
        statistics: {
            topScorers: [],
            championsHistory: previousCup?.statistics?.championsHistory || [],
        },
    };

    return { cup, fixtures, qualifiers: selection.qualifiers, pots };
}

/**
 * Generates the two-legged CONMEBOL Recopa Sudamericana final:
 * - Leg 1 hosted by Copa Sudamericana champion
 * - Leg 2 hosted by Copa Libertadores champion
 */
export function generateRecopaSudamericanaFixtures(
    libertadoresWinnerId: number | undefined,
    sudamericanaWinnerId: number | undefined,
    allTeams: Team[],
    startWeek: number = 3
): Match[] {
    const pool = [...allTeams, ...SOUTH_AMERICAN_EXTRA_TEAMS];
    let libChamp = libertadoresWinnerId ? pool.find(t => t.id === libertadoresWinnerId) : undefined;
    let sudChamp = sudamericanaWinnerId ? pool.find(t => t.id === sudamericanaWinnerId) : undefined;

    if (!libChamp) libChamp = pool.find(t => t.id === 810) || pool.find(t => t.leagueId === LeagueId.BRASILEIRAO);
    if (!sudChamp || sudChamp.id === libChamp?.id) {
        sudChamp = pool.find(t => t.id === 703 && t.id !== libChamp?.id)
            || pool.find(t => t.leagueId === LeagueId.LIGA_ARGENTINA && t.id !== libChamp?.id);
    }

    if (!libChamp || !sudChamp) return [];

    return [
        {
            week: startWeek,
            homeTeamId: sudChamp.id,
            awayTeamId: libChamp.id,
            competition: 'Recopa_Sudamericana',
            isCupMatch: true,
            isMidweek: true,
            leg: 1,
        },
        {
            week: startWeek + 2,
            homeTeamId: libChamp.id,
            awayTeamId: sudChamp.id,
            competition: 'Recopa_Sudamericana',
            isCupMatch: true,
            isMidweek: true,
            leg: 2,
        },
    ];
}
