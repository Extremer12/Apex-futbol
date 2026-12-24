import { GameState, NewsItem } from '../../types';
import { formatDate, formatCurrency, normalizeMonetaryValue } from '../../utils';
import {
    MAX_STADIUM_FACILITY_LEVEL,
    MAX_CONCURRENT_COMPLEX_WORKS,
    CLUB_COMPLEX_META,
    CLUB_COMPLEX_PROP,
    PRESEASON_TOURS,
    countActiveComplexConstructions,
    getComplexPrestigeRequirement,
    computePreseasonTourPayout,
    computeStadiumEventPayout,
    computeBudgetSafetyReserve,
    generateSponsorMarket,
    evaluateStadiumExpansionPlan,
    getFacilityUpgradeBuildWeeks,
    getFacilityUpgradeCost,
    getStadiumProjectCost,
    resolveClubFacilities,
    getComplexUpgradeCost,
    getComplexUpgradeBuildWeeks,
    computeInitialWageBudget,
    evaluateFinancialHealth,
    getCreditLimit,
    calculateFinancialBreakdown,
    getNetWeeklyIncome,
    evaluateClubFfpSnapshot,
    appendLedgerEntry
} from '../../services/economy';
import { getLiveClubPrestigeScore } from '../../services/clubPrestigeEngine';
import { calculateFanApproval } from '../../services/political';
import { generateClubMembership, MEMBERSHIP_POLICY_META } from '../../services/membership';
import type { GameAction } from '../reducer';

export const SPONSOR_REFRESH_COOLDOWN_WEEKS = 4;

// Actions handled by this reducer
type EconomyAction = Extract<GameAction,
    | { type: 'ACCEPT_SPONSOR' }
    | { type: 'TERMINATE_SPONSOR' }
    | { type: 'TAKE_LOAN' }
    | { type: 'REPAY_LOAN' }
    | { type: 'SET_TICKET_POLICY' }
    | { type: 'SET_MEMBERSHIP_POLICY' }
    | { type: 'REALLOCATE_BUDGET' }
    | { type: 'SET_BUDGET_ALLOCATION' }
    | { type: 'UPDATE_CLUB_DIRECTIVES' }
    | { type: 'UPGRADE_FACILITY' }
    | { type: 'REMOVE_SPONSOR_OFFER' }
    | { type: 'REFRESH_SPONSOR_MARKET' }
    | { type: 'EXPAND_STADIUM' }
    | { type: 'UNLOCK_STADIUM_PROJECT' }
    | { type: 'UPGRADE_CLUB_COMPLEX' }
    | { type: 'RUN_PRESEASON_TOUR' }
    | { type: 'HOST_STADIUM_EVENT' }
    | { type: 'INJECT_CASH_TO_BUDGET' }
    | { type: 'UPDATE_FINANCES' }
    | { type: 'UPDATE_STADIUM' }
>;

