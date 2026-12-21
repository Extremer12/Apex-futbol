import { Coach, StaffMember } from '../types';

export const VACANT_STAFF_POWER = 40;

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
