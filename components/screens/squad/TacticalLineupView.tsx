import React from 'react';
import { GameState } from '../../../types';
import { GameAction } from '../../../state/reducer';
import { ArrowLeftRight } from 'lucide-react';
import { TacticsControlsBar } from './tactics/TacticsControlsBar';
import { PitchBoard } from './tactics/PitchBoard';
import { BenchSquadList } from './tactics/BenchSquadList';
import { useTacticalLineup, PitchTheme } from '../../../hooks/useTacticalLineup';
import {
    FormationKey,
    FormationSlot,
    FORMATION_SLOTS,
    resolveFormationKey,
    getPlayerPosition,
    getPositionPenalty,
    getEffectivePlayerRating,
} from '../../../services/tacticsService';

export type { FormationKey, FormationSlot, PitchTheme };
export {
    FORMATION_SLOTS,
    resolveFormationKey,
    getPlayerPosition,
    getPositionPenalty,
    getEffectivePlayerRating,
};

interface TacticalLineupViewProps {
    gameState: GameState;
    dispatch: React.Dispatch<GameAction>;
}

export const TacticalLineupView: React.FC<TacticalLineupViewProps> = React.memo(({ gameState, dispatch }) => {
    const {
        coach,
        defaultFormation,
        selectedFormation,
        pitchTheme,
        setPitchTheme,
        selectedPlayerForSwap,
        setSelectedPlayerForSwap,
        autoRotateTired,
        hasCustomEdits,
        slots,
        starters,
        substitutes,
        uncalled,
        xiMetrics,
        draggedPlayer,
        dragOverSlotIndex,
        setDragOverSlotIndex,
        dragOverPlayerId,
        setDragOverPlayerId,
        isDragOverBenchZone,
        setIsDragOverBenchZone,
        handleDragStart,
        handleDragEnd,
        handleDropOnSlot,
        handleDropOnPlayer,
        handleDropOnBenchZone,
        handlePlayerClick,
        handleStartSwap,
        handleResetToCoachXI,
        handleFormationChange,
        handleBestXI,
        handleRotateTired,
        handleAlternativeXI,
        handleToggleAutoRotateTired,
    } = useTacticalLineup(gameState, dispatch);

    return (
        <div className="space-y-3 sm:space-y-4">
            <TacticsControlsBar
                coach={coach}
                selectedFormation={selectedFormation}
                defaultFormation={defaultFormation}
                pitchTheme={pitchTheme}
                hasCustomEdits={hasCustomEdits}
                autoRotateTired={autoRotateTired}
                onFormationChange={handleFormationChange}
                onPitchThemeChange={setPitchTheme}
                onResetToCoachXI={handleResetToCoachXI}
                onBestXI={handleBestXI}
                onRotateTired={handleRotateTired}
                onAlternativeXI={handleAlternativeXI}
                onToggleAutoRotateTired={handleToggleAutoRotateTired}
            />

            {selectedPlayerForSwap && (
                <div className="bg-[var(--apex-gold)]/10 border border-[var(--apex-gold)]/40 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                        <ArrowLeftRight className="w-4 h-4 text-[var(--apex-gold)] shrink-0" />
                        <p className="text-xs text-slate-200 truncate">
                            Selecciona con quién intercambiar a <strong className="text-white font-black">{selectedPlayerForSwap.name}</strong>
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={() => setSelectedPlayerForSwap(null)}
                        className="h-8 px-3 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold shrink-0"
                    >
                        Cancelar
                    </button>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
                <PitchBoard
                    slots={slots}
                    starters={starters}
                    pitchTheme={pitchTheme}
                    xiMetrics={xiMetrics}
                    selectedPlayerForSwap={selectedPlayerForSwap}
                    draggedPlayer={draggedPlayer}
                    dragOverSlotIndex={dragOverSlotIndex}
                    onDragStart={handleDragStart}
                    onDragEnd={handleDragEnd}
                    onDragOverSlot={(e, idx) => setDragOverSlotIndex(idx)}
                    onDragLeaveSlot={() => setDragOverSlotIndex(null)}
                    onDropOnSlot={handleDropOnSlot}
                    onPlayerClick={handlePlayerClick}
                />

                <BenchSquadList
                    substitutes={substitutes}
                    uncalled={uncalled}
                    selectedPlayerForSwap={selectedPlayerForSwap}
                    draggedPlayer={draggedPlayer}
                    dragOverPlayerId={dragOverPlayerId}
                    isDragOverBenchZone={isDragOverBenchZone}
                    onDragStart={(e, player, source) => handleDragStart(e, player, source)}
                    onDragEnd={handleDragEnd}
                    onDragOverPlayer={(e, id) => setDragOverPlayerId(id)}
                    onDragLeavePlayer={() => setDragOverPlayerId(null)}
                    onDropOnPlayer={handleDropOnPlayer}
                    onDragOverBenchZone={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        setIsDragOverBenchZone(true);
                    }}
                    onDragLeaveBenchZone={() => setIsDragOverBenchZone(false)}
                    onDropOnBenchZone={handleDropOnBenchZone}
                    onPlayerClick={handlePlayerClick}
                    onStartSwap={handleStartSwap}
                />
            </div>
        </div>
    );
});
