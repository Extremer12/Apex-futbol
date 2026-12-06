/**
 * Stateful Simulation Worker Manager
 *
 * Syncs full 508-club / 6,500-match baseline state ONCE via `INIT_STATE`,
 * sends only modified team/slice deltas via `PATCH_STATE` between turns,
 * and triggers lightweight `SIMULATE_TURN` calls (< 3 KB payload) per week.
 */

import { GameState, LeagueTableRow, Match, Team, LeagueId, NewsItem, Offer, CoachReport, CinematicEvent, WorldTransferRecord } from '../types';
import type { CompactTeamDelta } from '../workers/simulation.worker';

export interface SimulationResult {
    updatedSchedule: Match[];
    updatedLeagueTables: Record<LeagueId, LeagueTableRow[]>;
    updatedAllTeams: Team[];
    confidenceChange: number;
    playerMatchResult: {
        homeTeamId?: number;
        awayTeamId?: number;
        competition?: string;
        week?: number;
        isMidweek?: boolean;
        homeScore: number;
        awayScore: number;
        penalties?: { home: number; away: number };
        events?: string[];
        scorers?: { playerId: number; playerName: string; minute: number }[];
        leg?: 1 | 2;
        aggregateScore?: { home: number; away: number };
    } | null;
    updatedCups: GameState['cups'];
    updatedScoutedPlayerIds: Record<number, number>;
    newsToAdd?: NewsItem[];
    newOffers?: Offer[];
    coachReport?: CoachReport;
    cinematicEvents?: CinematicEvent[];
    cupPrizeMoney?: number;
    cupPrizeNotes?: string[];
    aiTransfers?: WorldTransferRecord[];
}

interface PendingRequest {
    resolve: (value: SimulationResult) => void;
    reject: (reason?: any) => void;
    timeout: ReturnType<typeof setTimeout>;
    gameState: GameState;
    retriedSync?: boolean;
}

interface SyncedSessionTracker {
    sessionKey: string;
    teamRefs: Map<number, Team>;
    scheduleRef: Match[];
    leagueTablesRef: Record<LeagueId, LeagueTableRow[]>;
    cupsRef: GameState['cups'];
    scoutedRef: Record<number, number>;
    playerTeamId: number;
}

function buildSessionKey(gameState: GameState): string {
    return `${gameState.careerId || 'default'}_s${gameState.season}`;
}

function stripTeamLogo(team: Team): Team {
    return team.logo ? { ...team, logo: undefined } : team;
}

class SimulationWorkerManager {
    private worker: Worker | null = null;
    private requestCounter = 0;
    private pendingRequests = new Map<string, PendingRequest>();
    private pendingNewSeason = new Map<string, { resolve: (state: GameState) => void; reject: (reason?: any) => void; timeout: ReturnType<typeof setTimeout> }>();
    private syncedSession: SyncedSessionTracker | null = null;

