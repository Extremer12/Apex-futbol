import {
    ConfederationCode,
    CupCompetition,
    CwcClubCycleEntry,
    CwcCycleChampionRecord,
    CwcCycleState,
    LeagueId,
    LeagueTableRow,
    Match,
    Team,
} from '../types';
import {
    CWC_CONFEDERATION_QUOTAS,
    CWC_FIFA_RANKING_POINTS,
    CWC_MAX_CLUBS_PER_COUNTRY,
    CWC_UEFA_RANKING_POINTS,
    getContributionCycleForSeason,
    getCwcHostConfig,
    isClubWorldCupSeason,
} from './cwcCalendar';
import { OFFICIAL_CONMEBOL_RANKING, OFFICIAL_UEFA_RANKING } from '../data/clubRankings';
import { WORLD_CWC_GUEST_CLUBS, getTeamConfederationAndCountry } from '../data/teams/worldCwcClubs';

function findTeamByFuzzyName(allTeams: Team[], rawName: string): Team | undefined {
    const clean = (s: string) =>
        s
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/\b(fc|cf|sc|club|de|ac|as)\b/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();

    const exact = allTeams.find(
        t => t.name.toLowerCase() === rawName.toLowerCase() || (t.shortName && t.shortName.toLowerCase() === rawName.toLowerCase())
    );
    if (exact) return exact;

    const target = clean(rawName);
    return allTeams.find(t => {
        const tn = clean(t.name);
        const sn = t.shortName ? clean(t.shortName) : '';
        return tn === target || sn === target || tn.includes(target) || target.includes(tn);
    });
}

function getNinetyMinuteScore(match: Match): { home: number; away: number } {
    if (!match.result) return { home: 0, away: 0 };
    if (match.result.ninetyMinScore) {
        return match.result.ninetyMinScore;
    }
    const pens = match.penalties || match.result.penalties;
    if (pens && match.result.homeScore === match.result.awayScore) {
        return { home: match.result.homeScore, away: match.result.awayScore };
    }
    return { home: match.result.homeScore, away: match.result.awayScore };
}

function getStageOrderRank(roundName: string): number {
    const lower = roundName.toLowerCase();
    if (lower.includes('phase 1') || lower.includes('fase 1') || lower.includes('phase 2') || lower.includes('fase 2') || lower.includes('phase 3') || lower.includes('fase 3') || lower.includes('prelim')) return -1;
    if (lower.includes('16vo') || lower.includes('playoff') || lower.includes('round 1')) return 0;
    if (lower.includes('round of 16') || lower.includes('octav')) return 1;
    if (lower.includes('quarter') || lower.includes('cuart')) return 2;
    if (lower.includes('semi')) return 3;
    if (lower.includes('final')) return 4;
    return -1;
}

function upsertClubEntry(
    entries: Record<number, CwcClubCycleEntry>,
    team: Team,
    season: number,
    seasonPoints: number,
    gdDelta: number,
    gfDelta: number,
    wonTitle: boolean
): void {
    const meta = getTeamConfederationAndCountry(team);
    const prev = entries[team.id];
    const nextSeasonMap: Record<number, number> = {
        ...(prev?.seasonPoints || {}),
        [season]: (prev?.seasonPoints?.[season] || 0) + seasonPoints,
    };

    const allSeasonScores = Object.values(nextSeasonMap);
    const totalPoints = allSeasonScores.reduce((sum, v) => sum + v, 0);
    const bestSingleSeasonPoints = allSeasonScores.length > 0 ? Math.max(...allSeasonScores) : 0;
    const sortedSeasons = Object.keys(nextSeasonMap).map(Number).sort((a, b) => b - a);
    const mostRecentSeasonPoints = sortedSeasons.length > 0 ? nextSeasonMap[sortedSeasons[0]] : 0;
    const titles = prev ? [...prev.continentalTitlesInCycle] : [];
    if (wonTitle && !titles.includes(season)) {
        titles.push(season);
    }

    entries[team.id] = {
        teamId: team.id,
        teamName: team.name,
        confederation: meta.confederation,
        country: meta.country,
        totalPoints,
        seasonPoints: nextSeasonMap,
        bestSingleSeasonPoints,
        mostRecentSeasonPoints,
        goalDifference: (prev?.goalDifference || 0) + gdDelta,
        goalsFor: (prev?.goalsFor || 0) + gfDelta,
        continentalTitlesInCycle: titles,
    };
}

function getLatestSeasonScore(entry: CwcClubCycleEntry, cycleEndSeason: number, cycleStartSeason: number): number {
    for (let y = cycleEndSeason; y >= cycleStartSeason; y--) {
        if (entry.seasonPoints[y] !== undefined) {
            return entry.seasonPoints[y];
        }
    }
    return entry.mostRecentSeasonPoints || 0;
}

/**
 * Official FIFA 4-year cycle ranking comparator with strict 4-tier tiebreak hierarchy:
 * 1. Total points accumulated in the 4-year cycle
 * 2. Highest single-season score achieved inside the cycle
 * 3. Score achieved in the most recent edition of the cycle
 * 4. Cumulative goal difference in the cycle
 * 5. Cumulative goals scored in the cycle
 */
