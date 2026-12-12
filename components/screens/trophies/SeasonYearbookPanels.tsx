import React, { useMemo, useState } from 'react';
import { GameState, SeasonHistoryRecord, Team } from '../../../types';
import { formatCurrencyShort } from '../../../utils';
import { TeamLogo } from '../../../data/teams/helpers';
import { PlayerAvatar } from '../../ui/PlayerAvatar';
import { TrophyImage } from './TrophyImage';
import {
    findTeamByClubName,
    resolveAwardPlayerAvatar,
} from '../../../services/livePalmaresService';
import { ALL_COMPETITIONS } from '../league/constants';
import {
    ArrowRight,
    ArrowRightLeft,
    Award,
    Building2,
    Crown,
    Globe,
    Star,
    TrendingDown,
    TrendingUp,
    Trophy,
    Users
} from 'lucide-react';

interface YearbookProps {
    record: SeasonHistoryRecord;
    gameState: GameState;
    teamsById: Map<number, Team>;
    resolveClub: (name?: string) => Team | undefined;
}

const INTERNATIONAL_CUP_KEYWORDS = [
    'champions league',
    'libertadores',
    'mundial de clubes',
    'club world cup',
    'intercontinental',
    'europa league',
    'sudamericana',
    'recopa',
];

const EUROPEAN_LEAGUE_IDS = new Set([
    'PREMIER_LEAGUE', 'CHAMPIONSHIP', 'LA_LIGA', 'SEGUNDA_DIVISION_ESP',
    'BUNDESLIGA', 'ZWEITE_BUNDESLIGA', 'SERIE_A', 'SERIE_B_ITA',
    'LIGUE_1', 'LIGUE_2', 'PRIMEIRA_LIGA', 'EREDIVISIE'
]);

const AMERICAN_LEAGUE_IDS = new Set([
    'LIGA_ARGENTINA', 'PRIMERA_NACIONAL', 'BRASILEIRAO', 'SERIE_B_BR',
    'COPA_DE_PRIMERA', 'LIGA_MX', 'LIGA_EXPANSION_MX',
    'PRIMERA_DIVISION_CHILE', 'PRIMERA_B_CHILE',
    'PRIMERA_A_COLOMBIA', 'PRIMERA_B_COLOMBIA',
    'LIGA_URUGUAYA', 'LIGA_ECUADOR', 'MLS'
]);

