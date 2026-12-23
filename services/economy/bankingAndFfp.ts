import {
    BankLoan,
    ClubDirectives,
    ClubMembership,
    CupCompetition,
    FfpStage,
    FinancialBreakdown,
    FinancialFairPlayState,
    FinancialLedgerEntry,
    GameMode,
    LeagueId,
    MembershipPolicy,
    Scout,
    Sponsor,
    Stadium,
    Team,
    TicketPolicy,
} from '../../types';
import { calculateMembershipRevenue } from '../membership';
import { getPresidentialStyleModifiers } from '../presidentialProgression';
import { getCommercialDirectorEffect } from '../staffEffects';
import {
    computeDynamicWeeklyTvRevenue,
    getBaseWeeklyIncome,
    getRegionalFinancialScale,
    isSouthAmericanClubLeague,
} from './regionalEconomy';
import {
    calculateMatchdayRevenue,
    computeAllFacilitiesWeeklyMaintenance,
    computeCommercialComplexWeeklyRevenue,
} from './sponsorsAndStadium';

export interface FinancialMatchContext {
    didWinMatch?: boolean;
    attendanceOverride?: number;
    isCupMatch?: boolean;
    cupPrizeMoney?: number;
    activeMembers?: number;
    prestigeScore?: number;
    isPlayingContinental?: boolean;
    isPlayingCwc?: boolean;
    presidentSalaryExpenses?: number;
    activeEventEffects?: {
        weeklyWagesPct?: number;
        sponsorRevenuePct?: number;
        matchdayRevenuePct?: number;
    };
}

/**
 * Minimum safety reserve that must stay in club cash (`balance`) when injecting funds
 * from treasury into the authorized Transfer / Wage budget pool.
 */
