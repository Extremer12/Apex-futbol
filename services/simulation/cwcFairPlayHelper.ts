import { CwcCardEvent } from '../../types';
import { CWC_FAIR_PLAY_PENALTIES } from '../cwcCalendar';

export function getCwcFairPlayPenalty(type: CwcCardEvent['type']): number {
    switch (type) {
        case 'YELLOW':
            return CWC_FAIR_PLAY_PENALTIES.YELLOW;
        case 'SECOND_YELLOW':
            return CWC_FAIR_PLAY_PENALTIES.SECOND_YELLOW;
        case 'DIRECT_RED':
            return CWC_FAIR_PLAY_PENALTIES.DIRECT_RED;
        case 'YELLOW_AND_DIRECT_RED':
            return CWC_FAIR_PLAY_PENALTIES.YELLOW_AND_DIRECT_RED;
    }
}
