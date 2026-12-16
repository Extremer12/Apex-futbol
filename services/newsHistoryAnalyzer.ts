import {
    COMPETITION_HISTORICAL_CHAMPIONS,
    CompetitionHistoricalRecord,
    getClubHistoricalHonours,
    getCompetitionHistoricalRecord
} from '../data/historicalHonours';
import {
    COMPETITION_TO_CUP_KEY,
    CupCompetition,
    CupKey,
    GameState,
    Match,
    MatchScorer,
    NewsStatCallout,
    SeasonHistoryRecord,
    Team
} from '../types';
import { checkDerbyMatch } from './simulation/derbyRegistry';

const COMPETITION_DISPLAY_MAP: Record<string, string> = {
    Copa_Libertadores: 'Copa Libertadores',
    Copa_Sudamericana: 'Copa Sudamericana',
    Recopa_Sudamericana: 'Recopa Sudamericana',
    UEFA_Super_Cup: 'UEFA Super Cup',
    Champions_League: 'UEFA Champions League',
    Europa_League: 'UEFA Europa League',
    Copa_Intercontinental: 'Copa Intercontinental',
    Club_World_Cup: 'Mundial de Clubes FIFA',
    FA_Cup: 'FA Cup',
    Carabao_Cup: 'Carabao Cup',
    Copa_del_Rey: 'Copa del Rey',
    DFB_Pokal: 'DFB-Pokal',
    Coppa_Italia: 'Coppa Italia',
    Coupe_de_France: 'Coupe de France',
    Community_Shield: 'FA Community Shield',
    Supercopa_Espana: 'Supercopa de España',
    DFL_Supercup: 'DFL-Supercup',
    Supercoppa_Italiana: 'Supercoppa Italiana',
    Trophee_des_Champions: 'Trophée des Champions',
    Copa_do_Brasil: 'Copa do Brasil',
    Supercopa_do_Brasil: 'Supercopa do Brasil',
    Copa_Colombia: 'Copa Colombia',
    Superliga_Colombia: 'Superliga de Colombia',
    Copa_Chile: 'Copa Chile',
    Supercopa_Chile: 'Supercopa de Chile',
    Taca_de_Portugal: 'Taça de Portugal',
    Supertaca_Portugal: 'Supertaça de Portugal',
    KNVB_Beker: 'KNVB Beker',
    Johan_Cruyff_Shield: 'Johan Cruyff Shield',
    Copa_Paraguay: 'Copa Paraguay',
    Supercopa_Paraguay: 'Supercopa Paraguay',
    Copa_Uruguay: 'Copa AUF Uruguay',
    Supercopa_Uruguay: 'Supercopa Uruguaya',
    Copa_Ecuador: 'Copa Ecuador',
    Supercopa_Ecuador: 'Supercopa Ecuador',
    US_Open_Cup: 'U.S. Open Cup',
    MLS_Cup_Playoffs: 'MLS Cup Playoffs',
    Liguilla_Liga_MX: 'Liguilla Liga MX',
    Campeon_de_Campeones: 'Campeón de Campeones',
    Championship_Playoffs: 'Playoffs Championship',
    Segunda_Esp_Playoffs: 'Playoffs Segunda División',
    Serie_B_Ita_Playoffs: 'Playoffs Serie B',
    Bundesliga_Relegation_Playoff: 'Promoción Bundesliga',
    Eredivisie_Relegation_Playoff: 'Promoción Eredivisie',
    Primeira_Liga_Relegation_Playoff: 'Promoción Primeira Liga',
    Uruguay_Playoffs: 'Playoffs Segunda División Uruguay',
    Copa_Argentina: 'Copa Argentina',
    Trofeo_de_Campeones: 'Trofeo de Campeones LPF',
    Supercopa_Argentina: 'Supercopa Argentina',
    Supercopa_Internacional: 'Supercopa Internacional',
    Copa_MX: 'Copa MX',
    Torneo_Apertura: 'Torneo Apertura',
    Torneo_Clausura: 'Torneo Clausura',
    Playoffs_Apertura: 'Playoffs Apertura',
    Playoffs_Clausura: 'Playoffs Clausura',
    Nacional_Primer_Ascenso: 'Final 1º Ascenso · Primera Nacional',
    Nacional_Reducido: 'Torneo Reducido · Primera Nacional',
    League: 'Liga Oficial',
    copaLibertadores: 'Copa Libertadores',
    copaSudamericana: 'Copa Sudamericana',
    recopaSudamericana: 'Recopa Sudamericana',
    uefaSuperCup: 'UEFA Super Cup',
    championsLeague: 'UEFA Champions League',
    europaLeague: 'UEFA Europa League',
    copaIntercontinental: 'Copa Intercontinental',
    clubWorldCup: 'Mundial de Clubes FIFA',
    faCup: 'FA Cup',
    carabaoCup: 'Carabao Cup',
    copaDelRey: 'Copa del Rey',
    dfbPokal: 'DFB-Pokal',
    coppaItalia: 'Coppa Italia',
    coupeDeFrance: 'Coupe de France',
    communityShield: 'FA Community Shield',
    supercopaEspana: 'Supercopa de España',
    dflSupercup: 'DFL-Supercup',
    supercoppaItaliana: 'Supercoppa Italiana',
    tropheeDesChampions: 'Trophée des Champions',
    copaDoBrasil: 'Copa do Brasil',
    supercopaDoBrasil: 'Supercopa do Brasil',
    copaColombia: 'Copa Colombia',
    superligaColombia: 'Superliga de Colombia',
    copaChile: 'Copa Chile',
    supercopaChile: 'Supercopa de Chile',
    tacaPortugal: 'Taça de Portugal',
    supertacaPortugal: 'Supertaça de Portugal',
    knvbBeker: 'KNVB Beker',
    johanCruyffShield: 'Johan Cruyff Shield',
    copaParaguay: 'Copa Paraguay',
    supercopaParaguay: 'Supercopa Paraguay',
    copaUruguay: 'Copa AUF Uruguay',
    supercopaUruguay: 'Supercopa Uruguaya',
    copaEcuador: 'Copa Ecuador',
    supercopaEcuador: 'Supercopa Ecuador',
    usOpenCup: 'U.S. Open Cup',
    mlsCupPlayoffs: 'MLS Cup Playoffs',
    liguillaMx: 'Liguilla Liga MX',
    campeonDeCampeones: 'Campeón de Campeones',
    championshipPlayoffs: 'Playoffs Championship',
    segundaEspPlayoffs: 'Playoffs Segunda División',
    serieBItaPlayoffs: 'Playoffs Serie B',
    bundesligaRelegationPlayoff: 'Promoción Bundesliga',
    eredivisieRelegationPlayoff: 'Promoción Eredivisie',
    primeiraLigaRelegationPlayoff: 'Promoción Primeira Liga',
    uruguayPlayoffs: 'Playoffs Segunda División Uruguay',
    copaArgentina: 'Copa Argentina',
    trofeoCampeones: 'Trofeo de Campeones LPF',
    supercopaArgentina: 'Supercopa Argentina',
    supercopaInternacional: 'Supercopa Internacional',
    copaMx: 'Copa MX',
    aperturaPlayoffs: 'Torneo Apertura',
    clausuraPlayoffs: 'Torneo Clausura',
    nacionalPrimerAscenso: 'Primera Nacional (1º Ascenso)',
    nacionalReducido: 'Torneo Reducido',
    PREMIER_LEAGUE: 'Premier League',
    CHAMPIONSHIP: 'EFL Championship',
    LA_LIGA: 'LaLiga EA Sports',
    SEGUNDA_DIVISION_ESP: 'LaLiga Hypermotion',
    BUNDESLIGA: 'Bundesliga',
    ZWEITE_BUNDESLIGA: '2. Bundesliga',
    SERIE_A: 'Serie A',
    SERIE_B_ITA: 'Serie B',
    LIGUE_1: 'Ligue 1',
    LIGUE_2: 'Ligue 2',
    LIGA_ARGENTINA: 'Liga Profesional Argentina',
    PRIMERA_NACIONAL: 'Primera Nacional',
    BRASILEIRAO: 'Brasileirão Série A',
    SERIE_B_BR: 'Brasileirão Série B',
    COPA_DE_PRIMERA: 'Copa de Primera',
    LIGA_MX: 'Liga MX',
    LIGA_EXPANSION_MX: 'Liga de Expansión MX',
    PRIMERA_DIVISION_CHILE: 'Primera División de Chile',
    PRIMERA_B_CHILE: 'Primera B de Chile',
    DIVISION_INTERMEDIA_PAR: 'División Intermedia (Paraguay)',
    PRIMERA_A_COLOMBIA: 'Liga BetPlay',
    PRIMERA_B_COLOMBIA: 'Torneo BetPlay',
    PRIMEIRA_LIGA: 'Liga Portugal Betclic',
    LIGA_PORTUGAL_2: 'Liga Portugal 2',
    EREDIVISIE: 'Eredivisie',
    EERSTEDIVISIE: 'Keuken Kampioen Divisie',
    LIGA_URUGUAYA: 'Liga AUF Uruguaya',
    SEGUNDA_DIVISION_URU: 'Segunda División Uruguay',
    LIGA_ECUADOR: 'LigaPro Serie A',
    SERIE_B_ECU: 'LigaPro Serie B',
    MLS: 'Major League Soccer',
};