export const computeBudgetSafetyReserve = (team: Team): number => {
    const scale = Math.max(0.20, getRegionalFinancialScale(team.leagueId));
    const committedWages = (team.squad || []).reduce((sum, p) => sum + (p.wage || 0), 0);
    return Math.max(Math.round(2_500_000 * scale), Math.round(committedWages * 16));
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

/**
 * Official fiscal, agent & solidarity deductions on outgoing transfers (15% - 22%).
 */
export const getTransferSaleTaxRate = (leagueId?: string, fee: number = 0): number => {
    const scale = getRegionalFinancialScale(leagueId);
    const megaThreshold = Math.round(25_000_000 * scale);
    let rate = isSouthAmericanClubLeague(leagueId) ? 0.16 : 0.15;
    if (fee >= megaThreshold) {
        rate += 0.04;
    } else if (fee >= megaThreshold * 0.5) {
        rate += 0.02;
    }
    if (!isSouthAmericanClubLeague(leagueId) && fee >= 40_000_000) {
        rate += 0.03;
    }
    return Math.min(0.22, Number(rate.toFixed(2)));
};

/**
 * Computes real club net worth: Cash Balance + Squad Valuation + Stadium/Facilities - Bank Debt.
 */
export const computeClubNetWorth = (params: {
    balance: number;
    team: Team;
    stadium: Stadium;
    activeLoans?: BankLoan[];
}): number => {
    const { balance, team, stadium, activeLoans = [] } = params;
    const scale = getRegionalFinancialScale(team.leagueId);
    const squadValue = (team.squad || []).reduce((sum, p) => sum + (p.value || 0), 0);
    const perSeatVal = isSouthAmericanClubLeague(team.leagueId) ? 350 : 750;
    const stadiumValue = Math.round((stadium?.capacity || 20_000) * perSeatVal + (stadium?.facilityLevel || 1) * 3_000_000 * scale);
    const totalDebt = activeLoans.reduce((sum, l) => sum + (l.remainingAmount || 0), 0);
    return Math.round(balance + squadValue + stadiumValue - totalDebt);
};

/**
 * Applies realistic dynasty wage inflation when a club accumulates mega-surpluses and trophies.
 */
export const applyDynastyWageInflation = (
    team: Team,
    balance: number,
    leagueId?: string
): { updatedTeam: Team; inflationPct: number } => {
    const scale = getRegionalFinancialScale(leagueId || team.leagueId);
    const surplusThreshold = 60_000_000 * scale;
    const trophiesCount = team.trophyCabinet?.length || 0;

    let inflationPct = 0;
    if (balance > surplusThreshold * 3) {
        inflationPct += 0.08;
    } else if (balance > surplusThreshold * 1.5) {
        inflationPct += 0.05;
    } else if (balance > surplusThreshold) {
        inflationPct += 0.025;
    }

    if (trophiesCount >= 6) {
        inflationPct += 0.05;
    } else if (trophiesCount >= 3) {
        inflationPct += 0.025;
    }

    inflationPct = Math.min(0.14, inflationPct);
    if (inflationPct <= 0 || !team.squad?.length) {
        return { updatedTeam: team, inflationPct: 0 };
    }

    const updatedSquad = team.squad.map(p => {
        // Star & core players demand higher share of dynasty wealth
        const starFactor = p.rating >= 80 ? 1.25 : p.rating >= 75 ? 1.0 : 0.65;
        const nextWage = Math.round((p.wage || 1000) * (1 + inflationPct * starFactor));
        return { ...p, wage: nextWage };
    });

    return {
        updatedTeam: { ...team, squad: updatedSquad },
        inflationPct,
    };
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

    const commFacilityLevel = team.facilities?.commercialComplex?.level ?? stadium?.facilityLevel ?? 1;
    const commercialBoostPct = getCommercialDirectorEffect(team.clubStaff?.commercialDirector, commFacilityLevel).revenueBoostPct;
    const commercialDirectorMult = 1 + (commercialBoostPct / 100);

    let sponsorshipRevenue = Math.round(sponsors.reduce((sum, s) => sum + s.weeklyIncome, 0) * commercialDirectorMult);
    if (eventFx?.sponsorRevenuePct) {
        sponsorshipRevenue = Math.max(0, Math.floor(sponsorshipRevenue * (1 + eventFx.sponsorRevenuePct)));
    }

    const continentalTitlesCount = (team.trophyCabinet || []).filter(t =>
        /libertadores|champions|sudamericana|europa|mundial|intercontinental/i.test(t.name)
    ).length;
    const tvRevenue = computeDynamicWeeklyTvRevenue({
        leagueId,
        tier: team.tier,
        leaguePosition,
        prestigeScore: matchContext?.prestigeScore,
        continentalTitlesCount,
        isPlayingContinental: matchContext?.isPlayingContinental,
        isPlayingCwc: matchContext?.isPlayingCwc,
    });
    const membershipRevenue = calculateMembershipRevenue(membership, membershipPolicy);
    const prizeMoneyRevenue = Math.max(0, Math.round(matchContext?.cupPrizeMoney || 0));
    const transferRevenue = transfersThisWeek.sold;

    const facilities = team.facilities;
    const commercialLevel = facilities?.commercialComplex?.level ?? (team.tier === 'Top' ? 5 : team.tier === 'Mid' ? 3 : 1);
    let merchandisingRevenue = computeCommercialComplexWeeklyRevenue({
        level: commercialLevel,
        team,
        activeMembers: matchContext?.activeMembers ?? membership?.activeMembers,
    });
    let merchandisingExpenses = 0;
    if (clubDirectives?.globalMarketing) {
        merchandisingExpenses = isSouthAm ? 8_000 : 25_000;
        const top5SquadAvg = team.squad.length > 0
            ? team.squad.slice().sort((a, b) => b.rating - a.rating).slice(0, 5).reduce((s, p) => s + p.rating, 0) / Math.min(5, team.squad.length)
            : 70;
        const starBoost = Math.max(1, (top5SquadAvg - 65) / 10);
        merchandisingRevenue += Math.floor((isSouthAm ? 20_000 : 75_000) * starBoost * styleMods.merchandisingMultiplier);
    }
    merchandisingRevenue = Math.round(merchandisingRevenue * commercialDirectorMult);

    let youthAcademyExpenses = 0;
    if (clubDirectives?.youthInvestment === 'medium') {
        youthAcademyExpenses = isSouthAm ? 6_000 : 22_000;
    } else if (clubDirectives?.youthInvestment === 'high') {
        youthAcademyExpenses = isSouthAm ? 18_000 : 65_000;
    }

    let winBonusExpenses = 0;
    if (matchContext?.didWinMatch) {
        if (clubDirectives?.winBonuses === 'high') {
            winBonusExpenses = Math.floor(40_000 * regionScale);
        } else if (clubDirectives?.winBonuses === 'normal') {
            winBonusExpenses = Math.floor(15_000 * regionScale);
        }
    }

    const loanExpenses = activeLoans.reduce((sum, l) => sum + (l.remainingWeeks > 0 ? l.weeklyPayment : 0), 0);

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
        if (team.clubStaff.commercialDirector) staffSalaries += team.clubStaff.commercialDirector.salary;
        if (team.clubStaff.globalScoutDirector) staffSalaries += team.clubStaff.globalScoutDirector.salary;
    }
    const scoutsSalaries = scouts.reduce((sum, sc) => sum + sc.salary, 0);
    const coachExpenses = (team.coach?.salary || 0) + staffSalaries + scoutsSalaries;
    const stadiumExpenses = stadium.maintenanceCost;
    const facilitiesExpenses = computeAllFacilitiesWeeklyMaintenance(team, stadium);
    const baseOps = team.tier === 'Top' ? 250000 : team.tier === 'Mid' ? 100000 : 40000;
    const opsScale = isSouthAm ? 0.28 : regionScale;
    const memberServiceCost = Math.round((membership?.activeMembers || 0) * (isSouthAm ? 0.09 : 0.15));
    const operationalExpenses = Math.floor((baseOps * opsScale + memberServiceCost) * styleMods.operationalCostMultiplier);
    const transferExpenses = transfersThisWeek.bought;
    const presidentSalaryExpenses = Math.max(0, Math.round(matchContext?.presidentSalaryExpenses || 0));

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
        facilitiesExpenses,
        operationalExpenses,
        transferExpenses,
        loanExpenses,
        youthAcademyExpenses,
        merchandisingExpenses,
        winBonusExpenses,
        presidentSalaryExpenses
    };
};