export function compareCwcCycleEntries(
    a: CwcClubCycleEntry,
    b: CwcClubCycleEntry,
    cycleEndSeason: number,
    cycleStartSeason: number
): number {
    if (b.totalPoints !== a.totalPoints) return b.totalPoints - a.totalPoints;
    if (b.bestSingleSeasonPoints !== a.bestSingleSeasonPoints) return b.bestSingleSeasonPoints - a.bestSingleSeasonPoints;

    const latestB = getLatestSeasonScore(b, cycleEndSeason, cycleStartSeason);
    const latestA = getLatestSeasonScore(a, cycleEndSeason, cycleStartSeason);
    if (latestB !== latestA) return latestB - latestA;

    if (b.goalDifference !== a.goalDifference) return b.goalDifference - a.goalDifference;
    if (b.goalsFor !== a.goalsFor) return b.goalsFor - a.goalsFor;
    return a.teamId - b.teamId;
}

/**
 * Creates the initial 4-year qualification cycle state when starting a career (2026).
 * Seeds 2025 (Year 1 of the 2025-2028 cycle feeding the 2029 Club World Cup) with
 * authentic continental champions & balanced UEFA/FIFA formula coefficients.
 */
export function createInitialCwcCycleState(allTeams: Team[], startSeason: number = 2026): CwcCycleState {
    const contrib = getContributionCycleForSeason(startSeason);
    const hostConfig = getCwcHostConfig(contrib.targetTournamentSeason);

    const cycle: CwcCycleState = {
        cycleStartSeason: contrib.cycleStartSeason,
        cycleEndSeason: contrib.cycleEndSeason,
        targetTournamentSeason: contrib.targetTournamentSeason,
        hostCountry: hostConfig.countryCode,
        champions: [],
        clubEntries: {},
        archivedCycles: [],
    };

    // Only pre-seed 2025 inaugural cycle year if starting inside 2026..2028
    if (contrib.cycleStartSeason !== 2025) {
        return cycle;
    }

    const teamMap = new Map<number, Team>(allTeams.map(t => [t.id, t]));
    const seedSeason = 2025;

    // 1. Seed UEFA 2025 baseline points (UEFA formula scale: max ~36-40 in one great campaign)
    const uefaChamp2025 = findTeamByFuzzyName(allTeams, 'Paris Saint-Germain') || allTeams.find(t => t.leagueId === LeagueId.LIGUE_1);
    OFFICIAL_UEFA_RANKING.slice(0, 32).forEach((item, idx) => {
        const team = findTeamByFuzzyName(allTeams, item.teamName);
        if (!team) return;
        const isChamp = uefaChamp2025?.id === team.id;
        const pts = isChamp ? 34 : Math.max(8, Math.round(31 - idx * 0.7));
        const gf = Math.max(8, Math.round(pts * 0.72));
        const gd = isChamp ? 18 : Math.max(-4, Math.round(14 - idx * 0.6));
        upsertClubEntry(cycle.clubEntries, team, seedSeason, pts, gd, gf, isChamp);
    });
    if (uefaChamp2025) {
        const meta = getTeamConfederationAndCountry(uefaChamp2025);
        cycle.champions.push({
            season: seedSeason,
            confederation: 'UEFA',
            teamId: uefaChamp2025.id,
            teamName: uefaChamp2025.name,
            country: meta.country,
        });
    }

    // 2. Seed CONMEBOL 2025 baseline points (FIFA standard formula scale: max ~48-54)
    const libChamp2025 = findTeamByFuzzyName(allTeams, 'Flamengo') || allTeams.find(t => t.leagueId === LeagueId.BRASILEIRAO);
    OFFICIAL_CONMEBOL_RANKING.slice(0, 28).forEach((item, idx) => {
        const team = findTeamByFuzzyName(allTeams, item.teamName);
        if (!team) return;
        const isChamp = libChamp2025?.id === team.id;
        const pts = isChamp ? 46 : Math.max(6, Math.round(38 - idx * 1.1));
        const gf = Math.max(5, Math.round(pts * 0.62));
        const gd = isChamp ? 20 : Math.max(-6, Math.round(14 - idx * 0.75));
        upsertClubEntry(cycle.clubEntries, team, seedSeason, pts, gd, gf, isChamp);
    });
    if (libChamp2025) {
        const meta = getTeamConfederationAndCountry(libChamp2025);
        cycle.champions.push({
            season: seedSeason,
            confederation: 'CONMEBOL',
            teamId: libChamp2025.id,
            teamName: libChamp2025.name,
            country: meta.country,
        });
    }

    // 3. Seed CONCACAF 2025 (Liga MX + MLS top clubs)
    const concacafSeeds = [
        { name: 'Cruz Azul', pts: 42, champ: true },
        { name: 'Club América', pts: 34, champ: false },
        { name: 'CF Monterrey', pts: 29, champ: false },
        { name: 'Tigres UANL', pts: 27, champ: false },
        { name: 'Inter Miami CF', pts: 31, champ: false },
        { name: 'Columbus Crew', pts: 25, champ: false },
        { name: 'LAFC', pts: 23, champ: false },
        { name: 'Seattle Sounders FC', pts: 20, champ: false },
    ];
    concacafSeeds.forEach((seed, idx) => {
        const team = findTeamByFuzzyName(allTeams, seed.name);
        if (!team) return;
        upsertClubEntry(cycle.clubEntries, team, seedSeason, seed.pts, 14 - idx * 2, Math.round(seed.pts * 0.6), seed.champ);
        if (seed.champ) {
            const meta = getTeamConfederationAndCountry(team);
            cycle.champions.push({
                season: seedSeason,
                confederation: 'CONCACAF',
                teamId: team.id,
                teamName: team.name,
                country: meta.country,
            });
        }
    });

    // 4. Seed AFC, CAF, OFC 2025 from guest club pool
    const guest2025Scores: Record<number, { pts: number; champ?: boolean }> = {
        9503: { pts: 44, champ: true }, // Al-Ahli Saudi FC
        9501: { pts: 37 },              // Al-Hilal SFC
        9502: { pts: 31 },              // Al-Nassr FC
        9505: { pts: 27 },              // Ulsan HD FC
        9504: { pts: 24 },              // Urawa Red Diamonds
        9507: { pts: 28 },              // Kawasaki Frontale
        9506: { pts: 21 },              // Al-Ain FC
        9508: { pts: 20 },              // Al-Sadd SC
        9515: { pts: 41, champ: true }, // Pyramids FC
        9511: { pts: 35 },              // Al Ahly SC
        9513: { pts: 32 },              // Mamelodi Sundowns
        9512: { pts: 28 },              // Espérance de Tunis
        9514: { pts: 23 },              // Wydad AC
        9516: { pts: 19 },              // Raja CA
        9517: { pts: 16 },              // TP Mazembe
        9521: { pts: 36, champ: true }, // Auckland City FC
        9522: { pts: 18 },              // Wellington Olympic
        9523: { pts: 12 },              // AS Pirae
    };

    for (const guest of WORLD_CWC_GUEST_CLUBS) {
        const team = teamMap.get(guest.id) || guest;
        const spec = guest2025Scores[guest.id] || { pts: 15 };
        upsertClubEntry(
            cycle.clubEntries,
            team,
            seedSeason,
            spec.pts,
            Math.max(0, Math.round(spec.pts * 0.35)),
            Math.round(spec.pts * 0.55),
            Boolean(spec.champ)
        );
        if (spec.champ) {
            cycle.champions.push({
                season: seedSeason,
                confederation: guest.confederation,
                teamId: team.id,
                teamName: team.name,
                country: guest.country,
            });
        }
    }

    return cycle;
}

