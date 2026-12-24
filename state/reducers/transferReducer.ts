import { GameState, Player, Offer, NewsItem, WorldTransferRecord, CinematicEvent } from '../../types';
import { formatDate, formatCurrency, isTransferWindowOpen, normalizeMonetaryValue } from '../../utils';
import {
    MAX_OFFERS_PER_PLAYER,
    OFFER_EXPIRY_WEEKS,
    canRegisterInFirstTeam,
    getMaxReserveCapacity,
    sanitizeIncomingOffers
} from '../../services/squadRules';
import { resolvePlayerNationality } from '../../services/nationalityService';
import { applyMembershipEventBoost, generateClubMembership } from '../../services/membership';
import { calculateFanApproval } from '../../services/political';
import { getRegionalWageScale, calculateFinancialBreakdown, getNetWeeklyIncome, evaluateFinancialHealth, getTransferRetentionRate, getTransferSaleTaxRate, evaluateClubFfpSnapshot, appendLedgerEntry, calculateIntrinsicPlayerValue, resolveClubFacilities } from '../../services/economy';
import { calculateSquadPower } from '../../services/squadProgressionService';
import type { GameAction } from '../reducer';

// Actions handled by this reducer
type TransferAction = Extract<GameAction,
    | { type: 'ADD_OFFER' }
    | { type: 'ACCEPT_OFFER' }
    | { type: 'REJECT_OFFER' }
    | { type: 'REJECT_PLAYER_OFFERS' }
    | { type: 'CLEAR_LOW_OFFERS' }
    | { type: 'REJECT_SPONTANEOUS_OFFERS' }
    | { type: 'RECORD_NEGOTIATION_LOCKOUT' }
    | { type: 'COUNTER_OFFER' }
    | { type: 'UPDATE_OFFER' }
    | { type: 'SIGN_PLAYER' }
    | { type: 'LOAN_IN_PLAYER' }
    | { type: 'LOAN_OUT_PLAYER' }
    | { type: 'EXERCISE_LOAN_OPTION' }
    | { type: 'TOGGLE_TRANSFER_LIST' }
    | { type: 'TOGGLE_UNTOUCHABLE' }
    | { type: 'OFFER_PLAYER_TO_CLUBS' }
>;