const COMP_TO_HISTORICAL_ID: Record<string, string> = {
    championsLeague: 'CHAMPIONS_LEAGUE',
    Champions_League: 'CHAMPIONS_LEAGUE',
    CHAMPIONS_LEAGUE: 'CHAMPIONS_LEAGUE',
    europaLeague: 'EUROPA_LEAGUE',
    Europa_League: 'EUROPA_LEAGUE',
    EUROPA_LEAGUE: 'EUROPA_LEAGUE',
    copaLibertadores: 'COPA_LIBERTADORES',
    Copa_Libertadores: 'COPA_LIBERTADORES',
    COPA_LIBERTADORES: 'COPA_LIBERTADORES',
    copaSudamericana: 'COPA_SUDAMERICANA',
    Copa_Sudamericana: 'COPA_SUDAMERICANA',
    COPA_SUDAMERICANA: 'COPA_SUDAMERICANA',
    recopaSudamericana: 'RECOPA_SUDAMERICANA',
    Recopa_Sudamericana: 'RECOPA_SUDAMERICANA',
    RECOPA_SUDAMERICANA: 'RECOPA_SUDAMERICANA',
    clubWorldCup: 'CLUB_WORLD_CUP',
    Club_World_Cup: 'CLUB_WORLD_CUP',
    CLUB_WORLD_CUP: 'CLUB_WORLD_CUP',
    copaIntercontinental: 'COPA_INTERCONTINENTAL',
    Copa_Intercontinental: 'COPA_INTERCONTINENTAL',
    COPA_INTERCONTINENTAL: 'COPA_INTERCONTINENTAL',
    faCup: 'FA_CUP',
    FA_Cup: 'FA_CUP',
    FA_CUP: 'FA_CUP',
    carabaoCup: 'CARABAO_CUP',
    Carabao_Cup: 'CARABAO_CUP',
    CARABAO_CUP: 'CARABAO_CUP',
    copaDelRey: 'COPA_DEL_REY',
    Copa_del_Rey: 'COPA_DEL_REY',
    COPA_DEL_REY: 'COPA_DEL_REY',
    dfbPokal: 'DFB_POKAL',
    DFB_Pokal: 'DFB_POKAL',
    DFB_POKAL: 'DFB_POKAL',
    coppaItalia: 'COPPA_ITALIA',
    Coppa_Italia: 'COPPA_ITALIA',
    COPPA_ITALIA: 'COPPA_ITALIA',
    copaArgentina: 'COPA_ARGENTINA',
    Copa_Argentina: 'COPA_ARGENTINA',
    COPA_ARGENTINA: 'COPA_ARGENTINA',
    copaMx: 'COPA_MX',
    Copa_MX: 'COPA_MX',
    COPA_MX: 'COPA_MX',
    aperturaPlayoffs: 'LIGA_ARGENTINA',
    clausuraPlayoffs: 'LIGA_ARGENTINA',
    LIGA_ARGENTINA: 'LIGA_ARGENTINA',
    PREMIER_LEAGUE: 'PREMIER_LEAGUE',
    LA_LIGA: 'LA_LIGA',
    SERIE_A: 'SERIE_A',
    BUNDESLIGA: 'BUNDESLIGA',
    BRASILEIRAO: 'BRASILEIRAO',
    LIGA_MX: 'LIGA_MX',
    PRIMERA_DIVISION_CHILE: 'PRIMERA_DIVISION_CHILE',
    PRIMERA_A_COLOMBIA: 'PRIMERA_A_COLOMBIA',
};

