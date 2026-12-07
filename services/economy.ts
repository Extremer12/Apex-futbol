import { Stadium, Sponsor, Team, FinancialBreakdown, LeagueId, SponsorSector, SponsorPrestige, TicketPolicy, BankLoan, ClubDirectives, Scout, ClubMembership, MembershipPolicy, FinancialFairPlayState, FinancialLedgerEntry, FfpStage, GameMode } from '../types';
import { getTeamStadium } from '../data/stadiums';
import { getPresidentialStyleModifiers } from './presidentialProgression';
import { calculateMembershipRevenue } from './membership';

export const SOUTH_AMERICAN_LEAGUES = new Set<string>([
    LeagueId.LIGA_ARGENTINA,
    LeagueId.PRIMERA_NACIONAL,
    LeagueId.BRASILEIRAO,
    LeagueId.SERIE_B_BR,
    LeagueId.COPA_DE_PRIMERA,
    LeagueId.PRIMERA_DIVISION_CHILE,
    LeagueId.PRIMERA_B_CHILE,
    LeagueId.PRIMERA_A_COLOMBIA,
    LeagueId.PRIMERA_B_COLOMBIA,
    LeagueId.LIGA_URUGUAYA,
    LeagueId.LIGA_ECUADOR,
]);

export const NORTH_AMERICAN_LEAGUES = new Set<string>([
    LeagueId.LIGA_MX,
    LeagueId.LIGA_EXPANSION_MX,
    LeagueId.MLS,
]);

export const EUROPE_SECONDARY_FIRST_DIVS = new Set<string>([
    LeagueId.PRIMEIRA_LIGA,
    LeagueId.EREDIVISIE,
]);

export const isSouthAmericanClubLeague = (leagueId?: string): boolean =>
    Boolean(leagueId && SOUTH_AMERICAN_LEAGUES.has(leagueId));

export const isNorthAmericanClubLeague = (leagueId?: string): boolean =>
    Boolean(leagueId && NORTH_AMERICAN_LEAGUES.has(leagueId));

export const isCalendarYearSeasonLeague = (leagueId?: string): boolean =>
    isSouthAmericanClubLeague(leagueId) || isNorthAmericanClubLeague(leagueId);

export const getRegionalFinancialScale = (leagueId?: string): number => {
    if (!leagueId) return 1.0;
    if (SOUTH_AMERICAN_LEAGUES.has(leagueId)) return 0.20;
    if (NORTH_AMERICAN_LEAGUES.has(leagueId)) return 0.42;
    if (EUROPE_SECONDARY_FIRST_DIVS.has(leagueId)) return 0.50;
    if (leagueId === 'AFC') return 0.55;
    if (leagueId === 'CAF') return 0.18;
    if (leagueId === 'OFC') return 0.08;
    return 1.0;
};

export const getRegionalWageScale = (leagueId?: string, tier: Team['tier'] = 'Mid'): number => {
    switch (leagueId) {
        case LeagueId.BRASILEIRAO:
        case 'BRASILEIRAO':
            return 0.62;
        case LeagueId.SERIE_B_BR:
        case 'SERIE_B_BR':
            return 0.28;
        case LeagueId.LIGA_ARGENTINA:
        case 'LIGA_ARGENTINA':
            return tier === 'Top' ? 0.42 : 0.35;
        case LeagueId.PRIMERA_NACIONAL:
        case 'PRIMERA_NACIONAL':
            return 0.22;
        case LeagueId.LIGA_MX:
        case 'LIGA_MX':
            return 0.70;
        case LeagueId.LIGA_EXPANSION_MX:
        case 'LIGA_EXPANSION_MX':
            return 0.35;
        case LeagueId.PRIMERA_DIVISION_CHILE:
        case 'PRIMERA_DIVISION_CHILE':
        case LeagueId.PRIMERA_A_COLOMBIA:
        case 'PRIMERA_A_COLOMBIA':
        case LeagueId.COPA_DE_PRIMERA:
        case 'COPA_DE_PRIMERA':
        case LeagueId.LIGA_URUGUAYA:
        case 'LIGA_URUGUAYA':
        case LeagueId.LIGA_ECUADOR:
        case 'LIGA_ECUADOR':
            return tier === 'Top' ? 0.38 : 0.25;
        case LeagueId.PRIMEIRA_LIGA:
        case 'PRIMEIRA_LIGA':
        case LeagueId.EREDIVISIE:
        case 'EREDIVISIE':
            return tier === 'Top' ? 0.65 : 0.42;
        case LeagueId.MLS:
        case 'MLS':
            return tier === 'Top' ? 0.58 : 0.36;
        case LeagueId.PRIMERA_B_CHILE:
        case 'PRIMERA_B_CHILE':
        case LeagueId.PRIMERA_B_COLOMBIA:
        case 'PRIMERA_B_COLOMBIA':
            return 0.15;
        case 'AFC':
            return tier === 'Top' ? 0.85 : 0.35;
        case 'CAF':
            return 0.24;
        case 'OFC':
            return 0.12;
        default:
            return 1.0;
    }
};

