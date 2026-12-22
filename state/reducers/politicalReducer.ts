import { GameState } from '../../types';
import { formatDate } from '../../utils';
import { awardPresidentXp } from '../../services/presidentialProgression';
import type { GameAction } from '../reducer';

// Actions handled by this reducer
type PoliticalAction = Extract<GameAction,
    | { type: 'TRIGGER_ELECTION' }
    | { type: 'ELECTION_RESULT' }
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
            const { won, newApproval, newPromises } = action.payload;

            if (won) {
                // President won re-election
                return {
                    ...state,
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
                        rating: newApproval
                    },
                    newsFeed: [{
                        id: `election_won_${state.season}`,
                        headline: 'Reelección Presidencial Exitosa',
                        body: `Los socios han hablado y confían en tu gestión. Comenzarás tu mandato número ${state.mandate.totalMandates + 1} con ${newApproval}% de aprobación (+25 XP).`,
                        date: formatDate(state.currentDate),
                        type: 'achievement' as const,
                        sourceName: 'Comunicado Oficial'
                    }, ...state.newsFeed].slice(0, 25)
                };
            } else {
                // President lost election - this should trigger game over in UI
                return {
                    ...state,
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