export function handleTransferAction(state: GameState, action: TransferAction): GameState {
    switch (action.type) {
        case 'ADD_OFFER': {
            const combined = [
                ...state.incomingOffers,
                {
                    ...action.payload,
                    status: action.payload.status || 'pending',
                    createdWeek: action.payload.createdWeek ?? state.currentWeek,
                    expiresWeek: action.payload.expiresWeek ?? (state.currentWeek + OFFER_EXPIRY_WEEKS)
                }
            ];
            return {
                ...state,
                incomingOffers: sanitizeIncomingOffers(
                    combined,
                    [...state.team.squad, ...(state.youthAcademy || [])],
                    state.currentWeek,
                    true
                )
            };
        }

        case 'UPDATE_OFFER': {
            return {
                ...state,
                incomingOffers: state.incomingOffers.map(o => o.id === action.payload.id ? action.payload : o)
            };
        }

        case 'COUNTER_OFFER': {
            const { offerId, counterAmount } = action.payload;
            return {
                ...state,
                incomingOffers: state.incomingOffers.map(o =>
                    o.id === offerId
                        ? { ...o, counterOfferValue: counterAmount, status: 'negotiating' }
                        : o
                )
            };
        }

        case 'ACCEPT_OFFER': {
            const offer = state.incomingOffers.find(o => o.id === action.payload.offerId);
            if (!offer) return state;

            const inFirstTeam = state.team.squad.find(p => p.id === offer.playerId);
            const inReserve = (state.youthAcademy || []).find(p => p.id === offer.playerId);
            const player = inFirstTeam || inReserve;
            if (!player || player.loan) return state;

            const offeringTeam = state.allTeams.find(t => t.id === offer.offeringTeamId);
            const finalFee = normalizeMonetaryValue(offer.counterOfferValue || offer.offerValue);

            // Update finances with honest single-cash accounting + solidarity tax + solvency retention %
            const currentTransferBudget = normalizeMonetaryValue(state.finances.transferBudget);
            const currentBalance = normalizeMonetaryValue(state.finances.balance);
            const saleTaxRate = getTransferSaleTaxRate(state.team.leagueId, finalFee);
            const taxAndSolidarity = Math.round(finalFee * saleTaxRate);
            const baseNetProceeds = Math.max(0, finalFee - taxAndSolidarity);
            const sellOnPct = Math.max(0, Math.min(25, player.futureSellOnPct || 0));
            const sellOnDeduction = sellOnPct > 0 ? Math.round(baseNetProceeds * (sellOnPct / 100)) : 0;
            const netProceeds = Math.max(0, baseNetProceeds - sellOnDeduction);

            const playerTable = state.leagueTables[state.team.leagueId] || [];
            const playerPosition = playerTable.find(r => r.teamId === state.team.id)?.position || 10;
            const breakdown = calculateFinancialBreakdown(
                state.team, state.stadium, state.sponsors, playerPosition,
                { bought: 0, sold: 0 }, false, state.team.leagueId,
                state.finances.ticketPolicy, state.finances.activeLoans || [], state.finances.clubDirectives,
                state.scouts, state.playerProfile?.style, state.membership, state.finances.membershipPolicy
            );
            const health = evaluateFinancialHealth(state.finances, getNetWeeklyIncome(breakdown), 30, state.team.leagueId);
            const retentionRate = getTransferRetentionRate(health.grade);
            const budgetReinvestment = Math.round(netProceeds * retentionRate);

            const newBalance = currentBalance + netProceeds;
            const newTransferBudget = currentTransferBudget + budgetReinvestment;
            const newWages = inFirstTeam
                ? Math.max(0, state.finances.weeklyWages - player.wage)
                : state.finances.weeklyWages;

            // Update squad / reserve & remove from customLineup if starter
            const newSquad = inFirstTeam
                ? state.team.squad.filter(p => p.id !== player.id)
                : state.team.squad;
            const newReserve = inReserve
                ? state.youthAcademy.filter(p => p.id !== player.id)
                : state.youthAcademy;
            const updatedLineup = state.team.customLineup
                ? {
                    ...state.team.customLineup,
                    starterIds: state.team.customLineup.starterIds.filter(id => id !== player.id),
                    benchIds: state.team.customLineup.benchIds?.filter(id => id !== player.id)
                }
                : undefined;

            const baseNewTeam = { ...state.team, squad: newSquad, customLineup: updatedLineup };
            const newTeam = { ...baseNewTeam, squadPower: calculateSquadPower(baseNewTeam) };

            // Add player to offering team & recalculate squadPower
            const updatedOfferingTeam = offeringTeam
                ? (() => {
                    const nextTeam = { ...offeringTeam, squad: [...offeringTeam.squad, player] };
                    return { ...nextTeam, squadPower: calculateSquadPower(nextTeam) };
                })()
                : null;

            const newAllTeams = state.allTeams.map(t => {
                if (t.id === newTeam.id) return newTeam;
                if (updatedOfferingTeam && t.id === updatedOfferingTeam.id) return updatedOfferingTeam;
                return t;
            });

            // Create news item
            const taxPctLabel = Math.round(saleTaxRate * 100);
            const sellOnNote = sellOnDeduction > 0 ? ` y ${sellOnPct}% de plusvalía (${formatCurrency(sellOnDeduction)})` : '';
            const retentionNote = retentionRate < 1
                ? ` Neto en caja: ${formatCurrency(netProceeds)} tras ${taxPctLabel}% fiscal/federativo${sellOnNote} y retención del ${Math.round(retentionRate * 100)}% para fichajes (solvencia ${health.grade}).`
                : ` Neto en caja: ${formatCurrency(netProceeds)} tras ${taxPctLabel}% de impuestos, agencia y solidaridad${sellOnNote}.`;
            const buyerTeamName = offeringTeam?.name || 'Club Exterior';
            const newsItem: NewsItem = {
                id: `news_${Date.now()}_${player.id}`,
                headline: `¡OFICIAL! ${player.name} traspasado al ${buyerTeamName}`,
                body: `${player.name} ha completado su traspaso al ${buyerTeamName} por ${formatCurrency(finalFee)}.${retentionNote}`,
                date: formatDate(state.currentDate),
                type: 'transfer',
                sourceName: 'Comunicado Oficial',
                playerId: player.id,
                playerName: player.name,
                playerPhoto: player.photo,
                transferMeta: {
                    playerId: player.id,
                    playerName: player.name,
                    playerPhoto: player.photo,
                    position: player.position,
                    rating: player.rating,
                    fromTeamId: state.team.id,
                    fromTeamName: state.team.name,
                    toTeamId: offeringTeam?.id,
                    toTeamName: buyerTeamName,
                    fee: finalFee,
                    isUserClub: true,
                },
            };

            const saleCinematic: CinematicEvent = {
                id: `cin_transfer_${Date.now()}_${player.id}`,
                type: 'TRANSFER_CONFIRMED',
                title: 'Traspaso Confirmado',
                subtitle: `${state.team.name} → ${buyerTeamName}`,
                metadata: {
                    transfer: {
                        playerId: player.id,
                        playerName: player.name,
                        playerPhoto: player.photo,
                        position: player.position,
                        rating: player.rating,
                        fromTeamId: state.team.id,
                        fromTeamName: state.team.name,
                        toTeamId: offeringTeam?.id,
                        toTeamName: buyerTeamName,
                        fee: finalFee,
                        direction: 'OUT',
                    },
                },
            };

            const nextLedger = appendLedgerEntry(state.finances.ledger, {
                id: `led_sell_${Date.now()}_${player.id}`,
                week: state.currentWeek,
                date: formatDate(state.currentDate),
                category: 'transfer_out',
                label: `Venta de ${player.name} (${offeringTeam?.name || 'Club'})`,
                amount: netProceeds,
                balanceAfter: newBalance
            });
            const nextFinancesBase = {
                ...state.finances,
                balance: newBalance,
                transferBudget: newTransferBudget,
                weeklyWages: newWages,
                balanceHistory: [...(state.finances.balanceHistory || []), newBalance],
                ledger: nextLedger
            };
            const refreshedFfp = evaluateClubFfpSnapshot({
                team: newTeam,
                stadium: state.stadium,
                sponsors: state.sponsors,
                leagueTables: state.leagueTables,
                cups: state.cups,
                scouts: state.scouts,
                playerProfile: state.playerProfile,
                membership: state.membership,
                gameMode: state.gameMode,
                finances: nextFinancesBase
            }, false).ffp;

            const saleRecord: WorldTransferRecord | null = finalFee > 0 ? {
                season: state.season,
                playerName: player.name,
                position: player.position,
                rating: player.rating,
                fromTeam: state.team.name,
                toTeam: offeringTeam?.name || 'Club Exterior',
                fee: finalFee,
                isUserClub: true
            } : null;
            const nextWorldRecords = saleRecord
                ? [...(state.worldTransferRecords || []), saleRecord].sort((a, b) => b.fee - a.fee).slice(0, 30)
                : state.worldTransferRecords;

            return {
                ...state,
                team: newTeam,
                allTeams: newAllTeams,
                youthAcademy: newReserve,
                worldTransferRecords: nextWorldRecords,
                finances: {
                    ...nextFinancesBase,
                    ffp: refreshedFfp
                },
                // Remove ALL offers for the sold player so stale bids vanish automatically
                incomingOffers: state.incomingOffers.filter(o => o.playerId !== player.id),
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 20),
                cinematicQueue: [...(state.cinematicQueue || []), saleCinematic],
            };
        }

        case 'REJECT_OFFER': {
            const offer = state.incomingOffers.find(o => o.id === action.payload.offerId);
            const remainingOffers = state.incomingOffers.filter(o => o.id !== action.payload.offerId);
            if (!offer) {
                return { ...state, incomingOffers: remainingOffers };
            }

            const targetPlayer = state.team.squad.find(p => p.id === offer.playerId);
            const offeringTeam = state.allTeams.find(t => t.id === offer.offeringTeamId);
            const euroTopLeagues = new Set(['PREMIER_LEAGUE', 'LA_LIGA', 'BUNDESLIGA', 'SERIE_A', 'LIGUE_1']);
            const isSellingLeague = !euroTopLeagues.has(state.team.leagueId);
            const isEuroRaid = Boolean(
                targetPlayer &&
                offeringTeam &&
                isSellingLeague &&
                euroTopLeagues.has(offeringTeam.leagueId) &&
                offeringTeam.tier === 'Top' &&
                targetPlayer.rating >= 79 &&
                (offer.offerValue || 0) >= (targetPlayer.value || 0) * 0.90
            );

            if (!isEuroRaid || !targetPlayer || !offeringTeam) {
                return { ...state, incomingOffers: remainingOffers };
            }

            const euroBenchmarkWage = Math.max(45_000, (targetPlayer.rating - 68) * 5_500);
            if ((targetPlayer.wage || 0) >= euroBenchmarkWage * 0.75) {
                return { ...state, incomingOffers: remainingOffers };
            }

            const moraleOrder: Player['morale'][] = ['Enojado', 'Descontento', 'Normal', 'Contento', 'Feliz'];
            const idx = moraleOrder.indexOf(targetPlayer.morale);
            const nextMorale = moraleOrder[Math.max(0, (idx >= 0 ? idx : 2) - 1)];

            const updatedSquad = state.team.squad.map(p =>
                p.id === targetPlayer.id ? { ...p, morale: nextMorale } : p
            );
            const updatedTeam = { ...state.team, squad: updatedSquad };
            const updatedAllTeams = state.allTeams.map(t => (t.id === updatedTeam.id ? updatedTeam : t));

            const pressureNews: NewsItem = {
                id: `euro_pressure_${Date.now()}_${targetPlayer.id}`,
                headline: `Tensión por ${targetPlayer.name} tras rechazar al ${offeringTeam.name}`,
                body: `El entorno de ${targetPlayer.name} mostró malestar tras frenar su salto a Europa (${formatCurrency(offer.offerValue)}). Exige una renovación con salario europeo (~${formatCurrency(euroBenchmarkWage)}/sem) para recuperar su mejor ánimo.`,
                date: formatDate(state.currentDate),
                type: 'transfer',
                sourceName: 'Mercado Internacional',
                playerId: targetPlayer.id,
            };

            return {
                ...state,
                team: updatedTeam,
                allTeams: updatedAllTeams,
                incomingOffers: remainingOffers,
                newsFeed: [pressureNews, ...state.newsFeed].slice(0, 25),
            };
        }

        case 'REJECT_PLAYER_OFFERS': {
            return {
                ...state,
                incomingOffers: state.incomingOffers.filter(o => o.playerId !== action.payload.playerId)
            };
        }

        case 'CLEAR_LOW_OFFERS': {
            const playerMap = new Map<number, Player>(
                [...state.team.squad, ...(state.youthAcademy || [])].map(p => [p.id, p])
            );
            return {
                ...state,
                incomingOffers: state.incomingOffers.filter(o => {
                    const p = playerMap.get(o.playerId);
                    if (!p) return false;
                    const amount = normalizeMonetaryValue(o.counterOfferValue || o.offerValue);
                    const val = Math.max(1, normalizeMonetaryValue(p.value));
                    return amount >= val;
                })
            };
        }

        case 'REJECT_SPONTANEOUS_OFFERS': {
            const listedIds = new Set(
                [...state.team.squad, ...(state.youthAcademy || [])]
                    .filter(p => p.isTransferListed)
                    .map(p => p.id)
            );
            return {
                ...state,
                incomingOffers: state.incomingOffers.filter(o => listedIds.has(o.playerId))
            };
        }

        case 'SIGN_PLAYER': {
            const { player, fee, wage, contractYears, role, signingBonus, forceReserve, agentFee = 0, releaseClause, sellOnPct = 0 } = action.payload;

            const reserveCapacity = getMaxReserveCapacity(resolveClubFacilities(state.team, state.stadium).youthAcademy.level);
            const regCheck = canRegisterInFirstTeam(
                state.team.squad,
                state.youthAcademy || [],
                player,
                state.team.leagueId,
                state.gameMode,
                reserveCapacity
            );
            if (!regCheck.allowed) {
                return state;
            }
            const sendToReserve = Boolean(forceReserve) || regCheck.target === 'RESERVE';

            const negotiatedWage = wage || player.wage || 10000;
            const negotiatedYears = contractYears || 3;
            const normalizedSigningBonus = normalizeMonetaryValue(signingBonus, 0);
            const normalizedAgentFee = Math.max(0, normalizeMonetaryValue(agentFee, 0));

            const sellingClub = state.allTeams.find(t => t.squad.some(p => p.id === player.id));
            const isFreeAgentSigning = !sellingClub && (state.freeAgents || []).some(fa => fa.id === player.id);
            const effectiveFee = isFreeAgentSigning ? 0 : fee;
            const totalCashDeductedWithFree = effectiveFee + normalizedSigningBonus + normalizedAgentFee;

            const currentTransferBudget = normalizeMonetaryValue(state.finances.transferBudget);
            const currentBalance = normalizeMonetaryValue(state.finances.balance);
            const isFreeMode = state.gameMode === 'FREE';

            if (!isFreeMode) {
                // Active FFP Embargo blocks paid transfers & cash signing bonuses (allows €0 emergency free signings within cap)
                if (state.finances.ffp?.embargoActive && (effectiveFee > 0 || normalizedSigningBonus > 0)) {
                    return state;
                }
                if (totalCashDeductedWithFree > currentBalance || totalCashDeductedWithFree > currentTransferBudget) {
                    return state;
                }
                if (!sendToReserve && state.finances.wageBudget !== undefined) {
                    const currentSquadWages = state.team.squad.reduce((sum, p) => sum + (p.wage || 0), 0);
                    if (currentSquadWages + negotiatedWage > state.finances.wageBudget) {
                        return state;
                    }
                }
            }

            const resolvedNat = resolvePlayerNationality(player, sellingClub?.leagueId || state.team.leagueId);
            const buyerIntrinsicValue = calculateIntrinsicPlayerValue(
                { ...player, contractYears: negotiatedYears },
                { leagueId: state.team.leagueId, teamTier: state.team.tier, contractYears: negotiatedYears }
            );

            const playerToAdd: Player = {
                ...player,
                nationality: resolvedNat,
                value: buyerIntrinsicValue,
                morale: 'Contento',
                contractYears: negotiatedYears,
                wage: negotiatedWage,
                preferredRole: role || player.preferredRole || 'FirstTeam',
                ...(releaseClause !== undefined ? { releaseClause } : {}),
                ...(sellOnPct > 0 ? { futureSellOnPct: sellOnPct } : {}),
                requestedTransfer: false,
                isTransferListed: false,
                isUntouchable: false,
                loan: undefined
            };

            const newWages = sendToReserve
                ? state.finances.weeklyWages
                : state.finances.weeklyWages + negotiatedWage;
            const newTransferBudget = Math.max(0, currentTransferBudget - totalCashDeductedWithFree);
            const newBalance = currentBalance - totalCashDeductedWithFree;

            const updatedAllTeams = state.allTeams.map(t => {
                if (t.squad.some(p => p.id === player.id)) {
                    const nextSelling = { ...t, squad: t.squad.filter(p => p.id !== player.id) };
                    return { ...nextSelling, squadPower: calculateSquadPower(nextSelling) };
                }
                if (t.id === state.team.id && !sendToReserve) {
                    const nextBuying = { ...t, squad: [...t.squad, playerToAdd] };
                    return { ...nextBuying, squadPower: calculateSquadPower(nextBuying) };
                }
                return t;
            });
            const updatedPlayerTeam = updatedAllTeams.find(t => t.id === state.team.id)!;
            const updatedReserve = sendToReserve
                ? [playerToAdd, ...(state.youthAcademy || [])]
                : state.youthAcademy;
            const updatedFreeAgents = isFreeAgentSigning
                ? (state.freeAgents || []).filter(fa => fa.id !== player.id)
                : state.freeAgents;

            // Add signing news
            const sellerTeamName = isFreeAgentSigning ? 'Agente Libre' : (sellingClub?.name || 'Mercado Internacional');
            const newsItem: NewsItem = {
                id: `news_${Date.now()}_${player.id}`,
                headline: isFreeAgentSigning
                    ? `¡FICHAJE LIBRE! ${player.name} llega sin traspaso al ${state.team.name}`
                    : `¡FICHAJE OFICIAL! ${player.name} llega al ${state.team.name}`,
                body: isFreeAgentSigning
                    ? `${player.name} firmó como agente libre por ${negotiatedYears} temporadas con salario de ${formatCurrency(negotiatedWage)}/sem${normalizedSigningBonus > 0 ? ` y prima de ${formatCurrency(normalizedSigningBonus)}` : ''}.`
                    : `${player.name} ha firmado su contrato por ${negotiatedYears} temporadas con el ${state.team.name}${sendToReserve ? ' (asignado inicialmente a la Reserva)' : ''}. Traspaso valorado en ${formatCurrency(effectiveFee)} con un salario semanal de ${formatCurrency(negotiatedWage)}.`,
                date: formatDate(state.currentDate),
                type: 'transfer',
                sourceName: 'Comunicado Oficial',
                playerId: player.id,
                playerName: player.name,
                playerPhoto: player.photo,
                transferMeta: {
                    playerId: player.id,
                    playerName: player.name,
                    playerPhoto: player.photo,
                    position: player.position,
                    rating: player.rating,
                    fromTeamId: sellingClub?.id,
                    fromTeamName: sellerTeamName,
                    toTeamId: state.team.id,
                    toTeamName: state.team.name,
                    fee: effectiveFee,
                    isFreeAgent: isFreeAgentSigning,
                    isUserClub: true,
                },
            };

            const signCinematic: CinematicEvent = {
                id: `cin_transfer_${Date.now()}_${player.id}`,
                type: 'TRANSFER_CONFIRMED',
                title: 'Fichaje Confirmado',
                subtitle: `${sellerTeamName} → ${state.team.name}`,
                metadata: {
                    transfer: {
                        playerId: player.id,
                        playerName: player.name,
                        playerPhoto: player.photo,
                        position: player.position,
                        rating: player.rating,
                        fromTeamId: sellingClub?.id,
                        fromTeamName: sellerTeamName,
                        toTeamId: state.team.id,
                        toTeamName: state.team.name,
                        fee: effectiveFee,
                        isFreeAgent: isFreeAgentSigning,
                        direction: 'IN',
                    },
                },
            };

            const signLedger = totalCashDeductedWithFree > 0
                ? appendLedgerEntry(state.finances.ledger, {
                    id: `led_buy_${Date.now()}_${player.id}`,
                    week: state.currentWeek,
                    date: formatDate(state.currentDate),
                    category: 'transfer_in',
                    label: isFreeAgentSigning
                        ? `Prima fichaje libre: ${player.name}`
                        : `Fichaje de ${player.name} (${sellingClub?.name || 'Mercado'})`,
                    amount: -totalCashDeductedWithFree,
                    balanceAfter: newBalance
                })
                : state.finances.ledger;

            const signFinancesBase = {
                ...state.finances,
                balance: newBalance,
                transferBudget: newTransferBudget,
                weeklyWages: newWages,
                balanceHistory: [...(state.finances.balanceHistory || []), newBalance],
                ledger: signLedger
            };
            const refreshedSignFfp = evaluateClubFfpSnapshot({
                team: updatedPlayerTeam,
                stadium: state.stadium,
                sponsors: state.sponsors,
                leagueTables: state.leagueTables,
                cups: state.cups,
                scouts: state.scouts,
                playerProfile: state.playerProfile,
                membership: state.membership,
                gameMode: state.gameMode,
                finances: signFinancesBase
            }, false).ffp;

            const buyRecord: WorldTransferRecord | null = effectiveFee > 0 ? {
                season: state.season,
                playerName: player.name,
                position: player.position,
                rating: player.rating,
                fromTeam: sellingClub?.name || 'Mercado Internacional',
                toTeam: state.team.name,
                fee: effectiveFee,
                isUserClub: true
            } : null;
            const nextWorldRecordsBuy = buyRecord
                ? [...(state.worldTransferRecords || []), buyRecord].sort((a, b) => b.fee - a.fee).slice(0, 30)
                : state.worldTransferRecords;

            const baseState: GameState = {
                ...state,
                team: updatedPlayerTeam,
                allTeams: updatedAllTeams,
                youthAcademy: updatedReserve,
                freeAgents: updatedFreeAgents,
                worldTransferRecords: nextWorldRecordsBuy,
                finances: {
                    ...signFinancesBase,
                    ffp: refreshedSignFfp
                },
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 20),
                cinematicQueue: [...(state.cinematicQueue || []), signCinematic],
            };

            // Star signing ("Efecto Ilusión"): boost fan approval & membership
            const regionScale = getRegionalWageScale(state.team.leagueId, state.team.tier);
            const starThreshold = regionScale < 0.75 ? 78 : 84;
            if (player.rating >= starThreshold) {
                const baseMembership = state.membership || generateClubMembership(updatedPlayerTeam, state.stadium);
                const { updatedMembership, delta } = applyMembershipEventBoost(baseMembership, 'STAR_SIGNING', player.name);
                if (delta > 0) {
                    const signingBoomNews: NewsItem = {
                        id: `membership_star_${Date.now()}_${player.id}`,
                        headline: `Furor de Socios por ${player.name}`,
                        body: `La llegada de ${player.name} desató una ola de ilusión: +${delta.toLocaleString()} nuevos socios se afiliaron al club esta semana.`,
                        date: formatDate(state.currentDate),
                        type: 'institutional',
                        sourceName: 'Departamento de Socios'
                    };
                    baseState.membership = updatedMembership;
                    baseState.newsFeed = [signingBoomNews, ...baseState.newsFeed].slice(0, 20);
                }
            }

            return {
                ...baseState,
                fanApproval: calculateFanApproval(baseState)
            };
        }

        case 'TOGGLE_TRANSFER_LIST': {
            const playerToToggle = action.payload;
            if (playerToToggle.loan) return state;
            const toggle = (p: Player): Player =>
                p.id === playerToToggle.id
                    ? {
                        ...p,
                        isTransferListed: !p.isTransferListed,
                        isUntouchable: !p.isTransferListed ? false : p.isUntouchable
                    }
                    : p;

            const newSquad = state.team.squad.map(toggle);
            const newReserve = (state.youthAcademy || []).map(toggle);
            const newTeam = { ...state.team, squad: newSquad };
            const newAllTeams = state.allTeams.map(t =>
                t.id === newTeam.id ? newTeam : t
            );

            return {
                ...state,
                team: newTeam,
                allTeams: newAllTeams,
                youthAcademy: newReserve,
            };
        }

        case 'TOGGLE_UNTOUCHABLE': {
            const target = action.payload;
            const nextUntouchable = !target.isUntouchable;
            const updateFlag = (p: Player): Player =>
                p.id === target.id
                    ? {
                        ...p,
                        isUntouchable: nextUntouchable,
                        isTransferListed: nextUntouchable ? false : p.isTransferListed
                    }
                    : p;

            const newSquad = state.team.squad.map(updateFlag);
            const newReserve = (state.youthAcademy || []).map(updateFlag);
            const newTeam = { ...state.team, squad: newSquad };
            const newAllTeams = state.allTeams.map(t => (t.id === newTeam.id ? newTeam : t));

            return {
                ...state,
                team: newTeam,
                allTeams: newAllTeams,
                youthAcademy: newReserve,
                incomingOffers: nextUntouchable
                    ? state.incomingOffers.filter(o => o.playerId !== target.id)
                    : state.incomingOffers,
            };
        }

        case 'OFFER_PLAYER_TO_CLUBS': {
            const { playerId } = action.payload;
            const player = state.team.squad.find(p => p.id === playerId) || (state.youthAcademy || []).find(p => p.id === playerId);
            if (!player || player.loan) return state;

            // Marcar jugador como transferible y quitar intransferible
            const markListed = (p: Player): Player =>
                p.id === playerId ? { ...p, isTransferListed: true, isUntouchable: false } : p;

            const newSquad = state.team.squad.map(markListed);
            const newReserve = (state.youthAcademy || []).map(markListed);
            const newTeam = { ...state.team, squad: newSquad };

            // Respetar el tope máximo de 3 ofertas por jugador y evitar clubes duplicados
            const existingForPlayer = state.incomingOffers.filter(o => o.playerId === playerId);
            const remainingSlots = Math.max(0, MAX_OFFERS_PER_PLAYER - existingForPlayer.length);
            const usedBuyerIds = new Set(existingForPlayer.map(o => o.offeringTeamId));

            const pVal = normalizeMonetaryValue(player.value);
            const otherTeams = state.allTeams.filter(t => t.id !== state.team.id && !usedBuyerIds.has(t.id));

            let candidates = otherTeams.filter(t => {
                const b = normalizeMonetaryValue(t.transferBudget);
                return b >= pVal * 0.65;
            });
            if (candidates.length === 0) {
                candidates = otherTeams.filter(t => t.tier === 'Top' || t.tier === 'Mid');
            }
            if (candidates.length === 0) candidates = otherTeams;

            const shuffled = [...candidates].sort(() => 0.5 - Math.random());
            const buyers = shuffled.slice(0, Math.min(2, remainingSlots, shuffled.length));

            const newOffers: Offer[] = buyers.map((buyer, idx) => {
                const variance = 0.85 + Math.random() * 0.35;
                const offerVal = Math.round(pVal * variance);
                return {
                    id: `offer_direct_${Date.now()}_${idx}_${player.id}`,
                    playerId: player.id,
                    offeringTeamId: buyer.id,
                    offerValue: Math.max(50_000, offerVal),
                    createdWeek: state.currentWeek,
                    expiresWeek: state.currentWeek + OFFER_EXPIRY_WEEKS,
                    message: `El ${buyer.name} busca incorporar a ${player.name} tras recibir el ofrecimiento oficial del club.`
                };
            });

            const newAllTeams = state.allTeams.map(t =>
                t.id === newTeam.id ? newTeam : t
            );

            const newsItem: NewsItem = {
                id: `news_offer_${Date.now()}`,
                headline: `${player.name} ofrecido en el mercado`,
                body: buyers.length > 0
                    ? `La directiva de ${state.team.name} ha ofrecido formalmente a ${player.name}. ${buyers.map(b => b.name).join(' y ')} enviaron propuestas formales.`
                    : `${state.team.name} ratificó a ${player.name} como transferible en el mercado de pases.`,
                date: formatDate(state.currentDate),
                type: 'transfer',
                sourceName: 'Comunicado Oficial',
                playerId: player.id,
                playerName: player.name,
                playerPhoto: player.photo
            };

            const combinedOffers = sanitizeIncomingOffers(
                [...newOffers, ...state.incomingOffers],
                [...newSquad, ...newReserve],
                state.currentWeek,
                isTransferWindowOpen(state.currentWeek, {
                    season: state.season,
                    currentDate: state.currentDate,
                    teamId: state.team.id,
                    clubWorldCup: state.cups?.clubWorldCup,
                }) || newOffers.length > 0
            );

            return {
                ...state,
                team: newTeam,
                allTeams: newAllTeams,
                youthAcademy: newReserve,
                incomingOffers: combinedOffers,
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 20),
            };
        }

        case 'LOAN_IN_PLAYER': {
            const { player, loanFee, wageSharePct, optionToBuyFee, forceReserve } = action.payload;
            const lenderClub = state.allTeams.find(t => t.squad.some(p => p.id === player.id));
            if (!lenderClub || lenderClub.id === state.team.id || player.loan) return state;

            const reserveCapacity = getMaxReserveCapacity(resolveClubFacilities(state.team, state.stadium).youthAcademy.level);
            const regCheck = canRegisterInFirstTeam(
                state.team.squad,
                state.youthAcademy || [],
                player,
                state.team.leagueId,
                state.gameMode,
                reserveCapacity
            );
            if (!regCheck.allowed) return state;
            const sendToReserve = Boolean(forceReserve) || regCheck.target === 'RESERVE';

            const normLoanFee = Math.max(0, normalizeMonetaryValue(loanFee, 0));
            const sharePct = Math.max(0, Math.min(100, Math.round(wageSharePct)));
            const origWage = player.wage || 10_000;
            const borrowerWage = Math.max(500, Math.round((origWage * sharePct) / 100));

            const curBudget = normalizeMonetaryValue(state.finances.transferBudget);
            const curBalance = normalizeMonetaryValue(state.finances.balance);
            const isFreeMode = state.gameMode === 'FREE';
            if (!isFreeMode) {
                if (state.finances.ffp?.embargoActive && normLoanFee > 0) return state;
                if (normLoanFee > curBalance || normLoanFee > curBudget) return state;
                if (!sendToReserve && state.finances.wageBudget !== undefined) {
                    const currentSquadWages = state.team.squad.reduce((sum, p) => sum + (p.wage || 0), 0);
                    if (currentSquadWages + borrowerWage > state.finances.wageBudget) return state;
                }
            }

            const loanedPlayer: Player = {
                ...player,
                wage: borrowerWage,
                morale: 'Contento',
                isTransferListed: false,
                isUntouchable: false,
                loan: {
                    parentTeamId: lenderClub.id,
                    parentTeamName: lenderClub.name,
                    loanedToTeamId: state.team.id,
                    loanedToTeamName: state.team.name,
                    seasonsRemaining: 1,
                    wageSharePct: sharePct,
                    originalWage: origWage,
                    loanFee: normLoanFee,
                    optionToBuyFee: optionToBuyFee && optionToBuyFee > 0 ? normalizeMonetaryValue(optionToBuyFee) : undefined,
                },
            };

            const nextBalance = curBalance - normLoanFee;
            const nextTransferBudget = Math.max(0, curBudget - normLoanFee);
            const nextWages = sendToReserve ? state.finances.weeklyWages : state.finances.weeklyWages + borrowerWage;

            const updatedAllTeams = state.allTeams.map(t => {
                if (t.id === lenderClub.id) {
                    const nextLender = {
                        ...t,
                        squad: t.squad.filter(p => p.id !== player.id),
                        budget: normalizeMonetaryValue(t.budget, 0) + normLoanFee,
                    };
                    return { ...nextLender, squadPower: calculateSquadPower(nextLender) };
                }
                if (t.id === state.team.id && !sendToReserve) {
                    const nextMe = { ...t, squad: [...t.squad, loanedPlayer] };
                    return { ...nextMe, squadPower: calculateSquadPower(nextMe) };
                }
                return t;
            });

            const updatedMyTeam = updatedAllTeams.find(t => t.id === state.team.id)!;
            const updatedReserve = sendToReserve
                ? [loanedPlayer, ...(state.youthAcademy || [])]
                : state.youthAcademy;

            const newsItem: NewsItem = {
                id: `news_loan_in_${Date.now()}_${player.id}`,
                headline: `¡CESIÓN OFICIAL! ${player.name} llega cedido al ${state.team.name}`,
                body: `${player.name} arriba cedido por 1 temporada desde ${lenderClub.name} (${sharePct}% salario${optionToBuyFee ? `, opción de compra de ${formatCurrency(optionToBuyFee)}` : ''}).`,
                date: formatDate(state.currentDate),
                type: 'transfer',
                sourceName: 'Comunicado Oficial',
                playerId: player.id,
                playerName: player.name,
                playerPhoto: player.photo,
            };

            const ledger = normLoanFee > 0
                ? appendLedgerEntry(state.finances.ledger, {
                    id: `led_loan_in_${Date.now()}_${player.id}`,
                    week: state.currentWeek,
                    date: formatDate(state.currentDate),
                    category: 'transfer_in',
                    label: `Cesión de ${player.name} (${lenderClub.name})`,
                    amount: -normLoanFee,
                    balanceAfter: nextBalance,
                })
                : state.finances.ledger;

            return {
                ...state,
                team: updatedMyTeam,
                allTeams: updatedAllTeams,
                youthAcademy: updatedReserve,
                finances: {
                    ...state.finances,
                    balance: nextBalance,
                    transferBudget: nextTransferBudget,
                    weeklyWages: nextWages,
                    balanceHistory: [...(state.finances.balanceHistory || []), nextBalance],
                    ledger,
                },
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 20),
            };
        }

        case 'LOAN_OUT_PLAYER': {
            const { playerId, targetTeamId, loanFee, wageSharePct, optionToBuyFee } = action.payload;
            const inFirstTeam = state.team.squad.find(p => p.id === playerId);
            const inReserve = (state.youthAcademy || []).find(p => p.id === playerId);
            const player = inFirstTeam || inReserve;
            if (!player || player.loan) return state;

            const borrower = state.allTeams.find(t => t.id === targetTeamId);
            if (!borrower || borrower.id === state.team.id) return state;

            const normLoanFee = Math.max(0, normalizeMonetaryValue(loanFee, 0));
            const sharePct = Math.max(50, Math.min(100, Math.round(wageSharePct)));
            const origWage = player.wage || 5_000;
            const borrowerWage = Math.max(500, Math.round((origWage * sharePct) / 100));

            const curBalance = normalizeMonetaryValue(state.finances.balance);
            const curBudget = normalizeMonetaryValue(state.finances.transferBudget);
            const nextBalance = curBalance + normLoanFee;
            const nextBudget = curBudget + Math.round(normLoanFee * 0.80);
            const nextWages = inFirstTeam
                ? Math.max(0, state.finances.weeklyWages - origWage)
                : state.finances.weeklyWages;

            const loanedPlayer: Player = {
                ...player,
                wage: borrowerWage,
                isTransferListed: false,
                isUntouchable: false,
                loan: {
                    parentTeamId: state.team.id,
                    parentTeamName: state.team.name,
                    loanedToTeamId: borrower.id,
                    loanedToTeamName: borrower.name,
                    seasonsRemaining: 1,
                    wageSharePct: sharePct,
                    originalWage: origWage,
                    loanFee: normLoanFee,
                    optionToBuyFee: optionToBuyFee && optionToBuyFee > 0 ? normalizeMonetaryValue(optionToBuyFee) : undefined,
                },
            };

            const nextSquad = inFirstTeam ? state.team.squad.filter(p => p.id !== playerId) : state.team.squad;
            const nextReserve = inReserve ? state.youthAcademy.filter(p => p.id !== playerId) : state.youthAcademy;
            const nextLineup = state.team.customLineup
                ? {
                    ...state.team.customLineup,
                    starterIds: state.team.customLineup.starterIds.filter(id => id !== playerId),
                    benchIds: state.team.customLineup.benchIds?.filter(id => id !== playerId),
                }
                : undefined;

            const updatedMyTeam = calculateSquadPower({ ...state.team, squad: nextSquad, customLineup: nextLineup });
            const myTeamWithPower = { ...state.team, squad: nextSquad, customLineup: nextLineup, squadPower: updatedMyTeam };

            const updatedAllTeams = state.allTeams.map(t => {
                if (t.id === state.team.id) return myTeamWithPower;
                if (t.id === borrower.id) {
                    const nextBorrower = { ...t, squad: [...t.squad, loanedPlayer] };
                    return { ...nextBorrower, squadPower: calculateSquadPower(nextBorrower) };
                }
                return t;
            });

            const newsItem: NewsItem = {
                id: `news_loan_out_${Date.now()}_${player.id}`,
                headline: `Cesión cerrada: ${player.name} pasa al ${borrower.name}`,
                body: `${player.name} jugará a préstamo esta temporada en ${borrower.name} para sumar minutos competitivos.`,
                date: formatDate(state.currentDate),
                type: 'transfer',
                sourceName: 'Comunicado Oficial',
                playerId: player.id,
                playerName: player.name,
                playerPhoto: player.photo,
            };

            return {
                ...state,
                team: myTeamWithPower,
                allTeams: updatedAllTeams,
                youthAcademy: nextReserve,
                finances: {
                    ...state.finances,
                    balance: nextBalance,
                    transferBudget: nextBudget,
                    weeklyWages: nextWages,
                    balanceHistory: [...(state.finances.balanceHistory || []), nextBalance],
                },
                incomingOffers: state.incomingOffers.filter(o => o.playerId !== playerId),
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 20),
            };
        }

        case 'EXERCISE_LOAN_OPTION': {
            const { playerId } = action.payload;
            const inFirstTeam = state.team.squad.find(p => p.id === playerId);
            const inReserve = (state.youthAcademy || []).find(p => p.id === playerId);
            const player = inFirstTeam || inReserve;
            if (!player || !player.loan?.optionToBuyFee) return state;

            const buyFee = normalizeMonetaryValue(player.loan.optionToBuyFee);
            const curBalance = normalizeMonetaryValue(state.finances.balance);
            const curBudget = normalizeMonetaryValue(state.finances.transferBudget);
            const isFreeMode = state.gameMode === 'FREE';
            if (!isFreeMode && (state.finances.ffp?.embargoActive || buyFee > curBalance || buyFee > curBudget)) {
                return state;
            }

            const parentId = player.loan.parentTeamId;
            const parentName = player.loan.parentTeamName;
            const restoredWage = player.loan.originalWage || player.wage;
            const permanentPlayer: Player = {
                ...player,
                wage: restoredWage,
                contractYears: 3,
                morale: 'Feliz',
                value: calculateIntrinsicPlayerValue(
                    { ...player, contractYears: 3 },
                    { leagueId: state.team.leagueId, teamTier: state.team.tier, contractYears: 3 }
                ),
                loan: undefined,
            };

            const replaceInList = (arr: Player[]) => arr.map(p => (p.id === playerId ? permanentPlayer : p));
            const nextSquad = inFirstTeam ? replaceInList(state.team.squad) : state.team.squad;
            const nextReserve = inReserve ? replaceInList(state.youthAcademy) : state.youthAcademy;
            const nextTeam = { ...state.team, squad: nextSquad, squadPower: calculateSquadPower({ ...state.team, squad: nextSquad }) };

            const nextAllTeams = state.allTeams.map(t => {
                if (t.id === state.team.id) return nextTeam;
                if (t.id === parentId) return { ...t, budget: normalizeMonetaryValue(t.budget, 0) + buyFee };
                return t;
            });

            const nextBalance = curBalance - buyFee;
            const nextBudget = Math.max(0, curBudget - buyFee);
            const wageDelta = inFirstTeam ? (restoredWage - player.wage) : 0;

            const newsItem: NewsItem = {
                id: `news_loan_buy_${Date.now()}_${player.id}`,
                headline: `¡OPCIÓN DE COMPRA EJERCIDA! ${player.name} ya es del ${state.team.name}`,
                body: `El club ejecutó la cláusula de compra de ${formatCurrency(buyFee)} acordada con ${parentName} por el pase definitivo de ${player.name}.`,
                date: formatDate(state.currentDate),
                type: 'transfer',
                sourceName: 'Comunicado Oficial',
                playerId: player.id,
                playerName: player.name,
                playerPhoto: player.photo,
                transferMeta: {
                    playerId: player.id,
                    playerName: player.name,
                    playerPhoto: player.photo,
                    position: player.position,
                    rating: player.rating,
                    fromTeamId: parentId,
                    fromTeamName: parentName,
                    toTeamId: state.team.id,
                    toTeamName: state.team.name,
                    fee: buyFee,
                    isUserClub: true,
                },
            };

            const loanBuyCinematic: CinematicEvent = {
                id: `cin_transfer_${Date.now()}_${player.id}`,
                type: 'TRANSFER_CONFIRMED',
                title: 'Fichaje Confirmado',
                subtitle: `${parentName} → ${state.team.name}`,
                metadata: {
                    transfer: {
                        playerId: player.id,
                        playerName: player.name,
                        playerPhoto: player.photo,
                        position: player.position,
                        rating: player.rating,
                        fromTeamId: parentId,
                        fromTeamName: parentName,
                        toTeamId: state.team.id,
                        toTeamName: state.team.name,
                        fee: buyFee,
                        direction: 'IN',
                    },
                },
            };

            return {
                ...state,
                team: nextTeam,
                allTeams: nextAllTeams,
                youthAcademy: nextReserve,
                finances: {
                    ...state.finances,
                    balance: nextBalance,
                    transferBudget: nextBudget,
                    weeklyWages: Math.max(0, state.finances.weeklyWages + wageDelta),
                    balanceHistory: [...(state.finances.balanceHistory || []), nextBalance],
                    ledger: appendLedgerEntry(state.finances.ledger, {
                        id: `led_loan_opt_${Date.now()}_${player.id}`,
                        week: state.currentWeek,
                        date: formatDate(state.currentDate),
                        category: 'transfer_in',
                        label: `Opción de compra: ${player.name} (${parentName})`,
                        amount: -buyFee,
                        balanceAfter: nextBalance,
                    }),
                },
                newsFeed: [newsItem, ...state.newsFeed].slice(0, 20),
                cinematicQueue: [...(state.cinematicQueue || []), loanBuyCinematic],
            };
        }

        case 'RECORD_NEGOTIATION_LOCKOUT': {
            const { playerId, weeks = 4 } = action.payload;
            return {
                ...state,
                negotiationLockouts: {
                    ...(state.negotiationLockouts || {}),
                    [playerId]: state.currentWeek + Math.max(1, weeks),
                },
            };
        }

        default:
            return state;
    }
}
