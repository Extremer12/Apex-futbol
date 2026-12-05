import React, { useMemo, useState } from 'react';
import { GameState } from '../../types';
import { Modal } from './Modal';
import {
    buildCareerDossierData,
    DossierAiPersona,
    DossierScope,
    formatDossierForAiMarkdown,
} from '../../services/dossierReportService';
import {
    Briefcase,
    CheckCircle2,
    Copy,
    FileDown,
    Loader2,
    Sparkles,
} from 'lucide-react';
import { useToast } from '../common/ToastProvider';

interface DossierExportModalProps {
    isOpen: boolean;
    gameState: GameState;
    defaultScope?: DossierScope;
    onClose: () => void;
}

const SCOPE_OPTIONS: Array<{ id: DossierScope; label: string; desc: string }> = [
    { id: 'FULL_CAREER', label: 'Carrera y Mundo', desc: 'Todos los ciclos, ligas, copas y récords' },
    { id: 'CURRENT_STINT', label: 'Ciclo Actual', desc: 'Antes vs. Después en tu club vigente' },
    { id: 'LATEST_SEASON', label: 'Última Temp.', desc: 'Resumen focalizado del último año' },
];

const PERSONA_OPTIONS: Array<{ id: DossierAiPersona; label: string; desc: string }> = [
    { id: 'ANALYST', label: 'Auditor Ejecutivo', desc: 'Evaluación rigurosa de gestión y finanzas' },
    { id: 'JOURNALIST', label: 'Periodista Picante', desc: 'Crónica crítica sobre aciertos y polémicas' },
    { id: 'HISTORIAN', label: 'Historiador Mundial', desc: 'Dinastías, batacazos y récords históricos' },
];

export const DossierExportModal: React.FC<DossierExportModalProps> = ({
    isOpen,
    gameState,
    defaultScope = 'FULL_CAREER',
    onClose,
}) => {
    const { showToast } = useToast();
    const [scope, setScope] = useState<DossierScope>(defaultScope);
    const [persona, setPersona] = useState<DossierAiPersona>('ANALYST');
    const [isExportingPdf, setIsExportingPdf] = useState(false);

    const dossier = useMemo(
        () => buildCareerDossierData(gameState, { scope }),
        [gameState, scope]
    );

    const handleExportPdf = async () => {
        if (isExportingPdf) return;
        setIsExportingPdf(true);
        try {
            const { exportCareerDossierPdf } = await import('../../services/dossierPdfGenerator');
            const filename = await exportCareerDossierPdf(dossier, persona);
            showToast(`PDF descargado: ${filename}`, 'success');
        } catch (err) {
            console.error('Error generating Dossier PDF:', err);
            showToast('No se pudo generar el PDF en este dispositivo.', 'error');
        } finally {
            setIsExportingPdf(false);
        }
    };

    const handleCopyAiMarkdown = async () => {
        const md = formatDossierForAiMarkdown(dossier, persona);
        try {
            await navigator.clipboard.writeText(md);
            showToast('Dossier y prompt copiados. ¡Pegalo en tu IA favorita!', 'success');
        } catch {
            // Fallback copy via textarea
            const ta = document.createElement('textarea');
            ta.value = md;
            ta.style.position = 'fixed';
            ta.style.opacity = '0';
            document.body.appendChild(ta);
            ta.select();
            document.execCommand('copy');
            document.body.removeChild(ta);
            showToast('Dossier copiado al portapapeles.', 'success');
        }
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title="Memoria y Balance · Dossier IA"
            maxWidth="max-w-xl"
        >
            <div className="p-4 sm:p-5 space-y-4 overflow-y-auto text-sm text-slate-200">
                {/* President & Club Preview Header */}
                <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 flex items-center gap-3.5">
                    <div className="w-14 h-14 rounded-2xl bg-[#0D1220] border-2 border-[var(--apex-gold)]/50 p-0.5 flex items-center justify-center overflow-hidden shrink-0">
                        {dossier.president.photo ? (
                            <img
                                src={dossier.president.photo}
                                alt={dossier.president.name}
                                className="w-full h-full object-cover rounded-xl"
                            />
                        ) : (
                            <Briefcase className="w-6 h-6 text-[var(--apex-gold)]" />
                        )}
                    </div>
                    <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                            <Sparkles className="w-3.5 h-3.5 text-[var(--apex-gold)] shrink-0" />
                            <span className="text-[10px] font-black uppercase tracking-wider text-[var(--apex-gold)]">
                                Listo para ChatGPT · Gemini · Claude
                            </span>
                        </div>
                        <h3 className="text-base font-black text-white truncate">
                            {dossier.president.name}
                        </h3>
                        <p className="text-[11px] text-slate-400 truncate">
                            {dossier.currentClub.name} · Temp. {dossier.season} · {dossier.seasons.length} temp. archivada(s) · {dossier.worldRecords.topTransfersAllTime.length} fichajes récord
                        </p>
                    </div>
                </div>

                {/* Scope Selector */}
                <div className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                        1. Alcance del Informe
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {SCOPE_OPTIONS.map(opt => {
                            const active = scope === opt.id;
                            return (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setScope(opt.id)}
                                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                                        active
                                            ? 'bg-[var(--apex-gold)]/12 border-[var(--apex-gold)] text-white'
                                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.06]'
                                    }`}
                                >
                                    <div className="text-xs font-black">{opt.label}</div>
                                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{opt.desc}</div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* AI Persona Selector */}
                <div className="space-y-1.5">
                    <span className="text-[10px] font-black uppercase tracking-wider text-slate-400 block">
                        2. Enfoque sugerido para la IA
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        {PERSONA_OPTIONS.map(opt => {
                            const active = persona === opt.id;
                            return (
                                <button
                                    key={opt.id}
                                    type="button"
                                    onClick={() => setPersona(opt.id)}
                                    className={`p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                                        active
                                            ? 'bg-sky-500/15 border-sky-400 text-white'
                                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:bg-white/[0.06]'
                                    }`}
                                >
                                    <div className="text-xs font-black">{opt.label}</div>
                                    <div className="text-[10px] text-slate-400 mt-0.5 leading-snug">{opt.desc}</div>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Included Content Summary */}
                <div className="p-3 rounded-xl bg-white/[0.02] border border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px] text-slate-300">
                    {[
                        'Nombre y foto oficial del presidente',
                        'Auditoría Antes vs. Después del club',
                        'Campeones de las 26 ligas y todas las copas',
                        'Ascensos, descensos y retiros de leyendas',
                        'Balón de Oro, Bota de Oro y figuras',
                        'Récords de fichajes y Libro Mayor',
                    ].map(item => (
                        <div key={item} className="flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                            <span className="truncate">{item}</span>
                        </div>
                    ))}
                </div>

                {/* Action Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                    <button
                        type="button"
                        onClick={handleExportPdf}
                        disabled={isExportingPdf}
                        className="h-11 px-4 rounded-xl bg-[var(--apex-gold)] hover:bg-[var(--apex-gold-light)] text-slate-950 font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
                    >
                        {isExportingPdf ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span>Generando PDF...</span>
                            </>
                        ) : (
                            <>
                                <FileDown className="w-4 h-4" />
                                <span>Descargar Dossier PDF</span>
                            </>
                        )}
                    </button>

                    <button
                        type="button"
                        onClick={handleCopyAiMarkdown}
                        className="h-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                        <Copy className="w-4 h-4 text-sky-400" />
                        <span>Copiar para IA</span>
                    </button>
                </div>
            </div>
        </Modal>
    );
};
