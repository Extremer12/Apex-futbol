import React, { useState, useMemo, useCallback, useEffect } from 'react';
import { GameState, Sponsor, BankLoan, TicketPolicy, MembershipPolicy, ClubDirectives, Player, PreseasonTourKey } from '../../types';
import { GameAction } from '../../state/reducer';
import { formatCurrency, formatCurrencyShort } from '../../utils';
import {
    CLUB_COMPLEX_META,
    ClubFacilityKey,
    calculateFinancialBreakdown,
    getNetWeeklyIncome,
    getAvailableLoans,
    evaluateFinancialHealth,
    evaluateClubFfpSnapshot,
    resolveInternationalCompetitionFlags,
    evaluateStadiumExpansionPlan,
    getFacilityUpgradeBuildWeeks,
    computeBudgetSafetyReserve,
    computeInitialWageBudget,
    getCreditLimit
} from '../../services/economy';
import { getLiveClubPrestigeScore } from '../../services/clubPrestigeEngine';
import { ContractRenewalModal } from '../ui/ContractRenewalModal';
import { SPONSOR_REFRESH_COOLDOWN_WEEKS } from '../../state/reducers/economyReducer';
import { generateClubMembership, MEMBERSHIP_POLICY_META } from '../../services/membership';
import { AlertTriangle } from 'lucide-react';
import { useToast } from '../common/ToastProvider';
import { TabKey } from './finances/financesUiTypes';
import { FinancesOverviewTab } from './finances/FinancesOverviewTab';
import { FinancesSponsorsTab } from './finances/FinancesSponsorsTab';
import { FinancesStrategyTab } from './finances/FinancesStrategyTab';
import { FinancesBankingTab } from './finances/FinancesBankingTab';
import { FinancesStadiumTab } from './finances/FinancesStadiumTab';
import {
    SponsorNegotiationModal,
    SponsorTerminationModal,
    FinanceConfirmModal,
    ConfirmModalState
} from './finances/FinancesModals';

interface FinancesScreenProps {
    gameState: GameState;
    dispatch: React.Dispatch<GameAction>;
    initialTab?: TabKey;
}

