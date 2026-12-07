import {
    COMPETITION_TO_CUP_KEY,
    CupCompetition,
    CupKey,
    GameState,
    LeagueId,
    LeagueTableRow,
    Match,
    PendingSimulationResults,
    PlayerMatchResult,
    Team
} from '../types';
import { formatCompetitionDisplayName, resolveMatchCupContext } from './newsHistoryAnalyzer';
import { isTeamEliminatedFromCup } from './seasonUtils';
import { checkDerbyMatch } from './simulation/derbyRegistry';
import { sortClubWorldCupGroupTable, computeFairPlayByTeamId } from './clubWorldCupEngine';
import { sortLibertadoresGroupTable } from './libertadoresEngine';
import { sortSudamericanaGroupTable } from './sudamericanaEngine';

export interface NextMatchStageDetails {
    competition: string;
    stage: string;
    isPlayoffOrCup: boolean;
    isFinal?: boolean;
    isSemi?: boolean;
    isQuarter?: boolean;
    isOctavos?: boolean;
    cupKey?: CupKey;
    leg?: 1 | 2;
    leg1ScoreText?: string;
    isDerby: boolean;
    derbyName?: string;
}

/**
 * Finds the user club's scheduled unplayed match for the active turn (if any).
 * Returns undefined on bye weeks or when the user is already eliminated from that cup.
 */
export function findNextUserMatch(gameState: GameState): Match | undefined {
    const targetWeek = gameState.currentWeek;
    const isMidweek = gameState.currentTurn === 'midweek';

    return gameState.schedule.find(m => {
        if (m.result) return false;
        if (m.week !== targetWeek) return false;
        if (Boolean(m.isMidweek) !== isMidweek) return false;
        if (m.homeTeamId !== gameState.team.id && m.awayTeamId !== gameState.team.id) return false;

        if (m.isCupMatch && m.competition) {
            const cupKey = COMPETITION_TO_CUP_KEY[m.competition];
            const cup = cupKey ? gameState.cups?.[cupKey] : null;
            if (cup) {
                if (cup.phase === 'knockout') {
                    const matchesFixture = (f: Match) =>
                        (f.id && m.id && f.id === m.id) ||
                        (f.homeTeamId === m.homeTeamId && f.awayTeamId === m.awayTeamId && f.week === m.week);
                    const isKnockoutFixture = cup.rounds?.some(r =>
                        r.fixtures?.some(matchesFixture) || r.secondLegFixtures?.some(matchesFixture)
                    );
                    if (!isKnockoutFixture) return false;
                }
                if (isTeamEliminatedFromCup(cup, gameState.team.id)) {
                    return false;
                }
            }
        }

        return true;
    });
}

