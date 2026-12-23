import React, { useState, useMemo, useCallback } from 'react';
import { GameState, Team } from '../../types';
import { GameAction } from '../../state/reducer';
import { formatCurrencyShort } from '../../utils';
import {
    Landmark,
    Trophy,
    Building2,
    Vote,
    Shield,
    GraduationCap,
    Star,
    Flame
} from 'lucide-react';
import { calculateFanApproval } from '../../services/political';
import { computeCanonicalCareerSummary } from '../../services/careerAnalytics';
import {
    calculateBaselinePresidentXp,
    getPresidentLevelInfo,
    getPresidentialStyleModifiers
} from '../../services/presidentialProgression';
import { useToast } from '../common/ToastProvider';
import { ProfileHeroCard } from './profile/ProfileHeroCard';
import { MandatePoliticalTab } from './profile/MandatePoliticalTab';
import { PalmaresTab } from './profile/PalmaresTab';
import { CareerStintsTab } from './profile/CareerStintsTab';
import { ElectionsFutureTab } from './profile/ElectionsFutureTab';
import { StyleSelectionModal, PresidentialStyleItem } from './profile/StyleSelectionModal';
import { EditProfileModal } from './profile/EditProfileModal';
import { DossierExportModal } from '../ui/DossierExportModal';
import { WorldPresidencyMarketModal } from '../gameflow/WorldPresidencyMarketModal';
import {
    applyCareerReputationExitPenalty,
    buildWorldPresidencyMarket,
    getExitReputationDelta,
    getInitialCareerReputation,
} from '../../services/careerReputationEngine';

interface ProfileScreenProps {
    gameState: GameState;
    dispatch: React.Dispatch<GameAction>;
}

const PRESIDENTIAL_STYLES: PresidentialStyleItem[] = [
    {
        id: 'Equilibrado',
        title: 'Equilibrio Institucional',
        desc: 'Prioriza estabilidad presupuestaria, contención de gastos y solidez directiva.',
        perk: getPresidentialStyleModifiers('Equilibrado').perkSummary,
        icon: Shield,
        color: 'text-blue-400',
        bg: 'bg-blue-500/10 border-blue-500/30'
    },
    {
        id: 'Canterano',
        title: 'Formador de Cantera',
        desc: 'Fuerte apuesta por divisiones juveniles para potenciar futuros talentos propios.',
        perk: getPresidentialStyleModifiers('Canterano').perkSummary,
        icon: GraduationCap,
        color: 'text-emerald-400',
        bg: 'bg-emerald-500/10 border-emerald-500/30'
    },
    {
        id: 'Galáctico',
        title: 'Comprador Galáctico',
        desc: 'Maximiza el impacto comercial en marketing y entusiasmo social ante fichajes élite.',
        perk: getPresidentialStyleModifiers('Galáctico').perkSummary,
        icon: Star,
        color: 'text-amber-400',
        bg: 'bg-amber-500/10 border-amber-500/30'
    },
    {
        id: 'Pragmático',
        title: 'Pragmático de Resultados',
        desc: 'El rendimiento deportivo en la cancha acelera tu prestigio dirigencial y confianza.',
        perk: getPresidentialStyleModifiers('Pragmático').perkSummary,
        icon: Flame,
        color: 'text-rose-400',
        bg: 'bg-rose-500/10 border-rose-500/30'
    }
];

