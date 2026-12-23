import {
    CinematicEvent,
    CupCompetition,
    ElectoralPromise,
    GameState,
    LeagueId,
    LeagueTableRow,
    NewsItem,
    Player,
    SeasonHistoryRecord,
    Team,
    WorldTransferRecord,
} from '../../types';
import { computeArgentineRelegation } from '../argentinaRegulations';
import { PROMOTION_RELEGATION_PAIRS, getPromotionRelegationSlots } from '../simulation';
import { SOUTH_AMERICAN_EXTRA_TEAMS } from '../../data/teams/southAmericanClubs';
import { WORLD_CWC_GUEST_CLUBS, isGuestConfederationLeagueId } from '../../data/teams/worldCwcClubs';
import { LEAGUE_TROPHY_NAMES } from './seasonMatchFinalizer';
import { resolveClubFacilities } from '../economy';

export const collectPromotionRelegationSummary = (params: {
    processedTeams: Team[];
    workingLeagueTables: Record<LeagueId, LeagueTableRow[]>;
    workingCups: GameState['cups'];
    userLeagueId: Team['leagueId'];
}) => {
    const { processedTeams, workingLeagueTables, workingCups, userLeagueId } = params;

    const allMovementNews: string[] = [];
    const promotionRelegationMap: Array<{ leagueName: string; promoted: string[]; relegated: string[] }> = [];

    PROMOTION_RELEGATION_PAIRS.forEach(([div1, div2]) => {
        const div1Table = workingLeagueTables[div1] || [];
        const div2Table = workingLeagueTables[div2] || [];
        if (div1Table.length > 0 && div2Table.length > 0) {
            const sorted1 = div1Table;
            const sorted2 = div2Table;

            let relegatedNames: string[] = [];
            let promotedNames: string[] = [];

            if (div1 === LeagueId.LIGA_ARGENTINA) {
                const relResult = computeArgentineRelegation(div1Table);
                relegatedNames = relResult.relegatedIds
                    .map(id => processedTeams.find(tm => tm.id === id)?.name)
                    .filter(Boolean) as string[];

                const promo1Id = workingCups.nacionalPrimerAscenso?.winnerId || div2Table.filter(r => r.zone === 'A').sort((a, b) => b.points - a.points)[0]?.teamId;
                const promo2Id = workingCups.nacionalReducido?.winnerId || div2Table.filter(r => r.zone === 'B').sort((a, b) => b.points - a.points)[0]?.teamId;
                if (promo1Id) {
                    const t = processedTeams.find(tm => tm.id === promo1Id);
                    if (t) promotedNames.push(t.name);
                }
                if (promo2Id && promo2Id !== promo1Id) {
                    const t = processedTeams.find(tm => tm.id === promo2Id);
                    if (t) promotedNames.push(t.name);
                }
            } else {
                const slots = getPromotionRelegationSlots(div1);
                relegatedNames = sorted1.slice(-slots).map(r => processedTeams.find(t => t.id === r.teamId)?.name).filter(Boolean) as string[];
                promotedNames = sorted2.slice(0, slots).map(p => processedTeams.find(t => t.id === p.teamId)?.name).filter(Boolean) as string[];
            }

            if (relegatedNames.length > 0 || promotedNames.length > 0) {
                const leagueName = LEAGUE_TROPHY_NAMES[div1] || div1.replace(/_/g, ' ');
                allMovementNews.push(`${leagueName}: Asc. ${promotedNames.join(', ')} | Desc. ${relegatedNames.join(', ')}`);
                promotionRelegationMap.push({
                    leagueName,
                    promoted: promotedNames,
                    relegated: relegatedNames
                });
            }
        }
    });

    const relegatedTeamNames: string[] = [];
    const promotedTeamNames: string[] = [];
    const userPair = PROMOTION_RELEGATION_PAIRS.find(([d1, d2]) => d1 === userLeagueId || d2 === userLeagueId);
    if (userPair) {
        const [div1, div2] = userPair;
        if (div1 === LeagueId.LIGA_ARGENTINA) {
            const d1t = workingLeagueTables[div1] || [];
            const d2t = workingLeagueTables[div2] || [];
            const relResult = computeArgentineRelegation(d1t);
            relResult.relegatedIds.forEach(id => {
                const t = processedTeams.find(tm => tm.id === id);
                if (t) relegatedTeamNames.push(t.name);
            });
            const promo1Id = workingCups.nacionalPrimerAscenso?.winnerId || d2t.filter(r => r.zone === 'A').sort((a, b) => b.points - a.points)[0]?.teamId;
            const promo2Id = workingCups.nacionalReducido?.winnerId || d2t.filter(r => r.zone === 'B').sort((a, b) => b.points - a.points)[0]?.teamId;
            if (promo1Id) {
                const t = processedTeams.find(tm => tm.id === promo1Id);
                if (t) promotedTeamNames.push(t.name);
            }
            if (promo2Id && promo2Id !== promo1Id) {
                const t = processedTeams.find(tm => tm.id === promo2Id);
                if (t) promotedTeamNames.push(t.name);
            }
        } else {
            const d1t = workingLeagueTables[div1] || [];
            const d2t = workingLeagueTables[div2] || [];
            const slots = getPromotionRelegationSlots(div1);
            d1t.slice(-slots).forEach(r => { const t = processedTeams.find(tm => tm.id === r.teamId); if (t) relegatedTeamNames.push(t.name); });
            d2t.slice(0, slots).forEach(r => { const t = processedTeams.find(tm => tm.id === r.teamId); if (t) promotedTeamNames.push(t.name); });
        }
    }

    return {
        allMovementNews,
        promotionRelegationMap,
        promotedTeamNames,
        relegatedTeamNames,
    };
};

