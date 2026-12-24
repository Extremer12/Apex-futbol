import { Stadium, Sponsor, Team, SponsorSector, SponsorPrestige, TicketPolicy, ClubDirectives, LeagueId, ClubComplexKey, ClubFacilities, PreseasonTourKey } from '../../types';
import { getTeamStadium } from '../../data/stadiums';
import { getClubHistoricalHonours } from '../../data/historicalHonours';
import {
    EUROPE_SECONDARY_FIRST_DIVS,
    getRegionalFinancialScale,
    isNorthAmericanClubLeague,
    isSouthAmericanClubLeague,
} from './regionalEconomy';

export interface BrandDefinition {
    name: string;
    type: Sponsor['type'];
    sector: SponsorSector;
    prestige: SponsorPrestige;
    brandColor: string;
    description: string;
    fanApprovalImpact: number;
    clauses: string[];
    allowedTiers?: ('Top' | 'Mid' | 'Lower')[];
}

export const BRAND_CATALOG: BrandDefinition[] = [
    // --- Camiseta Principal (Shirt) ---
    {
        name: 'Fly Emirates',
        type: 'shirt',
        sector: 'airline',
        prestige: 'Global',
        brandColor: '#D71920',
        description: 'Aerolínea internacional de lujo de Oriente Medio con máxima proyección mundial.',
        fanApprovalImpact: 0,
        clauses: ['Exige clasificación a Copa Continental', 'Penalización 20% si el equipo desciende']
    },
    {
        name: 'Spotify',
        type: 'shirt',
        sector: 'tech',
        prestige: 'Global',
        brandColor: '#1DB954',
        description: 'Gigante sueco de streaming musical con impacto masivo en audiencia joven.',
        fanApprovalImpact: 2,
        clauses: ['Bono por partidos de máxima audiencia']
    },
    {
        name: 'Allianz Group',
        type: 'shirt',
        sector: 'banking',
        prestige: 'Global',
        brandColor: '#003780',
        description: 'Consorcio financiero y asegurador multinacional con solvencia garantizada.',
        fanApprovalImpact: 0,
        clauses: ['Cláusula de solvencia: prohíbe incurrir en déficit']
    },
    {
        name: 'Stake Sports',
        type: 'shirt',
        sector: 'betting',
        prestige: 'Continental',
        brandColor: '#1475E1',
        description: 'Plataforma internacional de casino online y apuestas. Paga cifras récord pero genera recelo ético.',
        fanApprovalImpact: -6,
        clauses: ['Aumento de prima fija del 25%', 'Rechazo de sectores conservadores de la masa societaria']
    },
    {
        name: 'Pirelli',
        type: 'shirt',
        sector: 'automotive',
        prestige: 'Continental',
        brandColor: '#FFE500',
        description: 'Histórica firma italiana de neumáticos vinculada a la élite deportiva del motor.',
        fanApprovalImpact: 1,
        clauses: ['Bono por victorias en derbis y clásicos']
    },
    {
        name: 'Rakuten',
        type: 'shirt',
        sector: 'tech',
        prestige: 'Global',
        brandColor: '#BF0000',
        description: 'Conglomerado tecnológico de comercio electrónico y servicios digitales.',
        fanApprovalImpact: 0,
        clauses: ['Bono si el equipo finaliza en el Top 6']
    },
    {
        name: 'Cervecería Quilmes',
        type: 'shirt',
        sector: 'beverage',
        prestige: 'Regional',
        brandColor: '#005BAA',
        description: 'Marca cervecera tradicional emblemática con enorme arraigo y cariño popular entre los hinchas.',
        fanApprovalImpact: 5,
        clauses: ['Bono de celebración por permanencia o títulos']
    },
    {
        name: 'Estrella Galicia',
        type: 'shirt',
        sector: 'beverage',
        prestige: 'Regional',
        brandColor: '#C41230',
        description: 'Cerveza de tradición artesanal con altísima estima y fidelidad en la afición.',
        fanApprovalImpact: 5,
        clauses: ['Bono por alcanzar rondas finales de copa nacional']
    },
    {
        name: 'Banco Santander',
        type: 'shirt',
        sector: 'banking',
        prestige: 'Global',
        brandColor: '#EC0000',
        description: 'Entidad financiera de referencia global con presencia masiva en torneos oficiales.',
        fanApprovalImpact: 0,
        clauses: ['Auditoría semestral de estabilidad económica']
    },
    {
        name: 'Betway Sports',
        type: 'shirt',
        sector: 'betting',
        prestige: 'Continental',
        brandColor: '#00A826',
        description: 'Operador de pronósticos deportivos con fuerte presupuesto comercial inmediato.',
        fanApprovalImpact: -5,
        clauses: ['Bono por partidos invicto como local']
    },
    {
        name: 'Red Bull',
        type: 'shirt',
        sector: 'beverage',
        prestige: 'Global',
        brandColor: '#DA291C',
        description: 'Multinacional de bebidas energéticas enfocada en ritmo vertiginoso y juventud.',
        fanApprovalImpact: -2,
        clauses: ['Exige promedio de edad de plantilla inferior a 27 años']
    },

    // --- Proveedor Técnico (Kit) ---
    {
        name: 'Nike',
        type: 'kit',
        sector: 'apparel',
        prestige: 'Global',
        brandColor: '#FFFFFF',
        description: 'El coloso mundial del calzado y ropa técnica deportiva con distribución mundial inigualable.',
        fanApprovalImpact: 2,
        clauses: ['Regalías del 10% adicional por merchandising']
    },
    {
        name: 'Adidas',
        type: 'kit',
        sector: 'apparel',
        prestige: 'Global',
        brandColor: '#E5E5E5',
        description: 'La leyenda de las tres tiras. Sinónimo de grandeza e historia en el fútbol europeo y sudamericano.',
        fanApprovalImpact: 2,
        clauses: ['Bono por clasificar a torneos internacionales']
    },
    {
        name: 'Puma',
        type: 'kit',
        sector: 'apparel',
        prestige: 'Global',
        brandColor: '#FF7300',
        description: 'Firma alemana de innovación estética, velocidad y diseños modernos para la juventud.',
        fanApprovalImpact: 1,
        clauses: ['Bono por jugador joven canterano titular']
    },
    {
        name: 'Kappa',
        type: 'kit',
        sector: 'apparel',
        prestige: 'Regional',
        brandColor: '#1E3A8A',
        description: 'Marca retro italiana de culto venerada por los coleccionistas de indumentaria futbolística.',
        fanApprovalImpact: 4,
        clauses: ['Bono por fidelidad societaria']
    },
    {
        name: 'Umbro',
        type: 'kit',
        sector: 'apparel',
        prestige: 'Regional',
        brandColor: '#002B49',
        description: 'Pioneros ingleses de la vestimenta tradicional de fútbol con herencia centenaria.',
        fanApprovalImpact: 3,
        clauses: ['Bono por victorias en el estadio propio']
    },
    {
        name: 'Macron',
        type: 'kit',
        sector: 'apparel',
        prestige: 'Continental',
        brandColor: '#0284C7',
        description: 'Especialistas europeos en confección técnica de alta calidad para clubes competitivos.',
        fanApprovalImpact: 0,
        clauses: ['Descuento del 15% en costos de vestuario']
    },
    {
        name: 'Joma',
        type: 'kit',
        sector: 'apparel',
        prestige: 'Regional',
        brandColor: '#0284C7',
        description: 'Empresa española con enorme confiabilidad y excelente ratio coste/beneficio para ligas nacionales.',
        fanApprovalImpact: 2,
        clauses: ['Bono por evitar el descenso']
    },

    // --- Naming Rights Estadio (Stadium) ---
    {
        name: 'Allianz',
        type: 'stadium',
        sector: 'banking',
        prestige: 'Global',
        brandColor: '#003780',
        description: 'Red global de estadios vanguardistas con arquitectura de referencia planetaria.',
        fanApprovalImpact: 1,
        clauses: ['Contrato a largo plazo de máxima estabilidad']
    },
    {
        name: 'Emirates Ground',
        type: 'stadium',
        sector: 'airline',
        prestige: 'Global',
        brandColor: '#D71920',
        description: 'Denominación aerocomercial con remodelación de zonas de hospitalidad VIP.',
        fanApprovalImpact: 0,
        clauses: ['Inversión adicional en infraestructura de palcos']
    },
    {
        name: 'Spotify Park',
        type: 'stadium',
        sector: 'tech',
        prestige: 'Global',
        brandColor: '#1DB954',
        description: 'Concepto de estadio conectado a conciertos musicales y experiencias inmersivas.',
        fanApprovalImpact: 2,
        clauses: ['Bono por afluencia superior al 90%']
    },
    {
        name: 'Etihad Stadium',
        type: 'stadium',
        sector: 'airline',
        prestige: 'Global',
        brandColor: '#D9A74A',
        description: 'Naming rights institucional con gran respaldo de capital e infraestructuras anexas.',
        fanApprovalImpact: 0,
        clauses: ['Renovación automática sujeta a títulos']
    },
    {
        name: 'Amazon Prime Arena',
        type: 'stadium',
        sector: 'tech',
        prestige: 'Global',
        brandColor: '#00A8E1',
        description: 'Asociación tecnológica para transmisiones en alta definición y eventos globales.',
        fanApprovalImpact: 1,
        clauses: ['Bono por partidos transmitidos en prime time']
    },
    {
        name: 'Estadio Cervecería Mahou / Quilmes',
        type: 'stadium',
        sector: 'beverage',
        prestige: 'Regional',
        brandColor: '#B91C1C',
        description: 'Naming tradicional que respeta la mística y reduce precios de bebidas para los hinchas.',
        fanApprovalImpact: 5,
        clauses: ['Cláusula popular: precios accesibles en cantinas']
    },

    // --- Secundario / Manga / Ciudad Deportiva (Training) ---
    {
        name: 'Gatorade',
        type: 'training',
        sector: 'beverage',
        prestige: 'Global',
        brandColor: '#FF6600',
        description: 'Nutrición científica e hidratación oficial en campos de entrenamiento y banco de suplentes.',
        fanApprovalImpact: 2,
        clauses: ['Bono si el equipo mantiene alta condición física']
    },
    {
        name: 'Monster Energy',
        type: 'training',
        sector: 'beverage',
        prestige: 'Global',
        brandColor: '#74FF00',
        description: 'Patrocinio dinámico en manga de camiseta para deportes de alta intensidad.',
        fanApprovalImpact: 0,
        clauses: ['Bono por racha de 3 partidos invictos']
    },
    {
        name: 'DHL Express',
        type: 'training',
        sector: 'tech',
        prestige: 'Global',
        brandColor: '#FFCC00',
        description: 'Logística global encargada del transporte y equipamiento en giras del club.',
        fanApprovalImpact: 1,
        clauses: ['Bono por desplazamientos internacionales']
    },
    {
        name: 'Visit Tourism Board',
        type: 'training',
        sector: 'airline',
        prestige: 'Continental',
        brandColor: '#0284C7',
        description: 'Promoción turística internacional en manga de camiseta de juego.',
        fanApprovalImpact: -2,
        clauses: ['Exige partidos en torneos televisados']
    },
    {
        name: 'Beko Home',
        type: 'training',
        sector: 'tech',
        prestige: 'Continental',
        brandColor: '#006699',
        description: 'Equipamiento de cocina y acondicionamiento para la residencia del club y cantera.',
        fanApprovalImpact: 1,
        clauses: ['Bono por canteranos debutantes']
    },
    {
        name: 'Motors Regional',
        type: 'training',
        sector: 'automotive',
        prestige: 'Regional',
        brandColor: '#475569',
        description: 'Concesionaria regional que provee vehículos para traslados oficiales y directivos.',
        fanApprovalImpact: 3,
        clauses: ['Bono por compromiso de patrocinio local']
    }
];