    initialize() {
        if (!this.worker) {
            this.worker = new Worker(new URL('../workers/simulation.worker.ts', import.meta.url), {
                type: 'module'
            });

            this.worker.onmessage = (e: MessageEvent) => {
                const msgType = e.data?.type;

                if (msgType === 'NEW_SEASON_COMPLETE') {
                    const { requestId, nextState } = e.data.payload || {};
                    const req = requestId ? this.pendingNewSeason.get(requestId) : undefined;
                    if (!req) return;
                    clearTimeout(req.timeout);
                    this.pendingNewSeason.delete(requestId);
                    this.resetSession();
                    req.resolve(nextState);
                    return;
                }

                if (msgType === 'NEW_SEASON_ERROR') {
                    const { requestId, error } = e.data.payload || {};
                    const req = requestId ? this.pendingNewSeason.get(requestId) : undefined;
                    if (!req) return;
                    clearTimeout(req.timeout);
                    this.pendingNewSeason.delete(requestId);
                    req.reject(new Error(error || 'New season error'));
                    return;
                }

                if (msgType === 'STATE_SYNC_REQUIRED') {
                    const requestId = e.data?.payload?.requestId;
                    const req = requestId ? this.pendingRequests.get(requestId) : undefined;
                    if (!req || req.retriedSync) return;

                    req.retriedSync = true;
                    this.syncedSession = null;
                    this.sendInitAndTurn(requestId, req.gameState);
                    return;
                }

                if (msgType === 'SIMULATION_COMPLETE') {
                    const payload = e.data.payload;
                    const requestId = payload.requestId;
                    const req = this.pendingRequests.get(requestId);
                    if (!req) return;

                    clearTimeout(req.timeout);
                    this.pendingRequests.delete(requestId);

                    // Reconstruct allTeams from modifiedTeams + compact teamDeltas while keeping untouched team references intact
                    let updatedAllTeams: Team[];
                    const originalLogoMap = new Map(req.gameState.allTeams.map(t => [t.id, t.logo]));

                    if ((payload.modifiedTeams && Array.isArray(payload.modifiedTeams)) || (payload.teamDeltas && Array.isArray(payload.teamDeltas))) {
                        const modifiedMap = new Map<number, Team>((payload.modifiedTeams || []).map((t: Team) => [t.id, t]));
                        const deltaMap = new Map<number, CompactTeamDelta>((payload.teamDeltas || []).map((d: CompactTeamDelta) => [d.id, d]));

                        updatedAllTeams = req.gameState.allTeams.map(team => {
                            const mod = modifiedMap.get(team.id);
                            if (mod) {
                                return {
                                    ...mod,
                                    logo: originalLogoMap.get(team.id) || mod.logo
                                };
                            }
                            const delta = deltaMap.get(team.id);
                            if (!delta) return team;

                            const patchMap = new Map(delta.players.map(p => [p.id, p]));
                            const nextSquad = patchMap.size === 0
                                ? team.squad
                                : team.squad.map(p => {
                                    const patch = patchMap.get(p.id);
                                    if (!patch) return p;
                                    return {
                                        ...p,
                                        condition: patch.condition,
                                        consecutiveMatches: patch.consecutiveMatches,
                                        isInjured: patch.isInjured,
                                        injuryWeeksRemaining: patch.injuryWeeksRemaining,
                                        isSuspended: patch.isSuspended,
                                        suspensionWeeksRemaining: patch.suspensionWeeksRemaining,
                                        morale: patch.morale ?? p.morale,
                                        stats: patch.stats ?? p.stats,
                                    };
                                });

                            return {
                                ...team,
                                teamMorale: delta.teamMorale ?? team.teamMorale,
                                squad: nextSquad
                            };
                        });
                    } else if (payload.updatedAllTeams) {
                        updatedAllTeams = payload.updatedAllTeams.map((updatedTeam: Team) => ({
                            ...updatedTeam,
                            logo: originalLogoMap.get(updatedTeam.id) || updatedTeam.logo
                        }));
                    } else {
                        updatedAllTeams = req.gameState.allTeams;
                    }

                    // Reconstruct schedule from deltas (avoid duplicating untouched 6,500 matches)
                    let updatedSchedule: Match[];
                    if (payload.updatedSchedule) {
                        updatedSchedule = payload.updatedSchedule;
                    } else if (payload.updatedWeekMatches) {
                        const getMatchKey = (m: Match) => `${m.week}_${m.homeTeamId}_${m.awayTeamId}_${m.competition || ''}_${!!m.isMidweek}`;
                        const matchMap = new Map<string, Match>();
                        payload.updatedWeekMatches.forEach((m: Match) => {
                            matchMap.set(getMatchKey(m), m);
                        });
                        updatedSchedule = req.gameState.schedule.map(m => matchMap.get(getMatchKey(m)) || m);
                        if (payload.newCupMatches && Array.isArray(payload.newCupMatches)) {
                            updatedSchedule = [...updatedSchedule, ...payload.newCupMatches];
                        }
                    } else {
                        updatedSchedule = req.gameState.schedule;
                    }

                    // Record synced refs matching what both Worker RAM and upcoming GameState hold
                    this.recordSyncedState(
                        buildSessionKey(req.gameState),
                        updatedAllTeams,
                        updatedSchedule,
                        payload.updatedLeagueTables,
                        payload.updatedCups,
                        payload.updatedScoutedPlayerIds,
                        req.gameState.team.id
                    );

                    req.resolve({
                        updatedSchedule,
                        updatedLeagueTables: payload.updatedLeagueTables,
                        updatedAllTeams,
                        confidenceChange: payload.confidenceChange,
                        playerMatchResult: payload.playerMatchResult,
                        updatedCups: payload.updatedCups,
                        updatedScoutedPlayerIds: payload.updatedScoutedPlayerIds,
                        newsToAdd: payload.newsToAdd || [],
                        newOffers: payload.newOffers || [],
                        coachReport: payload.coachReport,
                        cinematicEvents: payload.cinematicEvents || [],
                        cupPrizeMoney: payload.cupPrizeMoney || 0,
                        cupPrizeNotes: payload.cupPrizeNotes || [],
                        aiTransfers: payload.aiTransfers || []
                    });
                }
            };

            this.worker.onerror = (error) => {
                console.error('[SimulationWorkerManager] Worker error:', error);
                this.syncedSession = null;
                this.pendingRequests.forEach(req => {
                    clearTimeout(req.timeout);
                    req.reject(error);
                });
                this.pendingRequests.clear();
                this.pendingNewSeason.forEach(req => {
                    clearTimeout(req.timeout);
                    req.reject(error);
                });
                this.pendingNewSeason.clear();
            };
        }
    }