function getDeterministicScoreWeight(team: Team, season: number, tablePosBonus = 0): number {
    const avgOvr = team.squadPower?.overall
        ?? (team.squad?.length ? team.squad.reduce((s, p) => s + p.rating, 0) / team.squad.length : 72);
    const tierBonus = team.tier === 'Top' ? 12 : team.tier === 'Mid' ? 6 : 0;
    const jitter = ((team.id * 37 + season * 97) % 19) - 9;
    return avgOvr * 2 + tierBonus + tablePosBonus + jitter;
}

function simulateSecondaryConfederationSeason(
    confederation: 'CONCACAF' | 'AFC' | 'CAF' | 'OFC',
    participants: Array<{ team: Team; bonus: number }>,
    season: number,
    entries: Record<number, CwcClubCycleEntry>,
    champions: CwcCycleChampionRecord[]
): void {
    if (participants.length === 0) return;
    const ranked = [...participants]
        .map(p => ({ ...p, weight: getDeterministicScoreWeight(p.team, season, p.bonus) + Math.random() * 14 }))
        .sort((a, b) => b.weight - a.weight);

    const championTeam = ranked[0].team;
    const champMeta = getTeamConfederationAndCountry(championTeam);
    champions.push({
        season,
        confederation,
        teamId: championTeam.id,
        teamName: championTeam.name,
        country: champMeta.country,
    });

    ranked.forEach((item, idx) => {
        const isChamp = idx === 0;
        const isFinalist = idx === 1;
        const isSemi = idx <= 3;
        const isQf = idx <= 7;
        const isR16 = idx <= 11;

        let pts = CWC_FIFA_RANKING_POINTS.GROUP_STAGE_PARTICIPATION;
        let wins = 0;
        let draws = 0;

        if (isChamp) {
            pts += 12 + CWC_FIFA_RANKING_POINTS.KNOCKOUT_ROUND_REACHED * 4;
            wins = 9;
            draws = 3;
        } else if (isFinalist) {
            pts += 9 + CWC_FIFA_RANKING_POINTS.KNOCKOUT_ROUND_REACHED * 4;
            wins = 7;
            draws = 3;
        } else if (isSemi) {
            pts += CWC_FIFA_RANKING_POINTS.KNOCKOUT_ROUND_REACHED * 3;
            wins = 6;
            draws = 2;
        } else if (isQf) {
            pts += CWC_FIFA_RANKING_POINTS.KNOCKOUT_ROUND_REACHED * 2;
            wins = 4;
            draws = 2;
        } else if (isR16) {
            pts += CWC_FIFA_RANKING_POINTS.KNOCKOUT_ROUND_REACHED;
            wins = 3;
            draws = 1;
        } else {
            wins = 1;
            draws = 2;
        }

        pts += wins * CWC_FIFA_RANKING_POINTS.WIN_90M + draws * CWC_FIFA_RANKING_POINTS.DRAW_90M;
        const gf = wins * 2 + draws + 3;
        const gd = isChamp ? 16 : isFinalist ? 10 : isSemi ? 6 : isQf ? 2 : -3;
        upsertClubEntry(entries, item.team, season, pts, gd, gf, isChamp);
    });
}

