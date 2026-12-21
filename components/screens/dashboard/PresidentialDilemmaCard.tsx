import React from 'react';
import { PresidentialDilemma } from '../../../types';
import { ShieldAlert, Sparkles, Briefcase, Users, ChevronRight } from 'lucide-react';

interface PresidentialDilemmaCardProps {
    dilemma: PresidentialDilemma;
    onChoose: (choiceId: string) => void;
}

export const PresidentialDilemmaCard: React.FC<PresidentialDilemmaCardProps> = ({ dilemma, onChoose }) => {
    const getCategoryIcon = () => {
        switch (dilemma.category) {
            case 'sporting': return <ShieldAlert className="w-4 h-4 text-amber-400" />;
            case 'academy': return <Sparkles className="w-4 h-4 text-emerald-400" />;
            case 'market': return <Briefcase className="w-4 h-4 text-sky-400" />;
            default: return <Users className="w-4 h-4 text-amber-400" />;
        }
    };

    return (
        <section
            aria-label="Dilema Presidencial Semanal"
            className="apex-card border border-amber-500/30 bg-gradient-to-br from-[#12192b] via-[#0c1220] to-[#080d17] p-4 sm:p-5 rounded-2xl shadow-lg space-y-3.5"
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                    <div className="w-8 h-8 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                        {getCategoryIcon()}
                    </div>
                    <div>
                        <span className="text-xs font-black uppercase tracking-wider text-amber-300 block">
                            Decisión Presidencial · Semana {dilemma.createdWeek}
                        </span>
                        <h3 className="text-sm sm:text-base font-black text-white leading-tight">
                            {dilemma.title}
                        </h3>
                    </div>
                </div>
                <span className="text-xs font-semibold text-slate-300 bg-white/5 px-2.5 py-1 rounded-full border border-white/10">
                    {dilemma.subtitle}
                </span>
            </div>

            <p className="text-xs sm:text-sm text-slate-200 leading-relaxed">
                {dilemma.description}
            </p>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 pt-1">
                {dilemma.choices.map((choice) => (
                    <button
                        key={choice.id}
                        type="button"
                        onClick={() => onChoose(choice.id)}
                        className="text-left p-3 rounded-xl bg-white/[0.04] hover:bg-amber-500/10 border border-white/10 hover:border-amber-400/50 transition-all cursor-pointer group flex flex-col justify-between gap-1.5"
                    >
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white group-hover:text-amber-200 leading-snug">
                                {choice.label}
                            </span>
                            <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-amber-300 shrink-0" />
                        </div>
                        <span className="text-xs font-semibold text-slate-300">
                            {choice.impactHint}
                        </span>
                    </button>
                ))}
            </div>
        </section>
    );
};