export const MAX_STADIUM_FACILITY_LEVEL = 10;
export const MAX_WORLD_STADIUM_CAPACITY = 120_000;

const SECOND_DIV_LEAGUES = new Set<string>([
    LeagueId.CHAMPIONSHIP,
    LeagueId.SEGUNDA_DIVISION_ESP,
    LeagueId.ZWEITE_BUNDESLIGA,
    LeagueId.SERIE_B_ITA,
    LeagueId.LIGUE_2,
    LeagueId.PRIMERA_NACIONAL,
    LeagueId.SERIE_B_BR,
    LeagueId.DIVISION_INTERMEDIA_PAR,
    LeagueId.LIGA_EXPANSION_MX,
    LeagueId.PRIMERA_B_CHILE,
    LeagueId.PRIMERA_B_COLOMBIA,
    LeagueId.LIGA_PORTUGAL_2,
    LeagueId.EERSTEDIVISIE,
    LeagueId.SEGUNDA_DIVISION_URU,
    LeagueId.SERIE_B_ECU,
]);

export const computeStadiumMaintenance = (
    capacity: number,
    leagueId?: string,
    facilityLevel: number = 1
): number => {
    const isSouthAm = isSouthAmericanClubLeague(leagueId);
    const isNorthAm = isNorthAmericanClubLeague(leagueId);
    const isEuroMid = EUROPE_SECONDARY_FIRST_DIVS.has(leagueId as string);
    const maintenancePerSeat = isSouthAm ? 1.5 : isNorthAm ? 1.75 : isEuroMid ? 1.9 : 2.6;
    const facilityUpkeepFactor = 1 + (Math.max(1, facilityLevel) - 1) * 0.06;
    const megaScaleFactor =
        capacity >= 100_000 ? 1.95 :
        capacity >= 85_000 ? 1.55 :
        capacity >= 70_000 ? 1.25 :
        1.0;
    return Math.max(10_000, Math.floor(capacity * maintenancePerSeat * facilityUpkeepFactor * megaScaleFactor));
};