export function resolveMatchStageDetails(nextMatch: Match, gameState: GameState): NextMatchStageDetails {
    const homeTeam = gameState.allTeams.find(t => t.id === nextMatch.homeTeamId);
    const awayTeam = gameState.allTeams.find(t => t.id === nextMatch.awayTeamId);
    const derby = (homeTeam && awayTeam)
        ? checkDerbyMatch(homeTeam, awayTeam)
        : { isDerby: false as const, derbyName: undefined };

    const allCupEntries = Object.entries(gameState.cups || {}) as Array<[CupKey, CupCompetition | undefined]>;
    for (const [cupKey, cup] of allCupEntries) {
        if (!cup) continue;

        if (cup.groups && cup.groups.length > 0) {
            const inGroups = cup.groups.some(g =>
                g.fixtures?.some(f =>
                    f.week === nextMatch.week &&
                    Boolean(f.isMidweek) === Boolean(nextMatch.isMidweek) &&
                    (!f.competition || !nextMatch.competition || f.competition === nextMatch.competition) &&
                    f.homeTeamId === nextMatch.homeTeamId &&
                    f.awayTeamId === nextMatch.awayTeamId
                )
            );
            if (inGroups) {
                return {
                    competition: cup.name,
                    stage: 'Fase de Grupos',
                    isPlayoffOrCup: true,
                    cupKey,
                    isDerby: derby.isDerby,
                    derbyName: derby.derbyName,
                };
            }
        }

        if (cup.swissFixtures && cup.swissFixtures.length > 0) {
            const inSwiss = cup.swissFixtures.some(f =>
                f.week === nextMatch.week &&
                Boolean(f.isMidweek) === Boolean(nextMatch.isMidweek) &&
                (!f.competition || !nextMatch.competition || f.competition === nextMatch.competition) &&
                f.homeTeamId === nextMatch.homeTeamId &&
                f.awayTeamId === nextMatch.awayTeamId
            );
            if (inSwiss) {
                return {
                    competition: cup.name,
                    stage: 'Fase de Liga',
                    isPlayoffOrCup: true,
                    cupKey,
                    isDerby: derby.isDerby,
                    derbyName: derby.derbyName,
                };
            }
        }

        if (!cup.rounds) continue;
        for (let rIdx = 0; rIdx < cup.rounds.length; rIdx++) {
            const round = cup.rounds[rIdx];
            if (!round) continue;
            const matchesFixture = (f: Match) =>
                f.week === nextMatch.week &&
                Boolean(f.isMidweek) === Boolean(nextMatch.isMidweek) &&
                (!f.competition || !nextMatch.competition || f.competition === nextMatch.competition) &&
                f.homeTeamId === nextMatch.homeTeamId &&
                f.awayTeamId === nextMatch.awayTeamId;

            const foundLeg1 = round.fixtures?.some(matchesFixture);
            const leg2Idx = round.secondLegFixtures?.findIndex(matchesFixture) ?? -1;
            const foundLeg2 = leg2Idx >= 0;

            if (foundLeg1 || foundLeg2) {
                const totalFixtures = round.fixtures?.length || 0;
                let stageName = round.name;
                if (round.name === 'Final' || totalFixtures === 1) stageName = 'Gran Final';
                else if (round.name === 'Semi-Final' || totalFixtures === 2) stageName = 'Semifinales';
                else if (round.name === 'Quarter-Final' || totalFixtures === 4) stageName = 'Cuartos de Final';
                else if (round.name === 'Round of 16' || totalFixtures === 8) stageName = 'Octavos de Final';
                else if (round.name === 'Round of 32' || totalFixtures === 16) stageName = 'Dieciseisavos de Final';

                const hasSecondLeg = Boolean(round.secondLegFixtures && round.secondLegFixtures.length > 0);
                const legSuffix = hasSecondLeg ? (foundLeg2 ? ' (Vuelta)' : ' (Ida)') : '';

                let leg1ScoreText: string | undefined;
                if (foundLeg2 && round.fixtures?.[leg2Idx]?.result) {
                    const leg1 = round.fixtures[leg2Idx];
                    const l1Home = gameState.allTeams.find(t => t.id === leg1.homeTeamId);
                    const l1Away = gameState.allTeams.find(t => t.id === leg1.awayTeamId);
                    leg1ScoreText = `Ida: ${l1Home?.shortName || l1Home?.name || 'LOC'} ${leg1.result!.homeScore}-${leg1.result!.awayScore} ${l1Away?.shortName || l1Away?.name || 'VIS'}`;
                }

                return {
                    competition: cup.name,
                    stage: `${stageName}${legSuffix}`,
                    isPlayoffOrCup: true,
                    isFinal: stageName === 'Gran Final',
                    isSemi: stageName === 'Semifinales',
                    isQuarter: stageName === 'Cuartos de Final',
                    isOctavos: stageName === 'Octavos de Final',
                    cupKey,
                    leg: hasSecondLeg ? (foundLeg2 ? 2 : 1) : undefined,
                    leg1ScoreText,
                    isDerby: derby.isDerby,
                    derbyName: derby.derbyName,
                };
            }
        }
    }

    const comp = nextMatch.competition || '';
    if (comp.includes('Playoffs_Apertura') || comp.includes('Playoffs Apertura')) {
        let stageName = 'Octavos de Final';
        if (nextMatch.week === 18) stageName = 'Cuartos de Final';
        else if (nextMatch.week === 19) stageName = 'Semifinales';
        else if (nextMatch.week >= 20) stageName = 'Gran Final';
        return {
            competition: 'Playoffs Apertura',
            stage: stageName,
            isPlayoffOrCup: true,
            isFinal: stageName === 'Gran Final',
            isSemi: stageName === 'Semifinales',
            isQuarter: stageName === 'Cuartos de Final',
            isOctavos: stageName === 'Octavos de Final',
            cupKey: 'aperturaPlayoffs',
            isDerby: derby.isDerby,
            derbyName: derby.derbyName,
        };
    }

    if (comp.includes('Playoffs_Clausura') || comp.includes('Playoffs Clausura')) {
        let stageName = 'Octavos de Final';
        if (nextMatch.week === 38) stageName = 'Cuartos de Final';
        else if (nextMatch.week === 39) stageName = 'Semifinales';
        else if (nextMatch.week >= 40) stageName = 'Gran Final';
        return {
            competition: 'Playoffs Clausura',
            stage: stageName,
            isPlayoffOrCup: true,
            isFinal: stageName === 'Gran Final',
            isSemi: stageName === 'Semifinales',
            isQuarter: stageName === 'Cuartos de Final',
            isOctavos: stageName === 'Octavos de Final',
            cupKey: 'clausuraPlayoffs',
            isDerby: derby.isDerby,
            derbyName: derby.derbyName,
        };
    }

    if (comp.toLowerCase().includes('nacional_primer_ascenso')) {
        return {
            competition: 'Primera Nacional',
            stage: 'Final 1º Ascenso',
            isPlayoffOrCup: true,
            isFinal: true,
            cupKey: 'nacionalPrimerAscenso',
            isDerby: derby.isDerby,
            derbyName: derby.derbyName,
        };
    }

    if (comp.toLowerCase().includes('nacional_reducido')) {
        const isFin = nextMatch.week >= 38;
        return {
            competition: 'Primera Nacional',
            stage: isFin ? 'Final del Reducido' : 'Torneo Reducido',
            isPlayoffOrCup: true,
            isFinal: isFin,
            cupKey: 'nacionalReducido',
            isDerby: derby.isDerby,
            derbyName: derby.derbyName,
        };
    }

    return {
        competition: formatCompetitionDisplayName(comp || gameState.team.leagueId),
        stage: `Fecha ${nextMatch.week}`,
        isPlayoffOrCup: false,
        isDerby: derby.isDerby,
        derbyName: derby.derbyName,
    };
}