export const SeasonYearbookPanels: React.FC<YearbookProps> = ({
    record,
    gameState,
    teamsById,
    resolveClub,
}) => {
    const [leagueRegionFilter, setLeagueRegionFilter] = useState<'ALL' | 'AMERICA' | 'EUROPA'>('ALL');

    const userTeam = teamsById.get(record.userTeamId) || resolveClub(record.userTeamName);
    const totalPlayed = (record.userWon || 0) + (record.userDrawn || 0) + (record.userLost || 0);
    const effectiveness = totalPlayed > 0 ? Math.round((record.userPoints / (totalPlayed * 3)) * 100) : 0;
    const winPct = totalPlayed > 0 ? Math.round((record.userWon / totalPlayed) * 100) : 0;
    const drawPct = totalPlayed > 0 ? Math.round((record.userDrawn / totalPlayed) * 100) : 0;
    const lossPct = Math.max(0, 100 - winPct - drawPct);

    const isChampion = record.userPosition === 1;
    const isPodium = record.userPosition > 1 && record.userPosition <= 3;

    const leagueCompDef = useMemo(
        () => ALL_COMPETITIONS.find(c => c.id === record.leagueId || c.name.toLowerCase() === record.leagueName.toLowerCase()),
        [record.leagueId, record.leagueName]
    );
    const userCountry = leagueCompDef?.country || '';

    // Separate international cups vs local/domestic cups cleanly
    const { internationalCups, domesticCups } = useMemo(() => {
        const intl: Array<{ cupName: string; winnerName: string; team?: Team }> = [];
        const dom: Array<{ cupName: string; winnerName: string; team?: Team }> = [];

        const userCountryCupNames = new Set(
            ALL_COMPETITIONS.filter(c => c.country === userCountry && c.type === 'CUP').map(c => c.name.toLowerCase())
        );

        for (const cw of record.cupWinners || []) {
            const lower = (cw.cupName || '').toLowerCase();
            const isIntl = INTERNATIONAL_CUP_KEYWORDS.some(k => lower.includes(k));
            const team = resolveClub(cw.winnerName);
            if (isIntl) {
                intl.push({ ...cw, team });
            } else if (
                lower.includes('apertura') ||
                lower.includes('clausura') ||
                lower.includes('ascenso') ||
                lower.includes('reducido') ||
                userCountryCupNames.has(lower) ||
                Array.from(userCountryCupNames).some(n => lower.includes(n) || n.includes(lower))
            ) {
                dom.push({ ...cw, team });
            }
        }
        return { internationalCups: intl, domesticCups: dom };
    }, [record.cupWinners, userCountry, resolveClub]);

    const filteredWorldLeagues = useMemo(() => {
        const list = (record.leagueChampions || []).filter(lc => {
            const compDef = ALL_COMPETITIONS.find(c => c.id === lc.leagueId);
            if (compDef && compDef.isFirstDiv === false) return false; // Prioritize top divisions cleanly
            if (leagueRegionFilter === 'EUROPA') return EUROPEAN_LEAGUE_IDS.has(lc.leagueId);
            if (leagueRegionFilter === 'AMERICA') return AMERICAN_LEAGUE_IDS.has(lc.leagueId);
            return true;
        });
        return list;
    }, [record.leagueChampions, leagueRegionFilter]);

    const ballonDorAvatar = useMemo(
        () => record.ballonDorWinner ? resolveAwardPlayerAvatar(record.ballonDorWinner, gameState.allTeams) : null,
        [record.ballonDorWinner, gameState.allTeams]
    );
    const ballonDorClub = useMemo(
        () => record.ballonDorWinner ? resolveClub(record.ballonDorWinner.teamName) : undefined,
        [record.ballonDorWinner, resolveClub]
    );

    const goldenBootAvatar = useMemo(
        () => record.goldenBootWinner ? resolveAwardPlayerAvatar(record.goldenBootWinner, gameState.allTeams) : null,
        [record.goldenBootWinner, gameState.allTeams]
    );
    const goldenBootClub = useMemo(
        () => record.goldenBootWinner ? resolveClub(record.goldenBootWinner.teamName) : undefined,
        [record.goldenBootWinner, resolveClub]
    );

    const clubTopScorerAvatar = useMemo(
        () => record.userClubAwards?.topScorer ? resolveAwardPlayerAvatar(record.userClubAwards.topScorer, gameState.allTeams) : null,
        [record.userClubAwards?.topScorer, gameState.allTeams]
    );
    const clubBestPlayerAvatar = useMemo(
        () => record.userClubAwards?.bestPlayer ? resolveAwardPlayerAvatar(record.userClubAwards.bestPlayer, gameState.allTeams) : null,
        [record.userClubAwards?.bestPlayer, gameState.allTeams]
    );

    const topTransfers = useMemo(
        () => [...(record.worldTransfers || [])].sort((a, b) => b.fee - a.fee).slice(0, 4),
        [record.worldTransfers]
    );

    const leagueChampTeam = resolveClub(record.leagueChampion);

    return (
        <div className="space-y-4 animate-fade-in">
            {/* PANEL 1: USER CLUB SEASON CAMPAIGN */}
            <section className={`apex-card p-4 sm:p-5 rounded-2xl space-y-4 border-l-4 ${
                isChampion ? 'border-l-[var(--apex-gold)]' : isPodium ? 'border-l-sky-400' : 'border-l-white/20'
            }`}>
                <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-black/45 border border-white/10 p-1.5 flex items-center justify-center shrink-0">
                            <TeamLogo team={userTeam || { name: record.userTeamName }} className="w-full h-full object-contain" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                                <span className="px-2 py-0.5 rounded bg-[var(--apex-gold)]/15 text-[var(--apex-gold)] border border-[var(--apex-gold)]/30 text-[10px] font-black tabular-nums">
                                    Temporada {record.season}
                                </span>
                                <span className="text-[11px] font-bold text-slate-400 break-words leading-snug">
                                    {record.leagueName}
                                </span>
                            </div>
                            <h2 className="text-base sm:text-lg font-black text-white break-words leading-snug mt-0.5">
                                {record.userTeamName}
                            </h2>
                        </div>
                    </div>

                    <div className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider inline-flex items-center gap-1.5 border ${
                        isChampion
                            ? 'bg-amber-400/15 text-amber-300 border-amber-400/35'
                            : isPodium
                                ? 'bg-sky-500/15 text-sky-300 border-sky-500/35'
                                : 'bg-white/5 text-slate-200 border-white/10'
                    }`}>
                        {isChampion && <Trophy className="w-3.5 h-3.5 text-amber-400" />}
                        <span>{isChampion ? '1.º · Campeón' : `${record.userPosition}.º Puesto`}</span>
                    </div>
                </div>

                {/* Key Metrics Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Puntos</span>
                        <span className="text-lg font-black text-white tabular-nums">{record.userPoints} pts</span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Balance</span>
                        <span className="text-base font-black tabular-nums block">
                            <span className="text-emerald-400">{record.userWon}G</span>{' '}
                            <span className="text-slate-400">{record.userDrawn}E</span>{' '}
                            <span className="text-rose-400">{record.userLost}P</span>
                        </span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Efectividad</span>
                        <span className="text-lg font-black text-sky-300 tabular-nums">{effectiveness}%</span>
                    </div>
                    <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">Tesorería Cierre</span>
                        <span className={`text-lg font-black tabular-nums ${(record.endBalance || 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                            {formatCurrencyShort(record.endBalance || 0)}
                        </span>
                    </div>
                </div>

                {/* W-D-L Distribution Bar */}
                {totalPlayed > 0 && (
                    <div className="space-y-1">
                        <div className="h-2 rounded-full overflow-hidden flex bg-white/5">
                            <div className="bg-emerald-500 h-full" style={{ width: `${winPct}%` }} title={`Victorias: ${winPct}%`} />
                            <div className="bg-slate-400 h-full" style={{ width: `${drawPct}%` }} title={`Empates: ${drawPct}%`} />
                            <div className="bg-rose-500 h-full" style={{ width: `${lossPct}%` }} title={`Derrotas: ${lossPct}%`} />
                        </div>
                        <div className="flex justify-between text-[10px] text-slate-400 font-semibold">
                            <span>{winPct}% victorias · {drawPct}% empates · {lossPct}% derrotas</span>
                            {record.userClubAwards && (
                                <span className="hidden sm:inline text-slate-300">
                                    OVR {record.userClubAwards.endSquadOvr} · Promesas {record.userClubAwards.promisesFulfilled}/{record.userClubAwards.promisesTotal}
                                </span>
                            )}
                        </div>
                    </div>
                )}

                {/* User Club Season KPIs + Top Scorer / MVP with Faces */}
                {(record.userClubAwards || clubTopScorerAvatar || clubBestPlayerAvatar) && (
                    <div className="pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                        {clubTopScorerAvatar && record.userClubAwards?.topScorer && (
                            <div className="p-2.5 rounded-xl bg-white/[0.025] border border-white/10 flex items-center gap-2.5 min-w-0">
                                <PlayerAvatar player={clubTopScorerAvatar} className="w-10 h-10 shrink-0" />
                                <div className="min-w-0">
                                    <span className="text-[9px] font-black uppercase tracking-wider text-emerald-400 block">
                                        Goleador del Club
                                    </span>
                                    <span className="text-xs font-black text-white break-words leading-snug block">{record.userClubAwards.topScorer.name}</span>
                                    <span className="text-[10px] font-bold text-slate-300 tabular-nums">{record.userClubAwards.topScorer.goals} goles</span>
                                </div>
                            </div>
                        )}

                        {clubBestPlayerAvatar && record.userClubAwards?.bestPlayer && (
                            <div className="p-2.5 rounded-xl bg-white/[0.025] border border-white/10 flex items-center gap-2.5 min-w-0">
                                <PlayerAvatar player={clubBestPlayerAvatar} className="w-10 h-10 shrink-0" />
                                <div className="min-w-0">
                                    <span className="text-[9px] font-black uppercase tracking-wider text-[var(--apex-gold)] block">
                                        Figura del Plantel
                                    </span>
                                    <span className="text-xs font-black text-white break-words leading-snug block">{record.userClubAwards.bestPlayer.name}</span>
                                    <span className="text-[10px] font-bold text-[var(--apex-gold)] tabular-nums">{record.userClubAwards.bestPlayer.rating} OVR</span>
                                </div>
                            </div>
                        )}

                        {record.userClubAwards && (
                            <>
                                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 flex items-center gap-2.5">
                                    <Users className="w-4 h-4 text-sky-400 shrink-0" />
                                    <div>
                                        <span className="text-[9px] font-bold uppercase text-slate-400 block">Socios</span>
                                        <span className="text-xs font-black text-white tabular-nums">
                                            {record.userClubAwards.endMembers.toLocaleString()}
                                        </span>
                                    </div>
                                </div>
                                <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 flex items-center gap-2.5">
                                    <Building2 className="w-4 h-4 text-amber-400 shrink-0" />
                                    <div>
                                        <span className="text-[9px] font-bold uppercase text-slate-400 block">Estadio</span>
                                        <span className="text-xs font-black text-white tabular-nums">
                                            {record.userClubAwards.endStadiumCapacity.toLocaleString()} · VIP {record.userClubAwards.endFacilityLevel}
                                        </span>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                )}
            </section>

            {/* PANEL 2: INDIVIDUAL WORLD AWARDS GALA (WITH FACES & CLUB CRESTS) */}
            {(record.ballonDorWinner || record.goldenBootWinner) && (
                <section className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {record.ballonDorWinner && ballonDorAvatar && (
                        <div className="apex-card p-4 rounded-2xl border border-amber-400/30 bg-gradient-to-br from-amber-500/10 via-[#0C111E] to-[#080C15] flex items-center gap-3.5">
                            <PlayerAvatar
                                player={ballonDorAvatar}
                                className="w-14 h-14 sm:w-16 sm:h-16 border-2 border-[var(--apex-gold)]/55 shrink-0"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[var(--apex-gold)]/15 border border-[var(--apex-gold)]/35 text-[var(--apex-gold)] text-[9px] font-black uppercase tracking-wider">
                                        <Star className="w-3 h-3 fill-current" />
                                        Balón de Oro {record.season}
                                    </span>
                                    <span className="text-xs font-black text-[var(--apex-gold)] tabular-nums">
                                        {record.ballonDorWinner.rating} OVR
                                    </span>
                                </div>
                                <h3 className="text-sm sm:text-base font-black text-white break-words leading-snug">
                                    {record.ballonDorWinner.name}
                                </h3>
                                <div className="flex items-center gap-1.5 text-xs text-slate-300">
                                    <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                                        <TeamLogo team={ballonDorClub || { name: record.ballonDorWinner.teamName }} className="w-full h-full object-contain" />
                                    </div>
                                    <span className="break-words leading-snug font-semibold">{record.ballonDorWinner.teamName}</span>
                                </div>
                            </div>
                        </div>
                    )}

                    {record.goldenBootWinner && goldenBootAvatar && (
                        <div className="apex-card p-4 rounded-2xl border border-emerald-400/30 bg-gradient-to-br from-emerald-500/10 via-[#0C111E] to-[#080C15] flex items-center gap-3.5">
                            <PlayerAvatar
                                player={goldenBootAvatar}
                                className="w-14 h-14 sm:w-16 sm:h-16 border-2 border-emerald-400/55 shrink-0"
                            />
                            <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 text-[9px] font-black uppercase tracking-wider">
                                        <Award className="w-3 h-3" />
                                        Bota de Oro {record.season}
                                    </span>
                                    <span className="text-xs font-black text-emerald-400 tabular-nums">
                                        {record.goldenBootWinner.goals} goles
                                    </span>
                                </div>
                                <h3 className="text-sm sm:text-base font-black text-white break-words leading-snug">
                                    {record.goldenBootWinner.name}
                                </h3>
                                <div className="flex items-center gap-1.5 text-xs text-slate-300">
                                    <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                                        <TeamLogo team={goldenBootClub || { name: record.goldenBootWinner.teamName }} className="w-full h-full object-contain" />
                                    </div>
                                    <span className="break-words leading-snug font-semibold">{record.goldenBootWinner.teamName}</span>
                                </div>
                            </div>
                        </div>
                    )}
                </section>
            )}

            {/* PANEL 3: HIERARCHICAL CHAMPIONS SHOWCASE (WITH TROPHIES & CLUB CRESTS) */}
            <section className="apex-card p-4 sm:p-5 rounded-2xl space-y-4">
                {/* 3A. International Trophies */}
                {internationalCups.length > 0 && (
                    <div className="space-y-2.5">
                        <h3 className="text-xs font-black uppercase tracking-wider text-[var(--apex-gold)] flex items-center gap-1.5">
                            <Globe className="w-3.5 h-3.5" />
                            <span>Campeones Internacionales y Continentales</span>
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                            {internationalCups.map((cup, idx) => {
                                const isUserWin = cup.winnerName.toLowerCase() === record.userTeamName.toLowerCase();
                                return (
                                    <div
                                        key={idx}
                                        className={`p-3 rounded-xl border flex items-center gap-3 ${
                                            isUserWin
                                                ? 'bg-[var(--apex-gold)]/10 border-[var(--apex-gold)]/45'
                                                : 'bg-white/[0.025] border-white/10'
                                        }`}
                                    >
                                        <TrophyImage competitionId={cup.cupName} name={cup.cupName} size="sm" />
                                        <div className="min-w-0 flex-1">
                                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 break-words leading-snug block">
                                                {cup.cupName}
                                            </span>
                                            <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                                                <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                                                    <TeamLogo team={cup.team || { name: cup.winnerName }} className="w-full h-full object-contain" />
                                                </div>
                                                <span className={`text-xs font-black break-words leading-snug ${isUserWin ? 'text-[var(--apex-gold)]' : 'text-white'}`}>
                                                    {cup.winnerName}
                                                </span>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* 3B. Domestic / User Country Honour Roll */}
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                        <Crown className="w-3.5 h-3.5 text-amber-400" />
                        <span>Tu Liga y Copas Nacionales</span>
                    </h3>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 flex items-center gap-3">
                            <TrophyImage competitionId={String(record.leagueId)} name={record.leagueName} size="sm" />
                            <div className="min-w-0 flex-1">
                                <span className="text-[10px] font-bold uppercase text-amber-400 break-words leading-snug block">
                                    {record.leagueName}
                                </span>
                                <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                                    <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                                        <TeamLogo team={leagueChampTeam || { name: record.leagueChampion }} className="w-full h-full object-contain" />
                                    </div>
                                    <span className="text-xs font-black text-white break-words leading-snug">{record.leagueChampion}</span>
                                </div>
                            </div>
                        </div>

                        {domesticCups.map((cup, idx) => {
                            const isUserWin = cup.winnerName.toLowerCase() === record.userTeamName.toLowerCase();
                            return (
                                <div
                                    key={idx}
                                    className={`p-3 rounded-xl border flex items-center gap-3 ${
                                        isUserWin ? 'bg-[var(--apex-gold)]/10 border-[var(--apex-gold)]/45' : 'bg-white/[0.025] border-white/10'
                                    }`}
                                >
                                    <TrophyImage competitionId={cup.cupName} name={cup.cupName} size="sm" />
                                    <div className="min-w-0 flex-1">
                                        <span className="text-[10px] font-bold uppercase text-slate-400 break-words leading-snug block">{cup.cupName}</span>
                                        <div className="flex items-center gap-1.5 mt-0.5 min-w-0">
                                            <div className="w-4 h-4 shrink-0 flex items-center justify-center">
                                                <TeamLogo team={cup.team || { name: cup.winnerName }} className="w-full h-full object-contain" />
                                            </div>
                                            <span className="text-xs font-black text-white break-words leading-snug">{cup.winnerName}</span>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Promoted & Relegated in User's League */}
                    {(record.promotedTeams.length > 0 || record.relegatedTeams.length > 0) && (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                            {record.promotedTeams.length > 0 && (
                                <div className="p-2.5 rounded-xl bg-emerald-500/5 border border-emerald-500/20 flex flex-wrap items-center gap-2">
                                    <span className="text-[10px] font-black uppercase text-emerald-400 flex items-center gap-1 shrink-0">
                                        <TrendingUp className="w-3 h-3" /> Ascensos:
                                    </span>
                                    {record.promotedTeams.map((name, i) => (
                                        <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/35 text-[11px] font-bold text-slate-200">
                                            <span className="w-3.5 h-3.5 inline-flex"><TeamLogo team={resolveClub(name) || { name }} className="w-full h-full object-contain" /></span>
                                            {name}
                                        </span>
                                    ))}
                                </div>
                            )}
                            {record.relegatedTeams.length > 0 && (
                                <div className="p-2.5 rounded-xl bg-rose-500/5 border border-rose-500/20 flex flex-wrap items-center gap-2">
                                    <span className="text-[10px] font-black uppercase text-rose-400 flex items-center gap-1 shrink-0">
                                        <TrendingDown className="w-3 h-3" /> Descensos:
                                    </span>
                                    {record.relegatedTeams.map((name, i) => (
                                        <span key={i} className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/35 text-[11px] font-bold text-slate-200">
                                            <span className="w-3.5 h-3.5 inline-flex"><TeamLogo team={resolveClub(name) || { name }} className="w-full h-full object-contain" /></span>
                                            {name}
                                        </span>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}
                </div>

                {/* 3C. Other Top Leagues Around the World */}
                {record.leagueChampions && record.leagueChampions.length > 0 && (
                    <div className="space-y-2.5 pt-2 border-t border-white/10">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300 flex items-center gap-1.5">
                                <Trophy className="w-3.5 h-3.5 text-sky-400" />
                                <span>Campeones de Ligas Mundiales</span>
                            </h3>
                            <div className="flex items-center gap-1 bg-white/5 p-0.5 rounded-lg">
                                {([
                                    { id: 'ALL', label: 'Todas' },
                                    { id: 'EUROPA', label: 'Europa' },
                                    { id: 'AMERICA', label: 'América' },
                                ] as const).map(f => (
                                    <button
                                        key={f.id}
                                        type="button"
                                        onClick={() => setLeagueRegionFilter(f.id)}
                                        className={`px-2.5 py-1 rounded-md text-[10px] font-black uppercase cursor-pointer transition-colors ${
                                            leagueRegionFilter === f.id
                                                ? 'bg-sky-400 text-slate-950'
                                                : 'text-slate-400 hover:text-white'
                                        }`}
                                    >
                                        {f.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                            {filteredWorldLeagues.map((lc, idx) => {
                                const champ = resolveClub(lc.champion);
                                return (
                                    <div
                                        key={lc.leagueId || idx}
                                        className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 flex items-center justify-between gap-2"
                                    >
                                        <div className="flex items-center gap-2 min-w-0">
                                            <div className="w-6 h-6 shrink-0 flex items-center justify-center">
                                                <TeamLogo team={champ || { name: lc.champion }} className="w-full h-full object-contain" />
                                            </div>
                                            <div className="min-w-0">
                                                <span className="text-[9px] font-bold uppercase text-slate-400 break-words leading-snug block">{lc.leagueName}</span>
                                                <span className="text-xs font-black text-white break-words leading-snug block">{lc.champion}</span>
                                            </div>
                                        </div>
                                        {lc.points !== undefined && (
                                            <span className="text-[10px] font-black text-[var(--apex-gold)] tabular-nums shrink-0">
                                                {lc.points} pts
                                            </span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}
            </section>

            {/* PANEL 4: WORLD TRANSFERS & RETIREMENTS */}
            {(topTransfers.length > 0 || (record.retiredLegends && record.retiredLegends.length > 0)) && (
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                    {topTransfers.length > 0 && (
                        <div className={`${record.retiredLegends?.length ? 'lg:col-span-7' : 'lg:col-span-12'} apex-card p-4 rounded-2xl space-y-2.5`}>
                            <h3 className="text-xs font-black uppercase tracking-wider text-emerald-400 flex items-center gap-1.5">
                                <ArrowRightLeft className="w-3.5 h-3.5" />
                                <span>Fichajes Récord de la Temporada</span>
                            </h3>
                            <div className="space-y-2">
                                {topTransfers.map((tr, idx) => {
                                    const pAvatar = resolveAwardPlayerAvatar({ name: tr.playerName }, gameState.allTeams);
                                    const fromClub = resolveClub(tr.fromTeam);
                                    const toClub = resolveClub(tr.toTeam);
                                    return (
                                        <div key={idx} className="p-2.5 rounded-xl bg-white/[0.025] border border-white/10 flex items-center justify-between gap-2">
                                            <div className="flex items-center gap-2.5 min-w-0">
                                                <PlayerAvatar player={pAvatar} className="w-9 h-9 shrink-0" />
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-1.5">
                                                        <span className="text-xs font-black text-white break-words leading-snug">{tr.playerName}</span>
                                                        <span className="text-[10px] font-black text-[var(--apex-gold)]">{tr.rating} OVR</span>
                                                    </div>
                                                    <div className="flex items-center gap-1 text-[10px] text-slate-400 break-words leading-snug mt-0.5">
                                                        <span className="w-3.5 h-3.5 inline-flex shrink-0"><TeamLogo team={fromClub || { name: tr.fromTeam }} className="w-full h-full object-contain" /></span>
                                                        <span className="break-words leading-snug">{tr.fromTeam}</span>
                                                        <ArrowRight className="w-2.5 h-2.5 shrink-0 text-slate-500" />
                                                        <span className="w-3.5 h-3.5 inline-flex shrink-0"><TeamLogo team={toClub || { name: tr.toTeam }} className="w-full h-full object-contain" /></span>
                                                        <span className="break-words leading-snug text-slate-200 font-semibold">{tr.toTeam}</span>
                                                    </div>
                                                </div>
                                            </div>
                                            <span className="text-xs font-black text-emerald-400 tabular-nums shrink-0">
                                                {formatCurrencyShort(tr.fee)}
                                            </span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {record.retiredLegends && record.retiredLegends.length > 0 && (
                        <div className={`${topTransfers.length > 0 ? 'lg:col-span-5' : 'lg:col-span-12'} apex-card p-4 rounded-2xl space-y-2.5`}>
                            <h3 className="text-xs font-black uppercase tracking-wider text-slate-300">
                                Retiros Destacados
                            </h3>
                            <div className="space-y-1.5">
                                {record.retiredLegends.slice(0, 5).map((leg, idx) => {
                                    const club = resolveClub(leg.teamName);
                                    return (
                                        <div key={idx} className="p-2 rounded-xl bg-white/[0.02] border border-white/5 flex items-center justify-between gap-2 text-xs">
                                            <div className="flex items-center gap-2 min-w-0">
                                                <div className="w-5 h-5 shrink-0 flex items-center justify-center">
                                                    <TeamLogo team={club || { name: leg.teamName }} className="w-full h-full object-contain" />
                                                </div>
                                                <div className="min-w-0">
                                                    <span className="font-bold text-white break-words leading-snug block">{leg.name}</span>
                                                    <span className="text-[10px] text-slate-400 break-words leading-snug block">{leg.teamName} · {leg.age} años</span>
                                                </div>
                                            </div>
                                            <span className="text-[10px] font-black text-amber-300 tabular-nums shrink-0">{leg.rating} OVR</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}
                </section>
            )}
        </div>
    );
};