export const getMaxStadiumCapacity = (_leagueId?: string): number => {
    return MAX_WORLD_STADIUM_CAPACITY;
};

/**
 * Computes authentic starting stadium infrastructure level (1..10) from real club
 * stature, league tier, stadium capacity, and historical honours.
 */
export const computeInitialStadiumFacilityLevel = (team: Team, capacity: number): number => {
    const leagueId = String(team.leagueId || '');
    const isSecondDiv = SECOND_DIV_LEAGUES.has(leagueId);
    const hist = getClubHistoricalHonours(team.name);
    const totalTitles = (hist?.totalOfficialTitles || 0) + (team.trophyCabinet?.length || 0);
    const intlTitles = (hist?.continentalCups || 0) + (hist?.intercontinental || 0);

    if (isSecondDiv) {
        return (capacity >= 22_000 || totalTitles >= 6) ? 2 : 1;
    }

    const isSouthAm = isSouthAmericanClubLeague(leagueId);
    const isNorthAm = isNorthAmericanClubLeague(leagueId);
    const isEuroMid = EUROPE_SECONDARY_FIRST_DIVS.has(leagueId);

    if (isSouthAm) {
        if (team.tier === 'Top') {
            return (capacity >= 50_000 || totalTitles >= 35 || intlTitles >= 2) ? 6 : 5;
        }
        if (team.tier === 'Mid') {
            return capacity >= 32_000 ? 4 : 3;
        }
        return capacity >= 22_000 ? 3 : 2;
    }

    if (isNorthAm || isEuroMid) {
        if (team.tier === 'Top') {
            return (capacity >= 48_000 || totalTitles >= 30 || intlTitles >= 2) ? 7 : 6;
        }
        if (team.tier === 'Mid') return 4;
        return 2;
    }

    // Top 5 European leagues
    if (team.tier === 'Top') {
        if (capacity >= 65_000 || totalTitles >= 45 || intlTitles >= 3) return 9;
        if (capacity >= 45_000 || totalTitles >= 20 || intlTitles >= 1) return 8;
        return 7;
    }
    if (team.tier === 'Mid') {
        return capacity >= 38_000 ? 6 : 5;
    }
    return capacity >= 26_000 ? 4 : 3;
};

export interface StadiumExpansionRequirement {
    label: string;
    met: boolean;
}

export interface StadiumExpansionPlan {
    tranche: 1 | 2 | 3 | 4 | 5;
    trancheName: string;
    currentCapacity: number;
    nextCapacity: number;
    seatsAdded: number;
    cost: number;
    buildWeeks: number;
    projectedMaintenance: number;
    isMaxReached: boolean;
    canStart: boolean;
    requirements: StadiumExpansionRequirement[];
    requiredProject?: 'land_acquisition' | 'coliseum_project';
    projectCost?: number;
    projectLabel?: string;
    projectPurchased?: boolean;
}

export const MAX_CONCURRENT_COMPLEX_WORKS = 1;

export const getEliteInfrastructureScale = (baseScale: number, targetLevel: number): number => {
    if (targetLevel <= 6) return baseScale;
    const convergenceByLevel: Record<number, { floor: number; factor: number }> = {
        7: { floor: 0.42, factor: 0.45 },
        8: { floor: 0.58, factor: 0.65 },
        9: { floor: 0.76, factor: 0.80 },
        10: { floor: 0.92, factor: 0.90 },
    };
    const cfg = convergenceByLevel[Math.min(10, Math.max(7, targetLevel))];
    return Math.max(baseScale, baseScale + (cfg.floor - baseScale) * cfg.factor);
};

export const getComplexPrestigeRequirement = (nextLevel: number): number => {
    if (nextLevel >= 10) return 82;
    if (nextLevel === 9) return 74;
    return 0;
};

export const countActiveComplexConstructions = (
    stadium: Stadium,
    facilities: ClubFacilities
): number => {
    let active = 0;
    if ((stadium.facilityConstructionWeeks || 0) > 0) active++;
    if ((facilities.trainingCenter.constructionWeeksRemaining || 0) > 0) active++;
    if ((facilities.youthAcademy.constructionWeeksRemaining || 0) > 0) active++;
    if ((facilities.medicalCenter.constructionWeeksRemaining || 0) > 0) active++;
    if ((facilities.commercialComplex.constructionWeeksRemaining || 0) > 0) active++;
    return active;
};

export const getStadiumProjectCost = (
    project: 'land_acquisition' | 'coliseum_project',
    leagueId?: string
): number => {
    const scale = Math.max(0.50, getRegionalFinancialScale(leagueId));
    if (project === 'land_acquisition') {
        return Math.floor(18_000_000 * scale);
    }
    return Math.floor(45_000_000 * scale);
};