export type PostMatchViewMode = 'LEAGUE' | 'ARG_PLAYOFF' | 'CUP_GROUPS' | 'CUP_SWISS' | 'CUP_BRACKET';

export interface PostMatchCompetitionContext {
    mode: PostMatchViewMode;
    competitionName: string;
    stageLabel: string;
    leagueId?: LeagueId;
    initialArgView?: 'ZONA_A' | 'ZONA_B' | 'TABLA_ANUAL' | 'PROMEDIOS' | 'PLAYOFFS_APERTURA' | 'PLAYOFFS_CLAUSURA' | 'TABLA_GENERAL' | 'REDUCIDO';
    cupKey?: CupKey;
    cupInitialTab?: 'bracket' | 'table' | 'fixtures';
    impactHeadline: string;
    impactDetail?: string;
    impactTone: 'emerald' | 'amber' | 'rose' | 'cyan';
    matchdayFixtures: Match[];
    week: number;
    isMidweek: boolean;
}

function getZoneSortedPosition(rows: LeagueTableRow[], teamId: number): { position: number; points: number; zone?: 'A' | 'B' } | null {
    const target = rows.find(r => r.teamId === teamId);
    if (!target) return null;
    const pool = target.zone ? rows.filter(r => r.zone === target.zone) : rows;
    const sorted = [...pool].sort(
        (a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor
    );
    const idx = sorted.findIndex(r => r.teamId === teamId);
    return idx >= 0 ? { position: idx + 1, points: sorted[idx].points, zone: target.zone } : null;
}

/**
 * Computes which competition view (League table, Argentine Zonal/Playoff, Cup Group/Swiss table, or Cup Bracket)
 * should open automatically right after the user finishes playing a live match.
 */
export function resolvePostMatchCompetitionView(
    preGameState: GameState,
    pendingResults: Pick<PendingSimulationResults, 'playerMatchResult' | 'updatedLeagueTables' | 'updatedCups' | 'updatedSchedule'>
): PostMatchCompetitionContext {
    const finalResult: PlayerMatchResult | null = pendingResults.playerMatchResult;
    const week = finalResult?.week ?? preGameState.currentWeek;
    const isMidweek = finalResult?.isMidweek ?? (preGameState.currentTurn === 'midweek');
    const rawComp = finalResult?.competition || '';
    const compLower = rawComp.toLowerCase();
    const userId = preGameState.team.id;

    // Collect sibling fixtures from the same matchday & competition
    const scheduleMatch = pendingResults.updatedSchedule.find(m =>
        m.week === week &&
        Boolean(m.isMidweek) === isMidweek &&
        (m.homeTeamId === userId || m.awayTeamId === userId)
    );
    const effectiveComp = rawComp || scheduleMatch?.competition || '';

    const matchdayFixtures = pendingResults.updatedSchedule.filter(m =>
        m.result &&
        m.week === week &&
        Boolean(m.isMidweek) === isMidweek &&
        (!effectiveComp || !m.competition || m.competition === effectiveComp)
    );

    // 1. Argentine Playoffs & Primera Nacional Reducido
    if (
        compLower.includes('playoffs_apertura') ||
        compLower.includes('playoffs_clausura') ||
        compLower.includes('nacional_primer_ascenso') ||
        compLower.includes('nacional_reducido')
    ) {
        const isApertura = compLower.includes('apertura');
        const isClausura = compLower.includes('clausura');
        const cupKey: CupKey = isApertura
            ? 'aperturaPlayoffs'
            : isClausura
                ? 'clausuraPlayoffs'
                : compLower.includes('primer_ascenso')
                    ? 'nacionalPrimerAscenso'
                    : 'nacionalReducido';

        const cup = pendingResults.updatedCups?.[cupKey];
        const cupCtx = resolveMatchCupContext(
            {
                ...(scheduleMatch || {}),
                homeTeamId: finalResult?.homeTeamId ?? scheduleMatch?.homeTeamId ?? userId,
                awayTeamId: finalResult?.awayTeamId ?? scheduleMatch?.awayTeamId ?? 0,
                week,
                competition: effectiveComp,
                penalties: finalResult?.penalties ?? scheduleMatch?.penalties,
                result: finalResult
                    ? { homeScore: finalResult.homeScore, awayScore: finalResult.awayScore, penalties: finalResult.penalties }
                    : scheduleMatch?.result,
            },
            pendingResults.updatedCups
        );

        let impactHeadline = 'Eliminatoria actualizada';
        let impactTone: PostMatchCompetitionContext['impactTone'] = 'cyan';
        if (cup?.winnerId === userId) {
            impactHeadline = `¡CAMPEÓN DE ${formatCompetitionDisplayName(cupKey).toUpperCase()}!`;
            impactTone = 'emerald';
        } else if (cupCtx.tieWinnerId === userId) {
            impactHeadline = 'Clasificado a la siguiente ronda';
            impactTone = 'emerald';
        } else if (cupCtx.tieWinnerId && cupCtx.tieWinnerId !== userId) {
            impactHeadline = 'Eliminado en esta instancia';
            impactTone = 'rose';
        }

        return {
            mode: 'ARG_PLAYOFF',
            competitionName: formatCompetitionDisplayName(cupKey),
            stageLabel: cupCtx.stageName || 'Playoffs',
            leagueId: (isApertura || isClausura) ? LeagueId.LIGA_ARGENTINA : LeagueId.PRIMERA_NACIONAL,
            initialArgView: isApertura ? 'PLAYOFFS_APERTURA' : isClausura ? 'PLAYOFFS_CLAUSURA' : 'REDUCIDO',
            cupKey,
            cupInitialTab: 'bracket',
            impactHeadline,
            impactDetail: cup?.winnerId ? 'Cuadro definitivo completo' : 'Llave actualizada tras la jornada',
            impactTone,
            matchdayFixtures,
            week,
            isMidweek,
        };
    }

    // 2. Cup Match (International or Domestic)
    const directCupKey = effectiveComp ? COMPETITION_TO_CUP_KEY[effectiveComp] : undefined;
    const cupKey = directCupKey || (Object.keys(pendingResults.updatedCups || {}) as CupKey[]).find(
        k => k.toLowerCase() === compLower.replace(/_/g, '')
    );

    if (cupKey && pendingResults.updatedCups?.[cupKey]) {
        const postCup = pendingResults.updatedCups[cupKey]!;
        const preCup = preGameState.cups?.[cupKey];
        const homeId = finalResult?.homeTeamId ?? scheduleMatch?.homeTeamId ?? userId;
        const awayId = finalResult?.awayTeamId ?? scheduleMatch?.awayTeamId ?? 0;

        const cupCtx = resolveMatchCupContext(
            {
                ...(scheduleMatch || {}),
                homeTeamId: homeId,
                awayTeamId: awayId,
                week,
                competition: effectiveComp,
                penalties: finalResult?.penalties ?? scheduleMatch?.penalties,
                leg: (finalResult?.leg as 1 | 2 | undefined) ?? scheduleMatch?.leg,
                aggregateScore: finalResult?.aggregateScore ?? scheduleMatch?.aggregateScore,
                result: finalResult
                    ? { homeScore: finalResult.homeScore, awayScore: finalResult.awayScore, penalties: finalResult.penalties }
                    : scheduleMatch?.result,
            },
            pendingResults.updatedCups
        );

        const isSwiss = Boolean(postCup.swissTable && postCup.swissTable.length > 0 && !cupCtx.isKnockoutStage);
        const isGroups = Boolean(postCup.groups && postCup.groups.length > 0 && !cupCtx.isKnockoutStage);
        const mode: PostMatchViewMode = isSwiss ? 'CUP_SWISS' : isGroups ? 'CUP_GROUPS' : 'CUP_BRACKET';
        const cupInitialTab: 'bracket' | 'table' = mode === 'CUP_BRACKET' ? 'bracket' : 'table';

        let impactHeadline = `${postCup.name} actualizada`;
        let impactDetail: string | undefined;
        let impactTone: PostMatchCompetitionContext['impactTone'] = 'cyan';

        if (postCup.winnerId === userId) {
            impactHeadline = `¡CAMPEÓN DE ${postCup.name.toUpperCase()}!`;
            impactDetail = 'Título histórico consagrado en el cuadro final';
            impactTone = 'emerald';
        } else if (isGroups && postCup.groups) {
            const myGroup = postCup.groups.find(g => g.teams.includes(userId) || g.table.some(r => r.teamId === userId));
            if (myGroup) {
                const sorted = postCup.id === 'club_world_cup'
                    ? sortClubWorldCupGroupTable(
                        myGroup.table,
                        myGroup.fixtures || [],
                        computeFairPlayByTeamId(myGroup.fixtures || [], postCup.fairPlayByTeamId)
                    )
                    : postCup.id === 'copa_libertadores'
                        ? sortLibertadoresGroupTable(myGroup.table, preGameState.allTeams)
                        : postCup.id === 'copa_sudamericana'
                            ? sortSudamericanaGroupTable(myGroup.table, preGameState.allTeams)
                            : [...myGroup.table].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor);
                const pos = sorted.findIndex(r => r.teamId === userId) + 1;
                const pts = sorted[pos - 1]?.points ?? 0;
                impactHeadline = `${pos}.º en ${myGroup.name} (${pts} pts)`;
                impactDetail = pos <= 2
                    ? 'En zona de clasificación a Octavos de Final'
                    : pos === 3 && postCup.id === 'copa_libertadores'
                        ? 'En zona de Playoffs de Copa Sudamericana'
                        : 'Fuera de zona de clasificación';
                impactTone = pos <= 2 ? 'emerald' : pos === 3 ? 'amber' : 'rose';
                if (preCup?.phase === 'groups' && postCup.phase === 'knockout') {
                    impactDetail = postCup.rounds?.length ? '¡Fase de grupos cerrada — ya se sortearon las llaves!' : impactDetail;
                }
            }
        } else if (isSwiss) {
            const swissMatches = pendingResults.updatedSchedule.filter(
                m => m.competition === effectiveComp && m.result !== undefined
            );
            const rowMap = new Map<number, { teamId: number; pts: number; gd: number; gf: number }>();
            postCup.swissTable?.forEach(r => rowMap.set(r.teamId, { teamId: r.teamId, pts: 0, gd: 0, gf: 0 }));
            swissMatches.forEach(m => {
                const h = rowMap.get(m.homeTeamId);
                const a = rowMap.get(m.awayTeamId);
                if (h && a && m.result) {
                    h.gf += m.result.homeScore; a.gf += m.result.awayScore;
                    h.gd += m.result.homeScore - m.result.awayScore;
                    a.gd += m.result.awayScore - m.result.homeScore;
                    if (m.result.homeScore > m.result.awayScore) h.pts += 3;
                    else if (m.result.awayScore > m.result.homeScore) a.pts += 3;
                    else { h.pts += 1; a.pts += 1; }
                }
            });
            const sorted = Array.from(rowMap.values()).sort((a, b) => b.pts - a.pts || b.gd - a.gd || b.gf - a.gf);
            const pos = sorted.findIndex(r => r.teamId === userId) + 1;
            if (pos > 0) {
                const pts = sorted[pos - 1].pts;
                impactHeadline = `${pos}.º en Fase de Liga (${pts} pts)`;
                impactDetail = pos <= 8
                    ? 'Clasificación directa a Octavos (Top 8)'
                    : pos <= 24
                        ? 'En zona de Playoffs 16vos (9.º al 24.º)'
                        : 'Fuera de zona de clasificación';
                impactTone = pos <= 8 ? 'emerald' : pos <= 24 ? 'amber' : 'rose';
            }
        } else {
            // Knockout stage
            if (cupCtx.leg === 1) {
                const isHome = homeId === userId;
                const myG = isHome ? (finalResult?.homeScore ?? 0) : (finalResult?.awayScore ?? 0);
                const oppG = isHome ? (finalResult?.awayScore ?? 0) : (finalResult?.homeScore ?? 0);
                if (myG > oppG) {
                    impactHeadline = `Ventaja en la Ida (+${myG - oppG})`;
                    impactTone = 'emerald';
                } else if (myG === oppG) {
                    impactHeadline = 'Serie abierta tras el empate en la Ida';
                    impactTone = 'amber';
                } else {
                    impactHeadline = `Abajo en la Ida (${myG}-${oppG})`;
                    impactTone = 'rose';
                }
                impactDetail = 'Falta disputarse el partido de vuelta';
            } else if (cupCtx.tieWinnerId === userId) {
                impactHeadline = cupCtx.isComeback ? '¡Remontada y clasificación!' : 'Clasificado a la siguiente ronda';
                impactDetail = cupCtx.aggregateScore
                    ? `Global ${cupCtx.aggregateScore.home}-${cupCtx.aggregateScore.away}${cupCtx.penalties ? ` (${cupCtx.penalties.home}-${cupCtx.penalties.away} pen.)` : ''}`
                    : 'Avanzás en el cuadro eliminatorio';
                impactTone = 'emerald';
            } else if (cupCtx.tieWinnerId && cupCtx.tieWinnerId !== userId) {
                impactHeadline = cupCtx.isFinal ? 'Subcampeón del certamen' : 'Eliminado de la copa';
                impactDetail = cupCtx.aggregateScore
                    ? `Global ${cupCtx.aggregateScore.home}-${cupCtx.aggregateScore.away}`
                    : 'Fin del recorrido en esta edición';
                impactTone = 'rose';
            }
        }

        return {
            mode,
            competitionName: postCup.name,
            stageLabel: cupCtx.stageName || (isGroups ? 'Fase de Grupos' : isSwiss ? 'Fase de Liga' : 'Eliminatorias'),
            cupKey,
            cupInitialTab,
            impactHeadline,
            impactDetail,
            impactTone,
            matchdayFixtures,
            week,
            isMidweek,
        };
    }

    // 3. Regular League Match
    const leagueId = preGameState.team.leagueId as LeagueId;
    const preRows = preGameState.leagueTables?.[leagueId] || [];
    const postRows = pendingResults.updatedLeagueTables?.[leagueId] || preRows;
    const prevStat = getZoneSortedPosition(preRows, userId);
    const postStat = getZoneSortedPosition(postRows, userId);

    const initialArgView =
        (leagueId === LeagueId.LIGA_ARGENTINA || leagueId === LeagueId.PRIMERA_NACIONAL)
            ? (postStat?.zone === 'B' ? 'ZONA_B' : 'ZONA_A')
            : undefined;

    let impactHeadline = 'Tabla de posiciones actualizada';
    let impactDetail = formatCompetitionDisplayName(effectiveComp || leagueId);
    let impactTone: PostMatchCompetitionContext['impactTone'] = 'cyan';

    if (postStat) {
        const zoneSuffix = postStat.zone ? ` (Zona ${postStat.zone})` : '';
        const delta = prevStat ? prevStat.position - postStat.position : 0;
        impactHeadline = `${postStat.position}.º puesto${zoneSuffix} · ${postStat.points} pts`;

        if (postStat.position === 1) {
            impactDetail = delta > 0 ? `▲ Nuevo líder tras subir ${delta} puesto(s)` : 'Líder de la tabla';
            impactTone = 'emerald';
        } else if (delta > 0) {
            impactDetail = `▲ Subiste ${delta} ${delta === 1 ? 'puesto' : 'puestos'} en esta fecha`;
            impactTone = 'emerald';
        } else if (delta < 0) {
            const drop = Math.abs(delta);
            impactDetail = `▼ Bajaste ${drop} ${drop === 1 ? 'puesto' : 'puestos'} en esta fecha`;
            impactTone = 'rose';
        } else {
            impactDetail = 'Sin cambios de posición en la tabla';
            impactTone = postStat.position <= 4 ? 'emerald' : 'amber';
        }
    }

    return {
        mode: 'LEAGUE',
        competitionName: formatCompetitionDisplayName(effectiveComp || leagueId),
        stageLabel: `Fecha ${week}`,
        leagueId,
        initialArgView,
        impactHeadline,
        impactDetail,
        impactTone,
        matchdayFixtures,
        week,
        isMidweek,
    };
}
