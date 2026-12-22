import { ClubBaselineSnapshot, ClubMembership, GameState, PlayerProfile, PresidentialStint, Stadium, Team } from '../types';

export interface PresidentLevelDef {
    level: number;
    minXp: number;
    title: string;
    hierarchy: string;
    desc: string;
}

const HIERARCHY_TIERS: Array<{ maxLevel: number; hierarchy: string; title: string; desc: string }> = [
    { maxLevel: 10, hierarchy: 'I. Vocal de Comisión', title: 'Vocal de Comisión', desc: 'Dando los primeros pasos en la conducción institucional.' },
    { maxLevel: 14, hierarchy: 'II. Dirigente de Base', title: 'Dirigente de Base', desc: 'Construyendo respaldo en el club y la asamblea.' },
    { maxLevel: 24, hierarchy: 'III. Dirigente Nacional', title: 'Dirigente Nacional', desc: 'Reconocido en las comisiones y torneos del país.' },
    { maxLevel: 34, hierarchy: 'IV. Referente Institucional', title: 'Referente Institucional', desc: 'Gestión sólida tras múltiples temporadas y mercados.' },
    { maxLevel: 44, hierarchy: 'V. Caudillo Continental', title: 'Caudillo Continental', desc: 'Peso real en confederaciones y copas internacionales.' },
    { maxLevel: 59, hierarchy: 'VI. Estratega de Élite', title: 'Estratega de Élite', desc: 'Domina finanzas, planteles y presiones de primer nivel.' },
    { maxLevel: 69, hierarchy: 'VII. Arquitecto de Dinastías', title: 'Arquitecto de Dinastías', desc: 'Forja ciclos históricos ganadores durante décadas.' },
    { maxLevel: 79, hierarchy: 'VIII. Embajador del Fútbol', title: 'Embajador del Fútbol', desc: 'Referencia obligada en las cumbres mundiales.' },
    { maxLevel: 89, hierarchy: 'IX. Prócer Mundial', title: 'Prócer Mundial', desc: 'Trayectoria monumental en títulos y legado.' },
    { maxLevel: 99, hierarchy: 'X. Inmortal del Deporte', title: 'Inmortal del Deporte', desc: 'Entre los dirigentes más grandes de la historia.' },
    { maxLevel: 100, hierarchy: 'X. Leyenda Eterna APEX', title: 'Leyenda Eterna APEX', desc: 'La cúspide absoluta de la dirigencia futbolística.' },
];

function computeMinXpForLevel(level: number): number {
    if (level <= 1) return 0;
    const x = level - 1;
    // Calibrated slow curve: Lv.5 ≈ 130 XP (~2 seasons), Lv.15 ≈ 1,100 XP (~12-15 seasons),
    // Lv.30 ≈ 3,800 XP (~40 seasons), Lv.50 ≈ 9,800 XP (~100 seasons), Lv.100 ≈ 36,000 XP (~300+ seasons)
    return Math.round((25 * x + 2.8 * x * x + 0.008 * x * x * x) / 5) * 5;
}

export const PRESIDENT_LEVELS: PresidentLevelDef[] = Array.from({ length: 100 }, (_, idx) => {
    const level = idx + 1;
    const tier = HIERARCHY_TIERS.find(t => level <= t.maxLevel) || HIERARCHY_TIERS[HIERARCHY_TIERS.length - 1];
    return {
        level,
        minXp: computeMinXpForLevel(level),
        title: tier.title,
        hierarchy: tier.hierarchy,
        desc: tier.desc,
    };
});

export interface PresidentialStyleModifiers {
    id: 'Equilibrado' | 'Canterano' | 'Galáctico' | 'Pragmático';
    operationalCostMultiplier: number;
    merchandisingMultiplier: number;
    youthBonus: number;
    youthPromotionXpBonus: number;
    starSigningApprovalBonus: number;
    xpWinMultiplier: number;
    winConfidenceBonus: number;
    lossConfidenceBuffer: number;
    perkSummary: string;
}

