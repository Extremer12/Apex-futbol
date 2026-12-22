import { GameMode, GameState, LeagueId, LeagueTableRow, Stadium, Team } from '../types';
import { computeClubPrestigeScore } from './clubPrestigeEngine';
import { resolveClubFacilities } from './economy';
import { isSecondDivisionLeague } from './simulation/promotionRelegation';

export interface StaffAttractivenessResult {
    willing: boolean;
    feeMultiplier: number;
    salaryMultiplier: number;
    badgeLabel: string;
    reason?: string;
}

export function evaluateStaffAttractiveness(params: {
    candidatePower: number;
    team: Team;
    gameMode?: GameMode;
    stadium?: Stadium;
    seasonHistory?: GameState['seasonHistory'];
    leagueTables?: Partial<Record<LeagueId, LeagueTableRow[]>>;
    treasuryBalance?: number;
}): StaffAttractivenessResult {
    const {
        candidatePower,
        team,
        gameMode = 'REALISTIC',
        stadium,
        seasonHistory = [],
        leagueTables,
        treasuryBalance,
    } = params;

    if (gameMode === 'FREE') {
        return {
            willing: true,
            feeMultiplier: 1,
            salaryMultiplier: 1,
            badgeLabel: 'Disponible',
        };
    }

    const recent = seasonHistory.slice(-4);
    const recentLeagueTitles = recent.filter((s) => s.userPosition === 1).length;
    const recentCupTitles = recent.reduce((sum, s) => sum + (s.cupWinners?.filter((c) => c.winnerName === team.name).length || 0), 0);
    const recentContinentalTitles = (team.trophyCabinet || []).filter((t) =>
        /libertadores|champions league|sudamericana|europa league|mundial de clubes|intercontinental/i.test(t.name)
    ).length;

    const table = leagueTables?.[team.leagueId as LeagueId] || [];
    const row = table.find((r) => r.teamId === team.id);

    const prestigeScore = computeClubPrestigeScore(team, {
        recentLeagueTitles,
        recentCupTitles,
        recentContinentalTitles,
        leaguePosition: row?.position,
        leagueSize: table.length || 20,
        treasuryBalance: treasuryBalance ?? team.budget,
    });

    const facilities = resolveClubFacilities(team, stadium);
    const avgFacilityLevel = (
        facilities.trainingCenter.level +
        facilities.youthAcademy.level +
        facilities.medicalCenter.level +
        facilities.commercialComplex.level
    ) / 4;

    const isSecondDiv = isSecondDivisionLeague(team.leagueId);
    if (isSecondDiv) {
        if (candidatePower >= 85) {
            return {
                willing: false,
                feeMultiplier: 1,
                salaryMultiplier: 1,
                badgeLabel: 'Rechaza 2.ª Div.',
                reason: 'Exige dirigir en Primera División.',
            };
        }
        if (candidatePower >= 77) {
            return {
                willing: true,
                feeMultiplier: 1.35,
                salaryMultiplier: 1.2,
                badgeLabel: 'Prima +35%',
                reason: 'Acepta proyecto de ascenso con prima salarial.',
            };
        }
        return {
            willing: true,
            feeMultiplier: 1,
            salaryMultiplier: 1,
            badgeLabel: 'Interesado',
        };
    }

    const maxWilling = Math.min(99, Math.round(prestigeScore + 18 + (avgFacilityLevel - 3) * 1.6));
    if (candidatePower <= maxWilling) {
        return {
            willing: true,
            feeMultiplier: 1,
            salaryMultiplier: 1,
            badgeLabel: 'Interesado',
        };
    }

    if (candidatePower <= maxWilling + 7) {
        return {
            willing: true,
            feeMultiplier: 1.3,
            salaryMultiplier: 1.15,
            badgeLabel: 'Exige Prima +30%',
            reason: 'Pide prima extra por la diferencia de prestigio.',
        };
    }

    return {
        willing: false,
        feeMultiplier: 1,
        salaryMultiplier: 1,
        badgeLabel: 'Fuera de alcance',
        reason: `Requiere mayor prestigio institucional o mejores complejos (Prestigio actual ${Math.round(prestigeScore)}).`,
    };
}
