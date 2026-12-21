import { ClubBaselineSnapshot, ClubMembership, GameState, PlayerProfile, PresidentialStint, Stadium, Team } from '../types';

export interface PresidentLevelDef {
    level: number;
    minXp: number;
    title: string;
    desc: string;
}

export const PRESIDENT_LEVELS: PresidentLevelDef[] = [
    { level: 1, minXp: 0, title: 'Gestor Novato', desc: 'Dando los primeros pasos en la dirigencia deportiva.' },
    { level: 2, minXp: 400, title: 'Dirigente Comunitario', desc: 'Respaldo barrial y confianza de socios cercanos.' },
    { level: 3, minXp: 1000, title: 'Gestor Consolidado', desc: 'Capaz de liderar asambleas y proyectos a mediano plazo.' },
    { level: 4, minXp: 1800, title: 'Estratega Institucional', desc: 'Experto en finanzas, estatutos y negociaciones.' },
    { level: 5, minXp: 2800, title: 'Líder Político', desc: 'Gran peso en los comités de la liga y respeto gremial.' },
    { level: 6, minXp: 4000, title: 'Gran Negociador', desc: 'Atracción de patrocinadores multinacionales y fichajes estelares.' },
    { level: 7, minXp: 5500, title: 'Arquitecto Deportivo', desc: 'Construye proyectos competitivos sostenibles a largo plazo.' },
    { level: 8, minXp: 7300, title: 'Referente de Liga', desc: 'Voz influyente en las decisiones de la federación.' },
    { level: 9, minXp: 9500, title: 'Patriarca del Club', desc: 'Estatura histórica dentro de la institución.' },
    { level: 10, minXp: 12000, title: 'Figura Nacional', desc: 'Reconocimiento unánime en todo el fútbol del país.' },
    { level: 11, minXp: 14800, title: 'Estratega de Élite', desc: 'Domina mercados, finanzas y vestuarios de máxima presión.' },
    { level: 12, minXp: 18000, title: 'Caudillo Institucional', desc: 'Respaldo masivo de la masa societaria tras múltiples ciclos.' },
    { level: 13, minXp: 21500, title: 'Barón del Fútbol', desc: 'Poder real en las mesas ejecutivas del continente.' },
    { level: 14, minXp: 25500, title: 'Figura Continental', desc: 'Respetado por federaciones y confederaciones.' },
    { level: 15, minXp: 30000, title: 'Maestro de Dinastías', desc: 'Capaz de sostener hegemonías deportivas durante décadas.' },
    { level: 16, minXp: 34800, title: 'Prócer del Deporte', desc: 'Su gestión se estudia como modelo institucional.' },
    { level: 17, minXp: 40000, title: 'Embajador Mundial', desc: 'Presencia habitual en las grandes cumbres internacionales.' },
    { level: 18, minXp: 45500, title: 'Arquitecto de Imperios', desc: 'Transforma clubes en potencias económicas y deportivas.' },
    { level: 19, minXp: 51500, title: 'Leyenda Presidencial', desc: 'Su nombre está grabado en los anales del fútbol.' },
    { level: 20, minXp: 58000, title: 'Icono Histórico', desc: 'Referencia obligada de toda una era del fútbol mundial.' },
    { level: 21, minXp: 64500, title: 'Eminencia Global', desc: 'Autoridad moral y deportiva sin fronteras.' },
    { level: 22, minXp: 71500, title: 'Titán Institucional', desc: 'Legado casi inigualable en trofeos y patrimonio.' },
    { level: 23, minXp: 79000, title: 'Mito del Deporte', desc: 'Inmortal en la historia del fútbol internacional.' },
    { level: 24, minXp: 87000, title: 'Inmortal del Fútbol', desc: 'Entre los dirigentes más grandes de todos los tiempos.' },
    { level: 25, minXp: 96000, title: 'Leyenda Eterna APEX', desc: 'La cúspide absoluta de la dirigencia futbolística.' }
];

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
        youthPromotionXpBonus: 15,
        starSigningApprovalBonus: 0,
        xpWinMultiplier: 1,
        winConfidenceBonus: 0,
        lossConfidenceBuffer: 0,
        perkSummary: '+3 potencial en nuevos juveniles · +15 XP por promoción'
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

export const getClubRequiredLevel = (tier: Team['tier']): number => {
    if (tier === 'Top') return 4;
    if (tier === 'Mid') return 2;
    return 1;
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

    const trophies = state.team.trophyCabinet?.length || 0;
    const fulfilledPromises = (state.electoralPromises || []).filter(p => p.fulfilled).length;
    const completedMandates = Math.max(0, (state.mandate?.totalMandates || 1) - 1);

    return (wins * 8) + (draws * 3) + (trophies * 90) + (fulfilledPromises * 35) + (completedMandates * 120);
};

export const awardPresidentXp = (profile: PlayerProfile | undefined, delta: number): PlayerProfile => {
    const base: PlayerProfile = profile || { name: 'Presidente', experience: 0 };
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
