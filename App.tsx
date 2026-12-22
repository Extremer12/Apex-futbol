import React, { useCallback, useEffect, useState } from 'react';
import { Team, PlayerProfile, NewsItem, ElectoralPromise, GameMode } from './types';
import { getOfficialPresidentProfile, saveOfficialPresidentProfile, hydrateOfficialProfileFromCloud, syncCareerToOfficialProfile } from './services/accountProfileService';
import { useGameStore, ensureGameReducerLoaded } from './state/gameStore';
import { useTeamSlice, useFinancesSlice, useCalendarSlice } from './state/selectors';
import { loadTeamCatalog } from './services/teamCatalogRegistry';

// Contexts & Providers
import { NotificationProvider, useNotification } from './contexts/NotificationContext';
import { ModalProvider, useModal } from './contexts/ModalContext';
import { ToastProvider } from './components/common/ToastProvider';
import { AuthProvider, useAuth } from './contexts/AuthContext';

// Router & Lazy Layout (MainLayout deferred until GAME_ACTIVE)
import { AppRouter } from './components/AppRouter';

// UI Modals & Overlays - Lazy loaded on-demand
import { Notification } from './components/ui/Notification';
import { NowPlayingToast } from './components/ui/NowPlayingToast';
import { installGlobalUiAudioListener, setAudioScene } from './services/soundService';
const MainLayout = React.lazy(() => import('./components/MainLayout').then(m => ({ default: m.MainLayout })));
const PlayerDetailModal = React.lazy(() => import('./components/ui/PlayerDetailModal').then(m => ({ default: m.PlayerDetailModal })));
const SaveGameModal = React.lazy(() => import('./components/ui/SaveGameModal').then(m => ({ default: m.SaveGameModal })));
const CinematicOverlay = React.lazy(() => import('./components/cinematics/CinematicOverlay').then(m => ({ default: m.CinematicOverlay })));
const SeasonEndModal = React.lazy(() => import('./components/screens/season/SeasonEndModal').then(m => ({ default: m.SeasonEndModal })));

// Utilities
import { formatDate, setGlobalCurrency } from './utils';

// Custom Hooks
import { useGameSave } from './hooks/useGameSave';
import { useSimulation } from './hooks/useSimulation';
import { simulationWorker } from './services/simulationWorker';

function scheduleIdleTask(task: () => void, fallbackMs: number = 1500): void {
    if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
        (window as any).requestIdleCallback(() => task(), { timeout: 3000 });
    } else {
        setTimeout(task, fallbackMs);
    }
}

let gameRuntimePromise: Promise<void> | null = null;
function preloadGameRuntime(): Promise<void> {
    if (!gameRuntimePromise) {
        gameRuntimePromise = Promise.all([
            ensureGameReducerLoaded(),
            loadTeamCatalog(),
            import('./services/resources/providers/DefaultResourceProvider').then(m => m.DefaultResourceProvider.preloadClubLogos())
        ]).then(() => undefined);
    }
    return gameRuntimePromise;
}

const SeasonEndModalContainer: React.FC<{
    onClose: () => void;
    onStartNewSeason: () => void;
    isStarting: boolean;
}> = React.memo(({ onClose, onStartNewSeason, isStarting }) => {
    const gameState = useGameStore(s => s.gameState);
    if (!gameState) return null;
    return (
        <SeasonEndModal
            gameState={gameState}
            onClose={onClose}
            onStartNewSeason={onStartNewSeason}
            isStarting={isStarting}
        />
    );
});