    private recordSyncedState(
        sessionKey: string,
        allTeams: Team[],
        schedule: Match[],
        leagueTables: Record<LeagueId, LeagueTableRow[]>,
        cups: GameState['cups'],
        scoutedPlayerIds: Record<number, number>,
        playerTeamId: number
    ) {
        this.syncedSession = {
            sessionKey,
            teamRefs: new Map(allTeams.map(t => [t.id, t])),
            scheduleRef: schedule,
            leagueTablesRef: leagueTables,
            cupsRef: cups,
            scoutedRef: scoutedPlayerIds,
            playerTeamId
        };
    }

    private sendInitAndTurn(requestId: string, gameState: GameState) {
        if (!this.worker) return;
        const sessionKey = buildSessionKey(gameState);

        this.worker.postMessage({
            type: 'INIT_STATE',
            payload: {
                sessionKey,
                allTeams: gameState.allTeams.map(stripTeamLogo),
                schedule: gameState.schedule,
                leagueTables: gameState.leagueTables,
                cups: gameState.cups,
                scoutedPlayerIds: gameState.scoutedPlayerIds,
                playerTeamId: gameState.team.id,
                seasonHistory: (gameState.seasonHistory || []).map(h => ({
                    season: h.season,
                    leagueId: h.leagueId,
                    leagueName: h.leagueName,
                    leagueChampion: h.leagueChampion,
                    cupWinners: h.cupWinners,
                    leagueChampions: h.leagueChampions,
                }))
            }
        });

        this.recordSyncedState(
            sessionKey,
            gameState.allTeams,
            gameState.schedule,
            gameState.leagueTables,
            gameState.cups,
            gameState.scoutedPlayerIds,
            gameState.team.id
        );

        this.sendSimulateTurn(requestId, sessionKey, gameState);
    }

    private sendPatchIfNeeded(sessionKey: string, gameState: GameState) {
        if (!this.worker || !this.syncedSession) return;
        const prev = this.syncedSession;
        const patch: Record<string, any> = { sessionKey };
        let hasChanges = false;

        // Detect only modified teams via O(508) reference comparison (typically 0-2 teams)
        const modifiedTeams: Team[] = [];
        const currentTeamIds = new Set<number>();
        for (let i = 0; i < gameState.allTeams.length; i++) {
            const t = gameState.allTeams[i];
            currentTeamIds.add(t.id);
            if (prev.teamRefs.get(t.id) !== t) {
                modifiedTeams.push(stripTeamLogo(t));
            }
        }
        // Sync user team snapshot if `gameState.team` mutated out-of-sync with `allTeams`
        if (modifiedTeams.length === 0 && prev.teamRefs.get(gameState.team.id) !== gameState.team) {
            modifiedTeams.push(stripTeamLogo(gameState.team));
        }

        if (modifiedTeams.length > 0 || currentTeamIds.size !== prev.teamRefs.size) {
            patch.modifiedTeams = modifiedTeams;
            if (currentTeamIds.size !== prev.teamRefs.size) {
                patch.deletedTeamIds = Array.from(prev.teamRefs.keys()).filter(id => !currentTeamIds.has(id));
            }
            hasChanges = true;
        }

        if (gameState.schedule !== prev.scheduleRef) {
            patch.schedule = gameState.schedule;
            hasChanges = true;
        }
        if (gameState.leagueTables !== prev.leagueTablesRef) {
            patch.leagueTables = gameState.leagueTables;
            hasChanges = true;
        }
        if (gameState.cups !== prev.cupsRef) {
            patch.cups = gameState.cups;
            hasChanges = true;
        }
        if (gameState.scoutedPlayerIds !== prev.scoutedRef) {
            patch.scoutedPlayerIds = gameState.scoutedPlayerIds;
            hasChanges = true;
        }
        if (gameState.team.id !== prev.playerTeamId) {
            patch.playerTeamId = gameState.team.id;
            hasChanges = true;
        }

        if (hasChanges) {
            this.worker.postMessage({
                type: 'PATCH_STATE',
                payload: patch
            });
            this.recordSyncedState(
                sessionKey,
                gameState.allTeams,
                gameState.schedule,
                gameState.leagueTables,
                gameState.cups,
                gameState.scoutedPlayerIds,
                gameState.team.id
            );
        }
    }

