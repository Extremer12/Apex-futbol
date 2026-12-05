import React from 'react';
import { Coach } from '../../../../types';
import { FormationKey, PitchTheme, FORMATION_SLOTS } from '../TacticalLineupView';
import { RotateCcw, Sparkles, RefreshCw, Users } from 'lucide-react';

interface TacticsControlsBarProps {
    coach?: Coach;
    selectedFormation: FormationKey;
    defaultFormation: FormationKey;
    pitchTheme: PitchTheme;
    hasCustomEdits: boolean;
    autoRotateTired: boolean;
    onFormationChange: (formation: FormationKey) => void;
    onPitchThemeChange: (theme: PitchTheme) => void;
    onResetToCoachXI: () => void;
    onBestXI: () => void;
    onRotateTired: () => void;
    onAlternativeXI: () => void;
    onToggleAutoRotateTired: (enabled: boolean) => void;
}

export const TacticsControlsBar: React.FC<TacticsControlsBarProps> = React.memo(({
    coach,
    selectedFormation,
    defaultFormation,
    pitchTheme,
    hasCustomEdits,
    autoRotateTired,
    onFormationChange,
    onPitchThemeChange,
    onResetToCoachXI,
    onBestXI,
    onRotateTired,
    onAlternativeXI,
    onToggleAutoRotateTired,
}) => {
    const isCoachScheme = selectedFormation === defaultFormation;

    return (
        <div className="apex-card p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <h2 className="text-sm font-black text-white truncate">
                            {coach?.name || 'Director Técnico'}
                        </h2>
                        <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold shrink-0 ${isCoachScheme
                            ? 'bg-emerald-500/10 text-emerald-400'
                            : 'bg-amber-500/10 text-amber-300'
                            }`}>
                            {isCoachScheme ? 'Esquema del DT' : 'Personalizado'}
                        </span>
                    </div>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                        Estilo {coach?.style || 'Equilibrado'} · Base {coach?.preferredFormation || '4-4-2'}
                    </p>
                </div>

                <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
                    <select
                        aria-label="Esquema táctico"
                        value={selectedFormation}
                        onChange={(e) => onFormationChange(e.target.value as FormationKey)}
                        className="h-10 px-3 rounded-xl bg-[#0D1220] border border-white/10 text-white text-xs font-bold focus:outline-none focus:border-[var(--apex-gold)]/60 flex-1 sm:flex-initial"
                    >
                        {(Object.keys(FORMATION_SLOTS) as FormationKey[]).map(form => (
                            <option key={form} value={form} className="bg-[#0D1220] text-white">
                                {form}{form === defaultFormation ? ' (DT)' : ''}
                            </option>
                        ))}
                    </select>

                    <select
                        aria-label="Estilo de cancha"
                        value={pitchTheme}
                        onChange={(e) => onPitchThemeChange(e.target.value as PitchTheme)}
                        className="h-10 px-3 rounded-xl bg-[#0D1220] border border-white/10 text-slate-200 text-xs font-bold focus:outline-none focus:border-[var(--apex-gold)]/60 flex-1 sm:flex-initial"
                    >
                        <option value="simple-svg" className="bg-[#0D1220] text-white">Césped</option>
                        <option value="coach-table-svg" className="bg-[#0D1220] text-white">Pizarra</option>
                        <option value="emerald-turf" className="bg-[#0D1220] text-white">Oscuro</option>
                    </select>

                    {(hasCustomEdits || !isCoachScheme) && (
                        <button
                            type="button"
                            onClick={onResetToCoachXI}
                            className="h-10 px-3 rounded-xl bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-bold flex items-center justify-center gap-1.5 shrink-0"
                            title="Restaurar el once sugerido por el DT"
                        >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>Restaurar</span>
                        </button>
                    )}
                </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/5">
                <div className="flex flex-wrap items-center gap-1.5">
                    <button
                        type="button"
                        onClick={onBestXI}
                        className="h-8 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-100 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Armar el mejor once disponible para el esquema actual"
                    >
                        <Sparkles className="w-3.5 h-3.5 text-[var(--apex-gold)]" />
                        <span>Mejor XI</span>
                    </button>
                    <button
                        type="button"
                        onClick={onRotateTired}
                        className="h-8 px-2.5 rounded-lg bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/25 text-emerald-300 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Reemplazar titulares cansados (<76% o 3+ partidos seguidos) por suplentes frescos"
                    >
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>Rotar Cansados</span>
                    </button>
                    <button
                        type="button"
                        onClick={onAlternativeXI}
                        className="h-8 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-slate-200 text-[11px] font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                        title="Priorizar suplentes descansados para cuidar titulares"
                    >
                        <Users className="w-3.5 h-3.5 text-sky-400" />
                        <span>XI Alternativo</span>
                    </button>
                </div>

                <label className="flex items-center gap-2 text-[11px] font-semibold text-slate-300 cursor-pointer select-none">
                    <input
                        type="checkbox"
                        checked={autoRotateTired}
                        onChange={(e) => onToggleAutoRotateTired(e.target.checked)}
                        className="w-4 h-4 accent-emerald-500 rounded cursor-pointer"
                    />
                    <span>Auto-rotar agotados (&lt;65%)</span>
                </label>
            </div>
        </div>
    );
});
