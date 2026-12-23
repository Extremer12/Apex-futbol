import { PresidentialContract, PresidentialSalaryRegime, Team } from '../types';
import { getRegionalFinancialScale } from './economy/regionalEconomy';

export const INITIAL_PERSONAL_WEALTH = 350_000;

export interface PresidentialContractOption {
    regime: PresidentialSalaryRegime;
    label: string;
    shortLabel: string;
    description: string;
    weeklySalary: number;
    titleBonus: number;
    socialBonus: number;
    expectsTrophy: boolean;
}

export function computePresidentBaseWeeklySalary(team: Team): number {
    const scale = Math.max(0.25, getRegionalFinancialScale(team.leagueId));
    const tierBase = team.tier === 'Top' ? 35_000 : team.tier === 'Mid' ? 16_000 : 6_000;
    return Math.max(1_500, Math.round((tierBase * scale) / 500) * 500);
}

export function buildPresidentialContract(
    team: Team,
    regime: PresidentialSalaryRegime,
    season: number
): PresidentialContract {
    const base = computePresidentBaseWeeklySalary(team);
    if (regime === 'AD_HONOREM') {
        return {
            regime,
            weeklySalary: 0,
            titleBonus: 0,
            signedSeason: season,
        };
    }
    if (regime === 'HIGH_BONUS') {
        return {
            regime,
            weeklySalary: Math.round((base * 1.5) / 500) * 500,
            titleBonus: Math.round((base * 20) / 1000) * 1000,
            signedSeason: season,
        };
    }
    return {
        regime: 'STANDARD',
        weeklySalary: base,
        titleBonus: 0,
        signedSeason: season,
    };
}

export function getContractRegimeOptions(team: Team, season: number): PresidentialContractOption[] {
    const std = buildPresidentialContract(team, 'STANDARD', season);
    const high = buildPresidentialContract(team, 'HIGH_BONUS', season);
    const adHon = buildPresidentialContract(team, 'AD_HONOREM', season);

    return [
        {
            regime: 'STANDARD',
            label: 'Ejecutivo Estándar',
            shortLabel: 'Estándar',
            description: 'Sueldo acorde al club sin exigencias extraordinarias.',
            weeklySalary: std.weeklySalary,
            titleBonus: 0,
            socialBonus: 0,
            expectsTrophy: false,
        },
        {
            regime: 'HIGH_BONUS',
            label: 'Alto + Bono por Títulos',
            shortLabel: 'Alto + Bono',
            description: 'Mayor sueldo y prima por campeón. Los socios exigirán títulos.',
            weeklySalary: high.weeklySalary,
            titleBonus: high.titleBonus,
            socialBonus: 0,
            expectsTrophy: true,
        },
        {
            regime: 'AD_HONOREM',
            label: 'Ad-Honorem / Simbólico',
            shortLabel: 'Ad-Honorem',
            description: '€0 de sueldo. Cuida la caja del club y suma +6% respaldo social.',
            weeklySalary: adHon.weeklySalary,
            titleBonus: 0,
            socialBonus: 6,
            expectsTrophy: false,
        },
    ];
}

export function getCampaignBoostCost(club: Team): number {
    const scale = Math.max(0.25, getRegionalFinancialScale(club.leagueId));
    const tierCost = club.tier === 'Top' ? 600_000 : club.tier === 'Mid' ? 300_000 : 120_000;
    return Math.max(75_000, Math.round((tierCost * scale) / 10_000) * 10_000);
}

export function getFinancialGuaranteeCost(club: Team): number {
    const scale = Math.max(0.25, getRegionalFinancialScale(club.leagueId));
    const tierCost = club.tier === 'Top' ? 1_200_000 : club.tier === 'Mid' ? 500_000 : 200_000;
    return Math.max(150_000, Math.round((tierCost * scale) / 25_000) * 25_000);
}

export function canUnlockWithFinancialGuarantee(
    requiredRep: number,
    careerReputation: number
): boolean {
    const debateFloor = Math.max(0, requiredRep - 10);
    const gap = debateFloor - careerReputation;
    // "Un escalón por encima" = hasta 15 puntos de reputación por debajo del piso de debate
    return gap > 0 && gap <= 15;
}

export function isClubInFinancialCrisis(
    clubBalance: number,
    boardConfidence?: number,
    clubTier?: Team['tier']
): boolean {
    if (clubBalance < 0) return true;
    if (boardConfidence !== undefined && boardConfidence < 48) return true;
    if (clubTier === 'Lower' && clubBalance < 1_500_000) return true;
    return false;
}

export function computeSuggestedRescueAmount(personalWealth: number): number {
    if (personalWealth < 100_000) return 0;
    const raw = Math.floor((personalWealth * 0.4) / 25_000) * 25_000;
    return Math.max(100_000, Math.min(2_500_000, raw));
}

export function computeRescueApprovalBonus(amount: number, leagueId: string): number {
    if (amount <= 0) return 0;
    const scale = Math.max(0.25, getRegionalFinancialScale(leagueId));
    const normalized = amount / (350_000 * scale);
    return Math.max(6, Math.min(14, Math.round(6 + normalized * 2.5)));
}