    private sendSimulateTurn(requestId: string, sessionKey: string, gameState: GameState) {
        if (!this.worker) return;
        this.worker.postMessage({
            type: 'SIMULATE_TURN',
            payload: {
                requestId,
                sessionKey,
                currentWeek: gameState.currentWeek,
                currentTurn: gameState.currentTurn,
                currentDate: gameState.currentDate,
                season: gameState.season,
                playerTeamId: gameState.team.id,
                finances: {
                    weeklyIncome: gameState.finances.weeklyIncome,
                    weeklyWages: gameState.finances.weeklyWages,
                    clubDirectives: gameState.finances.clubDirectives
                },
                scouts: gameState.scouts,
                cinematicQueue: gameState.cinematicQueue,
                youthAcademy: gameState.youthAcademy,
                recentNewsHeadlines: (gameState.newsFeed || []).slice(0, 40).map(n => n.headline),
                playerProfileName: gameState.playerProfile?.name,
                fanApprovalRating: gameState.fanApproval?.rating,
                mandateIsElectionYear: gameState.mandate?.isElectionYear,
                stadiumName: gameState.stadium?.name,
                balance: gameState.finances?.balance
            }
        });
    }

    /**
     * Marks worker session dirty so next turn re-initializes clean baseline state
     * (called on LOAD_GAME, INITIALIZE_GAME, RESET_GAME, START_NEW_SEASON, SWITCH_CLUB).
     */
    resetSession() {
        this.syncedSession = null;
    }

    simulateWeek(gameState: GameState): Promise<SimulationResult> {
        return new Promise((resolve, reject) => {
            if (!this.worker) {
                this.initialize();
            }

            const requestId = `sim_${++this.requestCounter}_${Date.now()}`;
            const timeout = setTimeout(() => {
                this.pendingRequests.delete(requestId);
                reject(new Error(`Simulation timeout for request ${requestId}`));
            }, 30000);

            this.pendingRequests.set(requestId, {
                resolve,
                reject,
                timeout,
                gameState
            });

            const sessionKey = buildSessionKey(gameState);

            if (!this.syncedSession || this.syncedSession.sessionKey !== sessionKey) {
                this.sendInitAndTurn(requestId, gameState);
            } else {
                this.sendPatchIfNeeded(sessionKey, gameState);
                this.sendSimulateTurn(requestId, sessionKey, gameState);
            }
        });
    }

    async runNewSeasonAsync(gameState: GameState): Promise<GameState> {
        if (typeof Worker === 'undefined') {
            const { startNewSeason } = await import('./seasonManager');
            return startNewSeason(gameState);
        }

        const originalLogoMap = new Map(gameState.allTeams.map(t => [t.id, t.logo]));

        return new Promise<GameState>((resolve, reject) => {
            if (!this.worker) {
                this.initialize();
            }
            const requestId = `season_${++this.requestCounter}_${Date.now()}`;
            const timeout = setTimeout(() => {
                this.pendingNewSeason.delete(requestId);
                reject(new Error(`New season timeout for request ${requestId}`));
            }, 30000);

            this.pendingNewSeason.set(requestId, {
                resolve: (nextState) => {
                    // Reattach React-stripped logo references cleanly
                    const restoredAllTeams = nextState.allTeams.map(t => ({
                        ...t,
                        logo: originalLogoMap.get(t.id) || t.logo
                    }));
                    const restoredPlayerTeam = restoredAllTeams.find(t => t.id === nextState.team.id) || nextState.team;
                    resolve({
                        ...nextState,
                        team: restoredPlayerTeam,
                        allTeams: restoredAllTeams
                    });
                },
                reject,
                timeout
            });

            this.worker!.postMessage({
                type: 'RUN_NEW_SEASON',
                payload: {
                    requestId,
                    gameState: {
                        ...gameState,
                        team: stripTeamLogo(gameState.team),
                        allTeams: gameState.allTeams.map(stripTeamLogo)
                    }
                }
            });
        });
    }

    terminate() {
        if (this.worker) {
            this.pendingRequests.forEach(req => clearTimeout(req.timeout));
            this.pendingRequests.clear();
            this.pendingNewSeason.forEach(req => clearTimeout(req.timeout));
            this.pendingNewSeason.clear();
            this.syncedSession = null;
            this.worker.terminate();
            this.worker = null;
        }
    }
}

export const simulationWorker = new SimulationWorkerManager();