const CLUB_NAME_ALIASES: Record<string, string> = {
    'bayern munich': 'bayern munchen',
    'fc bayern munchen': 'bayern munchen',
    'fc bayern munich': 'bayern munchen',
    'bayern': 'bayern munchen',
    'inter': 'inter milano',
    'inter de milan': 'inter milano',
    'fc internazionale': 'inter milano',
    'psg': 'paris saint germain',
    'paris sg': 'paris saint germain',
    'man city': 'manchester city',
    'man utd': 'manchester united',
    'manchester utd': 'manchester united',
    'atletico madrid': 'atletico madrid',
    'atletico de madrid': 'atletico madrid',
    'fc barcelona': 'fc barcelona',
    'barcelona': 'fc barcelona',
    'boca': 'boca juniors',
    'ca boca juniors': 'boca juniors',
    'river': 'river plate',
    'ca river plate': 'river plate',
    'racing': 'racing club',
    'san lorenzo de almagro': 'san lorenzo',
    'ca independiente': 'independiente',
    'idv': 'independiente del valle',
    'cr flamengo': 'flamengo',
    'se palmeiras': 'palmeiras',
    'spfc': 'sao paulo',
    'sc internacional': 'internacional',
    'gremio fbpa': 'gremio',
    'atletico mineiro': 'atletico mineiro',
    'nottingham forest': 'nottm forest',
    'borussia monchengladbach': 'borussia mgladbach',
    'steaua bucuresti': 'steaua bucuresti',
    'olympique marseille': 'olympique de marseille',
    'marseille': 'olympique de marseille',
    'olimpiya': 'olimpia',
    'club olimpia': 'olimpia',
    'club nacional': 'nacional',
    'ca penarol': 'penarol',
    'club america': 'america',
    'cd guadalajara': 'chivas',
    'guadalajara': 'chivas',
    'tigres uanl': 'tigres',
    'cf monterrey': 'monterrey',
};