export const evaluateStadiumExpansionPlan = (params: {
    stadium: Stadium;
    team: Team;
    activeMembers: number;
    prestigeScore: number;
}): StadiumExpansionPlan => {
    const { stadium, team, activeMembers, prestigeScore } = params;
    const cap = stadium.capacity;
    const leagueId = team.leagueId;
    const tier = team.tier;

    if (cap >= MAX_WORLD_STADIUM_CAPACITY) {
        return {
            tranche: 5,
            trancheName: 'Coliseo Mundial Monumental',
            currentCapacity: cap,
            nextCapacity: cap,
            seatsAdded: 0,
            cost: 0,
            buildWeeks: 0,
            projectedMaintenance: stadium.maintenanceCost,
            isMaxReached: true,
            canStart: false,
            requirements: [],
        };
    }

    let tranche: 1 | 2 | 3 | 4 | 5 = 1;
    let trancheName = 'Ampliación Modular de Tribunas';
    let nextCapacity = cap;
    let buildWeeks = 10;
    const requirements: StadiumExpansionRequirement[] = [];
    let requiredProject: 'land_acquisition' | 'coliseum_project' | undefined;
    let projectLabel: string | undefined;
    let projectPurchased = true;

    if (cap < 25_000) {
        tranche = 1;
        trancheName = 'Tramo 1 · Ampliación Modular de Tribunas';
        nextCapacity = Math.min(25_000, Math.max(cap + 3_500, Math.floor(cap * 1.25)));
        buildWeeks = 10;
    } else if (cap < 50_000) {
        tranche = 2;
        trancheName = 'Tramo 2 · Expansión de Cabeceras y Plateas';
        nextCapacity = Math.min(50_000, Math.max(cap + 5_000, Math.floor(cap * 1.20)));
        buildWeeks = 14;
    } else if (cap < 75_000) {
        tranche = 3;
        trancheName = 'Tramo 3 · Anillo Superior y Accesos';
        nextCapacity = Math.min(75_000, Math.max(cap + 6_500, Math.floor(cap * 1.16)));
        buildWeeks = 18;
        requirements.push(
            { label: 'Estadio Nv. 5+', met: stadium.facilityLevel >= 5 },
            { label: '35.000+ socios activos', met: activeMembers >= 35_000 }
        );
    } else if (cap < 95_000) {
        tranche = 4;
        trancheName = 'Tramo 4 · Reforma Estructural Mayor';
        nextCapacity = Math.min(95_000, Math.max(cap + 7_500, Math.floor(cap * 1.12)));
        buildWeeks = 24;
        requiredProject = 'land_acquisition';
        projectLabel = 'Adquisición de Terrenos y Permiso Urbano';
        projectPurchased = Boolean(stadium.landAcquired);
        requirements.push(
            { label: 'Adquisición de Terrenos / Permiso Urbano', met: projectPurchased },
            { label: 'Estadio Nv. 7+', met: stadium.facilityLevel >= 7 },
            { label: 'Prestigio ≥ 68', met: prestigeScore >= 68 },
            { label: '75.000+ socios activos', met: activeMembers >= 75_000 }
        );
    } else {
        tranche = 5;
        trancheName = 'Tramo 5 · Coliseo Mundial Monumental';
        nextCapacity = Math.min(MAX_WORLD_STADIUM_CAPACITY, Math.max(cap + 9_000, Math.floor(cap * 1.10)));
        buildWeeks = 32;
        requiredProject = 'coliseum_project';
        projectLabel = 'Proyecto Nuevo Coliseo / Remodelación Integral';
        projectPurchased = Boolean(stadium.coliseumProjectApproved);
        requirements.push(
            { label: 'Proyecto Nuevo Coliseo / Remodelación Integral', met: projectPurchased },
            { label: 'Estadio Nv. 9+', met: stadium.facilityLevel >= 9 },
            { label: 'Prestigio Mundial ≥ 82', met: prestigeScore >= 82 },
            { label: '150.000+ socios activos', met: activeMembers >= 150_000 }
        );
    }

    const cost = getStadiumExpansionCost(cap, tier, leagueId);
    const projectedMaintenance = computeStadiumMaintenance(nextCapacity, leagueId, stadium.facilityLevel);
    const canStart = requirements.every(r => r.met);

    return {
        tranche,
        trancheName,
        currentCapacity: cap,
        nextCapacity,
        seatsAdded: Math.max(0, nextCapacity - cap),
        cost,
        buildWeeks,
        projectedMaintenance,
        isMaxReached: false,
        canStart,
        requirements,
        requiredProject,
        projectCost: requiredProject ? getStadiumProjectCost(requiredProject, leagueId) : undefined,
        projectLabel,
        projectPurchased,
    };
};

export const getNextStadiumExpansionCapacity = (currentCapacity: number, _leagueId?: string): number => {
    if (currentCapacity >= MAX_WORLD_STADIUM_CAPACITY) return MAX_WORLD_STADIUM_CAPACITY;
    if (currentCapacity < 25_000) return Math.min(25_000, Math.max(currentCapacity + 3_500, Math.floor(currentCapacity * 1.25)));
    if (currentCapacity < 50_000) return Math.min(50_000, Math.max(currentCapacity + 5_000, Math.floor(currentCapacity * 1.20)));
    if (currentCapacity < 75_000) return Math.min(75_000, Math.max(currentCapacity + 6_500, Math.floor(currentCapacity * 1.16)));
    if (currentCapacity < 95_000) return Math.min(95_000, Math.max(currentCapacity + 7_500, Math.floor(currentCapacity * 1.12)));
    return Math.min(MAX_WORLD_STADIUM_CAPACITY, Math.max(currentCapacity + 9_000, Math.floor(currentCapacity * 1.10)));
};

export const generateStadium = (team: Team): Stadium => {
    const info = getTeamStadium(team);
    const capacity = info.capacity;

    const isSouthAm = isSouthAmericanClubLeague(team.leagueId);
    const isNorthAm = isNorthAmericanClubLeague(team.leagueId);
    const isEuroMid = EUROPE_SECONDARY_FIRST_DIVS.has(team.leagueId as string);

    let ticketPrice = 25;
    if (isSouthAm) {
        ticketPrice = team.tier === 'Top' ? 15 : team.tier === 'Mid' ? 10 : 7;
    } else if (isNorthAm) {
        ticketPrice = team.tier === 'Top' ? 24 : team.tier === 'Mid' ? 17 : 12;
    } else if (isEuroMid) {
        ticketPrice = team.tier === 'Top' ? 30 : team.tier === 'Mid' ? 21 : 14;
    } else {
        switch (team.tier) {
            case 'Top': ticketPrice = 50; break;
            case 'Mid': ticketPrice = 35; break;
            case 'Lower': ticketPrice = 20; break;
        }
    }

    const facilityLevel = computeInitialStadiumFacilityLevel(team, capacity);
    const maintenanceCost = computeStadiumMaintenance(capacity, team.leagueId, facilityLevel);

    return {
        name: info.name,
        capacity,
        city: info.city,
        ticketPrice,
        maintenanceCost,
        expansionCost: getStadiumExpansionCost(capacity, team.tier, team.leagueId),
        expansionCapacity: getNextStadiumExpansionCapacity(capacity, team.leagueId),
        facilityLevel
    };
};

