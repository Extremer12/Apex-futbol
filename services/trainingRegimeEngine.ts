import { Player, TrainingRegime } from '../types';

export interface TrainingRegimeMeta {
    id: TrainingRegime;
    label: string;
    shortDesc: string;
    recoveryDelta: number;
    injuryFactor: number;
    ovrGrowthBonus: number;
    tacticalBonus: number;
    pills: [string, string];
}

export const TRAINING_REGIMES: Record<TrainingRegime, TrainingRegimeMeta> = {
    BALANCED: {
        id: 'BALANCED',
        label: 'Equilibrado',
        shortDesc: 'Carga estándar entre ritmo competitivo, recuperación y desarrollo.',
        recoveryDelta: 0,
        injuryFactor: 1.0,
        ovrGrowthBonus: 0,
        tacticalBonus: 0,
        pills: ['Fatiga normal', 'Progreso estándar'],
    },
    REGENERATIVE: {
        id: 'REGENERATIVE',
        label: 'Regenerativo',
        shortDesc: 'Prioriza descarga muscular en semanas cargadas de Liga + Copa.',
        recoveryDelta: 7,
        injuryFactor: 0.78,
        ovrGrowthBonus: -0.04,
        tacticalBonus: 0,
        pills: ['+7% recup./sem', '-22% riesgo muscular'],
    },
    INTENSIVE_DEV: {
        id: 'INTENSIVE_DEV',
        label: 'Desarrollo Intensivo',
        shortDesc: 'Sesiones de alta exigencia técnica para acelerar el crecimiento de OVR.',
        recoveryDelta: -5,
        injuryFactor: 1.12,
        ovrGrowthBonus: 0.12,
        tacticalBonus: 0,
        pills: ['+12% progreso OVR', '-5% condición/sem'],
    },
    TACTICAL_PREP: {
        id: 'TACTICAL_PREP',
        label: 'Preparación Táctica',
        shortDesc: 'Pizarra y pelota parada enfocadas en ganar el próximo partido clave.',
        recoveryDelta: -1,
        injuryFactor: 1.0,
        ovrGrowthBonus: -0.03,
        tacticalBonus: 1.5,
        pills: ['+1.5 nivel táctico', 'Foco competitivo'],
    },
};

export function getTrainingRegimeMeta(regime?: TrainingRegime): TrainingRegimeMeta {
    return (regime && TRAINING_REGIMES[regime]) ? TRAINING_REGIMES[regime] : TRAINING_REGIMES.BALANCED;
}

export function computeMedicalTreatmentCost(
    player: Player,
    doctorPower: number = 40,
    medicalCenterLevel: number = 1
): number {
    const base = Math.max(15_000, Math.round((player.wage || 5_000) * 1.4));
    const discount = Math.max(0.55, 1 - Math.max(0, doctorPower - 45) * 0.004 - Math.max(0, medicalCenterLevel - 1) * 0.03);
    return Math.round((base * discount) / 1000) * 1000;
}

export function computeInfiltrationRelapseRisk(
    doctorPower: number = 40,
    medicalCenterLevel: number = 1
): number {
    return Math.max(16, Math.min(48, Math.round(46 - (doctorPower - 40) * 0.25 - (medicalCenterLevel - 1) * 1.5)));
}
