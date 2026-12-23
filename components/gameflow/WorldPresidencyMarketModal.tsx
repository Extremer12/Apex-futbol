import React, { useMemo, useState } from 'react';
import { PresidentialSalaryRegime, Team } from '../../types';
import { BottomSheet, EmptyState } from '../screens/transfers/TransferUI';
import { TeamLogo } from '../../data/teams/helpers';
import { formatCurrencyShort } from '../../utils';
import {
    buildWorldPresidencyMarket,
    getCareerReputationLabel,
    MarketClubOffer,
} from '../../services/careerReputationEngine';
import {
    selectDebateQuestions,
    DebateOption,
    analyzeClubElectorate,
} from '../../services/electionDebate';
import {
    INITIAL_PERSONAL_WEALTH,
    canUnlockWithFinancialGuarantee,
    computeRescueApprovalBonus,
    computeSuggestedRescueAmount,
    getCampaignBoostCost,
    getContractRegimeOptions,
    getFinancialGuaranteeCost,
    isClubInFinancialCrisis,
} from '../../services/presidentialContractEngine';
import {
    ArrowUpRight,
    Building2,
    Lock,
    Search,
    Award,
    CheckCircle2,
    XCircle,
    Wallet,
    ShieldCheck,
    Megaphone,
    HeartHandshake,
    Check,
} from 'lucide-react';

export interface ClubAssumptionOptions {
    salaryRegime?: PresidentialSalaryRegime;
    personalRescueAmount?: number;
    personalWealthCost?: number;
}

interface WorldPresidencyMarketModalProps {
    open: boolean;
    allTeams: Team[];
    currentTeamId: number;
    currentClubName: string;
    season: number;
    careerReputation: number;
    personalWealth?: number;
    headline?: string;
    subtitle?: string;
    onSelectClub: (club: Team, options?: ClubAssumptionOptions) => void;
    onClose: () => void;
}

