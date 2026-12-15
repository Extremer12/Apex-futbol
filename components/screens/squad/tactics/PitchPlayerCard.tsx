import React from 'react';
import { Player } from '../../../../types';
import { FormationSlot, getPlayerPosition, getPositionPenalty, getEffectivePlayerRating } from '../TacticalLineupView';
import { PlayerPhoto } from '../../../../data/teams/helpers';

interface PitchPlayerCardProps {
    slot: FormationSlot;
    player: Player;
    index: number;
    isSelected: boolean;
    isBeingDragged: boolean;
    isTargetOfDrag: boolean;
    onDragStart: (e: React.DragEvent, player: Player, source: 'starter', slotIndex: number) => void;
    onDragEnd: (e: React.DragEvent) => void;
    onDragOverSlot: (e: React.DragEvent, slotIndex: number) => void;
    onDragLeaveSlot: () => void;
    onDropOnSlot: (e: React.DragEvent, slotIndex: number) => void;
    onPlayerClick: (player: Player) => void;
}

const getRatingColor = (rating: number, penalty: number = 0) => {
    if (penalty >= 10) return 'text-rose-200 bg-rose-950/95 border-rose-500';
    if (penalty > 0) return 'text-amber-200 bg-amber-950/95 border-amber-500';
    if (rating >= 80) return 'text-[var(--apex-gold)] bg-[#0A0F1C] border-[var(--apex-gold)]/75';
    return 'text-white bg-[#0A0F1C] border-white/25';
};

export const PitchPlayerCard: React.FC<PitchPlayerCardProps> = React.memo(({
    slot,
    player,
    index,
    isSelected,
    isBeingDragged,
    isTargetOfDrag,
    onDragStart,
    onDragEnd,
    onDragOverSlot,
    onDragLeaveSlot,
    onDropOnSlot,
    onPlayerClick
}) => {
    const playerPos = getPlayerPosition(player);
    const penalty = getPositionPenalty(playerPos, slot.positionType);
    const effRating = getEffectivePlayerRating(player, slot.positionType, true);
    const isOutOfPosition = penalty > 0;
    const condition = Math.max(0, Math.min(100, Math.round(player.condition ?? 100)));
    const isTired = condition < 70;
    const isUnavailable = Boolean(player.isInjured || player.isSuspended);

    const barColorClass = condition >= 75
        ? 'bg-emerald-400'
        : condition >= 55
        ? 'bg-amber-400'
        : 'bg-rose-500';

    const ringBorderClass = isTargetOfDrag
        ? 'border-emerald-400 ring-2 ring-emerald-400/60'
        : isSelected
        ? 'border-[var(--apex-gold)] ring-2 ring-[var(--apex-gold)]/70'
        : isUnavailable || isOutOfPosition
        ? 'border-rose-500'
        : isTired
        ? 'border-amber-400'
        : 'border-white/85 group-hover:border-[var(--apex-gold)]';

    return (
        <button
            type="button"
            style={{
                position: 'absolute',
                left: `${slot.x}%`,
                top: `${slot.y}%`,
                transform: 'translate(-50%, -50%)',
            }}
            draggable={!isUnavailable}
            onDragStart={(e) => onDragStart(e, player, 'starter', index)}
            onDragEnd={onDragEnd}
            onDragOver={(e) => {
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                onDragOverSlot(e, index);
            }}
            onDragLeave={onDragLeaveSlot}
            onDrop={(e) => onDropOnSlot(e, index)}
            onClick={() => onPlayerClick(player)}
            title={`${player.name} (${slot.role}) · OVR ${effRating} · Físico ${condition}%`}
            className={`group z-20 min-w-[44px] min-h-[44px] flex flex-col items-center cursor-grab active:cursor-grabbing transition-transform duration-150 select-none focus:outline-none ${
                isBeingDragged
                    ? 'opacity-40 scale-90'
                    : isTargetOfDrag
                    ? 'scale-110 z-30'
                    : isSelected
                    ? 'scale-110 z-30'
                    : 'hover:scale-105'
            }`}
        >
            <div className="relative">
                <div className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full overflow-hidden border-2 p-0.5 transition-all shadow-lg bg-[#0A0F1C] ${ringBorderClass}`}>
                    <PlayerPhoto
                        player={player}
                        className="w-full h-full object-cover rounded-full pointer-events-none"
                    />
                </div>

                {/* Single clean OVR badge */}
                <span
                    className={`absolute -top-1 -right-1.5 px-1.5 py-0.5 rounded-full text-[9px] font-black border leading-none tabular-nums shadow ${getRatingColor(effRating, penalty)}`}
                >
                    {effRating}
                </span>

                {/* Out-of-position penalty indicator only when applicable */}
                {isOutOfPosition && (
                    <span
                        className="absolute -top-1 -left-1.5 px-1 py-0.5 bg-rose-600 border border-white/40 text-white rounded-full text-[8px] font-black leading-none tabular-nums shadow"
                    >
                        -{penalty}
                    </span>
                )}
            </div>

            {/* Unified Broadcast Nameplate + Integrated Physical Condition Micro-Bar */}
            <div className={`mt-1 relative overflow-hidden bg-[#080D1A]/95 backdrop-blur px-2 pt-0.5 pb-1 rounded-md border max-w-[82px] sm:max-w-[96px] shadow-md ${
                isSelected
                    ? 'border-[var(--apex-gold)]/80'
                    : isOutOfPosition
                    ? 'border-rose-500/70'
                    : 'border-white/15 group-hover:border-[var(--apex-gold)]/60'
            }`}>
                <div className="flex items-center gap-1 leading-none">
                    <span className="text-[8px] font-extrabold text-slate-400 uppercase shrink-0">
                        {slot.role}
                    </span>
                    <span className={`text-[9px] sm:text-[10px] font-bold truncate ${
                        isOutOfPosition ? 'text-rose-200' : 'text-white'
                    }`}>
                        {player.name.split(' ').pop()}
                    </span>
                </div>
                <div className="absolute bottom-0 left-0 right-0 h-[2.5px] bg-white/10">
                    <div
                        className={`h-full transition-all duration-300 ${barColorClass}`}
                        style={{ width: `${condition}%` }}
                    />
                </div>
            </div>
        </button>
    );
});
