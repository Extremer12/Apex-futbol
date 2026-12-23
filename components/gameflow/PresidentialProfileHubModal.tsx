import React, { useEffect, useMemo, useState } from 'react';
import { CareerContributionSnapshot, PlayerProfile, Team } from '../../types';
import { BottomSheet } from '../screens/transfers/TransferUI';
import { CountryFlag } from '../common/CountryFlag';
import {
    PresidentCrestAvatar,
    InstitutionalCrestIcon,
    getHierarchyVisualTier,
} from '../common/PresidentCrestAvatar';
import { TrophyImage } from '../screens/trophies/TrophyImage';
import {
    getPresidentLevelInfo,
    getPresidentialStyleModifiers,
    PRESIDENT_LEVELS,
} from '../../services/presidentialProgression';
import { calculateOfficialProfileScore } from '../../services/leaderboard';
import { formatCurrencyShort } from '../../utils';
import { TeamLogo } from '../../data/teams/helpers';
import { loadTeamCatalog } from '../../services/teamCatalogRegistry';
import { Pencil, CheckCircle2, Lock } from 'lucide-react';

interface PresidentialProfileHubModalProps {
    profile: PlayerProfile;
    onClose: () => void;
    onEditProfile?: () => void;
    readOnly?: boolean;
    rankPosition?: number;
    currentClubName?: string;
    isHydrating?: boolean;
}

type HubTab = 'VITRINA' | 'CARRERA' | 'PRESTIGIO';

const HIERARCHY_MILESTONES = [
    { level: 1, label: 'Vocal de Comisión', tier: 'Bronce' },
    { level: 11, label: 'Dirigente de Base', tier: 'Bronce' },
    { level: 15, label: 'Dirigente Nacional', tier: 'Plata' },
    { level: 25, label: 'Referente Institucional', tier: 'Plata' },
    { level: 35, label: 'Caudillo Continental', tier: 'Oro' },
    { level: 45, label: 'Estratega de Élite', tier: 'Oro' },
    { level: 60, label: 'Arquitecto de Dinastías', tier: 'Dinastía' },
    { level: 70, label: 'Embajador del Fútbol', tier: 'Dinastía' },
    { level: 80, label: 'Prócer Mundial', tier: 'Dinastía' },
    { level: 100, label: 'Leyenda Eterna APEX', tier: 'Dinastía' },
];

const XP_RULES = [
    { label: 'Victoria', xp: '+2 XP' },
    { label: 'Empate', xp: '+1 XP' },
    { label: 'Supercopa', xp: '+8 XP' },
    { label: 'Copa Nac.', xp: '+15 XP' },
    { label: 'Ascenso', xp: '+20 XP' },
    { label: 'Mandato', xp: '+25 XP' },
    { label: 'Liga 1.ª', xp: '+30 XP' },
    { label: 'Lib / UCL', xp: '+60 XP' },
    { label: 'Mundial', xp: '+80 XP' },
];

function getStyleVariant(style?: string): 'balanced' | 'youth' | 'galactic' | 'pragmatic' {
    switch (style) {
        case 'Canterano':
            return 'youth';
        case 'Galáctico':
            return 'galactic';
        case 'Pragmático':
            return 'pragmatic';
        default:
            return 'balanced';
    }
}

