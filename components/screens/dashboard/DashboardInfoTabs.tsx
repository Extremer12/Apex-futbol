import React, { useMemo, useRef, useState } from 'react';
import { GameState, NewsItem, Player, Screen, Team } from '../../../types';
import { TeamLogo } from '../../../data/teams/helpers';
import { dedupeNewsFeed, normalizeNewsItem } from '../../../services/newsEngine';
import { getNewsCategoryTheme } from '../news/newsTheme';
import { AlertTriangle, ChevronDown, ChevronRight } from 'lucide-react';
import { playUiClick } from '../../../services/soundService';

export interface DashboardAlertItem {
    id: string;
    label: string;
    detail: string;
    tone: 'rose' | 'amber' | 'emerald';
    targetScreen: Screen;
}

interface DashboardInfoTabsProps {
    gameState: GameState;
    teamsById: Map<number, Team>;
    findAssociatedPlayer: (item: NewsItem) => Player | undefined;
    onOpenArticle: (item: NewsItem) => void;
    onNavigate: (screen: Screen) => void;
}

type InfoTabId = 'table' | 'news' | 'alerts';

export const DashboardInfoTabs: React.FC<DashboardInfoTabsProps> = React.memo(({
    gameState,
    onOpenArticle,
    onNavigate,
}) => {
    const [activeTab, setActiveTab] = useState<InfoTabId>('table');
    const lastPosRef = useRef<number | null>(null);

    const leagueId = gameState.team.leagueId;
    const table = gameState.leagueTables[leagueId] || [];

    const teamMap = useMemo(() => {
        const m = new Map<number, Team>();
        for (const t of gameState.allTeams) m.set(t.id, t);
        return m;
    }, [gameState.allTeams]);

    // 5 rows centered around user team (2 above, user, 2 below)
    const { visibleRows, posDelta } = useMemo(() => {
        const userIdx = table.findIndex(r => r.teamId === gameState.team.id);
        let delta = 0;
        if (userIdx >= 0) {
            const curPos = table[userIdx].position;
            if (lastPosRef.current !== null && lastPosRef.current !== curPos) {
                delta = lastPosRef.current - curPos; // positive = moved up
            }
            lastPosRef.current = curPos;
        }
        if (table.length <= 5 || userIdx < 0) {
            return { visibleRows: table.slice(0, 5), posDelta: delta };
        }
        const start = Math.max(0, Math.min(table.length - 5, userIdx - 2));
        return { visibleRows: table.slice(start, start + 5), posDelta: delta };
    }, [table, gameState.team.id]);

    // 3 clean single-line headlines
    const headlines = useMemo(
        () => dedupeNewsFeed(gameState.newsFeed.map(raw => normalizeNewsItem(raw, gameState.team)), 3),
        [gameState.newsFeed, gameState.team]
    );

    // Actionable club alerts
    const alerts: DashboardAlertItem[] = useMemo(() => {
        const list: DashboardAlertItem[] = [];
        const unhappy = gameState.team.squad.filter(p => p.requestedTransfer || p.morale === 'Enojado');
        if (unhappy.length > 0) {
            list.push({
                id: 'alert_unhappy',
                label: unhappy.length === 1 ? `${unhappy[0].name} pidió salir` : `${unhappy.length} jugadores en conflicto`,
                detail: 'Vestuario tenso · revisa minutos o venta',
                tone: 'rose',
                targetScreen: Screen.Squad,
            });
        }

        const ffpStatus = gameState.finances.ffp?.status;
        if (ffpStatus && ffpStatus !== 'compliant') {
            list.push({
                id: 'alert_ffp',
                label: ffpStatus === 'ultimatum' ? 'Ultimátum de Solvencia' : ffpStatus === 'embargo' ? 'Embargo de Fichajes FFP' : 'Advertencia Fair Play',
                detail: 'Revisa presupuesto y salarios',
                tone: ffpStatus === 'warning' ? 'amber' : 'rose',
                targetScreen: Screen.Finances,
            });
        }

        const expiring = gameState.team.squad.filter(p => (p.contractYears ?? 3) <= 1).length;
        if (expiring > 0) {
            list.push({
                id: 'alert_contracts',
                label: `${expiring} contrato${expiring > 1 ? 's' : ''} por vencer`,
                detail: 'Último año de vínculo en el plantel',
                tone: 'amber',
                targetScreen: Screen.Squad,
            });
        }

        const offersCount = gameState.incomingOffers?.length || 0;
        if (offersCount > 0) {
            list.push({
                id: 'alert_offers',
                label: `${offersCount} oferta${offersCount > 1 ? 's' : ''} recibida${offersCount > 1 ? 's' : ''}`,
                detail: 'Propuestas pendientes en Mercado',
                tone: 'emerald',
                targetScreen: Screen.Transfers,
            });
        }

        if ((gameState.stadium.constructionWeeksRemaining || 0) > 0) {
            list.push({
                id: 'alert_stadium_work',
                label: `Estadio en obra (${gameState.stadium.constructionWeeksRemaining} sem)`,
                detail: 'Ampliación de capacidad en curso',
                tone: 'emerald',
                targetScreen: Screen.Finances,
            });
        }

        return list.slice(0, 4);
    }, [gameState]);

    const effectiveTab: InfoTabId = activeTab === 'alerts' && alerts.length === 0 ? 'table' : activeTab;

    const tabs: Array<{ id: InfoTabId; label: string; count?: number }> = [
        { id: 'table', label: 'Tabla' },
        { id: 'news', label: 'Noticias' },
        ...(alerts.length > 0 ? [{ id: 'alerts' as const, label: 'Alertas', count: alerts.length }] : []),
    ];

    const selectTab = (id: InfoTabId) => {
        playUiClick();
        setActiveTab(id);
    };

    return (
        <details open className="apex-details-panel rounded-2xl bg-[#0D1322] border border-white/10 overflow-hidden lg:h-full flex flex-col">
            <summary className="list-none px-4 py-2.5 border-b border-white/5 flex items-center justify-between gap-2 cursor-pointer select-none lg:hidden">
                <span className="text-xs font-black uppercase tracking-wider text-slate-300">
                    Resumen del Club
                </span>
                <ChevronDown className="w-4 h-4 text-slate-400" />
            </summary>

            <div className="flex flex-col flex-1 min-h-0 h-[264px] lg:h-full">
                {/* Accessible Single-Row Tablist */}
                <div
                    role="tablist"
                    aria-label="Resumen de competición y club"
                    className={`grid border-b border-white/10 bg-black/25 shrink-0 ${
                        tabs.length === 3 ? 'grid-cols-3' : 'grid-cols-2'
                    }`}
                >
                    {tabs.map(t => {
                        const selected = effectiveTab === t.id;
                        return (
                            <button
                                key={t.id}
                                type="button"
                                role="tab"
                                id={`dash-tab-${t.id}`}
                                aria-selected={selected}
                                onClick={() => selectTab(t.id)}
                                className={`apex-tab-btn h-11 px-2 text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
                                    selected ? 'font-black text-white' : 'font-bold text-slate-400 hover:text-slate-200'
                                }`}
                            >
                                <span>{t.label}</span>
                                {t.count !== undefined && (
                                    <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-rose-500/20 text-rose-300 border border-rose-500/40 text-xs font-black flex items-center justify-center tabular-nums">
                                        {t.count}
                                    </span>
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* Fixed-Height Panel Body */}
                <div className="flex-1 min-h-0 flex flex-col">
                    {/* TAB 1: TABLE */}
                    <div
                        role="tabpanel"
                        aria-labelledby="dash-tab-table"
                        hidden={effectiveTab !== 'table'}
                        className="flex-1 min-h-0 flex flex-col justify-between"
                    >
                        {effectiveTab === 'table' && (
                            <div key="panel-table" className="apex-tab-panel-enter flex-1 flex flex-col justify-between">
                                <table className="w-full text-xs">
                                    <tbody className="divide-y divide-white/5">
                                        {visibleRows.map(row => {
                                            const team = teamMap.get(row.teamId);
                                            const isUser = row.teamId === gameState.team.id;
                                            const diff = row.goalsFor - row.goalsAgainst;
                                            return (
                                                <tr
                                                    key={row.teamId}
                                                    className={`transition-colors ${
                                                        isUser ? 'bg-[var(--apex-gold)]/12' : 'hover:bg-white/[0.02]'
                                                    }`}
                                                >
                                                    <td className="pl-3.5 pr-1 py-2 w-9 font-black text-slate-400 tabular-nums">
                                                        {row.position}
                                                    </td>
                                                    <td className="px-2 py-2">
                                                        <div className="flex items-center gap-2 min-w-0">
                                                            <div className="w-5 h-5 shrink-0">
                                                                <TeamLogo team={team} />
                                                            </div>
                                                            <span className={`truncate font-bold ${isUser ? 'text-[var(--apex-gold)]' : 'text-white'}`}>
                                                                {team?.shortName || team?.name}
                                                            </span>
                                                            {isUser && posDelta !== 0 && (
                                                                <span className={`text-xs font-black tabular-nums ${posDelta > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                                                                    {posDelta > 0 ? `+${posDelta}` : posDelta}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </td>
                                                    <td className="px-2 py-2 text-center text-slate-400 tabular-nums w-8">{row.played}</td>
                                                    <td className={`px-2 py-2 text-center font-semibold tabular-nums w-10 ${
                                                        diff > 0 ? 'text-emerald-400' : diff < 0 ? 'text-rose-400' : 'text-slate-400'
                                                    }`}>
                                                        {diff > 0 ? `+${diff}` : diff}
                                                    </td>
                                                    <td className="pl-2 pr-3.5 py-2 text-right font-black text-white tabular-nums w-11">
                                                        {row.points}
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>

                                <button
                                    type="button"
                                    onClick={() => onNavigate(Screen.League)}
                                    className="w-full h-10 px-4 border-t border-white/5 text-xs font-black uppercase tracking-wider text-slate-300 hover:text-[var(--apex-gold)] hover:bg-white/[0.02] transition-colors flex items-center justify-center gap-1 cursor-pointer shrink-0"
                                >
                                    <span>Ver todo</span>
                                    <ChevronRight className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        )}
                    </div>

                    {/* TAB 2: NEWS */}
                    <div
                        role="tabpanel"
                        aria-labelledby="dash-tab-news"
                        hidden={effectiveTab !== 'news'}
                        className="flex-1 min-h-0 flex flex-col justify-between"
                    >
                        {effectiveTab === 'news' && (
                            <div key="panel-news" className="apex-tab-panel-enter flex-1 flex flex-col justify-between">
                                {headlines.length === 0 ? (
                                    <div className="flex-1 flex items-center justify-center p-4 text-xs text-slate-400">
                                        Sin novedades editoriales todavía.
                                    </div>
                                ) : (
                                    <div className="divide-y divide-white/5 flex-1">
                                        {headlines.map(item => {
                                            const theme = getNewsCategoryTheme(item.type, item.matchMeta, item.badgeLabel);
                                            return (
                                                <button
                                                    key={item.id}
                                                    type="button"
                                                    onClick={() => {
                                                        playUiClick();
                                                        onOpenArticle(item);
                                                    }}
                                                    className="w-full text-left px-4 py-3.5 hover:bg-white/[0.03] transition-colors flex items-center gap-3 cursor-pointer group"
                                                >
                                                    <span className={`w-1 h-7 rounded-full shrink-0 ${theme.accentBarClass}`} />
                                                    <span className="flex-1 min-w-0 text-xs sm:text-sm font-bold text-white group-hover:text-[var(--apex-gold)] truncate transition-colors">
                                                        {item.headline}
                                                    </span>
                                                    <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-[var(--apex-gold)] shrink-0" />
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}

                                {headlines[0] && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            playUiClick();
                                            onOpenArticle(headlines[0]);
                                        }}
                                        className="w-full h-10 px-4 border-t border-white/5 text-xs font-black uppercase tracking-wider text-slate-300 hover:text-[var(--apex-gold)] hover:bg-white/[0.02] transition-colors flex items-center justify-center gap-1 cursor-pointer shrink-0"
                                    >
                                        <span>Abrir portal ({gameState.newsFeed.length})</span>
                                        <ChevronRight className="w-3.5 h-3.5" />
                                    </button>
                                )}
                            </div>
                        )}
                    </div>

                    {/* TAB 3: ALERTS */}
                    {alerts.length > 0 && (
                        <div
                            role="tabpanel"
                            aria-labelledby="dash-tab-alerts"
                            hidden={effectiveTab !== 'alerts'}
                            className="flex-1 min-h-0 flex flex-col justify-between"
                        >
                            {effectiveTab === 'alerts' && (
                                <div key="panel-alerts" className="apex-tab-panel-enter divide-y divide-white/5 flex-1">
                                    {alerts.map(al => {
                                        const barClass = al.tone === 'rose' ? 'bg-rose-500' : al.tone === 'amber' ? 'bg-amber-400' : 'bg-emerald-400';
                                        return (
                                            <button
                                                key={al.id}
                                                type="button"
                                                onClick={() => onNavigate(al.targetScreen)}
                                                className="w-full text-left px-4 py-3 hover:bg-white/[0.03] transition-colors flex items-center gap-3 cursor-pointer group"
                                            >
                                                <span className={`w-1 h-7 rounded-full shrink-0 ${barClass}`} />
                                                <AlertTriangle className={`w-4 h-4 shrink-0 ${
                                                    al.tone === 'rose' ? 'text-rose-400' : al.tone === 'amber' ? 'text-amber-400' : 'text-emerald-400'
                                                }`} />
                                                <div className="min-w-0 flex-1">
                                                    <span className="text-xs font-black text-white group-hover:text-[var(--apex-gold)] block truncate">
                                                        {al.label}
                                                    </span>
                                                    <span className="text-xs text-slate-400 block truncate">
                                                        {al.detail}
                                                    </span>
                                                </div>
                                                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            </div>
        </details>
    );
});