export interface SponsorshipClauseSettlement {
    totalBonuses: number;
    totalPenalties: number;
    netAdjustment: number;
    bonusMessages: string[];
    penaltyMessages: string[];
}

/**
 * Evaluates both structured `sponsor.bonus` milestones and contractual `sponsor.clauses`
 * (bonuses and penalties) at season end, returning a transparent ledger for Season Manager.
 */
export const evaluateSponsorshipClauses = (
    sponsors: Sponsor[],
    context: {
        playerPosition: number;
        totalTeamsInLeague: number;
        isSecondDivision: boolean;
        wasPromoted: boolean;
        wasRelegated: boolean;
        qualifiedContinental: boolean;
        wonAnyCup: boolean;
        reachedDomesticCupLateStage: boolean;
        endBalanceBeforeClauses: number;
        squadAvgAge: number;
        fanApprovalRating: number;
        stadiumFacilityLevel: number;
    },
    formatMoney: (amount: number) => string = (n) => `$${Math.round(n).toLocaleString()}`
): SponsorshipClauseSettlement => {
    let totalBonuses = 0;
    let totalPenalties = 0;
    const bonusMessages: string[] = [];
    const penaltyMessages: string[] = [];

    for (const sponsor of sponsors || []) {
        if (sponsor.bonus) {
            let achieved = false;
            if (sponsor.bonus.condition === 'top4' && context.playerPosition <= 4) achieved = true;
            else if (sponsor.bonus.condition === 'top6' && context.playerPosition <= 6) achieved = true;
            else if (sponsor.bonus.condition === 'promotion' && (context.wasPromoted || (context.isSecondDivision && context.playerPosition <= 3))) achieved = true;
            else if (sponsor.bonus.condition === 'win_cup' && context.wonAnyCup) achieved = true;

            if (achieved) {
                totalBonuses += sponsor.bonus.amount;
                bonusMessages.push(`Bono por ${sponsor.name}: +${formatMoney(sponsor.bonus.amount)}`);
            } else if (sponsor.performanceCommitment) {
                const penalty = Math.round(sponsor.weeklyIncome * 4);
                totalPenalties += penalty;
                penaltyMessages.push(`Incumplimiento de objetivos ${sponsor.name}: -${formatMoney(penalty)}`);
            }
        } else if (sponsor.performanceCommitment && !context.qualifiedContinental && context.playerPosition > 6) {
            const penalty = Math.round(sponsor.weeklyIncome * 4);
            totalPenalties += penalty;
            penaltyMessages.push(`Incumplimiento de objetivos ${sponsor.name}: -${formatMoney(penalty)}`);
        }

        const clauses = sponsor.clauses || [];
        for (const clause of clauses) {
            const lower = clause.toLowerCase();

            if (lower.includes('desciende') && lower.includes('penalizaci')) {
                if (context.wasRelegated) {
                    const penalty = Math.round(sponsor.weeklyIncome * 52 * 0.20);
                    totalPenalties += penalty;
                    penaltyMessages.push(`Penalización ${sponsor.name} (Descenso): -${formatMoney(penalty)}`);
                }
                continue;
            }
            if (lower.includes('exige') && lower.includes('copa continental')) {
                if (!context.qualifiedContinental) {
                    const penalty = Math.round(sponsor.weeklyIncome * 4);
                    totalPenalties += penalty;
                    penaltyMessages.push(`Cláusula incumplida ${sponsor.name} (Sin Copa Continental): -${formatMoney(penalty)}`);
                }
                continue;
            }
            if (lower.includes('solvencia') && lower.includes('déficit')) {
                if (context.endBalanceBeforeClauses < 0) {
                    const penalty = Math.round(sponsor.weeklyIncome * 3);
                    totalPenalties += penalty;
                    penaltyMessages.push(`Cláusula solvencia ${sponsor.name} (Déficit): -${formatMoney(penalty)}`);
                }
                continue;
            }
            if (lower.includes('promedio de edad') && lower.includes('27')) {
                if (context.squadAvgAge >= 27) {
                    const penalty = Math.round(sponsor.weeklyIncome * 3);
                    totalPenalties += penalty;
                    penaltyMessages.push(`Cláusula edad media ${sponsor.name} (${context.squadAvgAge.toFixed(1)}a): -${formatMoney(penalty)}`);
                } else {
                    const bonus = Math.round(sponsor.weeklyIncome * 2);
                    totalBonuses += bonus;
                    bonusMessages.push(`Bono plantilla joven ${sponsor.name}: +${formatMoney(bonus)}`);
                }
                continue;
            }

            if (lower.includes('top 6') && sponsor.bonus?.condition !== 'top6' && context.playerPosition <= 6) {
                const bonus = Math.round(sponsor.weeklyIncome * 4);
                totalBonuses += bonus;
                bonusMessages.push(`Cláusula Top 6 ${sponsor.name}: +${formatMoney(bonus)}`);
            } else if ((lower.includes('torneos internacionales') || lower.includes('torneos televisados')) && context.qualifiedContinental) {
                const bonus = Math.round(sponsor.weeklyIncome * 3);
                totalBonuses += bonus;
                bonusMessages.push(`Cláusula internacional ${sponsor.name}: +${formatMoney(bonus)}`);
            } else if (lower.includes('evitar el descenso') && !context.wasRelegated) {
                const bonus = Math.round(sponsor.weeklyIncome * 2);
                totalBonuses += bonus;
                bonusMessages.push(`Bono permanencia ${sponsor.name}: +${formatMoney(bonus)}`);
            } else if (lower.includes('afluencia superior') && (context.fanApprovalRating >= 75 || context.stadiumFacilityLevel >= 2)) {
                const bonus = Math.round(sponsor.weeklyIncome * 2);
                totalBonuses += bonus;
                bonusMessages.push(`Bono asistencia ${sponsor.name}: +${formatMoney(bonus)}`);
            } else if (lower.includes('rondas finales') && context.reachedDomesticCupLateStage) {
                const bonus = Math.round(sponsor.weeklyIncome * 2);
                totalBonuses += bonus;
                bonusMessages.push(`Bono Copa Nacional ${sponsor.name}: +${formatMoney(bonus)}`);
            }
        }
    }

    return {
        totalBonuses,
        totalPenalties,
        netAdjustment: totalBonuses - totalPenalties,
        bonusMessages,
        penaltyMessages
    };
};