export const WorldPresidencyMarketModal: React.FC<WorldPresidencyMarketModalProps> = ({
    open,
    allTeams,
    currentTeamId,
    currentClubName,
    season,
    careerReputation,
    personalWealth = INITIAL_PERSONAL_WEALTH,
    headline = 'Bolsa Mundial de Presidencias',
    subtitle,
    onSelectClub,
    onClose,
}) => {
    const [regionFilter, setRegionFilter] = useState<'ALL' | 'AMERICA' | 'EUROPA'>('ALL');
    const [query, setQuery] = useState('');
    const [debateOffer, setDebateOffer] = useState<MarketClubOffer | null>(null);
    const [signingClub, setSigningClub] = useState<Team | null>(null);
    const [selectedRegime, setSelectedRegime] = useState<PresidentialSalaryRegime>('STANDARD');
    const [includeRescue, setIncludeRescue] = useState(false);

    const [qIdx, setQIdx] = useState(0);
    const [votes, setVotes] = useState(46);
    const [debateResult, setDebateResult] = useState<'WON' | 'LOST' | null>(null);
    const [failedClubIds, setFailedClubIds] = useState<number[]>([]);
    const [spentWealth, setSpentWealth] = useState(0);
    const [guaranteedClubIds, setGuaranteedClubIds] = useState<number[]>([]);
    const [campaignBoostedClubIds, setCampaignBoostedClubIds] = useState<number[]>([]);

    const remainingWealth = Math.max(0, personalWealth - spentWealth);

    const offers = useMemo(
        () => buildWorldPresidencyMarket(allTeams, currentTeamId, careerReputation),
        [allTeams, currentTeamId, careerReputation]
    );

    const filteredOffers = useMemo(() => {
        const q = query.trim().toLowerCase();
        return offers.filter((o) => {
            if (regionFilter !== 'ALL' && o.region !== regionFilter) return false;
            if (q && !o.club.name.toLowerCase().includes(q) && !String(o.club.leagueId).toLowerCase().includes(q)) {
                return false;
            }
            return true;
        });
    }, [offers, regionFilter, query]);

    const debateQuestions = useMemo(() => {
        if (!debateOffer) return [];
        return selectDebateQuestions(debateOffer.club).slice(0, 2);
    }, [debateOffer]);

    const contractOptions = useMemo(() => {
        if (!signingClub) return [];
        return getContractRegimeOptions(signingClub, season);
    }, [signingClub, season]);

    const openSigningStep = (club: Team) => {
        setDebateOffer(null);
        setSigningClub(club);
        setSelectedRegime(club.tier === 'Lower' ? 'AD_HONOREM' : 'STANDARD');
        setIncludeRescue(false);
    };

    const startOfferFlow = (offer: MarketClubOffer, forceDebate = false) => {
        if (!forceDebate && offer.access === 'DIRECT') {
            openSigningStep(offer.club);
            return;
        }
        if (forceDebate || offer.access === 'DEBATE') {
            setDebateOffer(offer);
            setQIdx(0);
            setVotes(campaignBoostedClubIds.includes(offer.club.id) ? 58 : 46);
            setDebateResult(null);
        }
    };

    const handleFinancialGuarantee = (offer: MarketClubOffer) => {
        const cost = getFinancialGuaranteeCost(offer.club);
        if (remainingWealth < cost) return;
        setSpentWealth((prev) => prev + cost);
        setGuaranteedClubIds((prev) => [...prev, offer.club.id]);
        startOfferFlow(offer, true);
    };

    const handleCampaignBoost = () => {
        if (!debateOffer || debateResult || campaignBoostedClubIds.includes(debateOffer.club.id)) return;
        const cost = getCampaignBoostCost(debateOffer.club);
        if (remainingWealth < cost) return;
        setSpentWealth((prev) => prev + cost);
        setCampaignBoostedClubIds((prev) => [...prev, debateOffer.club.id]);
        setVotes((v) => Math.min(85, v + 12));
    };

    const handleDebateAnswer = (opt: DebateOption) => {
        if (!debateOffer || debateResult) return;
        const profile = analyzeClubElectorate(debateOffer.club);
        const weight = profile.weights[opt.stance] ?? 1.0;
        const gain = opt.stance === 'evasive' ? -6 : Math.round(5 * weight);
        const nextVotes = Math.max(20, Math.min(85, votes + gain));
        setVotes(nextVotes);

        if (qIdx < debateQuestions.length - 1) {
            setQIdx((i) => i + 1);
        } else {
            const won = nextVotes >= 50;
            setDebateResult(won ? 'WON' : 'LOST');
            if (!won) {
                setFailedClubIds((prev) => [...prev, debateOffer.club.id]);
            }
        }
    };

    const handleConfirmSigning = () => {
        if (!signingClub) return;
        const rescueAmount =
            includeRescue && isClubInFinancialCrisis(signingClub.budget, undefined, signingClub.tier)
                ? computeSuggestedRescueAmount(remainingWealth)
                : 0;
        onSelectClub(signingClub, {
            salaryRegime: selectedRegime,
            personalRescueAmount: rescueAmount,
            personalWealthCost: spentWealth,
        });
        setSigningClub(null);
        setDebateOffer(null);
    };

    if (!open) return null;

    const rescueSuggestion = signingClub ? computeSuggestedRescueAmount(remainingWealth) : 0;
    const clubNeedsRescue = signingClub
        ? isClubInFinancialCrisis(signingClub.budget, undefined, signingClub.tier) && rescueSuggestion >= 100_000
        : false;
    const rescueBonus = signingClub ? computeRescueApprovalBonus(rescueSuggestion, signingClub.leagueId) : 0;

    return (
        <BottomSheet
            open={open}
            onClose={() => {
                setSigningClub(null);
                setDebateOffer(null);
                onClose();
            }}
            size="xl"
            title={
                signingClub
                    ? `Contrato Presidencial · ${signingClub.name}`
                    : debateOffer
                    ? `Elección Presidencial · ${debateOffer.club.name}`
                    : headline
            }
            footer={
                <button
                    type="button"
                    onClick={() => {
                        if (signingClub) {
                            setSigningClub(null);
                        } else if (debateOffer) {
                            setDebateOffer(null);
                        } else {
                            onClose();
                        }
                    }}
                    className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-extrabold uppercase tracking-wider cursor-pointer"
                >
                    {signingClub || debateOffer ? 'Volver al Mercado de Clubes' : 'Cerrar'}
                </button>
            }
        >
            {signingClub ? (
                <div className="space-y-4">
                    <div className="rounded-2xl border border-amber-400/30 bg-white/[0.03] p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-12 rounded-xl bg-black/40 border border-white/10 p-1.5 flex items-center justify-center shrink-0">
                                <TeamLogo team={signingClub} className="w-full h-full object-contain" />
                            </div>
                            <div className="min-w-0">
                                <span className="text-xs font-black text-amber-300 uppercase tracking-wider block">
                                    Condiciones de Asunción · Temp. {season}
                                </span>
                                <h4 className="text-sm font-black text-white truncate">{signingClub.name}</h4>
                                <span className="text-xs text-slate-300 block">
                                    Caja del club: {formatCurrencyShort(signingClub.budget)}
                                </span>
                            </div>
                        </div>
                        <div className="text-right shrink-0">
                            <span className="text-xs text-slate-300 block">Tu Patrimonio</span>
                            <span className="text-base font-black text-emerald-300 tabular-nums">
                                {formatCurrencyShort(remainingWealth)}
                            </span>
                        </div>
                    </div>

                    <div className="space-y-2">
                        <span className="text-xs font-black uppercase tracking-wider text-slate-200 block">
                            Elegí tu Régimen Salarial Presidencial
                        </span>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            {contractOptions.map((opt) => {
                                const active = selectedRegime === opt.regime;
                                return (
                                    <button
                                        key={opt.regime}
                                        type="button"
                                        onClick={() => setSelectedRegime(opt.regime)}
                                        className={`text-left p-3.5 rounded-2xl border transition-colors cursor-pointer space-y-1.5 ${
                                            active
                                                ? 'bg-amber-500/15 border-amber-400 text-white'
                                                : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-xs font-black">{opt.label}</span>
                                            <span
                                                className={`w-4 h-4 rounded flex items-center justify-center border shrink-0 ${
                                                    active
                                                        ? 'bg-amber-400 border-amber-400 text-slate-950'
                                                        : 'border-white/20'
                                                }`}
                                            >
                                                {active && <Check className="w-3 h-3 stroke-[3]" />}
                                            </span>
                                        </div>
                                        <div className="text-sm font-black text-emerald-300 tabular-nums">
                                            {opt.weeklySalary === 0
                                                ? '€0 / sem'
                                                : `${formatCurrencyShort(opt.weeklySalary)} / sem`}
                                        </div>
                                        {opt.titleBonus > 0 && (
                                            <span className="text-xs font-bold text-amber-300 block">
                                                +{formatCurrencyShort(opt.titleBonus)} por título
                                            </span>
                                        )}
                                        {opt.socialBonus > 0 && (
                                            <span className="text-xs font-bold text-emerald-300 block">
                                                +{opt.socialBonus}% respaldo social
                                            </span>
                                        )}
                                        <p className="text-xs text-slate-300 leading-snug">{opt.description}</p>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {clubNeedsRescue && (
                        <button
                            type="button"
                            onClick={() => setIncludeRescue((v) => !v)}
                            className={`w-full text-left p-4 rounded-2xl border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                                includeRescue
                                    ? 'bg-emerald-500/15 border-emerald-400 text-white'
                                    : 'bg-white/[0.03] border-white/10 text-slate-200 hover:border-emerald-400/40'
                            }`}
                        >
                            <div className="flex items-center gap-3 min-w-0">
                                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 border border-emerald-400/35 flex items-center justify-center text-emerald-300 shrink-0">
                                    <HeartHandshake className="w-5 h-5" />
                                </div>
                                <div className="min-w-0">
                                    <span className="text-xs font-black uppercase tracking-wider text-emerald-300 block">
                                        Aporte Personal de Rescate (Opcional)
                                    </span>
                                    <span className="text-xs text-slate-200 block">
                                        Inyectá {formatCurrencyShort(rescueSuggestion)} de tu patrimonio en {signingClub.name} para aliviar la caja y sumar +{rescueBonus}% aprobación social.
                                    </span>
                                </div>
                            </div>
                            <span
                                className={`w-5 h-5 rounded flex items-center justify-center border shrink-0 ${
                                    includeRescue
                                        ? 'bg-emerald-400 border-emerald-400 text-slate-950'
                                        : 'border-white/25'
                                }`}
                            >
                                {includeRescue && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                            </span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={handleConfirmSigning}
                        className="w-full min-h-[46px] rounded-xl bg-gradient-to-r from-amber-500 to-emerald-500 hover:brightness-110 text-slate-950 font-black text-xs uppercase tracking-widest cursor-pointer"
                    >
                        Firmar Contrato y Asumir en {signingClub.name}
                    </button>
                </div>
            ) : debateOffer ? (
                <div className="space-y-4">
                    <div className="rounded-2xl border border-amber-400/30 bg-white/[0.03] p-4 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                            <div className="w-12 h-12 rounded-xl bg-black/40 border border-white/10 p-1.5 flex items-center justify-center shrink-0">
                                <TeamLogo team={debateOffer.club} className="w-full h-full object-contain" />
                            </div>
                            <div className="min-w-0">
                                <span className="text-xs font-black text-amber-300 uppercase tracking-wider block">
                                    Postulación Exigente · Temp. {season}
                                </span>
                                <h4 className="text-sm font-black text-white truncate">{debateOffer.club.name}</h4>
                            </div>
                        </div>
                        <div className="text-right shrink-0">
                            <span className="text-xs text-slate-300 block">Intención de voto</span>
                            <span className={`text-xl font-black tabular-nums ${votes >= 50 ? 'text-emerald-300' : 'text-amber-300'}`}>
                                {votes}%
                            </span>
                        </div>
                    </div>

                    {!debateResult && !campaignBoostedClubIds.includes(debateOffer.club.id) && (
                        (() => {
                            const campaignCost = getCampaignBoostCost(debateOffer.club);
                            const canAffordCampaign = remainingWealth >= campaignCost;
                            return (
                                <button
                                    type="button"
                                    disabled={!canAffordCampaign}
                                    onClick={handleCampaignBoost}
                                    className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl border flex items-center justify-between gap-3 text-xs font-bold transition-colors ${
                                        canAffordCampaign
                                            ? 'border-amber-400/40 bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 cursor-pointer'
                                            : 'border-white/10 bg-white/[0.02] text-slate-400 opacity-60 cursor-not-allowed'
                                    }`}
                                >
                                    <span className="flex items-center gap-2">
                                        <Megaphone className="w-4 h-4 text-amber-300 shrink-0" />
                                        <span>Campaña Electoral de Alto Impacto (+12% votos)</span>
                                    </span>
                                    <span className="font-black tabular-nums shrink-0">
                                        {formatCurrencyShort(campaignCost)}
                                    </span>
                                </button>
                            );
                        })()
                    )}

                    {debateResult === 'WON' ? (
                        <div className="rounded-2xl border border-emerald-400/40 bg-emerald-500/10 p-5 text-center space-y-3">
                            <CheckCircle2 className="w-8 h-8 text-emerald-300 mx-auto" />
                            <h4 className="text-base font-black text-white">¡Elección Ganada ({votes}%)!</h4>
                            <p className="text-xs text-slate-200">
                                La asamblea de {debateOffer.club.name} aprobó tu proyecto presidencial.
                            </p>
                            <button
                                type="button"
                                onClick={() => openSigningStep(debateOffer.club)}
                                className="w-full min-h-[44px] rounded-xl bg-[var(--apex-gold)] text-slate-950 font-black text-xs uppercase tracking-wider cursor-pointer"
                            >
                                Elegir Contrato y Asumir en {debateOffer.club.name}
                            </button>
                        </div>
                    ) : debateResult === 'LOST' ? (
                        <div className="rounded-2xl border border-rose-400/40 bg-rose-500/10 p-5 text-center space-y-3">
                            <XCircle className="w-8 h-8 text-rose-300 mx-auto" />
                            <h4 className="text-base font-black text-white">No alcanzaste el 50% ({votes}%)</h4>
                            <p className="text-xs text-slate-200">
                                Los socios de {debateOffer.club.name} eligieron otra lista. Podés postularte a otro club disponible.
                            </p>
                            <button
                                type="button"
                                onClick={() => setDebateOffer(null)}
                                className="w-full min-h-[44px] rounded-xl bg-white/10 hover:bg-white/15 text-white font-black text-xs uppercase tracking-wider cursor-pointer"
                            >
                                Elegir otro club
                            </button>
                        </div>
                    ) : debateQuestions[qIdx] ? (
                        <div className="space-y-3">
                            <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                                <span className="text-xs font-extrabold uppercase tracking-wider text-amber-300 block mb-1">
                                    Pregunta {qIdx + 1} de {debateQuestions.length} · {debateQuestions[qIdx].categoryLabel}
                                </span>
                                <p className="text-sm font-bold text-white">
                                    "{debateQuestions[qIdx].question}"
                                </p>
                            </div>
                            <div className="space-y-2">
                                {debateQuestions[qIdx].options.map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => handleDebateAnswer(opt)}
                                        className="w-full min-h-[44px] text-left p-3.5 rounded-xl border border-white/10 bg-white/[0.02] hover:border-amber-400/50 hover:bg-white/[0.05] text-xs text-slate-200 font-semibold cursor-pointer transition-colors"
                                    >
                                        {opt.text}
                                    </button>
                                ))}
                            </div>
                        </div>
                    ) : null}
                </div>
            ) : (
                <div className="space-y-3.5">
                    {/* Career Reputation & Personal Wealth Banner */}
                    <div className="rounded-2xl border border-amber-400/30 bg-gradient-to-r from-[#141D33] to-[#0B101D] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-400/35 flex items-center justify-center text-amber-300 shrink-0">
                                <Award className="w-5 h-5" />
                            </div>
                            <div>
                                <span className="text-xs font-black text-white block">
                                    Reputación en Partida: {careerReputation}/100 · {getCareerReputationLabel(careerReputation)}
                                </span>
                                <span className="text-xs text-slate-300 block">
                                    {subtitle || `Dejando ${currentClubName} en Temporada ${season}. Tu mundo y tus logros continúan intactos.`}
                                </span>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-emerald-500/10 border border-emerald-400/30 shrink-0">
                            <Wallet className="w-4 h-4 text-emerald-300" />
                            <div>
                                <span className="text-[11px] text-slate-300 block leading-none">Patrimonio Personal</span>
                                <span className="text-xs font-black text-emerald-300 tabular-nums">
                                    {formatCurrencyShort(remainingWealth)}
                                </span>
                            </div>
                        </div>
                    </div>

                    {/* Region Filter & Search */}
                    <div className="flex flex-col sm:flex-row gap-2">
                        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-white/5 shrink-0">
                            {([
                                { id: 'ALL', label: 'Todos' },
                                { id: 'AMERICA', label: 'América' },
                                { id: 'EUROPA', label: 'Europa' },
                            ] as const).map((tab) => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => setRegionFilter(tab.id)}
                                    className={`min-h-[36px] px-3 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                                        regionFilter === tab.id
                                            ? 'bg-[var(--apex-gold)] text-slate-950'
                                            : 'text-slate-300 hover:text-white'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            ))}
                        </div>
                        <div className="relative flex-1">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Buscar club o liga..."
                                className="w-full min-h-[44px] pl-9 pr-3 rounded-xl bg-white/[0.04] border border-white/10 focus:border-amber-400/50 focus:outline-none text-xs text-white placeholder:text-slate-400"
                            />
                        </div>
                    </div>

                    {filteredOffers.length === 0 ? (
                        <EmptyState
                            icon={<Building2 className="w-6 h-6 text-slate-400" />}
                            title="Sin clubes en este filtro"
                            text="Probá otra región o borrá la búsqueda para ver todos los proyectos disponibles."
                        />
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            {filteredOffers.map((offer) => {
                                const alreadyFailed = failedClubIds.includes(offer.club.id);
                                const isGuaranteed = guaranteedClubIds.includes(offer.club.id);
                                const canGuarantee =
                                    offer.access === 'LOCKED' &&
                                    !alreadyFailed &&
                                    !isGuaranteed &&
                                    canUnlockWithFinancialGuarantee(offer.requiredRep, careerReputation);
                                const guaranteeCost = canGuarantee ? getFinancialGuaranteeCost(offer.club) : 0;
                                const canAffordGuarantee = canGuarantee && remainingWealth >= guaranteeCost;
                                const isLocked = (offer.access === 'LOCKED' && !isGuaranteed) || alreadyFailed;

                                return (
                                    <div
                                        key={offer.club.id}
                                        className={`p-3 rounded-2xl border flex items-center justify-between gap-2.5 ${
                                            isLocked && !canGuarantee
                                                ? 'border-white/5 bg-white/[0.01] opacity-60'
                                                : 'border-white/10 bg-white/[0.03] hover:border-amber-400/40'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <div className="w-10 h-10 rounded-xl bg-black/40 border border-white/10 p-1.5 flex items-center justify-center shrink-0">
                                                <TeamLogo team={offer.club} className="w-full h-full object-contain" />
                                            </div>
                                            <div className="min-w-0">
                                                <h5 className="text-xs font-black text-white truncate">{offer.club.name}</h5>
                                                <span className="text-xs text-slate-300 block truncate">
                                                    Caja {formatCurrencyShort(offer.club.budget)} · {offer.reasonTag}
                                                </span>
                                            </div>
                                        </div>

                                        {canGuarantee ? (
                                            <button
                                                type="button"
                                                disabled={!canAffordGuarantee}
                                                onClick={() => handleFinancialGuarantee(offer)}
                                                className={`min-h-[38px] px-2.5 rounded-xl text-xs font-black inline-flex items-center gap-1 shrink-0 ${
                                                    canAffordGuarantee
                                                        ? 'bg-emerald-500/20 border border-emerald-400/45 text-emerald-200 hover:bg-emerald-500/30 cursor-pointer'
                                                        : 'bg-white/5 text-slate-400 opacity-60 cursor-not-allowed'
                                                }`}
                                                title="Usar patrimonio personal como aval financiero ante la Junta"
                                            >
                                                <ShieldCheck className="w-3.5 h-3.5" />
                                                <span>Aval {formatCurrencyShort(guaranteeCost)}</span>
                                            </button>
                                        ) : isLocked ? (
                                            <span className="min-h-[36px] px-2.5 rounded-xl bg-white/5 text-slate-400 text-xs font-bold inline-flex items-center gap-1 shrink-0">
                                                <Lock className="w-3.5 h-3.5" />
                                                <span>{alreadyFailed ? 'Rechazado' : `Rep. ${Math.max(1, offer.requiredRep - 10)}+`}</span>
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => startOfferFlow(offer, isGuaranteed)}
                                                className={`min-h-[38px] px-3 rounded-xl text-xs font-black inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                                                    offer.access === 'DEBATE' || isGuaranteed
                                                        ? 'bg-sky-500/20 border border-sky-400/40 text-sky-200 hover:bg-sky-500/30'
                                                        : 'bg-[var(--apex-gold)] text-slate-950 hover:brightness-110'
                                                }`}
                                            >
                                                <span>{offer.access === 'DEBATE' || isGuaranteed ? 'Postularse' : 'Asumir'}</span>
                                                <ArrowUpRight className="w-3.5 h-3.5" />
                                            </button>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </BottomSheet>
    );
};