function AppLogic() {
    const { user, profile: cloudAuthProfile } = useAuth();
    const [officialProfile, setOfficialProfile] = useState<PlayerProfile | null>(() => getOfficialPresidentProfile(null));
    const [isEditingProfile, setIsEditingProfile] = useState(false);

    useEffect(() => {
        const merged = hydrateOfficialProfileFromCloud(cloudAuthProfile, user?.id);
        if (merged) {
            setOfficialProfile(merged);
        }
    }, [user?.id, cloudAuthProfile]);

    // Atomic Zustand selectors (AppLogic NEVER subscribes to full `s => s.gameState`)
    const appState = useGameStore(s => s.appState);
    const setAppState = useGameStore(s => s.setAppState);
    const playerProfile = useGameStore(s => s.playerProfile);
    const setPlayerProfile = useGameStore(s => s.setPlayerProfile);
    const selectedTeam = useGameStore(s => s.selectedTeam);
    const setSelectedTeam = useGameStore(s => s.setSelectedTeam);
    const electionResult = useGameStore(s => s.electionResult);
    const setElectionResult = useGameStore(s => s.setElectionResult);
    const hasGameState = useGameStore(s => s.gameState !== null);
    const dispatch = useGameStore(s => s.dispatch);
    const viewingPlayer = useGameStore(s => s.viewingPlayer);
    const isSeasonEndModalOpen = useGameStore(s => s.isSeasonEndModalOpen);
    const setIsSeasonEndModalOpen = useGameStore(s => s.setIsSeasonEndModalOpen);
    const isStartingSeason = useGameStore(s => s.isStartingSeason);
    const setIsStartingSeason = useGameStore(s => s.setIsStartingSeason);
    const resetGameData = useGameStore(s => s.resetGameData);
    const topCinematic = useGameStore(s => s.gameState?.cinematicQueue?.[0] || null);
    const newsFeedLength = useGameStore(s => s.gameState?.newsFeed?.length ?? 0);

    // Atomic domain slices for shell metadata
    const { teamName } = useTeamSlice();
    const { preferredCurrency } = useFinancesSlice();
    const { season, currentWeek } = useCalendarSlice();

    // Idempotently sync active Realistic career stats/trophies/XP into Official President Profile
    useEffect(() => {
        if (!hasGameState || (appState !== 'GAME_ACTIVE' && appState !== 'GAME_OVER')) return;
        const gs = useGameStore.getState().gameState;
        if (!gs) return;
        const synced = syncCareerToOfficialProfile(gs, user?.id);
        if (synced) {
            setOfficialProfile(synced);
        }
    }, [hasGameState, appState, season, currentWeek, newsFeedLength, user?.id]);

    // Sync global currency formatters and defer player-face dictionary preload until gameplay is active
    useEffect(() => {
        if (preferredCurrency) {
            setGlobalCurrency(preferredCurrency);
        }
    }, [preferredCurrency]);

    useEffect(() => {
        if (appState === 'GAME_ACTIVE') {
            scheduleIdleTask(() => {
                void import('./services/resources/providers/DefaultResourceProvider').then(m =>
                    m.DefaultResourceProvider.preloadPlayerPhotos()
                );
            }, 1200);
        }
    }, [appState]);

    // Contexts
    const { notification, showNotification, hideNotification } = useNotification();
    const { isSaveModalOpen, saveMode, openSaveModal, closeSaveModal } = useModal();

    // Unified Zustand Simulation & Save hooks
    const {
        matchPhase,
        setMatchPhase,
        setPendingResults,
        handleWeekComplete
    } = useSimulation(showNotification);

    const {
        currentSaveName,
        resetSaveState,
        performLoadGame,
        performLoadCloudGame,
        performSaveGame,
        performAutoSave,
        performQuickSave
    } = useGameSave(showNotification);

    // Install global UI audio feedback & background visibility handler once
    useEffect(() => {
        return installGlobalUiAudioListener();
    }, []);

    // Drive dynamic audio scene (menu + pre-match keep playlist flowing; live match & celebration duck/pause)
    useEffect(() => {
        if (topCinematic && matchPhase === 'PRE') {
            setAudioScene('celebration');
        } else if (matchPhase === 'LIVE') {
            setAudioScene('match_live');
        } else {
            setAudioScene('menu');
        }
    }, [matchPhase, topCinematic]);

    // Career lifecycle handlers
    const handleNewGame = useCallback(() => {
        resetGameData();
        resetSaveState();
        setMatchPhase('PRE');
        setPendingResults(null);
        if (officialProfile) {
            setPlayerProfile({ ...officialProfile, gameMode: officialProfile.gameMode || 'REALISTIC' });
            setAppState('TEAM_SELECTION');
        } else {
            setIsEditingProfile(false);
            setAppState('PROFILE_CREATION');
        }
        void preloadGameRuntime();
    }, [officialProfile, resetGameData, resetSaveState, setMatchPhase, setPendingResults, setPlayerProfile, setAppState]);

    const handleNewGameWithMode = useCallback((mode: GameMode) => {
        const base = officialProfile || getOfficialPresidentProfile(user?.id);
        if (!base) {
            setIsEditingProfile(false);
            setAppState('PROFILE_CREATION');
            return;
        }
        resetGameData();
        resetSaveState();
        setMatchPhase('PRE');
        setPendingResults(null);
        const nextProfile: PlayerProfile = { ...base, gameMode: mode };
        setPlayerProfile(nextProfile);
        setAppState('TEAM_SELECTION');
        void preloadGameRuntime();
    }, [officialProfile, user?.id, resetGameData, resetSaveState, setMatchPhase, setPendingResults, setPlayerProfile, setAppState]);

    const handleOpenProfileSetup = useCallback(() => {
        setIsEditingProfile(false);
        setAppState('PROFILE_CREATION');
    }, [setAppState]);

    const handleEditProfile = useCallback(() => {
        setIsEditingProfile(true);
        setAppState('PROFILE_CREATION');
    }, [setAppState]);

    const handleCancelProfileEdit = useCallback(() => {
        setIsEditingProfile(false);
        setAppState('START_SCREEN');
    }, [setAppState]);

    const handleLoadGame = useCallback(async (id: string, isCloud?: boolean) => {
        await preloadGameRuntime();
        const loadedProfile = isCloud ? await performLoadCloudGame(id) : await performLoadGame(id);
        if (loadedProfile) {
            setPlayerProfile(loadedProfile);
            setAppState('GAME_ACTIVE');
        } else {
            setAppState('START_SCREEN');
        }
    }, [performLoadGame, performLoadCloudGame, setPlayerProfile, setAppState]);

    const handleProfileCreate = useCallback((profile: PlayerProfile) => {
        const saved = saveOfficialPresidentProfile(profile, user?.id);
        setOfficialProfile(saved);
        setPlayerProfile(saved);
        setIsEditingProfile(false);
        setAppState('START_SCREEN');
    }, [user?.id, setPlayerProfile, setAppState]);

    const handleTeamSelect = useCallback((team: Team) => {
        setSelectedTeam(team);
        setAppState('ELECTION_PITCH');
    }, [setSelectedTeam, setAppState]);

    const handlePitchSubmit = useCallback(async (result: import('./services/gameLogic').ElectionResponse) => {
        if (!selectedTeam || !playerProfile) return;
        setElectionResult(result);
        setAppState('ELECTION_RESULT');
    }, [selectedTeam, playerProfile, setElectionResult, setAppState]);

    const handleStartGame = useCallback(() => {
        if (!selectedTeam || !playerProfile) return;
        setAppState('PROMISE_SELECTION');
    }, [selectedTeam, playerProfile, setAppState]);

    const handlePromisesSubmit = useCallback(async (promises: ElectoralPromise[]) => {
        if (!selectedTeam || !playerProfile) return;
        await preloadGameRuntime();
        dispatch({
            type: 'INITIALIZE_GAME',
            payload: {
                team: selectedTeam,
                playerProfile,
                initialPromises: promises,
                electionOutcome: electionResult || undefined,
            }
        });
        setAppState('GAME_ACTIVE');
    }, [selectedTeam, playerProfile, electionResult, dispatch, setAppState]);

    const handleRetrySameClub = useCallback(() => {
        setElectionResult(null);
        setAppState('ELECTION_PITCH');
    }, [setElectionResult, setAppState]);

    const handleRetryElection = useCallback(() => {
        setSelectedTeam(null);
        setElectionResult(null);
        setAppState('TEAM_SELECTION');
    }, [setSelectedTeam, setElectionResult, setAppState]);

    useEffect(() => {
        if (hasGameState && newsFeedLength === 3) {
            const gs = useGameStore.getState().gameState;
            if (!gs) return;
            void import('./services/gameLogic').then(async ({ generateNews }) => {
                const initialNews = await generateNews(gs);
                const newsItem: NewsItem = {
                    ...initialNews,
                    id: new Date().toISOString(),
                    date: formatDate(gs.currentDate)
                };
                dispatch({ type: 'ADD_NEWS', payload: newsItem });
            });
        }
    }, [hasGameState, newsFeedLength, dispatch]);

    const handleConfirmSave = useCallback(async (saveName: string) => {
        await performSaveGame(saveName, saveMode);
        closeSaveModal();
    }, [performSaveGame, saveMode, closeSaveModal]);

    const handleQuitToMenu = useCallback((skipConfirm: boolean = false) => {
        if (skipConfirm || window.confirm('¿Seguro que deseas salir al menú principal? Los progresos no guardados se perderán.')) {
            resetGameData();
            resetSaveState();
            setAppState('START_SCREEN');
        }
    }, [resetGameData, resetSaveState, setAppState]);

    const onWeekComplete = useCallback(() => {
        const gs = useGameStore.getState().gameState;
        handleWeekComplete();
        if (gs && (gs.currentWeek % 4 === 0 || gs.currentWeek === 1) && gs.currentTurn === 'weekend') {
            scheduleIdleTask(() => {
                void performAutoSave();
            });
        }
    }, [handleWeekComplete, performAutoSave]);

    // Keyboard shortcut for Quick-Save (F5 or Ctrl+S)
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (appState === 'GAME_ACTIVE' && useGameStore.getState().gameState && (e.key === 'F5' || (e.ctrlKey && e.key.toLowerCase() === 's'))) {
                e.preventDefault();
                performQuickSave();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [appState, performQuickSave]);

    const handleStartNewSeason = useCallback(async () => {
        const gs = useGameStore.getState().gameState;
        if (!gs) return;
        setIsStartingSeason(true);
        try {
            const nextState = await simulationWorker.runNewSeasonAsync(gs);
            dispatch({ type: 'APPLY_NEW_SEASON_STATE', payload: nextState });
        } catch (err) {
            console.warn('Worker season start failed, falling back to reducer:', err);
            dispatch({ type: 'START_NEW_SEASON' });
        } finally {
            setIsSeasonEndModalOpen(false);
            setIsStartingSeason(false);
            showNotification('¡Ha comenzado la nueva temporada!', 'success');
            scheduleIdleTask(() => {
                void performAutoSave();
            }, 800);
        }
    }, [dispatch, showNotification, performAutoSave, setIsStartingSeason, setIsSeasonEndModalOpen]);

    const handleElectionComplete = useCallback(() => {
        showNotification('¡Reelección exitosa! Nuevo mandato comenzado');
    }, [showNotification]);

    const handleOpenSeasonEndModal = useCallback(() => {
        setIsSeasonEndModalOpen(true);
    }, [setIsSeasonEndModalOpen]);

    return (
        <>
            <NowPlayingToast />
            {notification && (
                <Notification
                    message={notification.message}
                    type={notification.type}
                    onClose={hideNotification}
                />
            )}
            <React.Suspense fallback={null}>
                {viewingPlayer && <PlayerDetailModal player={viewingPlayer} dispatch={dispatch} />}
                {isSaveModalOpen && (
                    <SaveGameModal
                        onSave={handleConfirmSave}
                        onClose={closeSaveModal}
                        defaultName={currentSaveName || `${teamName || 'Club'} - Temp ${season}`}
                        mode={saveMode}
                    />
                )}

                {isSeasonEndModalOpen && (
                    <SeasonEndModalContainer
                        onClose={() => setIsSeasonEndModalOpen(false)}
                        onStartNewSeason={handleStartNewSeason}
                        isStarting={isStartingSeason}
                    />
                )}

                {topCinematic && matchPhase === 'PRE' && (
                    <CinematicOverlay
                        event={topCinematic}
                        onContinue={() => dispatch({ type: 'POP_CINEMATIC' })}
                    />
                )}
            </React.Suspense>

            <AppRouter
                appState={appState}
                playerProfile={playerProfile}
                officialProfile={officialProfile}
                isEditingProfile={isEditingProfile}
                selectedTeam={selectedTeam}
                electionResult={electionResult}
                onNewGameWithMode={handleNewGameWithMode}
                onNewGame={handleNewGame}
                onOpenProfileSetup={handleOpenProfileSetup}
                onEditProfile={handleEditProfile}
                onCancelProfileEdit={handleCancelProfileEdit}
                onLoadGameScreen={() => setAppState('LOAD_GAME')}
                onBackToStart={() => setAppState('START_SCREEN')}
                onLoadGame={handleLoadGame}
                onProfileCreate={handleProfileCreate}
                onTeamSelect={handleTeamSelect}
                onPitchSubmit={handlePitchSubmit}
                onPromisesSubmit={handlePromisesSubmit}
                onStartGame={handleStartGame}
                onRetrySameClub={handleRetrySameClub}
                onRetryElection={handleRetryElection}
            >
                {hasGameState && (
                    <React.Suspense fallback={null}>
                        <MainLayout
                            onWeekComplete={onWeekComplete}
                            onSaveGame={openSaveModal}
                            onQuickSave={performQuickSave}
                            onQuitToMenu={handleQuitToMenu}
                            onNewGame={handleNewGame}
                            onElectionComplete={handleElectionComplete}
                            onStartNewSeason={handleStartNewSeason}
                            onOpenSeasonEndModal={handleOpenSeasonEndModal}
                        />
                    </React.Suspense>
                )}
            </AppRouter>
        </>
    );
}

// --- Main App Component with Providers ---
function App() {
    return (
        <AuthProvider>
            <NotificationProvider>
                <ModalProvider>
                    <ToastProvider>
                        <AppLogic />
                    </ToastProvider>
                </ModalProvider>
            </NotificationProvider>
        </AuthProvider>
    );
}

export default App;
