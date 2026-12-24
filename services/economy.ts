import type { FinancialBreakdown } from '../types';

export type { FinancialBreakdown };

export {
    SOUTH_AMERICAN_LEAGUES,
    NORTH_AMERICAN_LEAGUES,
    EUROPE_SECONDARY_FIRST_DIVS,
    isSouthAmericanClubLeague,
    isNorthAmericanClubLeague,
    isCalendarYearSeasonLeague,
    getRegionalFinancialScale,
    getRegionalWageScale,
    computeInitialWageBudget,
    getBaseWeeklyIncome,
    computeDynamicWeeklyTvRevenue,
    calculatePrizeMoney,
} from './economy/regionalEconomy';

export {
    calculateIntrinsicPlayerValue,
    getLeagueMarketValueScale,
} from './marketValuation';
export type { IntrinsicValueContext } from './marketValuation';

export {
    BRAND_CATALOG,
    MAX_STADIUM_FACILITY_LEVEL,
    MAX_WORLD_STADIUM_CAPACITY,
    MAX_CONCURRENT_COMPLEX_WORKS,
    CLUB_COMPLEX_PROP,
    CLUB_COMPLEX_META,
    PRESEASON_TOURS,
    getEliteInfrastructureScale,
    getComplexPrestigeRequirement,
    countActiveComplexConstructions,
    computePreseasonTourPayout,
    computeStadiumEventPayout,
    computeStadiumMaintenance,
    computeInitialStadiumFacilityLevel,
    computeInitialClubFacilities,
    resolveClubFacilities,
    getComplexUpgradeCost,
    getComplexUpgradeBuildWeeks,
    computeComplexWeeklyMaintenance,
    computeAllFacilitiesWeeklyMaintenance,
    computeCommercialComplexWeeklyRevenue,
    getStadiumProjectCost,
    evaluateStadiumExpansionPlan,
    generateStadium,
    evaluateSponsorshipClauses,
    generateSponsor,
    generateSponsorMarket,
    calculateMatchdayRevenue,
    getFacilityUpgradeBuildWeeks,
    getFacilityUpgradeCost,
    getStadiumExpansionCost,
    getMaxStadiumCapacity,
    getNextStadiumExpansionCapacity,
    getDirectiveCosts,
} from './economy/sponsorsAndStadium';
export type {
    BrandDefinition,
    SponsorshipClauseSettlement,
    StadiumExpansionRequirement,
    StadiumExpansionPlan,
    ClubFacilityKey,
    PreseasonTourOption,
} from './economy/sponsorsAndStadium';

export {
    FFP_WAGE_WARNING_RATIO,
    FFP_WAGE_SEVERE_RATIO,
    MAX_LEDGER_ENTRIES,
    computeBudgetSafetyReserve,
    getTransferRetentionRate,
    getTransferSaleTaxRate,
    computeClubNetWorth,
    applyDynastyWageInflation,
    getCreditLimit,
    calculateFinancialBreakdown,
    getNetWeeklyIncome,
    getAvailableLoans,
    evaluateFinancialHealth,
    computeSteadyWeeklyRevenue,
    evaluateFinancialFairPlay,
    appendLedgerEntry,
    evaluateClubFfpSnapshot,
    resolveInternationalCompetitionFlags,
    estimateClubPrestigeForFinance,
} from './economy/bankingAndFfp';
export type {
    FinancialMatchContext,
    FinancialHealthEvaluation,
    FfpEvaluationResult,
    ClubFfpSnapshotInput,
} from './economy/bankingAndFfp';
