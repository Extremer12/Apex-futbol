import { GameState } from '../../types';
import { formatCurrency, formatDate } from '../../utils';
import { awardPresidentXp } from '../../services/presidentialProgression';
import { INITIAL_PERSONAL_WEALTH, computeRescueApprovalBonus } from '../../services/presidentialContractEngine';
import type { GameAction } from '../reducer';

// Actions handled by this reducer
type PoliticalAction = Extract<GameAction,
    | { type: 'TRIGGER_ELECTION' }
    | { type: 'ELECTION_RESULT' }
    | { type: 'INJECT_PERSONAL_RESCUE' }
    | { type: 'UPDATE_FAN_APPROVAL' }
    | { type: 'SET_FAN_APPROVAL' }
    | { type: 'UPDATE_BOARD_CONFIDENCE' }
>;

export function handlePoliticalAction(state: GameState, action: PoliticalAction): GameState {
    switch (action.type) {
        case 'TRIGGER_ELECTION': {
            // This action just flags that elections should be shown
            // The actual election logic happens in the UI
            return state;
        }

        case 'ELECTION_RESULT': {
            const { won, newApproval, newPromises, newContract, personalWealthCost = 0 } = action.payload;
            const currentWealth = state.personalWealth ?? INITIAL_PERSONAL_WEALTH;
            const nextWealth = Math.max(0, currentWealth - Math.max(0, personalWealthCost));

            if (won) {
                const adHonoremBonus = newContract?.regime === 'AD_HONOREM' ? 6 : 0;
                const finalApproval = Math.max(0, Math.min(100, newApproval + adHonoremBonus));
                const nextBoardConfidence = Math.min(100, state.boardConfidence + (adHonoremBonus > 0 ? 4 : 0));
                // President won re-election
                return {
                    ...state,
                    personalWealth: nextWealth,
                    ...(newContract ? { presidentialContract: newContract } : {}),
                    boardConfidence: nextBoardConfidence,
                    playerProfile: awardPresidentXp(state.playerProfile, 25, state.gameMode),
                    mandate: {
                        ...state.mandate,
                        currentYear: 1,
                        startYear: state.season,
                        totalMandates: state.mandate.totalMandates + 1,
                        isElectionYear: false,
                        nextElectionSeason: state.season + 4
                    },
                    ...(newPromises && newPromises.length > 0 ? { electoralPromises: newPromises } : {}),
                    fanApproval: {
                        ...state.fanApproval,
                        rating: finalApproval
                    },
                    newsFeed: [{
                        id: `election_won_${state.season}`,
                        headline: 'Reelección Presidencial Exitosa',
                        body: `Los socios han hablado y confían en tu gestión. Comenzarás tu mandato número ${state.mandate.totalMandates + 1} con ${finalApproval}% de aprobación (+25 XP).${newContract?.regime === 'AD_HONOREM' ? ' Tu gesto Ad-Honorem (€0) sumó +6% de respaldo social.' : ''}`,
                        date: formatDate(state.currentDate),
                        type: 'achievement' as const,
                        sourceName: 'Comunicado Oficial'
                    }, ...state.newsFeed].slice(0, 25)
                };
            } else {
                // President lost election - allow continuing in World Market
                return {
                    ...state,
                    personalWealth: nextWealth,
                    mandate: {
                        ...state.mandate,
                        isElectionYear: false
                    },
                    fanApproval: {
                        ...state.fanApproval,
                        rating: newApproval
                    }
                };
            }
        }

        case 'INJECT_PERSONAL_RESCUE': {
            const rawAmount = Math.max(0, Math.round(action.payload.amount || 0));
            const currentWealth = state.personalWealth ?? INITIAL_PERSONAL_WEALTH;
            const actualAmount = Math.min(rawAmount, currentWealth);
            if (actualAmount <= 0) return state;

            const approvalBonus = computeRescueApprovalBonus(actualAmount, state.team.leagueId);
            const nextRating = Math.min(100, (state.fanApproval?.rating ?? 60) + approvalBonus);
            const nextBoard = Math.min(100, state.boardConfidence + approvalBonus);
            const nextBalance = state.finances.balance + actualAmount;

            return {
                ...state,
                personalWealth: currentWealth - actualAmount,
                boardConfidence: nextBoard,
                fanApproval: {
                    ...state.fanApproval,
                    rating: nextRating,
                    trend: 'rising',
                },
                finances: {
                    ...state.finances,
                    balance: nextBalance,
                    balanceHistory: [...(state.finances.balanceHistory || []), nextBalance].slice(-52),
                },
                newsFeed: [{
                    id: `personal_rescue_${Date.now()}`,
                    headline: `Aporte Personal de Rescate (+${formatCurrency(actualAmount)})`,
                    body: `${state.playerProfile?.name || 'El Presidente'} inyectó ${formatCurrency(actualAmount)} de su patrimonio personal en la tesorería de ${state.team.name}. Respaldo social y de Junta +${approvalBonus}%.`,
                    date: formatDate(state.currentDate),
                    type: 'achievement' as const,
                    sourceName: 'Tesorería e Institucional',
                }, ...state.newsFeed].slice(0, 25),
            };
        }

        case 'UPDATE_FAN_APPROVAL': {
            const { delta, reason } = action.payload;

            const newRating = Math.max(0, Math.min(100, state.fanApproval.rating + delta));
            const trend: 'rising' | 'stable' | 'falling' =
                delta > 5 ? 'rising' : delta < -5 ? 'falling' : 'stable';

            return {
                ...state,
                fanApproval: {
                    ...state.fanApproval,
                    rating: newRating,
                    trend
                },
                newsFeed: delta !== 0 ? [{
                    id: `approval_${Date.now()}`,
                    headline: delta > 0 ? 'Aprobación Social en Alza' : 'Aprobación Social en Baja',
                    body: `${reason}. Tu aprobación ${delta > 0 ? 'sube' : 'baja'} a ${newRating}%.`,
                    date: formatDate(state.currentDate),
                    type: delta > 0 ? ('institutional' as const) : ('warning' as const),
                    sourceName: 'Comunicado Oficial'
                }, ...state.newsFeed].slice(0, 25) : state.newsFeed
            };
        }

        case 'SET_FAN_APPROVAL':
            return { ...state, fanApproval: action.payload };

        case 'UPDATE_BOARD_CONFIDENCE':
            return { ...state, boardConfidence: action.payload };

        default:
            return state;
    }
}
