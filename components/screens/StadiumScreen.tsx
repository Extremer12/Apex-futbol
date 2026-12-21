import React, { useState, useCallback, useMemo } from 'react';
import { GameState, Screen } from '../../types';
import { GameAction } from '../../state/reducer';
import { ArrowLeft } from 'lucide-react';
import { formatCurrency, formatCurrencyShort } from '../../utils';
import { CLUB_COMPLEX_META, ClubFacilityKey, evaluateStadiumExpansionPlan, getFacilityUpgradeBuildWeeks } from '../../services/economy';
import { getLiveClubPrestigeScore } from '../../services/clubPrestigeEngine';
import { generateClubMembership } from '../../services/membership';
import { useToast } from '../common/ToastProvider';
import { useGameStore } from '../../state/gameStore';
import { FinancesStadiumTab } from './finances/FinancesStadiumTab';
import { FinanceConfirmModal, ConfirmModalState } from './finances/FinancesModals';

interface StadiumScreenProps {
    gameState: GameState;
    dispatch: React.Dispatch<GameAction>;
    onNavigate?: (screen: Screen) => void;
}

export const StadiumScreen: React.FC<StadiumScreenProps> = ({ gameState, dispatch, onNavigate }) => {
    const { stadium, finances, team } = gameState;
    const { showToast } = useToast();
    const setActiveScreen = useGameStore(s => s.setActiveScreen);
    const nav = onNavigate || setActiveScreen;
    const [confirmModal, setConfirmModal] = useState<ConfirmModalState | null>(null);

    const activeMembers = useMemo(
        () => (gameState.membership || generateClubMembership(team, stadium)).activeMembers,
        [gameState.membership, team, stadium]
    );
    const prestigeScore = useMemo(
        () => getLiveClubPrestigeScore({
            team,
            seasonHistory: gameState.seasonHistory,
            leagueTables: gameState.leagueTables,
        }),
        [team, gameState.seasonHistory, gameState.leagueTables]
    );

    const handleExpandStadium = useCallback(() => {
        const plan = evaluateStadiumExpansionPlan({
            stadium,
            team,
            activeMembers,
            prestigeScore,
        });
        if (plan.isMaxReached || !plan.canStart) return;

        setConfirmModal({
            title: plan.trancheName,
            message: `¿Iniciar ampliación de ${stadium.name} a ${plan.nextCapacity.toLocaleString()} espectadores por ${formatCurrency(plan.cost)}? Tomará ${plan.buildWeeks} semanas de obra.`,
            confirmText: 'Iniciar Obras',
            onConfirm: () => {
                dispatch({ type: 'EXPAND_STADIUM' });
                showToast(`Obras de ampliación iniciadas (${plan.buildWeeks} semanas).`, 'success');
            }
        });
    }, [dispatch, stadium, team, activeMembers, prestigeScore, showToast]);

    const handleUpgradeFacility = useCallback((cost: number) => {
        const nextLevel = stadium.facilityLevel + 1;
        const weeks = getFacilityUpgradeBuildWeeks(nextLevel);
        setConfirmModal({
            title: `Modernizar Estadio a Nivel ${nextLevel}`,
            message: `¿Iniciar obras de infraestructura y palcos VIP al Nivel ${nextLevel}/10 por ${formatCurrency(cost)}? Tomará ${weeks} semanas (+8% taquilla).`,
            confirmText: 'Aprobar Inversión',
            onConfirm: () => {
                dispatch({ type: 'UPGRADE_FACILITY', payload: { cost } });
                showToast(`Modernización al Nivel ${nextLevel} iniciada (${weeks} semanas).`, 'success');
            }
        });
    }, [dispatch, stadium.facilityLevel, showToast]);

    const handleUnlockStadiumProject = useCallback((project: 'land_acquisition' | 'coliseum_project', cost: number, label: string) => {
        setConfirmModal({
            title: label,
            message: `¿Aprobar la inversión institucional de ${formatCurrency(cost)} para "${label}"? Habilitará el siguiente tramo de ampliación del estadio.`,
            confirmText: 'Aprobar Proyecto',
            onConfirm: () => {
                dispatch({ type: 'UNLOCK_STADIUM_PROJECT', payload: { project } });
                showToast(`${label} aprobado.`, 'success');
            }
        });
    }, [dispatch, showToast]);

    const handleUpgradeClubComplex = useCallback((complex: ClubFacilityKey, cost: number, nextLevel: number, buildWeeks: number) => {
        const meta = CLUB_COMPLEX_META[complex];
        setConfirmModal({
            title: `${meta.title} · Nivel ${nextLevel}/10`,
            message: `¿Aprobar inversión de ${formatCurrency(cost)} para ampliar ${meta.title} al Nivel ${nextLevel}? Obra estimada: ${buildWeeks} semanas.`,
            confirmText: 'Iniciar Obra',
            onConfirm: () => {
                dispatch({ type: 'UPGRADE_CLUB_COMPLEX', payload: { complex } });
                showToast(`Obra en ${meta.title} iniciada (${buildWeeks} semanas).`, 'success');
            }
        });
    }, [dispatch, showToast]);

    return (
        <div className="p-3 sm:p-5 md:p-6 space-y-4 pb-24 animate-fade-in max-w-5xl mx-auto">
            <header className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                    <button
                        onClick={() => nav(Screen.Club)}
                        className="w-9 h-9 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 flex items-center justify-center text-slate-300 hover:text-white shrink-0 cursor-pointer"
                        title="Volver al Club"
                    >
                        <ArrowLeft className="w-4 h-4" />
                    </button>
                    <div className="min-w-0">
                        <h1 className="text-lg sm:text-xl font-black text-white tracking-tight truncate">Infraestructura y Patrimonio</h1>
                        <span className="text-[11px] font-bold text-slate-400 truncate block">
                            {stadium.name} · {stadium.capacity.toLocaleString()} asientos · Nivel {stadium.facilityLevel}/10
                        </span>
                    </div>
                </div>
                <div className="px-3 py-2 rounded-2xl bg-[#0D1220] border border-white/10 text-right shrink-0">
                    <span className="text-[9px] text-slate-500 font-bold uppercase tracking-wider block leading-none mb-1">Tesorería</span>
                    <span className={`text-sm font-black leading-none tabular-nums ${finances.balance >= 0 ? 'text-[var(--apex-gold)]' : 'text-rose-400'}`}>
                        {formatCurrencyShort(finances.balance)}
                    </span>
                </div>
            </header>

            <FinancesStadiumTab
                stadium={stadium}
                team={team}
                balance={finances.balance}
                activeMembers={activeMembers}
                prestigeScore={prestigeScore}
                onRequestExpand={handleExpandStadium}
                onRequestUpgradeFacility={handleUpgradeFacility}
                onRequestUnlockProject={handleUnlockStadiumProject}
                onRequestUpgradeComplex={handleUpgradeClubComplex}
            />

            <FinanceConfirmModal
                modalState={confirmModal}
                onClose={() => setConfirmModal(null)}
            />
        </div>
    );
};
