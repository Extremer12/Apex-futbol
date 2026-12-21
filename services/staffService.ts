import { StaffMember, StaffRole, ClubStaff, Coach, LeagueId, Scout, PlayerNationality } from '../types';
import { getRegionalFinancialScale, isSouthAmericanClubLeague, isNorthAmericanClubLeague } from './economy';
import { getCoachNationalityForClub, getCountryMeta } from './nationalityService';
import { pickCulturalName } from '../data/nationalityNames';
import { isSecondDivisionLeague } from './simulation/promotionRelegation';

const SCOUT_SPECIALTIES: Scout['specialty'][] = ['POR', 'DEF', 'CEN', 'DEL', 'Youth', undefined];

export const getStaffRegionScale = (leagueId?: string): { regionScale: number; isSouthAm: boolean; isMex: boolean } => {
    const isSouthAm = isSouthAmericanClubLeague(leagueId);
    const isMex = isNorthAmericanClubLeague(leagueId);
    const regionScale = Math.max(0.22, getRegionalFinancialScale(leagueId));

    return { regionScale, isSouthAm, isMex };
};

const DOCTOR_SPECIALTIES = [
    'Prevención de Roturas Fibrilares',
    'Especialista en Meniscos y Ligamentos',
    'Medicina Regenerativa y Células Madre',
    'Traumatología Deportiva Avanzada',
    'Rehabilitación Biomecánica Acelerada',
    'Control y Diagnóstico Precoz por Resonancia'
];

const FITNESS_SPECIALTIES = [
    'Periodización Táctica y Cargas de Élite',
    'Resistencia de Alta Intensidad (HIIT)',
    'Prevención Muscular y Fuerza Funcional',
    'Monitoreo Biométrico y Métricas GPS',
    'Recuperación Metabólica Post-Partido',
    'Acondicionamiento Físico en Calendarios Saturados'
];

const SPORTING_DIRECTOR_SPECIALTIES = [
    'Negociador Implacable en Cláusulas',
    'Red Global de Contactos con Agentes FIFA',
    'Cazatalentos de Futbolistas Subvalorados',
    'Especialista en Ventas de Jugadores Descartados',
    'Estructuración Financiera de Contratos',
    'Vínculos de Cesión con Grandes Clubes Europeos'
];

const YOUTH_COACH_SPECIALTIES = [
    'Formador de Wonderkids y Nuevas Joyas',
    'Metodología Integral de Masía y Cantera',
    'Desarrollo Técnico y Visión Espacial',
    'Transición Competitiva a Primera División',
    'Scouting Infantil y Captación Regional',
    'Potenciación de Talento Físico y Mental'
];

const COMMERCIAL_DIRECTOR_SPECIALTIES = [
    'Expansión de Patrocinios Globales',
    'Licencias Internacionales y Retail',
    'Explotación VIP y Derechos de Marca',
    'Alianzas Tecnológicas y Streaming'
];

const GLOBAL_SCOUT_SPECIALTIES = [
    'Red Sudamericana y Captación Temprana',
    'Mercados Emergentes y Talento Sub-21',
    'Análisis Predictivo y Big Data Global',
    'Scouting Élite de Grandes Ligas'
];

export const generateStaffMember = (
    role: StaffRole,
    tier: 'Top' | 'Mid' | 'Lower',
    leagueId?: string,
    clubCountry?: PlayerNationality
): StaffMember => {
    const { regionScale, isSouthAm } = getStaffRegionScale(leagueId);

    let minPower = 52;
    let maxPower = 70;
    let baseSalary = 8000;

    if (tier === 'Top') {
        minPower = 82;
        maxPower = 97;
        baseSalary = 45000;
    } else if (tier === 'Mid') {
        minPower = 68;
        maxPower = 85;
        baseSalary = 20000;
    }

    if (isSecondDivisionLeague(leagueId)) {
        maxPower = Math.min(maxPower, 74);
        minPower = Math.min(minPower, 56);
    }

    const power = Math.floor(minPower + Math.random() * (maxPower - minPower + 1));
    const salary = Math.floor(baseSalary * (power / 75) * regionScale * (0.85 + Math.random() * 0.3));
    const hiringFee = Math.floor(salary * 5 + (power * (isSouthAm ? 600 : 2500)));

    const natCode = getCoachNationalityForClub(leagueId, clubCountry);
    const { fullName } = pickCulturalName(natCode);
    const nationality = getCountryMeta(natCode).name;

    let specialty = 'Generalista';
    if (role === 'doctor') specialty = DOCTOR_SPECIALTIES[Math.floor(Math.random() * DOCTOR_SPECIALTIES.length)];
    else if (role === 'fitness_coach') specialty = FITNESS_SPECIALTIES[Math.floor(Math.random() * FITNESS_SPECIALTIES.length)];
    else if (role === 'sporting_director') specialty = SPORTING_DIRECTOR_SPECIALTIES[Math.floor(Math.random() * SPORTING_DIRECTOR_SPECIALTIES.length)];
    else if (role === 'youth_coach') specialty = YOUTH_COACH_SPECIALTIES[Math.floor(Math.random() * YOUTH_COACH_SPECIALTIES.length)];
    else if (role === 'commercial_director') specialty = COMMERCIAL_DIRECTOR_SPECIALTIES[Math.floor(Math.random() * COMMERCIAL_DIRECTOR_SPECIALTIES.length)];
    else if (role === 'global_scout_director') specialty = GLOBAL_SCOUT_SPECIALTIES[Math.floor(Math.random() * GLOBAL_SCOUT_SPECIALTIES.length)];

    return {
        id: `staff_${role}_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`,
        name: fullName,
        role,
        power,
        salary,
        hiringFee,
        specialty,
        age: Math.floor(36 + Math.random() * 26),
        nationality
    };
};

