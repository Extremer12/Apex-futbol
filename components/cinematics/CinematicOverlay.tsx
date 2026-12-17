import React, { useEffect, useId, useRef, useState } from 'react';
import { CinematicEvent } from '../../types';
import { Confetti } from '../ui/Confetti';
import { ArrowRight, Award, Crown, Shield, TrendingDown, TrendingUp } from 'lucide-react';
import { formatCurrency } from '../../utils';
import { TeamLogo, usePacksVersion } from '../../data/teams/helpers';
import { resourceManager } from '../../services/resources/ResourceManager';
import { TrophyImage } from '../screens/trophies/TrophyImage';
import { PlayerAvatar } from '../ui/PlayerAvatar';
import { StatCell } from '../screens/transfers/TransferUI';
import { playTrophyFanfare, playUiClick, stopTrophyFanfare } from '../../services/soundService';

interface CinematicOverlayProps {
    event: CinematicEvent;
    onContinue: () => void;
}

const resolveCompetitionLogos = (comp?: string, title?: string, compId?: string) => {
    const raw = `${compId || ''} ${comp || ''} ${title || ''}`.toLowerCase();

    if (raw.includes('recopa')) {
        const logo = resourceManager.competitionLogo('RECOPA_SUDAMERICANA', 'Recopa Sudamericana');
        return { id: 'RECOPA_SUDAMERICANA', primary: logo, fallback: logo, badge: 'CONMEBOL RECOPA', accent: '#EAB308' };
    }
    if (raw.includes('uefa_super_cup') || raw.includes('uefa super cup')) {
        const logo = resourceManager.competitionLogo('UEFA_SUPER_CUP', 'UEFA Super Cup');
        return { id: 'UEFA_SUPER_CUP', primary: logo, fallback: logo, badge: 'UEFA SUPER CUP', accent: '#38BDF8' };
    }
    if (raw.includes('trofeo_de_campeones') || raw.includes('trofeo de campeones')) {
        const logo = resourceManager.competitionLogo('TROFEO_DE_CAMPEONES', 'Trofeo de Campeones LPF');
        return { id: 'TROFEO_DE_CAMPEONES', primary: logo, fallback: logo, badge: 'TROFEO DE CAMPEONES LPF', accent: '#38BDF8' };
    }
    if (raw.includes('supercopa_internacional') || raw.includes('supercopa internacional')) {
        const logo = resourceManager.competitionLogo('SUPERCOPA_INTERNACIONAL', 'Supercopa Internacional');
        return { id: 'SUPERCOPA_INTERNACIONAL', primary: logo, fallback: logo, badge: 'SUPERCOPA INTERNACIONAL', accent: '#3B82F6' };
    }
    if (raw.includes('supercopa_argentina') || raw.includes('supercopa argentina')) {
        const logo = resourceManager.competitionLogo('SUPERCOPA_ARGENTINA', 'Supercopa Argentina');
        return { id: 'SUPERCOPA_ARGENTINA', primary: logo, fallback: logo, badge: 'SUPERCOPA ARGENTINA', accent: '#FACC15' };
    }
    if (raw.includes('community_shield') || raw.includes('community shield')) {
        const logo = resourceManager.competitionLogo('COMMUNITY_SHIELD', 'FA Community Shield');
        return { id: 'COMMUNITY_SHIELD', primary: logo, fallback: logo, badge: 'FA COMMUNITY SHIELD', accent: '#EF4444' };
    }
    if (raw.includes('supercopa_espana') || raw.includes('supercopa de españa')) {
        const logo = resourceManager.competitionLogo('SUPERCOPA_ESPANA', 'Supercopa de España');
        return { id: 'SUPERCOPA_ESPANA', primary: logo, fallback: logo, badge: 'SUPERCOPA DE ESPAÑA', accent: '#F59E0B' };
    }
    if (raw.includes('dfl_supercup') || raw.includes('dfl-supercup')) {
        const logo = resourceManager.competitionLogo('DFL_SUPERCUP', 'DFL-Supercup');
        return { id: 'DFL_SUPERCUP', primary: logo, fallback: logo, badge: 'DFL-SUPERCUP', accent: '#EF4444' };
    }
    if (raw.includes('supercoppa_italiana') || raw.includes('supercoppa italiana')) {
        const logo = resourceManager.competitionLogo('SUPERCOPPA_ITALIANA', 'Supercoppa Italiana');
        return { id: 'SUPERCOPPA_ITALIANA', primary: logo, fallback: logo, badge: 'SUPERCOPPA ITALIANA', accent: '#0284C7' };
    }
    if (raw.includes('trophee_des_champions') || raw.includes('trophée des champions')) {
        const logo = resourceManager.competitionLogo('TROPHEE_DES_CHAMPIONS', 'Trophée des Champions');
        return { id: 'TROPHEE_DES_CHAMPIONS', primary: logo, fallback: logo, badge: 'TROPHÉE DES CHAMPIONS', accent: '#3B82F6' };
    }
    if (raw.includes('coupe_de_france') || raw.includes('coupe de france')) {
        const logo = resourceManager.competitionLogo('COUPE_DE_FRANCE', 'Coupe de France');
        return { id: 'COUPE_DE_FRANCE', primary: logo, fallback: logo, badge: 'COUPE DE FRANCE', accent: '#1D4ED8' };
    }
    if (raw.includes('supercopa_do_brasil') || raw.includes('supercopa do brasil')) {
        const logo = resourceManager.competitionLogo('SUPERCOPA_DO_BRASIL', 'Supercopa do Brasil');
        return { id: 'SUPERCOPA_DO_BRASIL', primary: logo, fallback: logo, badge: 'SUPERCOPA DO BRASIL', accent: '#EAB308' };
    }
    if (raw.includes('copa_do_brasil') || raw.includes('copa do brasil')) {
        const logo = resourceManager.competitionLogo('COPA_DO_BRASIL', 'Copa do Brasil');
        return { id: 'COPA_DO_BRASIL', primary: logo, fallback: logo, badge: 'COPA DO BRASIL', accent: '#16A34A' };
    }
    if (raw.includes('superliga_colombia') || raw.includes('superliga de colombia')) {
        const logo = resourceManager.competitionLogo('SUPERLIGA_COLOMBIA', 'Superliga de Colombia');
        return { id: 'SUPERLIGA_COLOMBIA', primary: logo, fallback: logo, badge: 'SUPERLIGA DE COLOMBIA', accent: '#2563EB' };
    }
    if (raw.includes('copa_colombia') || raw.includes('copa colombia')) {
        const logo = resourceManager.competitionLogo('COPA_COLOMBIA', 'Copa Colombia');
        return { id: 'COPA_COLOMBIA', primary: logo, fallback: logo, badge: 'COPA COLOMBIA', accent: '#CA8A04' };
    }
    if (raw.includes('supercopa_chile') || raw.includes('supercopa de chile')) {
        const logo = resourceManager.competitionLogo('SUPERCOPA_CHILE', 'Supercopa de Chile');
        return { id: 'SUPERCOPA_CHILE', primary: logo, fallback: logo, badge: 'SUPERCOPA DE CHILE', accent: '#EF4444' };
    }
    if (raw.includes('copa_chile') || raw.includes('copa chile')) {
        const logo = resourceManager.competitionLogo('COPA_CHILE', 'Copa Chile');
        return { id: 'COPA_CHILE', primary: logo, fallback: logo, badge: 'COPA CHILE', accent: '#DC2626' };
    }
    if (raw.includes('supertaca_portugal') || raw.includes('supertaça de portugal')) {
        const logo = resourceManager.competitionLogo('SUPERTACA_PORTUGAL', 'Supertaça de Portugal');
        return { id: 'SUPERTACA_PORTUGAL', primary: logo, fallback: logo, badge: 'SUPERTAÇA DE PORTUGAL', accent: '#15803D' };
    }
    if (raw.includes('taca_de_portugal') || raw.includes('taça de portugal')) {
        const logo = resourceManager.competitionLogo('TACA_DE_PORTUGAL', 'Taça de Portugal');
        return { id: 'TACA_DE_PORTUGAL', primary: logo, fallback: logo, badge: 'TAÇA DE PORTUGAL', accent: '#16A34A' };
    }
    if (raw.includes('johan_cruyff_shield') || raw.includes('johan cruyff shield')) {
        const logo = resourceManager.competitionLogo('JOHAN_CRUYFF_SHIELD', 'Johan Cruyff Shield');
        return { id: 'JOHAN_CRUYFF_SHIELD', primary: logo, fallback: logo, badge: 'JOHAN CRUYFF SHIELD', accent: '#F97316' };
    }
    if (raw.includes('knvb_beker') || raw.includes('knvb beker')) {
        const logo = resourceManager.competitionLogo('KNVB_BEKER', 'KNVB Beker');
        return { id: 'KNVB_BEKER', primary: logo, fallback: logo, badge: 'KNVB BEKER', accent: '#EA580C' };
    }
    if (raw.includes('supercopa_paraguay') || raw.includes('supercopa paraguay')) {
        const logo = resourceManager.competitionLogo('SUPERCOPA_PARAGUAY', 'Supercopa Paraguay');
        return { id: 'SUPERCOPA_PARAGUAY', primary: logo, fallback: logo, badge: 'SUPERCOPA PARAGUAY', accent: '#991B1B' };
    }
    if (raw.includes('copa_paraguay') || raw.includes('copa paraguay')) {
        const logo = resourceManager.competitionLogo('COPA_PARAGUAY', 'Copa Paraguay');
        return { id: 'COPA_PARAGUAY', primary: logo, fallback: logo, badge: 'COPA PARAGUAY', accent: '#DC2626' };
    }
    if (raw.includes('supercopa_uruguay') || raw.includes('supercopa uruguaya')) {
        const logo = resourceManager.competitionLogo('SUPERCOPA_URUGUAY', 'Supercopa Uruguaya');
        return { id: 'SUPERCOPA_URUGUAY', primary: logo, fallback: logo, badge: 'SUPERCOPA URUGUAYA', accent: '#0369A1' };
    }
    if (raw.includes('copa_uruguay') || raw.includes('copa auf uruguay')) {
        const logo = resourceManager.competitionLogo('COPA_URUGUAY', 'Copa AUF Uruguay');
        return { id: 'COPA_URUGUAY', primary: logo, fallback: logo, badge: 'COPA AUF URUGUAY', accent: '#0284C7' };
    }
    if (raw.includes('supercopa_ecuador') || raw.includes('supercopa ecuador')) {
        const logo = resourceManager.competitionLogo('SUPERCOPA_ECUADOR', 'Supercopa Ecuador');
        return { id: 'SUPERCOPA_ECUADOR', primary: logo, fallback: logo, badge: 'SUPERCOPA ECUADOR', accent: '#EAB308' };
    }
    if (raw.includes('copa_ecuador') || raw.includes('copa ecuador')) {
        const logo = resourceManager.competitionLogo('COPA_ECUADOR', 'Copa Ecuador');
        return { id: 'COPA_ECUADOR', primary: logo, fallback: logo, badge: 'COPA ECUADOR', accent: '#CA8A04' };
    }
    if (raw.includes('us_open_cup') || raw.includes('u.s. open cup')) {
        const logo = resourceManager.competitionLogo('US_OPEN_CUP', 'U.S. Open Cup');
        return { id: 'US_OPEN_CUP', primary: logo, fallback: logo, badge: 'U.S. OPEN CUP', accent: '#1D4ED8' };
    }
    if (raw.includes('mls_cup_playoffs') || raw.includes('mls cup')) {
        const logo = resourceManager.competitionLogo('MLS_CUP_PLAYOFFS', 'MLS Cup Playoffs');
        return { id: 'MLS_CUP_PLAYOFFS', primary: logo, fallback: logo, badge: 'MLS CUP', accent: '#38BDF8' };
    }
    if (raw.includes('liguilla_liga_mx') || raw.includes('liguilla liga mx')) {
        const logo = resourceManager.competitionLogo('LIGUILLA_LIGA_MX', 'Liguilla Liga MX');
        return { id: 'LIGUILLA_LIGA_MX', primary: logo, fallback: logo, badge: 'LIGUILLA LIGA MX', accent: '#059669' };
    }
    if (raw.includes('campeon_de_campeones') || raw.includes('campeón de campeones')) {
        const logo = resourceManager.competitionLogo('CAMPEON_DE_CAMPEONES', 'Campeón de Campeones');
        return { id: 'CAMPEON_DE_CAMPEONES', primary: logo, fallback: logo, badge: 'CAMPEÓN DE CAMPEONES', accent: '#10B981' };
    }
    if (raw.includes('championship_playoffs') || raw.includes('playoffs championship')) {
        const logo = resourceManager.competitionLogo('CHAMPIONSHIP_PLAYOFFS', 'Playoffs Championship');
        return { id: 'CHAMPIONSHIP_PLAYOFFS', primary: logo, fallback: logo, badge: 'PLAYOFFS CHAMPIONSHIP', accent: '#3B82F6' };
    }
    if (raw.includes('segunda_esp_playoffs') || raw.includes('playoffs segunda')) {
        const logo = resourceManager.competitionLogo('SEGUNDA_ESP_PLAYOFFS', 'Playoffs Segunda División');
        return { id: 'SEGUNDA_ESP_PLAYOFFS', primary: logo, fallback: logo, badge: 'PLAYOFFS SEGUNDA DIVISIÓN', accent: '#F59E0B' };
    }
    if (raw.includes('serie_b_ita_playoffs') || raw.includes('playoffs serie b')) {
        const logo = resourceManager.competitionLogo('SERIE_B_ITA_PLAYOFFS', 'Playoffs Serie B');
        return { id: 'SERIE_B_ITA_PLAYOFFS', primary: logo, fallback: logo, badge: 'PLAYOFFS SERIE B', accent: '#10B981' };
    }
    if (raw.includes('bundesliga_relegation_playoff') || raw.includes('promoción bundesliga')) {
        const logo = resourceManager.competitionLogo('BUNDESLIGA_RELEGATION_PLAYOFF', 'Promoción Bundesliga');
        return { id: 'BUNDESLIGA_RELEGATION_PLAYOFF', primary: logo, fallback: logo, badge: 'PROMOCIÓN BUNDESLIGA', accent: '#EF4444' };
    }
    if (raw.includes('eredivisie_relegation_playoff') || raw.includes('promoción eredivisie')) {
        const logo = resourceManager.competitionLogo('EREDIVISIE_RELEGATION_PLAYOFF', 'Promoción Eredivisie');
        return { id: 'EREDIVISIE_RELEGATION_PLAYOFF', primary: logo, fallback: logo, badge: 'PROMOCIÓN EREDIVISIE', accent: '#F97316' };
    }
    if (raw.includes('primeira_liga_relegation_playoff') || raw.includes('promoción primeira')) {
        const logo = resourceManager.competitionLogo('PRIMEIRA_LIGA_RELEGATION_PLAYOFF', 'Promoción Primeira Liga');
        return { id: 'PRIMEIRA_LIGA_RELEGATION_PLAYOFF', primary: logo, fallback: logo, badge: 'PROMOCIÓN PRIMEIRA LIGA', accent: '#10B981' };
    }
    if (raw.includes('uruguay_playoffs') || raw.includes('playoffs segunda división uruguay')) {
        const logo = resourceManager.competitionLogo('URUGUAY_PLAYOFFS', 'Playoffs Segunda División Uruguay');
        return { id: 'URUGUAY_PLAYOFFS', primary: logo, fallback: logo, badge: 'PLAYOFFS 2ª DIVISIÓN URUGUAY', accent: '#38BDF8' };
    }
    if (raw.includes('club_world') || raw.includes('club world') || raw.includes('mundial de clubes') || raw.includes('mundial_de_clubes')) {
        const logo = resourceManager.competitionLogo('CLUB_WORLD_CUP', 'Mundial de Clubes FIFA');
        return { id: 'CLUB_WORLD_CUP', primary: logo, fallback: logo, badge: 'MUNDIAL DE CLUBES FIFA', accent: '#F59E0B' };
    }
    if (raw.includes('libertadores')) {
        const logo = resourceManager.competitionLogo('COPA_LIBERTADORES', 'Copa Libertadores');
        return { id: 'COPA_LIBERTADORES', primary: logo, fallback: logo, badge: 'CONMEBOL LIBERTADORES', accent: '#C8A84E' };
    }
    if (raw.includes('sudamericana')) {
        const logo = resourceManager.competitionLogo('COPA_SUDAMERICANA', 'Copa Sudamericana');
        return { id: 'COPA_SUDAMERICANA', primary: logo, fallback: logo, badge: 'CONMEBOL SUDAMERICANA', accent: '#D97706' };
    }
    if (raw.includes('champions')) {
        const logo = resourceManager.competitionLogo('CHAMPIONS_LEAGUE', 'Champions League');
        return { id: 'CHAMPIONS_LEAGUE', primary: logo, fallback: logo, badge: 'UEFA CHAMPIONS LEAGUE', accent: '#6366F1' };
    }
    if (raw.includes('europa league') || raw.includes('europa_league')) {
        const logo = resourceManager.competitionLogo('EUROPA_LEAGUE', 'UEFA Europa League');
        return { id: 'EUROPA_LEAGUE', primary: logo, fallback: logo, badge: 'UEFA EUROPA LEAGUE', accent: '#F97316' };
    }
    if (raw.includes('intercontinental')) {
        const logo = resourceManager.competitionLogo('COPA_INTERCONTINENTAL', 'Copa Intercontinental');
        return { id: 'COPA_INTERCONTINENTAL', primary: logo, fallback: logo, badge: 'FIFA INTERCONTINENTAL', accent: '#10B981' };
    }
    if (raw.includes('apertura') || raw.includes('clausura') || raw.includes('liga profesional') || raw.includes('liga_argentina')) {
        const logo = resourceManager.competitionLogo('LIGA_ARGENTINA', 'Liga Argentina');
        return { id: 'LIGA_ARGENTINA', primary: logo, fallback: logo, badge: 'LIGA PROFESIONAL DE FÚTBOL', accent: '#0EA5E9' };
    }
    if (raw.includes('nacional') || raw.includes('reducido') || raw.includes('ascenso')) {
        const logo = resourceManager.competitionLogo('PRIMERA_NACIONAL', 'Primera Nacional');
        return { id: 'PRIMERA_NACIONAL', primary: logo, fallback: logo, badge: 'PRIMERA NACIONAL', accent: '#06B6D4' };
    }
    if (raw.includes('copa argentina') || raw.includes('copa_argentina')) {
        const logo = resourceManager.competitionLogo('COPA_ARGENTINA', 'Copa Argentina');
        return { id: 'COPA_ARGENTINA', primary: logo, fallback: logo, badge: 'COPA ARGENTINA', accent: '#0284C7' };
    }
    if (raw.includes('premier')) {
        const logo = resourceManager.leagueLogo('PREMIER_LEAGUE', 'Premier League');
        return { id: 'PREMIER_LEAGUE', primary: logo, fallback: logo, badge: 'PREMIER LEAGUE', accent: '#A855F7' };
    }
    if (raw.includes('laliga') || raw.includes('la liga') || raw.includes('la_liga')) {
        const logo = resourceManager.leagueLogo('LA_LIGA', 'LaLiga EA Sports');
        return { id: 'LA_LIGA', primary: logo, fallback: logo, badge: 'LALIGA EA SPORTS', accent: '#F97316' };
    }
    if (raw.includes('serie a') || raw.includes('serie_a')) {
        const logo = resourceManager.leagueLogo('SERIE_A', 'Serie A');
        return { id: 'SERIE_A', primary: logo, fallback: logo, badge: 'SERIE A', accent: '#10B981' };
    }
    if (raw.includes('bundesliga')) {
        const logo = resourceManager.leagueLogo('BUNDESLIGA', 'Bundesliga');
        return { id: 'BUNDESLIGA', primary: logo, fallback: logo, badge: 'BUNDESLIGA', accent: '#EF4444' };
    }
    if (raw.includes('ligue 1') || raw.includes('ligue_1')) {
        const logo = resourceManager.leagueLogo('LIGUE_1', 'Ligue 1');
        return { id: 'LIGUE_1', primary: logo, fallback: logo, badge: 'LIGUE 1', accent: '#3B82F6' };
    }
    if (raw.includes('brasileir')) {
        const logo = resourceManager.leagueLogo('BRASILEIRAO', 'Brasileirão');
        return { id: 'BRASILEIRAO', primary: logo, fallback: logo, badge: 'BRASILEIRÃO SÉRIE A', accent: '#10B981' };
    }
    if (raw.includes('portugal') || raw.includes('primeira')) {
        const logo = resourceManager.leagueLogo('PRIMEIRA_LIGA', 'Liga Portugal Betclic');
        return { id: 'PRIMEIRA_LIGA', primary: logo, fallback: logo, badge: 'LIGA PORTUGAL', accent: '#10B981' };
    }
    if (raw.includes('eredivisie')) {
        const logo = resourceManager.leagueLogo('EREDIVISIE', 'Eredivisie');
        return { id: 'EREDIVISIE', primary: logo, fallback: logo, badge: 'EREDIVISIE', accent: '#F97316' };
    }
    if (raw.includes('uruguay')) {
        const logo = resourceManager.leagueLogo('LIGA_URUGUAYA', 'Liga AUF Uruguaya');
        return { id: 'LIGA_URUGUAYA', primary: logo, fallback: logo, badge: 'LIGA AUF URUGUAYA', accent: '#0EA5E9' };
    }
    if (raw.includes('ecuador') || raw.includes('ligapro')) {
        const logo = resourceManager.leagueLogo('LIGA_ECUADOR', 'LigaPro Serie A');
        return { id: 'LIGA_ECUADOR', primary: logo, fallback: logo, badge: 'LIGAPRO SERIE A', accent: '#EAB308' };
    }
    if (raw.includes('mls') || raw.includes('major league')) {
        const logo = resourceManager.leagueLogo('MLS', 'Major League Soccer');
        return { id: 'MLS', primary: logo, fallback: logo, badge: 'MLS', accent: '#3B82F6' };
    }

    const cleanBadge = title ? title.replace(/[🏆⭐🌍★¡!]/g, '').trim() : 'COMPETICIÓN OFICIAL';
    const fallbackId = compId || comp || cleanBadge;
    const fallbackLogo = fallbackId ? resourceManager.competitionLogo(fallbackId, cleanBadge) : '';
    return {
        id: fallbackId,
        primary: fallbackLogo,
        fallback: fallbackLogo,
        badge: cleanBadge,
        accent: '#C8A84E'
    };
};