export function handleEconomyAction(state: GameState, action: EconomyAction): GameState {
    switch (action.type) {
        case 'ACCEPT_SPONSOR': {
            const {
                sponsorId,
                negotiatedIncome,
                customSigningBonus,
                fanImpact,
                bonus,
                clauses,
                performanceCommitment
            } = action.payload;
            const sponsorOffer = state.availableSponsors.find(s => s.id === sponsorId);

            if (!sponsorOffer) return state;

            const finalWeeklyIncome = negotiatedIncome || sponsorOffer.weeklyIncome;
            const sponsor = {
                ...sponsorOffer,
                weeklyIncome: finalWeeklyIncome,
                duration: sponsorOffer.duration || 52,
                ...(bonus !== undefined ? { bonus } : {}),
                ...(clauses !== undefined ? { clauses } : {}),
                ...(performanceCommitment !== undefined ? { performanceCommitment } : {})
            };

            const signingBonus = customSigningBonus !== undefined 
                ? customSigningBonus 
                : (sponsorOffer.signingBonus ?? Math.floor(finalWeeklyIncome * 4));
            const newBalance = state.finances.balance + signingBonus;

            const sponsorTypeLabel = sponsor.type === 'shirt' 
                ? 'de camiseta principal' 
                : sponsor.type === 'stadium' 
                ? 'de naming del estadio' 
                : sponsor.type === 'training' 
                ? 'secundario / manga' 
                : 'de proveedor técnico';

            const newsItem: NewsItem = {
                id: `sponsor_${Date.now()}`,
                headline: 'Nuevo Acuerdo de Patrocinio',
                body: `${sponsor.name} ha firmado como patrocinador ${sponsorTypeLabel}. Ingreso: ${formatCurrency(sponsor.weeklyIncome)}/semana con un bono de firma de ${formatCurrency(signingBonus)}.`,
                date: formatDate(state.currentDate),
                type: 'institutional',
                sourceName: 'Comunicado Oficial'
            };

            // Impact on fan approval if specified
            const currentApproval = state.fanApproval || { rating: 60, trend: 'stable', factors: { results: 0, transfers: 0, finances: 0, promises: 0 } };
            const deltaApproval = fanImpact ?? (sponsor.fanApprovalImpact ?? 0);
            const updatedFanApproval = deltaApproval !== 0 ? {
                ...currentApproval,
                rating: Math.max(10, Math.min(100, currentApproval.rating + deltaApproval)),
                factors: {
                    ...currentApproval.factors,
                    finances: Math.max(-10, Math.min(10, currentApproval.factors.finances + (deltaApproval > 0 ? 2 : -2)))
                }
            } : currentApproval;

            // Check if already have sponsor of this type
            const existingSponsor = state.sponsors.find(s => s.type === sponsor.type);
            const newSponsors = existingSponsor
                ? state.sponsors.map(s => s.type === sponsor.type ? sponsor : s)
                : [...state.sponsors, sponsor];

            const newMarket = state.availableSponsors.filter(s => s.id !== sponsorId && s.type !== sponsor.type);

            const sponsorLedger = signingBonus > 0
                ? appendLedgerEntry(state.finances.ledger, {
                    id: `led_spon_${Date.now()}`,
                    week: state.currentWeek,
                    date: formatDate(state.currentDate),
                    category: 'sponsor',
                    label: `Bono firma sponsor: ${sponsor.name}`,
                    amount: signingBonus,
                    balanceAfter: newBalance
                })
                : state.finances.ledger;

            const sponsorFinancesBase = {
                ...state.finances,
                balance: newBalance,
                balanceHistory: [...state.finances.balanceHistory, newBalance],
                ledger: sponsorLedger
            };
            const nextFfp = evaluateClubFfpSnapshot({
                team: state.team,
                stadium: state.stadium,
                sponsors: newSponsors,
                leagueTables: state.leagueTables,
                cups: state.cups,
                scouts: state.scouts,
                playerProfile: state.playerProfile,
                membership: state.membership,
                gameMode: state.gameMode,
                finances: sponsorFinancesBase
            }, false).ffp;

            return {
                ...state,
                sponsors: newSponsors,
                availableSponsors: newMarket,
                fanApproval: updatedFanApproval,
                finances: {
                    ...sponsorFinancesBase,
                    ffp: nextFfp
                },
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'TERMINATE_SPONSOR': {
            const { sponsorId, indemnityCost } = action.payload;
            const targetSponsor = state.sponsors.find(s => s.id === sponsorId);
            if (!targetSponsor) return state;

            const newBalance = state.finances.balance - indemnityCost;
            const remainingSponsors = state.sponsors.filter(s => s.id !== sponsorId);

            const newsItem: NewsItem = {
                id: `terminate_sponsor_${Date.now()}`,
                headline: 'Rescisión Comercial Anticipada',
                body: `El club ha acordado la rescisión anticipada del contrato con ${targetSponsor.name} abonando una indemnización compensatoria de ${formatCurrency(indemnityCost)}. El espacio queda libre para nuevas ofertas.`,
                date: formatDate(state.currentDate),
                type: 'warning',
                sourceName: 'Comunicado Oficial'
            };

            return {
                ...state,
                sponsors: remainingSponsors,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    balanceHistory: [...state.finances.balanceHistory, newBalance],
                    ledger: appendLedgerEntry(state.finances.ledger, {
                        id: `led_term_spon_${Date.now()}`,
                        week: state.currentWeek,
                        date: formatDate(state.currentDate),
                        category: 'sponsor',
                        label: `Indemnización rescisión: ${targetSponsor.name}`,
                        amount: -indemnityCost,
                        balanceAfter: newBalance
                    })
                },
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'TAKE_LOAN': {
            const { loan } = action.payload;
            const currentLoans = state.finances.activeLoans || [];
            const lineId = loan.lineId || (loan.id.startsWith('loan_') ? (loan.id.split('__')[0] as typeof loan.lineId) : 'loan_micro');

            // One active loan per credit line to prevent infinite stacking
            if (currentLoans.some(l => (l.lineId || l.id.split('__')[0]) === lineId)) {
                return state;
            }

            // Validate total credit ceiling according to solvency grade
            const playerPos = (state.leagueTables[state.team.leagueId] || []).find(r => r.teamId === state.team.id)?.position || 10;
            const breakdown = calculateFinancialBreakdown(
                state.team, state.stadium, state.sponsors, playerPos,
                { bought: 0, sold: 0 }, false, state.team.leagueId,
                state.finances.ticketPolicy, currentLoans, state.finances.clubDirectives,
                state.scouts, state.playerProfile?.style, state.membership, state.finances.membershipPolicy
            );
            const health = evaluateFinancialHealth(state.finances, getNetWeeklyIncome(breakdown), 30, state.team.leagueId);
            const creditLimit = getCreditLimit(state.team, state.team.leagueId, health.grade);
            const currentDebt = currentLoans.reduce((sum, l) => sum + (l.remainingAmount || 0), 0);

            if (currentDebt + loan.remainingAmount > creditLimit) {
                return state;
            }

            const uniqueLoan = {
                ...loan,
                lineId,
                id: `${lineId}__${Date.now()}_${Math.random().toString(36).slice(2, 6)}`
            };
            const newBalance = state.finances.balance + uniqueLoan.principal;

            const newsItem: NewsItem = {
                id: `loan_taken_${Date.now()}`,
                headline: 'Línea de Crédito Otorgada',
                body: `La entidad bancaria ha aprobado el préstamo "${uniqueLoan.name}" por ${formatCurrency(uniqueLoan.principal)} (tasa ${(uniqueLoan.interestRate * 100).toFixed(1)}%). Cuota: ${formatCurrency(uniqueLoan.weeklyPayment)}/semana durante ${uniqueLoan.remainingWeeks} semanas.`,
                date: formatDate(state.currentDate),
                type: 'institutional',
                sourceName: 'Comunicado Oficial'
            };

            const loanFinancesBase = {
                ...state.finances,
                balance: newBalance,
                activeLoans: [...currentLoans, uniqueLoan],
                balanceHistory: [...state.finances.balanceHistory, newBalance],
                ledger: appendLedgerEntry(state.finances.ledger, {
                    id: `led_loan_${Date.now()}`,
                    week: state.currentWeek,
                    date: formatDate(state.currentDate),
                    category: 'loan',
                    label: `Desembolso crédito: ${uniqueLoan.name}`,
                    amount: uniqueLoan.principal,
                    balanceAfter: newBalance
                })
            };
            const nextLoanFfp = evaluateClubFfpSnapshot({
                team: state.team,
                stadium: state.stadium,
                sponsors: state.sponsors,
                leagueTables: state.leagueTables,
                cups: state.cups,
                scouts: state.scouts,
                playerProfile: state.playerProfile,
                membership: state.membership,
                gameMode: state.gameMode,
                finances: loanFinancesBase
            }, false).ffp;

            return {
                ...state,
                finances: {
                    ...loanFinancesBase,
                    ffp: nextLoanFfp
                },
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'REPAY_LOAN': {
            const { loanId } = action.payload;
            const currentLoans = state.finances.activeLoans || [];
            const targetLoan = currentLoans.find(l => l.id === loanId);
            if (!targetLoan) return state;

            if (state.finances.balance < targetLoan.remainingAmount) return state;

            const newBalance = state.finances.balance - targetLoan.remainingAmount;
            const updatedLoans = currentLoans.filter(l => l.id !== loanId);

            const newsItem: NewsItem = {
                id: `loan_repaid_${Date.now()}`,
                headline: 'Deuda Bancaria Cancelada',
                body: `El club ha amortizado anticipadamente la totalidad del préstamo "${targetLoan.name}" (${formatCurrency(targetLoan.remainingAmount)}). Se suprime la cuota semanal de amortización.`,
                date: formatDate(state.currentDate),
                type: 'achievement',
                sourceName: 'Comunicado Oficial'
            };

            const repayFinancesBase = {
                ...state.finances,
                balance: newBalance,
                activeLoans: updatedLoans,
                balanceHistory: [...state.finances.balanceHistory, newBalance],
                ledger: appendLedgerEntry(state.finances.ledger, {
                    id: `led_repay_${Date.now()}`,
                    week: state.currentWeek,
                    date: formatDate(state.currentDate),
                    category: 'loan',
                    label: `Liquidación préstamo: ${targetLoan.name}`,
                    amount: -targetLoan.remainingAmount,
                    balanceAfter: newBalance
                })
            };
            const nextRepayFfp = evaluateClubFfpSnapshot({
                team: state.team,
                stadium: state.stadium,
                sponsors: state.sponsors,
                leagueTables: state.leagueTables,
                cups: state.cups,
                scouts: state.scouts,
                playerProfile: state.playerProfile,
                membership: state.membership,
                gameMode: state.gameMode,
                finances: repayFinancesBase
            }, false).ffp;

            return {
                ...state,
                finances: {
                    ...repayFinancesBase,
                    ffp: nextRepayFfp
                },
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'SET_TICKET_POLICY': {
            const nextState: GameState = {
                ...state,
                finances: {
                    ...state.finances,
                    ticketPolicy: action.payload.policy
                }
            };
            return {
                ...nextState,
                fanApproval: calculateFanApproval(nextState)
            };
        }

        case 'SET_MEMBERSHIP_POLICY': {
            const policy = action.payload.policy;
            const meta = MEMBERSHIP_POLICY_META[policy];
            const nextState: GameState = {
                ...state,
                finances: {
                    ...state.finances,
                    membershipPolicy: policy
                },
                newsFeed: [{
                    id: `membership_policy_${Date.now()}`,
                    headline: `Nueva Política Societaria: ${meta.label}`,
                    body: `La Comisión Directiva ha fijado la nueva escala de cuota social (${meta.label}): ${meta.shortDesc}.`,
                    date: formatDate(state.currentDate),
                    type: 'institutional' as const,
                    sourceName: 'Comunicado Oficial'
                }, ...state.newsFeed].slice(0, 25)
            };
            return {
                ...nextState,
                fanApproval: calculateFanApproval(nextState)
            };
        }

        case 'REALLOCATE_BUDGET': {
            // Honest zero-sum conversion between Transfer Budget and Weekly Wage Budget (never mints free cash into balance)
            const { amount, direction } = action.payload;
            if (amount <= 0) return state;

            const committedWages = state.team.squad.reduce((sum, p) => sum + (p.wage || 0), 0);
            const currentTransferBudget = normalizeMonetaryValue(state.finances.transferBudget, 0);
            const currentWageBudget = state.finances.wageBudget ?? computeInitialWageBudget(state.team, state.team.leagueId);
            const totalPool = currentTransferBudget + (currentWageBudget * 52);

            if (direction === 'to_transfers') {
                const freeWageRoom = Math.max(0, currentWageBudget - committedWages);
                const weeklyShift = Math.min(freeWageRoom, Math.floor(amount / 52));
                if (weeklyShift <= 0) return state;
                const nextWageBudget = currentWageBudget - weeklyShift;
                const nextTransferBudget = Math.max(0, Math.round(totalPool - (nextWageBudget * 52)));
                return {
                    ...state,
                    finances: {
                        ...state.finances,
                        transferBudget: nextTransferBudget,
                        wageBudget: nextWageBudget
                    }
                };
            } else {
                const shiftAmount = Math.min(amount, currentTransferBudget);
                if (shiftAmount <= 0) return state;
                const nextTransferBudget = currentTransferBudget - shiftAmount;
                const nextWageBudget = Math.floor((totalPool - nextTransferBudget) / 52);
                return {
                    ...state,
                    finances: {
                        ...state.finances,
                        transferBudget: nextTransferBudget,
                        wageBudget: nextWageBudget
                    }
                };
            }
        }

        case 'SET_BUDGET_ALLOCATION': {
            const committedWages = state.team.squad.reduce((sum, p) => sum + (p.wage || 0), 0);
            const currentTransferBudget = normalizeMonetaryValue(state.finances.transferBudget, 0);
            const currentWageBudget = state.finances.wageBudget ?? computeInitialWageBudget(state.team, state.team.leagueId);
            const totalPool = Math.max(committedWages * 52, currentTransferBudget + (currentWageBudget * 52));

            const maxWageCap = Math.floor(totalPool / 52);
            const clampedWageBudget = Math.max(
                committedWages,
                Math.min(maxWageCap, Math.round(action.payload.wageBudget))
            );
            const nextTransferBudget = Math.max(0, Math.round(totalPool - (clampedWageBudget * 52)));

            return {
                ...state,
                finances: {
                    ...state.finances,
                    transferBudget: nextTransferBudget,
                    wageBudget: clampedWageBudget
                }
            };
        }

        case 'UPDATE_CLUB_DIRECTIVES': {
            const currentDirectives = state.finances.clubDirectives || {
                youthInvestment: 'low',
                globalMarketing: false,
                winBonuses: 'none'
            };

            return {
                ...state,
                finances: {
                    ...state.finances,
                    clubDirectives: {
                        ...currentDirectives,
                        ...action.payload
                    }
                }
            };
        }

        case 'UPGRADE_FACILITY': {
            if (state.stadium.facilityLevel >= MAX_STADIUM_FACILITY_LEVEL) return state;
            if ((state.stadium.facilityConstructionWeeks || 0) > 0) return state;
            const nextLevel = state.stadium.facilityLevel + 1;
            const currentFacilities = resolveClubFacilities(state.team, state.stadium);
            if (state.gameMode !== 'FREE') {
                if (countActiveComplexConstructions(state.stadium, currentFacilities) >= MAX_CONCURRENT_COMPLEX_WORKS) {
                    return state;
                }
                const requiredPrestige = getComplexPrestigeRequirement(nextLevel);
                if (requiredPrestige > 0) {
                    const livePrestige = getLiveClubPrestigeScore({
                        team: state.team,
                        seasonHistory: state.seasonHistory,
                        leagueTables: state.leagueTables,
                    });
                    if (livePrestige < requiredPrestige) return state;
                }
            }
            const cost = getFacilityUpgradeCost(nextLevel, state.team.tier, state.team.leagueId);
            if (state.finances.balance < cost) return state;

            const newBalance = state.finances.balance - cost;
            const buildWeeks = getFacilityUpgradeBuildWeeks(nextLevel);

            const newsItem: NewsItem = {
                id: `stadium_facility_${Date.now()}`,
                headline: `Modernización de Estadio a Nivel ${nextLevel}`,
                body: `Comenzaron las obras de infraestructura, accesos y hospitalidad VIP en ${state.stadium.name} hacia el Nivel ${nextLevel}/${MAX_STADIUM_FACILITY_LEVEL}. Finalización estimada en ${buildWeeks} semanas.`,
                date: formatDate(state.currentDate),
                type: 'institutional',
                sourceName: 'Comunicado Oficial'
            };

            return {
                ...state,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    balanceHistory: [...state.finances.balanceHistory, newBalance],
                    ledger: appendLedgerEntry(state.finances.ledger, {
                        id: `led_vip_${Date.now()}`,
                        week: state.currentWeek,
                        date: formatDate(state.currentDate),
                        category: 'stadium',
                        label: `Modernización Estadio Nivel ${nextLevel}/${MAX_STADIUM_FACILITY_LEVEL}`,
                        amount: -cost,
                        balanceAfter: newBalance
                    })
                },
                stadium: {
                    ...state.stadium,
                    facilityConstructionWeeks: buildWeeks,
                    facilityTotalWeeks: buildWeeks,
                    pendingFacilityLevel: nextLevel
                },
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'REMOVE_SPONSOR_OFFER': {
            const { sponsorId } = action.payload;
            return {
                ...state,
                availableSponsors: state.availableSponsors.filter(s => s.id !== sponsorId)
            };
        }

        case 'REFRESH_SPONSOR_MARKET': {
            if (
                state.lastSponsorMarketRefreshWeek !== undefined &&
                state.currentWeek >= state.lastSponsorMarketRefreshWeek &&
                (state.currentWeek - state.lastSponsorMarketRefreshWeek) < SPONSOR_REFRESH_COOLDOWN_WEEKS
            ) {
                return state;
            }
            const prestigeScore = getLiveClubPrestigeScore({
                team: state.team,
                seasonHistory: state.seasonHistory,
                leagueTables: state.leagueTables,
            });
            const freshSponsors = generateSponsorMarket(state.team.tier, state.team.leagueId, prestigeScore);
            return {
                ...state,
                availableSponsors: freshSponsors,
                lastSponsorMarketRefreshWeek: state.currentWeek
            };
        }

        case 'UNLOCK_STADIUM_PROJECT': {
            const { project } = action.payload;
            if (project === 'land_acquisition' && state.stadium.landAcquired) return state;
            if (project === 'coliseum_project' && state.stadium.coliseumProjectApproved) return state;

            const projectCost = getStadiumProjectCost(project, state.team.leagueId);
            if (state.finances.balance < projectCost) return state;

            const newBalance = state.finances.balance - projectCost;
            const projectLabel = project === 'land_acquisition'
                ? 'Adquisición de Terrenos y Permiso Urbano'
                : 'Proyecto Nuevo Coliseo / Remodelación Integral';

            return {
                ...state,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    balanceHistory: [...state.finances.balanceHistory, newBalance],
                    ledger: appendLedgerEntry(state.finances.ledger, {
                        id: `led_proj_${Date.now()}`,
                        week: state.currentWeek,
                        date: formatDate(state.currentDate),
                        category: 'stadium',
                        label: projectLabel,
                        amount: -projectCost,
                        balanceAfter: newBalance
                    })
                },
                stadium: {
                    ...state.stadium,
                    landAcquired: project === 'land_acquisition' ? true : state.stadium.landAcquired,
                    coliseumProjectApproved: project === 'coliseum_project' ? true : state.stadium.coliseumProjectApproved,
                },
                newsFeed: [{
                    id: `stadium_project_${Date.now()}`,
                    headline: `${projectLabel} Aprobado`,
                    body: `La Comisión Directiva aprobó la inversión de ${formatCurrency(projectCost)} para habilitar el siguiente tramo estructural de ${state.stadium.name}.`,
                    date: formatDate(state.currentDate),
                    type: 'institutional' as const,
                    sourceName: 'Comunicado Oficial'
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'EXPAND_STADIUM': {
            if ((state.stadium.constructionWeeksRemaining || 0) > 0) return state;
            const activeMembers = (state.membership || generateClubMembership(state.team, state.stadium)).activeMembers;
            const prestigeScore = getLiveClubPrestigeScore({
                team: state.team,
                seasonHistory: state.seasonHistory,
                leagueTables: state.leagueTables,
            });
            const plan = evaluateStadiumExpansionPlan({
                stadium: state.stadium,
                team: state.team,
                activeMembers,
                prestigeScore,
            });
            if (plan.isMaxReached || !plan.canStart || plan.nextCapacity <= state.stadium.capacity) return state;
            if (state.finances.balance < plan.cost) return state;

            const newBalance = state.finances.balance - plan.cost;

            return {
                ...state,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    balanceHistory: [...state.finances.balanceHistory, newBalance],
                    ledger: appendLedgerEntry(state.finances.ledger, {
                        id: `led_exp_${Date.now()}`,
                        week: state.currentWeek,
                        date: formatDate(state.currentDate),
                        category: 'stadium',
                        label: `${plan.trancheName} (${plan.nextCapacity.toLocaleString()} esp.)`,
                        amount: -plan.cost,
                        balanceAfter: newBalance
                    })
                },
                stadium: {
                    ...state.stadium,
                    constructionWeeksRemaining: plan.buildWeeks,
                    constructionTotalWeeks: plan.buildWeeks,
                    pendingExpansionCapacity: plan.nextCapacity
                },
                newsFeed: [{
                    id: `stadium_expansion_${Date.now()}`,
                    headline: 'Obras de Ampliación Iniciadas',
                    body: `Arrancó ${plan.trancheName} en ${state.stadium.name} hacia ${plan.nextCapacity.toLocaleString()} espectadores (${plan.buildWeeks} semanas de obra).`,
                    date: formatDate(state.currentDate),
                    type: 'institutional' as const,
                    sourceName: 'Comunicado Oficial'
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'UPGRADE_CLUB_COMPLEX': {
            const { complex } = action.payload;
            const facilities = resolveClubFacilities(state.team, state.stadium);
            const propKey = CLUB_COMPLEX_PROP[complex];
            const slot = facilities[propKey];
            if (slot.level >= MAX_STADIUM_FACILITY_LEVEL) return state;
            if ((slot.constructionWeeksRemaining || 0) > 0) return state;

            const nextLevel = slot.level + 1;
            if (state.gameMode !== 'FREE') {
                if (countActiveComplexConstructions(state.stadium, facilities) >= MAX_CONCURRENT_COMPLEX_WORKS) {
                    return state;
                }
                const requiredPrestige = getComplexPrestigeRequirement(nextLevel);
                if (requiredPrestige > 0) {
                    const livePrestige = getLiveClubPrestigeScore({
                        team: state.team,
                        seasonHistory: state.seasonHistory,
                        leagueTables: state.leagueTables,
                    });
                    if (livePrestige < requiredPrestige) return state;
                }
            }
            const cost = getComplexUpgradeCost(complex, nextLevel, state.team.tier, state.team.leagueId);
            if (state.finances.balance < cost) return state;

            const buildWeeks = getComplexUpgradeBuildWeeks(nextLevel);
            const newBalance = state.finances.balance - cost;
            const meta = CLUB_COMPLEX_META[complex];

            const nextFacilities = {
                ...facilities,
                [propKey]: {
                    ...slot,
                    constructionWeeksRemaining: buildWeeks,
                    constructionTotalWeeks: buildWeeks,
                    pendingLevel: nextLevel,
                },
            };
            const nextTeam = { ...state.team, facilities: nextFacilities };

            return {
                ...state,
                team: nextTeam,
                allTeams: state.allTeams.map(t => t.id === nextTeam.id ? nextTeam : t),
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    balanceHistory: [...state.finances.balanceHistory, newBalance],
                    ledger: appendLedgerEntry(state.finances.ledger, {
                        id: `led_complex_${complex}_${Date.now()}`,
                        week: state.currentWeek,
                        date: formatDate(state.currentDate),
                        category: 'stadium',
                        label: `${meta.title} Nivel ${nextLevel}/${MAX_STADIUM_FACILITY_LEVEL}`,
                        amount: -cost,
                        balanceAfter: newBalance
                    })
                },
                newsFeed: [{
                    id: `complex_start_${complex}_${Date.now()}`,
                    headline: `Obras en ${meta.title} (Nivel ${nextLevel})`,
                    body: `Comenzó la modernización de ${meta.title} hacia el Nivel ${nextLevel}/${MAX_STADIUM_FACILITY_LEVEL}. Finalización estimada en ${buildWeeks} semanas.`,
                    date: formatDate(state.currentDate),
                    type: 'institutional' as const,
                    sourceName: 'Comunicado Oficial'
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'RUN_PRESEASON_TOUR': {
            const { tour } = action.payload;
            if (state.finances.preseasonTourSeason === state.season) return state;
            const opt = PRESEASON_TOURS.find(t => t.key === tour);
            if (!opt) return state;

            const prestigeScore = getLiveClubPrestigeScore({
                team: state.team,
                seasonHistory: state.seasonHistory,
                leagueTables: state.leagueTables,
            });
            if (prestigeScore < opt.minPrestige) return state;

            const payout = computePreseasonTourPayout(tour, state.team.leagueId, prestigeScore);
            const newBalance = state.finances.balance + payout;

            return {
                ...state,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    preseasonTourSeason: state.season,
                    preseasonTourKey: tour,
                    balanceHistory: [...state.finances.balanceHistory, newBalance],
                    ledger: appendLedgerEntry(state.finances.ledger, {
                        id: `led_tour_${Date.now()}`,
                        week: state.currentWeek,
                        date: formatDate(state.currentDate),
                        category: 'sponsor',
                        label: `${opt.title} (${opt.region})`,
                        amount: payout,
                        balanceAfter: newBalance
                    })
                },
                newsFeed: [{
                    id: `tour_${state.season}_${Date.now()}`,
                    headline: `${opt.title} Confirmada`,
                    body: `${state.team.name} acordó su gira internacional (${opt.region}) con un ingreso neto garantizado de ${formatCurrency(payout)}.`,
                    date: formatDate(state.currentDate),
                    type: 'achievement' as const,
                    sourceName: 'Comercialización'
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'HOST_STADIUM_EVENT': {
            if (state.stadium.facilityLevel < 6) return state;
            if (state.finances.stadiumEventSeason === state.season) return state;

            const prestigeScore = getLiveClubPrestigeScore({
                team: state.team,
                seasonHistory: state.seasonHistory,
                leagueTables: state.leagueTables,
            });
            const payout = computeStadiumEventPayout(state.stadium, state.team.leagueId, prestigeScore);
            const newBalance = state.finances.balance + payout;

            return {
                ...state,
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    stadiumEventSeason: state.season,
                    balanceHistory: [...state.finances.balanceHistory, newBalance],
                    ledger: appendLedgerEntry(state.finances.ledger, {
                        id: `led_event_${Date.now()}`,
                        week: state.currentWeek,
                        date: formatDate(state.currentDate),
                        category: 'stadium',
                        label: `Eventos no deportivos en ${state.stadium.name}`,
                        amount: payout,
                        balanceAfter: newBalance
                    })
                },
                newsFeed: [{
                    id: `stadium_event_${state.season}_${Date.now()}`,
                    headline: 'Explotación Comercial del Estadio',
                    body: `La agenda de conciertos y eventos internacionales en ${state.stadium.name} dejó ${formatCurrency(payout)} netos en tesorería.`,
                    date: formatDate(state.currentDate),
                    type: 'achievement' as const,
                    sourceName: 'Infraestructura'
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'INJECT_CASH_TO_BUDGET': {
            const { amount, target } = action.payload;
            if (amount <= 0) return state;
            const safetyReserve = computeBudgetSafetyReserve(state.team);
            const maxInjectable = Math.max(0, state.finances.balance - safetyReserve);
            const currentTransfer = normalizeMonetaryValue(state.finances.transferBudget, 0);
            const currentWage = state.finances.wageBudget ?? computeInitialWageBudget(state.team, state.team.leagueId);
            const committedWages = state.team.squad.reduce((sum, p) => sum + (p.wage || 0), 0);

            // Prevent total authorized pool from exceeding net cash above safety reserve
            const currentPool = currentTransfer + Math.max(0, (currentWage - committedWages) * 52);
            const headroom = Math.max(0, maxInjectable - currentPool);
            const actualInject = Math.min(amount, headroom);
            if (actualInject <= 0) return state;

            const nextTransferBudget = target === 'transfers' ? currentTransfer + actualInject : currentTransfer;
            const nextWageBudget = target === 'wages' ? currentWage + Math.floor(actualInject / 52) : currentWage;

            return {
                ...state,
                finances: {
                    ...state.finances,
                    transferBudget: nextTransferBudget,
                    wageBudget: nextWageBudget,
                },
                newsFeed: [{
                    id: `budget_inject_${Date.now()}`,
                    headline: 'Ampliación Presupuestaria Aprobada',
                    body: `La Junta liberó ${formatCurrency(actualInject)} desde reservas de tesorería hacia el ${target === 'transfers' ? 'presupuesto de fichajes' : 'fondo salarial semanal'} (reserva mínima protegida: ${formatCurrency(safetyReserve)}).`,
                    date: formatDate(state.currentDate),
                    type: 'institutional' as const,
                    sourceName: 'Tesorería del Club'
                }, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'UPDATE_FINANCES':
            return { ...state, finances: { ...state.finances, ...action.payload } };

        case 'UPDATE_STADIUM':
            return { ...state, stadium: action.payload };

        default:
            return state;
    }
}