export const generateScout = (
    tier: 'Top' | 'Mid' | 'Lower',
    leagueId?: string,
    forcedSpecialty?: Scout['specialty'],
    clubCountry?: PlayerNationality
): Scout => {
    const { regionScale, isSouthAm } = getStaffRegionScale(leagueId);

    let minStat = 64;
    let maxStat = 78;
    let baseSalary = 6500;

    if (tier === 'Top') {
        minStat = 82;
        maxStat = 96;
        baseSalary = 21000;
    } else if (tier === 'Mid') {
        minStat = 72;
        maxStat = 88;
        baseSalary = 12500;
    }

    const efficiency = Math.floor(minStat + Math.random() * (maxStat - minStat + 1));
    const accuracy = Math.floor(minStat + Math.random() * (maxStat - minStat + 1));
    const avgQuality = (efficiency + accuracy) / 2;
    const salary = Math.max(1500, Math.floor(baseSalary * (avgQuality / 80) * regionScale * (0.85 + Math.random() * 0.3)));
    const hiringFee = Math.floor(salary * 4 + (avgQuality * (isSouthAm ? 350 : 1200)));

    const natCode = getCoachNationalityForClub(leagueId, clubCountry);
    const { fullName } = pickCulturalName(natCode);
    const specialty = forcedSpecialty !== undefined
        ? forcedSpecialty
        : SCOUT_SPECIALTIES[Math.floor(Math.random() * SCOUT_SPECIALTIES.length)];

    return {
        id: `scout_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`,
        name: fullName,
        efficiency,
        accuracy,
        specialty,
        salary,
        hiringFee
    };
};

export const generateScoutMarket = (tier: 'Top' | 'Mid' | 'Lower', leagueId?: string): Scout[] => {
    const specs: Scout['specialty'][] = ['DEL', 'CEN', 'DEF', 'Youth', 'POR', undefined];
    return specs.map((spec, idx) => {
        const candidateTier: 'Top' | 'Mid' | 'Lower' =
            idx < 2 ? tier : idx < 4 ? (tier === 'Top' ? 'Mid' : 'Top') : (tier === 'Lower' ? 'Mid' : 'Lower');
        return generateScout(candidateTier, leagueId, spec);
    });
};

export const generateStaffMarket = (tier: 'Top' | 'Mid' | 'Lower', leagueId?: string): StaffMember[] => {
    const market: StaffMember[] = [];
    const roles: StaffRole[] = [
        'doctor',
        'fitness_coach',
        'sporting_director',
        'youth_coach',
        'commercial_director',
        'global_scout_director',
    ];

    roles.forEach(role => {
        // Generate 3 available candidates per role with varying tiers
        market.push(generateStaffMember(role, tier, leagueId));
        market.push(generateStaffMember(role, tier === 'Top' ? 'Mid' : 'Top', leagueId));
        market.push(generateStaffMember(role, tier === 'Lower' ? 'Mid' : 'Lower', leagueId));
    });

    return market;
};

export const generateInitialClubStaff = (
    tier: 'Top' | 'Mid' | 'Lower',
    leagueId?: string,
    clubCountry?: PlayerNationality
): ClubStaff => {
    return {
        doctor: generateStaffMember('doctor', tier, leagueId, clubCountry),
        fitnessCoach: generateStaffMember('fitness_coach', tier, leagueId, clubCountry),
        sportingDirector: generateStaffMember('sporting_director', tier, leagueId, clubCountry),
        youthCoach: generateStaffMember('youth_coach', tier, leagueId, clubCountry),
        commercialDirector: tier !== 'Lower' ? generateStaffMember('commercial_director', tier, leagueId, clubCountry) : undefined,
        globalScoutDirector: tier === 'Top' ? generateStaffMember('global_scout_director', tier, leagueId, clubCountry) : undefined,
    };
};

export const VACANT_STAFF_POWER = 40;

/**
 * Calculador de efectos directos sobre el plantel (Fuente Única de Verdad)
 */
