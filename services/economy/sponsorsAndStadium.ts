import { Stadium, Sponsor, Team, SponsorSector, SponsorPrestige, TicketPolicy, ClubDirectives } from '../../types';
import { getTeamStadium } from '../../data/stadiums';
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
    const megaScaleFactor = capacity >= 85_000 ? 1.55 : capacity >= 70_000 ? 1.25 : 1.0;
    return Math.max(10_000, Math.floor(capacity * maintenancePerSeat * facilityUpkeepFactor * megaScaleFactor));
};

export const getMaxStadiumCapacity = (leagueId?: string): number => {
    if (isSouthAmericanClubLeague(leagueId)) return 88_000;
    if (isNorthAmericanClubLeague(leagueId) || EUROPE_SECONDARY_FIRST_DIVS.has(leagueId as string)) return 92_000;
    return 105_000;
};

export const getNextStadiumExpansionCapacity = (currentCapacity: number, leagueId?: string): number => {
    const cap = getMaxStadiumCapacity(leagueId);
    return Math.min(cap, Math.floor(currentCapacity * 1.20));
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
    leagueId?: string
): Sponsor => {
    const regionScale = getRegionalFinancialScale(leagueId);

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

    const incomeMultipliers = {
        shirt: { Top: 520000, Mid: 210000, Lower: 55000 },
        stadium: { Top: 320000, Mid: 130000, Lower: 35000 },
        training: { Top: 160000, Mid: 65000, Lower: 16000 },
        kit: { Top: 110000, Mid: 45000, Lower: 12000 }
    };

    let baseRate = incomeMultipliers[type][tier] * regionScale * (0.88 + Math.random() * 0.28);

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

export const generateSponsorMarket = (tier: 'Top' | 'Mid' | 'Lower', leagueId?: string): Sponsor[] => {
    const sponsors: Sponsor[] = [];
    const types: Sponsor['type'][] = ['shirt', 'kit', 'stadium', 'training'];

    types.forEach(type => {
        const count = 2 + Math.floor(Math.random() * 2);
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
    const perSeat = isSouthAm ? 450 : isNorthAm ? 650 : isEuroMid ? 750 : 1100;
    const trancheMultiplier = capacity >= 80_000 ? 2.8 : capacity >= 65_000 ? 1.9 : capacity >= 52_000 ? 1.35 : 1.0;
    return Math.floor(capacity * perSeat * trancheMultiplier);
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