export const CinematicOverlay: React.FC<CinematicOverlayProps> = ({ event, onContinue }) => {
    usePacksVersion();
    const dialogRef = useRef<HTMLDialogElement>(null);
    const titleId = useId();
    const onContinueRef = useRef(onContinue);
    onContinueRef.current = onContinue;
    const closedRef = useRef(false);

    const [visible, setVisible] = useState(false);
    const [compLogoSrc, setCompLogoSrc] = useState<string>('');

    useEffect(() => {
        closedRef.current = false;
        setVisible(false);
        setCompLogoSrc('');
        const dialog = dialogRef.current;
        if (dialog && !dialog.open) {
            dialog.showModal();
        }
        const t = setTimeout(() => setVisible(true), 60);

        if (event.type === 'LEAGUE_WIN' || event.type === 'CUP_WIN' || event.type === 'PROMOTION') {
            playTrophyFanfare();
        }

        return () => {
            clearTimeout(t);
            stopTrophyFanfare();
        };
    }, [event.id, event.type]);

    useEffect(() => {
        const dialog = dialogRef.current;
        if (!dialog) return;

        const handleNativeClose = () => {
            if (!closedRef.current) {
                closedRef.current = true;
                onContinueRef.current();
            }
        };

        dialog.addEventListener('close', handleNativeClose);
        return () => dialog.removeEventListener('close', handleNativeClose);
    }, []);

    const handleContinue = () => {
        if (closedRef.current) return;
        stopTrophyFanfare();
        playUiClick();
        closedRef.current = true;
        if (dialogRef.current?.open) {
            dialogRef.current.close();
        }
        onContinueRef.current();
    };

    const cleanTitle = (event.title || '').replace(/[🏆⭐🌍★]/g, '').trim();
    const cleanSubtitle = (event.subtitle || '').replace(/[🏆⭐🌍★]/g, '').trim();

    const metaCompId = typeof event.metadata?.competitionId === 'string' ? event.metadata.competitionId : undefined;
    const compInfo = resolveCompetitionLogos(
        typeof event.metadata?.competition === 'string' ? event.metadata.competition : undefined,
        cleanTitle,
        metaCompId
    );
    const accentColor = (typeof event.metadata?.accentColor === 'string' && event.metadata.accentColor) || compInfo.accent || '#C8A84E';

    const renderChampionCeremony = (isPromotionTitle = false) => {
        const team = event.metadata?.team;
        const compName = (typeof event.metadata?.competition === 'string' && event.metadata.competition) || cleanTitle;
        const stats = event.metadata?.stats;
        const seasonLabel = typeof event.metadata?.season === 'number' ? `Temporada ${event.metadata.season}` : 'Edición Oficial';
        const presidentName = typeof event.metadata?.presidentName === 'string' ? event.metadata.presidentName : undefined;
        const points = typeof event.metadata?.points === 'number' ? event.metadata.points : undefined;
        const logoToRender = compLogoSrc || compInfo.primary;
        const winRate = stats && stats.played > 0 ? Math.round((stats.won / stats.played) * 100) : null;

        const headlineText = event.type === 'LEAGUE_WIN'
            ? '¡CAMPEÓN DE LIGA!'
            : isPromotionTitle
                ? cleanTitle
                : '¡CAMPEONES!';

        const ceremonyTag = event.type === 'LEAGUE_WIN'
            ? 'Título de Liga Oficial'
            : isPromotionTitle
                ? 'Ascenso y Título Oficial'
                : 'Campeón Oficial de Copa';

        return (
            <div className="flex flex-col items-center justify-center relative z-10 w-full max-w-2xl mx-auto px-3 sm:px-5 text-center">
                {/* Ambient Golden / Accent Spotlight */}
                <div
                    className="absolute -top-20 w-[340px] h-[340px] sm:w-[460px] sm:h-[460px] rounded-full blur-3xl opacity-25 pointer-events-none"
                    style={{ background: `radial-gradient(circle, ${accentColor} 0%, rgba(200, 168, 78, 0.25) 45%, transparent 72%)` }}
                />

                {/* Ceremony Top Pill */}
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-[var(--apex-gold)]/40 bg-[#101624]/90 shadow-lg mb-5">
                    {logoToRender ? (
                        <img
                            src={logoToRender}
                            alt={compName}
                            className="w-4 h-4 object-contain shrink-0"
                            onError={() => {
                                if (compInfo.fallback && compLogoSrc !== compInfo.fallback) {
                                    setCompLogoSrc(compInfo.fallback);
                                }
                            }}
                        />
                    ) : (
                        <Crown className="w-3.5 h-3.5 text-[var(--apex-gold)] shrink-0" />
                    )}
                    <span className="text-[10px] sm:text-[11px] font-black uppercase tracking-[0.22em] text-[var(--apex-gold)]">
                        {seasonLabel} · {ceremonyTag}
                    </span>
                </div>

                {/* Dual Showcase: Club Crest + Official Trophy Pedestal */}
                <div className="apex-trophy-spring flex items-end justify-center gap-5 sm:gap-8 mb-5">
                    {team && (
                        <div className="flex flex-col items-center gap-2">
                            <div
                                className="w-24 h-24 sm:w-28 sm:h-28 rounded-2xl p-3.5 bg-[#101624] border border-white/15 flex items-center justify-center shadow-2xl relative overflow-hidden"
                                style={{ boxShadow: `0 12px 35px -8px ${accentColor}45` }}
                            >
                                <div
                                    className="absolute top-0 inset-x-0 h-0.5"
                                    style={{ background: `linear-gradient(90deg, transparent, ${accentColor}, transparent)` }}
                                />
                                <TeamLogo team={team} className="w-full h-full object-contain drop-shadow-[0_6px_16px_rgba(0,0,0,0.75)]" />
                            </div>
                            <span className="text-[10px] font-black uppercase tracking-widest text-slate-400 max-w-[120px] truncate">
                                {team.shortName || team.name}
                            </span>
                        </div>
                    )}

                    <div className="flex flex-col items-center">
                        <div
                            className="px-4 pt-3 pb-2 rounded-2xl bg-[#101624]/90 border border-[var(--apex-gold)]/35 shadow-2xl relative"
                            style={{ boxShadow: '0 16px 40px -10px rgba(200, 168, 78, 0.35)' }}
                        >
                            <TrophyImage
                                competitionId={compInfo.id || compName}
                                name={compName}
                                size="xl"
                                showPedestal={true}
                            />
                        </div>
                    </div>
                </div>

                {/* Editorial Championship Headline */}
                <h1
                    id={titleId}
                    className="text-3xl sm:text-5xl md:text-6xl font-black uppercase tracking-tight leading-none text-gold-gradient drop-shadow-[0_6px_24px_rgba(0,0,0,0.85)]"
                >
                    {headlineText}
                </h1>

                <p className="text-base sm:text-xl font-black text-white uppercase tracking-wider mt-2.5">
                    {compName}
                </p>

                <p className="text-xs sm:text-sm text-slate-300 mt-1.5 font-medium max-w-lg leading-relaxed">
                    {cleanSubtitle}
                </p>

                {/* Campaign Telemetry Grid */}
                {stats && (
                    <div className="w-full mt-5 apex-card p-3.5 sm:p-4 border-[var(--apex-gold)]/25 shadow-2xl text-left">
                        <div className="flex items-center justify-between gap-2 pb-2.5 mb-3 border-b border-white/10">
                            <span className="text-[10px] font-black uppercase tracking-widest text-[var(--apex-gold)] flex items-center gap-1.5">
                                <Award className="w-3.5 h-3.5" />
                                Campaña del Campeón
                            </span>
                            {winRate !== null && (
                                <span className="text-[10px] font-bold text-emerald-400 tabular-nums">
                                    {winRate}% victorias
                                </span>
                            )}
                        </div>
                        <div className={`grid gap-2 ${points !== undefined ? 'grid-cols-2 sm:grid-cols-5' : 'grid-cols-2 sm:grid-cols-4'}`}>
                            {points !== undefined && (
                                <StatCell label="Puntos" value={<span className="tabular-nums">{points}</span>} accent="text-[var(--apex-gold)]" />
                            )}
                            <StatCell label="Partidos" value={<span className="tabular-nums">{stats.played}</span>} />
                            <StatCell label="Victorias" value={<span className="tabular-nums">{stats.won}</span>} accent="text-emerald-400" />
                            <StatCell label="Goles Favor" value={<span className="tabular-nums">{stats.goalsFor}</span>} />
                            <StatCell
                                label="Dif. de Gol"
                                value={<span className="tabular-nums">{stats.goalDifference > 0 ? `+${stats.goalDifference}` : stats.goalDifference}</span>}
                                accent={stats.goalDifference >= 0 ? 'text-amber-300' : 'text-rose-400'}
                            />
                        </div>
                    </div>
                )}

                {/* Presidential Attribution */}
                {presidentName && (
                    <div className="mt-3.5 inline-flex items-center gap-2 px-3 py-1 rounded-lg bg-white/[0.03] border border-white/10 text-[11px] text-slate-400">
                        <Shield className="w-3.5 h-3.5 text-[var(--apex-gold)]" />
                        <span>Presidencia: <strong className="text-white font-bold">{presidentName}</strong></span>
                    </div>
                )}

                <Confetti count={72} palette="gold" />
            </div>
        );
    };

    const renderContent = () => {
        switch (event.type) {
            case 'CUP_KICKOFF': {
                const logoToRender = compLogoSrc || compInfo.primary;

                return (
                    <div className="flex flex-col items-center justify-center relative z-10 w-full max-w-2xl mx-auto px-4 text-center">
                        <div
                            className="absolute -top-12 w-72 h-72 sm:w-96 sm:h-96 rounded-full blur-3xl opacity-30 pointer-events-none"
                            style={{ background: `radial-gradient(circle, ${accentColor} 0%, transparent 70%)` }}
                        />

                        <div
                            className={`relative w-28 h-28 sm:w-36 sm:h-36 mb-6 flex items-center justify-center transition-all duration-700 ${
                                visible ? 'scale-100 opacity-100 translate-y-0' : 'scale-75 opacity-0 translate-y-6'
                            }`}
                        >
                            {logoToRender ? (
                                <img
                                    src={logoToRender}
                                    alt={compInfo.badge}
                                    className="w-full h-full object-contain filter drop-shadow-[0_12px_28px_rgba(0,0,0,0.85)]"
                                    onError={() => {
                                        if (compInfo.fallback && compLogoSrc !== compInfo.fallback) {
                                            setCompLogoSrc(compInfo.fallback);
                                        }
                                    }}
                                />
                            ) : (
                                <TrophyImage competitionId={compInfo.id} name={compInfo.badge} size="xl" showPedestal={true} />
                            )}
                        </div>

                        <div
                            className={`inline-flex items-center gap-2 px-3 py-1 rounded-full text-[10px] sm:text-xs font-black uppercase tracking-[0.25em] border transition-all duration-700 delay-150 mb-3 ${
                                visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'
                            }`}
                            style={{ borderColor: `${accentColor}50`, color: accentColor, background: `${accentColor}15` }}
                        >
                            {compInfo.badge}
                        </div>

                        <h1
                            id={titleId}
                            className={`text-3xl sm:text-4xl md:text-5xl font-black text-white uppercase tracking-tight text-center drop-shadow-[0_4px_16px_rgba(0,0,0,0.9)] transition-all duration-700 delay-200 ${
                                visible ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
                            }`}
                        >
                            {cleanTitle}
                        </h1>

                        <div
                            className={`h-0.5 my-3 transition-all duration-700 delay-300 rounded-full ${
                                visible ? 'w-48 opacity-100' : 'w-0 opacity-0'
                            }`}
                            style={{ background: `linear-gradient(to right, transparent, ${accentColor}, transparent)` }}
                        />

                        <p
                            className={`text-sm sm:text-base md:text-lg font-semibold text-center max-w-lg transition-all duration-700 delay-400 text-slate-300 ${
                                visible ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
                            }`}
                        >
                            {cleanSubtitle}
                        </p>
                    </div>
                );
            }
            case 'GROUP_DRAW': {
                const groups = (event.metadata?.groups as any[]) || [];
                const swissOpponents = (event.metadata?.swissOpponents as any[]) || [];
                const logoToRender = compLogoSrc || compInfo.primary;

                return (
                    <div className="flex flex-col items-center justify-center relative z-10 w-full max-w-3xl mx-auto px-4">
                        <div
                            className="absolute -top-10 w-56 h-56 sm:w-72 sm:h-72 rounded-full blur-3xl opacity-25 pointer-events-none"
                            style={{ background: `radial-gradient(circle, ${accentColor} 0%, transparent 70%)` }}
                        />

                        <div
                            className={`relative w-16 h-16 sm:w-20 sm:h-20 mb-2 flex items-center justify-center transition-all duration-700 ${
                                visible ? 'scale-100 opacity-100 translate-y-0' : 'scale-75 opacity-0 translate-y-4'
                            }`}
                        >
                            {logoToRender ? (
                                <img
                                    src={logoToRender}
                                    alt={cleanTitle}
                                    className="w-full h-full object-contain filter drop-shadow-[0_8px_20px_rgba(0,0,0,0.85)]"
                                    onError={() => {
                                        if (compInfo.fallback && compLogoSrc !== compInfo.fallback) {
                                            setCompLogoSrc(compInfo.fallback);
                                        }
                                    }}
                                />
                            ) : (
                                <TrophyImage competitionId={compInfo.id} name={cleanTitle} size="md" />
                            )}
                        </div>

                        <div
                            className={`text-center mb-3 transition-all duration-700 delay-150 ${
                                visible ? 'translate-y-0 opacity-100' : 'translate-y-4 opacity-0'
                            }`}
                        >
                            <h1 id={titleId} className="text-2xl sm:text-3xl md:text-4xl font-black uppercase tracking-tight text-white leading-none">
                                {cleanTitle}
                            </h1>
                            <div className="flex items-center justify-center gap-2.5 mt-1.5">
                                <div className="h-px w-6 sm:w-10 rounded-full" style={{ background: `linear-gradient(to right, transparent, ${accentColor})` }} />
                                <p className="text-[10px] sm:text-xs font-black uppercase tracking-[0.25em]" style={{ color: accentColor }}>
                                    {cleanSubtitle || 'Sorteo de Fase de Grupos'}
                                </p>
                                <div className="h-px w-6 sm:w-10 rounded-full" style={{ background: `linear-gradient(to left, transparent, ${accentColor})` }} />
                            </div>
                        </div>

                        <div
                            className={`w-full transition-all duration-700 delay-300 ${
                                visible ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0'
                            }`}
                        >
                            {groups.length > 0 ? (
                                <div className={groups.length === 1 ? 'flex justify-center w-full' : 'grid grid-cols-1 md:grid-cols-2 gap-4 w-full max-w-3xl mx-auto'}>
                                    {groups.map((group: any, idx: number) => (
                                        <div
                                            key={idx}
                                            className="w-full max-w-md apex-card p-4 shadow-2xl relative overflow-hidden"
                                            style={{ borderColor: `${accentColor}35` }}
                                        >
                                            <div className="absolute top-0 inset-x-0 h-0.5" style={{ background: `linear-gradient(90deg, transparent, ${accentColor}, transparent)` }} />
                                            <div className="flex items-center justify-between mb-2.5 pb-2 border-b border-white/10">
                                                <h3 className="text-base sm:text-lg font-black text-white uppercase tracking-wider flex items-center gap-2">
                                                    <span className="w-1.5 h-5 rounded-full" style={{ backgroundColor: accentColor }} />
                                                    {group.name}
                                                </h3>
                                                <span className="text-[10px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-slate-300">
                                                    {group.teams.length} Clubes
                                                </span>
                                            </div>
                                            <div className="space-y-1.5">
                                                {group.teams.map((team: any, tIdx: number) => {
                                                    const isUser = Boolean(team.isPlayer);
                                                    return (
                                                        <div
                                                            key={tIdx}
                                                            className={`flex items-center justify-between p-2 sm:p-2.5 rounded-xl transition-colors ${
                                                                isUser
                                                                    ? 'bg-[var(--apex-gold)]/15 border border-[var(--apex-gold)]/45'
                                                                    : 'bg-white/[0.03] border border-white/5'
                                                            }`}
                                                        >
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <div className={`w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-black shrink-0 ${
                                                                    isUser ? 'bg-[var(--apex-gold)] text-slate-950' : 'bg-white/10 text-slate-400'
                                                                }`}>
                                                                    {tIdx + 1}
                                                                </div>
                                                                <div className="w-7 h-7 flex items-center justify-center shrink-0">
                                                                    <TeamLogo team={team.team} className="w-full h-full object-contain" />
                                                                </div>
                                                                <span className={`text-xs sm:text-sm font-bold truncate ${isUser ? 'text-amber-200 font-black' : 'text-slate-100'}`}>
                                                                    {team.name}
                                                                </span>
                                                            </div>
                                                            {isUser ? (
                                                                <span className="ml-2 px-2 py-0.5 rounded-md bg-[var(--apex-gold)]/20 border border-[var(--apex-gold)]/40 text-[var(--apex-gold)] text-[9px] font-black uppercase tracking-wider shrink-0">
                                                                    TU CLUB
                                                                </span>
                                                            ) : (
                                                                <span className="ml-2 text-[10px] font-bold text-slate-500 uppercase shrink-0">
                                                                    Bombo {team.pot || tIdx + 1}
                                                                </span>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : swissOpponents.length > 0 ? (
                                <div className="w-full max-w-xl mx-auto apex-card border-blue-500/25 p-4 sm:p-5 shadow-2xl relative overflow-hidden">
                                    <div className="absolute top-0 inset-x-0 h-0.5" style={{ background: `linear-gradient(90deg, transparent, ${accentColor}, transparent)` }} />
                                    <div className="flex items-center justify-between mb-3 pb-2 border-b border-white/10">
                                        <h3 className="text-base sm:text-lg font-black text-white uppercase tracking-wider">
                                            Rivales de Fase de Liga
                                        </h3>
                                        <span className="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400">
                                            {swissOpponents.length} Partidos
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {swissOpponents.map((opponent: any, idx: number) => (
                                            <div key={idx} className="flex items-center justify-between p-2 bg-black/40 rounded-xl border border-white/5">
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <span className="text-[10px] font-black text-slate-500 w-3.5 tabular-nums">{idx + 1}</span>
                                                    <div className="w-6 h-6 flex items-center justify-center shrink-0">
                                                        <TeamLogo team={opponent.team} className="w-full h-full object-contain" />
                                                    </div>
                                                    <span className="text-xs font-bold text-white uppercase truncate">{opponent.name}</span>
                                                </div>
                                                <span className={`text-[9px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded ${
                                                    opponent.venue === 'home'
                                                        ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                                        : 'bg-white/10 text-slate-400 border border-white/10'
                                                }`}>
                                                    {opponent.venue === 'home' ? 'Local' : 'Visita'}
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ) : null}
                        </div>
                    </div>
                );
            }
            case 'LEAGUE_WIN':
            case 'CUP_WIN':
                return renderChampionCeremony(false);
            case 'PROMOTION':
                return event.metadata?.team ? renderChampionCeremony(true) : (
                    <div className="flex flex-col items-center justify-center apex-trophy-spring relative z-10 text-center px-4">
                        <div className="w-24 h-24 mb-6 bg-emerald-500/15 rounded-2xl flex items-center justify-center border border-emerald-500/40 shadow-2xl">
                            <TrendingUp className="w-12 h-12 text-emerald-400" />
                        </div>
                        <h1 id={titleId} className="text-4xl sm:text-5xl font-black text-white uppercase tracking-tight">
                            {cleanTitle}
                        </h1>
                        <p className="text-lg text-emerald-300 mt-3 font-bold uppercase tracking-widest max-w-lg">
                            {cleanSubtitle}
                        </p>
                        <Confetti count={72} palette="gold" />
                    </div>
                );
            case 'RELEGATION':
                return (
                    <div className="flex flex-col items-center justify-center relative z-10 text-center px-4 max-w-xl">
                        <div className="w-24 h-24 mb-6 bg-rose-500/15 rounded-2xl flex items-center justify-center border border-rose-500/40 shadow-2xl">
                            <TrendingDown className="w-12 h-12 text-rose-400" />
                        </div>
                        <h1 id={titleId} className="text-4xl sm:text-5xl font-black text-white uppercase tracking-tight">
                            {cleanTitle}
                        </h1>
                        <p className="text-base sm:text-lg text-rose-300 mt-3 font-bold uppercase tracking-wider">
                            {cleanSubtitle}
                        </p>
                    </div>
                );
            case 'SEASON_SUMMARY':
                return (
                    <div className="flex flex-col items-center justify-center relative z-10 max-w-xl w-full px-4">
                        <span className="text-[10px] font-black uppercase tracking-[0.25em] text-[var(--apex-gold)] mb-2">
                            Cierre de Campaña
                        </span>
                        <h1 id={titleId} className="text-3xl sm:text-4xl font-black text-white uppercase tracking-tight text-center mb-1.5">
                            {cleanTitle}
                        </h1>
                        <p className="text-slate-400 mb-6 font-bold text-xs sm:text-sm uppercase tracking-wider text-center">
                            {cleanSubtitle}
                        </p>

                        <div className="apex-card p-5 sm:p-6 w-full shadow-2xl space-y-3">
                            <div className="grid grid-cols-2 gap-2.5">
                                <StatCell label="Posición Final" value={`${event.metadata?.position}º`} accent="text-[var(--apex-gold)]" />
                                <StatCell label="Balance Actual" value={event.metadata?.balance ? formatCurrency(Number(event.metadata.balance)) : '-'} accent="text-emerald-400" />
                            </div>
                            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 flex justify-between items-center gap-3">
                                <span className="text-xs font-bold text-slate-400 uppercase">Ascensos a 1ra</span>
                                <span className="text-xs sm:text-sm font-black text-emerald-400 text-right">
                                    {Array.isArray(event.metadata?.promoted) ? event.metadata.promoted.join(', ') : '-'}
                                </span>
                            </div>
                            <div className="p-3 rounded-xl bg-white/[0.03] border border-white/5 flex justify-between items-center gap-3">
                                <span className="text-xs font-bold text-slate-400 uppercase">Descensos a 2da</span>
                                <span className="text-xs sm:text-sm font-black text-rose-400 text-right">
                                    {Array.isArray(event.metadata?.relegated) ? event.metadata.relegated.join(', ') : '-'}
                                </span>
                            </div>
                        </div>
                    </div>
                );
            case 'TRANSFER_CONFIRMED': {
                const t = event.metadata?.transfer;
                if (!t) {
                    return (
                        <div className="text-center px-4">
                            <h1 id={titleId} className="text-3xl sm:text-4xl font-black text-white uppercase">{cleanTitle}</h1>
                            <p className="text-base text-slate-300 mt-3">{cleanSubtitle}</p>
                        </div>
                    );
                }
                const isIncoming = t.direction === 'IN';
                const feeLabel = t.isFreeAgent || t.fee <= 0 ? 'Agente Libre' : formatCurrency(t.fee);
                const sellerMonogram = t.fromTeamName.slice(0, 2).toUpperCase();
                const buyerMonogram = t.toTeamName.slice(0, 2).toUpperCase();
                return (
                    <div className="flex flex-col items-center justify-center relative z-10 max-w-lg w-full px-4 text-center apex-trophy-spring">
                        <span className="text-[10px] font-black uppercase tracking-[0.28em] text-[var(--apex-gold)] mb-5">
                            {isIncoming ? 'Fichaje Confirmado' : 'Traspaso Confirmado'}
                        </span>

                        {/* Player Portrait */}
                        <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-2xl overflow-hidden border border-[var(--apex-gold)]/45 bg-slate-900 shadow-2xl mb-4">
                            <PlayerAvatar
                                player={{
                                    id: t.playerId || 0,
                                    name: t.playerName,
                                    photo: t.playerPhoto,
                                }}
                                className="w-full h-full object-cover"
                            />
                        </div>

                        <h1 id={titleId} className="text-2xl sm:text-4xl font-black text-white tracking-tight leading-tight">
                            {t.playerName}
                        </h1>
                        {(t.position || t.rating) && (
                            <p className="mt-1.5 text-xs font-bold uppercase tracking-[0.2em] text-slate-400 tabular-nums">
                                {[t.position, t.rating ? `${t.rating} OVR` : null].filter(Boolean).join(' · ')}
                            </p>
                        )}

                        {/* Seller -> Buyer Clubs */}
                        <div className="mt-7 w-full rounded-2xl bg-white/[0.03] border border-white/10 p-4 sm:p-5 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                            <div className="flex flex-col items-center gap-2 min-w-0">
                                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-slate-500">
                                    Vendedor
                                </span>
                                <div className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center">
                                    {t.fromTeamId ? (
                                        <TeamLogo
                                            team={{ id: t.fromTeamId, name: t.fromTeamName } as any}
                                            className="w-full h-full object-contain drop-shadow"
                                        />
                                    ) : (
                                        <div className="w-11 h-11 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-xs font-black text-slate-300">
                                            {sellerMonogram}
                                        </div>
                                    )}
                                </div>
                                <span className="text-xs sm:text-sm font-bold text-slate-200 truncate w-full">
                                    {t.fromTeamName}
                                </span>
                            </div>

                            <div className="flex items-center justify-center text-[var(--apex-gold)]">
                                <ArrowRight className="w-5 h-5" />
                            </div>

                            <div className="flex flex-col items-center gap-2 min-w-0">
                                <span className="text-[9px] font-black uppercase tracking-[0.2em] text-emerald-400/90">
                                    Comprador
                                </span>
                                <div className="w-12 h-12 sm:w-14 sm:h-14 flex items-center justify-center">
                                    {t.toTeamId ? (
                                        <TeamLogo
                                            team={{ id: t.toTeamId, name: t.toTeamName } as any}
                                            className="w-full h-full object-contain drop-shadow"
                                        />
                                    ) : (
                                        <div className="w-11 h-11 rounded-xl bg-white/[0.06] border border-white/10 flex items-center justify-center text-xs font-black text-slate-300">
                                            {buyerMonogram}
                                        </div>
                                    )}
                                </div>
                                <span className="text-xs sm:text-sm font-black text-white truncate w-full">
                                    {t.toTeamName}
                                </span>
                            </div>
                        </div>

                        {/* Transfer Fee */}
                        <div className="mt-4 w-full rounded-xl bg-[var(--apex-gold)]/10 border border-[var(--apex-gold)]/30 px-5 py-3 flex items-center justify-between gap-3">
                            <span className="text-[10px] font-black uppercase tracking-[0.2em] text-slate-300">
                                Monto
                            </span>
                            <span className="text-lg sm:text-xl font-black text-[var(--apex-gold)] tabular-nums">
                                {feeLabel}
                            </span>
                        </div>
                    </div>
                );
            }
            default:
                return (
                    <div className="text-center px-4">
                        <h1 id={titleId} className="text-4xl sm:text-5xl font-black text-white uppercase">{cleanTitle}</h1>
                        <p className="text-lg text-slate-300 mt-4">{cleanSubtitle}</p>
                    </div>
                );
        }
    };

    const isChampionCeremony = event.type === 'LEAGUE_WIN' || event.type === 'CUP_WIN' || (event.type === 'PROMOTION' && Boolean(event.metadata?.team));

    return (
        <dialog
            ref={dialogRef}
            {...({ closedby: 'closerequest' } as any)}
            aria-labelledby={titleId}
            className="apex-top-overlay overflow-y-auto select-none"
        >
            {/* Ambient Dark Luxury Stage */}
            <div
                className="fixed inset-0 pointer-events-none"
                style={{
                    background: `radial-gradient(ellipse 85% 65% at 50% 22%, ${accentColor}22 0%, rgba(10, 14, 23, 0.97) 64%, #060A12 100%)`
                }}
            />
            <div className="fixed inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/50 pointer-events-none" />

            {/* Top architectural hairline */}
            <div className="fixed top-0 inset-x-0 h-[1px] bg-gradient-to-r from-transparent via-[var(--apex-gold)]/50 to-transparent pointer-events-none" />

            {/* Centered Stage */}
            <div className="relative z-10 w-full min-h-[100dvh] flex flex-col items-center justify-center p-4 sm:p-6">
                {renderContent()}

                <button
                    type="button"
                    autoFocus
                    onClick={handleContinue}
                    className={`mt-6 px-7 py-3 rounded-xl font-black uppercase tracking-[0.16em] text-xs transition-transform active:scale-[0.98] shadow-xl flex items-center gap-2 group cursor-pointer ${
                        isChampionCeremony
                            ? 'bg-[var(--apex-gold)] hover:bg-[#d8b85e] text-slate-950 shadow-[0_8px_28px_rgba(200,168,78,0.28)]'
                            : 'bg-white/10 hover:bg-white/15 border border-white/20 text-white'
                    }`}
                >
                    <span>{isChampionCeremony ? 'Alzar Trofeo y Continuar' : 'Continuar'}</span>
                    <ArrowRight className="w-4 h-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                </button>
            </div>
        </dialog>
    );
};
