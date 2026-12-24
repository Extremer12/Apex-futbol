import React, { useState, useMemo, useEffect } from 'react';
import { GameState, Player, SquadRole, Offer } from '../../types';
import { GameAction } from '../../state/reducer';
import { useGameStore } from '../../state/gameStore';
import { getAvailableMarketPlayers, getGlobalPlayerIndex } from '../../services/playerIndex';
import { generateCounterOfferDecision } from '../../services/gameLogic';
import { computeInitialWageBudget } from '../../services/economy';
import {
    formatCurrency,
    formatWeeklyWage,
    formatTransferFee,
    normalizeMonetaryValue,
    isTransferWindowOpen,
    getNextTransferWindow,
    isExtraordinaryCwcTransferWindowOpen
} from '../../utils';
import {
    Clock,
    ShieldAlert,
    Sliders,
    Trophy,
    X
} from 'lucide-react';
import { useToast } from '../common/ToastProvider';
import { playCashTransfer } from '../../services/soundService';
import {
    canRegisterInFirstTeam
} from '../../services/squadRules';

import { TransfersMarketTab, CategoryFilter, SortOption } from './transfers/TransfersMarketTab';
import { TransfersOffersTab } from './transfers/TransfersOffersTab';
import { TransfersSquadTab } from './transfers/TransfersSquadTab';
import { TransferNegotiationModal } from './transfers/TransferNegotiationModal';
import { CounterOfferModal } from './transfers/CounterOfferModal';
import { Modal } from '../ui/Modal';

interface TransfersScreenProps {
    gameState?: GameState;
    dispatch?: React.Dispatch<GameAction>;
}

type MarketTab = 'MARKET' | 'MY_SQUAD' | 'OFFERS';

