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
        nationality,
        contractYears: 2 + Math.floor(Math.random() * 3),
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
        hiringFee,
        contractYears: 2 + Math.floor(Math.random() * 3),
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

export function advanceStaffContractsForNewSeason(
    coach: Coach | undefined,
    clubStaff: ClubStaff | undefined,
    scouts: Scout[]
): {
    nextCoach: Coach | undefined;
    nextClubStaff: ClubStaff;
    nextScouts: Scout[];
    expiringNames: string[];
} {
    const expiringNames: string[] = [];

    let nextCoach = coach;
    if (coach) {
        const nextAge = coach.age + 1;
        const nextYears = Math.max(0, (coach.contractYears ?? 2) - 1);
        const prestigeDelta = nextAge <= 52 && Math.random() < 0.25 ? 1 : nextAge >= 66 && Math.random() < 0.35 ? -1 : 0;
        nextCoach = {
            ...coach,
            age: nextAge,
            contractYears: nextYears,
            prestige: Math.max(35, Math.min(99, coach.prestige + prestigeDelta)),
        };
        if (nextYears <= 1) expiringNames.push(`DT ${coach.name} (${nextYears === 0 ? 'vencido' : '1 año'})`);
    }

    const evolveMember = (m?: StaffMember, label?: string): StaffMember | undefined => {
        if (!m) return undefined;
        const nextAge = (m.age ?? 44) + 1;
        const nextYears = Math.max(0, (m.contractYears ?? 2) - 1);
        const powerDelta = nextAge <= 52 && Math.random() < 0.25 ? 1 : nextAge >= 66 && Math.random() < 0.35 ? -1 : 0;
        if (nextYears <= 1 && label) expiringNames.push(`${label} ${m.name} (${nextYears === 0 ? 'vencido' : '1 año'})`);
        return {
            ...m,
            age: nextAge,
            contractYears: nextYears,
            power: Math.max(40, Math.min(99, m.power + powerDelta)),
        };
    };

    const cs = clubStaff || {};
    const nextClubStaff: ClubStaff = {
        doctor: evolveMember(cs.doctor, 'Jefe Médico'),
        fitnessCoach: evolveMember(cs.fitnessCoach, 'Prep. Físico'),
        sportingDirector: evolveMember(cs.sportingDirector, 'Dir. Deportivo'),
        youthCoach: evolveMember(cs.youthCoach, 'Dir. Cantera'),
        commercialDirector: evolveMember(cs.commercialDirector, 'Dir. Comercial'),
        globalScoutDirector: evolveMember(cs.globalScoutDirector, 'Jefe Captación'),
    };

    const nextScouts = (scouts || []).map((s) => ({
        ...s,
        contractYears: Math.max(0, (s.contractYears ?? 2) - 1),
    }));

    return { nextCoach, nextClubStaff, nextScouts, expiringNames };
}

export {
    VACANT_STAFF_POWER,
    getDoctorEffect,
    getFitnessEffect,
    getSportingDirectorEffect,
    getYouthCoachEffect,
    getCoachEffect,
    getCommercialDirectorEffect,
    getGlobalScoutDirectorEffect,
} from './staffEffects';