export const settleElectoralPromises = (params: {
    promises: ElectoralPromise[];
    cups: GameState['cups'];
    workingCups?: GameState['cups'];
    stadium: GameState['stadium'];
    updatedPlayerTeam: Team;
    playerPosition: number;
    currentSeason: number;
    wasPromoted?: boolean;
    qualifiedContinental?: boolean;
    balance?: number;
    activeLoansCount?: number;
}) => {
    const {
        promises,
        cups,
        workingCups,
        stadium,
        updatedPlayerTeam,
        playerPosition,
        currentSeason,
        wasPromoted = false,
        qualifiedContinental = false,
        balance = 0,
        activeLoansCount = 0,
    } = params;
    let promisesDelta = 0;
    let newlyFulfilledPromisesCount = 0;
    let promiseNewsBody = '';
    const activeCups = workingCups || cups;
    const facilities = resolveClubFacilities(updatedPlayerTeam, stadium);

    const updatedPromises = promises.map(promise => {
        if (promise.fulfilled) return promise;

        let newlyFulfilled = false;

        if (promise.type === 'league_position') {
            const targetStr = String(promise.target);
            if (targetStr === 'PROMOTION') {
                newlyFulfilled = Boolean(wasPromoted);
            } else if (targetStr === 'PLAYOFF') {
                newlyFulfilled = Boolean(wasPromoted) || playerPosition <= 6;
            } else if (targetStr === 'CONTINENTAL') {
                newlyFulfilled = Boolean(qualifiedContinental);
            } else {
                const targetPos = parseInt(targetStr, 10);
                if (!isNaN(targetPos) && playerPosition <= targetPos) {
                    newlyFulfilled = true;
                }
            }
        } else if (promise.type === 'trophy') {
            const wonAnyCup = Object.values(activeCups || {}).some((cup: CupCompetition | undefined) => cup?.winnerId === updatedPlayerTeam.id);
            const wonLeague =
                playerPosition === 1 ||
                activeCups?.aperturaPlayoffs?.winnerId === updatedPlayerTeam.id ||
                activeCups?.clausuraPlayoffs?.winnerId === updatedPlayerTeam.id;
            const wonContinental =
                activeCups?.copaLibertadores?.winnerId === updatedPlayerTeam.id ||
                activeCups?.championsLeague?.winnerId === updatedPlayerTeam.id;

            if (promise.target === 'Continental') {
                newlyFulfilled = wonContinental;
            } else if (promise.target === 'QuarterFinal') {
                newlyFulfilled = wonAnyCup || playerPosition <= 8;
            } else if (String(promise.target).includes('Cup') && wonAnyCup) {
                newlyFulfilled = true;
            } else if (String(promise.target).includes('League') && wonLeague) {
                newlyFulfilled = true;
            } else if (promise.target === 'Any' && (wonAnyCup || wonLeague)) {
                newlyFulfilled = true;
            }
        } else if (promise.type === 'transfer') {
            const minRating = Number(promise.target) || 80;
            const baselineIds = new Set(promise.baselineIds || []);
            const hasNewStarSigning = updatedPlayerTeam.squad.some(
                p => p.rating >= minRating && !baselineIds.has(p.id)
            );
            if (hasNewStarSigning) {
                newlyFulfilled = true;
            }
        } else if (promise.type === 'stadium') {
            const targetStr = String(promise.target);
            if (targetStr.startsWith('training:')) {
                const reqLvl = Number(targetStr.split(':')[1]) || 2;
                newlyFulfilled = facilities.trainingCenter.level >= reqLvl;
            } else if (targetStr.startsWith('academy:')) {
                const reqLvl = Number(targetStr.split(':')[1]) || 2;
                newlyFulfilled = facilities.youthAcademy.level >= reqLvl;
            } else if (stadium) {
                const targetCap = Number(promise.target) || 25000;
                if (promise.baseline !== undefined) {
                    newlyFulfilled = stadium.capacity >= targetCap;
                } else {
                    newlyFulfilled = stadium.capacity >= Math.max(targetCap, 30000) || stadium.facilityLevel >= 3;
                }
            }
        } else if (promise.type === 'finances') {
            if (String(promise.target) === 'NO_DEBT') {
                newlyFulfilled = balance >= 0 && activeLoansCount === 0;
            } else {
                const minBal = Number(promise.target) || 0;
                newlyFulfilled = balance >= minBal;
            }
        } else if (promise.type === 'youth') {
            const reqCount = Number(promise.target) || 2;
            const playedYouth = updatedPlayerTeam.squad.filter(
                p => (p.age ?? 25) <= 21 && (p.stats?.appearances ?? 0) >= 8
            ).length;
            newlyFulfilled = playedYouth >= reqCount;
        } else if (promise.type === 'squad_value') {
            const targetVal = Number(promise.target) || 0;
            const totalVal = updatedPlayerTeam.squad.reduce((s, p) => s + (p.value || 0), 0);
            newlyFulfilled = totalVal >= targetVal;
        }

        if (newlyFulfilled) {
            newlyFulfilledPromisesCount++;
            promisesDelta += promise.impact;
            promiseNewsBody += `• Promesa cumplida: ${promise.description} (+${promise.impact} aprobación)\n`;
            return { ...promise, fulfilled: true };
        } else if (currentSeason >= promise.deadline) {
            promisesDelta -= promise.impact;
            promiseNewsBody += `• Promesa incumplida: ${promise.description} (-${promise.impact} aprobación)\n`;
            return { ...promise, deadline: promise.deadline + 100 };
        }

        return promise;
    });

    return {
        updatedPromises,
        promisesDelta,
        newlyFulfilledPromisesCount,
        promiseNewsBody,
    };
};