export type { FinancialBreakdown };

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

export const computeStadiumMaintenance = (
    capacity: number,
    leagueId?: string,
    facilityLevel: number = 1
): number => {
    const isSouthAm = isSouthAmericanClubLeague(leagueId);
    const isNorthAm = isNorthAmericanClubLeague(leagueId);
    const isEuroMid = EUROPE_SECONDARY_FIRST_DIVS.has(leagueId as string);
    const maintenancePerSeat = isSouthAm ? 1.5 : isNorthAm ? 1.75 : isEuroMid ? 1.9 : 2.6;
    const facilityUpkeepFactor = 1 + (Math.max(1, facilityLevel) - 1) * 0.08;
    return Math.max(10_000, Math.floor(capacity * maintenancePerSeat * facilityUpkeepFactor));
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

    const expansionPerSeat = isSouthAm ? 400 : isNorthAm ? 600 : isEuroMid ? 700 : 1000;
    const maintenanceCost = computeStadiumMaintenance(capacity, team.leagueId, 1);

    return {
        name: info.name,
        capacity,
        city: info.city,
        ticketPrice,
        maintenanceCost,
        expansionCost: capacity * expansionPerSeat,
        expansionCapacity: Math.floor(capacity * 1.2),
        facilityLevel: 1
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
        // 1. Explicit structured bonus objective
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

        // 2. Contractual clauses (penalties and secondary performance incentives)
        const clauses = sponsor.clauses || [];
        for (const clause of clauses) {
            const lower = clause.toLowerCase();

            // Penalty clauses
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

            // Secondary clause bonuses (avoid double-counting primary top6 bonus)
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
    leagueId?: string
): Sponsor => {
    const regionScale = getRegionalFinancialScale(leagueId);

    // Filter brands from catalog suitable for this type and tier
    let candidates = BRAND_CATALOG.filter(b => b.type === type);
    if (tier === 'Lower') {
        candidates = candidates.filter(b => b.prestige !== 'Global' || Math.random() > 0.6);
    } else if (tier === 'Top') {
        candidates = candidates.filter(b => b.prestige !== 'Regional' || Math.random() > 0.7);
    }
    if (candidates.length === 0) {
        candidates = BRAND_CATALOG.filter(b => b.type === type);
    }

    const brandDef = candidates[Math.floor(Math.random() * candidates.length)];

    // Base income by tier and type (European baseline)
    const incomeMultipliers = {
        shirt: { Top: 520000, Mid: 210000, Lower: 55000 },
        stadium: { Top: 320000, Mid: 130000, Lower: 35000 },
        training: { Top: 160000, Mid: 65000, Lower: 16000 },
        kit: { Top: 110000, Mid: 45000, Lower: 12000 }
    };

    let baseRate = incomeMultipliers[type][tier] * regionScale * (0.88 + Math.random() * 0.28);

    // Betting brands offer ~25% premium cash
    if (brandDef.sector === 'betting') {
        baseRate *= 1.25;
    }

    const weeklyIncome = Math.floor(baseRate);
    const durationWeeks = 52 * (1 + Math.floor(Math.random() * 3)); // 1-3 years (52, 104, 156 weeks)
    const signingBonus = Math.floor(weeklyIncome * (3 + Math.floor(Math.random() * 3))); // 3-5 weeks bonus

    // Add performance bonus for some sponsors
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

export const generateSponsorMarket = (tier: 'Top' | 'Mid' | 'Lower', leagueId?: string): Sponsor[] => {
    const sponsors: Sponsor[] = [];
    const types: Sponsor['type'][] = ['shirt', 'kit', 'stadium', 'training'];

    types.forEach(type => {
        const count = 2 + Math.floor(Math.random() * 2); // 2-3 offers per category
        for (let i = 0; i < count; i++) {
            sponsors.push(generateSponsor(type, tier, leagueId));
        }
    });

    return sponsors;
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

    // Demographic elasticity: over-expanding a stadium without growing fan/member base reduces fill rate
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
    const facilityMultiplier = 1 + (stadium.facilityLevel - 1) * 0.125;

    return Math.floor(attendance * (stadium.ticketPrice * priceMultiplier) * facilityMultiplier);
};

export interface FinancialMatchContext {
    didWinMatch?: boolean;
    attendanceOverride?: number;
    isCupMatch?: boolean;
    cupPrizeMoney?: number;
    activeMembers?: number;
    activeEventEffects?: {
        weeklyWagesPct?: number;
        sponsorRevenuePct?: number;
        matchdayRevenuePct?: number;
    };
}

export const computeInitialWageBudget = (team: Team, leagueId?: string): number => {
    const scale = getRegionalFinancialScale(leagueId || team.leagueId);
    const committedWages = (team.squad || []).reduce((sum, p) => sum + (p.wage || 0), 0);
    const minBuffer = Math.round((team.tier === 'Top' ? 120_000 : team.tier === 'Mid' ? 60_000 : 25_000) * scale);
    const target = Math.max(Math.round(committedWages * 1.20), committedWages + minBuffer);
    return Math.max(25_000, Math.round(target / 1_000) * 1_000);
};

export const getTransferRetentionRate = (grade: FinancialHealthEvaluation['grade']): number => {
    switch (grade) {
        case 'AAA': return 1.00;
        case 'AA': return 0.90;
        case 'A': return 0.80;
        case 'BBB': return 0.65;
        case 'BB': return 0.45;
        case 'C': return 0.30;
        default: return 0.80;
    }
};

export const getCreditLimit = (
    team: Team,
    leagueId: string,
    healthGrade: FinancialHealthEvaluation['grade'] = 'A'
): number => {
    const scale = getRegionalFinancialScale(leagueId);
    const baseCap = (team.tier === 'Top' ? 95_000_000 : team.tier === 'Mid' ? 38_000_000 : 14_000_000) * scale;
    const gradeMultiplier: Record<FinancialHealthEvaluation['grade'], number> = {
        AAA: 1.15,
        AA: 1.05,
        A: 1.00,
        BBB: 0.80,
        BB: 0.55,
        C: 0.30,
    };
    return Math.floor(baseCap * (gradeMultiplier[healthGrade] ?? 1.0));
};

export const calculateFinancialBreakdown = (
    team: Team,
    stadium: Stadium,
    sponsors: Sponsor[],
    leaguePosition: number,
    transfersThisWeek: { bought: number; sold: number },
    wasHomeMatch: boolean,
    leagueId: string,
    ticketPolicy: TicketPolicy = 'standard',
    activeLoans: BankLoan[] = [],
    clubDirectives?: ClubDirectives,
    scouts: Scout[] = [],
    presidentialStyle?: string,
    membership?: ClubMembership,
    membershipPolicy: MembershipPolicy = 'standard',
    matchContext?: FinancialMatchContext
): FinancialBreakdown => {
    const styleMods = getPresidentialStyleModifiers(presidentialStyle);
    const isSouthAm = isSouthAmericanClubLeague(leagueId);
    const regionScale = getRegionalFinancialScale(leagueId);
    const eventFx = matchContext?.activeEventEffects;

    // Ingresos
    let matchdayRevenue = wasHomeMatch
        ? calculateMatchdayRevenue(
            stadium,
            leaguePosition,
            Boolean(matchContext?.isCupMatch),
            ticketPolicy,
            matchContext?.attendanceOverride,
            matchContext?.activeMembers ?? membership?.activeMembers
        )
        : 0;
    if (matchdayRevenue > 0 && eventFx?.matchdayRevenuePct) {
        matchdayRevenue = Math.max(0, Math.floor(matchdayRevenue * (1 + eventFx.matchdayRevenuePct)));
    }

    let sponsorshipRevenue = sponsors.reduce((sum, s) => sum + s.weeklyIncome, 0);
    if (eventFx?.sponsorRevenuePct) {
        sponsorshipRevenue = Math.max(0, Math.floor(sponsorshipRevenue * (1 + eventFx.sponsorRevenuePct)));
    }

    const tvRevenue = getBaseWeeklyIncome(leagueId);
    const membershipRevenue = calculateMembershipRevenue(membership, membershipPolicy);
    const prizeMoneyRevenue = Math.max(0, Math.round(matchContext?.cupPrizeMoney || 0));
    const transferRevenue = transfersThisWeek.sold;

    // Directiva de Marketing Global & Merchandising
    let merchandisingRevenue = 0;
    let merchandisingExpenses = 0;
    if (clubDirectives?.globalMarketing) {
        merchandisingExpenses = isSouthAm ? 8_000 : 25_000;
        const top5SquadAvg = team.squad.length > 0
            ? team.squad.slice().sort((a, b) => b.rating - a.rating).slice(0, 5).reduce((s, p) => s + p.rating, 0) / Math.min(5, team.squad.length)
            : 70;
        const starBoost = Math.max(1, (top5SquadAvg - 65) / 10);
        merchandisingRevenue = Math.floor((isSouthAm ? 20_000 : 75_000) * starBoost * styleMods.merchandisingMultiplier);
    }

    // Directiva de Cantera
    let youthAcademyExpenses = 0;
    if (clubDirectives?.youthInvestment === 'medium') {
        youthAcademyExpenses = isSouthAm ? 6_000 : 22_000;
    } else if (clubDirectives?.youthInvestment === 'high') {
        youthAcademyExpenses = isSouthAm ? 18_000 : 65_000;
    }

    // Primas por victoria reales (solo cuando el equipo gana en la jornada)
    let winBonusExpenses = 0;
    if (matchContext?.didWinMatch) {
        if (clubDirectives?.winBonuses === 'high') {
            winBonusExpenses = Math.floor(40_000 * regionScale);
        } else if (clubDirectives?.winBonuses === 'normal') {
            winBonusExpenses = Math.floor(15_000 * regionScale);
        }
    }

    // Cuotas de préstamos bancarios
    const loanExpenses = activeLoans.reduce((sum, l) => sum + (l.remainingWeeks > 0 ? l.weeklyPayment : 0), 0);

    // Gastos
    let wageExpenses = team.squad.reduce((sum, p) => sum + p.wage, 0);
    if (eventFx?.weeklyWagesPct) {
        wageExpenses = Math.max(0, Math.floor(wageExpenses * (1 + eventFx.weeklyWagesPct)));
    }
    let staffSalaries = 0;
    if (team.clubStaff) {
        if (team.clubStaff.doctor) staffSalaries += team.clubStaff.doctor.salary;
        if (team.clubStaff.fitnessCoach) staffSalaries += team.clubStaff.fitnessCoach.salary;
        if (team.clubStaff.sportingDirector) staffSalaries += team.clubStaff.sportingDirector.salary;
        if (team.clubStaff.youthCoach) staffSalaries += team.clubStaff.youthCoach.salary;
    }
    const scoutsSalaries = scouts.reduce((sum, sc) => sum + sc.salary, 0);
    const coachExpenses = (team.coach?.salary || 0) + staffSalaries + scoutsSalaries;
    const stadiumExpenses = stadium.maintenanceCost;
    const baseOps = team.tier === 'Top' ? 250000 : team.tier === 'Mid' ? 100000 : 40000;
    const opsScale = isSouthAm ? 0.28 : regionScale;
    const memberServiceCost = Math.round((membership?.activeMembers || 0) * (isSouthAm ? 0.09 : 0.15));
    const operationalExpenses = Math.floor((baseOps * opsScale + memberServiceCost) * styleMods.operationalCostMultiplier);
    const transferExpenses = transfersThisWeek.bought;

    return {
        matchdayRevenue,
        sponsorshipRevenue,
        tvRevenue,
        membershipRevenue,
        prizeMoneyRevenue,
        transferRevenue,
        merchandisingRevenue,
        wageExpenses,
        coachExpenses,
        stadiumExpenses,
        operationalExpenses,
        transferExpenses,
        loanExpenses,
        youthAcademyExpenses,
        merchandisingExpenses,
        winBonusExpenses
    };
};

export const getNetWeeklyIncome = (breakdown: FinancialBreakdown): number => {
    const income = breakdown.matchdayRevenue + breakdown.sponsorshipRevenue +
        breakdown.tvRevenue + (breakdown.membershipRevenue || 0) + breakdown.prizeMoneyRevenue +
        breakdown.transferRevenue + (breakdown.merchandisingRevenue || 0);

    const expenses = breakdown.wageExpenses + breakdown.coachExpenses +
        breakdown.stadiumExpenses + breakdown.operationalExpenses +
        breakdown.transferExpenses +
        (breakdown.loanExpenses || 0) +
        (breakdown.youthAcademyExpenses || 0) +
        (breakdown.merchandisingExpenses || 0) +
        (breakdown.winBonusExpenses || 0);

    return income - expenses;
};

export const getAvailableLoans = (
    team: Team,
    leagueId: string,
    healthGrade: FinancialHealthEvaluation['grade'] = 'A'
): BankLoan[] => {
    const scale = getRegionalFinancialScale(leagueId);

    const spreadByGrade: Record<FinancialHealthEvaluation['grade'], number> = {
        AAA: -0.01,
        AA: -0.005,
        A: 0,
        BBB: 0.02,
        BB: 0.045,
        C: 0.075,
    };
    const rateDelta = spreadByGrade[healthGrade] ?? 0;

    const microPrincipal = Math.floor((team.tier === 'Top' ? 8_000_000 : team.tier === 'Mid' ? 3_500_000 : 1_500_000) * scale);
    const expansionPrincipal = Math.floor((team.tier === 'Top' ? 25_000_000 : team.tier === 'Mid' ? 10_000_000 : 4_000_000) * scale);
    const structuralPrincipal = Math.floor((team.tier === 'Top' ? 60_000_000 : team.tier === 'Mid' ? 25_000_000 : 8_000_000) * scale);

    const microRate = Math.max(0.025, Number((0.06 + rateDelta).toFixed(3)));
    const expansionRate = Math.max(0.025, Number((0.05 + rateDelta).toFixed(3)));
    const structuralRate = Math.max(0.025, Number((0.045 + rateDelta).toFixed(3)));

    return [
        {
            id: 'loan_micro',
            lineId: 'loan_micro',
            name: 'Línea de Tesorería Inmediata',
            principal: microPrincipal,
            remainingAmount: Math.floor(microPrincipal * (1 + microRate)),
            weeklyPayment: Math.ceil((microPrincipal * (1 + microRate)) / 24),
            remainingWeeks: 24,
            interestRate: microRate
        },
        {
            id: 'loan_expansion',
            lineId: 'loan_expansion',
            name: 'Préstamo de Mercado e Inversión',
            principal: expansionPrincipal,
            remainingAmount: Math.floor(expansionPrincipal * (1 + expansionRate)),
            weeklyPayment: Math.ceil((expansionPrincipal * (1 + expansionRate)) / 52),
            remainingWeeks: 52,
            interestRate: expansionRate
        },
        {
            id: 'loan_structural',
            lineId: 'loan_structural',
            name: 'Crédito Estructural de Infraestructura',
            principal: structuralPrincipal,
            remainingAmount: Math.floor(structuralPrincipal * (1 + structuralRate)),
            weeklyPayment: Math.ceil((structuralPrincipal * (1 + structuralRate)) / 78),
            remainingWeeks: 78,
            interestRate: structuralRate
        }
    ];
};

export interface FinancialHealthEvaluation {
    grade: 'AAA' | 'AA' | 'A' | 'BBB' | 'BB' | 'C';
    label: string;
    description: string;
    color: string;
    totalDebt: number;
    projectedEndBalance: number;
    fairPlayCompliant: boolean;
}

export const evaluateFinancialHealth = (
    finances: { balance: number; activeLoans?: BankLoan[] },
    netWeeklyIncome: number,
    weeksRemainingInSeason: number = 30,
    leagueId?: string
): FinancialHealthEvaluation => {
    const scale = getRegionalFinancialScale(leagueId);

    const totalDebt = (finances.activeLoans || []).reduce((sum, l) => sum + (l.remainingAmount || 0), 0);
    const projectedEndBalance = finances.balance + (netWeeklyIncome * weeksRemainingInSeason);

    let grade: FinancialHealthEvaluation['grade'] = 'A';
    let label = 'Estabilidad Financiera';
    let description = 'El club mantiene cuentas equilibradas con márgenes operativos controlados.';
    let color = '#38BDF8';
    let fairPlayCompliant = true;

    if (finances.balance < 0) {
        grade = 'C';
        label = 'Déficit Crítico / Alerta';
        description = 'El balance general está en rojo. La directiva exige recortes o ventas de jugadores.';
        color = 'var(--apex-red)';
        fairPlayCompliant = false;
    } else if (totalDebt > finances.balance * 2.5 && netWeeklyIncome < 0) {
        grade = 'BB';
        label = 'Riesgo de Endeudamiento';
        description = 'El volumen de préstamos activos y el flujo de caja negativo comprometen la liquidez.';
        color = '#F97316';
        fairPlayCompliant = false;
    } else if (netWeeklyIncome > (180_000 * scale) && finances.balance > (12_000_000 * scale) && totalDebt === 0) {
        grade = 'AAA';
        label = 'Máxima Solvencia';
        description = 'Excelente capacidad financiera, superávit holgado y nulo endeudamiento bancario.';
        color = 'var(--apex-green)';
    } else if (netWeeklyIncome >= (40_000 * scale) && finances.balance > (4_000_000 * scale)) {
        grade = 'AA';
        label = 'Solidez Notable';
        description = 'Finanzas saludables y capacidad de maniobra para afrontar fichajes e infraestructura.';
        color = 'var(--apex-gold)';
    } else if (netWeeklyIncome < 0) {
        grade = 'BBB';
        label = 'Bajo Observación';
        description = 'Gastos semanales superiores a los ingresos regulares. Dependiente de taquillas o ventas.';
        color = '#FBBF24';
    }

    return {
        grade,
        label,
        description,
        color,
        totalDebt,
        projectedEndBalance,
        fairPlayCompliant
    };
};

export const FFP_WAGE_WARNING_RATIO = 0.72;
export const FFP_WAGE_SEVERE_RATIO = 0.85;
export const MAX_LEDGER_ENTRIES = 40;

/**
 * Estimates smoothed steady weekly revenue (using 50% average home matchday share)
 * so Fair Play ratios do not swing artificially between home and away weeks.
 */
export const computeSteadyWeeklyRevenue = (
    breakdown: FinancialBreakdown,
    estimatedHomeMatchday: number
): number => {
    const baseStreams =
        (breakdown.tvRevenue || 0) +
        (breakdown.sponsorshipRevenue || 0) +
        (breakdown.membershipRevenue || 0) +
        (breakdown.merchandisingRevenue || 0);
    return Math.max(1, baseStreams + Math.round(Math.max(0, estimatedHomeMatchday) * 0.5));
};

export interface FfpEvaluationResult {
    ffp: FinancialFairPlayState;
    boardConfidenceDelta: number;
    stageChanged: boolean;
}

/**
 * Gradual Active Financial Fair Play Engine:
 * compliant -> warning -> embargo (transfer embargo on paid deals) -> ultimatum (board confidence collapse).
 */
export const evaluateFinancialFairPlay = (params: {
    balance: number;
    committedWages: number;
    weeklyRecurringRevenue: number;
    totalDebt: number;
    leagueId?: string;
    previousFfp?: FinancialFairPlayState;
    gameMode?: GameMode;
    advanceWeekStreak?: boolean;
}): FfpEvaluationResult => {
    const {
        balance,
        committedWages,
        weeklyRecurringRevenue,
        totalDebt,
        leagueId,
        previousFfp,
        gameMode = 'REALISTIC',
        advanceWeekStreak = true,
    } = params;

    const scale = getRegionalFinancialScale(leagueId);
    const wageToRevenueRatio = Number((committedWages / Math.max(1, weeklyRecurringRevenue)).toFixed(3));
    const prevStage: FfpStage = previousFfp?.status || 'compliant';
    const prevStreak = previousFfp?.consecutiveViolationWeeks || 0;

    if (gameMode === 'FREE') {
        const nextFfp: FinancialFairPlayState = {
            status: 'compliant',
            consecutiveViolationWeeks: 0,
            wageToRevenueRatio,
            reason: 'Modo Libre activo: restricciones de Fair Play Financiero desactivadas.',
            embargoActive: false,
        };
        return { ffp: nextFfp, boardConfidenceDelta: 0, stageChanged: prevStage !== 'compliant' };
    }

    const deficitThreshold = -Math.round(500_000 * scale);
    const severeDeficitThreshold = -Math.round(2_500_000 * scale);
    const criticalDebtOverhang = balance < Math.round(500_000 * scale) && totalDebt > Math.max(balance * 3, 2_000_000 * scale);

    const wageBreach = wageToRevenueRatio > FFP_WAGE_WARNING_RATIO;
    const severeWageBreach = wageToRevenueRatio > FFP_WAGE_SEVERE_RATIO;
    const deficitBreach = balance < deficitThreshold || criticalDebtOverhang;
    const severeDeficit = balance < severeDeficitThreshold;

    const isViolating = wageBreach || deficitBreach;
    const isSevere = severeWageBreach || severeDeficit;

    if (!isViolating) {
        const nextFfp: FinancialFairPlayState = {
            status: 'compliant',
            consecutiveViolationWeeks: 0,
            wageToRevenueRatio,
            reason: 'Masa salarial y liquidez dentro de los límites de Fair Play Financiero.',
            embargoActive: false,
        };
        return {
            ffp: nextFfp,
            boardConfidenceDelta: 0,
            stageChanged: prevStage !== 'compliant'
        };
    }

    const nextStreak = advanceWeekStreak ? prevStreak + 1 : Math.max(1, prevStreak);

    let nextStage: FfpStage = prevStage === 'compliant' ? 'warning' : prevStage;
    if (advanceWeekStreak) {
        if (nextStreak >= 8 || (nextStreak >= 5 && severeDeficit)) {
            nextStage = 'ultimatum';
        } else if (nextStreak >= 4 || (nextStreak >= 2 && isSevere)) {
            nextStage = 'embargo';
        } else {
            nextStage = 'warning';
        }
    } else if (prevStage === 'ultimatum' || prevStage === 'embargo') {
        nextStage = prevStage;
    }

    const reasonParts: string[] = [];
    if (wageBreach) {
        reasonParts.push(`Masa salarial en ${Math.round(wageToRevenueRatio * 100)}% de ingresos (límite ${Math.round(FFP_WAGE_WARNING_RATIO * 100)}%)`);
    }
    if (balance < deficitThreshold) {
        reasonParts.push('Tesorería en descubierto');
    } else if (criticalDebtOverhang) {
        reasonParts.push('Sobreendeudamiento respecto a liquidez');
    }

    let ultimatumWeeksLeft: number | undefined;
    let boardConfidenceDelta = 0;

    if (nextStage === 'ultimatum') {
        const prevUltimatumWeeks = previousFfp?.status === 'ultimatum'
            ? (previousFfp.ultimatumWeeksLeft ?? 3)
            : 3;
        ultimatumWeeksLeft = advanceWeekStreak
            ? Math.max(0, prevUltimatumWeeks - (previousFfp?.status === 'ultimatum' ? 1 : 0))
            : prevUltimatumWeeks;

        if (advanceWeekStreak) {
            boardConfidenceDelta = ultimatumWeeksLeft === 0 ? -20 : -12;
        }
    } else if (nextStage === 'embargo' && advanceWeekStreak) {
        boardConfidenceDelta = -3;
    }

    const nextFfp: FinancialFairPlayState = {
        status: nextStage,
        consecutiveViolationWeeks: nextStreak,
        wageToRevenueRatio,
        reason: reasonParts.join(' · ') || 'Desequilibrio financiero detectado',
        embargoActive: nextStage === 'embargo' || nextStage === 'ultimatum',
        ultimatumWeeksLeft,
    };

    return {
        ffp: nextFfp,
        boardConfidenceDelta,
        stageChanged: nextStage !== prevStage
    };
};

export const appendLedgerEntry = (
    existingLedger: FinancialLedgerEntry[] | undefined,
    entry: FinancialLedgerEntry
): FinancialLedgerEntry[] => {
    const clean = (existingLedger || []).filter(Boolean);
    return [entry, ...clean].slice(0, MAX_LEDGER_ENTRIES);
};

export interface ClubFfpSnapshotInput {
    team: Team;
    stadium: Stadium;
    sponsors: Sponsor[];
    leagueTables: Partial<Record<LeagueId, { teamId: number; position: number }[]>>;
    scouts?: Scout[];
    playerProfile?: { style?: string };
    membership?: ClubMembership;
    gameMode?: GameMode;
    finances: {
        balance: number;
        ticketPolicy?: TicketPolicy;
        membershipPolicy?: MembershipPolicy;
        activeLoans?: BankLoan[];
        clubDirectives?: ClubDirectives;
        activeEventEffects?: {
            weeklyWagesPct?: number;
            sponsorRevenuePct?: number;
            matchdayRevenuePct?: number;
        };
        ffp?: FinancialFairPlayState;
    };
}

/**
 * Single shared FFP snapshot evaluator used across gameFactory and reducers
 * so steady-state wage-to-revenue ratios and sanctions never drift.
 */
export const evaluateClubFfpSnapshot = (
    input: ClubFfpSnapshotInput,
    advanceWeekStreak: boolean = false
): FfpEvaluationResult => {
    const { team, stadium, sponsors, leagueTables, scouts = [], playerProfile, membership, gameMode, finances } = input;
    const playerPos = (leagueTables[team.leagueId] || []).find(r => r.teamId === team.id)?.position || 10;
    const breakdown = calculateFinancialBreakdown(
        team,
        stadium,
        sponsors,
        playerPos,
        { bought: 0, sold: 0 },
        false,
        team.leagueId,
        finances.ticketPolicy || 'standard',
        finances.activeLoans || [],
        finances.clubDirectives,
        scouts,
        playerProfile?.style,
        membership,
        finances.membershipPolicy || 'standard',
        { activeEventEffects: finances.activeEventEffects }
    );
    const estHomeMatchday = calculateMatchdayRevenue(
        stadium,
        playerPos,
        false,
        finances.ticketPolicy || 'standard',
        undefined,
        membership?.activeMembers
    );
    const steadyRevenue = computeSteadyWeeklyRevenue(breakdown, estHomeMatchday);
    const committedWages = (team.squad || []).reduce((sum, p) => sum + (p.wage || 0), 0);
    const totalDebt = (finances.activeLoans || []).reduce((sum, l) => sum + (l.remainingAmount || 0), 0);

    return evaluateFinancialFairPlay({
        balance: finances.balance,
        committedWages,
        weeklyRecurringRevenue: steadyRevenue,
        totalDebt,
        leagueId: team.leagueId,
        previousFfp: finances.ffp,
        gameMode,
        advanceWeekStreak,
    });
};

export const getFacilityUpgradeCost = (
    nextLevel: number,
    tier: Team['tier'] = 'Mid',
    leagueId?: string
): number => {
    const scale = getRegionalFinancialScale(leagueId);

    const baseCost = nextLevel * (tier === 'Top' ? 3_500_000 : tier === 'Mid' ? 1_600_000 : 700_000);
    return Math.floor(baseCost * scale);
};

export const getStadiumExpansionCost = (
    capacity: number,
    tier: Team['tier'] = 'Mid',
    leagueId?: string
): number => {
    const isSouthAm = isSouthAmericanClubLeague(leagueId);
    const isNorthAm = isNorthAmericanClubLeague(leagueId);
    const isEuroMid = EUROPE_SECONDARY_FIRST_DIVS.has(leagueId as string);
    const perSeat = isSouthAm ? 400 : isNorthAm ? 600 : isEuroMid ? 700 : 1000;
    return Math.floor(capacity * perSeat);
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

/**
 * Calculate base weekly income based on league
 * Scaled realistically across all 14 available leagues
 */
export const getBaseWeeklyIncome = (leagueId: string): number => {
    switch (leagueId) {
        case LeagueId.PREMIER_LEAGUE:
        case 'PREMIER_LEAGUE':
            return 2_200_000;
        case LeagueId.CHAMPIONSHIP:
        case 'CHAMPIONSHIP':
            return 650_000;
        case LeagueId.LA_LIGA:
        case 'LA_LIGA':
            return 1_800_000;
        case LeagueId.SEGUNDA_DIVISION_ESP:
        case 'SEGUNDA_DIVISION_ESP':
            return 450_000;
        case LeagueId.BUNDESLIGA:
        case 'BUNDESLIGA':
            return 1_900_000;
        case LeagueId.ZWEITE_BUNDESLIGA:
        case 'ZWEITE_BUNDESLIGA':
            return 500_000;
        case LeagueId.SERIE_A:
        case 'SERIE_A':
            return 1_700_000;
        case LeagueId.SERIE_B_ITA:
        case 'SERIE_B_ITA':
            return 400_000;
        case LeagueId.LIGUE_1:
        case 'LIGUE_1':
            return 1_500_000;
        case LeagueId.LIGUE_2:
        case 'LIGUE_2':
            return 350_000;
        case LeagueId.BRASILEIRAO:
        case 'BRASILEIRAO':
            return 380_000;
        case LeagueId.SERIE_B_BR:
        case 'SERIE_B_BR':
            return 75_000;
        case LeagueId.LIGA_ARGENTINA:
        case 'LIGA_ARGENTINA':
            return 135_000;
        case LeagueId.PRIMERA_NACIONAL:
        case 'PRIMERA_NACIONAL':
            return 40_000;
        case LeagueId.COPA_DE_PRIMERA:
        case 'COPA_DE_PRIMERA':
            return 55_000;
        case LeagueId.LIGA_MX:
        case 'LIGA_MX':
            return 320_000;
        case LeagueId.LIGA_EXPANSION_MX:
        case 'LIGA_EXPANSION_MX':
            return 50_000;
        case LeagueId.PRIMERA_DIVISION_CHILE:
        case 'PRIMERA_DIVISION_CHILE':
            return 70_000;
        case LeagueId.PRIMERA_B_CHILE:
        case 'PRIMERA_B_CHILE':
            return 22_000;
        case LeagueId.PRIMERA_A_COLOMBIA:
        case 'PRIMERA_A_COLOMBIA':
            return 75_000;
        case LeagueId.PRIMERA_B_COLOMBIA:
        case 'PRIMERA_B_COLOMBIA':
            return 22_000;
        case LeagueId.PRIMEIRA_LIGA:
        case 'PRIMEIRA_LIGA':
            return 650_000;
        case LeagueId.EREDIVISIE:
        case 'EREDIVISIE':
            return 600_000;
        case LeagueId.LIGA_URUGUAYA:
        case 'LIGA_URUGUAYA':
        case LeagueId.LIGA_ECUADOR:
        case 'LIGA_ECUADOR':
            return 65_000;
        case LeagueId.MLS:
        case 'MLS':
            return 420_000;
        default:
            return 250_000;
    }
};

/**
 * Calculate end-of-season prize money based on position and league
 */
export const calculatePrizeMoney = (leagueId: string, position: number): number => {
    let baseAmount = 0;
    switch (leagueId) {
        case LeagueId.PREMIER_LEAGUE:
        case 'PREMIER_LEAGUE':
            baseAmount = 160_000_000; break;
        case LeagueId.CHAMPIONSHIP:
        case 'CHAMPIONSHIP':
            baseAmount = 45_000_000; break;
        case LeagueId.LA_LIGA:
        case 'LA_LIGA':
            baseAmount = 130_000_000; break;
        case LeagueId.SEGUNDA_DIVISION_ESP:
        case 'SEGUNDA_DIVISION_ESP':
            baseAmount = 25_000_000; break;
        case LeagueId.BUNDESLIGA:
        case 'BUNDESLIGA':
            baseAmount = 135_000_000; break;
        case LeagueId.ZWEITE_BUNDESLIGA:
        case 'ZWEITE_BUNDESLIGA':
            baseAmount = 30_000_000; break;
        case LeagueId.SERIE_A:
        case 'SERIE_A':
            baseAmount = 120_000_000; break;
        case LeagueId.SERIE_B_ITA:
        case 'SERIE_B_ITA':
            baseAmount = 20_000_000; break;
        case LeagueId.LIGUE_1:
        case 'LIGUE_1':
            baseAmount = 110_000_000; break;
        case LeagueId.LIGUE_2:
        case 'LIGUE_2':
            baseAmount = 18_000_000; break;
        case LeagueId.BRASILEIRAO:
        case 'BRASILEIRAO':
            baseAmount = 20_000_000; break;
        case LeagueId.SERIE_B_BR:
        case 'SERIE_B_BR':
            baseAmount = 4_000_000; break;
        case LeagueId.LIGA_ARGENTINA:
        case 'LIGA_ARGENTINA':
            baseAmount = 12_000_000; break;
        case LeagueId.PRIMERA_NACIONAL:
        case 'PRIMERA_NACIONAL':
            baseAmount = 2_000_000; break;
        case LeagueId.COPA_DE_PRIMERA:
        case 'COPA_DE_PRIMERA':
            baseAmount = 4_000_000; break;
        case LeagueId.LIGA_MX:
        case 'LIGA_MX':
            baseAmount = 15_000_000; break;
        case LeagueId.LIGA_EXPANSION_MX:
        case 'LIGA_EXPANSION_MX':
            baseAmount = 3_000_000; break;
        case LeagueId.PRIMERA_DIVISION_CHILE:
        case 'PRIMERA_DIVISION_CHILE':
            baseAmount = 5_000_000; break;
        case LeagueId.PRIMERA_B_CHILE:
        case 'PRIMERA_B_CHILE':
            baseAmount = 1_500_000; break;
        case LeagueId.PRIMERA_A_COLOMBIA:
        case 'PRIMERA_A_COLOMBIA':
            baseAmount = 6_000_000; break;
        case LeagueId.PRIMERA_B_COLOMBIA:
        case 'PRIMERA_B_COLOMBIA':
            baseAmount = 1_500_000; break;
        case LeagueId.PRIMEIRA_LIGA:
        case 'PRIMEIRA_LIGA':
        case LeagueId.EREDIVISIE:
        case 'EREDIVISIE':
            baseAmount = 38_000_000; break;
        case LeagueId.LIGA_URUGUAYA:
        case 'LIGA_URUGUAYA':
        case LeagueId.LIGA_ECUADOR:
        case 'LIGA_ECUADOR':
            baseAmount = 4_500_000; break;
        case LeagueId.MLS:
        case 'MLS':
            baseAmount = 18_000_000; break;
        default:
            baseAmount = 10_000_000;
    }

    const multiplier = Math.max(0.05, 0.25 - (position - 1) * 0.01);
    return Math.floor(baseAmount * multiplier);
};
