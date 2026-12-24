import { GameState, Player, NewsItem } from '../../types';
import { formatDate, formatCurrency, normalizeMonetaryValue } from '../../utils';
import { awardPresidentXp, getPresidentialStyleModifiers } from '../../services/presidentialProgression';
import { canAddYouthProspect, canMoveToReserve, canPromoteToFirstTeam, getMaxReserveCapacity } from '../../services/squadRules';
import { calculateSquadPower } from '../../services/squadProgressionService';
import { evaluateClubFfpSnapshot, appendLedgerEntry, resolveClubFacilities } from '../../services/economy';
import type { GameAction } from '../reducer';

// Actions handled by this reducer
type SquadAction = Extract<GameAction,
    | { type: 'PROMOTE_PLAYER' }
    | { type: 'PROMOTE_YOUTH' }
    | { type: 'DEMOTE_TO_RESERVE' }
    | { type: 'RELEASE_RESERVE_PLAYER' }
    | { type: 'ADD_YOUTH_PLAYER' }
    | { type: 'SET_VIEWING_PLAYER' }
    | { type: 'SET_CUSTOM_LINEUP' }
    | { type: 'RENEW_PLAYER_CONTRACT' }
    | { type: 'TALK_TO_PLAYER' }
    | { type: 'RESPOND_COACH_REQUEST' }
    | { type: 'AWARD_TEAM_BONUS' }
>;