export const appendSeasonDrawCinematics = (params: {
    baseQueue: CinematicEvent[];
    allTeams: Team[];
    teamsAfterProRel: Team[];
    newSeasonCups: GameState['cups'];
    updatedPlayerTeam: Team;
    newSeasonYear: number;
    currentSeason: number;
    playerPosition: number;
    promotedTeamNames: string[];
    relegatedTeamNames: string[];
    newBalance: number;
}): CinematicEvent[] => {
    const {
        baseQueue,
        allTeams,
        teamsAfterProRel,
        newSeasonCups,
        updatedPlayerTeam,
        newSeasonYear,
        currentSeason,
        playerPosition,
        promotedTeamNames,
        relegatedTeamNames,
        newBalance,
    } = params;

    const newCinematicQueue = [...baseQueue];
    const allDrawPoolTeams = [...allTeams, ...teamsAfterProRel, ...SOUTH_AMERICAN_EXTRA_TEAMS, ...WORLD_CWC_GUEST_CLUBS];
    const getTeamForDraw = (id: number) => allDrawPoolTeams.find(t => t.id === id);

    const clFixtures = newSeasonCups.championsLeague?.swissFixtures || [];
    const playerInCL = newSeasonCups.championsLeague?.swissTable?.some(r => r.teamId === updatedPlayerTeam.id);
    if (playerInCL) {
        const playerOpponents = clFixtures
            .filter(m => m.homeTeamId === updatedPlayerTeam.id || m.awayTeamId === updatedPlayerTeam.id)
            .map(m => {
                const isHome = m.homeTeamId === updatedPlayerTeam.id;
                const opponentId = isHome ? m.awayTeamId : m.homeTeamId;
                const oppTeam = getTeamForDraw(opponentId);
                return {
                    id: opponentId,
                    name: oppTeam?.name || 'Desconocido',
                    team: oppTeam,
                    venue: isHome ? 'home' : 'away'
                };
            });

        newCinematicQueue.push({
            id: `cinematic_cl_draw_${newSeasonYear}`,
            type: 'GROUP_DRAW',
            title: `UEFA Champions League`,
            subtitle: `Sorteo de Fase de Liga ${newSeasonYear}`,
            metadata: {
                competition: 'champions_league',
                accentColor: '#3b82f6',
                bgClass: 'from-blue-950 via-slate-950 to-slate-950',
                swissOpponents: playerOpponents
            }
        });
    }

    const playerGroup = newSeasonCups.copaLibertadores?.groups?.find(g => g.teams.includes(updatedPlayerTeam.id));
    if (playerGroup) {
        newCinematicQueue.push({
            id: `cinematic_lib_draw_${newSeasonYear}`,
            type: 'GROUP_DRAW',
            title: `CONMEBOL Libertadores`,
            subtitle: `Sorteo de Fase de Grupos`,
            metadata: {
                competition: 'copa_libertadores',
                accentColor: '#facc15',
                bgClass: 'from-amber-950/80 via-slate-950 to-slate-950',
                groups: [{
                    name: playerGroup.name,
                    teams: playerGroup.teams.map((tid, potIdx) => {
                        const tObj = getTeamForDraw(tid);
                        return {
                            id: tid,
                            name: tObj?.name || 'Desconocido',
                            team: tObj,
                            pot: potIdx + 1,
                            isPlayer: tid === updatedPlayerTeam.id
                        };
                    })
                }]
            }
        });
    }

    const playerSudGroup = newSeasonCups.copaSudamericana?.groups?.find(g => g.teams.includes(updatedPlayerTeam.id));
    if (playerSudGroup) {
        newCinematicQueue.push({
            id: `cinematic_sud_draw_${newSeasonYear}`,
            type: 'GROUP_DRAW',
            title: `CONMEBOL Sudamericana`,
            subtitle: `Sorteo de Fase de Grupos`,
            metadata: {
                competition: 'copa_sudamericana',
                accentColor: '#d97706',
                bgClass: 'from-yellow-950/70 via-slate-950 to-slate-950',
                groups: [{
                    name: playerSudGroup.name,
                    teams: playerSudGroup.teams.map((tid, potIdx) => {
                        const tObj = getTeamForDraw(tid);
                        return {
                            id: tid,
                            name: tObj?.name || 'Desconocido',
                            team: tObj,
                            pot: potIdx + 1,
                            isPlayer: tid === updatedPlayerTeam.id
                        };
                    })
                }]
            }
        });
    }

    newCinematicQueue.push({
        id: `cinematic_summary_${newSeasonYear}`,
        type: 'SEASON_SUMMARY',
        title: `Resumen de Temporada ${currentSeason}`,
        subtitle: `Resultados finales y premios`,
        metadata: {
            position: playerPosition,
            promoted: promotedTeamNames,
            relegated: relegatedTeamNames,
            balance: newBalance
        }
    });

    return newCinematicQueue;
};

