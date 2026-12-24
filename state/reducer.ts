import { GameState, Team, PlayerProfile, NewsItem, Player, Match, LeagueTableRow, Offer, LeagueId, CupCompetition, FanApproval, Stadium, Scout, CinematicEvent, CoachReport, ElectoralPromise, WorldTransferRecord, PresidentialContract, PresidentialSalaryRegime } from '../types';
import type { ElectionResponse } from '../services/gameLogic';

// Sub-reducers
import { handleGameLifecycleAction } from './reducers/gameLifecycleReducer';
import { handleTransferAction } from './reducers/transferReducer';
import { handleStaffAction } from './reducers/staffReducer';
import { handleEconomyAction } from './reducers/economyReducer';
import { handlePoliticalAction } from './reducers/politicalReducer';
import { handleSquadAction } from './reducers/squadReducer';
import { handleUIAction } from './reducers/uiReducer';

// Define all possible action types
export type GameAction =
    | { type: 'INITIALIZE_GAME'; payload: { team: Team; playerProfile: PlayerProfile; initialPromises?: ElectoralPromise[]; electionOutcome?: ElectionResponse } }
    | { type: 'LOAD_GAME'; payload: GameState }
    | { type: 'RESET_GAME' }
    | { type: 'ADVANCE_WEEK_SUCCESS'; payload: { newsItems: NewsItem[]; newSchedule: Match[]; newLeagueTables: Record<LeagueId, LeagueTableRow[]>; newAllTeams: Team[]; newConfidence: number; newOffers: Offer[]; newCups?: GameState['cups']; coachReport?: CoachReport; newScoutedPlayerIds?: Record<number, number>; cinematicEvents?: CinematicEvent[]; playerMatchAttendance?: number; cupPrizeMoney?: number; cupPrizeNotes?: string[]; aiTransfers?: WorldTransferRecord[] } }
    | { type: 'PROMOTE_YOUTH'; payload: number }
    | { type: 'ADD_YOUTH_PLAYER'; payload: Player }
    | { type: 'START_NEW_SEASON' }
    | { type: 'APPLY_NEW_SEASON_STATE'; payload: GameState }
    | { type: 'POP_CINEMATIC' }
    | { type: 'PUSH_CINEMATIC'; payload: CinematicEvent }
    | { type: 'TRIGGER_ELECTION' }
    | { type: 'ELECTION_RESULT'; payload: { won: boolean; newApproval: number; newPromises?: ElectoralPromise[]; newContract?: PresidentialContract; personalWealthCost?: number } }
    | { type: 'INJECT_PERSONAL_RESCUE'; payload: { amount: number } }
    | { type: 'UPDATE_FAN_APPROVAL'; payload: { delta: number; reason: string } }
    | { type: 'ADD_NEWS'; payload: NewsItem }
    | { type: 'ADD_OFFER'; payload: Offer }
    | { type: 'ACCEPT_OFFER'; payload: { offerId: string } }
    | { type: 'REJECT_OFFER'; payload: { offerId: string } }
    | { type: 'COUNTER_OFFER'; payload: { offerId: string; counterAmount: number } }
    | { type: 'UPDATE_OFFER'; payload: Offer }
    | { type: 'SIGN_PLAYER'; payload: { player: Player; fee: number; wage?: number; contractYears?: number; role?: import('../types').SquadRole; signingBonus?: number; forceReserve?: boolean; agentFee?: number; releaseClause?: number; sellOnPct?: number } }
    | { type: 'LOAN_IN_PLAYER'; payload: { player: Player; loanFee: number; wageSharePct: number; optionToBuyFee?: number; forceReserve?: boolean } }
    | { type: 'LOAN_OUT_PLAYER'; payload: { playerId: number; targetTeamId: number; loanFee: number; wageSharePct: number; optionToBuyFee?: number } }
    | { type: 'EXERCISE_LOAN_OPTION'; payload: { playerId: number } }
    | { type: 'PROMOTE_PLAYER'; payload: Player }
    | { type: 'DEMOTE_TO_RESERVE'; payload: number }
    | { type: 'RELEASE_RESERVE_PLAYER'; payload: number }
    | { type: 'TOGGLE_TRANSFER_LIST'; payload: Player }
    | { type: 'TOGGLE_UNTOUCHABLE'; payload: Player }
    | { type: 'OFFER_PLAYER_TO_CLUBS'; payload: { playerId: number } }
    | { type: 'REJECT_PLAYER_OFFERS'; payload: { playerId: number } }
    | { type: 'CLEAR_LOW_OFFERS' }
    | { type: 'REJECT_SPONTANEOUS_OFFERS' }
    | { type: 'RECORD_NEGOTIATION_LOCKOUT'; payload: { playerId: number; weeks?: number } }
    | { type: 'SET_VIEWING_PLAYER'; payload: Player | null }
    | { type: 'SET_CUSTOM_LINEUP'; payload: { formation: string; starterIds: number[]; benchIds?: number[]; autoRotateTired?: boolean } }
    | { type: 'RENEW_PLAYER_CONTRACT'; payload: { playerId: number; contractYearsBonus: number; wageMultiplier?: number; newWage?: number; role?: import('../types').SquadRole; renewalBonus?: number; agentFee?: number; releaseClause?: number } }
    | { type: 'TALK_TO_PLAYER'; payload: { playerId: number } }
    | { type: 'RESPOND_COACH_REQUEST'; payload: { requestId: string; decision: 'PROMISE' | 'DELEGATE' } }
    | { type: 'AWARD_TEAM_BONUS'; payload: { bonusPerPlayer: number } }
    | { type: 'HIRE_COACH'; payload: { coachId: string } }
    | { type: 'FIRE_COACH' }
    | { type: 'RENEW_COACH'; payload: { years: number } }
    | { type: 'HIRE_STAFF'; payload: { staffId: string } }
    | { type: 'FIRE_STAFF'; payload: { role: import('../types').StaffRole } }
    | { type: 'RENEW_STAFF'; payload: { role: import('../types').StaffRole; years: number } }
    | { type: 'HIRE_SCOUT'; payload: Scout }
    | { type: 'FIRE_SCOUT'; payload: { scoutId: string } }
    | { type: 'REFRESH_STAFF_MARKET' }
    | { type: 'SCOUT_PLAYER'; payload: { playerId: number } }
    | { type: 'SET_SCOUT_MISSION'; payload: { scoutId: string; mission: import('../types').ScoutMissionType; targetPosition?: 'POR' | 'DEF' | 'CEN' | 'DEL' } }
    | { type: 'SET_ACADEMY_FOCUS'; payload: { focus: import('../types').AcademyFocus } }
    | { type: 'RELEASE_YOUTH_PLAYER'; payload: { playerId: number } }
    | { type: 'SET_TRAINING_REGIME'; payload: { regime: import('../types').TrainingRegime } }
    | { type: 'APPLY_MEDICAL_TREATMENT'; payload: { playerId: number } }
    | { type: 'INFILTRATE_PLAYER'; payload: { playerId: number } }
    | { type: 'ACCEPT_SPONSOR'; payload: { sponsorId: string; negotiatedIncome?: number; customSigningBonus?: number; fanImpact?: number; bonus?: import('../types').Sponsor['bonus']; clauses?: string[]; performanceCommitment?: boolean } }
    | { type: 'TERMINATE_SPONSOR'; payload: { sponsorId: string; indemnityCost: number } }
    | { type: 'TAKE_LOAN'; payload: { loan: import('../types').BankLoan } }
    | { type: 'REPAY_LOAN'; payload: { loanId: string } }
    | { type: 'SET_TICKET_POLICY'; payload: { policy: import('../types').TicketPolicy } }
    | { type: 'SET_MEMBERSHIP_POLICY'; payload: { policy: import('../types').MembershipPolicy } }
    | { type: 'REALLOCATE_BUDGET'; payload: { amount: number; direction: 'to_transfers' | 'to_balance' } }
    | { type: 'SET_BUDGET_ALLOCATION'; payload: { transferBudget: number; wageBudget: number } }
    | { type: 'UPDATE_CLUB_DIRECTIVES'; payload: Partial<import('../types').ClubDirectives> }
    | { type: 'UPGRADE_FACILITY'; payload: { cost: number } }
    | { type: 'REMOVE_SPONSOR_OFFER'; payload: { sponsorId: string } }
    | { type: 'REFRESH_SPONSOR_MARKET' }
    | { type: 'EXPAND_STADIUM' }
    | { type: 'UNLOCK_STADIUM_PROJECT'; payload: { project: 'land_acquisition' | 'coliseum_project' } }
    | { type: 'UPGRADE_CLUB_COMPLEX'; payload: { complex: import('../services/economy').ClubFacilityKey } }
    | { type: 'RUN_PRESEASON_TOUR'; payload: { tour: import('../types').PreseasonTourKey } }
    | { type: 'HOST_STADIUM_EVENT' }
    | { type: 'INJECT_CASH_TO_BUDGET'; payload: { amount: number; target: 'transfers' | 'wages' } }
    | { type: 'SET_FAN_APPROVAL'; payload: FanApproval }
    | { type: 'UPDATE_FINANCES'; payload: GameState['finances'] }
    | { type: 'UPDATE_TEAM'; payload: Team }
    | { type: 'UPDATE_BOARD_CONFIDENCE'; payload: number }
    | { type: 'UPDATE_STADIUM'; payload: Stadium }
    | { type: 'SCOUT_PLAYER'; payload: { playerId: number } }
    | { type: 'SET_CURRENCY'; payload: 'EUR' | 'USD' }
    | { type: 'SET_LANGUAGE'; payload: 'en' | 'es' }
    | { type: 'UPDATE_PLAYER_PROFILE'; payload: Partial<PlayerProfile> }
    | { type: 'SWITCH_CLUB'; payload: { clubId: number; exitReason?: 'RESIGNED' | 'SACKED' | 'DEFEATED'; reputationDelta?: number; salaryRegime?: PresidentialSalaryRegime; personalRescueAmount?: number; personalWealthCost?: number } }
    | { type: 'RECORD_TRIGGERED_EVENT'; payload: string };

