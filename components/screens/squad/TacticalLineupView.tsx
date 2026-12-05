import React, { useState, useMemo, useEffect } from 'react';
import { GameState, Player } from '../../../types';
import { GameAction } from '../../../state/reducer';
import { getPlayerAge } from '../../../utils/playerUtils';
import { ArrowLeftRight } from 'lucide-react';
import { TacticsControlsBar } from './tactics/TacticsControlsBar';
import { PitchBoard } from './tactics/PitchBoard';
import { BenchSquadList } from './tactics/BenchSquadList';
import {
    FormationKey,
    FormationSlot,
    FORMATION_SLOTS,
    resolveFormationKey,
    getPlayerPosition,
    getPositionPenalty,
    getEffectivePlayerRating,
    buildBalancedBenchIds,
    computeBestXI,
    computeRotatedXI,
    computeAlternativeXI,
} from '../../../services/tacticsService';

export type { FormationKey, FormationSlot };
export {
    FORMATION_SLOTS,
    resolveFormationKey,
    getPlayerPosition,
    getPositionPenalty,
    getEffectivePlayerRating,
};
export type PitchTheme = 'simple-svg' | 'coach-table-svg' | 'emerald-turf';

interface TacticalLineupViewProps {
    gameState: GameState;
    dispatch: React.Dispatch<GameAction>;
}

