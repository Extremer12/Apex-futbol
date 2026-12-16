import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { GameState, Player } from '../types';
import { GameAction } from '../state/reducer';
import { getPlayerAge } from '../utils/playerUtils';
import { getTeamStatsFromSquad } from '../services/simulation/matchEngine';
import {
    FormationKey,
    FORMATION_SLOTS,
    resolveFormationKey,
    buildBalancedBenchIds,
    computeBestXI,
    computeRotatedXI,
    computeAlternativeXI,
} from '../services/tacticsService';

export type PitchTheme = 'simple-svg' | 'coach-table-svg' | 'emerald-turf';

export interface UnifiedXIMetrics {
    attack: number;
    midfield: number;
    defense: number;
    avgRating: number;
    avgAge: number;
    avgCondition: number;
    fatiguedCount: number;
    unavailableCount: number;
}

export function useTacticalLineup(
    gameState: GameState,
    dispatch: React.Dispatch<GameAction>,
    options?: {
        onSwapCompleted?: () => void;
        onSelectForSwap?: (player: Player) => void;
    }
) {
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

    const persistLineup = useCallback((form: FormationKey, sIds: number[], bIds: number[], autoRot: boolean) => {
        dispatch({
            type: 'SET_CUSTOM_LINEUP',
            payload: {
                formation: form,
                starterIds: sIds,
                benchIds: bIds,
                autoRotateTired: autoRot,
            }
        });
    }, [dispatch]);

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

    // Unified single source of truth for XI metrics (consistent with matchEngine simulation)
    const xiMetrics: UnifiedXIMetrics = useMemo(() => {
        if (starters.length === 0) {
            return { attack: 0, midfield: 0, defense: 0, avgRating: 0, avgAge: 0, avgCondition: 100, fatiguedCount: 0, unavailableCount: 0 };
        }

        const stats = getTeamStatsFromSquad(starters, coach, selectedFormation);
        const attack = Math.round(stats.attack);
        const midfield = Math.round(stats.midfield);
        const defense = Math.round(stats.defense);
        const avgRating = Math.round((stats.attack + stats.midfield + stats.defense) / 3);

        let totalAge = 0;
        let totalCondition = 0;
        let fatiguedCount = 0;
        let unavailableCount = 0;

        for (const player of starters) {
            const cond = player.condition ?? 100;
            const streak = player.consecutiveMatches ?? 0;
            totalAge += getPlayerAge(player);
            totalCondition += cond;
            if (cond < 70 || streak >= 3) fatiguedCount++;
            if (player.isInjured || player.isSuspended) unavailableCount++;
        }

        return {
            attack,
            midfield,
            defense,
            avgRating,
            avgAge: Math.round(totalAge / starters.length),
            avgCondition: Math.round(totalCondition / starters.length),
            fatiguedCount,
            unavailableCount,
        };
    }, [starters, coach, selectedFormation]);

    const executeSwap = useCallback((playerAId: number, playerBId: number) => {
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
        options?.onSwapCompleted?.();
    }, [uniqueStarterIds, uniqueBenchIds, selectedFormation, autoRotateTired, persistLineup, options]);

    const handleDragStart = useCallback((e: React.DragEvent, player: Player, source: 'starter' | 'sub' | 'uncalled', slotIndex?: number) => {
        e.dataTransfer.setData('text/plain', player.id.toString());
        e.dataTransfer.effectAllowed = 'move';
        setDraggedPlayer({ id: player.id, source, slotIndex });
    }, []);

    const handleDragEnd = useCallback(() => {
        setDraggedPlayer(null);
        setDragOverSlotIndex(null);
        setDragOverPlayerId(null);
        setIsDragOverBenchZone(false);
    }, []);

    const handleDropOnSlot = useCallback((e: React.DragEvent, targetSlotIndex: number) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOverSlotIndex(null);
        if (!draggedPlayer) return;

        const targetPlayer = starters[targetSlotIndex];
        if (!targetPlayer || targetPlayer.id === draggedPlayer.id) return;

        executeSwap(draggedPlayer.id, targetPlayer.id);
        setDraggedPlayer(null);
    }, [draggedPlayer, starters, executeSwap]);

    const handleDropOnPlayer = useCallback((e: React.DragEvent, targetPlayer: Player) => {
        e.preventDefault();
        e.stopPropagation();
        setDragOverPlayerId(null);
        if (!draggedPlayer || targetPlayer.id === draggedPlayer.id) return;

        executeSwap(draggedPlayer.id, targetPlayer.id);
        setDraggedPlayer(null);
    }, [draggedPlayer, executeSwap]);

    const handleDropOnBenchZone = useCallback((e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragOverBenchZone(false);
        if (!draggedPlayer || draggedPlayer.source !== 'starter') return;

        const sub = substitutes[0];
        if (sub && sub.id !== draggedPlayer.id) {
            executeSwap(draggedPlayer.id, sub.id);
        }
        setDraggedPlayer(null);
    }, [draggedPlayer, substitutes, executeSwap]);

    const handlePlayerClick = useCallback((player: Player) => {
        if (selectedPlayerForSwap) {
            if (selectedPlayerForSwap.id === player.id) {
                setSelectedPlayerForSwap(null);
                return;
            }
            executeSwap(selectedPlayerForSwap.id, player.id);
        } else {
            dispatch({ type: 'SET_VIEWING_PLAYER', payload: player });
        }
    }, [selectedPlayerForSwap, executeSwap, dispatch]);

    const handleStartSwap = useCallback((e: React.MouseEvent, player: Player) => {
        e.stopPropagation();
        if (selectedPlayerForSwap) {
            if (selectedPlayerForSwap.id === player.id) {
                setSelectedPlayerForSwap(null);
            } else {
                executeSwap(selectedPlayerForSwap.id, player.id);
            }
            return;
        }
        setSelectedPlayerForSwap(player);
        options?.onSelectForSwap?.(player);
    }, [selectedPlayerForSwap, executeSwap, options]);

    const applyComputedLineup = useCallback((formation: FormationKey, result: { starterIds: number[]; benchIds: number[] }, customEdits: boolean) => {
        setSelectedPlayerForSwap(null);
        setSelectedFormation(formation);
        setStarterIds(result.starterIds);
        setBenchIds(result.benchIds);
        setHasCustomEdits(customEdits);
        persistLineup(formation, result.starterIds, result.benchIds, autoRotateTired);
    }, [autoRotateTired, persistLineup]);

    const handleResetToCoachXI = useCallback(() => {
        applyComputedLineup(defaultFormation, computeBestXI(gameState.team.squad, defaultFormation), false);
    }, [applyComputedLineup, defaultFormation, gameState.team.squad]);

    const handleFormationChange = useCallback((newFormation: FormationKey) => {
        applyComputedLineup(newFormation, computeBestXI(gameState.team.squad, newFormation), newFormation !== defaultFormation);
    }, [applyComputedLineup, gameState.team.squad, defaultFormation]);

    const handleBestXI = useCallback(() => {
        applyComputedLineup(selectedFormation, computeBestXI(gameState.team.squad, selectedFormation), true);
    }, [applyComputedLineup, selectedFormation, gameState.team.squad]);

    const handleRotateTired = useCallback(() => {
        applyComputedLineup(selectedFormation, computeRotatedXI(gameState.team.squad, selectedFormation, uniqueStarterIds, 76), true);
    }, [applyComputedLineup, selectedFormation, gameState.team.squad, uniqueStarterIds]);

    const handleAlternativeXI = useCallback(() => {
        applyComputedLineup(selectedFormation, computeAlternativeXI(gameState.team.squad, selectedFormation, uniqueStarterIds), true);
    }, [applyComputedLineup, selectedFormation, gameState.team.squad, uniqueStarterIds]);

    const handleToggleAutoRotateTired = useCallback((enabled: boolean) => {
        setAutoRotateTired(enabled);
        persistLineup(selectedFormation, uniqueStarterIds, uniqueBenchIds, enabled);
    }, [persistLineup, selectedFormation, uniqueStarterIds, uniqueBenchIds]);

    return {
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
        executeSwap,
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
    };
}