export const getDoctorEffect = (doctor?: StaffMember) => {
    const power = doctor?.power ?? VACANT_STAFF_POWER;
    const injuryFactor = Math.max(0.40, Math.min(1.50, (140 - power) / 75));
    const injuryReductionPct = Math.round((1 - injuryFactor) * 100);
    const recoveryBonusChance = Math.max(0, Math.min(50, Math.round((power - 45) * 1.0)));

    return {
        injuryFactor,
        injuryReductionPct,
        recoveryBonusChance,
        description: power >= 85
            ? 'Cuerpo médico de élite. Reduce lesiones y acelera recuperaciones.'
            : power >= 70
                ? 'Servicios médicos competentes con buena prevención.'
                : 'Área médica precaria. Mayor riesgo de lesiones y bajas largas.'
    };
};

export const getFitnessEffect = (fitnessCoach?: StaffMember) => {
    const power = fitnessCoach?.power ?? VACANT_STAFF_POWER;
    const fatigueResistancePct = Math.max(0, Math.min(16, Math.round(((power - 40) / 60) * 16)));
    const weeklyRecoveryBonus = Math.max(0, Math.min(6, Math.round(((power - 40) / 60) * 6)));

    return {
        fatigueResistancePct,
        weeklyRecoveryBonus,
        description: power >= 85
            ? 'Preparación física de primer nivel. Máxima resistencia y recuperación.'
            : power >= 70
                ? 'Acondicionamiento equilibrado para competir cada semana.'
                : 'Falta de intensidad física. El plantel sufre fatiga en tramos clave.'
    };
};

export const getSportingDirectorEffect = (director?: StaffMember) => {
    const power = director?.power ?? VACANT_STAFF_POWER;
    const transferDiscountPct = Math.max(0, Math.min(15, Math.round(((power - 40) / 60) * 15)));

    return {
        transferDiscountPct,
        incomingOfferBonusPct: transferDiscountPct,
        description: power >= 85
            ? 'Director deportivo de peso internacional. Rebajas de hasta 15% en fichajes.'
            : power >= 70
                ? 'Gestión técnica sólida con buena red de intermediarios.'
                : 'Escasa influencia negociadora en el mercado.'
    };
};

export const getYouthCoachEffect = (youthCoach?: StaffMember) => {
    const power = youthCoach?.power ?? VACANT_STAFF_POWER;
    const academyBonusPoints = Math.max(0, Math.min(12, Math.round(((power - 40) / 60) * 12)));

    return {
        academyBonusPoints,
        description: power >= 85
            ? 'Metodología formativa de élite. Produce juveniles con gran potencial.'
            : power >= 70
                ? 'Cantera productiva con juveniles aptos para el primer equipo.'
                : 'Fútbol base limitado. Graduados con menor proyección.'
    };
};

export const getCoachEffect = (coach?: Coach) => {
    const power = coach?.prestige ?? VACANT_STAFF_POWER;
    const lineRatingBonus = Number(((power - 65) * 0.05).toFixed(2));

    return {
        lineRatingBonus,
        description: !coach
            ? 'Sin DT titular. El equipo rinde por debajo de su potencial táctico.'
            : power >= 85
                ? `DT de élite (${coach.style}). Aporta +${lineRatingBonus > 0 ? lineRatingBonus : 0} al nivel táctico.`
                : power >= 70
                    ? `Entrenador respetado (${coach.style}). Esquema ordenado.`
                    : `DT de perfil bajo (${coach.style}). Menor impacto táctico.`
    };
};

export const getCommercialDirectorEffect = (director?: StaffMember) => {
    const power = director?.power ?? VACANT_STAFF_POWER;
    const revenueBoostPct = director
        ? Math.max(0, Math.min(28, Math.round(((power - 45) / 55) * 28)))
        : 0;

    return {
        revenueBoostPct,
        description: !director
            ? 'Sin Director Comercial. Patrocinios y merchandising al mínimo operativo.'
            : power >= 85
                ? `Ejecutivo comercial de élite. Potencia sponsors y tienda en +${revenueBoostPct}%.`
                : `Gestión comercial activa (+${revenueBoostPct}% en sponsors y tienda).`
    };
};

export const getGlobalScoutDirectorEffect = (director?: StaffMember) => {
    const power = director?.power ?? VACANT_STAFF_POWER;
    const youthDiscoveryBonus = director
        ? Math.max(0, Math.min(6, Math.round(((power - 45) / 55) * 6)))
        : 0;
    const scoutingSpeedBonusPct = director
        ? Math.max(0, Math.min(25, Math.round(((power - 45) / 55) * 25)))
        : 0;

    return {
        youthDiscoveryBonus,
        scoutingSpeedBonusPct,
        description: !director
            ? 'Sin Red de Captación Global. Menor alcance de joyas internacionales.'
            : power >= 85
                ? `Red global de élite. +${youthDiscoveryBonus} POT cantera y +${scoutingSpeedBonusPct}% captación.`
                : `Captación global activa (+${youthDiscoveryBonus} POT cantera).`
    };
};
