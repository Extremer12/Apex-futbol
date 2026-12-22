import { Coach, StaffMember } from '../types';

export const VACANT_STAFF_POWER = 40;

export const getDoctorEffect = (doctor?: StaffMember, medicalCenterLevel: number = 1) => {
    const power = doctor?.power ?? VACANT_STAFF_POWER;
    const baseFactor = Math.max(0.40, Math.min(1.50, (140 - power) / 75));
    const synergyActive = Boolean(doctor && medicalCenterLevel >= 5);
    const synergyReductionPct = synergyActive ? Math.min(8, medicalCenterLevel - 4) : 0;
    const synergyRecoveryPct = synergyActive ? Math.min(10, (medicalCenterLevel - 4) * 2) : 0;

    const injuryFactor = Math.max(0.35, Number((baseFactor - synergyReductionPct / 100).toFixed(2)));
    const injuryReductionPct = Math.round((1 - injuryFactor) * 100);
    const recoveryBonusChance = Math.max(0, Math.min(60, Math.round((power - 45) * 1.0) + synergyRecoveryPct));

    return {
        injuryFactor,
        injuryReductionPct,
        recoveryBonusChance,
        synergyActive,
        synergyLabel: synergyActive ? `+${synergyReductionPct}% prev. (Centro Médico Nv.${medicalCenterLevel})` : undefined,
        description: power >= 85
            ? 'Cuerpo médico de élite. Reduce lesiones y acelera recuperaciones.'
            : power >= 70
                ? 'Servicios médicos competentes con buena prevención.'
                : 'Área médica precaria. Mayor riesgo de lesiones y bajas largas.'
    };
};

export const getFitnessEffect = (fitnessCoach?: StaffMember, trainingCenterLevel: number = 1) => {
    const power = fitnessCoach?.power ?? VACANT_STAFF_POWER;
    const synergyActive = Boolean(fitnessCoach && trainingCenterLevel >= 5);
    const synergyFatigue = synergyActive ? Math.min(4, Math.floor((trainingCenterLevel - 3) / 2)) : 0;
    const synergyRecovery = synergyActive ? 1 : 0;

    const fatigueResistancePct = Math.max(0, Math.min(20, Math.round(((power - 40) / 60) * 16) + synergyFatigue));
    const weeklyRecoveryBonus = Math.max(0, Math.min(7, Math.round(((power - 40) / 60) * 6) + synergyRecovery));

    return {
        fatigueResistancePct,
        weeklyRecoveryBonus,
        synergyActive,
        synergyLabel: synergyActive ? `+${synergyFatigue}% resist. (Ciudad Dep. Nv.${trainingCenterLevel})` : undefined,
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
        synergyActive: false,
        description: power >= 85
            ? 'Director deportivo de peso internacional. Rebajas de hasta 15% en fichajes.'
            : power >= 70
                ? 'Gestión técnica sólida con buena red de intermediarios.'
                : 'Escasa influencia negociadora en el mercado.'
    };
};

export const getYouthCoachEffect = (youthCoach?: StaffMember, youthAcademyLevel: number = 1) => {
    const power = youthCoach?.power ?? VACANT_STAFF_POWER;
    const synergyActive = Boolean(youthCoach && youthAcademyLevel >= 5);
    const synergyPoints = synergyActive ? Math.min(4, Math.floor((youthAcademyLevel - 3) / 2)) : 0;
    const academyBonusPoints = Math.max(0, Math.min(16, Math.round(((power - 40) / 60) * 12) + synergyPoints));

    return {
        academyBonusPoints,
        synergyActive,
        synergyLabel: synergyActive ? `+${synergyPoints} POT (Cantera Nv.${youthAcademyLevel})` : undefined,
        description: power >= 85
            ? 'Metodología formativa de élite. Produce juveniles con gran potencial.'
            : power >= 70
                ? 'Cantera productiva con juveniles aptos para el primer equipo.'
                : 'Fútbol base limitado. Graduados con menor proyección.'
    };
};

export const getCoachEffect = (coach?: Coach, trainingCenterLevel: number = 1) => {
    const power = coach?.prestige ?? VACANT_STAFF_POWER;
    const synergyActive = Boolean(coach && trainingCenterLevel >= 6);
    const synergyBonus = synergyActive ? 0.15 : 0;
    const lineRatingBonus = Number((((power - 65) * 0.05) + synergyBonus).toFixed(2));

    return {
        lineRatingBonus,
        synergyActive,
        synergyLabel: synergyActive ? `+0.15 táctico (Ciudad Dep. Nv.${trainingCenterLevel})` : undefined,
        description: !coach
            ? 'Sin DT titular. El equipo rinde por debajo de su potencial táctico.'
            : power >= 85
                ? `DT de élite (${coach.style}). Aporta +${lineRatingBonus > 0 ? lineRatingBonus : 0} al nivel táctico.`
                : power >= 70
                    ? `Entrenador respetado (${coach.style}). Esquema ordenado.`
                    : `DT de perfil bajo (${coach.style}). Menor impacto táctico.`
    };
};

export const getCommercialDirectorEffect = (director?: StaffMember, commercialComplexLevel: number = 1) => {
    const power = director?.power ?? VACANT_STAFF_POWER;
    const synergyActive = Boolean(director && commercialComplexLevel >= 5);
    const synergyBoost = synergyActive ? Math.min(8, (commercialComplexLevel - 4) * 2) : 0;
    const revenueBoostPct = director
        ? Math.max(0, Math.min(36, Math.round(((power - 45) / 55) * 28) + synergyBoost))
        : 0;

    return {
        revenueBoostPct,
        synergyActive,
        synergyLabel: synergyActive ? `+${synergyBoost}% comercial (Complejo Nv.${commercialComplexLevel})` : undefined,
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
        synergyActive: false,
        description: !director
            ? 'Sin Red de Captación Global. Menor alcance de joyas internacionales.'
            : power >= 85
                ? `Red global de élite. +${youthDiscoveryBonus} POT cantera y +${scoutingSpeedBonusPct}% captación.`
                : `Captación global activa (+${youthDiscoveryBonus} POT cantera).`
    };
};