export function handleSquadAction(state: GameState, action: SquadAction): GameState {
    switch (action.type) {
        case 'SET_CUSTOM_LINEUP': {
            const { formation, starterIds, benchIds, autoRotateTired } = action.payload;
            const newTeam = {
                ...state.team,
                customLineup: {
                    formation,
                    starterIds,
                    ...(benchIds !== undefined ? { benchIds } : {}),
                    ...(autoRotateTired !== undefined
                        ? { autoRotateTired }
                        : state.team.customLineup?.autoRotateTired !== undefined
                            ? { autoRotateTired: state.team.customLineup.autoRotateTired }
                            : {})
                }
            };
            const newAllTeams = state.allTeams.map(t => t.id === newTeam.id ? newTeam : t);
            return {
                ...state,
                team: newTeam,
                allTeams: newAllTeams
            };
        }
        case 'PROMOTE_PLAYER': {
            const player = action.payload;
            const check = canPromoteToFirstTeam(state.team.squad, player, state.team.leagueId, state.gameMode);
            if (!check.allowed) return state;

            // Remove from academy/reserve, add to main squad
            const newAcademy = state.youthAcademy.filter(p => p.id !== player.id);
            const promotedPlayer: Player = {
                ...player,
                contractYears: player.contractYears > 0 ? player.contractYears : 3,
                wage: player.wage && player.wage > 0 ? player.wage : 5000,
                morale: 'Feliz'
            };
            const newSquad = [...state.team.squad, promotedPlayer];
            const newWages = state.finances.weeklyWages + promotedPlayer.wage;

            const baseNewTeam = { ...state.team, squad: newSquad };
            const newTeam = { ...baseNewTeam, squadPower: calculateSquadPower(baseNewTeam) };
            const newAllTeams = state.allTeams.map(t => t.id === newTeam.id ? newTeam : t);

            const newsItem: NewsItem = {
                id: `promote_${Date.now()}`,
                headline: `Ascenso al Primer Equipo: ${player.name}`,
                body: `El futbolista ${player.name} (${player.age || 18} años) sube desde la Reserva/Cantera al plantel profesional de ${state.team.name}.`,
                date: formatDate(state.currentDate),
                type: 'achievement',
                sourceName: 'Comunicado Oficial',
                playerId: promotedPlayer.id,
                playerName: promotedPlayer.name,
                playerPhoto: promotedPlayer.photo
            };

            const updatedCoachReport = state.coachReport
                ? {
                    ...state.coachReport,
                    promotions: state.coachReport.promotions.filter(p => p.id !== player.id)
                }
                : undefined;

            const styleMods = getPresidentialStyleModifiers(state.playerProfile?.style);
            const xpReward = 2 + styleMods.youthPromotionXpBonus;
            const approvalBoost = styleMods.id === 'Canterano' ? 2 : 0;

            return {
                ...state,
                team: newTeam,
                allTeams: newAllTeams,
                youthAcademy: newAcademy,
                coachReport: updatedCoachReport,
                playerProfile: awardPresidentXp(state.playerProfile, xpReward, state.gameMode),
                fanApproval: approvalBoost > 0 ? {
                    ...state.fanApproval,
                    rating: Math.min(100, (state.fanApproval?.rating || 60) + approvalBoost)
                } : state.fanApproval,
                finances: { ...state.finances, weeklyWages: newWages },
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 20)
            };
        }

        case 'PROMOTE_YOUTH': {
            const playerId = action.payload;
            const playerToPromote = state.youthAcademy.find(p => p.id === playerId);

            if (!playerToPromote) return state;

            const check = canPromoteToFirstTeam(state.team.squad, playerToPromote, state.team.leagueId, state.gameMode);
            if (!check.allowed) return state;

            const promotedPlayer: Player = {
                ...playerToPromote,
                contractYears: 3,
                wage: playerToPromote.wage && playerToPromote.wage > 0 ? playerToPromote.wage : 5000,
                morale: 'Feliz'
            };

            const baseUpdatedTeam = {
                ...state.team,
                squad: [...state.team.squad, promotedPlayer]
            };
            const updatedTeam = {
                ...baseUpdatedTeam,
                squadPower: calculateSquadPower(baseUpdatedTeam)
            };
            const updatedAllTeams = state.allTeams.map(t => t.id === updatedTeam.id ? updatedTeam : t);
            const updatedCoachReport = state.coachReport
                ? {
                    ...state.coachReport,
                    promotions: state.coachReport.promotions.filter(p => p.id !== playerId)
                }
                : undefined;

            const newsItem: NewsItem = {
                id: `promote_youth_${Date.now()}`,
                headline: `Promoción de Cantera: ${promotedPlayer.name}`,
                body: `A pedido del cuerpo técnico, ${promotedPlayer.name} (${promotedPlayer.position}, ${promotedPlayer.rating} OVR) firma contrato profesional y sube al primer equipo.`,
                date: formatDate(state.currentDate),
                type: 'achievement',
                sourceName: 'Comunicado Oficial',
                playerId: promotedPlayer.id,
                playerName: promotedPlayer.name,
                playerPhoto: promotedPlayer.photo
            };

            const styleMods = getPresidentialStyleModifiers(state.playerProfile?.style);
            const xpReward = 2 + styleMods.youthPromotionXpBonus;
            const approvalBoost = styleMods.id === 'Canterano' ? 2 : 0;

            return {
                ...state,
                youthAcademy: state.youthAcademy.filter(p => p.id !== playerId),
                team: updatedTeam,
                allTeams: updatedAllTeams,
                coachReport: updatedCoachReport,
                playerProfile: awardPresidentXp(state.playerProfile, xpReward, state.gameMode),
                fanApproval: approvalBoost > 0 ? {
                    ...state.fanApproval,
                    rating: Math.min(100, (state.fanApproval?.rating || 60) + approvalBoost)
                } : state.fanApproval,
                finances: {
                    ...state.finances,
                    weeklyWages: state.finances.weeklyWages + promotedPlayer.wage
                },
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'DEMOTE_TO_RESERVE': {
            const playerId = action.payload;
            const player = state.team.squad.find(p => p.id === playerId);
            if (!player) return state;

            const reserveCapacity = getMaxReserveCapacity(resolveClubFacilities(state.team, state.stadium).youthAcademy.level);
            const check = canMoveToReserve(state.team.squad, state.youthAcademy, player, reserveCapacity);
            if (!check.allowed) return state;

            const updatedSquad = state.team.squad.filter(p => p.id !== playerId);
            const updatedLineup = state.team.customLineup
                ? {
                    ...state.team.customLineup,
                    starterIds: state.team.customLineup.starterIds.filter(id => id !== playerId),
                    benchIds: state.team.customLineup.benchIds?.filter(id => id !== playerId)
                }
                : undefined;

            const baseDemotedTeam = {
                ...state.team,
                squad: updatedSquad,
                customLineup: updatedLineup
            };
            const updatedTeam = {
                ...baseDemotedTeam,
                squadPower: calculateSquadPower(baseDemotedTeam)
            };
            const updatedAllTeams = state.allTeams.map(t => t.id === updatedTeam.id ? updatedTeam : t);

            return {
                ...state,
                team: updatedTeam,
                allTeams: updatedAllTeams,
                youthAcademy: [player, ...state.youthAcademy],
                finances: {
                    ...state.finances,
                    weeklyWages: Math.max(0, state.finances.weeklyWages - (player.wage || 0))
                }
            };
        }

        case 'RELEASE_RESERVE_PLAYER': {
            const playerId = action.payload;
            const target = state.youthAcademy.find(p => p.id === playerId);
            if (!target) return state;

            return {
                ...state,
                youthAcademy: state.youthAcademy.filter(p => p.id !== playerId),
                incomingOffers: state.incomingOffers.filter(o => o.playerId !== playerId),
            };
        }

        case 'ADD_YOUTH_PLAYER': {
            const reserveCapacity = getMaxReserveCapacity(resolveClubFacilities(state.team, state.stadium).youthAcademy.level);
            const check = canAddYouthProspect(state.team.squad, state.youthAcademy, reserveCapacity);
            if (!check.allowed) return state;
            return {
                ...state,
                youthAcademy: [...state.youthAcademy, action.payload]
            };
        }

        case 'SET_VIEWING_PLAYER': {
            // UI-only viewingPlayer lives in Zustand outside GameState
            return state;
        }

        case 'RENEW_PLAYER_CONTRACT': {
            const { playerId, contractYearsBonus, wageMultiplier = 1.15, newWage: explicitWage, role, renewalBonus = 0, agentFee = 0, releaseClause } = action.payload;
            const normBonus = Math.max(0, normalizeMonetaryValue(renewalBonus, 0));
            const normAgentFee = Math.max(0, normalizeMonetaryValue(agentFee, 0));
            const totalUpfrontCost = normBonus + normAgentFee;
            const currentBalance = normalizeMonetaryValue(state.finances.balance, 0);
            if (totalUpfrontCost > 0 && currentBalance < totalUpfrontCost) {
                return state;
            }

            const inFirstTeam = state.team.squad.find(p => p.id === playerId);
            const inReserve = (state.youthAcademy || []).find(p => p.id === playerId);
            const targetPlayer = inFirstTeam || inReserve;
            if (!targetPlayer) return state;

            const nextWage = explicitWage !== undefined
                ? Math.max(500, Math.round(explicitWage))
                : Math.round(targetPlayer.wage * wageMultiplier);
            const wageDelta = inFirstTeam ? (nextWage - targetPlayer.wage) : 0;

            if (state.gameMode !== 'FREE' && state.finances.ffp?.embargoActive && (wageDelta > 0 || totalUpfrontCost > 0)) {
                return state;
            }

            if (state.gameMode !== 'FREE' && inFirstTeam && state.finances.wageBudget !== undefined && wageDelta > 0) {
                const committedWages = state.team.squad.reduce((sum, p) => sum + (p.wage || 0), 0);
                if (committedWages + wageDelta > state.finances.wageBudget) {
                    return state;
                }
            }

            const applyRenewal = (p: Player): Player => ({
                ...p,
                contractYears: Math.max(1, (p.contractYears || 0) + contractYearsBonus),
                wage: nextWage,
                preferredRole: role || p.preferredRole,
                ...(releaseClause !== undefined ? { releaseClause } : {}),
                requestedTransfer: false,
                morale: 'Feliz' as const
            });

            const updatedSquad = state.team.squad.map(p => (p.id === playerId ? applyRenewal(p) : p));
            const updatedReserve = (state.youthAcademy || []).map(p => (p.id === playerId ? applyRenewal(p) : p));
            const updatedTeam = { ...state.team, squad: updatedSquad };
            const updatedAllTeams = state.allTeams.map(t => (t.id === updatedTeam.id ? updatedTeam : t));
            const newBalance = currentBalance - totalUpfrontCost;

            const newsItem: NewsItem = {
                id: `renew_${Date.now()}_${playerId}`,
                headline: `Renovación Oficial: ${targetPlayer.name}`,
                body: `${targetPlayer.name} extendió su vínculo por +${contractYearsBonus} año(s) con un salario semanal de ${formatCurrency(nextWage)}${normBonus > 0 ? ` y prima de firma de ${formatCurrency(normBonus)}` : ''}${normAgentFee > 0 ? ` (comisión agente: ${formatCurrency(normAgentFee)})` : ''}.`,
                date: formatDate(state.currentDate),
                type: 'institutional',
                sourceName: 'Comunicado Oficial',
                playerId: targetPlayer.id,
                playerName: targetPlayer.name,
                playerPhoto: targetPlayer.photo
            };

            const renewLedger = totalUpfrontCost > 0
                ? appendLedgerEntry(state.finances.ledger, {
                    id: `led_renew_${Date.now()}_${playerId}`,
                    week: state.currentWeek,
                    date: formatDate(state.currentDate),
                    category: 'contract',
                    label: `Prima/agente renovación: ${targetPlayer.name}`,
                    amount: -totalUpfrontCost,
                    balanceAfter: newBalance
                })
                : state.finances.ledger;

            const renewFinancesBase = {
                ...state.finances,
                balance: newBalance,
                weeklyWages: updatedSquad.reduce((sum, p) => sum + (p.wage || 0), 0),
                ...(totalUpfrontCost > 0 ? { balanceHistory: [...(state.finances.balanceHistory || []), newBalance] } : {}),
                ledger: renewLedger
            };
            const refreshedRenewFfp = evaluateClubFfpSnapshot({
                team: updatedTeam,
                stadium: state.stadium,
                sponsors: state.sponsors,
                leagueTables: state.leagueTables,
                scouts: state.scouts,
                playerProfile: state.playerProfile,
                membership: state.membership,
                gameMode: state.gameMode,
                finances: renewFinancesBase
            }, false).ffp;

            return {
                ...state,
                team: updatedTeam,
                allTeams: updatedAllTeams,
                youthAcademy: updatedReserve,
                finances: {
                    ...renewFinancesBase,
                    ffp: refreshedRenewFfp
                },
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 25)
            };
        }

        case 'TALK_TO_PLAYER': {
            const { playerId } = action.payload;
            const TALK_COOLDOWN_WEEKS = 6;
            const targetPlayer = state.team.squad.find(p => p.id === playerId) || (state.youthAcademy || []).find(p => p.id === playerId);
            if (!targetPlayer) return state;
            if (
                targetPlayer.lastMoraleTalkWeek !== undefined &&
                state.currentWeek >= targetPlayer.lastMoraleTalkWeek &&
                state.currentWeek - targetPlayer.lastMoraleTalkWeek < TALK_COOLDOWN_WEEKS
            ) {
                return state;
            }
            const bumpMorale = (p: Player): Player => {
                const betterMorale = p.morale === 'Enojado' ? 'Descontento' : p.morale === 'Descontento' ? 'Normal' : 'Contento';
                const stillWantsOut = p.requestedTransfer && (betterMorale === 'Descontento' || betterMorale === 'Normal');
                return {
                    ...p,
                    morale: betterMorale as Player['morale'],
                    requestedTransfer: stillWantsOut ? true : false,
                    lastMoraleTalkWeek: state.currentWeek,
                };
            };
            const updatedSquad = state.team.squad.map(p => (p.id === playerId ? bumpMorale(p) : p));
            const updatedReserve = state.youthAcademy.map(p => (p.id === playerId ? bumpMorale(p) : p));
            const updatedTeam = { ...state.team, squad: updatedSquad };
            const updatedAllTeams = state.allTeams.map(t => t.id === updatedTeam.id ? updatedTeam : t);

            return {
                ...state,
                team: updatedTeam,
                allTeams: updatedAllTeams,
                youthAcademy: updatedReserve,
            };
        }

        case 'RESPOND_COACH_REQUEST': {
            const { requestId, decision } = action.payload;
            if (!state.team.coach) return state;
            if (state.coachReport?.answeredRequests?.[requestId]) {
                return state;
            }
            const satisfactionDelta = decision === 'PROMISE' ? 6 : -2;
            const newSatisfaction = Math.max(0, Math.min(100, (state.team.coach.satisfactionLevel ?? 75) + satisfactionDelta));
            const updatedCoach = { ...state.team.coach, satisfactionLevel: newSatisfaction };
            const updatedTeam = { ...state.team, coach: updatedCoach };
            const updatedAllTeams = state.allTeams.map(t => t.id === updatedTeam.id ? updatedTeam : t);

            const updatedReport = state.coachReport
                ? {
                    ...state.coachReport,
                    satisfaction: newSatisfaction,
                    answeredRequests: {
                        ...(state.coachReport.answeredRequests || {}),
                        [requestId]: decision
                    }
                }
                : undefined;

            return {
                ...state,
                team: updatedTeam,
                allTeams: updatedAllTeams,
                coachReport: updatedReport
            };
        }

        case 'AWARD_TEAM_BONUS': {
            const { bonusPerPlayer } = action.payload;
            if (state.coachReport?.bonusAwarded) {
                return state;
            }
            const totalCost = bonusPerPlayer * state.team.squad.length;
            if (state.finances.balance < totalCost) {
                return state;
            }
            const newBalance = Math.max(0, state.finances.balance - totalCost);
            const updatedSquad = state.team.squad.map(p => ({
                ...p,
                morale: (p.morale === 'Descontento' || p.morale === 'Enojado' ? 'Normal' : 'Feliz') as Player['morale']
            }));
            const newCoachSatisfaction = state.team.coach
                ? Math.min(100, (state.team.coach.satisfactionLevel || 75) + 8)
                : undefined;
            const updatedCoach = state.team.coach
                ? { ...state.team.coach, satisfactionLevel: newCoachSatisfaction! }
                : undefined;
            const updatedTeam = { ...state.team, squad: updatedSquad, coach: updatedCoach };
            const updatedAllTeams = state.allTeams.map(t => t.id === updatedTeam.id ? updatedTeam : t);
            const updatedReport = state.coachReport
                ? {
                    ...state.coachReport,
                    satisfaction: newCoachSatisfaction ?? state.coachReport.satisfaction,
                    bonusAwarded: true
                }
                : undefined;

            return {
                ...state,
                team: updatedTeam,
                allTeams: updatedAllTeams,
                coachReport: updatedReport,
                boardConfidence: Math.min(100, state.boardConfidence + 3),
                finances: {
                    ...state.finances,
                    balance: newBalance,
                    balanceHistory: [...state.finances.balanceHistory, newBalance]
                }
            };
        }

        default:
            return state;
    }
}