export const generateSponsor = (
    type: Sponsor['type'],
    tier: 'Top' | 'Mid' | 'Lower',
    leagueId?: string,
    prestigeScore: number = 50,
    sportingAppealFactor: number = 1.0
): Sponsor => {
    const baseRegionScale = getRegionalFinancialScale(leagueId);
    // Global dynasty clubs (prestige >= 65) gradually break regional sponsor ceilings (e.g. 0.20 -> up to 0.55-0.75)
    const prestigeLift = prestigeScore >= 65 ? Math.min(1, (prestigeScore - 65) / 30) : 0;
    const globalBrandScale = baseRegionScale < 0.75 && prestigeLift > 0
        ? Math.max(baseRegionScale, baseRegionScale + (0.75 - baseRegionScale) * prestigeLift)
        : baseRegionScale;

    let candidates = BRAND_CATALOG.filter(b => b.type === type);
    if (tier === 'Lower' && prestigeScore < 65) {
        candidates = candidates.filter(b => b.prestige !== 'Global' || Math.random() > 0.6);
    } else if (tier === 'Top' || prestigeScore >= 75) {
        const elitePool = candidates.filter(b => b.prestige === 'Global' || b.prestige === 'Continental');
        if (elitePool.length > 0) candidates = elitePool;
    }
    if (candidates.length === 0) {
        candidates = BRAND_CATALOG.filter(b => b.type === type);
    }

    const brandDef = candidates[Math.floor(Math.random() * candidates.length)];
    const effectiveScale = brandDef.prestige === 'Global'
        ? globalBrandScale
        : brandDef.prestige === 'Continental'
            ? Math.max(baseRegionScale, baseRegionScale + (0.48 - baseRegionScale) * prestigeLift)
            : baseRegionScale;

    const incomeMultipliers = {
        shirt: { Top: 520000, Mid: 210000, Lower: 55000 },
        stadium: { Top: 320000, Mid: 130000, Lower: 35000 },
        training: { Top: 160000, Mid: 65000, Lower: 16000 },
        kit: { Top: 110000, Mid: 45000, Lower: 12000 }
    };

    let baseRate = incomeMultipliers[type][tier] * effectiveScale * sportingAppealFactor * (0.88 + Math.random() * 0.28);

    if (brandDef.sector === 'betting') {
        baseRate *= 1.25;
    }

    const weeklyIncome = Math.floor(baseRate);
    const durationWeeks = 52 * (1 + Math.floor(Math.random() * 3));
    const signingBonus = Math.floor(weeklyIncome * (3 + Math.floor(Math.random() * 3)));

    const hasBonus = Math.random() > 0.35;
    let bonusCondition: 'top4' | 'top6' | 'promotion' | 'win_cup';
    if (tier === 'Top') bonusCondition = Math.random() > 0.5 ? 'top4' : 'win_cup';
    else if (tier === 'Mid') bonusCondition = Math.random() > 0.5 ? 'top6' : 'top4';
    else bonusCondition = 'promotion';

    const bonus = hasBonus ? {
        condition: bonusCondition,
        amount: Math.floor(weeklyIncome * 6)
    } : undefined;

    return {
        id: `sponsor_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        name: brandDef.name,
        type,
        logo: type,
        weeklyIncome,
        duration: durationWeeks,
        bonus,
        sector: brandDef.sector,
        prestige: brandDef.prestige,
        signingBonus,
        fanApprovalImpact: brandDef.fanApprovalImpact,
        clauses: brandDef.clauses,
        brandColor: brandDef.brandColor,
        description: brandDef.description
    };
};

export const generateSponsorMarket = (
    tier: 'Top' | 'Mid' | 'Lower',
    leagueId?: string,
    prestigeScore: number = 50,
    sportingAppealFactor: number = 1.0
): Sponsor[] => {
    const sponsors: Sponsor[] = [];
    const types: Sponsor['type'][] = ['shirt', 'kit', 'stadium', 'training'];

    types.forEach(type => {
        const count = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < count; i++) {
            sponsors.push(generateSponsor(type, tier, leagueId, prestigeScore, sportingAppealFactor));
        }
    });

    return sponsors;
};

export interface PreseasonTourOption {
    key: PreseasonTourKey;
    title: string;
    region: string;
    minPrestige: number;
    basePayout: number;
    fanImpact: number;
    description: string;
}

export const PRESEASON_TOURS: PreseasonTourOption[] = [
    {
        key: 'regional',
        title: 'Gira Regional',
        region: 'Amistosos Locales',
        minPrestige: 0,
        basePayout: 650_000,
        fanImpact: 2,
        description: 'Partidos de preparación ante clubes cercanos con bajo costo operativo.',
    },
    {
        key: 'north_america',
        title: 'Summer Series EE.UU.',
        region: 'Norteamérica',
        minPrestige: 55,
        basePayout: 1_900_000,
        fanImpact: 1,
        description: 'Cuadrangular televisado en estadios NFL ante rivales internacionales.',
    },
    {
        key: 'europe',
        title: 'Gira Europea Élite',
        region: 'Europa',
        minPrestige: 68,
        basePayout: 3_600_000,
        fanImpact: 2,
        description: 'Amistosos de alto perfil en capitales europeas frente a potencias UEFA.',
    },
    {
        key: 'asia',
        title: 'Megagira Asia-Pacífico',
        region: 'Tokio / Seúl / Riad',
        minPrestige: 78,
        basePayout: 5_800_000,
        fanImpact: 1,
        description: 'Exposición comercial global con acuerdos de taquilla y merchandising récord.',
    },
];

export const computePreseasonTourPayout = (
    tourKey: PreseasonTourKey,
    leagueId?: string,
    prestigeScore: number = 50
): number => {
    const opt = PRESEASON_TOURS.find(t => t.key === tourKey) || PRESEASON_TOURS[0];
    const baseScale = Math.max(0.32, getRegionalFinancialScale(leagueId));
    const prestigeLift = prestigeScore >= 65 ? Math.min(1, (prestigeScore - 65) / 30) : 0;
    const tourScale = tourKey === 'regional'
        ? baseScale
        : Math.max(baseScale, baseScale + (0.90 - baseScale) * prestigeLift);
    return Math.round(opt.basePayout * tourScale * (0.92 + Math.min(0.35, prestigeScore / 260)));
};

export const computeStadiumEventPayout = (
    stadium: Stadium,
    leagueId?: string,
    prestigeScore: number = 50
): number => {
    const baseScale = Math.max(0.45, getRegionalFinancialScale(leagueId));
    const prestigeLift = prestigeScore >= 65 ? Math.min(0.35, (prestigeScore - 65) * 0.012) : 0;
    const levelMult = 1 + Math.max(0, stadium.facilityLevel - 5) * 0.14;
    const gross = stadium.capacity * 34 * levelMult * Math.min(1.0, baseScale + prestigeLift);
    return Math.round(gross * 0.90); // Net after 10% turf & security upkeep
};

export const calculateMatchdayRevenue = (
    stadium: Stadium,
    leaguePosition: number,
    isCupMatch: boolean = false,
    ticketPolicy: TicketPolicy = 'standard',
    attendanceOverride?: number,
    activeMembers?: number
): number => {
    let attendanceRate = 0.70;
    if (leaguePosition <= 4) attendanceRate = 0.95;
    else if (leaguePosition <= 10) attendanceRate = 0.85;
    else if (leaguePosition >= 18) attendanceRate = 0.58;

    if (isCupMatch) attendanceRate = Math.min(1.0, attendanceRate + 0.12);

    let priceMultiplier = 1.0;
    if (ticketPolicy === 'cheap') {
        priceMultiplier = 0.75;
        attendanceRate = Math.min(1.0, attendanceRate + 0.20);
    } else if (ticketPolicy === 'premium') {
        priceMultiplier = 1.35;
        const penalty = leaguePosition > 8 ? 0.22 : 0.12;
        attendanceRate = Math.max(0.35, attendanceRate - penalty);
    }

    if (typeof activeMembers === 'number' && activeMembers > 0 && stadium.capacity > 0) {
        const pullFactor = isCupMatch ? 1.85 : 1.55;
        const supportRatio = Math.min(1.0, Math.max(0.45, (activeMembers * pullFactor) / stadium.capacity));
        attendanceRate = Math.min(attendanceRate, Math.max(0.38, attendanceRate * (0.45 + 0.55 * supportRatio)));
    }

    let attendance = Math.floor(stadium.capacity * attendanceRate);
    if (typeof attendanceOverride === 'number' && attendanceOverride > 0) {
        const baseAtt = Math.min(stadium.capacity, attendanceOverride);
        if (ticketPolicy === 'cheap') {
            attendance = Math.min(stadium.capacity, Math.floor(baseAtt * 1.10));
        } else if (ticketPolicy === 'premium') {
            const factor = leaguePosition > 8 ? 0.80 : 0.88;
            attendance = Math.max(Math.floor(stadium.capacity * 0.35), Math.floor(baseAtt * factor));
        } else {
            attendance = baseAtt;
        }
    }
    const facilityMultiplier = 1 + (Math.max(1, stadium.facilityLevel) - 1) * 0.08;

    return Math.floor(attendance * (stadium.ticketPrice * priceMultiplier) * facilityMultiplier);
};

export const getFacilityUpgradeBuildWeeks = (nextLevel: number): number => {
    if (nextLevel <= 4) return 6;
    if (nextLevel <= 6) return 9;
    if (nextLevel === 7) return 13;
    if (nextLevel === 8) return 17;
    if (nextLevel === 9) return 22;
    return 28;
};

export const getFacilityUpgradeCost = (
    nextLevel: number,
    tier: Team['tier'] = 'Mid',
    leagueId?: string
): number => {
    const baseScale = getRegionalFinancialScale(leagueId);
    const scale = getEliteInfrastructureScale(baseScale, nextLevel);
    const basePerTier = tier === 'Top' ? 1_900_000 : tier === 'Mid' ? 1_100_000 : 550_000;
    const progressionFactor = 1 + Math.max(0, nextLevel - 2) * 0.16;
    const eliteTierMult = nextLevel >= 10 ? 2.65 : nextLevel === 9 ? 2.05 : nextLevel === 8 ? 1.60 : nextLevel === 7 ? 1.28 : 1.0;
    return Math.floor(nextLevel * basePerTier * progressionFactor * scale * eliteTierMult);
};

export const getStadiumExpansionCost = (
    capacity: number,
    tier: Team['tier'] = 'Mid',
    leagueId?: string
): number => {
    const isSouthAm = isSouthAmericanClubLeague(leagueId);
    const isNorthAm = isNorthAmericanClubLeague(leagueId);
    const isEuroMid = EUROPE_SECONDARY_FIRST_DIVS.has(leagueId as string);
    const perSeat = isSouthAm
        ? (capacity >= 75_000 ? 780 : capacity >= 50_000 ? 620 : 450)
        : isNorthAm ? 650 : isEuroMid ? 750 : 1100;
    const trancheMultiplier =
        capacity >= 95_000 ? 4.2 :
        capacity >= 75_000 ? 2.8 :
        capacity >= 50_000 ? 1.85 :
        capacity >= 25_000 ? 1.30 :
        1.0;
    return Math.floor(capacity * perSeat * trancheMultiplier);
};

export type ClubFacilityKey = Exclude<ClubComplexKey, 'stadium_vip'>;

export const CLUB_COMPLEX_PROP: Record<ClubFacilityKey, keyof ClubFacilities> = {
    training_center: 'trainingCenter',
    youth_academy: 'youthAcademy',
    medical_center: 'medicalCenter',
    commercial_complex: 'commercialComplex',
};

export const CLUB_COMPLEX_META: Record<ClubFacilityKey, {
    title: string;
    subtitle: string;
    effectLabel: string;
}> = {
    training_center: {
        title: 'Ciudad Deportiva',
        subtitle: 'Centro de Entrenamiento y Alto Rendimiento',
        effectLabel: 'Acelera la progresión OVR del plantel y la preparación semanal',
    },
    youth_academy: {
        title: 'Predio de Cantera',
        subtitle: 'Residencia Juvenil y Captación Formativa',
        effectLabel: 'Eleva OVR inicial, techo de potencial y tasa de wonderkids',
    },
    medical_center: {
        title: 'Centro de Ciencias Médicas',
        subtitle: 'Prevención, Biomecánica y Recuperación',
        effectLabel: 'Reduce riesgo/duración de lesiones y acelera recuperación',
    },
    commercial_complex: {
        title: 'Complejo Comercial y Museo',
        subtitle: 'Megatienda Oficial, Tours y Explotación de Marca',
        effectLabel: 'Genera ingresos comerciales fijos semanales todo el año',
    },
};

/**
 * Initializes the 4 club complexes (1..10) according to real club stature, league, and stadium scale.
 */
export const computeInitialClubFacilities = (team: Team, stadiumCapacity?: number): ClubFacilities => {
    const cap = stadiumCapacity ?? team.stadiumCapacity ?? 22_000;
    const base = computeInitialStadiumFacilityLevel(team, cap);
    const hist = getClubHistoricalHonours(team.name);
    const totalTitles = (hist?.totalOfficialTitles || 0) + (team.trophyCabinet?.length || 0);
    const clamp = (n: number) => Math.max(1, Math.min(MAX_STADIUM_FACILITY_LEVEL, Math.round(n)));

    // Historical & academy-rich clubs get slight natural differentiation across complexes
    const youthBias = totalTitles >= 30 ? 1 : 0;
    const commercialBias = totalTitles >= 40 ? 1 : 0;

    return {
        trainingCenter: { level: clamp(base) },
        youthAcademy: { level: clamp(base + youthBias - (team.tier === 'Lower' ? 0 : 0)) },
        medicalCenter: { level: clamp(base >= 4 ? base : base) },
        commercialComplex: { level: clamp(Math.max(1, base - 1 + commercialBias)) },
    };
};

export const resolveClubFacilities = (team: Team, stadium?: Stadium): ClubFacilities => {
    if (team.facilities?.trainingCenter && team.facilities?.youthAcademy && team.facilities?.medicalCenter && team.facilities?.commercialComplex) {
        return team.facilities;
    }
    return computeInitialClubFacilities(team, stadium?.capacity);
};

export const getComplexUpgradeCost = (
    complex: ClubFacilityKey,
    nextLevel: number,
    tier: Team['tier'] = 'Mid',
    leagueId?: string
): number => {
    const baseScale = getRegionalFinancialScale(leagueId);
    const scale = getEliteInfrastructureScale(baseScale, nextLevel);
    const complexWeight: Record<ClubFacilityKey, number> = {
        training_center: 1.05,
        youth_academy: 0.95,
        medical_center: 0.90,
        commercial_complex: 1.15,
    };
    const basePerTier = tier === 'Top' ? 1_650_000 : tier === 'Mid' ? 950_000 : 480_000;
    const progressionFactor = 1 + Math.max(0, nextLevel - 2) * 0.17;
    const eliteTierMult = nextLevel >= 10 ? 2.65 : nextLevel === 9 ? 2.05 : nextLevel === 8 ? 1.60 : nextLevel === 7 ? 1.28 : 1.0;
    return Math.floor(nextLevel * basePerTier * progressionFactor * complexWeight[complex] * scale * eliteTierMult);
};

export const getComplexUpgradeBuildWeeks = (nextLevel: number): number => {
    if (nextLevel <= 4) return 6;
    if (nextLevel <= 6) return 9;
    if (nextLevel === 7) return 13;
    if (nextLevel === 8) return 17;
    if (nextLevel === 9) return 22;
    return 28;
};

export const computeComplexWeeklyMaintenance = (
    complex: ClubFacilityKey,
    level: number,
    leagueId?: string
): number => {
    const scale = Math.max(0.22, getRegionalFinancialScale(leagueId));
    const baseByComplex: Record<ClubFacilityKey, number> = {
        training_center: 11_000,
        youth_academy: 9_500,
        medical_center: 9_000,
        commercial_complex: 12_500,
    };
    const lvlFactor = Math.pow(Math.max(1, level), 1.44) * (level >= 8 ? 1.18 : 1.0);
    return Math.max(2_500, Math.floor(baseByComplex[complex] * lvlFactor * scale));
};

export const computeAllFacilitiesWeeklyMaintenance = (team: Team, stadium?: Stadium): number => {
    const fac = resolveClubFacilities(team, stadium);
    return (
        computeComplexWeeklyMaintenance('training_center', fac.trainingCenter.level, team.leagueId) +
        computeComplexWeeklyMaintenance('youth_academy', fac.youthAcademy.level, team.leagueId) +
        computeComplexWeeklyMaintenance('medical_center', fac.medicalCenter.level, team.leagueId) +
        computeComplexWeeklyMaintenance('commercial_complex', fac.commercialComplex.level, team.leagueId)
    );
};

/**
 * Computes fixed weekly commercial revenue from Complejo Comercial, Museo y Megatienda (1..10).
 * Pays every week (home or away), scaling with trophies, active members, and squad stars.
 */
export const computeCommercialComplexWeeklyRevenue = (params: {
    level: number;
    team: Team;
    activeMembers?: number;
}): number => {
    const { level, team, activeMembers = 20_000 } = params;
    const scale = Math.max(0.22, getRegionalFinancialScale(team.leagueId));
    const hist = getClubHistoricalHonours(team.name);
    const totalTitles = (hist?.totalOfficialTitles || 0) + (team.trophyCabinet?.length || 0);
    const trophyMultiplier = 1 + Math.min(0.85, totalTitles * 0.015);
    const memberMultiplier = 1 + Math.min(0.75, activeMembers / 220_000);

    const top5Avg = team.squad && team.squad.length > 0
        ? team.squad.slice().sort((a, b) => b.rating - a.rating).slice(0, 5).reduce((s, p) => s + p.rating, 0) / Math.min(5, team.squad.length)
        : 68;
    const starMultiplier = Math.max(0.85, 1 + (top5Avg - 70) * 0.03);
    const levelBase = Math.pow(Math.max(1, level), 1.48) * 14_000;

    return Math.floor(levelBase * scale * trophyMultiplier * memberMultiplier * starMultiplier);
};

export const getDirectiveCosts = (
    directives?: ClubDirectives,
    leagueId?: string
) => {
    const scale = getRegionalFinancialScale(leagueId);

    const youthCost = directives?.youthInvestment === 'high' ? Math.floor(65_000 * scale) : directives?.youthInvestment === 'medium' ? Math.floor(22_000 * scale) : 0;
    const marketingCost = directives?.globalMarketing ? Math.floor(25_000 * scale) : 0;
    const winBonusCost = directives?.winBonuses === 'high' ? Math.floor(40_000 * scale) : directives?.winBonuses === 'normal' ? Math.floor(15_000 * scale) : 0;

    return { youthCost, marketingCost, winBonusCost, scale };
};
