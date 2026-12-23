import { ClubHonours, CompetitionHistoricalRecord } from '../data/historicalHonours';
import { GameState, Player, SeasonHistoryRecord, Team, Trophy } from '../types';
import { CompetitionItem } from '../components/screens/league/constants';
import { normalizeClubKey } from './newsHistoryAnalyzer';

export type TrophyBucket = 'league' | 'domesticCup' | 'continental' | 'intercontinental';

export function classifyTrophyBucket(trophy: Pick<Trophy, 'name' | 'type'>): TrophyBucket {
    const lower = (trophy.name || '').toLowerCase();
    if (
        lower.includes('mundial de clubes') ||
        lower.includes('club world cup') ||
        lower.includes('intercontinental')
    ) {
        return 'intercontinental';
    }
    if (
        lower.includes('champions league') ||
        lower.includes('europa league') ||
        lower.includes('uefa super cup') ||
        lower.includes('supercopa de europa') ||
        lower.includes('libertadores') ||
        lower.includes('sudamericana') ||
        lower.includes('recopa')
    ) {
        return 'continental';
    }
    if (
        trophy.type === 'cup' ||
        lower.includes('copa') ||
        lower.includes('cup') ||
        lower.includes('pokal') ||
        lower.includes('del rey') ||
        lower.includes('italia') ||
        lower.includes('reducido') ||
        lower.includes('ascenso')
    ) {
        // Apertura / Clausura count as official domestic league titles in Argentina
        if (lower.includes('apertura') || lower.includes('clausura')) {
            return 'league';
        }
        return 'domesticCup';
    }
    return 'league';
}

export interface LiveClubHighlight {
    text: string;
    addedCount: number;
    isNewCompetition: boolean;
}

export interface GroupedTrophyEntry {
    name: string;
    bucket: TrophyBucket;
    count: number;
    seasons: number[];
}

export interface LiveClubHonoursSummary {
    clubName: string;
    base: {
        leagueTitles: number;
        domesticCups: number;
        continentalCups: number;
        intercontinental: number;
        totalOfficialTitles: number;
    };
    added: {
        leagueTitles: number;
        domesticCups: number;
        continentalCups: number;
        intercontinental: number;
        totalOfficialTitles: number;
    };
    totals: {
        leagueTitles: number;
        domesticCups: number;
        continentalCups: number;
        intercontinental: number;
        totalOfficialTitles: number;
    };
    highlights: LiveClubHighlight[];
    groupedTrophies: GroupedTrophyEntry[];
}