const STYLE_MODIFIERS_MAP: Record<PresidentialStyleModifiers['id'], PresidentialStyleModifiers> = {
    Equilibrado: {
        id: 'Equilibrado',
        operationalCostMultiplier: 0.95,
        merchandisingMultiplier: 1,
        youthBonus: 0,
        youthPromotionXpBonus: 0,
        starSigningApprovalBonus: 0,
        xpWinMultiplier: 1,
        winConfidenceBonus: 0,
        lossConfidenceBuffer: 1,
        perkSummary: '-5% gastos operativos · +1 contención directiva en derrotas'
    },
    Canterano: {
        id: 'Canterano',
        operationalCostMultiplier: 1,
        merchandisingMultiplier: 1,
        youthBonus: 3,
        youthPromotionXpBonus: 3,
        starSigningApprovalBonus: 0,
        xpWinMultiplier: 1,
        winConfidenceBonus: 0,
        lossConfidenceBuffer: 0,
        perkSummary: '+3 potencial en nuevos juveniles · +3 XP extra por promoción'
    },
    Galáctico: {
        id: 'Galáctico',
        operationalCostMultiplier: 1,
        merchandisingMultiplier: 1.15,
        youthBonus: 0,
        youthPromotionXpBonus: 0,
        starSigningApprovalBonus: 3,
        xpWinMultiplier: 1,
        winConfidenceBonus: 0,
        lossConfidenceBuffer: 0,
        perkSummary: '+15% ingresos merchandising · +3 aprobación por estrellas'
    },
    Pragmático: {
        id: 'Pragmático',
        operationalCostMultiplier: 1,
        merchandisingMultiplier: 1,
        youthBonus: 0,
        youthPromotionXpBonus: 0,
        starSigningApprovalBonus: 0,
        xpWinMultiplier: 1.25,
        winConfidenceBonus: 1,
        lossConfidenceBuffer: -1,
        perkSummary: '+25% XP y +1 confianza en victorias · Mayor exigencia'
    }
};

export const getPresidentialStyleModifiers = (style?: string): PresidentialStyleModifiers => {
    if (style && style in STYLE_MODIFIERS_MAP) {
        return STYLE_MODIFIERS_MAP[style as PresidentialStyleModifiers['id']];
    }
    return STYLE_MODIFIERS_MAP.Equilibrado;
};

export const getPresidentLevelInfo = (rawXp: number = 0) => {
    const totalXp = Math.max(0, Math.round(rawXp));
    let current = PRESIDENT_LEVELS[0];
    let next = PRESIDENT_LEVELS[1];

    for (let i = 0; i < PRESIDENT_LEVELS.length; i++) {
        if (totalXp >= PRESIDENT_LEVELS[i].minXp) {
            current = PRESIDENT_LEVELS[i];
            next = PRESIDENT_LEVELS[i + 1] || PRESIDENT_LEVELS[i];
        } else {
            break;
        }
    }

    const isMax = next.minXp <= current.minXp;
    const xpInLevel = totalXp - current.minXp;
    const xpNeeded = next.minXp - current.minXp || 1;
    const progress = isMax ? 100 : Math.min(100, Math.max(0, Math.round((xpInLevel / xpNeeded) * 100)));

    return {
        ...current,
        currentXp: totalXp,
        nextLevelXp: next.minXp,
        progress
    };
};

export const getClubRequiredLevel = (_tier: Team['tier']): number => {
    // All clubs are open for presidential election regardless of prestige level
    return 1;
};

export const getTrophyXpReward = (name: string, type: 'league' | 'cup' = 'cup'): number => {
    const n = (name || '').toLowerCase();
    if (/mundial de clubes|club world cup|intercontinental/.test(n)) return 80;
    if (/libertadores|champions league/.test(n)) return 60;
    if (/supercopa|recopa|community shield|cruyff shield|trophee|trophée|campeon de campeones|campeón de campeones|trofeo de campeones|supertaca|supertaça|superliga/.test(n)) return 8;
    if (/ascenso|reducido|playoff|promocion|promoción|championship|segunda|serie b|2\. bundesliga|ligue 2|primera b|intermedia|expansión|eerstedivisie|portugal 2/.test(n)) return 20;
    if (type === 'league' || /apertura|clausura|liga|premier|bundesliga|serie a|ligue 1|brasileir|eredivisie|primeira|mls/.test(n)) return 30;
    return 15; // National cup / Europa League / Sudamericana
};

export const calculateBaselinePresidentXp = (state: GameState): number => {
    let wins = 0;
    let draws = 0;

    (state.seasonHistory || []).forEach(rec => {
        wins += rec.userWon || 0;
        draws += rec.userDrawn || 0;
    });

    const currentTable = state.leagueTables?.[state.team.leagueId] || [];
    const currentRow = currentTable.find(r => r.teamId === state.team.id);
    if (currentRow) {
        wins += currentRow.won || 0;
        draws += currentRow.drawn || 0;
    }

    const trophyXp = (state.team.trophyCabinet || []).reduce(
        (sum, t) => sum + getTrophyXpReward(t.name, t.type),
        0
    );
    const fulfilledPromises = (state.electoralPromises || []).filter(p => p.fulfilled).length;
    const completedMandates = Math.max(0, (state.mandate?.totalMandates || 1) - 1);

    return (wins * 2) + (draws * 1) + trophyXp + (fulfilledPromises * 8) + (completedMandates * 25);
};