export const PresidentialProfileHubModal: React.FC<PresidentialProfileHubModalProps> = ({
    profile,
    onClose,
    onEditProfile,
    readOnly = false,
    rankPosition,
    currentClubName,
    isHydrating = false,
}) => {
    const [activeTab, setActiveTab] = useState<HubTab>('VITRINA');
    const [teamCatalog, setTeamCatalog] = useState<Team[]>([]);

    useEffect(() => {
        let mounted = true;
        void loadTeamCatalog().then((teams) => {
            if (mounted) setTeamCatalog(teams);
        });
        return () => {
            mounted = false;
        };
    }, []);

    const levelInfo = useMemo(() => getPresidentLevelInfo(profile.experience || 0), [profile.experience]);
    const officialScore = useMemo(() => calculateOfficialProfileScore(profile), [profile]);
    const hierarchyTier = useMemo(() => getHierarchyVisualTier(levelInfo.level), [levelInfo.level]);
    const styleMods = useMemo(() => getPresidentialStyleModifiers(profile.style), [profile.style]);
    const isMaxLevel = levelInfo.nextLevelXp <= levelInfo.currentXp && levelInfo.progress === 100;

    const totalMatches = profile.totalMatches || 0;
    const wins = profile.careerWins || 0;
    const draws = profile.careerDraws || 0;
    const losses = profile.careerLosses || 0;
    const winRate = totalMatches > 0 ? Math.round((wins / totalMatches) * 100) : 0;
    const pointsPct = totalMatches > 0 ? Math.round(((wins * 3 + draws) / (totalMatches * 3)) * 100) : 0;
    const winBarW = totalMatches > 0 ? (wins / totalMatches) * 100 : 0;
    const drawBarW = totalMatches > 0 ? (draws / totalMatches) * 100 : 0;
    const lossBarW = totalMatches > 0 ? (losses / totalMatches) * 100 : 0;

    const snapshots = useMemo(() => {
        const list = Object.values(profile.careerSnapshots || {}) as CareerContributionSnapshot[];
        return list.sort((a, b) => (b.lastSeason || 0) - (a.lastSeason || 0) || (b.trophiesTotal || 0) - (a.trophiesTotal || 0));
    }, [profile.careerSnapshots]);

    const { teamsById, teamsByNormName } = useMemo(() => {
        const byId = new Map<number, Team>();
        const byName = new Map<string, Team>();
        const norm = (s: string) =>
            s
                .toLowerCase()
                .normalize('NFD')
                .replace(/[\u0300-\u036f]/g, '')
                .replace(/[^a-z0-9]/g, '');
        for (const t of teamCatalog) {
            byId.set(t.id, t);
            byName.set(norm(t.name), t);
            if (t.shortName) {
                const sn = norm(t.shortName);
                if (sn.length >= 3 && !byName.has(sn)) byName.set(sn, t);
            }
        }
        return { teamsById: byId, teamsByNormName: byName };
    }, [teamCatalog]);

    const resolveSnapshotTeam = (snap: CareerContributionSnapshot): Team | undefined => {
        if (snap.clubId && teamsById.has(snap.clubId)) {
            return teamsById.get(snap.clubId);
        }
        const key = snap.clubName
            .toLowerCase()
            .normalize('NFD')
            .replace(/[\u0300-\u036f]/g, '')
            .replace(/[^a-z0-9]/g, '');
        return teamsByNormName.get(key);
    };

    const trophyCategories = [
        {
            id: 'world',
            compId: 'club-world-cup',
            label: 'Mundiales',
            count: profile.worldTitles || 0,
            accent: 'text-amber-300',
        },
        {
            id: 'continental',
            compId: 'libertadores',
            label: 'Continentales',
            count: profile.continentalTitles || 0,
            accent: 'text-amber-200',
        },
        {
            id: 'league',
            compId: 'liga-argentina',
            label: 'Ligas 1.ª',
            count: profile.leagueTitles || 0,
            accent: 'text-white',
        },
        {
            id: 'cup',
            compId: 'copa-argentina',
            label: 'Copas Nac.',
            count: profile.cupTitles || 0,
            accent: 'text-slate-100',
        },
        {
            id: 'promo',
            compId: 'primera-nacional',
            label: 'Ascensos',
            count: profile.promotions || 0,
            accent: 'text-emerald-300',
        },
    ];

    return (
        <BottomSheet
            open
            onClose={onClose}
            size="xl"
            title={
                readOnly
                    ? rankPosition
                        ? `Perfil Oficial · #${rankPosition}`
                        : 'Perfil de Presidente'
                    : 'Despacho Presidencial'
            }
            footer={
                <div className="flex items-center gap-2.5">
                    {!readOnly && onEditProfile && (
                        <button
                            type="button"
                            onClick={() => {
                                onClose();
                                onEditProfile();
                            }}
                            className="flex-1 min-h-[44px] rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-xs font-extrabold uppercase tracking-wider inline-flex items-center justify-center gap-2 cursor-pointer"
                        >
                            <Pencil className="w-4 h-4" />
                            Editar Identidad
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        className="flex-1 min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-extrabold uppercase tracking-wider cursor-pointer"
                    >
                        {readOnly ? 'Volver al Ranking' : 'Cerrar'}
                    </button>
                </div>
            }
        >
            <div className="space-y-4">
                {/* Hero Header Card */}
                <div className="relative rounded-2xl border border-amber-500/30 bg-gradient-to-br from-[#141D33] via-[#0E1526] to-[#080C15] p-4 overflow-hidden">
                    <div aria-hidden="true" className="h-[2px] absolute top-0 inset-x-0 bg-gradient-to-r from-transparent via-amber-400/80 to-transparent" />

                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div className="flex items-center gap-3.5 min-w-0">
                            <PresidentCrestAvatar
                                name={profile.name}
                                photo={profile.photo}
                                level={levelInfo.level}
                                progress={levelInfo.progress}
                                size="lg"
                                showLevelBadge
                            />
                            <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 min-w-0">
                                    <h3 className="font-display text-lg sm:text-xl font-black text-white truncate">
                                        {profile.name}
                                    </h3>
                                    <CountryFlag country={profile.nationality || 'Argentina'} size="sm" />
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                    <span className={`text-xs font-black px-2 py-0.5 rounded-md ${hierarchyTier.badgeBgClass} ${hierarchyTier.badgeTextClass}`}>
                                        {levelInfo.title}
                                    </span>
                                    <span className="text-xs font-bold text-slate-200 bg-white/5 border border-white/10 px-2 py-0.5 rounded-md inline-flex items-center gap-1.5">
                                        <InstitutionalCrestIcon variant={getStyleVariant(profile.style)} className="w-3.5 h-3.5 text-amber-300" />
                                        {profile.style || 'Equilibrado'}
                                    </span>
                                    {profile.age && (
                                        <span className="text-xs text-slate-300 font-semibold px-1">
                                            {profile.age} años
                                        </span>
                                    )}
                                    {readOnly && currentClubName && (
                                        <span className="text-xs font-bold text-emerald-200 bg-emerald-500/15 border border-emerald-400/30 px-2 py-0.5 rounded-md">
                                            {currentClubName}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div className="rounded-xl bg-black/40 border border-amber-400/25 px-3.5 py-2.5 sm:text-right shrink-0">
                            <span className="text-xs font-bold text-slate-300 block">Puntaje Oficial APEX</span>
                            <span className="font-display text-2xl font-black text-[var(--apex-gold)] tabular-nums leading-tight">
                                {officialScore.toLocaleString('es-ES')}
                            </span>
                        </div>
                    </div>

                    {/* XP Bar + Active Style Perk */}
                    <div className="mt-4 pt-3 border-t border-white/10 space-y-2">
                        <div className="flex items-center justify-between text-xs">
                            <span className="font-bold text-slate-300">Nivel {levelInfo.level} / 100</span>
                            <span className="font-black text-amber-200 tabular-nums">
                                {isMaxLevel ? `${levelInfo.currentXp} XP · MÁXIMO` : `${levelInfo.currentXp} / ${levelInfo.nextLevelXp} XP`}
                            </span>
                        </div>
                        <div className="h-2 rounded-full bg-white/10 overflow-hidden">
                            <div
                                className="h-full bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-400 rounded-full transition-all duration-500"
                                style={{ width: `${Math.max(4, levelInfo.progress)}%` }}
                            />
                        </div>
                        <p className="text-xs text-slate-300 leading-snug">
                            <strong className="text-amber-200">Ventaja activa:</strong> {styleMods.perkSummary}
                        </p>
                    </div>
                </div>

                {/* Single-Row Accessible Tab Bar */}
                <div
                    role="tablist"
                    aria-label="Secciones del Perfil Presidencial"
                    className="flex overflow-x-auto border-b border-white/10 gap-1"
                >
                    {[
                        { id: 'VITRINA' as HubTab, label: `Vitrina (${profile.trophiesTotal || 0})` },
                        { id: 'CARRERA' as HubTab, label: `Carrera (${totalMatches} PJ)` },
                        { id: 'PRESTIGIO' as HubTab, label: `Prestigio (Nv.${levelInfo.level})` },
                    ].map((tab) => {
                        const selected = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                id={`hub-tab-${tab.id}`}
                                aria-selected={selected}
                                onClick={() => setActiveTab(tab.id)}
                                className={`relative flex-none min-h-[44px] px-4 py-2.5 text-xs font-extrabold uppercase tracking-wider transition-colors cursor-pointer whitespace-nowrap ${
                                    selected ? 'text-[var(--apex-gold)]' : 'text-slate-300 hover:text-white'
                                }`}
                            >
                                {tab.label}
                                {selected && (
                                    <span
                                        aria-hidden="true"
                                        className="absolute inset-x-2 bottom-0 border-b-[3px] border-[var(--apex-gold)] rounded-t-full"
                                    />
                                )}
                            </button>
                        );
                    })}
                </div>

                {/* TAB 1: VITRINA GRÁFICA */}
                {activeTab === 'VITRINA' && (
                    <div role="tabpanel" aria-labelledby="hub-tab-VITRINA" className="space-y-3">
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                            {trophyCategories.map((item) => {
                                const hasTitles = item.count > 0;
                                return (
                                    <div
                                        key={item.id}
                                        className={`rounded-2xl border p-3 flex flex-col items-center justify-between text-center transition-all ${
                                            hasTitles
                                                ? 'border-amber-400/35 bg-gradient-to-b from-amber-500/10 to-black/40'
                                                : 'border-white/10 bg-white/[0.02] opacity-60'
                                        }`}
                                    >
                                        <TrophyImage
                                            competitionId={item.compId}
                                            name={item.label}
                                            size="md"
                                            showPedestal
                                        />
                                        <div className="mt-2.5">
                                            <span className={`font-display text-2xl font-black tabular-nums block leading-none ${item.accent}`}>
                                                {item.count}
                                            </span>
                                            <span className="text-xs font-bold text-slate-300 mt-1 block">
                                                {item.label}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="rounded-xl border border-white/10 bg-white/[0.02] px-3.5 py-2.5 flex items-center justify-between text-xs">
                            <span className="text-slate-300 font-semibold">Total acumulado en carreras Realistas</span>
                            <span className="font-black text-[var(--apex-gold)] tabular-nums">
                                {profile.trophiesTotal || 0} títulos oficiales
                            </span>
                        </div>
                    </div>
                )}

                {/* TAB 2: CARRERA & CLUBES */}
                {activeTab === 'CARRERA' && (
                    <div role="tabpanel" aria-labelledby="hub-tab-CARRERA" className="space-y-3.5">
                        {/* Segmented W / D / L Performance Bar */}
                        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3.5 space-y-3">
                            <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-extrabold uppercase tracking-wider text-slate-200">
                                    Rendimiento Global ({totalMatches} PJ)
                                </span>
                                <div className="flex items-center gap-3 tabular-nums">
                                    <span className="font-black text-emerald-300">{winRate}% Victorias</span>
                                    <span className="font-black text-sky-300">{pointsPct}% Puntos</span>
                                </div>
                            </div>

                            <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden flex">
                                {totalMatches > 0 ? (
                                    <>
                                        <div style={{ width: `${winBarW}%` }} className="bg-emerald-400 h-full" title={`Victorias: ${wins}`} />
                                        <div style={{ width: `${drawBarW}%` }} className="bg-amber-300 h-full" title={`Empates: ${draws}`} />
                                        <div style={{ width: `${lossBarW}%` }} className="bg-rose-400 h-full" title={`Derrotas: ${losses}`} />
                                    </>
                                ) : (
                                    <div className="w-full h-full bg-white/10" />
                                )}
                            </div>

                            <div className="grid grid-cols-3 gap-2 text-center text-xs">
                                <div className="rounded-xl bg-emerald-500/10 border border-emerald-400/20 py-2">
                                    <span className="font-black text-emerald-300 text-base tabular-nums block">{wins}</span>
                                    <span className="text-slate-300 font-semibold">Victorias</span>
                                </div>
                                <div className="rounded-xl bg-amber-500/10 border border-amber-400/20 py-2">
                                    <span className="font-black text-amber-200 text-base tabular-nums block">{draws}</span>
                                    <span className="text-slate-300 font-semibold">Empates</span>
                                </div>
                                <div className="rounded-xl bg-rose-500/10 border border-rose-400/20 py-2">
                                    <span className="font-black text-rose-300 text-base tabular-nums block">{losses}</span>
                                    <span className="text-slate-300 font-semibold">Derrotas</span>
                                </div>
                            </div>
                        </div>

                        {/* 3 Institutional KPIs */}
                        <div className="grid grid-cols-3 gap-2.5">
                            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                                <span className="text-xs text-slate-400 block">Mandatos</span>
                                <span className="text-lg font-black text-white tabular-nums">{profile.mandatesCompleted || 0}</span>
                            </div>
                            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                                <span className="text-xs text-slate-400 block">Clubes</span>
                                <span className="text-lg font-black text-white tabular-nums">{profile.clubsManaged?.length || 0}</span>
                            </div>
                            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3">
                                <span className="text-xs text-slate-400 block">Patrimonio Máx.</span>
                                <span className="text-lg font-black text-[var(--apex-gold)] tabular-nums">
                                    {formatCurrencyShort(profile.peakNetWorth || 0)}
                                </span>
                            </div>
                        </div>

                        {/* Clubes Dirigidos Visual List */}
                        <div className="space-y-2">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-200">
                                Historial de Clubes
                            </h4>
                            {snapshots.length === 0 ? (
                                <div className="rounded-xl border border-white/10 bg-white/[0.02] p-4 text-center text-xs text-slate-300">
                                    {isHydrating
                                        ? 'Cargando historial de clubes...'
                                        : readOnly
                                            ? 'Este presidente aún no sincronizó el desglose detallado de sus clubes.'
                                            : 'Iniciá una carrera en Modo Realista para registrar tus clubes y estadísticas históricas.'}
                                </div>
                            ) : (
                                <div className="space-y-2">
                                    {snapshots.map((snap) => {
                                        const matchedTeam = resolveSnapshotTeam(snap);
                                        return (
                                            <div
                                                key={snap.careerId}
                                                className="rounded-xl border border-white/10 bg-white/[0.02] p-3 flex items-center justify-between gap-3"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-10 h-10 rounded-xl bg-black/40 border border-white/10 p-1.5 flex items-center justify-center shrink-0">
                                                        <TeamLogo
                                                            team={matchedTeam || { id: snap.clubId, name: snap.clubName }}
                                                            className="w-full h-full object-contain"
                                                        />
                                                    </div>
                                                    <div className="min-w-0">
                                                        <span className="text-sm font-bold text-white block truncate">{snap.clubName}</span>
                                                        <span className="text-xs text-slate-300 tabular-nums">
                                                            Temp. {snap.lastSeason} · {snap.matches} PJ ({snap.wins}G-{snap.draws}E-{snap.losses}P)
                                                        </span>
                                                    </div>
                                                </div>

                                                <div className="text-right shrink-0">
                                                    <span className="text-sm font-black text-[var(--apex-gold)] tabular-nums block">
                                                        {snap.trophiesTotal} títulos
                                                    </span>
                                                    <span className="text-xs text-slate-300 tabular-nums">
                                                        +{snap.xpEarned} XP
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* TAB 3: PRESTIGIO (10 JERARQUÍAS Nv. 1–100) */}
                {activeTab === 'PRESTIGIO' && (
                    <div role="tabpanel" aria-labelledby="hub-tab-PRESTIGIO" className="space-y-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {HIERARCHY_MILESTONES.map((m) => {
                                const def = PRESIDENT_LEVELS.find((l) => l.level === m.level);
                                const unlocked = levelInfo.level >= m.level;
                                const isCurrent = levelInfo.title === m.label;
                                return (
                                    <div
                                        key={m.level}
                                        className={`rounded-xl border p-3 flex items-center justify-between gap-2.5 ${
                                            isCurrent
                                                ? 'border-amber-400/60 bg-amber-500/15'
                                                : unlocked
                                                ? 'border-emerald-400/30 bg-emerald-500/10'
                                                : 'border-white/10 bg-white/[0.02] opacity-70'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            {unlocked ? (
                                                <CheckCircle2 className={`w-4 h-4 shrink-0 ${isCurrent ? 'text-amber-300' : 'text-emerald-300'}`} />
                                            ) : (
                                                <Lock className="w-4 h-4 shrink-0 text-slate-400" />
                                            )}
                                            <div className="min-w-0">
                                                <span className="text-xs font-extrabold text-white block truncate">{m.label}</span>
                                                <span className="text-xs text-slate-300">Nv. {m.level} · {m.tier}</span>
                                            </div>
                                        </div>
                                        <span className="text-xs font-black text-amber-200 tabular-nums shrink-0">
                                            {(def?.minXp || 0).toLocaleString('es-ES')} XP
                                        </span>
                                    </div>
                                );
                            })}
                        </div>

                        <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-3.5 space-y-2">
                            <span className="text-xs font-extrabold uppercase tracking-wider text-slate-200 block">
                                Escala de XP Oficial (Modo Realista)
                            </span>
                            <div className="flex flex-wrap gap-1.5">
                                {XP_RULES.map((rule) => (
                                    <span
                                        key={rule.label}
                                        className="text-xs font-bold px-2.5 py-1 rounded-lg bg-black/40 border border-white/10 text-slate-200 tabular-nums"
                                    >
                                        {rule.label}: <strong className="text-amber-300">{rule.xp}</strong>
                                    </span>
                                ))}
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </BottomSheet>
    );
};