function normalizeCompFamilyKey(name: string): string {
    const lower = (name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase();
    if (lower.includes('mundial de clubes') || lower.includes('club world cup')) return 'mundial_clubes';
    if (lower.includes('intercontinental')) return 'intercontinental';
    if (lower.includes('champions league')) return 'champions_league';
    if (lower.includes('europa league')) return 'europa_league';
    if (lower.includes('uefa super cup') || lower.includes('supercopa de europa')) return 'uefa_super_cup';
    if (lower.includes('libertadores')) return 'copa_libertadores';
    if (lower.includes('recopa')) return 'recopa_sudamericana';
    if (lower.includes('sudamericana')) return 'copa_sudamericana';
    if (lower.includes('trofeo de campeones')) return 'trofeo_de_campeones';
    if (lower.includes('supercopa internacional')) return 'supercopa_internacional';
    if (lower.includes('supercopa argentina')) return 'supercopa_argentina';
    if (lower.includes('fa cup')) return 'fa_cup';
    if (lower.includes('carabao') || lower.includes('league cup')) return 'carabao_cup';
    if (lower.includes('copa del rey')) return 'copa_del_rey';
    if (lower.includes('dfb')) return 'dfb_pokal';
    if (lower.includes('coppa italia')) return 'coppa_italia';
    if (lower.includes('coupe de france')) return 'coupe_de_france';
    if (lower.includes('community shield')) return 'community_shield';
    if (lower.includes('supercopa de espana') || lower.includes('supercopa espana')) return 'supercopa_espana';
    if (lower.includes('dfl-supercup') || lower.includes('dfl supercup')) return 'dfl_supercup';
    if (lower.includes('supercoppa italiana')) return 'supercoppa_italiana';
    if (lower.includes('trophee des champions')) return 'trophee_des_champions';
    if (lower.includes('supercopa do brasil')) return 'supercopa_do_brasil';
    if (lower.includes('copa do brasil')) return 'copa_do_brasil';
    if (lower.includes('superliga de colombia') || lower.includes('superliga colombia')) return 'superliga_colombia';
    if (lower.includes('copa colombia')) return 'copa_colombia';
    if (lower.includes('supercopa de chile') || lower.includes('supercopa chile')) return 'supercopa_chile';
    if (lower.includes('copa chile')) return 'copa_chile';
    if (lower.includes('supertaca') || lower.includes('supertaça')) return 'supertaca_portugal';
    if (lower.includes('taca de portugal') || lower.includes('taça de portugal')) return 'taca_de_portugal';
    if (lower.includes('johan cruyff')) return 'johan_cruyff_shield';
    if (lower.includes('knvb')) return 'knvb_beker';
    if (lower.includes('supercopa paraguay')) return 'supercopa_paraguay';
    if (lower.includes('copa paraguay')) return 'copa_paraguay';
    if (lower.includes('supercopa uruguaya') || lower.includes('supercopa uruguay')) return 'supercopa_uruguay';
    if (lower.includes('copa uruguay') || lower.includes('copa auf uruguay')) return 'copa_uruguay';
    if (lower.includes('supercopa ecuador')) return 'supercopa_ecuador';
    if (lower.includes('copa ecuador')) return 'copa_ecuador';
    if (lower.includes('open cup')) return 'us_open_cup';
    if (lower.includes('mls cup')) return 'mls_cup_playoffs';
    if (lower.includes('liguilla')) return 'liguilla_liga_mx';
    if (lower.includes('campeon de campeones')) return 'campeon_de_campeones';
    if (lower.includes('playoffs championship')) return 'championship_playoffs';
    if (lower.includes('playoffs segunda') || lower.includes('playoffs hypermotion')) return 'segunda_esp_playoffs';
    if (lower.includes('playoffs serie b')) return 'serie_b_ita_playoffs';
    if (lower.includes('relegation') || lower.includes('promocion bundesliga')) return 'bundesliga_relegation_playoff';
    if (lower.includes('promocion eredivisie')) return 'eredivisie_relegation_playoff';
    if (lower.includes('promocion primeira')) return 'primeira_liga_relegation_playoff';
    if (lower.includes('playoffs segunda division uruguay') || lower.includes('uruguay playoffs')) return 'uruguay_playoffs';
    if (lower.includes('copa argentina')) return 'copa_argentina';
    if (lower.includes('copa mx')) return 'copa_mx';
    if (
        lower.includes('apertura') ||
        lower.includes('clausura') ||
        lower.includes('premier league') ||
        lower.includes('laliga') ||
        lower.includes('la liga') ||
        lower.includes('serie a') ||
        lower.includes('bundesliga') ||
        lower.includes('ligue 1') ||
        lower.includes('brasileirao') ||
        lower.includes('liga mx') ||
        lower.includes('liga profesional') ||
        lower.includes('liga argentina') ||
        lower.includes('eredivisie') ||
        lower.includes('primeira') ||
        lower.includes('liga')
    ) {
        return 'league_title';
    }
    return lower.replace(/[^a-z0-9]+/g, '_');
}

const BUCKET_PRIORITY: Record<TrophyBucket, number> = {
    intercontinental: 0,
    continental: 1,
    league: 2,
    domesticCup: 3,
};

/**
 * Computes live club honours combining pre-existing real-world official titles with
 * every trophy won during the user's career (broken down by category + updated highlights).
 */
export function buildLiveClubHonours(
    team: Team,
    historicalHonours: ClubHonours | null
): LiveClubHonoursSummary {
    const trophies = team.trophyCabinet || [];
    const base = {
        leagueTitles: historicalHonours?.leagueTitles || 0,
        domesticCups: historicalHonours?.domesticCups || 0,
        continentalCups: historicalHonours?.continentalCups || 0,
        intercontinental: historicalHonours?.intercontinental || 0,
        totalOfficialTitles: historicalHonours?.totalOfficialTitles || 0,
    };

    const added = {
        leagueTitles: 0,
        domesticCups: 0,
        continentalCups: 0,
        intercontinental: 0,
        totalOfficialTitles: trophies.length,
    };

    const groupedMap = new Map<string, GroupedTrophyEntry>();
    const wonByFamily = new Map<string, { displayName: string; count: number; bucket: TrophyBucket }>();

    for (const tr of trophies) {
        const bucket = classifyTrophyBucket(tr);
        if (bucket === 'league') added.leagueTitles++;
        else if (bucket === 'domesticCup') added.domesticCups++;
        else if (bucket === 'continental') added.continentalCups++;
        else if (bucket === 'intercontinental') added.intercontinental++;

        const existingGroup = groupedMap.get(tr.name);
        if (existingGroup) {
            existingGroup.count++;
            if (!existingGroup.seasons.includes(tr.season)) {
                existingGroup.seasons.push(tr.season);
            }
        } else {
            groupedMap.set(tr.name, {
                name: tr.name,
                bucket,
                count: 1,
                seasons: [tr.season],
            });
        }

        const fam = normalizeCompFamilyKey(tr.name);
        const existingFam = wonByFamily.get(fam);
        if (existingFam) {
            existingFam.count++;
        } else {
            wonByFamily.set(fam, { displayName: tr.name, count: 1, bucket });
        }
    }

    const totals = {
        leagueTitles: base.leagueTitles + added.leagueTitles,
        domesticCups: base.domesticCups + added.domesticCups,
        continentalCups: base.continentalCups + added.continentalCups,
        intercontinental: base.intercontinental + added.intercontinental,
        totalOfficialTitles: base.totalOfficialTitles + added.totalOfficialTitles,
    };

    // Update existing highlight counters + append newly conquered competitions
    const matchedFamilies = new Set<string>();
    const highlights: LiveClubHighlight[] = [];

    for (const rawHighlight of historicalHonours?.highlights || []) {
        const fam = normalizeCompFamilyKey(rawHighlight);
        const match = wonByFamily.get(fam);
        if (match && !matchedFamilies.has(fam)) {
            matchedFamilies.add(fam);
            const numMatch = rawHighlight.match(/^(\d+)x\s+(.+)$/i);
            if (numMatch) {
                const prevNum = parseInt(numMatch[1], 10);
                highlights.push({
                    text: `${prevNum + match.count}x ${numMatch[2]}`,
                    addedCount: match.count,
                    isNewCompetition: false,
                });
            } else {
                highlights.push({
                    text: `${rawHighlight} (+${match.count})`,
                    addedCount: match.count,
                    isNewCompetition: false,
                });
            }
        } else {
            highlights.push({
                text: rawHighlight,
                addedCount: 0,
                isNewCompetition: false,
            });
        }
    }

    // Add newly conquered trophies that didn't exist in prior highlights
    wonByFamily.forEach((info, fam) => {
        if (matchedFamilies.has(fam)) return;
        const labelName = fam === 'league_title' && base.leagueTitles > 0
            ? `${base.leagueTitles + info.count}x Ligas Nacionales`
            : `${info.count}x ${info.displayName}`;
        highlights.unshift({
            text: labelName,
            addedCount: info.count,
            isNewCompetition: !(fam === 'league_title' && base.leagueTitles > 0),
        });
    });

    const groupedTrophies = Array.from(groupedMap.values())
        .map(g => ({ ...g, seasons: [...g.seasons].sort((a, b) => a - b) }))
        .sort((a, b) => (BUCKET_PRIORITY[a.bucket] - BUCKET_PRIORITY[b.bucket]) || (b.count - a.count));

    return {
        clubName: historicalHonours?.clubName || team.name,
        base,
        added,
        totals,
        highlights,
        groupedTrophies,
    };
}

/**
 * Matches a historical or archived club name to a live Team object for official crest rendering.
 */
export function findTeamByClubName(teamName: string | undefined, teams: Team[]): Team | undefined {
    if (!teamName || !teams?.length) return undefined;
    const clean = teamName.replace(/[’‘`]/g, "'").trim();
    const cleanLower = clean.toLowerCase();
    const normTarget = normalizeClubKey(clean);

    // 1. Exact name / shortName
    const exact = teams.find(t =>
        (t.name || '').toLowerCase().trim() === cleanLower ||
        (t.shortName || '').toLowerCase().trim() === cleanLower
    );
    if (exact) return exact;

    // 2. Canonical normalized key
    const normMatch = teams.find(t => {
        const normT = normalizeClubKey(t.name || '');
        return normT === normTarget || normalizeClubKey(t.shortName || '') === normTarget;
    });
    if (normMatch) return normMatch;

    // 3. Prefix-stripped / safe aliases
    const stripPrefixes = (s: string) =>
        s
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .toLowerCase()
            .replace(/^(fc|ac|ca|csd|ssv|rcd|afc|cf|sc|cd|cr|se|club|deportivo)\s+/i, '')
            .replace(/\s+(fc|cf)$/i, '')
            .trim();

    const strippedClean = stripPrefixes(clean);
    return teams.find(t => {
        const tn = (t.name || '').toLowerCase().trim();
        const sn = (t.shortName || '').toLowerCase().trim();
        if (stripPrefixes(tn) === strippedClean) return true;
        if ((cleanLower === 'estudiantes lp' || cleanLower === 'estudiantes') && tn.includes('estudiantes de la plata')) return true;
        if ((cleanLower === 'gimnasia lp' || cleanLower === 'gimnasia la plata') && tn.includes('gimnasia y esgrima la plata')) return true;
        if (cleanLower === 'pumas' && (tn.includes('universidad nacional') || sn.includes('pumas'))) return true;
        if (cleanLower === 'monterrey' && (tn.includes('monterrey') || sn.includes('rayados'))) return true;
        return false;
    });
}

/**
 * Resolves a Player object/stub with real photo metadata for awards & transfer spotlights.
 */
export function resolveAwardPlayerAvatar(
    award: { playerId?: number; name: string; photo?: string },
    teams: Team[],
    fallbackCatalogTeams: Team[] = []
): { id?: number; name: string; photo?: string; position?: string } {
    if (award.playerId && award.photo) {
        return { id: award.playerId, name: award.name, photo: award.photo };
    }
    const lowerName = (award.name || '').toLowerCase().trim();
    const searchPool = [...teams, ...fallbackCatalogTeams];

    if (award.playerId) {
        for (const t of searchPool) {
            const p = t.squad?.find((pl: Player) => pl.id === award.playerId);
            if (p) return { id: p.id, name: p.name, photo: p.photo || award.photo, position: p.position };
        }
    }
    for (const t of searchPool) {
        const p = t.squad?.find((pl: Player) => pl.name.toLowerCase().trim() === lowerName);
        if (p) return { id: p.id, name: p.name, photo: p.photo || award.photo, position: p.position };
    }

    return { id: award.playerId, name: award.name, photo: award.photo };
}

export interface CompetitionTallyEntry {
    name: string;
    count: number;
    addedInSave: number;
    matchedTeam?: Team;
}

export interface InGameLeagueEdition {
    season: number;
    champion: string;
    runnerUp?: string;
    points?: number;
    userPosition?: number;
    userPoints?: number;
    userTeamName?: string;
    subWinners?: Array<{ cupName: string; winnerName: string }>;
}

/**
 * Builds the live all-time ranking and edition list for ANY league or cup competition,
 * properly merging real-world historical titles with every simulated season (including all 26 leagues).
 */
export function buildCompetitionLivePalmares(params: {
    competition: CompetitionItem;
    gameState: GameState;
    historicalData: CompetitionHistoricalRecord | null;
}): {
    titleTally: CompetitionTallyEntry[];
    inGameCupEditions: Array<{ season: number | string; winnerName: string }>;
    inGameLeagueEditions: InGameLeagueEdition[];
} {
    const { competition, gameState, historicalData } = params;
    const isCup = competition.type === 'CUP';
    const cupData = isCup && competition.cupKey ? gameState.cups?.[competition.cupKey as keyof GameState['cups']] : undefined;
    const seasonHistory: SeasonHistoryRecord[] = gameState.seasonHistory || [];
    const allTeams = gameState.allTeams || [];

    const cupChampions = cupData?.statistics?.championsHistory || [];
    const cupSeasonRecords = isCup
        ? seasonHistory.flatMap(r =>
            (r.cupWinners || [])
                .filter(cw =>
                    cw.cupName.toLowerCase().includes(competition.name.toLowerCase()) ||
                    competition.name.toLowerCase().includes(cw.cupName.toLowerCase())
                )
                .map(cw => ({ season: r.season, winnerName: cw.winnerName }))
        )
        : [];

    const inGameCupEditions: Array<{ season: number | string; winnerName: string }> = [];
    const seenCupSeasons = new Set<string>();
    // Strictly 1 official champion per season (championsHistory first, then seasonHistory fallback)
    [...cupChampions, ...cupSeasonRecords].forEach(c => {
        const seasonKey = String(c.season);
        if (!seenCupSeasons.has(seasonKey)) {
            seenCupSeasons.add(seasonKey);
            inGameCupEditions.push({ season: c.season, winnerName: c.winnerName });
        }
    });

    // Collect in-game league editions from BOTH `rec.leagueId` AND `rec.leagueChampions` (covers all 26 leagues!)
    const inGameLeagueEditions: InGameLeagueEdition[] = [];
    if (!isCup) {
        for (const rec of seasonHistory) {
            const globalEntry = rec.leagueChampions?.find(
                lc => lc.leagueId === competition.id || lc.leagueName.toLowerCase() === competition.name.toLowerCase()
            );
            const isUserLeague = rec.leagueId === competition.id || rec.leagueName.toLowerCase() === competition.name.toLowerCase();
            if (globalEntry || isUserLeague) {
                const subWinners = (competition.id === 'LIGA_ARGENTINA' || competition.name.toLowerCase().includes('argentina'))
                    ? (rec.cupWinners || []).filter(cw => {
                          const cn = cw.cupName.toLowerCase();
                          return cn.includes('apertura') || cn.includes('clausura');
                      })
                    : undefined;

                inGameLeagueEditions.push({
                    season: rec.season,
                    champion: globalEntry?.champion || rec.leagueChampion,
                    runnerUp: globalEntry?.runnerUp,
                    points: globalEntry?.points,
                    userPosition: isUserLeague ? rec.userPosition : undefined,
                    userPoints: isUserLeague ? rec.userPoints : undefined,
                    userTeamName: isUserLeague ? rec.userTeamName : undefined,
                    subWinners,
                });
            }
        }
        inGameLeagueEditions.sort((a, b) => b.season - a.season);
    }

    // Aggregate canonical tally by normalized club key so historical + in-game names never split into two rows
    const tallyMap = new Map<string, CompetitionTallyEntry>();

    const addCount = (rawName: string, amount: number, isFromSave: boolean) => {
        if (!rawName) return;
        const matched = findTeamByClubName(rawName, allTeams);
        const canonicalName = matched?.name || rawName;
        const key = normalizeClubKey(canonicalName);
        const existing = tallyMap.get(key);
        if (existing) {
            existing.count += amount;
            if (isFromSave) existing.addedInSave += amount;
            if (!existing.matchedTeam && matched) existing.matchedTeam = matched;
        } else {
            tallyMap.set(key, {
                name: rawName, // Preserve authentic historical label if seeded first; updated below if matched
                count: amount,
                addedInSave: isFromSave ? amount : 0,
                matchedTeam: matched,
            });
        }
    };

    if (historicalData?.allTimeRanking) {
        historicalData.allTimeRanking.forEach(item => {
            addCount(item.teamName, item.titles, false);
        });
    }

    if (isCup) {
        inGameCupEditions.forEach(c => addCount(c.winnerName, 1, true));
    } else {
        inGameLeagueEditions.forEach(ed => {
            addCount(ed.champion, 1, true);
            ed.subWinners?.forEach(sw => addCount(sw.winnerName, 1, true));
        });

        // Current in-progress season Apertura / Clausura winners if already crowned
        if (competition.id === 'LIGA_ARGENTINA' || competition.name.toLowerCase().includes('argentina')) {
            const currentSeason = gameState.season;
            const alreadyArchivedCurrent = seasonHistory.some(r => r.season === currentSeason);
            if (!alreadyArchivedCurrent) {
                const apId = gameState.cups.aperturaPlayoffs?.winnerId;
                const clId = gameState.cups.clausuraPlayoffs?.winnerId;
                if (apId) {
                    const t = allTeams.find(tm => tm.id === apId);
                    if (t) addCount(t.name, 1, true);
                }
                if (clId) {
                    const t = allTeams.find(tm => tm.id === clId);
                    if (t) addCount(t.name, 1, true);
                }
            }
        }
    }

    const titleTally = Array.from(tallyMap.values()).sort(
        (a, b) => (b.count - a.count) || (b.addedInSave - a.addedInSave)
    );

    return {
        titleTally,
        inGameCupEditions: [...inGameCupEditions].sort((a, b) => Number(b.season) - Number(a.season)),
        inGameLeagueEditions,
    };
}