export const buildSeasonHistoryAndTransfers = (params: {
    currentState: GameState;
    processedTeams: Team[];
    workingLeagueTables: Record<LeagueId, LeagueTableRow[]>;
    workingCups: GameState['cups'];
    notableTransfers: Array<{ playerId?: number; playerName: string; playerPhoto?: string; position?: string; rating: number; fromTeamId?: number; fromTeam: string; toTeamId?: number; toTeam: string; fee: number }>;
    retiredLegends: Array<{ name: string; teamName: string; age: number; rating: number }>;
    currentSeason: number;
    playerPosition: number;
    promotedTeamNames: string[];
    relegatedTeamNames: string[];
    promotionRelegationMap: Array<{ leagueName: string; promoted: string[]; relegated: string[] }>;
    newBalance: number;
    endMembers: number;
    updatedPlayerTeamWithTrophies: Team;
    promisesFulfilledCount: number;
    promisesTotal: number;
    ballonDorWinner: Player | null;
    ballonDorTeamName: string;
    goldenBootWinner: Player | null;
    goldenBootTeamName: string;
    maxGoals: number;
    userTopScorer?: { playerId?: number; name: string; goals: number; photo?: string };
    userBestPlayer?: { playerId?: number; name: string; rating: number; photo?: string };
}) => {
    const {
        currentState,
        processedTeams,
        workingLeagueTables,
        workingCups,
        notableTransfers,
        retiredLegends,
        currentSeason,
        playerPosition,
        promotedTeamNames,
        relegatedTeamNames,
        promotionRelegationMap,
        newBalance,
        endMembers,
        updatedPlayerTeamWithTrophies,
        promisesFulfilledCount,
        promisesTotal,
        ballonDorWinner,
        ballonDorTeamName,
        goldenBootWinner,
        goldenBootTeamName,
        maxGoals,
        userTopScorer,
        userBestPlayer,
    } = params;

    const userLeagueId = currentState.team.leagueId;
    const userTable = (!isGuestConfederationLeagueId(userLeagueId) ? workingLeagueTables[userLeagueId] : []) || [];
    const userRow = userTable.find(r => r.teamId === currentState.team.id);
    const leagueChampionTeam = processedTeams.find(t => t.id === userTable[0]?.teamId)?.name || 'Desconocido';

    const cupWinnersList: { cupName: string; winnerName: string }[] = [];
    Object.entries(workingCups).forEach(([, cup]) => {
        if (cup?.winnerId) {
            const winnerTeam = processedTeams.find(t => t.id === cup.winnerId);
            if (winnerTeam) {
                cupWinnersList.push({ cupName: cup.name, winnerName: winnerTeam.name });
            }
        }
    });

    const allLeagueChampions: NonNullable<SeasonHistoryRecord['leagueChampions']> = [];
    Object.entries(workingLeagueTables).forEach(([lid, rows]) => {
        if (!rows || rows.length === 0) return;
        const champTeam = processedTeams.find(t => t.id === rows[0].teamId);
        if (!champTeam) return;
        const runnerUpTeam = rows[1] ? processedTeams.find(t => t.id === rows[1].teamId) : undefined;
        allLeagueChampions.push({
            leagueId: lid,
            leagueName: LEAGUE_TROPHY_NAMES[lid] || lid.replace(/_/g, ' '),
            champion: champTeam.name,
            runnerUp: runnerUpTeam?.name,
            points: rows[0].points
        });
    });

    const userSeasonDeals = (currentState.worldTransferRecords || []).filter(
        w => w.season === currentSeason && w.isUserClub
    );
    const seasonWorldTransfers: WorldTransferRecord[] = [
        ...userSeasonDeals,
        ...notableTransfers.map(t => ({
            season: currentSeason,
            playerName: t.playerName,
            rating: t.rating,
            fromTeam: t.fromTeam,
            toTeam: t.toTeam,
            fee: t.fee,
            isUserClub: t.fromTeam === currentState.team.name || t.toTeam === currentState.team.name
        }))
    ].sort((a, b) => b.fee - a.fee);

    const endDebt = (currentState.finances?.activeLoans || []).reduce((sum, l) => sum + (l.remainingAmount || 0), 0);

    const seasonRecord: SeasonHistoryRecord = {
        season: currentSeason,
        leagueId: userLeagueId,
        leagueName: (!isGuestConfederationLeagueId(userLeagueId) ? LEAGUE_TROPHY_NAMES[userLeagueId] : undefined) || userLeagueId.replace(/_/g, ' '),
        userTeamId: currentState.team.id,
        userTeamName: currentState.team.name,
        userPosition: playerPosition,
        userPoints: userRow?.points || 0,
        userWon: userRow?.won || 0,
        userDrawn: userRow?.drawn || 0,
        userLost: userRow?.lost || 0,
        leagueChampion: leagueChampionTeam,
        cupWinners: cupWinnersList,
        ballonDorWinner: ballonDorWinner ? {
            playerId: ballonDorWinner.id,
            name: ballonDorWinner.name,
            teamName: ballonDorTeamName || processedTeams.find(t => t.squad.some(p => p.id === ballonDorWinner.id))?.name || 'Club',
            rating: ballonDorWinner.rating,
            photo: ballonDorWinner.photo
        } : undefined,
        goldenBootWinner: goldenBootWinner ? {
            playerId: goldenBootWinner.id,
            name: goldenBootWinner.name,
            teamName: goldenBootTeamName || processedTeams.find(t => t.squad.some(p => p.id === goldenBootWinner.id))?.name || 'Club',
            goals: maxGoals,
            photo: goldenBootWinner.photo
        } : undefined,
        promotedTeams: promotedTeamNames,
        relegatedTeams: relegatedTeamNames,
        endBalance: newBalance,
        leagueChampions: allLeagueChampions,
        promotionRelegationMap,
        worldTransfers: seasonWorldTransfers,
        retiredLegends: retiredLegends.slice(0, 12).map(r => ({
            name: r.name,
            teamName: r.teamName,
            age: r.age,
            rating: r.rating
        })),
        userClubAwards: {
            topScorer: userTopScorer,
            bestPlayer: userBestPlayer,
            endBalance: newBalance,
            endDebt,
            endMembers,
            endStadiumCapacity: currentState.stadium.capacity,
            endFacilityLevel: currentState.stadium.facilityLevel,
            endSquadOvr: updatedPlayerTeamWithTrophies.squadPower?.overall || 70,
            ffpStatus: currentState.finances?.ffp?.status,
            promisesFulfilled: promisesFulfilledCount,
            promisesTotal
        }
    };

    const updatedWorldTransferRecords: WorldTransferRecord[] = [
        ...(currentState.worldTransferRecords || []),
        ...seasonWorldTransfers
    ]
        .filter((item, idx, arr) =>
            arr.findIndex(x => x.season === item.season && x.playerName === item.playerName && x.toTeam === item.toTeam) === idx
        )
        .sort((a, b) => b.fee - a.fee)
        .slice(0, 30);

    return {
        seasonRecord,
        updatedSeasonHistory: [...(currentState.seasonHistory || []), seasonRecord],
        updatedWorldTransferRecords,
        promisesFulfilledCount,
    };
};

