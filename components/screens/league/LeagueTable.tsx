import React, { useState, useMemo } from 'react';
import { LeagueTableRow, GameState, LeagueId } from '../../../types';
import { TeamForm } from '../../ui/TeamForm';
import { TrophyIcon } from '../../icons';
import { TeamLogo, usePacksVersion } from '../../../data/teams/helpers';
import { LEAGUE_THEMES } from './constants';
import { customPacksService } from '../../../services/customPacks/packService';
import { ResourceFallback } from '../../../services/resources/ResourceFallback';
import { Trophy, Shield, Flame, Activity } from 'lucide-react';
import { TournamentBracket } from '../../ui/TournamentBracket';
import {
    computeArgentineInternationalQualification,
    computeArgentineRelegation,
    computeSouthAmericanQualification,
} from '../../../services/argentinaRegulations';
import { LEAGUE_REGISTRY } from '../../../services/simulation/leagueRegistry';

interface LeagueTableProps {
    table?: LeagueTableRow[];
    title: string;
    logoPath: string;
    isFirstDiv: boolean;
    leagueId: string;
    gameState: GameState;
    initialArgView?: ArgViewMode;
}

type ArgViewMode = 'ZONA_A' | 'ZONA_B' | 'TABLA_ANUAL' | 'PROMEDIOS' | 'PLAYOFFS_APERTURA' | 'PLAYOFFS_CLAUSURA' | 'TABLA_GENERAL' | 'REDUCIDO';