export const getNetWeeklyIncome = (breakdown: FinancialBreakdown): number => {
    const income = breakdown.matchdayRevenue + breakdown.sponsorshipRevenue +
        breakdown.tvRevenue + (breakdown.membershipRevenue || 0) + breakdown.prizeMoneyRevenue +
        breakdown.transferRevenue + (breakdown.merchandisingRevenue || 0);

    const expenses = breakdown.wageExpenses + breakdown.coachExpenses +
        breakdown.stadiumExpenses + (breakdown.facilitiesExpenses || 0) + breakdown.operationalExpenses +
        breakdown.transferExpenses +
        (breakdown.loanExpenses || 0) +
        (breakdown.youthAcademyExpenses || 0) +
        (breakdown.merchandisingExpenses || 0) +
        (breakdown.winBonusExpenses || 0) +
        (breakdown.presidentSalaryExpenses || 0);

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
    transferWindowOpen?: boolean;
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
        transferWindowOpen = true,
    } = params;

    const scale = getRegionalFinancialScale(leagueId);
    // Annualized Liquid Solvency Coverage: a debt-free club with large cash reserves can back
    // star wages using up to 18% of its net liquid treasury per year without violating FFP.
    const netLiquidCash = Math.max(0, balance - totalDebt);
    const annualizedCashCoverageWeekly = Math.floor((netLiquidCash * 0.18) / 52);
    const effectiveFfpRevenue = Math.max(1, weeklyRecurringRevenue + annualizedCashCoverageWeekly);
    const wageToRevenueRatio = Number((committedWages / effectiveFfpRevenue).toFixed(3));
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

    // Cash-backed solvency shield: if the club has enough debt-free cash reserves to cover 1+ full year
    // of the wage excess, enforce a transfer embargo and moderate board wear, but never express dismissal.
    const weeklyWageExcess = Math.max(0, committedWages - weeklyRecurringRevenue * FFP_WAGE_WARNING_RATIO);
    const hasCashSolvencyShield =
        wageBreach &&
        !deficitBreach &&
        balance > 0 &&
        (balance - totalDebt) >= Math.max(weeklyWageExcess * 52, 10_000_000 * scale);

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
        if (!hasCashSolvencyShield && (nextStreak >= 8 || (nextStreak >= 5 && severeDeficit))) {
            nextStage = 'ultimatum';
        } else if (nextStreak >= 4 || (nextStreak >= 2 && isSevere)) {
            nextStage = 'embargo';
        } else {
            nextStage = 'warning';
        }
    } else if (prevStage === 'ultimatum' || prevStage === 'embargo') {
        nextStage = hasCashSolvencyShield && prevStage === 'ultimatum' ? 'embargo' : prevStage;
    }

    if (hasCashSolvencyShield && nextStage === 'ultimatum') {
        nextStage = 'embargo';
    }

    const reasonParts: string[] = [];
    if (wageBreach) {
        reasonParts.push(`Masa salarial en ${Math.round(wageToRevenueRatio * 100)}% de ingresos (límite ${Math.round(FFP_WAGE_WARNING_RATIO * 100)}%)`);
    }
    if (hasCashSolvencyShield) {
        reasonParts.push('respaldada por liquidez en caja (embargo preventivo)');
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
        const windowFrozen = !transferWindowOpen && !severeDeficit;
        if (windowFrozen) {
            ultimatumWeeksLeft = prevUltimatumWeeks;
            boardConfidenceDelta = 0;
            reasonParts.push('Plazo congelado hasta apertura del mercado');
        } else {
            ultimatumWeeksLeft = advanceWeekStreak
                ? Math.max(0, prevUltimatumWeeks - (previousFfp?.status === 'ultimatum' ? 1 : 0))
                : prevUltimatumWeeks;

            if (advanceWeekStreak) {
                boardConfidenceDelta = ultimatumWeeksLeft === 0 ? -20 : -12;
            }
        }
    } else if (nextStage === 'embargo' && advanceWeekStreak) {
        boardConfidenceDelta = hasCashSolvencyShield ? -2 : -3;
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
    cups?: Record<string, CupCompetition | undefined>;
    prestigeScore?: number;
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
 * Checks whether a team is actively participating in a continental cup or Club World Cup.
 */
export function resolveInternationalCompetitionFlags(
    cups: Record<string, CupCompetition | undefined> | undefined,
    teamId: number
): { isPlayingContinental: boolean; isPlayingCwc: boolean } {
    if (!cups) return { isPlayingContinental: false, isPlayingCwc: false };
    const isTeamInCup = (cup?: CupCompetition): boolean => {
        if (!cup || cup.phase === 'finished') return false;
        if (cup.groups?.some(g => g.teams.includes(teamId))) return true;
        if (cup.swissTable?.some(r => r.teamId === teamId)) return true;
        if (cup.rounds?.some(r => r.fixtures?.some(f => f.homeTeamId === teamId || f.awayTeamId === teamId))) return true;
        return false;
    };
    const isPlayingCwc = isTeamInCup(cups.clubWorldCup);
    const isPlayingContinental =
        isTeamInCup(cups.championsLeague) ||
        isTeamInCup(cups.europaLeague) ||
        isTeamInCup(cups.conferenceLeague) ||
        isTeamInCup(cups.copaLibertadores) ||
        isTeamInCup(cups.copaSudamericana);
    return { isPlayingContinental, isPlayingCwc };
}

/**
 * Lightweight prestige estimate for financial settlement when seasonHistory is unavailable.
 */
export function estimateClubPrestigeForFinance(team: Team, leaguePosition: number, leagueSize: number): number {
    const ovr = team.squadPower?.overall || 70;
    const ovrScore = Math.max(0, Math.min(28, (ovr - 62) * 1.15));
    const tierBase = team.tier === 'Top' ? 40 : team.tier === 'Mid' ? 24 : 12;
    const titlesBonus = Math.min(22, (team.trophyCabinet?.length || 0) * 2.2);
    const standingBonus = leaguePosition <= 3 ? 6 : leaguePosition <= Math.ceil(Math.max(10, leagueSize) * 0.4) ? 3 : 0;
    return Math.max(15, Math.min(100, Math.round(tierBase + ovrScore + titlesBonus + standingBonus)));
}

/**
 * Single shared FFP snapshot evaluator used across gameFactory and reducers
 * so steady-state wage-to-revenue ratios and sanctions never drift.
 */
export const evaluateClubFfpSnapshot = (
    input: ClubFfpSnapshotInput,
    advanceWeekStreak: boolean = false,
    transferWindowOpen: boolean = true
): FfpEvaluationResult => {
    const { team, stadium, sponsors, leagueTables, cups, prestigeScore, scouts = [], playerProfile, membership, gameMode, finances } = input;
    const table = leagueTables[team.leagueId] || [];
    const playerPos = table.find(r => r.teamId === team.id)?.position || 10;
    const { isPlayingContinental, isPlayingCwc } = resolveInternationalCompetitionFlags(cups, team.id);
    const resolvedPrestige = typeof prestigeScore === 'number'
        ? prestigeScore
        : estimateClubPrestigeForFinance(team, playerPos, table.length || 20);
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
        {
            prestigeScore: resolvedPrestige,
            isPlayingContinental,
            isPlayingCwc,
            activeEventEffects: finances.activeEventEffects,
        }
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
        transferWindowOpen,
    });
};