/**
 * Computes UEFA (Champions League only, EL = 0 pts) and CONMEBOL (Libertadores from Groups onwards, Sudamericana = 0 pts)
 * 4-year cycle points + simulates CONCACAF/AFC/CAF/OFC continental cups for `completedSeason`.
 */
export function recordContinentalSeasonIntoCycle(
    prevCycle: CwcCycleState,
    cups: GameStateCupsSubset,
    leagueTables: Partial<Record<LeagueId, LeagueTableRow[]>>,
    allTeams: Team[],
    completedSeason: number
): CwcCycleState {
    const teamMap = new Map<number, Team>(allTeams.map(t => [t.id, t]));
    const nextEntries: Record<number, CwcClubCycleEntry> = { ...prevCycle.clubEntries };
    const nextChampions: CwcCycleChampionRecord[] = prevCycle.champions.filter(c => c.season !== completedSeason);

    // -------------------------------------------------------------------------
    // 1. UEFA CHAMPIONS LEAGUE ONLY (UEFA Coefficient: 2W / 1D / 4 LeaguePhase / 5 R16 / 1 QF-SF-F)
    //    (UEFA Europa League explicitly grants 0 CWC points)
    // -------------------------------------------------------------------------
    const ucl = cups.championsLeague;
    if (ucl) {
        const uclPts = new Map<number, { pts: number; gd: number; gf: number }>();
        const addUcl = (id: number, pts: number, gd = 0, gf = 0) => {
            const cur = uclPts.get(id) || { pts: 0, gd: 0, gf: 0 };
            uclPts.set(id, { pts: cur.pts + pts, gd: cur.gd + gd, gf: cur.gf + gf });
        };

        // +4 for League Phase participation
        (ucl.swissTable || []).forEach(r => addUcl(r.teamId, CWC_UEFA_RANKING_POINTS.LEAGUE_PHASE_PARTICIPATION));

        // 90' match points in League Phase
        (ucl.swissFixtures || []).forEach(m => {
            if (!m.result) return;
            const s = getNinetyMinuteScore(m);
            if (s.home > s.away) {
                addUcl(m.homeTeamId, CWC_UEFA_RANKING_POINTS.WIN_90M, s.home - s.away, s.home);
                addUcl(m.awayTeamId, CWC_UEFA_RANKING_POINTS.LOSS_90M, s.away - s.home, s.away);
            } else if (s.away > s.home) {
                addUcl(m.awayTeamId, CWC_UEFA_RANKING_POINTS.WIN_90M, s.away - s.home, s.away);
                addUcl(m.homeTeamId, CWC_UEFA_RANKING_POINTS.LOSS_90M, s.home - s.away, s.home);
            } else {
                addUcl(m.homeTeamId, CWC_UEFA_RANKING_POINTS.DRAW_90M, 0, s.home);
                addUcl(m.awayTeamId, CWC_UEFA_RANKING_POINTS.DRAW_90M, 0, s.away);
            }
        });

        const roundParticipants = { r16: new Set<number>(), qf: new Set<number>(), sf: new Set<number>(), final: new Set<number>() };
        (ucl.seededTeamIds || []).forEach(id => roundParticipants.r16.add(id));

        (ucl.rounds || []).forEach(round => {
            const rank = getStageOrderRank(round.name || '');
            if (rank < 1) return; // Skip preliminary Playoffs 16vos

            const allMatches = [...(round.fixtures || []), ...(round.secondLegFixtures || [])];
            allMatches.forEach(m => {
                if (rank === 1) { roundParticipants.r16.add(m.homeTeamId); roundParticipants.r16.add(m.awayTeamId); }
                if (rank === 2) { roundParticipants.qf.add(m.homeTeamId); roundParticipants.qf.add(m.awayTeamId); }
                if (rank === 3) { roundParticipants.sf.add(m.homeTeamId); roundParticipants.sf.add(m.awayTeamId); }
                if (rank === 4) { roundParticipants.final.add(m.homeTeamId); roundParticipants.final.add(m.awayTeamId); }

                if (m.result) {
                    const s = getNinetyMinuteScore(m);
                    if (s.home > s.away) {
                        addUcl(m.homeTeamId, CWC_UEFA_RANKING_POINTS.WIN_90M, s.home - s.away, s.home);
                        addUcl(m.awayTeamId, CWC_UEFA_RANKING_POINTS.LOSS_90M, s.away - s.home, s.away);
                    } else if (s.away > s.home) {
                        addUcl(m.awayTeamId, CWC_UEFA_RANKING_POINTS.WIN_90M, s.away - s.home, s.away);
                        addUcl(m.homeTeamId, CWC_UEFA_RANKING_POINTS.LOSS_90M, s.home - s.away, s.home);
                    } else {
                        addUcl(m.homeTeamId, CWC_UEFA_RANKING_POINTS.DRAW_90M, 0, s.home);
                        addUcl(m.awayTeamId, CWC_UEFA_RANKING_POINTS.DRAW_90M, 0, s.away);
                    }
                }
            });
        });

        roundParticipants.r16.forEach(id => addUcl(id, CWC_UEFA_RANKING_POINTS.ROUND_OF_16_BONUS));
        roundParticipants.qf.forEach(id => addUcl(id, CWC_UEFA_RANKING_POINTS.SUBSEQUENT_ROUND_BONUS));
        roundParticipants.sf.forEach(id => addUcl(id, CWC_UEFA_RANKING_POINTS.SUBSEQUENT_ROUND_BONUS));
        roundParticipants.final.forEach(id => addUcl(id, CWC_UEFA_RANKING_POINTS.SUBSEQUENT_ROUND_BONUS));

        const uclWinnerId = ucl.winnerId;
        uclPts.forEach((stat, tid) => {
            const team = teamMap.get(tid);
            if (team) {
                upsertClubEntry(nextEntries, team, completedSeason, stat.pts, stat.gd, stat.gf, tid === uclWinnerId);
            }
        });
        if (uclWinnerId) {
            const winTeam = teamMap.get(uclWinnerId);
            if (winTeam) {
                const meta = getTeamConfederationAndCountry(winTeam);
                nextChampions.push({
                    season: completedSeason,
                    confederation: 'UEFA',
                    teamId: winTeam.id,
                    teamName: winTeam.name,
                    country: meta.country,
                });
            }
        }
    }

    // -------------------------------------------------------------------------
    // 2. CONMEBOL LIBERTADORES ONLY (Standard FIFA Formula: 3W / 1D / +3 Group / +3 per KO Round)
    //    (Preliminary phases 1-3 & Copa Sudamericana explicitly grant 0 CWC points)
    // -------------------------------------------------------------------------
    const lib = cups.copaLibertadores;
    if (lib) {
        const libPts = new Map<number, { pts: number; gd: number; gf: number }>();
        const addLib = (id: number, pts: number, gd = 0, gf = 0) => {
            const cur = libPts.get(id) || { pts: 0, gd: 0, gf: 0 };
            libPts.set(id, { pts: cur.pts + pts, gd: cur.gd + gd, gf: cur.gf + gf });
        };

        (lib.groups || []).forEach(g => {
            (g.teams || []).forEach(tid => addLib(tid, CWC_FIFA_RANKING_POINTS.GROUP_STAGE_PARTICIPATION));
            (g.fixtures || []).forEach(m => {
                if (!m.result) return;
                const s = getNinetyMinuteScore(m);
                if (s.home > s.away) {
                    addLib(m.homeTeamId, CWC_FIFA_RANKING_POINTS.WIN_90M, s.home - s.away, s.home);
                    addLib(m.awayTeamId, CWC_FIFA_RANKING_POINTS.LOSS_90M, s.away - s.home, s.away);
                } else if (s.away > s.home) {
                    addLib(m.awayTeamId, CWC_FIFA_RANKING_POINTS.WIN_90M, s.away - s.home, s.away);
                    addLib(m.homeTeamId, CWC_FIFA_RANKING_POINTS.LOSS_90M, s.home - s.away, s.home);
                } else {
                    addLib(m.homeTeamId, CWC_FIFA_RANKING_POINTS.DRAW_90M, 0, s.home);
                    addLib(m.awayTeamId, CWC_FIFA_RANKING_POINTS.DRAW_90M, 0, s.away);
                }
            });
        });

        const libRoundClubs: Record<number, Set<number>> = { 1: new Set(), 2: new Set(), 3: new Set(), 4: new Set() };
        (lib.rounds || []).forEach(round => {
            const rank = getStageOrderRank(round.name || '');
            if (rank < 1) return; // Preliminary Phases 1-3 grant 0 points
            const allMatches = [...(round.fixtures || []), ...(round.secondLegFixtures || [])];
            allMatches.forEach(m => {
                libRoundClubs[rank]?.add(m.homeTeamId);
                libRoundClubs[rank]?.add(m.awayTeamId);
                if (m.result) {
                    const s = getNinetyMinuteScore(m);
                    if (s.home > s.away) {
                        addLib(m.homeTeamId, CWC_FIFA_RANKING_POINTS.WIN_90M, s.home - s.away, s.home);
                        addLib(m.awayTeamId, CWC_FIFA_RANKING_POINTS.LOSS_90M, s.away - s.home, s.away);
                    } else if (s.away > s.home) {
                        addLib(m.awayTeamId, CWC_FIFA_RANKING_POINTS.WIN_90M, s.away - s.home, s.away);
                        addLib(m.homeTeamId, CWC_FIFA_RANKING_POINTS.LOSS_90M, s.home - s.away, s.home);
                    } else {
                        addLib(m.homeTeamId, CWC_FIFA_RANKING_POINTS.DRAW_90M, 0, s.home);
                        addLib(m.awayTeamId, CWC_FIFA_RANKING_POINTS.DRAW_90M, 0, s.away);
                    }
                }
            });
        });

        [1, 2, 3, 4].forEach(rank => {
            libRoundClubs[rank]?.forEach(id => addLib(id, CWC_FIFA_RANKING_POINTS.KNOCKOUT_ROUND_REACHED));
        });

        const libWinnerId = lib.winnerId;
        libPts.forEach((stat, tid) => {
            const team = teamMap.get(tid);
            if (team) {
                upsertClubEntry(nextEntries, team, completedSeason, stat.pts, stat.gd, stat.gf, tid === libWinnerId);
            }
        });
        if (libWinnerId) {
            const winTeam = teamMap.get(libWinnerId);
            if (winTeam) {
                const meta = getTeamConfederationAndCountry(winTeam);
                nextChampions.push({
                    season: completedSeason,
                    confederation: 'CONMEBOL',
                    teamId: winTeam.id,
                    teamName: winTeam.name,
                    country: meta.country,
                });
            }
        }
    }

    // -------------------------------------------------------------------------
    // 3. CONCACAF, AFC, CAF, OFC annual continental champions & FIFA points
    // -------------------------------------------------------------------------
    const pickLeagueTopWithBonus = (leagueId: LeagueId, count: number) => {
        const rows = leagueTables[leagueId];
        if (rows && rows.length > 0) {
            return rows.slice(0, count).map((r, i) => {
                const team = teamMap.get(r.teamId);
                return team ? { team, bonus: Math.max(0, 12 - i * 2) } : null;
            }).filter(Boolean) as Array<{ team: Team; bonus: number }>;
        }
        return allTeams
            .filter(t => t.leagueId === leagueId)
            .slice(0, count)
            .map(team => ({ team, bonus: 4 }));
    };

    const concacafParticipants = [
        ...pickLeagueTopWithBonus(LeagueId.LIGA_MX, 6),
        ...pickLeagueTopWithBonus(LeagueId.MLS, 6),
    ];
    simulateSecondaryConfederationSeason('CONCACAF', concacafParticipants, completedSeason, nextEntries, nextChampions);

    const afcTeams = allTeams.filter(t => getTeamConfederationAndCountry(t).confederation === 'AFC');
    simulateSecondaryConfederationSeason(
        'AFC',
        afcTeams.map(team => ({ team, bonus: team.tier === 'Top' ? 10 : 4 })),
        completedSeason,
        nextEntries,
        nextChampions
    );

    const cafTeams = allTeams.filter(t => getTeamConfederationAndCountry(t).confederation === 'CAF');
    simulateSecondaryConfederationSeason(
        'CAF',
        cafTeams.map(team => ({ team, bonus: team.tier === 'Top' ? 10 : 4 })),
        completedSeason,
        nextEntries,
        nextChampions
    );

    const ofcTeams = allTeams.filter(t => getTeamConfederationAndCountry(t).confederation === 'OFC');
    simulateSecondaryConfederationSeason(
        'OFC',
        ofcTeams.map(team => ({ team, bonus: team.id === 9521 ? 18 : 2 })),
        completedSeason,
        nextEntries,
        nextChampions
    );

    return {
        ...prevCycle,
        champions: nextChampions,
        clubEntries: nextEntries,
    };
}