export function normalizeClubKey(name: string): string {
    const cleaned = (name || '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    return CLUB_NAME_ALIASES[cleaned] || cleaned;
}

export function formatCompetitionDisplayName(competition?: string): string {
    if (!competition) return 'Torneo Oficial';
    if (COMPETITION_DISPLAY_MAP[competition]) return COMPETITION_DISPLAY_MAP[competition];
    return competition.replace(/_/g, ' ');
}

export function translateStageName(stageName?: string): string | undefined {
    if (!stageName) return undefined;
    const lower = stageName.toLowerCase();
    if (lower.includes('final') && !lower.includes('semi') && !lower.includes('quarter') && !lower.includes('cuarto') && !lower.includes('round')) {
        return stageName.includes('Intercontinental') ? 'Final Intercontinental' : 'Gran Final';
    }
    if (lower.includes('semi')) return 'Semifinal';
    if (lower.includes('quarter') || lower.includes('cuarto')) return 'Cuartos de Final';
    if (lower.includes('round of 16') || lower.includes('octavos')) return 'Octavos de Final';
    if (lower.includes('round of 32') || lower.includes('16vos') || lower.includes('playoff') || lower.includes('repesca')) {
        return '16vos de Final';
    }
    if (lower.includes('group') || lower.includes('grupo')) return 'Fase de Grupos';
    if (lower.includes('swiss') || lower.includes('liga')) return 'Fase de Liga';
    return stageName;
}

export function isKnockoutCupCompetition(competition?: string): boolean {
    if (!competition) return false;
    return Boolean(COMPETITION_TO_CUP_KEY[competition]) ||
        ['Champions_League', 'Europa_League', 'Copa_Libertadores', 'Copa_Sudamericana', 'Recopa_Sudamericana', 'Copa_Intercontinental', 'Club_World_Cup'].includes(competition);
}

export interface ResolvedCupMatchContext {
    isCupMatch: boolean;
    cupKey?: CupKey;
    stageName?: string;
    leg?: 1 | 2;
    isKnockoutStage: boolean;
    isFinal: boolean;
    aggregateScore?: { home: number; away: number };
    penalties?: { home: number; away: number };
    tieWinnerId?: number | null;
    isComeback?: boolean;
}

function sameFixture(a: Match, b: Match): boolean {
    if (a.id && b.id && a.id === b.id) return true;
    return a.homeTeamId === b.homeTeamId &&
        a.awayTeamId === b.awayTeamId &&
        (!a.week || !b.week || a.week === b.week) &&
        (!a.competition || !b.competition || a.competition === b.competition);
}

function getCupOutcomeWinner(m: Match): number | null {
    if (!m.result) return null;
    if (m.result.homeScore > m.result.awayScore) return m.homeTeamId;
    if (m.result.awayScore > m.result.homeScore) return m.awayTeamId;
    const pens = m.penalties || m.result.penalties;
    if (pens && pens.home !== pens.away) {
        return pens.home > pens.away ? m.homeTeamId : m.awayTeamId;
    }
    return null;
}

export function resolveMatchCupContext(
    match: Partial<Match>,
    cups?: GameState['cups']
): ResolvedCupMatchContext {
    const competition = match.competition;
    const cupKey = competition ? COMPETITION_TO_CUP_KEY[competition] : undefined;
    const isCup = Boolean(match.isCupMatch || cupKey);

    if (!isCup) {
        return {
            isCupMatch: false,
            isKnockoutStage: false,
            isFinal: false,
        };
    }

    let stageName = translateStageName(match.stageName);
    let leg = match.leg;
    let aggregateScore = match.aggregateScore;
    const penalties = match.penalties || match.result?.penalties;
    let isKnockoutStage = Boolean(leg || penalties || stageName);
    let isFinal = Boolean(stageName?.toLowerCase().includes('final') && !stageName.toLowerCase().includes('semi'));
    let tieWinnerId: number | null | undefined;
    let isComeback = false;

    const cup: CupCompetition | undefined = cupKey && cups ? cups[cupKey] : undefined;

    if (cup && match.homeTeamId && match.awayTeamId) {
        if (cup.groups?.some(g => g.fixtures?.some(f => sameFixture(f, match as Match)))) {
            stageName = stageName || 'Fase de Grupos';
            isKnockoutStage = false;
            isFinal = false;
        } else if (cup.swissFixtures?.some(f => sameFixture(f, match as Match))) {
            stageName = stageName || 'Fase de Liga';
            isKnockoutStage = false;
            isFinal = false;
        } else if (cup.rounds?.length) {
            for (const round of cup.rounds) {
                const idx1 = round.fixtures?.findIndex(f => sameFixture(f, match as Match)) ?? -1;
                const idx2 = round.secondLegFixtures?.findIndex(f => sameFixture(f, match as Match)) ?? -1;
                if (idx1 >= 0 || idx2 >= 0) {
                    const roundTitle = translateStageName(round.name);
                    stageName = stageName || roundTitle;
                    isKnockoutStage = true;
                    isFinal = Boolean(roundTitle?.toLowerCase().includes('final') && !roundTitle.toLowerCase().includes('semi'));

                    if (idx2 >= 0) {
                        leg = 2;
                        const leg1 = round.fixtures[idx2];
                        const leg2 = match as Match;
                        if (leg1?.result && leg2?.result) {
                            // Compute aggregate from leg2 home/away perspective
                            const leg2HomeGoalsInLeg1 = leg1.homeTeamId === leg2.homeTeamId ? leg1.result.homeScore : leg1.result.awayScore;
                            const leg2AwayGoalsInLeg1 = leg1.homeTeamId === leg2.awayTeamId ? leg1.result.homeScore : leg1.result.awayScore;
                            const homeAgg = leg2HomeGoalsInLeg1 + leg2.result.homeScore;
                            const awayAgg = leg2AwayGoalsInLeg1 + leg2.result.awayScore;
                            aggregateScore = aggregateScore || { home: homeAgg, away: awayAgg };

                            if (homeAgg > awayAgg) tieWinnerId = leg2.homeTeamId;
                            else if (awayAgg > homeAgg) tieWinnerId = leg2.awayTeamId;
                            else if (penalties && penalties.home !== penalties.away) {
                                tieWinnerId = penalties.home > penalties.away ? leg2.homeTeamId : leg2.awayTeamId;
                            }

                            const leg1Winner = leg1.result.homeScore > leg1.result.awayScore
                                ? leg1.homeTeamId
                                : leg1.result.awayScore > leg1.result.homeScore
                                    ? leg1.awayTeamId
                                    : null;
                            if (leg1Winner && tieWinnerId && leg1Winner !== tieWinnerId) {
                                isComeback = true;
                            }
                        }
                    } else if (idx1 >= 0) {
                        leg = leg || (round.secondLegFixtures && round.secondLegFixtures.length > 0 ? 1 : undefined);
                        if (!round.secondLegFixtures?.length && match.result) {
                            tieWinnerId = getCupOutcomeWinner(match as Match);
                        }
                    }
                    break;
                }
            }
        }
    }

    if (tieWinnerId === undefined && !leg && match.result && isKnockoutStage) {
        tieWinnerId = getCupOutcomeWinner(match as Match);
    }

    return {
        isCupMatch: true,
        cupKey,
        stageName: stageName || (isFinal ? 'Gran Final' : undefined),
        leg,
        isKnockoutStage,
        isFinal,
        aggregateScore,
        penalties,
        tieWinnerId,
        isComeback,
    };
}

export interface MatchContextStats {
    h2h: {
        played: number;
        userWins: number;
        draws: number;
        oppWins: number;
        lastMeetingScore?: string;
    };
    streak: {
        kind: 'win' | 'unbeaten' | 'winless' | 'none';
        count: number;
    };
    scorersInfo: {
        hatTricks: string[];
        braces: string[];
        lateGoal?: { playerName: string; minute: number; isUserGoal: boolean };
    };
    derbyInfo: {
        isDerby: boolean;
        derbyName?: string;
        isCupDerby: boolean;
    };
}

export function computeMatchContextStats(params: {
    userTeam: Team;
    opponent?: Team | null;
    homeTeamId: number;
    awayTeamId: number;
    isCupMatch: boolean;
    schedule: Match[];
    scorers?: MatchScorer[] | { playerId?: number; playerName: string; minute: number }[];
    simulatedWeek: number;
}): MatchContextStats {
    const { userTeam, opponent, homeTeamId, awayTeamId, isCupMatch, schedule, scorers = [], simulatedWeek } = params;

    const homeTeam = homeTeamId === userTeam.id ? userTeam : opponent;
    const awayTeam = awayTeamId === userTeam.id ? userTeam : opponent;
    const rawDerby = (homeTeam && awayTeam)
        ? checkDerbyMatch(homeTeam, awayTeam)
        : { isDerby: false as const, derbyName: undefined };

    const derbyInfo = {
        isDerby: rawDerby.isDerby,
        derbyName: rawDerby.derbyName,
        isCupDerby: rawDerby.isDerby && isCupMatch,
    };

    const playedUserMatches = (schedule || [])
        .filter(m => m.result && (m.homeTeamId === userTeam.id || m.awayTeamId === userTeam.id))
        .sort((a, b) => (a.week - b.week) || ((a.isMidweek ? 1 : 0) - (b.isMidweek ? 1 : 0)));

    // H2H within current schedule/season
    const oppId = opponent?.id ?? (homeTeamId === userTeam.id ? awayTeamId : homeTeamId);
    const h2hMatches = playedUserMatches.filter(m =>
        m.homeTeamId === oppId || m.awayTeamId === oppId
    );
    let userWins = 0;
    let draws = 0;
    let oppWins = 0;
    let lastMeetingScore: string | undefined;

    for (let i = 0; i < h2hMatches.length; i++) {
        const m = h2hMatches[i];
        if (!m.result) continue;
        const isUserHome = m.homeTeamId === userTeam.id;
        const ug = isUserHome ? m.result.homeScore : m.result.awayScore;
        const og = isUserHome ? m.result.awayScore : m.result.homeScore;
        const pens = m.penalties || m.result.penalties;
        if (ug > og) userWins++;
        else if (og > ug) oppWins++;
        else if (pens && pens.home !== pens.away) {
            const uPen = isUserHome ? pens.home : pens.away;
            const oPen = isUserHome ? pens.away : pens.home;
            if (uPen > oPen) userWins++;
            else oppWins++;
        } else {
            draws++;
        }
        if (i === h2hMatches.length - 2) {
            lastMeetingScore = `${ug}-${og}`;
        }
    }

    // Current win / unbeaten / winless streak (looking backwards up to simulatedWeek)
    const upToNow = playedUserMatches.filter(m => m.week <= simulatedWeek);
    let winStreak = 0;
    let unbeatenStreak = 0;
    let winlessStreak = 0;

    for (let i = upToNow.length - 1; i >= 0; i--) {
        const m = upToNow[i];
        if (!m.result) continue;
        const isUserHome = m.homeTeamId === userTeam.id;
        const ug = isUserHome ? m.result.homeScore : m.result.awayScore;
        const og = isUserHome ? m.result.awayScore : m.result.homeScore;
        if (ug > og) {
            if (winlessStreak > 0) break;
            winStreak++;
            unbeatenStreak++;
        } else if (ug === og) {
            if (winStreak > 0) break;
            unbeatenStreak++;
            winlessStreak++;
        } else {
            if (unbeatenStreak > 0) break;
            winlessStreak++;
        }
    }

    const streak: MatchContextStats['streak'] =
        winStreak >= 3
            ? { kind: 'win', count: winStreak }
            : unbeatenStreak >= 4
                ? { kind: 'unbeaten', count: unbeatenStreak }
                : winlessStreak >= 3
                    ? { kind: 'winless', count: winlessStreak }
                    : { kind: 'none', count: 0 };

    // Scorer stats (braces, hat-tricks, late goals >= 88')
    const goalCounts = new Map<string, number>();
    const userNames = new Set((userTeam.squad || []).map(p => p.name));
    let lateGoal: { playerName: string; minute: number; isUserGoal: boolean } | undefined;

    for (const s of scorers) {
        if (!s.playerName) continue;
        goalCounts.set(s.playerName, (goalCounts.get(s.playerName) || 0) + 1);
        if (s.minute >= 88 && (!lateGoal || s.minute >= lateGoal.minute)) {
            lateGoal = {
                playerName: s.playerName,
                minute: s.minute,
                isUserGoal: userNames.has(s.playerName),
            };
        }
    }

    const hatTricks: string[] = [];
    const braces: string[] = [];
    goalCounts.forEach((count, name) => {
        if (count >= 3) hatTricks.push(name);
        else if (count === 2) braces.push(name);
    });

    return {
        h2h: {
            played: h2hMatches.length,
            userWins,
            draws,
            oppWins,
            lastMeetingScore,
        },
        streak,
        scorersInfo: {
            hatTricks,
            braces,
            lateGoal,
        },
        derbyInfo,
    };
}

export interface ChampionMilestoneAnalysis {
    competitionId: string;
    competitionName: string;
    winnerTeam: Team;
    runnerUpTeam?: Team | null;
    previousHistoricalTitles: number;
    previousInGameTitles: number;
    totalTitlesAfter: number;
    isFirstEverInCompetition: boolean;
    consecutiveStreak: number;
    yearsSinceLastWin?: number;
    brokeDrought: boolean;
    surpassedAllTimeRecord: boolean;
    tiedAllTimeRecord: boolean;
    allTimeLeaderName?: string;
    allTimeLeaderTitles?: number;
    badgeLabel: string;
    headline: string;
    subheadline: string;
    body: string;
    statCallout: NewsStatCallout;
    tags: string[];
}

function findHistoricalRankingEntry(record: CompetitionHistoricalRecord | null, teamName: string) {
    if (!record) return undefined;
    const normTarget = normalizeClubKey(teamName);
    return record.allTimeRanking.find(entry => {
        const normEntry = normalizeClubKey(entry.teamName);
        return normEntry === normTarget || normEntry.includes(normTarget) || normTarget.includes(normEntry);
    });
}

function getPriorInGameChampionSeasons(params: {
    winnerTeam: Team;
    competitionKey: string;
    competitionName: string;
    currentSeason: number;
    seasonHistory?: SeasonHistoryRecord[];
    cup?: CupCompetition;
    previousCup?: CupCompetition;
}): number[] {
    const { winnerTeam, competitionKey, competitionName, currentSeason, seasonHistory = [], cup, previousCup } = params;
    const normWinner = normalizeClubKey(winnerTeam.name);
    const normCompName = competitionName.toLowerCase();
    const seasons = new Set<number>();

    const hasPriorSeasonHistory = seasonHistory.some(rec => rec.season < currentSeason);
    for (const rec of seasonHistory) {
        if (rec.season >= currentSeason) continue;
        // Match cups in seasonHistory
        for (const c of rec.cupWinners || []) {
            const cLower = (c.cupName || '').toLowerCase();
            if ((cLower === normCompName || cLower.includes(normCompName) || normCompName.includes(cLower)) &&
                normalizeClubKey(c.winnerName) === normWinner) {
                seasons.add(rec.season);
            }
        }
        // Match league champions in seasonHistory
        for (const l of rec.leagueChampions || []) {
            if ((l.leagueId === competitionKey || l.leagueName.toLowerCase() === normCompName) &&
                normalizeClubKey(l.champion) === normWinner) {
                seasons.add(rec.season);
            }
        }
        if (rec.leagueName.toLowerCase() === normCompName && normalizeClubKey(rec.leagueChampion) === normWinner) {
            seasons.add(rec.season);
        }
    }

    // Only consult cup.championsHistory from pre-victory snapshot (previousCup), or when seasonHistory has no prior seasons yet
    const cupHistSource = previousCup
        ? previousCup.statistics?.championsHistory
        : !hasPriorSeasonHistory
            ? (cup?.statistics?.championsHistory || []).filter((_, idx) => !(idx === 0 && cup?.winnerId === winnerTeam.id))
            : [];

    for (const hist of cupHistSource || []) {
        if (hist.season < currentSeason &&
            (hist.winnerId === winnerTeam.id || normalizeClubKey(hist.winnerName) === normWinner)) {
            seasons.add(hist.season);
        }
    }

    return Array.from(seasons).sort((a, b) => a - b);
}

export function analyzeChampionMilestone(params: {
    winnerTeam: Team;
    runnerUpTeam?: Team | null;
    competitionKey: string;
    competitionName?: string;
    currentSeason: number;
    seasonHistory?: SeasonHistoryRecord[];
    cup?: CupCompetition;
    previousCup?: CupCompetition;
    finalScoreText?: string;
    penaltiesText?: string;
    isUserClub?: boolean;
    wasDerbyFinal?: boolean;
    derbyName?: string;
}): ChampionMilestoneAnalysis {
    const {
        winnerTeam,
        runnerUpTeam,
        competitionKey,
        currentSeason,
        seasonHistory = [],
        cup,
        previousCup,
        finalScoreText,
        penaltiesText,
        isUserClub = false,
        wasDerbyFinal = false,
        derbyName,
    } = params;

    const competitionName = params.competitionName || formatCompetitionDisplayName(competitionKey);
    const histId = COMP_TO_HISTORICAL_ID[competitionKey] || competitionKey;
    const histRecord = getCompetitionHistoricalRecord(histId);
    const histEntry = findHistoricalRankingEntry(histRecord, winnerTeam.name);

    const previousHistoricalTitles = histEntry?.titles ?? 0;
    const priorInGameSeasons = getPriorInGameChampionSeasons({
        winnerTeam,
        competitionKey,
        competitionName,
        currentSeason,
        seasonHistory,
        cup,
        previousCup,
    });
    const previousInGameTitles = priorInGameSeasons.length;
    const titlesBefore = previousHistoricalTitles + previousInGameTitles;
    const totalTitlesAfter = titlesBefore + 1;

    // Real-world records let us state with certainty whether this is the club's first ever title in this tournament
    const isFirstEverInCompetition = Boolean(histRecord) && titlesBefore === 0;

    // Consecutive streak check
    let consecutiveStreak = 1;
    let checkYear = currentSeason - 1;
    while (priorInGameSeasons.includes(checkYear)) {
        consecutiveStreak++;
        checkYear--;
    }

    // Drought check
    const lastWonYear = priorInGameSeasons.length > 0
        ? priorInGameSeasons[priorInGameSeasons.length - 1]
        : histEntry?.lastWonYear;
    const yearsSinceLastWin = lastWonYear !== undefined ? Math.max(0, currentSeason - lastWonYear) : undefined;
    const brokeDrought = !isFirstEverInCompetition && yearsSinceLastWin !== undefined && yearsSinceLastWin >= 12;

    // Leader comparison
    const baseLeader = histRecord?.allTimeRanking?.[0];
    let allTimeLeaderName = baseLeader?.teamName;
    let allTimeLeaderTitles = baseLeader?.titles;
    if (baseLeader) {
        // Add any in-game wins by baseLeader prior to currentSeason
        const leaderNorm = normalizeClubKey(baseLeader.teamName);
        let extra = 0;
        for (const rec of seasonHistory) {
            if (rec.season >= currentSeason) continue;
            const wonCup = rec.cupWinners?.some(c => c.cupName.toLowerCase().includes(competitionName.toLowerCase()) && normalizeClubKey(c.winnerName) === leaderNorm);
            const wonLeague = rec.leagueChampions?.some(l => (l.leagueId === competitionKey || l.leagueName.toLowerCase() === competitionName.toLowerCase()) && normalizeClubKey(l.champion) === leaderNorm);
            if (wonCup || wonLeague) extra++;
        }
        allTimeLeaderTitles = baseLeader.titles + extra;
    }

    const isLeaderSelf = allTimeLeaderName ? normalizeClubKey(allTimeLeaderName) === normalizeClubKey(winnerTeam.name) : false;
    const surpassedAllTimeRecord = Boolean(
        allTimeLeaderTitles &&
        ((isLeaderSelf && totalTitlesAfter > allTimeLeaderTitles) || (!isLeaderSelf && totalTitlesAfter > allTimeLeaderTitles))
    );
    const tiedAllTimeRecord = Boolean(!surpassedAllTimeRecord && !isLeaderSelf && allTimeLeaderTitles && totalTitlesAfter === allTimeLeaderTitles);

    const clubHonours = getClubHistoricalHonours(winnerTeam.name);
    const scorePart = finalScoreText
        ? ` (${finalScoreText}${penaltiesText ? `, ${penaltiesText} en penales` : ''})`
        : '';
    const vsPart = runnerUpTeam ? ` ante ${runnerUpTeam.name}` : '';

    let badgeLabel = isUserClub ? 'CAMPEÓN OFICIAL' : 'CAMPEÓN DE TORNEO';
    let headline = '';
    let subheadline = '';

    if (wasDerbyFinal && derbyName) {
        badgeLabel = 'FINAL HISTÓRICA DE CLÁSICO';
        headline = `¡GLORIA EN EL ${derbyName.toUpperCase()}! ${winnerTeam.name} conquista la ${competitionName}${vsPart}`;
        subheadline = isFirstEverInCompetition
            ? `Un título inédito que queda grabado para siempre: primer trofeo de ${competitionName} ganado nada menos que ante su eterno rival${scorePart}.`
            : `Triunfo eterno ante ${runnerUpTeam?.name || 'su clásico rival'}${scorePart} para sumar la ${totalTitlesAfter}ª conquista en la historia del club.`;
    } else if (isFirstEverInCompetition) {
        badgeLabel = 'PRIMERA VEZ EN LA HISTORIA';
        headline = `¡HISTÓRICO! ${winnerTeam.name} gana su primera ${competitionName}`;
        subheadline = `Hazaña sin precedentes en ${currentSeason}: el club levanta el trofeo por primera vez${vsPart}${scorePart}.`;
    } else if (surpassedAllTimeRecord && isLeaderSelf) {
        badgeLabel = 'RÉCORD ABSOLUTO';
        headline = `Dinastía eterna: ${winnerTeam.name} conquista la ${totalTitlesAfter}ª ${competitionName} y estira su récord`;
        subheadline = `El máximo campeón histórico vuelve a reinar${vsPart}${scorePart} en la edición ${currentSeason}.`;
    } else if (surpassedAllTimeRecord || tiedAllTimeRecord) {
        badgeLabel = 'NUEVO REY HISTÓRICO';
        headline = surpassedAllTimeRecord
            ? `¡Nuevo rey! ${winnerTeam.name} alcanza ${totalTitlesAfter} títulos y lidera la historia de ${competitionName}`
            : `Empata el récord: ${winnerTeam.name} iguala a ${allTimeLeaderName} con ${totalTitlesAfter} títulos de ${competitionName}`;
        subheadline = `Consagración histórica${vsPart}${scorePart} para escalar a la cima del palmarés.`;
    } else if (consecutiveStreak >= 2) {
        const prefix = consecutiveStreak === 2 ? 'Bicampeón' : consecutiveStreak === 3 ? 'Tricampeón' : `${consecutiveStreak}x Campeón consecutivo`;
        badgeLabel = prefix.toUpperCase();
        headline = `¡${prefix}! ${winnerTeam.name} retiene la ${competitionName} en ${currentSeason}`;
        subheadline = `Venció${vsPart}${scorePart} y suma ${totalTitlesAfter} estrellas en la competición.`;
    } else if (brokeDrought && yearsSinceLastWin && lastWonYear) {
        badgeLabel = `FIN DE SEQUÍA (${yearsSinceLastWin} AÑOS)`;
        headline = `¡${yearsSinceLastWin} años después! ${winnerTeam.name} vuelve a conquistar la ${competitionName}`;
        subheadline = `No celebraba este trofeo desde ${lastWonYear}. Derrotó${vsPart}${scorePart} para sumar su ${totalTitlesAfter}º título.`;
    } else {
        headline = `${winnerTeam.name} se corona campeón de la ${competitionName} ${currentSeason}`;
        subheadline = `Se impuso${vsPart}${scorePart}${histRecord ? ` y alcanza ${totalTitlesAfter} conquistas históricas en el certamen` : ''}.`;
    }

    const bodyLines: string[] = [
        `${winnerTeam.name} escribió una página dorada en la temporada ${currentSeason} al adjudicarse la ${competitionName}${vsPart}${scorePart}.`,
    ];

    if (isFirstEverInCompetition) {
        bodyLines.push(`Hasta hoy, las vitrinas de ${winnerTeam.name} no registraban ningún título oficial de ${competitionName}. Con esta consagración, ingresa por primera vez en el cuadro de honor histórico de la competencia.`);
    } else if (brokeDrought && lastWonYear) {
        bodyLines.push(`La espera de ${yearsSinceLastWin} años llegó a su fin: desde ${lastWonYear} que la institución no daba la vuelta olímpica en este torneo, acumulando ahora ${totalTitlesAfter} títulos oficiales del certamen.`);
    } else if (histRecord) {
        bodyLines.push(`Con esta vuelta olímpica, el club eleva su palmarés en ${competitionName} a ${totalTitlesAfter} coronas (${previousHistoricalTitles} previas a la era actual + ${previousInGameTitles + 1} en esta etapa).`);
    }

    if (allTimeLeaderName && allTimeLeaderTitles) {
        bodyLines.push(`En la tabla histórica de la competición, la referencia máxima sigue siendo ${allTimeLeaderName} (${isLeaderSelf ? totalTitlesAfter : allTimeLeaderTitles} títulos).`);
    } else if (clubHonours && clubHonours.totalOfficialTitles > 0) {
        bodyLines.push(`Palmarés histórico de referencia del club: ${clubHonours.totalOfficialTitles} títulos oficiales previos (${clubHonours.highlights.slice(0, 2).join(' · ')}).`);
    }

    const statValue = histRecord
        ? `${totalTitlesAfter}º título`
        : `${winnerTeam.name} (${currentSeason})`;

    const statDetail = isFirstEverInCompetition
        ? `1ª conquista histórica en ${competitionName}`
        : brokeDrought && lastWonYear
            ? `Rompe sequía de ${yearsSinceLastWin} años (último: ${lastWonYear})`
            : allTimeLeaderName && allTimeLeaderTitles
                ? `Líder histórico: ${allTimeLeaderName} (${isLeaderSelf ? totalTitlesAfter : allTimeLeaderTitles})`
                : `Temporada ${currentSeason}`;

    return {
        competitionId: histId,
        competitionName,
        winnerTeam,
        runnerUpTeam,
        previousHistoricalTitles,
        previousInGameTitles,
        totalTitlesAfter,
        isFirstEverInCompetition,
        consecutiveStreak,
        yearsSinceLastWin,
        brokeDrought,
        surpassedAllTimeRecord,
        tiedAllTimeRecord,
        allTimeLeaderName,
        allTimeLeaderTitles,
        badgeLabel,
        headline,
        subheadline,
        body: bodyLines.join('\n\n'),
        statCallout: {
            label: `Palmarés en ${competitionName}`,
            value: statValue,
            detail: statDetail,
        },
        tags: [
            competitionName,
            isFirstEverInCompetition ? 'Primera Vez' : consecutiveStreak >= 2 ? 'Bicampeón' : 'Campeón',
            winnerTeam.shortName || winnerTeam.name,
        ],
    };
}