export const TransfersScreen: React.FC<TransfersScreenProps> = ({
    gameState: propGameState,
    dispatch: propDispatch
}) => {
    const storeGameState = useGameStore(s => s.gameState);
    const storeDispatch = useGameStore(s => s.dispatch);
    const gameState = propGameState || storeGameState;
    const dispatch = propDispatch || storeDispatch;

    if (!gameState) return null;

    const { allTeams, team: myTeam, finances, incomingOffers } = gameState;
    const { showToast } = useToast();

    // Navigation & Tabs
    const [activeTab, setActiveTab] = useState<MarketTab>('MARKET');

    // Filters for Market Tab
    const [filterName, setFilterName] = useState('');
    const [filterPos, setFilterPos] = useState<'ALL' | Player['position']>('ALL');
    const [filterCategory, setFilterCategory] = useState<CategoryFilter>('ALL');
    const [sortOption, setSortOption] = useState<SortOption>('rating');
    const [currentPage, setCurrentPage] = useState(1);

    // Active Negotiation Modal
    const [negotiatingPlayer, setNegotiatingPlayer] = useState<Player | null>(null);

    // Incoming offers counter-offer modal
    const [counterOfferModal, setCounterOfferModal] = useState<{ offer: Offer; player: Player; buyer: any } | null>(null);
    const [counterValue, setCounterValue] = useState<number>(0);
    const [isEvaluatingCounter, setIsEvaluatingCounter] = useState(false);

    // Financial normalization & honest pool limits
    const normBudget = useMemo(() => normalizeMonetaryValue(finances.transferBudget, 0), [finances.transferBudget]);
    const normBalance = useMemo(() => normalizeMonetaryValue(finances.balance, 0), [finances.balance]);
    const committedWages = useMemo(() => myTeam.squad.reduce((sum, p) => sum + (p.wage || 0), 0), [myTeam.squad]);
    const normWageBudget = useMemo(
        () => finances.wageBudget ?? computeInitialWageBudget(myTeam, myTeam.leagueId),
        [finances.wageBudget, myTeam]
    );
    const totalBudgetPool = Math.max(committedWages * 52, normBudget + (normWageBudget * 52));
    const minWageCap = committedWages;
    const maxWageCap = Math.max(minWageCap, Math.floor(totalBudgetPool / 52));

    // Presidential Budget Reallocation Modal (Fichajes ↔ Masa Salarial)
    const [showBudgetModal, setShowBudgetModal] = useState(false);
    const [wageCapDraft, setWageCapDraft] = useState(normWageBudget);

    useEffect(() => {
        if (!showBudgetModal) {
            setWageCapDraft(normWageBudget);
        }
    }, [normWageBudget, showBudgetModal]);

    // O(1) teams index map (reused from global player index)
    const teamsById = useMemo(() => getGlobalPlayerIndex(allTeams).teamsById, [allTeams]);

    // Memoized available market players derived from cached global player index (+ Free Agents pool)
    const { availablePlayers, playerTeamMap, playerSearchById, teamSearchById } = useMemo(
        () => getAvailableMarketPlayers(allTeams, myTeam.id, myTeam.squad, gameState.youthAcademy || [], gameState.freeAgents || []),
        [allTeams, myTeam.id, myTeam.squad, gameState.youthAcademy, gameState.freeAgents]
    );

    const reservePlayers = gameState.youthAcademy || [];
    const ffpEmbargoActive = gameState.gameMode !== 'FREE' && Boolean(finances.ffp?.embargoActive);

    // Start Negotiation
    const startNegotiation = (player: Player) => {
        const unlockWeek = gameState.negotiationLockouts?.[player.id] ?? 0;
        if (unlockWeek > gameState.currentWeek) {
            const weeksLeft = unlockWeek - gameState.currentWeek;
            showToast(`Charlas rotas: el entorno de ${player.name} volverá a escuchar ofertas en ${weeksLeft} sem.`, 'warning');
            return;
        }
        const isClubTransfer = playerTeamMap.has(player.id);
        if (ffpEmbargoActive && isClubTransfer) {
            showToast('Embargo FFP activo: solo puedes incorporar Agentes Libres (€0 sin prima) hasta sanear las finanzas.', 'warning');
            return;
        }
        const regCheck = canRegisterInFirstTeam(
            myTeam.squad,
            reservePlayers,
            player,
            myTeam.leagueId,
            gameState.gameMode
        );
        if (!regCheck.allowed) {
            showToast(regCheck.reason || 'Sin cupos disponibles. Vende o libera jugadores.', 'warning');
            return;
        }
        if (regCheck.reason) {
            showToast(regCheck.reason, 'info');
        }
        const normValue = normalizeMonetaryValue(player.value, 1_000_000);
        setNegotiatingPlayer({ ...player, value: normValue });
    };

    // Finalize Loan In from Negotiation Modal
    const handleFinalizeLoan = (payload: {
        player: Player;
        loanFee: number;
        wageSharePct: number;
        optionToBuyFee?: number;
    }) => {
        const isFreeMode = gameState.gameMode === 'FREE';
        const borrowerWage = Math.max(500, Math.round(((payload.player.wage || 10_000) * payload.wageSharePct) / 100));

        if (!isFreeMode && ffpEmbargoActive && payload.loanFee > 0) {
            showToast('Embargo FFP activo: no puedes abonar cargos de cesión.', 'error');
            return;
        }
        if (payload.loanFee > normBalance || (!isFreeMode && payload.loanFee > normBudget)) {
            showToast('Fondos o presupuesto insuficientes para el cargo de cesión.', 'error');
            return;
        }
        const regCheck = canRegisterInFirstTeam(
            myTeam.squad,
            reservePlayers,
            payload.player,
            myTeam.leagueId,
            gameState.gameMode
        );
        if (!regCheck.allowed) {
            showToast(regCheck.reason || 'Sin cupos disponibles en Primer Equipo ni Reserva.', 'error');
            return;
        }
        if (!isFreeMode && regCheck.target !== 'RESERVE' && committedWages + borrowerWage > normWageBudget) {
            showToast('El porcentaje salarial asumido supera tu tope salarial semanal.', 'error');
            return;
        }

        dispatch({
            type: 'LOAN_IN_PLAYER',
            payload: {
                ...payload,
                forceReserve: regCheck.target === 'RESERVE',
            },
        });
        showToast(`¡${payload.player.name} llega cedido por 1 temporada!`, 'success');
        playCashTransfer();
        setNegotiatingPlayer(null);
    };

    // Finalize Signing from Negotiation Modal
    const handleFinalizeSigning = (payload: {
        player: Player;
        fee: number;
        wage: number;
        contractYears: number;
        role: SquadRole;
        signingBonus: number;
        agentFee?: number;
        releaseClause?: number;
        sellOnPct?: number;
    }) => {
        const totalCashNeeded = payload.fee + payload.signingBonus + (payload.agentFee || 0);
        const isFreeMode = gameState.gameMode === 'FREE';

        if (!isFreeMode && ffpEmbargoActive && totalCashNeeded > 0) {
            showToast("Embargo FFP activo: las operaciones con pago de traspaso o prima están suspendidas.", 'error');
            return;
        }
        if (totalCashNeeded > normBalance) {
            showToast("El saldo total en tesorería del club no cubre el desembolso inicial de la operación.", 'error');
            return;
        }
        if (!isFreeMode && totalCashNeeded > normBudget) {
            showToast("Supera el presupuesto autorizado de fichajes. Reasigna margen desde Salarios o vende jugadores.", 'error');
            return;
        }

        const regCheck = canRegisterInFirstTeam(
            myTeam.squad,
            reservePlayers,
            payload.player,
            myTeam.leagueId,
            gameState.gameMode
        );
        if (!regCheck.allowed) {
            showToast(regCheck.reason || 'Sin cupos disponibles en Primer Equipo ni Reserva.', 'error');
            return;
        }
        if (!isFreeMode && regCheck.target !== 'RESERVE' && committedWages + payload.wage > normWageBudget) {
            showToast("El salario supera el tope salarial semanal autorizado. Ajusta el reparto Fichajes ↔ Salarios.", 'error');
            return;
        }

        dispatch({
            type: 'SIGN_PLAYER',
            payload: {
                player: payload.player,
                fee: payload.fee,
                wage: payload.wage,
                contractYears: payload.contractYears,
                role: payload.role,
                signingBonus: payload.signingBonus,
                agentFee: payload.agentFee,
                releaseClause: payload.releaseClause,
                sellOnPct: payload.sellOnPct,
                forceReserve: regCheck.target === 'RESERVE'
            }
        });

        playCashTransfer();
        setNegotiatingPlayer(null);
    };

    // Incoming Offers Handlers
    const handleAcceptIncomingOffer = (offer: Offer) => {
        dispatch({ type: 'ACCEPT_OFFER', payload: { offerId: offer.id } });
        playCashTransfer();
    };

    const handleRejectIncomingOffer = (offer: Offer) => {
        dispatch({ type: 'REJECT_OFFER', payload: { offerId: offer.id } });
        showToast("Oferta de traspaso rechazada.", 'info');
    };

    const handleRejectPlayerOffers = (playerId: number) => {
        dispatch({ type: 'REJECT_PLAYER_OFFERS', payload: { playerId } });
        showToast("Todas las ofertas por el jugador fueron rechazadas.", 'info');
    };

    const handleClearLowOffers = () => {
        dispatch({ type: 'CLEAR_LOW_OFFERS' });
        showToast("Ofertas por debajo del valor de mercado descartadas.", 'info');
    };

    const handleRejectSpontaneousOffers = () => {
        dispatch({ type: 'REJECT_SPONTANEOUS_OFFERS' });
        showToast("Sondeos por jugadores no transferibles descartados.", 'info');
    };

    const handleToggleUntouchable = (player: Player) => {
        dispatch({ type: 'TOGGLE_UNTOUCHABLE', payload: player });
        showToast(`${player.name} marcado como intransferible.`, 'info');
    };

    const handleOpenCounterOffer = (offer: Offer) => {
        const player = myTeam.squad.find(p => p.id === offer.playerId) || reservePlayers.find(p => p.id === offer.playerId);
        if (!player) return;
        const buyer = teamsById.get(offer.offeringTeamId) || allTeams[0];
        setCounterOfferModal({ offer, player, buyer });
        const initialOffer = normalizeMonetaryValue(offer.offerValue);
        setCounterValue(Math.round((initialOffer * 1.25) / 100_000) * 100_000);
    };

    const handleSendCounterToBuyer = async () => {
        if (!counterOfferModal) return;
        setIsEvaluatingCounter(true);
        const { offer, player, buyer } = counterOfferModal;

        const result = await generateCounterOfferDecision(player, counterValue, offer.offerValue, buyer);
        setIsEvaluatingCounter(false);

        if (result.decision === 'accepted') {
            dispatch({
                type: 'UPDATE_OFFER',
                payload: { ...offer, offerValue: counterValue, status: 'accepted', message: result.message }
            });
            showToast(`¡El ${buyer.name} aceptó la contraoferta de ${formatCurrency(counterValue)}!`, 'success');
            setCounterOfferModal(null);
        } else if (result.decision === 'rejected') {
            dispatch({ type: 'REJECT_OFFER', payload: { offerId: offer.id } });
            showToast(`El ${buyer.name} rompió las negociaciones y retiró la oferta.`, 'warning');
            setCounterOfferModal(null);
        } else {
            const newFee = result.newOfferValue || Math.round((offer.offerValue + counterValue) / 2);
            dispatch({
                type: 'UPDATE_OFFER',
                payload: { ...offer, offerValue: newFee, status: 'negotiating', message: result.message }
            });
            showToast(`El ${buyer.name} contraofertó ${formatCurrency(newFee)}.`, 'info');
            setCounterOfferModal(null);
        }
    };

    const transferWindowContext = {
        season: gameState.season,
        currentDate: gameState.currentDate,
        teamId: myTeam.id,
        clubWorldCup: gameState.cups?.clubWorldCup,
    };
    const marketOpen = isTransferWindowOpen(gameState.currentWeek, transferWindowContext);
    const nextWindow = getNextTransferWindow(gameState.currentWeek, transferWindowContext);
    const extraCwcWindowOpen = isExtraordinaryCwcTransferWindowOpen(gameState.currentWeek, transferWindowContext);

    return (
        <div className="p-3 sm:p-5 md:p-6 space-y-3 sm:space-y-4 pb-24 animate-fade-in max-w-5xl mx-auto">
            {/* 1. CLEAN HEADER */}
            <header className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl font-black text-white tracking-tight">Fichajes</h1>
                    {marketOpen ? (
                        <div className="flex flex-wrap items-center gap-2 mt-0.5">
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" /> Mercado abierto
                            </span>
                            {extraCwcWindowOpen && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-500/15 border border-amber-400/40 text-xs font-black uppercase tracking-wider text-amber-300">
                                    <Trophy className="w-3 h-3 text-amber-400" />
                                    Ventana Extraordinaria FIFA (1–10 Jun · Mundial de Clubes)
                                </span>
                            )}
                        </div>
                    ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-400 mt-0.5">
                            <Clock className="w-3 h-3" /> Cerrado · abre {nextWindow}
                        </span>
                    )}
                </div>
                <button
                    onClick={() => { setWageCapDraft(normWageBudget); setShowBudgetModal(true); }}
                    className="flex items-center gap-2.5 pl-3 pr-2.5 py-2 rounded-2xl bg-[#0D1220] border border-white/10 hover:border-[var(--apex-gold)]/40 text-left cursor-pointer"
                    title="Ajustar reparto Fichajes ↔ Masa Salarial"
                >
                    <div>
                        <span className="text-xs text-slate-300 font-bold uppercase tracking-wider block leading-none mb-1">Presupuesto</span>
                        <span className="text-sm font-black text-[var(--apex-gold)] leading-none">{formatTransferFee(normBudget)}</span>
                    </div>
                    <Sliders className="w-4 h-4 text-slate-300" />
                </button>
            </header>

            {extraCwcWindowOpen && (
                <div className="apex-card p-3.5 rounded-2xl border-amber-500/40 bg-amber-950/20 flex items-start gap-3">
                    <Trophy className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <div className="text-xs">
                        <span className="font-black text-amber-300 uppercase tracking-wider block">
                            Ventana Extraordinaria FIFA · Mundial de Clubes (1–10 Jun)
                        </span>
                        <span className="text-slate-300">
                            Periodo especial habilitado para clubes participantes: inscribe refuerzos antes del debut y reemplaza jugadores cuyo contrato venza el 30 de junio.
                        </span>
                    </div>
                </div>
            )}

            {ffpEmbargoActive && (
                <div className="apex-card p-3.5 rounded-2xl border-rose-500/45 bg-rose-950/25 flex items-start gap-3">
                    <ShieldAlert className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <div className="text-xs">
                        <span className="font-black text-rose-300 uppercase tracking-wider block">
                            Embargo de Fichajes FFP Activo
                        </span>
                        <span className="text-slate-300">
                            Traspasos con coste y primas bloqueados ({finances.ffp?.reason || 'desequilibrio financiero'}). Solo puedes negociar Agentes Libres (€0 sin prima) o vender jugadores para levantar la sanción.
                        </span>
                    </div>
                </div>
            )}

            {/* 2. TABS (sticky) */}
            <nav className="sticky top-0 z-20 -mx-3 sm:mx-0 px-3 sm:px-0 py-1.5 bg-[var(--apex-darker,#070A13)]/95 backdrop-blur">
                <div className="grid grid-cols-3 gap-1 p-1 bg-white/5 rounded-2xl">
                    {([
                        { id: 'MARKET', label: 'Mercado', badge: 0 },
                        { id: 'MY_SQUAD', label: 'Plantilla', badge: myTeam.squad.filter(p => p.isTransferListed).length },
                        { id: 'OFFERS', label: 'Ofertas', badge: incomingOffers.length },
                    ] as const).map(t => (
                        <button key={t.id} onClick={() => setActiveTab(t.id)}
                            className={`relative h-10 rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 ${activeTab === t.id ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                                }`}>
                            {t.label}
                            {t.badge > 0 && (
                                <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-xs font-black flex items-center justify-center ${activeTab === t.id ? 'bg-slate-950 text-[var(--apex-gold)]' : t.id === 'OFFERS' ? 'bg-rose-500 text-white' : 'bg-white/15 text-white'
                                    }`}>{t.badge}</span>
                            )}
                        </button>
                    ))}
                </div>
            </nav>

            {/* 3. ACTIVE TAB CONTENT */}
            {activeTab === 'MARKET' && (
                <TransfersMarketTab
                    gameState={gameState}
                    dispatch={dispatch}
                    marketOpen={marketOpen}
                    allTeams={allTeams}
                    myTeam={myTeam}
                    availablePlayers={availablePlayers}
                    filterName={filterName}
                    setFilterName={setFilterName}
                    filterPos={filterPos}
                    setFilterPos={setFilterPos}
                    filterCategory={filterCategory}
                    setFilterCategory={setFilterCategory}
                    sortOption={sortOption}
                    setSortOption={setSortOption}
                    currentPage={currentPage}
                    setCurrentPage={setCurrentPage}
                    onStartNegotiation={startNegotiation}
                    playerTeamMap={playerTeamMap}
                    playerSearchById={playerSearchById}
                    teamSearchById={teamSearchById}
                />
            )}

            {activeTab === 'MY_SQUAD' && (
                <TransfersSquadTab
                    gameState={gameState}
                    dispatch={dispatch}
                    myTeam={myTeam}
                    onSwitchToOffers={() => setActiveTab('OFFERS')}
                />
            )}

            {activeTab === 'OFFERS' && (
                <TransfersOffersTab
                    incomingOffers={incomingOffers}
                    myTeam={myTeam}
                    reservePlayers={reservePlayers}
                    allTeams={allTeams}
                    onAcceptOffer={handleAcceptIncomingOffer}
                    onRejectOffer={handleRejectIncomingOffer}
                    onRejectPlayerOffers={handleRejectPlayerOffers}
                    onClearLowOffers={handleClearLowOffers}
                    onRejectSpontaneousOffers={handleRejectSpontaneousOffers}
                    onToggleUntouchable={handleToggleUntouchable}
                    onOpenCounterOffer={handleOpenCounterOffer}
                />
            )}

            {/* 4. CLEAN PRESIDENTIAL NEGOTIATION MODAL */}
            {negotiatingPlayer && (
                <TransferNegotiationModal
                    negotiatingPlayer={negotiatingPlayer}
                    sellingTeam={playerTeamMap.get(negotiatingPlayer.id) || allTeams.find(t => t.squad.some(p => p.id === negotiatingPlayer.id))}
                    myTeam={myTeam}
                    gameState={gameState}
                    gameMode={gameState.gameMode}
                    transferBudget={normBudget}
                    clubBalance={normBalance}
                    wageBudget={normWageBudget}
                    committedWages={committedWages}
                    onFinalizeSigning={handleFinalizeSigning}
                    onFinalizeLoan={handleFinalizeLoan}
                    onLockout={(playerId, weeks = 4) => {
                        dispatch({ type: 'RECORD_NEGOTIATION_LOCKOUT', payload: { playerId, weeks } });
                        showToast(`Negociación rota. Reintento disponible en ${weeks} semanas.`, 'warning');
                    }}
                    onClose={() => setNegotiatingPlayer(null)}
                />
            )}

            {/* 5. COUNTER-OFFER MODAL */}
            {counterOfferModal && (
                <CounterOfferModal
                    data={counterOfferModal}
                    counterValue={counterValue}
                    setCounterValue={setCounterValue}
                    isEvaluatingCounter={isEvaluatingCounter}
                    onSendCounterToBuyer={handleSendCounterToBuyer}
                    onClose={() => setCounterOfferModal(null)}
                />
            )}

            {/* 6. PRESIDENTIAL BUDGET ALLOCATION MODAL (ZERO-SUM: FICHAJES ↔ SALARIOS) */}
            <Modal
                isOpen={showBudgetModal}
                onClose={() => setShowBudgetModal(false)}
                title="Reparto Presupuestario del Club"
                maxWidth="max-w-lg"
            >
                {(() => {
                    const clampedWage = Math.max(minWageCap, Math.min(maxWageCap, Math.round(wageCapDraft)));
                    const draftTransfer = Math.max(0, Math.round(totalBudgetPool - (clampedWage * 52)));
                    return (
                <div className="space-y-5">
                    <div className="flex items-center gap-2.5 text-xs text-slate-400">
                        <div className="w-9 h-9 rounded-xl bg-[var(--apex-gold)]/10 border border-[var(--apex-gold)]/30 flex items-center justify-center text-[var(--apex-gold)] shrink-0">
                            <Sliders className="w-4 h-4" />
                        </div>
                        <p>Reequilibra tu margen autorizado entre Fichajes y Tope Salarial sin alterar la caja real.</p>
                    </div>

                    {/* Allocation Preview */}
                    <div className="grid grid-cols-3 gap-2.5 text-center">
                        <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10">
                            <span className="text-xs font-bold text-slate-400 uppercase block">Tesorería Real</span>
                            <span className="text-sm font-black text-white">{formatCurrency(normBalance)}</span>
                        </div>
                        <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10">
                            <span className="text-xs font-bold text-slate-400 uppercase block">Fichajes</span>
                            <span className="text-sm font-black text-[var(--apex-gold)]">{formatCurrency(draftTransfer)}</span>
                        </div>
                        <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10">
                            <span className="text-xs font-bold text-slate-400 uppercase block">Tope Salarial</span>
                            <span className="text-sm font-black text-emerald-400">{formatWeeklyWage(clampedWage)}</span>
                        </div>
                    </div>

                    {/* Slider & Presets */}
                    <div className="space-y-3 p-4 rounded-2xl bg-black/40 border border-white/10">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-300">Margen Salarial Libre:</span>
                            <span className="font-black text-emerald-400">{formatWeeklyWage(Math.max(0, clampedWage - committedWages))}</span>
                        </div>

                        <input
                            type="range"
                            min={minWageCap}
                            max={maxWageCap}
                            step={Math.max(500, Math.round((maxWageCap - minWageCap) / 40) || 500)}
                            value={clampedWage}
                            onChange={(e) => setWageCapDraft(Number(e.target.value))}
                            disabled={maxWageCap <= minWageCap}
                            className="w-full accent-[var(--apex-gold)] cursor-pointer h-2 bg-white/10 rounded-lg appearance-none disabled:opacity-40"
                        />

                        <div className="grid grid-cols-3 gap-2">
                            {[
                                { label: 'Priorizar Fichajes', val: minWageCap },
                                { label: 'Equilibrio 50/50', val: Math.round(minWageCap + (maxWageCap - minWageCap) * 0.5) },
                                { label: 'Priorizar Salarios', val: maxWageCap },
                            ].map(p => (
                                <button
                                    key={p.label}
                                    type="button"
                                    onClick={() => setWageCapDraft(p.val)}
                                    className="py-1.5 px-2 bg-white/5 hover:bg-white/10 rounded-lg text-xs font-bold text-slate-300 border border-white/5 cursor-pointer active:scale-95 transition-all"
                                >
                                    {p.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="flex items-center gap-3 pt-2">
                        <button
                            type="button"
                            onClick={() => setShowBudgetModal(false)}
                            className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white font-bold text-xs uppercase cursor-pointer"
                        >
                            Cancelar
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                dispatch({
                                    type: 'SET_BUDGET_ALLOCATION',
                                    payload: {
                                        transferBudget: draftTransfer,
                                        wageBudget: clampedWage
                                    }
                                });
                                showToast(`Reparto confirmado: ${formatCurrency(draftTransfer)} fichajes · ${formatWeeklyWage(clampedWage)} salarios`, 'success');
                                setShowBudgetModal(false);
                            }}
                            className="flex-1 py-3 rounded-xl bg-[var(--apex-gold)] hover:bg-yellow-400 text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer shadow-lg shadow-[var(--apex-gold)]/20 active:scale-98 transition-all"
                        >
                            Confirmar Reparto
                        </button>
                    </div>
                </div>
                    );
                })()}
            </Modal>
        </div>
    );
};