export const awardPresidentXp = (
    profile: PlayerProfile | undefined,
    delta: number,
    gameMode?: GameState['gameMode']
): PlayerProfile => {
    const base: PlayerProfile = profile || { name: 'Presidente', experience: 0 };
    if (gameMode === 'FREE') return base;
    const nextXp = Math.max(0, Math.round((base.experience || 0) + delta));
    return {
        ...base,
        experience: nextXp
    };
};

export const createClubBaselineSnapshot = (params: {
    team: Team;
    stadium: Stadium;
    balance: number;
    debt?: number;
    weeklyWages?: number;
    membership?: ClubMembership;
    startSeason: number;
    historicalTitlesBefore?: number;
}): ClubBaselineSnapshot => {
    const {
        team,
        stadium,
        balance,
        debt = 0,
        weeklyWages,
        membership,
        startSeason,
        historicalTitlesBefore = 0
    } = params;
    const avgOvr = team.squadPower?.overall || (
        team.squad.length > 0
            ? Math.round(team.squad.reduce((sum, p) => sum + p.rating, 0) / team.squad.length)
            : 70
    );
    const computedWages = weeklyWages ?? team.squad.reduce((sum, p) => sum + (p.wage || 0), 0);

    return {
        clubId: team.id,
        clubName: team.name,
        leagueId: team.leagueId,
        startSeason,
        initialBalance: Math.round(balance),
        initialDebt: Math.round(debt),
        initialWeeklyWages: Math.round(computedWages),
        initialActiveMembers: membership?.activeMembers ?? team.stadiumCapacity ?? 10000,
        initialStadiumCapacity: stadium.capacity,
        initialFacilityLevel: stadium.facilityLevel || 1,
        initialSquadOvr: avgOvr,
        historicalTitlesBefore,
        initialRosterSize: team.squad.length,
    };
};

export const buildCurrentStintArchive = (
    state: GameState,
    status: PresidentialStint['status']
): PresidentialStint => {
    let totalMatches = 0;
    let wins = 0;
    let draws = 0;
    let losses = 0;
    let seasonsForClub = 0;

    (state.seasonHistory || []).forEach(rec => {
        if (rec.userTeamId === state.team.id) {
            seasonsForClub++;
            wins += rec.userWon || 0;
            draws += rec.userDrawn || 0;
            losses += rec.userLost || 0;
            totalMatches += (rec.userWon || 0) + (rec.userDrawn || 0) + (rec.userLost || 0);
        }
    });

    const currentRow = (state.leagueTables?.[state.team.leagueId] || []).find(r => r.teamId === state.team.id);
    if (currentRow) {
        wins += currentRow.won || 0;
        draws += currentRow.drawn || 0;
        losses += currentRow.lost || 0;
        totalMatches += currentRow.played || 0;
    }

    const winPercentage = totalMatches > 0 ? Math.round((wins / totalMatches) * 100) : 0;
    const totalMandates = state.mandate?.totalMandates || 1;
    const startSeason = state.mandate?.startYear || Math.max(2026, state.season - Math.max(0, seasonsForClub));

    const finalDebt = (state.finances?.activeLoans || []).reduce((sum, l) => sum + (l.remainingAmount || 0), 0);
    const finalOvr = state.team.squadPower?.overall || (
        state.team.squad.length > 0
            ? Math.round(state.team.squad.reduce((sum, p) => sum + p.rating, 0) / state.team.squad.length)
            : 70
    );

    return {
        clubId: state.team.id,
        clubName: state.team.name,
        startSeason,
        endSeason: state.season,
        seasonsManaged: Math.max(1, seasonsForClub + (currentRow && currentRow.played > 0 ? 1 : 0)),
        mandatesCompleted: Math.max(0, totalMandates - 1),
        trophiesWon: (state.team.trophyCabinet || []).map(t => `${t.name} (T.${t.season})`),
        winPercentage,
        totalMatches,
        wins,
        draws,
        losses,
        electionsWon: Math.max(0, totalMandates - 1),
        status,
        baseline: state.currentStintBaseline,
        finalBalance: state.finances?.balance ?? 0,
        finalDebt,
        finalActiveMembers: state.membership?.activeMembers ?? state.stadium?.capacity ?? 0,
        finalStadiumCapacity: state.stadium?.capacity ?? state.team.stadiumCapacity ?? 0,
        finalFacilityLevel: state.stadium?.facilityLevel ?? 1,
        finalSquadOvr: finalOvr,
    };
};
