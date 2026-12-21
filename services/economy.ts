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
    computeStadiumMaintenance,
    computeInitialStadiumFacilityLevel,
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
} from './economy/sponsorsAndStadium';

export {
    FFP_WAGE_WARNING_RATIO,
    FFP_WAGE_SEVERE_RATIO,
    MAX_LEDGER_ENTRIES,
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
} from './economy/bankingAndFfp';
export type {
    FinancialMatchContext,
    FinancialHealthEvaluation,
    FfpEvaluationResult,
    ClubFfpSnapshotInput,
} from './economy/bankingAndFfp';