export const LeagueTable: React.FC<LeagueTableProps> = React.memo(({
    table,
    title,
    logoPath,
    isFirstDiv,
    leagueId,
    gameState,
    initialArgView
}) => {
    if (!table) return null;

    const packsVersion = usePacksVersion();
    const [argView, setArgView] = useState<ArgViewMode>(initialArgView || 'ZONA_A');
    const [argZoneTournament, setArgZoneTournament] = useState<'AUTO' | 'Torneo_Apertura' | 'Torneo_Clausura'>('AUTO');
    const isArgentina = leagueId === 'LIGA_ARGENTINA';
    const isPrimeraNacional = leagueId === 'PRIMERA_NACIONAL';
    const isZonalLeague = isArgentina || isPrimeraNacional;
    const isClausuraActive = useMemo(() => {
        if (!isArgentina) return false;
        return Boolean(gameState.cups.aperturaPlayoffs?.winnerId) ||
            gameState.schedule.some(m => m.competition === 'Torneo_Clausura' && Boolean(m.result));
    }, [isArgentina, gameState.cups.aperturaPlayoffs?.winnerId, gameState.schedule]);
    const activeArgTournament: 'Torneo_Apertura' | 'Torneo_Clausura' =
        argZoneTournament === 'AUTO'
            ? (isClausuraActive ? 'Torneo_Clausura' : 'Torneo_Apertura')
            : argZoneTournament;
    const theme = LEAGUE_THEMES[leagueId] || 'purple';
    const fallbackLogo = useMemo(() => ResourceFallback.competitionLogo(title), [title]);
    const logo = useMemo(() => customPacksService.resolveCompetitionLogo(leagueId, title, logoPath), [leagueId, title, logoPath, packsVersion]);

    const teamsMap = useMemo(() => {
        const map = new Map<number, typeof gameState.allTeams[0]>();
        for (const t of gameState.allTeams) {
            map.set(t.id, t);
        }
        return map;
    }, [gameState.allTeams]);

    const getTeamById = React.useCallback((id: number) => teamsMap.get(id), [teamsMap]);

    // Derived table based on Argentine views or standard leagues
    const displayedRows = useMemo(() => {
        if (!isZonalLeague) {
            return table;
        }

        if (argView === 'ZONA_A' || argView === 'ZONA_B') {
            const targetZone = argView === 'ZONA_A' ? 'A' : 'B';
            const zoneRows = table.filter(r => r.zone === targetZone);

            // En Liga Argentina, Apertura y Clausura arrancan desde 0 puntos en sus zonas;
            // solo la Tabla Anual acumula ambos torneos.
            if (isArgentina) {
                const stats = new Map<number, {
                    played: number;
                    won: number;
                    drawn: number;
                    lost: number;
                    goalsFor: number;
                    goalsAgainst: number;
                    points: number;
                    form: ('W' | 'D' | 'L')[];
                }>();
                for (const r of zoneRows) {
                    stats.set(r.teamId, { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0, points: 0, form: [] });
                }

                for (const m of gameState.schedule) {
                    if (m.competition !== activeArgTournament || !m.result) continue;
                    const home = stats.get(m.homeTeamId);
                    const away = stats.get(m.awayTeamId);
                    const hg = m.result.homeScore;
                    const ag = m.result.awayScore;
                    if (home) {
                        home.played++;
                        home.goalsFor += hg;
                        home.goalsAgainst += ag;
                        if (hg > ag) { home.won++; home.points += 3; home.form.push('W'); }
                        else if (hg < ag) { home.lost++; home.form.push('L'); }
                        else { home.drawn++; home.points += 1; home.form.push('D'); }
                    }
                    if (away) {
                        away.played++;
                        away.goalsFor += ag;
                        away.goalsAgainst += hg;
                        if (ag > hg) { away.won++; away.points += 3; away.form.push('W'); }
                        else if (ag < hg) { away.lost++; away.form.push('L'); }
                        else { away.drawn++; away.points += 1; away.form.push('D'); }
                    }
                }

                const freshRows = zoneRows.map(r => {
                    const s = stats.get(r.teamId);
                    if (!s) return r;
                    return {
                        ...r,
                        played: s.played,
                        won: s.won,
                        drawn: s.drawn,
                        lost: s.lost,
                        goalsFor: s.goalsFor,
                        goalsAgainst: s.goalsAgainst,
                        goalDifference: s.goalsFor - s.goalsAgainst,
                        points: s.points,
                        form: s.form.slice(-5),
                    };
                });
                const sorted = freshRows.sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor);
                return sorted.map((r, idx) => ({ ...r, position: idx + 1 }));
            }

            const sorted = [...zoneRows].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor);
            return sorted.map((r, idx) => ({ ...r, position: idx + 1 }));
        }

        if (argView === 'TABLA_ANUAL' || argView === 'TABLA_GENERAL') {
            const sorted = [...table].sort((a, b) => b.points - a.points || b.goalDifference - a.goalDifference || b.goalsFor - a.goalsFor);
            return sorted.map((r, idx) => ({ ...r, position: idx + 1 }));
        }

        if (argView === 'PROMEDIOS') {
            const sorted = [...table].sort((a, b) => (b.promedio ?? 0) - (a.promedio ?? 0) || b.points - a.points);
            return sorted.map((r, idx) => ({ ...r, position: idx + 1 }));
        }

        return table;
    }, [table, isZonalLeague, isArgentina, argView, activeArgTournament, gameState.schedule]);

    const isSouthAmericanFirstDiv = [
        LeagueId.BRASILEIRAO,
        LeagueId.COPA_DE_PRIMERA,
        LeagueId.PRIMERA_DIVISION_CHILE,
        LeagueId.PRIMERA_A_COLOMBIA,
        LeagueId.LIGA_URUGUAYA,
        LeagueId.LIGA_ECUADOR,
    ].includes(leagueId as LeagueId);
    const isNorthAmericanFirstDiv = leagueId === LeagueId.LIGA_MX || leagueId === LeagueId.MLS;
    const leagueReg = LEAGUE_REGISTRY[leagueId as LeagueId];
    const relegationCount = leagueReg?.relegationSlots ?? (isFirstDiv ? 3 : 2);
    const promotionCount = leagueReg?.promotionSlots ?? 2;

    const southAmericanQual = useMemo(() => {
        if (!isSouthAmericanFirstDiv || !table) return null;
        return computeSouthAmericanQualification(leagueId, table, gameState.cups);
    }, [isSouthAmericanFirstDiv, leagueId, table, gameState.cups]);

    const southAmericanQualMap = useMemo(() => {
        if (!southAmericanQual) return null;
        const map = new Map<number, { type: 'libertadores' | 'sudamericana'; reason: string }>();
        for (const l of southAmericanQual.libertadores) {
            map.set(l.teamId, { type: 'libertadores', reason: l.reason });
        }
        for (const s of southAmericanQual.sudamericana) {
            map.set(s.teamId, { type: 'sudamericana', reason: s.reason });
        }
        return map;
    }, [southAmericanQual]);

    const argInternationalQual = useMemo(() => {
        if (!isArgentina || !table) return null;
        return computeArgentineInternationalQualification(table, gameState.cups);
    }, [isArgentina, table, gameState.cups]);

    const argInternationalQualMap = useMemo(() => {
        if (!argInternationalQual) return null;
        const map = new Map<number, { type: 'libertadores' | 'sudamericana'; reason: string }>();
        for (const l of argInternationalQual.libertadores) {
            map.set(l.teamId, { type: 'libertadores', reason: l.reason });
        }
        for (const s of argInternationalQual.sudamericana) {
            map.set(s.teamId, { type: 'sudamericana', reason: s.reason });
        }
        return map;
    }, [argInternationalQual]);

    const argRelegation = useMemo(() => {
        if (!isArgentina || !table) return null;
        return computeArgentineRelegation(table);
    }, [isArgentina, table]);

    const renderNacionalReducido = () => {
        const finalPrimerAscenso = gameState.cups.nacionalPrimerAscenso;
        const reducido = gameState.cups.nacionalReducido;

        return (
            <div className="p-3 sm:p-6 space-y-6">
                {/* Final por el Primer Ascenso */}
                <div className="space-y-3 pb-6 border-b border-white/10">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                        <div className="flex items-center gap-2.5">
                            <Trophy className="w-5 h-5 text-amber-400" />
                            <h4 className="text-white font-black text-sm uppercase tracking-wide">Final por el Primer Ascenso (1ºA vs 1ºB)</h4>
                        </div>
                        <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 bg-white/5 px-2.5 py-1 rounded-lg border border-white/5">
                            {finalPrimerAscenso?.winnerId ? `Campeón Ascendido: ${getTeamById(finalPrimerAscenso.winnerId)?.name}` : 'En Disputa (Semana 35)'}
                        </span>
                    </div>

                    {(!finalPrimerAscenso?.rounds || finalPrimerAscenso.rounds.length === 0) ? (
                        <div className="text-center py-6 text-slate-400 text-xs">
                            <p className="font-semibold text-slate-300">La Final por el Primer Ascenso se disputará al finalizar la Fecha 34.</p>
                            <p className="text-[11px] text-slate-500 mt-1">El 1.º de la Zona A se enfrentará al 1.º de la Zona B en estadio neutral.</p>
                        </div>
                    ) : (
                        <TournamentBracket
                            cup={finalPrimerAscenso}
                            getTeamById={getTeamById}
                            playerTeamId={gameState.team.id}
                            theme={{ accent: 'text-amber-400', bg: 'from-amber-950/40', border: 'border-amber-500/30' }}
                            logoUrl={logo || fallbackLogo}
                        />
                    )}
                </div>

                {/* Torneo Reducido por el Segundo Ascenso */}
                <div className="space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                        <div className="flex items-center gap-2.5">
                            <Trophy className="w-5 h-5 text-cyan-400" />
                            <h4 className="text-white font-black text-sm uppercase tracking-wide">Torneo Reducido - Segundo Ascenso</h4>
                        </div>
                        <span className="text-[10px] sm:text-[11px] font-bold text-slate-400 bg-white/5 px-2.5 py-1 rounded-lg border border-white/5">
                            {reducido?.winnerId ? `Segundo Ascendido: ${getTeamById(reducido.winnerId)?.name}` : 'En Disputa (Semanas 35 a 38)'}
                        </span>
                    </div>

                    {(!reducido?.rounds || reducido.rounds.length === 0) ? (
                        <div className="text-center py-8 text-slate-400 text-xs">
                            <p className="font-semibold text-slate-300">El Torneo Reducido comenzará al finalizar la Fecha 34.</p>
                            <p className="text-[11px] text-slate-500 mt-1">Participan los clubes ubicados del 2.º al 8.º puesto de cada zona (14 clubes) más el perdedor de la final por el 1.º ascenso en cuartos.</p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {/* Fase 1: Cruces preliminares (7 partidos) si están en ronda 0 */}
                            {reducido.rounds[0]?.fixtures?.length === 7 && (
                                <div className="space-y-2">
                                    <h5 className="text-xs font-black uppercase text-cyan-400 tracking-wider">
                                        Fase 1 (Cruces Directos 2º al 8º de cada zona)
                                    </h5>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                                        {reducido.rounds[0].fixtures.map((f, fIdx) => {
                                            const home = getTeamById(f.homeTeamId);
                                            const away = getTeamById(f.awayTeamId);
                                            const hasResult = f.result !== undefined;
                                            const homeWon = hasResult && f.result!.homeScore > f.result!.awayScore;
                                            const awayWon = hasResult && f.result!.awayScore > f.result!.homeScore;
                                            const isPlayerMatch = home?.id === gameState.team.id || away?.id === gameState.team.id;

                                            return (
                                                <div key={fIdx} className={`rounded-xl border p-2 text-xs flex flex-col gap-1.5 ${isPlayerMatch ? 'border-amber-400/60 bg-amber-500/10' : 'border-white/10 bg-slate-900/70'
                                                    }`}>
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                            <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                                                                <TeamLogo team={home} />
                                                            </div>
                                                            <span className={`truncate text-xs ${homeWon ? 'font-black text-white' : 'text-slate-300'}`}>{home?.name}</span>
                                                        </div>
                                                        <span className="font-bold text-white ml-2">{hasResult ? f.result!.homeScore : '-'}</span>
                                                    </div>
                                                    <div className="flex items-center justify-between">
                                                        <div className="flex items-center gap-1.5 min-w-0 flex-1">
                                                            <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                                                                <TeamLogo team={away} />
                                                            </div>
                                                            <span className={`truncate text-xs ${awayWon ? 'font-black text-white' : 'text-slate-300'}`}>{away?.name}</span>
                                                        </div>
                                                        <span className="font-bold text-white ml-2">{hasResult ? f.result!.awayScore : '-'}</span>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}

                            {/* Torneo Cuartos, Semis y Final en Bracket Bifurcado */}
                            {reducido.rounds.length > 1 ? (
                                <div className="space-y-2 pt-2">
                                    <h5 className="text-xs font-black uppercase text-cyan-400 tracking-wider">
                                        Cuadro Final del Reducido (Cuartos, Semis y Final)
                                    </h5>
                                    <TournamentBracket
                                        cup={{
                                            ...reducido,
                                            rounds: reducido.rounds.slice(1),
                                            currentRoundIndex: Math.max(0, reducido.currentRoundIndex - 1)
                                        }}
                                        getTeamById={getTeamById}
                                        playerTeamId={gameState.team.id}
                                        theme={{ accent: 'text-cyan-400', bg: 'from-cyan-950/40', border: 'border-cyan-500/30' }}
                                        logoUrl={logo || fallbackLogo}
                                    />
                                </div>
                            ) : reducido.rounds[0]?.fixtures?.length !== 7 ? (
                                <TournamentBracket
                                    cup={reducido}
                                    getTeamById={getTeamById}
                                    playerTeamId={gameState.team.id}
                                    theme={{ accent: 'text-cyan-400', bg: 'from-cyan-950/40', border: 'border-cyan-500/30' }}
                                    logoUrl={logo || fallbackLogo}
                                />
                            ) : null}
                        </div>
                    )}
                </div>
            </div>
        );
    };

    const renderAperturaPlayoffs = () => {
        const apertura = gameState.cups.aperturaPlayoffs;
        const currentChampName = apertura?.winnerId ? getTeamById(apertura.winnerId)?.name : null;
        const historyChampName = apertura?.statistics?.championsHistory?.[0]?.winnerName;

        let statusBadgeText = 'Por disputarse (Fecha 17 a 20)';
        if (currentChampName) {
            statusBadgeText = `Campeón Apertura: ${currentChampName}`;
        } else if (gameState.currentWeek >= 17 && gameState.currentWeek <= 20) {
            statusBadgeText = 'En Disputa (Fecha 17 a 20)';
        } else if (historyChampName) {
            statusBadgeText = `Último Campeón: ${historyChampName}`;
        }

        return (
            <div className="p-3 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                    <div className="flex items-center gap-3">
                        <Trophy className="w-6 h-6 text-amber-400 shrink-0" />
                        <div>
                            <h4 className="text-white font-black text-base sm:text-lg uppercase tracking-wide">Playoffs - Torneo Apertura</h4>
                            <span className="text-xs text-slate-400">16 Clasificados (8 de Zona A + 8 de Zona B) • Octavos, Cuartos, Semis y Gran Final</span>
                        </div>
                    </div>
                    <span className="text-xs font-bold text-amber-300 bg-amber-500/15 px-3 py-1.5 rounded-xl border border-amber-500/30 shadow-sm">
                        {statusBadgeText}
                    </span>
                </div>

                {(!apertura?.rounds || apertura.rounds.length === 0) ? (
                    <div className="text-center py-14 text-slate-400 text-sm space-y-2">
                        <p className="font-bold text-slate-200 text-base">Los Playoffs del Apertura comenzarán al finalizar la Fecha 16.</p>
                        <p className="text-xs text-slate-400 max-w-md mx-auto">
                            Clasificarán los mejores 8 equipos de la Zona A y los mejores 8 de la Zona B en cruces de eliminación directa a partido único.
                        </p>
                    </div>
                ) : (
                    <TournamentBracket
                        cup={apertura}
                        getTeamById={getTeamById}
                        playerTeamId={gameState.team.id}
                        theme={{ accent: 'text-amber-400', bg: 'from-amber-950/40', border: 'border-amber-500/30' }}
                        logoUrl={logo || fallbackLogo}
                    />
                )}
            </div>
        );
    };

    const renderClausuraPlayoffs = () => {
        const clausura = gameState.cups.clausuraPlayoffs;
        const currentChampName = clausura?.winnerId ? getTeamById(clausura.winnerId)?.name : null;
        const historyChampName = clausura?.statistics?.championsHistory?.[0]?.winnerName;

        let statusBadgeText = 'Por disputarse (Fecha 37 a 40)';
        if (currentChampName) {
            statusBadgeText = `Campeón Clausura: ${currentChampName}`;
        } else if (gameState.currentWeek >= 37 && gameState.currentWeek <= 40) {
            statusBadgeText = 'En Disputa (Fecha 37 a 40)';
        } else if (historyChampName) {
            statusBadgeText = `Último Campeón: ${historyChampName}`;
        }

        return (
            <div className="p-3 sm:p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                    <div className="flex items-center gap-3">
                        <Trophy className="w-6 h-6 text-cyan-400 shrink-0" />
                        <div>
                            <h4 className="text-white font-black text-base sm:text-lg uppercase tracking-wide">Playoffs - Torneo Clausura</h4>
                            <span className="text-xs text-slate-400">16 Clasificados (8 de Zona A + 8 de Zona B) • Octavos, Cuartos, Semis y Gran Final</span>
                        </div>
                    </div>
                    <span className="text-xs font-bold text-cyan-300 bg-cyan-500/15 px-3 py-1.5 rounded-xl border border-cyan-500/30 shadow-sm">
                        {statusBadgeText}
                    </span>
                </div>

                {(!clausura?.rounds || clausura.rounds.length === 0) ? (
                    <div className="text-center py-14 text-slate-400 text-sm space-y-2">
                        <p className="font-bold text-slate-200 text-base">Los Playoffs del Clausura comenzarán al finalizar la Fecha 36.</p>
                        <p className="text-xs text-slate-400 max-w-md mx-auto">
                            Clasificarán los 8 mejores de cada zona tras completarse la fase regular del Torneo Clausura.
                        </p>
                    </div>
                ) : (
                    <TournamentBracket
                        cup={clausura}
                        getTeamById={getTeamById}
                        playerTeamId={gameState.team.id}
                        theme={{ accent: 'text-cyan-400', bg: 'from-cyan-950/40', border: 'border-cyan-500/30' }}
                        logoUrl={logo || fallbackLogo}
                    />
                )}
            </div>
        );
    };

    return (
        <div className={`bg-gradient-to-br from-slate-900 via-slate-900 to-slate-800 border-y sm:border-2 border-x-0 sm:border-x border-${theme}-500/30 rounded-none sm:rounded-2xl shadow-2xl overflow-hidden animate-fade-in w-full`}>
            {/* Cabecera Principal */}
            <div className={`bg-gradient-to-r from-${theme}-600 via-${theme}-500 to-${theme}-600 px-4 sm:px-6 py-3.5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3`}>
                <div className="flex items-center gap-3 sm:gap-4">
                    <div className="w-12 h-12 sm:w-16 sm:h-16 flex items-center justify-center shrink-0">
                        <img
                            src={logo || fallbackLogo}
                            alt={title}
                            onError={(e) => {
                                const img = e.currentTarget;
                                if (img.src !== fallbackLogo) img.src = fallbackLogo;
                            }}
                            className="w-full h-full object-contain drop-shadow-xl"
                        />
                    </div>
                    <div>
                        <h3 className="text-white font-bold text-base sm:text-lg uppercase tracking-wider">{title}</h3>
                        {isArgentina && (
                            <span className="text-[10px] sm:text-[11px] text-white/80 font-medium">Formato Oficial 2026: 30 Equipos • Apertura y Clausura</span>
                        )}
                        {isPrimeraNacional && (
                            <span className="text-[10px] sm:text-[11px] text-white/80 font-medium">Formato Oficial 2026: 36 Equipos • 2 Zonas de 18 • Reducido y Descensos</span>
                        )}
                    </div>
                </div>

                {/* Sub-Tabs de Liga Argentina */}
                {isArgentina && (
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2 self-start sm:self-auto max-w-full">
                        {(argView === 'ZONA_A' || argView === 'ZONA_B') && (
                            <div className="flex items-center gap-1 bg-black/30 p-1 rounded-xl border border-white/10 self-start sm:self-auto">
                                <button
                                    type="button"
                                    onClick={() => setArgZoneTournament('Torneo_Apertura')}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${activeArgTournament === 'Torneo_Apertura' ? 'bg-amber-400 text-slate-950 shadow' : 'text-white/75 hover:text-white'}`}
                                >
                                    Apertura
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setArgZoneTournament('Torneo_Clausura')}
                                    className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${activeArgTournament === 'Torneo_Clausura' ? 'bg-cyan-400 text-slate-950 shadow' : 'text-white/75 hover:text-white'}`}
                                >
                                    Clausura
                                </button>
                            </div>
                        )}
                        <div className="flex items-center gap-1 bg-black/20 p-1 rounded-xl backdrop-blur-md self-start sm:self-auto overflow-x-auto max-w-full">
                        <button
                            onClick={() => setArgView('ZONA_A')}
                            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${argView === 'ZONA_A' ? 'bg-white text-slate-900 shadow-md' : 'text-white/80 hover:text-white hover:bg-white/10'
                                }`}
                        >
                            Zona A (15)
                        </button>
                        <button
                            onClick={() => setArgView('ZONA_B')}
                            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${argView === 'ZONA_B' ? 'bg-white text-slate-900 shadow-md' : 'text-white/80 hover:text-white hover:bg-white/10'
                                }`}
                        >
                            Zona B (15)
                        </button>
                        <button
                            onClick={() => setArgView('TABLA_ANUAL')}
                            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${argView === 'TABLA_ANUAL' ? 'bg-white text-slate-900 shadow-md' : 'text-white/80 hover:text-white hover:bg-white/10'
                                }`}
                        >
                            Tabla Anual
                        </button>
                        <button
                            onClick={() => setArgView('PROMEDIOS')}
                            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${argView === 'PROMEDIOS' ? 'bg-white text-slate-900 shadow-md' : 'text-white/80 hover:text-white hover:bg-white/10'
                                }`}
                        >
                            Promedios
                        </button>
                        <button
                            onClick={() => setArgView('PLAYOFFS_APERTURA')}
                            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${argView === 'PLAYOFFS_APERTURA' ? 'bg-amber-400 text-slate-950 shadow-md font-black' : 'text-white/80 hover:text-white hover:bg-white/10'
                                }`}
                        >
                            <Trophy className="w-3.5 h-3.5 text-amber-500" />
                            Playoffs Apertura
                        </button>
                        <button
                            onClick={() => setArgView('PLAYOFFS_CLAUSURA')}
                            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${argView === 'PLAYOFFS_CLAUSURA' ? 'bg-cyan-400 text-slate-950 shadow-md font-black' : 'text-white/80 hover:text-white hover:bg-white/10'
                                }`}
                        >
                            <Trophy className="w-3.5 h-3.5 text-cyan-500" />
                            Playoffs Clausura
                        </button>
                        </div>
                    </div>
                )}

                {/* Sub-Tabs de Primera Nacional */}
                {isPrimeraNacional && (
                    <div className="flex items-center gap-1 bg-black/20 p-1 rounded-xl backdrop-blur-md self-start sm:self-auto overflow-x-auto max-w-full">
                        <button
                            onClick={() => setArgView('ZONA_A')}
                            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${argView === 'ZONA_A' ? 'bg-white text-slate-900 shadow-md' : 'text-white/80 hover:text-white hover:bg-white/10'
                                }`}
                        >
                            Zona A (18)
                        </button>
                        <button
                            onClick={() => setArgView('ZONA_B')}
                            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${argView === 'ZONA_B' ? 'bg-white text-slate-900 shadow-md' : 'text-white/80 hover:text-white hover:bg-white/10'
                                }`}
                        >
                            Zona B (18)
                        </button>
                        <button
                            onClick={() => setArgView('TABLA_GENERAL')}
                            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${argView === 'TABLA_GENERAL' ? 'bg-white text-slate-900 shadow-md' : 'text-white/80 hover:text-white hover:bg-white/10'
                                }`}
                        >
                            General
                        </button>
                        <button
                            onClick={() => setArgView('REDUCIDO')}
                            className={`px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-[10px] sm:text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${argView === 'REDUCIDO' ? 'bg-white text-slate-900 shadow-md' : 'text-white/80 hover:text-white hover:bg-white/10'
                                }`}
                        >
                            Reducido y Final
                        </button>
                    </div>
                )}
            </div>

            {/* Render Reducido & Finales or Playoffs */}
            {isArgentina && argView === 'PLAYOFFS_APERTURA' ? (
                renderAperturaPlayoffs()
            ) : isArgentina && argView === 'PLAYOFFS_CLAUSURA' ? (
                renderClausuraPlayoffs()
            ) : isPrimeraNacional && argView === 'REDUCIDO' ? (
                renderNacionalReducido()
            ) : (
                /* Tabla de Posiciones: 100% Ajustada sin Scroll Horizontal */
                <div className="w-full overflow-hidden">
                    <table className="w-full table-fixed text-xs sm:text-sm apex-table-deferred">
                        <thead>
                            <tr className="bg-slate-800/60 text-slate-400 uppercase text-[9px] sm:text-[10px] font-black tracking-wider border-b border-white/10">
                                <th className="w-7 sm:w-10 px-1 py-2.5 sm:py-3 text-center">Pos</th>
                                <th className="px-2 py-2.5 sm:py-3 text-left">Club</th>
                                <th className="w-6 sm:w-8 px-0.5 py-2.5 sm:py-3 text-center">PJ</th>
                                <th className="w-6 sm:w-8 px-0.5 py-2.5 sm:py-3 text-center">G</th>
                                <th className="w-6 sm:w-8 px-0.5 py-2.5 sm:py-3 text-center">E</th>
                                <th className="w-6 sm:w-8 px-0.5 py-2.5 sm:py-3 text-center">P</th>
                                <th className="hidden md:table-cell w-24 px-2 py-2.5 sm:py-3 text-center">Forma</th>
                                <th className="w-7 sm:w-10 px-0.5 py-2.5 sm:py-3 text-center">DG</th>
                                {isArgentina && argView === 'PROMEDIOS' && (
                                    <th className="w-12 sm:w-14 px-1 py-2.5 sm:py-3 text-center text-cyan-400">Prom</th>
                                )}
                                <th className="w-8 sm:w-12 px-1 py-2.5 sm:py-3 text-center font-black">Pts</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {displayedRows.map((row) => {
                                const team = getTeamById(row.teamId);
                                const isPlayerTeam = team?.id === gameState.team.id;

                                let zoneColor = '';
                                let zoneLabel = '';

                                if (isArgentina) {
                                    if (argView === 'ZONA_A' || argView === 'ZONA_B') {
                                        if (row.position <= 8) {
                                            zoneColor = 'bg-emerald-500';
                                            zoneLabel = 'Clasifica a Octavos de Final (Playoffs)';
                                        }
                                    } else if (argView === 'TABLA_ANUAL') {
                                        const intl = argInternationalQualMap?.get(row.teamId);
                                        const isRelegatedAnual = argRelegation?.relegatedAnualId === row.teamId;

                                        if (intl?.type === 'libertadores') {
                                            zoneColor = 'bg-amber-500';
                                            zoneLabel = `Copa Libertadores (${intl.reason})`;
                                        } else if (intl?.type === 'sudamericana') {
                                            zoneColor = 'bg-blue-500';
                                            zoneLabel = `Copa Sudamericana (${intl.reason})`;
                                        } else if (isRelegatedAnual) {
                                            zoneColor = 'bg-red-500';
                                            zoneLabel = 'Descenso por Tabla Anual (AFA)';
                                        }
                                    } else if (argView === 'PROMEDIOS') {
                                        const isRelegatedPromedio = argRelegation?.relegatedPromedioId === row.teamId;
                                        if (isRelegatedPromedio) {
                                            zoneColor = 'bg-red-500';
                                            zoneLabel = 'Descenso por Promedio (AFA)';
                                        }
                                    }
                                } else if (isPrimeraNacional) {
                                    if (argView === 'ZONA_A' || argView === 'ZONA_B') {
                                        if (row.position === 1) {
                                            zoneColor = 'bg-amber-500';
                                            zoneLabel = 'Final por el 1º Ascenso';
                                        } else if (row.position >= 2 && row.position <= 8) {
                                            zoneColor = 'bg-cyan-500';
                                            zoneLabel = 'Clasifica al Torneo Reducido';
                                        } else if (row.position >= 17) {
                                            zoneColor = 'bg-red-500';
                                            zoneLabel = 'Descenso Directo';
                                        }
                                    } else if (argView === 'TABLA_GENERAL') {
                                        if (row.position <= 2) {
                                            zoneColor = 'bg-green-500';
                                            zoneLabel = 'Zona de Ascenso';
                                        } else if (row.position >= displayedRows.length - 3) {
                                            zoneColor = 'bg-red-500';
                                            zoneLabel = 'Zona de Descenso';
                                        }
                                    }
                                } else if (isSouthAmericanFirstDiv) {
                                    const saQual = southAmericanQualMap?.get(row.teamId);
                                    if (saQual?.type === 'libertadores') {
                                        zoneColor = 'bg-amber-500';
                                        zoneLabel = `Copa Libertadores (${saQual.reason})`;
                                    } else if (saQual?.type === 'sudamericana') {
                                        zoneColor = 'bg-blue-500';
                                        zoneLabel = `Copa Sudamericana (${saQual.reason})`;
                                    } else if (relegationCount > 0 && row.position > displayedRows.length - relegationCount) {
                                        zoneColor = 'bg-red-500';
                                        zoneLabel = 'Descenso';
                                    }
                                } else if (isNorthAmericanFirstDiv) {
                                    const playoffCut = leagueId === LeagueId.LIGA_MX ? 8 : 4;
                                    if (row.position <= playoffCut) {
                                        zoneColor = 'bg-emerald-500';
                                        zoneLabel = leagueId === LeagueId.LIGA_MX ? 'Liguilla / Concachampions' : 'Playoffs MLS';
                                    } else if (relegationCount > 0 && row.position > displayedRows.length - relegationCount) {
                                        zoneColor = 'bg-red-500';
                                        zoneLabel = 'Descenso';
                                    }
                                } else {
                                    if (isFirstDiv) {
                                        const uclCut = (leagueId === LeagueId.LIGUE_1 || leagueId === LeagueId.PRIMEIRA_LIGA || leagueId === LeagueId.EREDIVISIE) ? 3 : 4;
                                        if (row.position <= uclCut) { zoneColor = 'bg-purple-500'; zoneLabel = 'Champions League'; }
                                        else if (row.position === uclCut + 1) { zoneColor = 'bg-orange-500'; zoneLabel = 'Europa League'; }
                                        else if (relegationCount > 0 && row.position > displayedRows.length - relegationCount) { zoneColor = 'bg-red-500'; zoneLabel = 'Descenso'; }
                                    } else {
                                        if (row.position <= promotionCount) { zoneColor = 'bg-green-500'; zoneLabel = 'Ascenso Directo'; }
                                        else if (row.position <= promotionCount + 4) { zoneColor = 'bg-blue-500'; zoneLabel = 'Play-offs'; }
                                        else if (relegationCount > 0 && row.position > displayedRows.length - relegationCount) { zoneColor = 'bg-red-500'; zoneLabel = 'Descenso'; }
                                    }
                                }

                                const promedioVal = row.promedio
                                    ? row.promedio.toFixed(3)
                                    : (row.played > 0 ? (row.points / row.played).toFixed(3) : '0.000');

                                return (
                                    <tr key={row.teamId} className={`transition-all duration-200 ${isPlayerTeam ? 'bg-amber-500/15 font-semibold' : 'hover:bg-white/5'}`}>
                                        <td className="w-7 sm:w-10 px-1 py-2 sm:py-2.5 text-center relative">
                                            <div className="flex items-center justify-center">
                                                <span className={`font-bold ${isPlayerTeam ? 'text-amber-300' : 'text-slate-400'}`}>{row.position}</span>
                                                {zoneColor && <div className={`w-1 h-4 sm:h-5 ${zoneColor} rounded-full absolute left-1 sm:left-1.5`} title={zoneLabel} />}
                                            </div>
                                        </td>
                                        <td className="px-2 py-2 sm:py-2.5 min-w-0">
                                            <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0">
                                                <div className="w-5 h-5 sm:w-7 sm:h-7 shrink-0 flex items-center justify-center">
                                                    <TeamLogo team={team} />
                                                </div>
                                                <div className="flex items-center gap-1 sm:gap-1.5 min-w-0 flex-1">
                                                    <span className={`font-bold truncate text-[11px] sm:text-xs md:text-sm ${isPlayerTeam ? 'text-white' : 'text-slate-200'}`}>
                                                        {team?.name}
                                                    </span>
                                                    {(isArgentina || isPrimeraNacional) && row.zone && (argView === 'TABLA_ANUAL' || argView === 'PROMEDIOS' || argView === 'TABLA_GENERAL') && (
                                                        <span className="text-[8px] sm:text-[9px] font-bold px-1 py-0.5 rounded bg-white/10 text-slate-400 shrink-0">
                                                            Z{row.zone}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="w-6 sm:w-8 px-0.5 py-2 sm:py-2.5 text-center text-slate-400">{row.played}</td>
                                        <td className="w-6 sm:w-8 px-0.5 py-2 sm:py-2.5 text-center text-slate-400">{row.won}</td>
                                        <td className="w-6 sm:w-8 px-0.5 py-2 sm:py-2.5 text-center text-slate-400">{row.drawn}</td>
                                        <td className="w-6 sm:w-8 px-0.5 py-2 sm:py-2.5 text-center text-slate-400">{row.lost}</td>
                                        <td className="hidden md:table-cell w-24 px-2 py-2 sm:py-2.5"><div className="flex justify-center"><TeamForm form={row.form} /></div></td>
                                        <td className={`w-7 sm:w-10 px-0.5 py-2 sm:py-2.5 text-center font-bold ${row.goalDifference > 0 ? 'text-emerald-400' : row.goalDifference < 0 ? 'text-red-400' : 'text-slate-400'}`}>
                                            {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}
                                        </td>
                                        {isArgentina && argView === 'PROMEDIOS' && (
                                            <td className="w-12 sm:w-14 px-1 py-2 sm:py-2.5 text-center font-bold text-cyan-400 text-[11px] sm:text-xs">
                                                {promedioVal}
                                            </td>
                                        )}
                                        <td className="w-8 sm:w-12 px-1 py-2 sm:py-2.5 text-center font-black text-white">{row.points}</td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>

                    {/* Leyenda explicativa en el pie de tabla */}
                    <div className="px-6 py-3 bg-slate-950/40 border-t border-white/5 flex flex-wrap items-center gap-4 text-[11px] text-slate-400">
                        {isArgentina ? (
                            <>
                                {(argView === 'ZONA_A' || argView === 'ZONA_B') && (
                                    <div className="flex items-center gap-2">
                                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-500"></div>
                                        <span>1º al 8º clasifican a Octavos de Final (Playoffs)</span>
                                    </div>
                                )}
                                {argView === 'TABLA_ANUAL' && (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-amber-500"></div>
                                            <span>{argInternationalQual?.libertadores.length || 6} cupos Copa Libertadores (Campeones y Cascada AFA)</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-blue-500"></div>
                                            <span>{argInternationalQual?.sudamericana.length || 6} cupos Copa Sudamericana (Siguientes de Tabla Anual)</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                                            <span>Descenso Tabla Anual (o 29º si el 30º desciende por Promedio)</span>
                                        </div>
                                    </>
                                )}
                                {argView === 'PROMEDIOS' && (
                                    <div className="flex items-center gap-2">
                                        <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                                        <span>Último puesto de la Tabla de Promedios desciende a Primera Nacional</span>
                                    </div>
                                )}
                            </>
                        ) : isPrimeraNacional ? (
                            <>
                                {(argView === 'ZONA_A' || argView === 'ZONA_B') && (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-amber-500"></div>
                                            <span>1º Final por el 1º Ascenso Directo</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-cyan-500"></div>
                                            <span>2º al 8º Clasifican al Torneo Reducido</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                                            <span>17º y 18º Descenso Directo</span>
                                        </div>
                                    </>
                                )}
                                {argView === 'TABLA_GENERAL' && (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-green-500"></div>
                                            <span>Puestos de Ascenso</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                                            <span>Puestos de Descenso</span>
                                        </div>
                                    </>
                                )}
                            </>
                        ) : isSouthAmericanFirstDiv ? (
                            <>
                                <div className="flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 rounded-full bg-amber-500"></div>
                                    <span>{southAmericanQual?.libertadores.length || (leagueId === LeagueId.BRASILEIRAO ? 7 : 4)} cupos Copa Libertadores</span>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 rounded-full bg-blue-500"></div>
                                    <span>{southAmericanQual?.sudamericana.length || (leagueId === LeagueId.BRASILEIRAO ? 6 : 4)} cupos Copa Sudamericana</span>
                                </div>
                                {relegationCount > 0 && (
                                    <div className="flex items-center gap-2">
                                        <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                                        <span>Descenso ({relegationCount} plazas)</span>
                                    </div>
                                )}
                            </>
                        ) : isNorthAmericanFirstDiv ? (
                            <>
                                <div className="flex items-center gap-2">
                                    <div className="w-2.5 h-2.5 rounded-full bg-emerald-500"></div>
                                    <span>{leagueId === LeagueId.LIGA_MX ? 'Liguilla / Concachampions (1º - 8º)' : 'Playoffs MLS (1º - 4º)'}</span>
                                </div>
                                {relegationCount > 0 && (
                                    <div className="flex items-center gap-2">
                                        <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                                        <span>Descenso</span>
                                    </div>
                                )}
                            </>
                        ) : (
                            <>
                                {isFirstDiv ? (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-purple-500"></div>
                                            <span>Champions League (1º - {(leagueId === LeagueId.LIGUE_1 || leagueId === LeagueId.PRIMEIRA_LIGA || leagueId === LeagueId.EREDIVISIE) ? 3 : 4}º)</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-orange-500"></div>
                                            <span>Europa League ({(leagueId === LeagueId.LIGUE_1 || leagueId === LeagueId.PRIMEIRA_LIGA || leagueId === LeagueId.EREDIVISIE) ? 4 : 5}º)</span>
                                        </div>
                                        {relegationCount > 0 && (
                                            <div className="flex items-center gap-2">
                                                <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                                                <span>Descenso</span>
                                            </div>
                                        )}
                                    </>
                                ) : (
                                    <>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-green-500"></div>
                                            <span>Ascenso Directo (1º - {promotionCount}º)</span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <div className="w-2.5 h-2.5 rounded-full bg-blue-500"></div>
                                            <span>Play-offs</span>
                                        </div>
                                        {relegationCount > 0 && (
                                            <div className="flex items-center gap-2">
                                                <div className="w-2.5 h-2.5 rounded-full bg-red-500"></div>
                                                <span>Descenso</span>
                                            </div>
                                        )}
                                    </>
                                )}
                            </>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
});