export const initialState: GameState | null = null;

export function gameReducer(state: GameState | null, action: GameAction): GameState | null {
    switch (action.type) {
        // Lifecycle actions can handle null state (INITIALIZE_GAME, LOAD_GAME, RESET_GAME)
        case 'INITIALIZE_GAME':
        case 'LOAD_GAME':
        case 'RESET_GAME':
        case 'ADVANCE_WEEK_SUCCESS':
        case 'START_NEW_SEASON':
        case 'APPLY_NEW_SEASON_STATE':
        case 'UPDATE_PLAYER_PROFILE':
        case 'SWITCH_CLUB':
            return handleGameLifecycleAction(state, action);

        default: {
            // All other actions require state to exist
            if (!state) return null;

            switch (action.type) {
                case 'RECORD_TRIGGERED_EVENT': {
                    const existing = state.triggeredEventIds || [];
                    if (existing.includes(action.payload)) return state;
                    return {
                        ...state,
                        triggeredEventIds: [...existing, action.payload]
                    };
                }

                case 'UPDATE_TEAM':
                    return {
                        ...state,
                        team: action.payload,
                        allTeams: state.allTeams.map(t => t.id === action.payload.id ? action.payload : t)
                    };

                // Transfer actions
                case 'ADD_OFFER':
                case 'ACCEPT_OFFER':
                case 'REJECT_OFFER':
                case 'REJECT_PLAYER_OFFERS':
                case 'CLEAR_LOW_OFFERS':
                case 'REJECT_SPONTANEOUS_OFFERS':
                case 'COUNTER_OFFER':
                case 'UPDATE_OFFER':
                case 'SIGN_PLAYER':
                case 'LOAN_IN_PLAYER':
                case 'LOAN_OUT_PLAYER':
                case 'EXERCISE_LOAN_OPTION':
                case 'TOGGLE_TRANSFER_LIST':
                case 'TOGGLE_UNTOUCHABLE':
                case 'OFFER_PLAYER_TO_CLUBS':
                case 'RECORD_NEGOTIATION_LOCKOUT':
                    return handleTransferAction(state, action);

                // Staff actions
                case 'HIRE_COACH':
                case 'FIRE_COACH':
                case 'RENEW_COACH':
                case 'HIRE_STAFF':
                case 'FIRE_STAFF':
                case 'RENEW_STAFF':
                case 'HIRE_SCOUT':
                case 'FIRE_SCOUT':
                case 'REFRESH_STAFF_MARKET':
                case 'SCOUT_PLAYER':
                case 'SET_SCOUT_MISSION':
                case 'SET_ACADEMY_FOCUS':
                case 'RELEASE_YOUTH_PLAYER':
                case 'SET_TRAINING_REGIME':
                case 'APPLY_MEDICAL_TREATMENT':
                case 'INFILTRATE_PLAYER':
                    return handleStaffAction(state, action);

                // Economy actions
                case 'ACCEPT_SPONSOR':
                case 'TERMINATE_SPONSOR':
                case 'TAKE_LOAN':
                case 'REPAY_LOAN':
                case 'SET_TICKET_POLICY':
                case 'SET_MEMBERSHIP_POLICY':
                case 'REALLOCATE_BUDGET':
                case 'SET_BUDGET_ALLOCATION':
                case 'UPDATE_CLUB_DIRECTIVES':
                case 'UPGRADE_FACILITY':
                case 'REMOVE_SPONSOR_OFFER':
                case 'REFRESH_SPONSOR_MARKET':
                case 'EXPAND_STADIUM':
                case 'UNLOCK_STADIUM_PROJECT':
                case 'UPGRADE_CLUB_COMPLEX':
                case 'RUN_PRESEASON_TOUR':
                case 'HOST_STADIUM_EVENT':
                case 'INJECT_CASH_TO_BUDGET':
                case 'UPDATE_FINANCES':
                case 'UPDATE_STADIUM':
                    return handleEconomyAction(state, action);

                // Political actions
                case 'TRIGGER_ELECTION':
                case 'ELECTION_RESULT':
                case 'INJECT_PERSONAL_RESCUE':
                case 'UPDATE_FAN_APPROVAL':
                case 'SET_FAN_APPROVAL':
                case 'UPDATE_BOARD_CONFIDENCE':
                    return handlePoliticalAction(state, action);

                // Squad actions
                case 'PROMOTE_PLAYER':
                case 'PROMOTE_YOUTH':
                case 'DEMOTE_TO_RESERVE':
                case 'RELEASE_RESERVE_PLAYER':
                case 'ADD_YOUTH_PLAYER':
                case 'SET_VIEWING_PLAYER':
                case 'SET_CUSTOM_LINEUP':
                case 'RENEW_PLAYER_CONTRACT':
                case 'TALK_TO_PLAYER':
                case 'RESPOND_COACH_REQUEST':
                case 'AWARD_TEAM_BONUS':
                    return handleSquadAction(state, action);

                // UI actions
                case 'ADD_NEWS':
                case 'POP_CINEMATIC':
                case 'PUSH_CINEMATIC':
                case 'SET_CURRENCY':
                case 'SET_LANGUAGE':
                    return handleUIAction(state, action);

                default:
                    return state;
            }
        }
    }
}