export interface GameStateCupsSubset {
    championsLeague?: CupCompetition;
    copaLibertadores?: CupCompetition;
    clubWorldCup?: CupCompetition;
}

/**
 * Transitions the 4-year CWC cycle ledger cleanly when finishing `completedSeason`:
 * - Qualifying seasons (2026, 2027, 2028): accumulate completed season into active cycle (2025-2028 -> 2029).
 * - Tournament season (2029): archives completed 2029 CWC edition winner/qualifiers, resets fresh cycle (2029-2032 -> 2033),
 *   and records 2029's continental campaigns into that new cycle.
 */
export function advanceCwcCycleAtSeasonEnd(
    prevCycle: CwcCycleState | undefined,
    cups: GameStateCupsSubset,
    leagueTables: Partial<Record<LeagueId, LeagueTableRow[]>>,
    allTeams: Team[],
    completedSeason: number
): CwcCycleState {
    const baseCycle = prevCycle || createInitialCwcCycleState(allTeams, completedSeason);

    if (isClubWorldCupSeason(completedSeason)) {
        const qualifiedIds = new Set<number>();
        (cups.clubWorldCup?.groups || []).forEach(g => g.teams.forEach(id => qualifiedIds.add(id)));
        const winnerId = cups.clubWorldCup?.winnerId;
        const winnerTeam = winnerId ? allTeams.find(t => t.id === winnerId) : undefined;

        const archived = [
            {
                targetTournamentSeason: baseCycle.targetTournamentSeason,
                hostCountry: baseCycle.hostCountry,
                winnerTeamId: winnerId,
                winnerTeamName: winnerTeam?.name,
                qualifiedTeamIds: Array.from(qualifiedIds),
                champions: [...baseCycle.champions],
            },
            ...(baseCycle.archivedCycles || []),
        ].slice(0, 12);

        const nextTargetEdition = completedSeason + 4;
        const nextHost = getCwcHostConfig(nextTargetEdition);
        const freshCycle: CwcCycleState = {
            cycleStartSeason: completedSeason,
            cycleEndSeason: completedSeason + 3,
            targetTournamentSeason: nextTargetEdition,
            hostCountry: nextHost.countryCode,
            champions: [],
            clubEntries: {},
            archivedCycles: archived,
        };

        return recordContinentalSeasonIntoCycle(freshCycle, cups, leagueTables, allTeams, completedSeason);
    }

    return recordContinentalSeasonIntoCycle(baseCycle, cups, leagueTables, allTeams, completedSeason);
}

