import React, { useCallback, useMemo, useState } from 'react';
import { GameState, MatchPhase, NewsItem, Player } from '../../types';
import { GameAction } from '../../state/reducer';
import { useGameStore } from '../../state/gameStore';
import { getGlobalPlayerIndex, getLeaguePlayersIndex } from '../../services/playerIndex';
import { HeroSection, PendingSimulationResults } from './dashboard/HeroSection';
import { DashboardMetricsStrip } from './dashboard/DashboardMetricsStrip';
import { DashboardInfoTabs } from './dashboard/DashboardInfoTabs';
import { NewsReaderModal } from './news/NewsReaderModal';

interface DashboardProps {
    gameState: GameState;
    onPlayMatch: () => void;
    matchPhase: MatchPhase;
    pendingResults: PendingSimulationResults | null;
    onWeekComplete: () => void;
    allPlayers?: Player[];
    dispatch: React.Dispatch<GameAction>;
    isSimulating?: boolean;
    onStartNewSeason?: () => void;
    onOpenSeasonEndModal?: () => void;
}

export const Dashboard: React.FC<DashboardProps> = React.memo(({
    gameState,
    onPlayMatch,
    matchPhase,
    pendingResults,
    onWeekComplete,
    allPlayers: propAllPlayers,
    dispatch,
    isSimulating = false,
    onStartNewSeason,
    onOpenSeasonEndModal,
}) => {
    const setActiveScreen = useGameStore(s => s.setActiveScreen);
    const globalIndex = useMemo(() => getGlobalPlayerIndex(gameState?.allTeams), [gameState?.allTeams]);

    const { allPlayers, leaguePlayersById, leaguePlayersByName } = useMemo(() => {
        if (propAllPlayers && propAllPlayers.length > 0) {
            const byId = new Map<number, Player>();
            const byName = new Map<string, Player>();
            for (const p of propAllPlayers) {
                byId.set(p.id, p);
                byName.set(p.name.toLowerCase(), p);
            }
            return { allPlayers: propAllPlayers, leaguePlayersById: byId, leaguePlayersByName: byName };
        }
        const leagueProj = getLeaguePlayersIndex(gameState?.allTeams, gameState?.team?.leagueId, gameState?.team?.id);
        return {
            allPlayers: leagueProj.leaguePlayers,
            leaguePlayersById: leagueProj.leaguePlayersById,
            leaguePlayersByName: leagueProj.leaguePlayersByName,
        };
    }, [propAllPlayers, gameState?.allTeams, gameState?.team?.leagueId, gameState?.team?.id]);

    const {
        playersById: allPlayersById,
        playersByName: allPlayersByName,
        playersByNameLower: allPlayersByNameLower,
        teamsById,
    } = globalIndex;

    const handlePlayerClick = useCallback((playerName: string) => {
        const player = leaguePlayersByName.get(playerName.toLowerCase()) || allPlayersByName.get(playerName);
        if (player) dispatch({ type: 'SET_VIEWING_PLAYER', payload: player });
    }, [leaguePlayersByName, allPlayersByName, dispatch]);

    const [selectedNews, setSelectedNews] = useState<NewsItem | null>(null);

    const findAssociatedPlayer = useCallback((item: NewsItem): Player | undefined => {
        if (item.playerId) {
            const p = leaguePlayersById.get(item.playerId) || allPlayersById.get(item.playerId);
            if (p) return p;
        }
        if (item.playerName) {
            const p = leaguePlayersByName.get(item.playerName.toLowerCase()) || allPlayersByNameLower.get(item.playerName.toLowerCase());
            if (p) return p;
        }
        for (const p of (gameState.team?.squad || [])) {
            if (p.name.length > 3 && (item.headline.includes(p.name) || item.body.includes(p.name))) {
                return p;
            }
        }
        return undefined;
    }, [gameState.team?.squad, leaguePlayersById, allPlayersById, leaguePlayersByName, allPlayersByNameLower]);

    return (
        <div className="p-4 md:p-6 max-w-6xl mx-auto pb-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-4 items-stretch">
                {/* Left Column (Mobile top): Match Card + 3-Metric Strip */}
                <div className="lg:col-span-7 flex flex-col gap-3">
                    <HeroSection
                        gameState={gameState}
                        onPlayMatch={onPlayMatch}
                        onWeekComplete={onWeekComplete}
                        matchPhase={matchPhase}
                        pendingResults={pendingResults}
                        dispatch={dispatch}
                        isSimulating={isSimulating}
                        onStartNewSeason={onStartNewSeason}
                        onOpenSeasonEndModal={onOpenSeasonEndModal}
                    />
                    <DashboardMetricsStrip
                        balance={gameState.finances.balance}
                        fanApproval={gameState.fanApproval.rating}
                        fanTrend={gameState.fanApproval.trend}
                        boardConfidence={gameState.boardConfidence}
                        onNavigate={setActiveScreen}
                    />
                </div>

                {/* Right Column (Mobile bottom): Fixed-height Tabbed Panel */}
                <div className="lg:col-span-5">
                    <DashboardInfoTabs
                        gameState={gameState}
                        teamsById={teamsById}
                        findAssociatedPlayer={findAssociatedPlayer}
                        onOpenArticle={setSelectedNews}
                        onNavigate={setActiveScreen}
                    />
                </div>
            </div>

            {selectedNews && (
                <NewsReaderModal
                    initialArticle={selectedNews}
                    newsFeed={gameState.newsFeed}
                    userTeam={gameState.team}
                    allPlayers={allPlayers}
                    teamsById={teamsById}
                    findAssociatedPlayer={findAssociatedPlayer}
                    onPlayerClick={handlePlayerClick}
                    onClose={() => setSelectedNews(null)}
                />
            )}
        </div>
    );
});