export const FinancesScreen: React.FC<FinancesScreenProps> = React.memo(({ gameState, dispatch, initialTab }) => {
    const { finances, stadium, sponsors, availableSponsors, team, leagueTables, scouts = [] } = gameState;
    const { showToast } = useToast();

    const [activeTab, setActiveTab] = useState<TabKey>(initialTab || 'overview');
    useEffect(() => {
        if (initialTab) setActiveTab(initialTab);
    }, [initialTab]);
    const [negotiatingSponsor, setNegotiatingSponsor] = useState<Sponsor | null>(null);
    const [terminatingSponsor, setTerminatingSponsor] = useState<Sponsor | null>(null);
    const [confirmModal, setConfirmModal] = useState<ConfirmModalState | null>(null);
    const [renewingPlayer, setRenewingPlayer] = useState<Player | null>(null);

    const playerTable = leagueTables[team.leagueId] || [];
    const playerPosition = playerTable.find(row => row.teamId === team.id)?.position || 10;

    const isMidweekTurn = gameState.currentTurn === 'midweek';
    const currentMatch = gameState.schedule?.find(m =>
        m.week === gameState.currentWeek &&
        Boolean(m.isMidweek) === isMidweekTurn &&
        (m.homeTeamId === team.id || m.awayTeamId === team.id)
    );
    const wasHomeMatch = currentMatch?.homeTeamId === team.id;

    const activeMembership = useMemo(
        () => gameState.membership || generateClubMembership(team, stadium),
        [gameState.membership, team, stadium]
    );
    const membershipPolicy: MembershipPolicy = finances.membershipPolicy || 'standard';
    const committedWages = useMemo(() => team.squad.reduce((sum, p) => sum + (p.wage || 0), 0), [team.squad]);
    const fallbackWageBudget = useMemo(() => computeInitialWageBudget(team, team.leagueId), [team]);
    const wageBudget = finances.wageBudget ?? fallbackWageBudget;

    const prestigeScore = useMemo(() => getLiveClubPrestigeScore({
        team,
        seasonHistory: gameState.seasonHistory,
        leagueTables,
    }), [team, gameState.seasonHistory, leagueTables]);
    const safetyReserve = useMemo(() => computeBudgetSafetyReserve(team), [team]);

    const { isPlayingContinental, isPlayingCwc } = useMemo(
        () => resolveInternationalCompetitionFlags(gameState.cups, team.id),
        [gameState.cups, team.id]
    );

    const breakdown = useMemo(() => {
        return calculateFinancialBreakdown(
            team,
            stadium,
            sponsors,
            playerPosition,
            { bought: 0, sold: 0 },
            wasHomeMatch,
            team.leagueId,
            finances.ticketPolicy || 'standard',
            finances.activeLoans || [],
            finances.clubDirectives,
            scouts,
            gameState.playerProfile?.style,
            activeMembership,
            membershipPolicy,
            {
                didWinMatch: Boolean(finances.breakdown?.winBonusExpenses && finances.breakdown.winBonusExpenses > 0),
                isCupMatch: Boolean(currentMatch?.isCupMatch),
                prestigeScore,
                isPlayingContinental,
                isPlayingCwc,
                activeEventEffects: finances.activeEventEffects
            }
        );
    }, [team, stadium, sponsors, playerPosition, wasHomeMatch, currentMatch?.isCupMatch, finances.ticketPolicy, finances.activeLoans, finances.clubDirectives, finances.breakdown?.winBonusExpenses, finances.activeEventEffects, scouts, gameState.playerProfile?.style, activeMembership, membershipPolicy, prestigeScore, isPlayingContinental, isPlayingCwc]);

    const breakdownWithoutMatchday = useMemo(() => {
        return calculateFinancialBreakdown(
            team,
            stadium,
            sponsors,
            playerPosition,
            { bought: 0, sold: 0 },
            false,
            team.leagueId,
            finances.ticketPolicy || 'standard',
            finances.activeLoans || [],
            finances.clubDirectives,
            scouts,
            gameState.playerProfile?.style,
            activeMembership,
            membershipPolicy,
            {
                prestigeScore,
                isPlayingContinental,
                isPlayingCwc,
                activeEventEffects: finances.activeEventEffects
            }
        );
    }, [team, stadium, sponsors, playerPosition, finances.ticketPolicy, finances.activeLoans, finances.clubDirectives, finances.activeEventEffects, scouts, gameState.playerProfile?.style, activeMembership, membershipPolicy, prestigeScore, isPlayingContinental, isPlayingCwc]);

    const netIncome = useMemo(() => getNetWeeklyIncome(breakdown), [breakdown]);
    const netIncomeWithoutMatchday = useMemo(() => getNetWeeklyIncome(breakdownWithoutMatchday), [breakdownWithoutMatchday]);

    const health = useMemo(() => {
        return evaluateFinancialHealth(
            finances,
            netIncome,
            Math.max(1, 40 - (gameState.currentWeek || 0)),
            team.leagueId
        );
    }, [finances, netIncome, gameState.currentWeek, team.leagueId]);

    const ffpState = useMemo(() => {
        if (finances.ffp) return finances.ffp;
        return evaluateClubFfpSnapshot({
            ...gameState,
            prestigeScore,
        }, false).ffp;
    }, [finances.ffp, gameState, prestigeScore]);

    const expiringPlayers = useMemo(() => {
        return [...(team.squad || []), ...(gameState.youthAcademy || [])]
            .filter(p => (p.contractYears || 0) <= 1)
            .sort((a, b) => (a.contractYears || 0) - (b.contractYears || 0) || b.rating - a.rating);
    }, [team.squad, gameState.youthAcademy]);

    const availableLoanOffers = useMemo(() => getAvailableLoans(team, team.leagueId, health.grade), [team, health.grade]);
    const creditLimit = useMemo(() => getCreditLimit(team, team.leagueId, health.grade), [team, health.grade]);
    const totalDebt = useMemo(() => (finances.activeLoans || []).reduce((sum, l) => sum + (l.remainingAmount || 0), 0), [finances.activeLoans]);
    const sponsorCooldownRemaining = gameState.lastSponsorMarketRefreshWeek !== undefined
        ? Math.max(0, SPONSOR_REFRESH_COOLDOWN_WEEKS - Math.max(0, (gameState.currentWeek || 0) - gameState.lastSponsorMarketRefreshWeek))
        : 0;

    const handleSetTicketPolicy = useCallback((policy: TicketPolicy) => {
        dispatch({ type: 'SET_TICKET_POLICY', payload: { policy } });
        const labels: Record<TicketPolicy, string> = {
            cheap: 'Precios Populares',
            standard: 'Tarifa Estándar',
            premium: 'Pase Prémium'
        };
        showToast(`Política de entradas: ${labels[policy]}`, 'info');
    }, [dispatch, showToast]);

    const handleSetMembershipPolicy = useCallback((policy: MembershipPolicy) => {
        dispatch({ type: 'SET_MEMBERSHIP_POLICY', payload: { policy } });
        showToast(`Cuota social: ${MEMBERSHIP_POLICY_META[policy].label}`, 'info');
    }, [dispatch, showToast]);

    const handleSetBudgetAllocation = useCallback((nextTransferBudget: number, nextWageBudget: number) => {
        dispatch({
            type: 'SET_BUDGET_ALLOCATION',
            payload: { transferBudget: nextTransferBudget, wageBudget: nextWageBudget }
        });
        showToast(`Reparto actualizado: Fichajes ${formatCurrencyShort(nextTransferBudget)}`, 'success');
    }, [dispatch, showToast]);

    const handleUpdateDirectives = useCallback((updates: Partial<ClubDirectives>) => {
        dispatch({ type: 'UPDATE_CLUB_DIRECTIVES', payload: updates });
        showToast('Directivas institucionales actualizadas.', 'success');
    }, [dispatch, showToast]);

    const handleRefreshMarket = useCallback(() => {
        if (sponsorCooldownRemaining > 0) {
            showToast(`Mercado en enfriamiento. Disponible en ${sponsorCooldownRemaining} sem.`, 'info');
            return;
        }
        dispatch({ type: 'REFRESH_SPONSOR_MARKET' });
        showToast('Mercado de patrocinios renovado.', 'info');
    }, [dispatch, showToast, sponsorCooldownRemaining]);

    const handleAcceptSponsor = useCallback((
        sponsorId: string,
        negotiatedIncome: number,
        customSigningBonus: number,
        fanImpact: number,
        bonus?: Sponsor['bonus'],
        clauses?: string[],
        performanceCommitment?: boolean
    ) => {
        dispatch({
            type: 'ACCEPT_SPONSOR',
            payload: { sponsorId, negotiatedIncome, customSigningBonus, fanImpact, bonus, clauses, performanceCommitment }
        });
        showToast('Contrato de patrocinio firmado.', 'success');
    }, [dispatch, showToast]);

    const handleRejectSponsor = useCallback((sponsorId: string) => {
        dispatch({ type: 'REMOVE_SPONSOR_OFFER', payload: { sponsorId } });
    }, [dispatch]);

    const handleConfirmTermination = useCallback((sponsor: Sponsor, indemnityCost: number) => {
        dispatch({ type: 'TERMINATE_SPONSOR', payload: { sponsorId: sponsor.id, indemnityCost } });
        showToast(`Contrato con ${sponsor.name} rescindido.`, 'info');
        setTerminatingSponsor(null);
    }, [dispatch, showToast]);

    const handleTakeLoan = useCallback((loan: BankLoan) => {
        setConfirmModal({
            title: 'Solicitar Crédito',
            message: `¿Solicitar "${loan.name}" por ${formatCurrency(loan.principal)}? Cuota semanal de ${formatCurrency(loan.weeklyPayment)} durante ${loan.remainingWeeks} semanas.`,
            confirmText: 'Solicitar Fondos',
            onConfirm: () => {
                dispatch({ type: 'TAKE_LOAN', payload: { loan } });
                showToast(`Crédito aprobado: +${formatCurrencyShort(loan.principal)}`, 'success');
            }
        });
    }, [dispatch, showToast]);

    const handleRepayLoan = useCallback((loan: BankLoan) => {
        setConfirmModal({
            title: 'Liquidar Préstamo',
            message: `¿Cancelar "${loan.name}" abonando ${formatCurrency(loan.remainingAmount)}? Se eliminará la cuota semanal de ${formatCurrency(loan.weeklyPayment)}.`,
            confirmText: 'Liquidar Deuda',
            confirmColor: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
            onConfirm: () => {
                dispatch({ type: 'REPAY_LOAN', payload: { loanId: loan.id } });
                showToast('Préstamo liquidado.', 'success');
            }
        });
    }, [dispatch, showToast]);

    const handleInjectCashToBudget = useCallback((amount: number, target: 'transfers' | 'wages') => {
        if (amount <= 0) return;
        dispatch({ type: 'INJECT_CASH_TO_BUDGET', payload: { amount, target } });
        showToast(
            `Capital liberado hacia ${target === 'transfers' ? 'Fichajes' : 'Masa Salarial'}: +${formatCurrencyShort(amount)}`,
            'success'
        );
    }, [dispatch, showToast]);

    const handleRunPreseasonTour = useCallback((tour: PreseasonTourKey, payout: number, title: string) => {
        setConfirmModal({
            title,
            message: `¿Confirmar ${title}? Ingresará ${formatCurrency(payout)} netos a la tesorería del club esta temporada.`,
            confirmText: 'Confirmar Gira',
            confirmColor: 'bg-emerald-500 hover:bg-emerald-400 text-slate-950',
            onConfirm: () => {
                dispatch({ type: 'RUN_PRESEASON_TOUR', payload: { tour } });
                showToast(`${title} confirmada: +${formatCurrencyShort(payout)}`, 'success');
            }
        });
    }, [dispatch, showToast]);

    const handleHostStadiumEvent = useCallback((payout: number) => {
        setConfirmModal({
            title: 'Eventos No Deportivos en Estadio',
            message: `¿Habilitar la agenda de conciertos y eventos internacionales en ${stadium.name}? Ingreso neto estimado: ${formatCurrency(payout)}.`,
            confirmText: 'Aprobar Agenda',
            confirmColor: 'bg-purple-600 hover:bg-purple-500 text-white',
            onConfirm: () => {
                dispatch({ type: 'HOST_STADIUM_EVENT' });
                showToast(`Eventos en estadio aprobados: +${formatCurrencyShort(payout)}`, 'success');
            }
        });
    }, [dispatch, stadium.name, showToast]);

    const handleExpandStadium = useCallback(() => {
        const plan = evaluateStadiumExpansionPlan({
            stadium,
            team,
            activeMembers: activeMembership.activeMembers,
            prestigeScore,
        });
        if (plan.isMaxReached || !plan.canStart) return;

        setConfirmModal({
            title: plan.trancheName,
            message: `¿Iniciar ampliación de ${stadium.name} a ${plan.nextCapacity.toLocaleString()} espectadores por ${formatCurrency(plan.cost)}? Las obras tomarán ${plan.buildWeeks} semanas.`,
            confirmText: 'Iniciar Obras',
            onConfirm: () => {
                dispatch({ type: 'EXPAND_STADIUM' });
                showToast(`Obras de ampliación iniciadas (${plan.buildWeeks} semanas).`, 'success');
            }
        });
    }, [dispatch, stadium, team, activeMembership.activeMembers, prestigeScore, showToast]);

    const handleUpgradeFacility = useCallback((cost: number) => {
        const nextLevel = stadium.facilityLevel + 1;
        const weeks = getFacilityUpgradeBuildWeeks(nextLevel);
        setConfirmModal({
            title: `Modernizar Estadio a Nivel ${nextLevel}`,
            message: `¿Iniciar obras de infraestructura y palcos VIP al Nivel ${nextLevel}/10 por ${formatCurrency(cost)}? Tomará ${weeks} semanas (+8% recaudación).`,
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

    const freeSponsorSlots = Math.max(0, 4 - sponsors.length);
    const activeLoansCount = (finances.activeLoans || []).length;

    return (
        <div className="p-3 sm:p-5 md:p-6 space-y-3 sm:space-y-4 pb-24 animate-fade-in max-w-5xl mx-auto">
            {/* 1. COMPACT HEADER (matching Squad & Transfers) */}
            <header className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                    <h1 className="text-lg sm:text-xl font-black text-white tracking-tight">Finanzas</h1>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-300 truncate">
                        {team.name} · Solvencia {health.grade} · {ffpState.status === 'compliant' ? 'Fair Play OK' : ffpState.status === 'warning' ? 'Advertencia FFP' : ffpState.status === 'embargo' ? 'Embargo FFP' : 'Ultimátum FFP'}
                    </span>
                </div>
                <div className="px-3 py-2 rounded-2xl bg-[#0D1220] border border-white/10 text-right shrink-0">
                    <span className="text-xs text-slate-300 font-bold uppercase tracking-wider block leading-none mb-1">Tesorería</span>
                    <span className={`text-sm font-black leading-none tabular-nums ${finances.balance >= 0 ? 'text-[var(--apex-gold)]' : 'text-rose-400'}`}>
                        {formatCurrencyShort(finances.balance)}
                    </span>
                </div>
            </header>

            {/* 2. STICKY TABS */}
            <nav className="sticky top-0 z-20 -mx-3 sm:mx-0 px-3 sm:px-0 py-1.5 bg-[var(--apex-darker,#070A13)]/95 backdrop-blur">
                <div className="flex sm:grid sm:grid-cols-5 gap-1 p-1 bg-white/5 rounded-2xl overflow-x-auto no-scrollbar">
                    {([
                        { id: 'overview', label: 'Resumen', badge: 0 },
                        { id: 'sponsors', label: 'Comercial', badge: freeSponsorSlots },
                        { id: 'strategy', label: 'Estrategia', badge: 0 },
                        { id: 'banking', label: 'Banca', badge: activeLoansCount },
                        { id: 'stadium', label: 'Infraestructura', badge: 0 },
                    ] as const).map(t => (
                        <button
                            key={t.id}
                            onClick={() => setActiveTab(t.id)}
                            className={`relative h-10 px-3 sm:px-2 rounded-xl text-xs sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                                activeTab === t.id ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            <span>{t.label}</span>
                            {t.badge > 0 && (
                                <span className={`min-w-[18px] h-[18px] px-1 rounded-full text-[10px] font-black flex items-center justify-center ${
                                    activeTab === t.id ? 'bg-slate-950 text-[var(--apex-gold)]' : 'bg-white/15 text-white'
                                }`}>
                                    {t.badge}
                                </span>
                            )}
                        </button>
                    ))}
                </div>
            </nav>

            {/* Active FFP & Negative Balance Alert */}
            {(ffpState.status !== 'compliant' || finances.balance < 0) && (
                <div className={`apex-card p-3.5 rounded-2xl flex items-start justify-between gap-3 ${
                    ffpState.status === 'warning' && finances.balance >= 0
                        ? 'border-amber-500/40 bg-amber-950/20'
                        : 'border-rose-500/45 bg-rose-950/25'
                }`}>
                    <div className="flex items-start gap-3 min-w-0">
                        <AlertTriangle className={`w-4 h-4 shrink-0 mt-0.5 ${
                            ffpState.status === 'warning' && finances.balance >= 0 ? 'text-amber-400' : 'text-rose-400'
                        }`} />
                        <div className="text-xs min-w-0">
                            <span className={`font-black uppercase tracking-wider block ${
                                ffpState.status === 'warning' && finances.balance >= 0 ? 'text-amber-300' : 'text-rose-400'
                            }`}>
                                {ffpState.status === 'ultimatum'
                                    ? `Ultimátum de Solvencia (${ffpState.ultimatumWeeksLeft ?? 3} sem restantes)`
                                    : ffpState.status === 'embargo'
                                        ? 'Embargo de Fichajes FFP Activo'
                                        : ffpState.status === 'warning'
                                            ? `Advertencia de Fair Play Financiero (Sem. ${ffpState.consecutiveViolationWeeks})`
                                            : `Déficit Crítico (${formatCurrency(finances.balance)})`}
                            </span>
                            <span className="text-slate-300">
                                {ffpState.reason || 'Reasigna presupuesto en Estrategia, vende jugadores o busca liquidez en Banca.'}
                            </span>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setActiveTab('banking')}
                        className="px-2.5 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-[10px] font-black uppercase tracking-wider text-white shrink-0 cursor-pointer"
                    >
                        Sanear
                    </button>
                </div>
            )}

            {/* 3. TAB CONTENT */}
            {activeTab === 'overview' && (
                <FinancesOverviewTab
                    balance={finances.balance}
                    transferBudget={finances.transferBudget}
                    wageBudget={wageBudget}
                    committedWages={committedWages}
                    safetyReserve={safetyReserve}
                    netIncome={netIncome}
                    netIncomeWithoutMatchday={netIncomeWithoutMatchday}
                    totalDebt={totalDebt}
                    activeLoansCount={activeLoansCount}
                    breakdown={breakdown}
                    health={health}
                    ffp={ffpState}
                    ledger={finances.ledger || []}
                    expiringPlayers={expiringPlayers}
                    balanceHistory={finances.balanceHistory || []}
                    membership={activeMembership}
                    membershipPolicy={membershipPolicy}
                    fanApprovalRating={gameState.fanApproval?.rating ?? 60}
                    onSetBudgetAllocation={handleSetBudgetAllocation}
                    onInjectCashToBudget={handleInjectCashToBudget}
                    onRenewPlayerContract={(player) => setRenewingPlayer(player)}
                    onNavigateToStrategy={() => setActiveTab('strategy')}
                    onNavigateToBanking={() => setActiveTab('banking')}
                />
            )}

            {activeTab === 'sponsors' && (
                <FinancesSponsorsTab
                    sponsors={sponsors}
                    availableSponsors={availableSponsors}
                    refreshCooldownWeeks={sponsorCooldownRemaining}
                    onStartNegotiation={setNegotiatingSponsor}
                    onRequestTermination={setTerminatingSponsor}
                    onRefreshMarket={handleRefreshMarket}
                />
            )}

            {activeTab === 'strategy' && (
                <FinancesStrategyTab
                    stadium={stadium}
                    membership={activeMembership}
                    currentPolicy={finances.ticketPolicy || 'standard'}
                    currentMembershipPolicy={membershipPolicy}
                    directives={finances.clubDirectives}
                    balance={finances.balance}
                    transferBudget={finances.transferBudget}
                    wageBudget={wageBudget}
                    committedWages={committedWages}
                    safetyReserve={safetyReserve}
                    leagueId={team.leagueId}
                    season={gameState.season}
                    prestigeScore={prestigeScore}
                    preseasonTourDone={finances.preseasonTourSeason === gameState.season}
                    stadiumEventDone={finances.stadiumEventSeason === gameState.season}
                    onSetTicketPolicy={handleSetTicketPolicy}
                    onSetMembershipPolicy={handleSetMembershipPolicy}
                    onSetBudgetAllocation={handleSetBudgetAllocation}
                    onInjectCashToBudget={handleInjectCashToBudget}
                    onUpdateDirectives={handleUpdateDirectives}
                    onRunPreseasonTour={handleRunPreseasonTour}
                    onHostStadiumEvent={handleHostStadiumEvent}
                />
            )}

            {activeTab === 'banking' && (
                <FinancesBankingTab
                    activeLoans={finances.activeLoans || []}
                    availableLoans={availableLoanOffers}
                    balance={finances.balance}
                    creditLimit={creditLimit}
                    healthGrade={health.grade}
                    onRequestTakeLoan={handleTakeLoan}
                    onRequestRepayLoan={handleRepayLoan}
                />
            )}

            {activeTab === 'stadium' && (
                <FinancesStadiumTab
                    stadium={stadium}
                    team={team}
                    balance={finances.balance}
                    activeMembers={activeMembership.activeMembers}
                    prestigeScore={prestigeScore}
                    gameMode={gameState.gameMode}
                    onRequestExpand={handleExpandStadium}
                    onRequestUpgradeFacility={handleUpgradeFacility}
                    onRequestUnlockProject={handleUnlockStadiumProject}
                    onRequestUpgradeComplex={handleUpgradeClubComplex}
                />
            )}

            {/* Modals */}
            <SponsorNegotiationModal
                sponsor={negotiatingSponsor}
                onClose={() => setNegotiatingSponsor(null)}
                onAccept={handleAcceptSponsor}
                onRejectOffer={handleRejectSponsor}
            />

            <SponsorTerminationModal
                sponsor={terminatingSponsor}
                balance={finances.balance}
                onClose={() => setTerminatingSponsor(null)}
                onConfirm={handleConfirmTermination}
            />

            <FinanceConfirmModal
                modalState={confirmModal}
                onClose={() => setConfirmModal(null)}
            />

            {renewingPlayer && (
                <ContractRenewalModal
                    open={Boolean(renewingPlayer)}
                    player={renewingPlayer}
                    team={team}
                    balance={finances.balance}
                    wageBudget={wageBudget}
                    isInFirstTeam={team.squad.some(p => p.id === renewingPlayer.id)}
                    gameMode={gameState.gameMode}
                    dispatch={dispatch}
                    onRenewed={(msg) => showToast(msg, 'success')}
                    onClose={() => setRenewingPlayer(null)}
                />
            )}
        </div>
    );
});