export interface QualifiedCwcSlot {
    team: Team;
    confederation: ConfederationCode;
    country: string;
    route: 'CHAMPION' | 'RANKING' | 'HOST';
    cyclePoints: number;
    continentalTitlesCount: number;
}

export interface CwcConfederationProjectionRow {
    entry: CwcClubCycleEntry;
    team?: Team;
    status: 'QUALIFIED_CHAMPION' | 'QUALIFIED_RANKING' | 'QUALIFIED_HOST' | 'BLOCKED_COUNTRY_CAP' | 'OUTSIDE_CUTOFF';
    rankInConfederation: number;
}

export interface Cwc32QualificationBreakdown {
    editionSeason: number;
    hostCountry: string;
    qualifiers: QualifiedCwcSlot[];
    byConfederation: Record<ConfederationCode, CwcConfederationProjectionRow[]>;
    countryCounts: Record<string, number>;
}

/**
 * Resolves the exact 32 qualifiers (or live projection during qualifying cycle 2026-2028)
 * obeying every FIFA rule:
 * - 12 UEFA (4 UCL + 8 ranking)
 * - 6 CONMEBOL (4 Lib + 2 ranking)
 * - 4 CONCACAF, 4 AFC, 4 CAF (champions + repeat champion spillover to ranking, NEVER runner-up)
 * - 1 OFC (best OFC champion in 4-year ranking)
 * - Strict 2-per-country cap (sole exception: 3 or 4 distinct continental champions from the same country)
 * - +1 Host Country slot (additional berth from host league; never unlocks extra ranking slots for host)
 */