export const TacticalLineupView: React.FC<TacticalLineupViewProps> = React.memo(({ gameState, dispatch }) => {
    const coach = gameState.team.coach;
    const defaultFormation: FormationKey = resolveFormationKey(coach?.preferredFormation);
    const userLineup = gameState.team.customLineup;
    const initialFormation: FormationKey = resolveFormationKey(userLineup?.formation || defaultFormation);

    const [selectedFormation, setSelectedFormation] = useState<FormationKey>(initialFormation);
    const [pitchTheme, setPitchTheme] = useState<PitchTheme>('simple-svg');
    const [selectedPlayerForSwap, setSelectedPlayerForSwap] = useState<Player | null>(null);
    const [autoRotateTired, setAutoRotateTired] = useState<boolean>(!!userLineup?.autoRotateTired);

    const initialSetup = useMemo(() => {
        const slotsNeeded = (FORMATION_SLOTS[initialFormation] || FORMATION_SLOTS['4-4-2']).length;
        if (userLineup?.starterIds && userLineup.starterIds.length === slotsNeeded) {
            const sIds = userLineup.starterIds;
            const bIds = (userLineup.benchIds && userLineup.benchIds.length > 0)
                ? userLineup.benchIds
                : buildBalancedBenchIds(gameState.team.squad, new Set(sIds));
            return { starterIds: sIds, benchIds: bIds };
        }
        return computeBestXI(gameState.team.squad, initialFormation);
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    const [starterIds, setStarterIds] = useState<number[]>(initialSetup.starterIds);
    const [benchIds, setBenchIds] = useState<number[]>(initialSetup.benchIds);
    const [hasCustomEdits, setHasCustomEdits] = useState<boolean>(() => {
        return !!(userLineup && (userLineup.formation !== defaultFormation || userLineup.starterIds.length > 0));
    });

    // Keep local view synchronized when customLineup is mutated externally (e.g., from HeroSection or after player sale)
    const externalLineupSig = `${userLineup?.formation ?? ''}|${(userLineup?.starterIds ?? []).join(',')}|${(userLineup?.benchIds ?? []).join(',')}|${userLineup?.autoRotateTired ? '1' : '0'}`;
    useEffect(() => {
        if (!userLineup) return;
        const nextForm = resolveFormationKey(userLineup.formation || defaultFormation);
        setSelectedFormation(nextForm);
        setAutoRotateTired(!!userLineup.autoRotateTired);
        if (userLineup.starterIds && userLineup.starterIds.length > 0) {
            setStarterIds(userLineup.starterIds);
            const nextBench = (userLineup.benchIds && userLineup.benchIds.length > 0)
                ? userLineup.benchIds
                : buildBalancedBenchIds(gameState.team.squad, new Set(userLineup.starterIds));
            setBenchIds(nextBench);
        }
        setHasCustomEdits(nextForm !== defaultFormation || (userLineup.starterIds?.length ?? 0) > 0);
    }, [externalLineupSig]); // eslint-disable-line react-hooks/exhaustive-deps

    const persistLineup = (form: FormationKey, sIds: number[], bIds: number[], autoRot: boolean) => {
        dispatch({
            type: 'SET_CUSTOM_LINEUP',
            payload: {
                formation: form,
                starterIds: sIds,
                benchIds: bIds,
                autoRotateTired: autoRot,
            }
        });
    };

    // Drag & Drop State
    const [draggedPlayer, setDraggedPlayer] = useState<{ id: number; source: 'starter' | 'sub' | 'uncalled'; slotIndex?: number } | null>(null);
    const [dragOverSlotIndex, setDragOverSlotIndex] = useState<number | null>(null);
    const [dragOverPlayerId, setDragOverPlayerId] = useState<number | null>(null);
    const [isDragOverBenchZone, setIsDragOverBenchZone] = useState<boolean>(false);

    const slots = FORMATION_SLOTS[selectedFormation] || FORMATION_SLOTS['4-4-2'];

    const squadDistribution = useMemo(() => {
        const squad = gameState.team.squad;
        const squadMap = new Map<number, Player>(squad.map(p => [p.id, p]));

        const uniqueStarterIds: number[] = [];
        const seenIds = new Set<number>();

        for (const id of starterIds) {
            if (squadMap.has(id) && !seenIds.has(id)) {
                seenIds.add(id);
                uniqueStarterIds.push(id);
            }
        }

        if (uniqueStarterIds.length < slots.length) {
            const fillers = squad
                .filter(p => !seenIds.has(p.id) && !p.isInjured && !p.isSuspended)
                .sort((a, b) => b.rating - a.rating);

            for (const filler of fillers) {
                if (uniqueStarterIds.length >= slots.length) break;
                uniqueStarterIds.push(filler.id);
                seenIds.add(filler.id);
            }
        }

        const starters: Player[] = uniqueStarterIds
            .map(id => squadMap.get(id))
            .filter(Boolean) as Player[];

        // Build ordered 7-man substitutes list respecting benchIds, filling gaps deterministically
        const uniqueBenchIds: number[] = [];
        for (const id of benchIds) {
            const candidate = squadMap.get(id);
            if (candidate && !seenIds.has(id) && !candidate.isInjured && !candidate.isSuspended) {
                seenIds.add(id);
                uniqueBenchIds.push(id);
            }
            if (uniqueBenchIds.length >= 7) break;
        }
        if (uniqueBenchIds.length < 7) {
            const extraBench = buildBalancedBenchIds(squad, seenIds);
            for (const id of extraBench) {
                if (uniqueBenchIds.length >= 7) break;
                if (!seenIds.has(id)) {
                    seenIds.add(id);
                    uniqueBenchIds.push(id);
                }
            }
        }

        const substitutes: Player[] = uniqueBenchIds
            .map(id => squadMap.get(id))
            .filter(Boolean) as Player[];

        const uncalled: Player[] = squad
            .filter(p => !seenIds.has(p.id))
            .sort((a, b) => b.rating - a.rating);

        return {
            starters,
            substitutes,
            uncalled,
            uniqueStarterIds,
            uniqueBenchIds,
        };
    }, [gameState.team.squad, starterIds, benchIds, slots.length]);

    const { starters, substitutes, uncalled, uniqueStarterIds, uniqueBenchIds } = squadDistribution;

    const xiMetrics = useMemo(() => {
        if (starters.length === 0) {
            return { attack: 0, midfield: 0, defense: 0, avgRating: 0, avgAge: 0, avgCondition: 100, fatiguedCount: 0 };
        }

        let atkSum = 0, atkCount = 0;
        let midSum = 0, midCount = 0;
        let defSum = 0, defCount = 0;
        let totalRating = 0;
        let totalAge = 0;
        let totalCondition = 0;
        let fatiguedCount = 0;

        starters.forEach((player, idx) => {
            const slot = slots[idx];
            const effRating = slot ? getEffectivePlayerRating(player, slot.positionType, true) : player.rating;
            const slotPos = slot ? slot.positionType : player.position;
            const cond = player.condition ?? 100;
            const streak = player.consecutiveMatches ?? 0;

            totalRating += effRating;
            totalAge += getPlayerAge(player);
            totalCondition += cond;
            if (cond < 65 || streak >= 3) fatiguedCount++;

            if (slotPos === 'DEL') {
                atkSum += effRating;
                atkCount++;
            } else if (slotPos === 'CEN') {
                midSum += effRating;
                midCount++;
            } else {
                defSum += effRating;
                defCount++;
            }
        });

        return {
            attack: atkCount > 0 ? Math.round(atkSum / atkCount) : 70,
            midfield: midCount > 0 ? Math.round(midSum / midCount) : 70,
            defense: defCount > 0 ? Math.round(defSum / defCount) : 70,
            avgRating: Math.round(totalRating / starters.length),
            avgAge: Math.round(totalAge / starters.length),
            avgCondition: Math.round(totalCondition / starters.length),
            fatiguedCount,
        };
    }, [starters, slots]);

    const executeSwap = (playerAId: number, playerBId: number) => {
        if (playerAId === playerBId) return;

        const nextStarters = [...uniqueStarterIds];
        const nextBench = [...uniqueBenchIds];

        const sIdxA = nextStarters.indexOf(playerAId);
        const sIdxB = nextStarters.indexOf(playerBId);
        const bIdxA = nextBench.indexOf(playerAId);
        const bIdxB = nextBench.indexOf(playerBId);

        if (sIdxA > -1 && sIdxB > -1) {
            nextStarters[sIdxA] = playerBId;
            nextStarters[sIdxB] = playerAId;
        } else if (sIdxA > -1 && bIdxB > -1) {
            nextStarters[sIdxA] = playerBId;
            nextBench[bIdxB] = playerAId;
        } else if (sIdxB > -1 && bIdxA > -1) {
            nextStarters[sIdxB] = playerAId;
            nextBench[bIdxA] = playerBId;
        } else if (sIdxA > -1) {
            nextStarters[sIdxA] = playerBId;
        } else if (sIdxB > -1) {
            nextStarters[sIdxB] = playerAId;
        } else if (bIdxA > -1 && bIdxB > -1) {
            nextBench[bIdxA] = playerBId;
            nextBench[bIdxB] = playerAId;
        } else if (bIdxA > -1) {
            nextBench[bIdxA] = playerBId;
        } else if (bIdxB > -1) {
            nextBench[bIdxB] = playerAId;
        }

        setStarterIds(nextStarters);
        setBenchIds(nextBench);
        setHasCustomEdits(true);
        setSelectedPlayerForSwap(null);
        persistLineup(selectedFormation, nextStarters, nextBench, autoRotateTired);
    };

    const handleDragStart = (e: React.DragEvent, player: Player, source: 'starter' | 'sub' | 'uncalled', slotIndex?: number) => {
        e.dataTransfer.setData('text/plain', player.id.toString());
        e.dataTransfer.effectAllowed = 'move';
        setDraggedPlayer({ id: player.id, source, slotIndex });
    };

    const handleDragEnd = () => {
        setDraggedPlayer(null);
        setDragOverSlotIndex(null);
        setDragOverPlayerId(null);
        setIsDragOverBenchZone(false);
    };

    const handleDropOnSlot = (e: React.DragEvent, targetSlotIndex: number) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOverSlotIndex(null);
        if (!draggedPlayer) return;

        const targetPlayer = starters[targetSlotIndex];
        if (!targetPlayer || targetPlayer.id === draggedPlayer.id) return;

        executeSwap(draggedPlayer.id, targetPlayer.id);
        setDraggedPlayer(null);
    };

    const handleDropOnPlayer = (e: React.DragEvent, targetPlayer: Player) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOverPlayerId(null);
        if (!draggedPlayer || targetPlayer.id === draggedPlayer.id) return;

        executeSwap(draggedPlayer.id, targetPlayer.id);
        setDraggedPlayer(null);
    };

    const handleDropOnBenchZone = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOverBenchZone(false);
        if (!draggedPlayer || draggedPlayer.source !== 'starter') return;

        const sub = substitutes[0];
        if (sub && sub.id !== draggedPlayer.id) {
            executeSwap(draggedPlayer.id, sub.id);
        }
        setDraggedPlayer(null);
    };

    const handlePlayerClick = (player: Player) => {
        if (selectedPlayerForSwap) {
            if (selectedPlayerForSwap.id === player.id) {
                setSelectedPlayerForSwap(null);
                return;
            }
            executeSwap(selectedPlayerForSwap.id, player.id);
        } else {
            dispatch({ type: 'SET_VIEWING_PLAYER', payload: player });
        }
    };

    const handleStartSwap = (e: React.MouseEvent, player: Player) => {
        e.stopPropagation();
        if (selectedPlayerForSwap?.id === player.id) {
            setSelectedPlayerForSwap(null);
        } else {
            setSelectedPlayerForSwap(player);
        }
    };

    const applyComputedLineup = (formation: FormationKey, result: { starterIds: number[]; benchIds: number[] }, customEdits: boolean) => {
        setSelectedPlayerForSwap(null);
        setSelectedFormation(formation);
        setStarterIds(result.starterIds);
        setBenchIds(result.benchIds);
        setHasCustomEdits(customEdits);
        persistLineup(formation, result.starterIds, result.benchIds, autoRotateTired);
    };

    const handleResetToCoachXI = () => {
        applyComputedLineup(defaultFormation, computeBestXI(gameState.team.squad, defaultFormation), false);
    };

    const handleFormationChange = (newFormation: FormationKey) => {
        applyComputedLineup(newFormation, computeBestXI(gameState.team.squad, newFormation), newFormation !== defaultFormation);
    };

    const handleBestXI = () => {
        applyComputedLineup(selectedFormation, computeBestXI(gameState.team.squad, selectedFormation), true);
    };

    const handleRotateTired = () => {
        applyComputedLineup(selectedFormation, computeRotatedXI(gameState.team.squad, selectedFormation, uniqueStarterIds, 76), true);
    };

    const handleAlternativeXI = () => {
        applyComputedLineup(selectedFormation, computeAlternativeXI(gameState.team.squad, selectedFormation, uniqueStarterIds), true);
    };

    const handleToggleAutoRotateTired = (enabled: boolean) => {
        setAutoRotateTired(enabled);
        persistLineup(selectedFormation, uniqueStarterIds, uniqueBenchIds, enabled);
    };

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