export const ProfileScreen: React.FC<ProfileScreenProps> = React.memo(({ gameState, dispatch }) => {
    const { playerProfile: rawProfile, mandate, boardConfidence, electoralPromises, team, season, seasonHistory, allTeams } = gameState;
    const { showToast } = useToast();
    const [activeTab, setActiveTab] = useState<'MANDATE' | 'PALMARES' | 'STINTS' | 'ELECTIONS'>('MANDATE');

    const playerProfile = useMemo(() => {
        let p = rawProfile;
        if ((!p || !p.name) && typeof window !== 'undefined') {
            try {
                const cached = localStorage.getItem('apex_last_player_profile');
                if (cached) {
                    p = { ...JSON.parse(cached), ...p };
                }
            } catch (_) {
                // ignore
            }
        }
        return p;
    }, [rawProfile]);

    const firstName = playerProfile?.firstName || '';
    const lastName = playerProfile?.lastName || '';
    const rawFullName = playerProfile?.name || `${firstName} ${lastName}`.trim() || 'Presidente';
    const fullName = rawFullName.replace(/\bnull\b/gi, '').trim() || 'Presidente';
    const nationality = playerProfile?.nationality || team?.country || 'Argentina';
    const age = playerProfile?.age;
    const profilePhoto = playerProfile?.photo;

    const [showStyleModal, setShowStyleModal] = useState(false);
    const [showEditModal, setShowEditModal] = useState(false);
    const [showDossierModal, setShowDossierModal] = useState(false);
    const [showResignMarketModal, setShowResignMarketModal] = useState(false);

    const selectedStyle = playerProfile?.style || 'Equilibrado';
    const styleMods = useMemo(() => getPresidentialStyleModifiers(selectedStyle), [selectedStyle]);

    // Experience & Progression Level (with retroactive baseline if legacy save had 0 XP)
    const totalXp = useMemo(() => {
        const storedXp = playerProfile?.experience ?? 0;
        if (storedXp > 0) return storedXp;
        return calculateBaselinePresidentXp(gameState);
    }, [playerProfile?.experience, gameState]);

    const currentLevelInfo = useMemo(() => getPresidentLevelInfo(totalXp), [totalXp]);

    // Socios Approval Rating
    const fanApproval = useMemo(() => calculateFanApproval(gameState), [gameState]);

    // Career Stats Computation (canonical selector: league + cups + stints)
    const careerStats = useMemo(() => {
        const summary = computeCanonicalCareerSummary(gameState);
        return {
            totalMatches: summary.totalMatches,
            totalWins: summary.wins,
            totalDraws: summary.draws,
            totalLosses: summary.losses,
            winRate: summary.winRate,
            trophiesCount: summary.currentStintTrophiesCount
        };
    }, [gameState]);

    const mandateYear = mandate?.currentYear || 1;
    const isElectionYear = mandate?.isElectionYear || mandateYear >= 4;

    const currentCareerReputation = gameState.careerReputation ?? getInitialCareerReputation(team);
    const isMidSeason = (gameState.currentWeek || 1) > 4;

    // Multi-country prospective clubs driven by careerReputation
    const prospectiveClubs = useMemo(() => {
        return buildWorldPresidencyMarket(allTeams, team.id, currentCareerReputation)
            .filter(o => o.access !== 'LOCKED')
            .slice(0, 6)
            .map(o => o.club);
    }, [allTeams, team.id, currentCareerReputation]);

    const syncLocalStorageProfile = useCallback((patch: Record<string, unknown>) => {
        if (typeof window === 'undefined') return;
        try {
            const current = playerProfile || { name: 'Presidente' };
            localStorage.setItem('apex_last_player_profile', JSON.stringify({ ...current, ...patch }));
        } catch (_) {
            // ignore quota errors
        }
    }, [playerProfile]);

    const handleSelectStyle = useCallback((styleId: string) => {
        setShowStyleModal(false);
        dispatch({
            type: 'UPDATE_PLAYER_PROFILE',
            payload: { style: styleId }
        });
        syncLocalStorageProfile({ style: styleId });
        showToast(`Estilo actualizado a ${styleId}.`, 'success');
    }, [dispatch, syncLocalStorageProfile, showToast]);

    const handleSaveProfileDetails = useCallback((data: {
        name: string;
        firstName: string;
        lastName: string;
        nationality: string;
        age?: number;
        photo?: string;
    }) => {
        dispatch({
            type: 'UPDATE_PLAYER_PROFILE',
            payload: data
        });
        syncLocalStorageProfile(data);
        showToast('Perfil presidencial actualizado.', 'success');
    }, [dispatch, syncLocalStorageProfile, showToast]);

    const handleSwitchClub = useCallback((club: Team) => {
        dispatch({ type: 'SWITCH_CLUB', payload: { clubId: club.id } });
        setActiveTab('MANDATE');
        showToast(`Asumiste la presidencia de ${club.name}.`, 'success');
    }, [dispatch, showToast]);

    return (
        <div className="p-3 sm:p-5 md:p-6 space-y-3 sm:space-y-4 pb-24 max-w-5xl mx-auto animate-fade-in">
            <ProfileHeroCard
                fullName={fullName}
                profilePhoto={profilePhoto}
                nationality={nationality}
                age={age}
                currentLevelInfo={currentLevelInfo}
                selectedStyle={selectedStyle}
                stylePerkSummary={styleMods.perkSummary}
                team={team}
                mandateTotal={mandate?.totalMandates || 1}
                mandateYear={mandateYear}
                careerStats={careerStats}
                onOpenStyleModal={() => setShowStyleModal(true)}
                onOpenEditModal={() => setShowEditModal(true)}
                onOpenDossierModal={() => setShowDossierModal(true)}
            />

            {/* STICKY TAB NAVIGATION */}
            <nav className="sticky top-0 z-20 -mx-3 sm:mx-0 px-3 sm:px-0 py-1.5 bg-[var(--apex-darker,#070A13)]/95 backdrop-blur">
                <div className="grid grid-cols-4 gap-1 p-1 bg-white/5 rounded-2xl" role="tablist" aria-label="Secciones de perfil">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'MANDATE'}
                        onClick={() => setActiveTab('MANDATE')}
                        className={`h-10 px-2 rounded-xl text-[11px] sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            activeTab === 'MANDATE' ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Landmark className="w-3.5 h-3.5 hidden sm:inline" />
                        <span>Mandato</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'PALMARES'}
                        onClick={() => setActiveTab('PALMARES')}
                        className={`h-10 px-2 rounded-xl text-[11px] sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            activeTab === 'PALMARES' ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Trophy className="w-3.5 h-3.5 hidden sm:inline" />
                        <span>Palmarés</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'STINTS'}
                        onClick={() => setActiveTab('STINTS')}
                        className={`h-10 px-2 rounded-xl text-[11px] sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            activeTab === 'STINTS' ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Building2 className="w-3.5 h-3.5 hidden sm:inline" />
                        <span>Clubes</span>
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'ELECTIONS'}
                        onClick={() => setActiveTab('ELECTIONS')}
                        className={`relative h-10 px-2 rounded-xl text-[11px] sm:text-sm font-bold transition-colors flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer ${
                            activeTab === 'ELECTIONS' ? 'bg-[var(--apex-gold)] text-slate-950 font-black' : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Vote className="w-3.5 h-3.5 hidden sm:inline" />
                        <span>Elecciones</span>
                        {isElectionYear && (
                            <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-1.5 right-1.5" />
                        )}
                    </button>
                </div>
            </nav>

            {/* TAB CONTENT */}
            {activeTab === 'MANDATE' && (
                <MandatePoliticalTab
                    team={team}
                    mandateYear={mandateYear}
                    isElectionYear={isElectionYear}
                    careerReputation={currentCareerReputation}
                    isMidSeason={isMidSeason}
                    personalWealth={gameState.personalWealth}
                    presidentialContract={gameState.presidentialContract}
                    onInjectPersonalRescue={(amount) => {
                        dispatch({ type: 'INJECT_PERSONAL_RESCUE', payload: { amount } });
                        showToast(`Inyectaste ${formatCurrencyShort(amount)} de tu patrimonio personal en ${team.name}.`, 'success');
                    }}
                    fanApproval={fanApproval}
                    careerStats={careerStats}
                    clubBalance={gameState.finances?.balance || 0}
                    boardConfidence={boardConfidence}
                    electoralPromises={electoralPromises || []}
                    membership={gameState.membership}
                    membershipPolicy={gameState.finances?.membershipPolicy}
                    onOpenResignMarket={() => setShowResignMarketModal(true)}
                />
            )}

            {activeTab === 'PALMARES' && (
                <PalmaresTab team={team} />
            )}

            {activeTab === 'STINTS' && (
                <CareerStintsTab
                    team={team}
                    allTeams={gameState.allTeams}
                    season={season}
                    mandateTotal={mandate?.totalMandates || 1}
                    careerStats={careerStats}
                    fanApprovalRating={fanApproval.rating}
                    pastStints={playerProfile?.careerStints}
                />
            )}

            {activeTab === 'ELECTIONS' && (
                <ElectionsFutureTab
                    team={team}
                    mandateYear={mandateYear}
                    isElectionYear={isElectionYear}
                    fanApprovalRating={fanApproval.rating}
                    currentLevel={currentLevelInfo.level}
                    prospectiveClubs={prospectiveClubs}
                    onSwitchClub={handleSwitchClub}
                />
            )}

            {/* STYLE SELECTION MODAL */}
            <StyleSelectionModal
                isOpen={showStyleModal}
                selectedStyle={selectedStyle}
                styles={PRESIDENTIAL_STYLES}
                onSelectStyle={handleSelectStyle}
                onClose={() => setShowStyleModal(false)}
            />

            {/* EDIT PROFILE MODAL */}
            <EditProfileModal
                isOpen={showEditModal}
                initialFirstName={firstName || fullName.split(' ')[0] || ''}
                initialLastName={lastName || fullName.split(' ').slice(1).join(' ') || ''}
                initialNationality={nationality}
                initialAge={age}
                initialPhoto={profilePhoto}
                onSave={handleSaveProfileDetails}
                onClose={() => setShowEditModal(false)}
            />

            {/* PRESIDENTIAL DOSSIER PDF & AI EXPORT */}
            <DossierExportModal
                isOpen={showDossierModal}
                gameState={gameState}
                onClose={() => setShowDossierModal(false)}
            />
            {/* RESIGNATION / WORLD PRESIDENCY MARKET MODAL */}
            <WorldPresidencyMarketModal
                open={showResignMarketModal}
                allTeams={allTeams}
                currentTeamId={team.id}
                currentClubName={team.name}
                season={season}
                careerReputation={applyCareerReputationExitPenalty(
                    currentCareerReputation,
                    isMidSeason ? 'RESIGN_MIDSEASON' : 'RESIGN_END',
                    { inCrisis: (gameState.finances?.balance || 0) < 0 || boardConfidence < 45 }
                )}
                personalWealth={gameState.personalWealth}
                headline="Renunciar y Elegir Próximo Club"
                subtitle={`Al dejar ${team.name}${isMidSeason ? ' a mitad de temporada' : ''}, elegí tu próximo destino según tu reputación actual.`}
                onSelectClub={(club, options) => {
                    const delta = getExitReputationDelta(
                        isMidSeason ? 'RESIGN_MIDSEASON' : 'RESIGN_END',
                        { inCrisis: (gameState.finances?.balance || 0) < 0 || boardConfidence < 45 }
                    );
                    dispatch({
                        type: 'SWITCH_CLUB',
                        payload: {
                            clubId: club.id,
                            exitReason: 'RESIGNED',
                            reputationDelta: delta,
                            salaryRegime: options?.salaryRegime,
                            personalRescueAmount: options?.personalRescueAmount,
                            personalWealthCost: options?.personalWealthCost,
                        }
                    });
                    setShowResignMarketModal(false);
                    setActiveTab('MANDATE');
                    showToast(`Renunciaste a ${team.name} y asumiste en ${club.name}.`, 'success');
                }}
                onClose={() => setShowResignMarketModal(false)}
            />
        </div>
    );
});