export function resolveCwc32Qualifiers(
    cycle: CwcCycleState,
    allTeams: Team[],
    leagueTables?: Partial<Record<LeagueId, LeagueTableRow[]>>,
    editionSeason: number = cycle.targetTournamentSeason
): Cwc32QualificationBreakdown {
    const teamMap = new Map<number, Team>(allTeams.map(t => [t.id, t]));
    const hostConfig = getCwcHostConfig(editionSeason);

    const qualifiedIds = new Set<number>();
    const countryChampionCount: Record<string, number> = {};
    const countryTotalCount: Record<string, number> = {};
    const qualifiers: QualifiedCwcSlot[] = [];

    const byConfederation: Record<ConfederationCode, CwcConfederationProjectionRow[]> = {
        UEFA: [],
        CONMEBOL: [],
        CONCACAF: [],
        AFC: [],
        CAF: [],
        OFC: [],
    };

    const sortedByConfed = (conf: ConfederationCode): CwcClubCycleEntry[] => {
        return Object.values(cycle.clubEntries)
            .filter(e => e.confederation === conf && teamMap.has(e.teamId))
            .sort((a, b) => compareCwcCycleEntries(a, b, cycle.cycleEndSeason, cycle.cycleStartSeason));
    };

    // Pass 1: Allocate Continental Champions & Ranking slots across the 6 confederations (31 slots total)
    const confedOrder: ConfederationCode[] = ['UEFA', 'CONMEBOL', 'CONCACAF', 'AFC', 'CAF', 'OFC'];

    for (const conf of confedOrder) {
        const quota = CWC_CONFEDERATION_QUOTAS[conf];
        let filled = 0;

        // Gather unique continental champions within the cycle in chronological order
        const confChamps = cycle.champions
            .filter(c => c.confederation === conf && c.season >= cycle.cycleStartSeason && c.season <= cycle.cycleEndSeason);

        const uniqueChampIds: number[] = [];
        const seenChamp = new Set<number>();
        for (const ch of confChamps) {
            if (!seenChamp.has(ch.teamId) && teamMap.has(ch.teamId)) {
                seenChamp.add(ch.teamId);
                uniqueChampIds.push(ch.teamId);
            }
        }

        // For OFC (quota 1), best OFC champion in the 4-year cycle ranking takes the lone OFC spot
        let orderedChamps = uniqueChampIds;
        if (conf === 'OFC' && orderedChamps.length > 1) {
            orderedChamps = [...orderedChamps].sort((idA, idB) => {
                const eA = cycle.clubEntries[idA];
                const eB = cycle.clubEntries[idB];
                if (!eA || !eB) return idA - idB;
                return compareCwcCycleEntries(eA, eB, cycle.cycleEndSeason, cycle.cycleStartSeason);
            });
        }

        // Rule: Continental champions ALWAYS enter (even if 3 or 4 distinct clubs from the same country win!)
        for (const champId of orderedChamps) {
            if (filled >= quota) break;
            if (qualifiedIds.has(champId)) continue;
            const team = teamMap.get(champId);
            if (!team) continue;

            const meta = getTeamConfederationAndCountry(team);
            const entry = cycle.clubEntries[champId];
            qualifiedIds.add(champId);
            filled++;
            countryChampionCount[meta.country] = (countryChampionCount[meta.country] || 0) + 1;
            countryTotalCount[meta.country] = (countryTotalCount[meta.country] || 0) + 1;

            qualifiers.push({
                team,
                confederation: conf,
                country: meta.country,
                route: 'CHAMPION',
                cyclePoints: entry?.totalPoints || 0,
                continentalTitlesCount: entry?.continentalTitlesInCycle.length || 1,
            });
        }

        // Remaining slots (including repeat-champion spillover!) go strictly to eligible clubs in 4-year ranking
        // honoring the strict max-2-per-country rule!
        const candidates = sortedByConfed(conf);
        for (const entry of candidates) {
            if (filled >= quota) break;
            if (qualifiedIds.has(entry.teamId)) continue;
            const team = teamMap.get(entry.teamId);
            if (!team) continue;

            const currentCountryCount = countryTotalCount[entry.country] || 0;
            if (currentCountryCount >= CWC_MAX_CLUBS_PER_COUNTRY) {
                continue; // Blocked by FIFA 2-club-per-country limit
            }

            qualifiedIds.add(entry.teamId);
            filled++;
            countryTotalCount[entry.country] = currentCountryCount + 1;

            qualifiers.push({
                team,
                confederation: conf,
                country: entry.country,
                route: 'RANKING',
                cyclePoints: entry.totalPoints,
                continentalTitlesCount: entry.continentalTitlesInCycle.length,
            });
        }

        // Backfill safety from full allTeams pool if a cycle had fewer tracked entries than quota
        if (filled < quota) {
            const fallbackPool = allTeams
                .filter(t => !qualifiedIds.has(t.id) && getTeamConfederationAndCountry(t).confederation === conf)
                .sort((a, b) => (b.squadPower?.overall || 70) - (a.squadPower?.overall || 70));

            for (const team of fallbackPool) {
                if (filled >= quota) break;
                const meta = getTeamConfederationAndCountry(team);
                if ((countryTotalCount[meta.country] || 0) >= CWC_MAX_CLUBS_PER_COUNTRY) continue;
                qualifiedIds.add(team.id);
                filled++;
                countryTotalCount[meta.country] = (countryTotalCount[meta.country] || 0) + 1;
                qualifiers.push({
                    team,
                    confederation: conf,
                    country: meta.country,
                    route: 'RANKING',
                    cyclePoints: 0,
                    continentalTitlesCount: 0,
                });
            }
        }
    }

    // Pass 2: Allocate +1 Additional Host Country Berth (host league champion, or next highest non-qualified host club)
    const hostLeagueRows = leagueTables?.[hostConfig.leagueId];
    const hostLeagueOrderedTeams: Team[] = hostLeagueRows && hostLeagueRows.length > 0
        ? [...hostLeagueRows]
            .sort((a, b) => a.position - b.position || b.points - a.points || b.goalDifference - a.goalDifference)
            .map(r => teamMap.get(r.teamId))
            .filter((t): t is Team => Boolean(t))
        : allTeams
            .filter(t => t.leagueId === hostConfig.leagueId)
            .sort((a, b) => (b.squadPower?.overall || 75) - (a.squadPower?.overall || 75));

    const hostTeam = hostLeagueOrderedTeams.find(t => !qualifiedIds.has(t.id))
        || allTeams.find(t => !qualifiedIds.has(t.id));

    if (hostTeam) {
        const meta = getTeamConfederationAndCountry(hostTeam);
        const entry = cycle.clubEntries[hostTeam.id];
        qualifiedIds.add(hostTeam.id);
        countryTotalCount[meta.country] = (countryTotalCount[meta.country] || 0) + 1;
        qualifiers.push({
            team: hostTeam,
            confederation: meta.confederation,
            country: meta.country,
            route: 'HOST',
            cyclePoints: entry?.totalPoints || 0,
            continentalTitlesCount: entry?.continentalTitlesInCycle.length || 0,
        });
    }

    // Safety guarantee: ensure exact 32 unique teams
    if (qualifiers.length < 32) {
        const overflow = allTeams
            .filter(t => !qualifiedIds.has(t.id))
            .sort((a, b) => (b.squadPower?.overall || 70) - (a.squadPower?.overall || 70));
        for (const team of overflow) {
            if (qualifiers.length >= 32) break;
            const meta = getTeamConfederationAndCountry(team);
            qualifiedIds.add(team.id);
            qualifiers.push({
                team,
                confederation: meta.confederation,
                country: meta.country,
                route: 'RANKING',
                cyclePoints: 0,
                continentalTitlesCount: 0,
            });
        }
    }

    // Build confederation diagnostic projection tables (for UI & audit visibility)
    const qualifierRouteByTeam = new Map<number, QualifiedCwcSlot['route']>(
        qualifiers.map(q => [q.team.id, q.route])
    );

    for (const conf of confedOrder) {
        const candidates = sortedByConfed(conf);
        byConfederation[conf] = candidates.map((entry, idx) => {
            const route = qualifierRouteByTeam.get(entry.teamId);
            let status: CwcConfederationProjectionRow['status'] = 'OUTSIDE_CUTOFF';
            if (route === 'CHAMPION') status = 'QUALIFIED_CHAMPION';
            else if (route === 'RANKING') status = 'QUALIFIED_RANKING';
            else if (route === 'HOST') status = 'QUALIFIED_HOST';
            else if ((countryTotalCount[entry.country] || 0) >= CWC_MAX_CLUBS_PER_COUNTRY) {
                status = 'BLOCKED_COUNTRY_CAP';
            }

            return {
                entry,
                team: teamMap.get(entry.teamId),
                status,
                rankInConfederation: idx + 1,
            };
        });
    }

    return {
        editionSeason,
        hostCountry: hostConfig.countryCode,
        qualifiers: qualifiers.slice(0, 32),
        byConfederation,
        countryCounts: countryTotalCount,
    };
}