export const buildSeasonNewsItems = (params: {
    currentState: GameState;
    processedTeams: Team[];
    updatedPlayerTeam: Team;
    promotionRelegationMap: Array<{ leagueName: string; promoted: string[]; relegated: string[] }>;
    allMovementNews: string[];
    trophiesToAward: Array<{ teamId: number; name: string; type: 'league' | 'cup' }>;
    ballonDorWinner: Player | null;
    ballonDorTeamName: string;
    ballonDorGoals: number;
    ballonDorAssists: number;
    goldenBootWinner: Player | null;
    goldenBootTeamName: string;
    maxGoals: number;
    retiredLegends: Array<{ name: string; teamName: string; age: number; rating: number }>;
    notableTransfers: Array<{ playerId?: number; playerName: string; playerPhoto?: string; position?: string; rating: number; fromTeamId?: number; fromTeam: string; toTeamId?: number; toTeam: string; fee: number }>;
    promiseNewsBody: string;
    promisesDelta: number;
    newSeasonYear: number;
    currentSeason: number;
    newDate: Date;
    newSeasonCups: GameState['cups'];
    prizeMoney: number;
    playerPosition: number;
    bonusMessages: string[];
    totalEndSeasonIncome: number;
    seasonMembershipNotes: string[];
    activeMembers: number;
    youthBlockedByFullRoster: boolean;
    expiredUserPlayers: Player[];
    expiringNextYearUserPlayers: Player[];
    formatDateFn: (d: Date) => string;
    formatCurrencyFn: (n: number) => string;
    isCwcSeason: boolean;
    cwcHostCountryName: string;
    maxFirstTeamSize: number;
    maxReserveSize: number;
}): NewsItem[] => {
    const {
        currentState,
        processedTeams,
        updatedPlayerTeam,
        promotionRelegationMap,
        allMovementNews,
        trophiesToAward,
        ballonDorWinner,
        ballonDorTeamName,
        ballonDorGoals,
        ballonDorAssists,
        goldenBootWinner,
        goldenBootTeamName,
        maxGoals,
        retiredLegends,
        notableTransfers,
        promiseNewsBody,
        promisesDelta,
        newSeasonYear,
        currentSeason,
        newDate,
        newSeasonCups,
        prizeMoney,
        playerPosition,
        bonusMessages,
        totalEndSeasonIncome,
        seasonMembershipNotes,
        activeMembers,
        youthBlockedByFullRoster,
        expiredUserPlayers,
        expiringNextYearUserPlayers,
        formatDateFn,
        formatCurrencyFn,
        isCwcSeason,
        cwcHostCountryName,
        maxFirstTeamSize,
        maxReserveSize,
    } = params;

    const shockRelegations = promotionRelegationMap
        .flatMap(m => m.relegated.map(name => ({ leagueName: m.leagueName, name })))
        .filter(item => processedTeams.find(t => t.name === item.name)?.tier === 'Top');

    const proRelNews: NewsItem = {
        id: `pro_rel_${newSeasonYear}`,
        headline: shockRelegations.length > 0
            ? `Sacudón mundial en los descensos ${currentSeason}: cae ${shockRelegations[0].name}`
            : `Ascensos y Descensos Globales · Temporada ${newSeasonYear}`,
        subheadline: shockRelegations.length > 0
            ? `${shockRelegations.map(s => `${s.name} (${s.leagueName})`).slice(0, 3).join(', ')} pierden la categoría tras un año crítico.`
            : `Movimiento oficial de plazas entre las principales divisiones de cara al ciclo ${newSeasonYear}.`,
        body: `Resumen oficial de movimientos en las ligas al cierre de ${currentSeason}:\n${allMovementNews.join('\n')}`,
        date: formatDateFn(newDate),
        type: shockRelegations.length > 0 ? 'warning' : 'institutional',
        badgeLabel: shockRelegations.length > 0 ? 'BOMBA DE DESCENSO' : 'ASCENSOS Y DESCENSOS',
        statCallout: shockRelegations.length > 0
            ? { label: 'Descenso Histórico', value: shockRelegations[0].name, detail: shockRelegations[0].leagueName }
            : undefined,
        sourceName: 'World Football Desk',
        isBreaking: shockRelegations.length > 0,
        tags: ['Temporada ' + newSeasonYear, 'Ascensos', 'Descensos'],
    };

    const uclWinnerName = trophiesToAward.find(t => t.name === 'UEFA Champions League')?.teamId;
    const libWinnerName = trophiesToAward.find(t => t.name === 'Copa Libertadores')?.teamId;
    const uclClub = uclWinnerName ? processedTeams.find(t => t.id === uclWinnerName)?.name : undefined;
    const libClub = libWinnerName ? processedTeams.find(t => t.id === libWinnerName)?.name : undefined;

    const seasonNews: NewsItem = {
        id: `season_start_${newSeasonYear}`,
        headline: `Comienza la Temporada ${newSeasonYear}-${newSeasonYear + 1} en ${updatedPlayerTeam.name}`,
        subheadline: `Arranca un nuevo año oficial tras el cierre de ${currentSeason}${uclClub || libClub ? ` (${[uclClub ? `UCL: ${uclClub}` : '', libClub ? `Libertadores: ${libClub}` : ''].filter(Boolean).join(' · ')})` : ''}.`,
        body: `La pretemporada ha terminado y el balón vuelve a rodar en ${newSeasonYear}. Nuevos juveniles asoman desde las divisiones formativas y los objetivos presidenciales entran en juego.${uclClub || libClub ? `\n\nVigentes monarcas continentales: ${[uclClub ? `Champions League: ${uclClub}` : '', libClub ? `Copa Libertadores: ${libClub}` : ''].filter(Boolean).join(' | ')}.` : ''}`,
        date: formatDateFn(newDate),
        type: 'institutional',
        badgeLabel: `TEMPORADA ${newSeasonYear}`,
        sourceName: 'Apex Global Wire',
        tags: [`Temporada ${newSeasonYear}`, updatedPlayerTeam.shortName || updatedPlayerTeam.name],
    };

    const awardNewsItems: NewsItem[] = [];
    if (ballonDorWinner) {
        awardNewsItems.push({
            id: `ballondor_${newSeasonYear}`,
            headline: `Balón de Oro ${currentSeason}: ${ballonDorWinner.name} reina en el mundo`,
            subheadline: `La figura de ${ballonDorTeamName || 'la élite'} (${ballonDorWinner.rating} OVR) se consagra con el máximo galardón individual.`,
            body: `Tras una temporada descomunal con ${ballonDorTeamName || 'su club'} (${ballonDorGoals} goles y ${ballonDorAssists} asistencias oficiales), ${ballonDorWinner.name} fue elegido ganador del Balón de Oro ${currentSeason}.\n\nSu jerarquía determinante en las citas clave inclinó la votación de la prensa internacional.`,
            date: formatDateFn(newDate),
            type: 'achievement',
            badgeLabel: 'BALÓN DE ORO',
            statCallout: { label: `Temporada ${currentSeason}`, value: `${ballonDorWinner.rating} OVR · ${ballonDorGoals}G / ${ballonDorAssists}A`, detail: ballonDorTeamName || undefined },
            sourceName: 'Apex Global Wire',
            isBreaking: true,
            tags: ['Balón de Oro', ballonDorTeamName || 'Premios'],
            playerId: ballonDorWinner.id,
            playerName: ballonDorWinner.name,
            playerPhoto: ballonDorWinner.photo,
        });
    }
    if (goldenBootWinner) {
        awardNewsItems.push({
            id: `goldenboot_${newSeasonYear}`,
            headline: `Bota de Oro ${currentSeason}: ${goldenBootWinner.name} firma ${maxGoals} goles`,
            subheadline: `El artillero de ${goldenBootTeamName || 'la temporada'} lidera la tabla goleadora del planeta.`,
            body: `${goldenBootWinner.name} (${goldenBootWinner.rating} OVR) cerró el curso ${currentSeason} con ${maxGoals} anotaciones oficiales defendiendo la camiseta de ${goldenBootTeamName || 'su equipo'}, alzándose con la Bota de Oro.`,
            date: formatDateFn(newDate),
            type: 'achievement',
            badgeLabel: 'BOTA DE ORO',
            statCallout: { label: 'Goleador Mundial', value: `${maxGoals} goles`, detail: `${goldenBootWinner.name} (${goldenBootTeamName})` },
            sourceName: 'Apex Global Wire',
            tags: ['Bota de Oro', goldenBootTeamName || 'Goleadores'],
            playerId: goldenBootWinner.id,
            playerName: goldenBootWinner.name,
            playerPhoto: goldenBootWinner.photo,
        });
    }

    const finalNewsFeed: NewsItem[] = [proRelNews, seasonNews, ...awardNewsItems, ...currentState.newsFeed];

    if (isCwcSeason && newSeasonCups.clubWorldCup?.groups?.length) {
        const userInCwc = newSeasonCups.clubWorldCup.groups.some(g => g.teams.includes(updatedPlayerTeam.id));
        finalNewsFeed.unshift({
            id: `cwc_launch_${newSeasonYear}`,
            headline: `Año de Mundial de Clubes FIFA ${newSeasonYear} (${cwcHostCountryName})`,
            subheadline: userInCwc
                ? `¡${updatedPlayerTeam.name} forma parte de los 32 clasificados tras el ciclo de 4 años!`
                : `Los 32 campeones y líderes del ranking cuatrienal de las 6 confederaciones ya conocen sus grupos.`,
            body: `Tras completarse el ciclo clasificatorio ${newSeasonYear - 4}–${newSeasonYear - 1}, la FIFA sorteó los 8 grupos del Mundial de Clubes ${newSeasonYear} en ${cwcHostCountryName} bajo restricción geográfica y tope de clubes por país.`,
            date: formatDateFn(newDate),
            type: userInCwc ? 'achievement' : 'institutional',
            badgeLabel: `MUNDIAL DE CLUBES ${newSeasonYear}`,
            sourceName: 'FIFA Press Office',
            isBreaking: true,
            tags: ['Mundial de Clubes', cwcHostCountryName]
        });
    }

    if (retiredLegends.length > 0) {
        finalNewsFeed.unshift({
            id: `retirements_${newSeasonYear}`,
            headline: `Retiro de Figuras y Leyendas (${newSeasonYear})`,
            body: `Cuelgan las botas destacados futbolistas que marcaron una época:\n${retiredLegends.slice(0, 5).map(r => `• ${r.name} (${r.teamName}, ${r.age} años - Med: ${r.rating})`).join('\n')}\n¡Nuevas promesas surgen de las inferiores con hambre de gloria!`,
            date: formatDateFn(newDate),
            type: 'standard'
        });
    }

    if (notableTransfers.length > 0) {
        const sortedHighlights = [...notableTransfers]
            .sort((a, b) => b.fee - a.fee)
            .slice(0, 5)
            .map(t => ({
                playerId: t.playerId,
                playerName: t.playerName,
                playerPhoto: t.playerPhoto,
                position: t.position,
                rating: t.rating,
                fromTeamId: t.fromTeamId,
                fromTeamName: t.fromTeam,
                toTeamId: t.toTeamId,
                toTeamName: t.toTeam,
                fee: t.fee,
                isUserClub: false,
            }));
        const topHighlight = sortedHighlights[0];
        finalNewsFeed.unshift({
            id: `ai_transfers_${newSeasonYear}`,
            headline: `Mercado Global: Bombazos y Fichajes`,
            subheadline: topHighlight
                ? `${topHighlight.playerName} encabezó la ventana rumbo a ${topHighlight.toTeamName} por ${formatCurrencyFn(topHighlight.fee)}.`
                : undefined,
            body: `Los clubes rivales movieron el mercado intensamente en busca del título:\n${sortedHighlights.map(t => `• ${t.playerName} (${t.position || 'JUG'}, Med: ${t.rating || '-'}): ${t.fromTeamName} ➔ ${t.toTeamName} (${formatCurrencyFn(t.fee)})`).join('\n')}`,
            date: formatDateFn(newDate),
            type: 'transfer',
            sourceName: 'Apex Global Wire',
            playerId: topHighlight?.playerId,
            playerName: topHighlight?.playerName,
            playerPhoto: topHighlight?.playerPhoto,
            transferMeta: topHighlight,
            transferHighlights: sortedHighlights,
        });
    }

    if (promiseNewsBody) {
        finalNewsFeed.unshift({
            id: `promises_${newSeasonYear}`,
            headline: `Evaluación de Promesas Electorales`,
            body: promiseNewsBody,
            date: formatDateFn(newDate),
            type: promisesDelta >= 0 ? 'achievement' : 'warning'
        });
    }

    const membershipLine = seasonMembershipNotes.length > 0
        ? `\nPadrón de Socios: ${seasonMembershipNotes.join(' | ')} (Total: ${activeMembers.toLocaleString()})`
        : '';

    finalNewsFeed.unshift({
        id: `prize_${newSeasonYear}`,
        headline: `Balance de Final de Temporada`,
        body: `Premios de Liga: ${formatCurrencyFn(prizeMoney)} por terminar ${playerPosition}º.${bonusMessages.length > 0 ? '\n' + bonusMessages.join('\n') : ''}\nTotal neto ingresado: ${formatCurrencyFn(totalEndSeasonIncome)}${membershipLine}`,
        date: formatDateFn(newDate),
        type: 'achievement'
    });

    if (youthBlockedByFullRoster) {
        finalNewsFeed.unshift({
            id: `academy_full_${newSeasonYear}`,
            headline: 'Cupo de Plantel y Reserva Completo',
            subheadline: 'No pudieron incorporarse nuevos juveniles por falta de vacantes.',
            body: `Tu Primer Equipo (${maxFirstTeamSize}/${maxFirstTeamSize}) y tu Reserva (${maxReserveSize}/${maxReserveSize}) están al máximo de capacidad. Vende o libera futbolistas para hacer lugar a futuras promesas.`,
            date: formatDateFn(newDate),
            type: 'warning',
            sourceName: 'Dirección Deportiva'
        });
    }

    if (expiredUserPlayers.length > 0) {
        finalNewsFeed.unshift({
            id: `contracts_expired_${newSeasonYear}`,
            headline: `Salidas por Fin de Contrato (${expiredUserPlayers.length})`,
            body: `Finalizaron su vínculo sin renovación y pasaron a Agentes Libres: ${expiredUserPlayers.slice(0, 5).map(p => `${p.name} (${p.rating})`).join(', ')}.`,
            date: formatDateFn(newDate),
            type: 'warning',
            sourceName: 'Dirección Deportiva'
        });
    }
    if (expiringNextYearUserPlayers.length > 0) {
        finalNewsFeed.unshift({
            id: `contracts_warning_${newSeasonYear}`,
            headline: `Alerta Contractual: ${expiringNextYearUserPlayers.length} en su Último Año`,
            body: `Entran en su último año de contrato y quedarán libres la próxima temporada si no renuevan o se venden: ${expiringNextYearUserPlayers.slice(0, 5).map(p => p.name).join(', ')}.`,
            date: formatDateFn(newDate),
            type: 'institutional',
            sourceName: 'Secretaría Técnica'
        });
    }

    return finalNewsFeed.slice(0, 45);
};
