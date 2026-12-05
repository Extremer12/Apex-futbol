import {
    CareerDossierData,
    DossierAiPersona,
    getAiPersonaInstruction,
} from './dossierReportService';
import { formatCurrencyShort } from '../utils';

/**
 * Replaces characters outside WinAnsi/ISO-8859-1 (emojis, decorative arrows)
 * so jsPDF's built-in Helvetica renders 100% clean, AI-readable vector text.
 */
function sanitizePdfText(raw: string): string {
    return (raw || '')
        .replace(/€/g, 'EUR ')
        .replace(/↔/g, '<->')
        .replace(/→|➔/g, '->')
        .replace(/⬆️/g, '^')
        .replace(/⬇️/g, 'v')
        .replace(/º/g, 'o')
        .replace(/ª/g, 'a')
        .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Normalizes any browser DataURL/image URL (PNG/JPEG/WebP/SVG) into a clean JPEG DataURL
 * safe for jsPDF.addImage(). Returns null if running headless or image fails to load.
 */
async function resolvePresidentPhotoAsJpeg(src?: string): Promise<string | null> {
    if (!src || typeof window === 'undefined' || typeof document === 'undefined') return null;

    // Fast path for clean JPEG/PNG DataURLs
    if (src.startsWith('data:image/jpeg;base64,') || src.startsWith('data:image/jpg;base64,') || src.startsWith('data:image/png;base64,')) {
        return src;
    }

    return new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        const timer = window.setTimeout(() => resolve(null), 2500);
        img.onload = () => {
            window.clearTimeout(timer);
            try {
                const canvas = document.createElement('canvas');
                const size = 256;
                canvas.width = size;
                canvas.height = size;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    resolve(null);
                    return;
                }
                ctx.fillStyle = '#0B1222';
                ctx.fillRect(0, 0, size, size);
                const scale = Math.max(size / Math.max(1, img.width), size / Math.max(1, img.height));
                const drawW = img.width * scale;
                const drawH = img.height * scale;
                ctx.drawImage(img, (size - drawW) / 2, (size - drawH) / 2, drawW, drawH);
                resolve(canvas.toDataURL('image/jpeg', 0.88));
            } catch {
                resolve(null);
            }
        };
        img.onerror = () => {
            window.clearTimeout(timer);
            resolve(null);
        };
        img.src = src;
    });
}

export async function exportCareerDossierPdf(
    dossier: CareerDossierData,
    persona: DossierAiPersona = 'ANALYST'
): Promise<string> {
    const [{ jsPDF }, photoDataUrl] = await Promise.all([
        import('jspdf'),
        resolvePresidentPhotoAsJpeg(dossier.president.photo),
    ]);

    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const pageW = 210;
    const pageH = 297;
    const marginX = 14;
    const contentW = pageW - marginX * 2;
    let y = 16;

    const ensureSpace = (neededMm: number) => {
        if (y + neededMm > pageH - 18) {
            doc.addPage();
            y = 18;
        }
    };

    const drawSectionHeader = (title: string) => {
        ensureSpace(14);
        doc.setFillColor(14, 21, 39);
        doc.roundedRect(marginX, y, contentW, 8, 1.5, 1.5, 'F');
        doc.setFillColor(245, 158, 11);
        doc.rect(marginX, y, 2.2, 8, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(255, 226, 122);
        doc.text(sanitizePdfText(title), marginX + 5, y + 5.4);
        y += 11.5;
    };

    const drawWrappedParagraph = (text: string, fontSize = 8.8, color: [number, number, number] = [40, 48, 65], indent = 0) => {
        const clean = sanitizePdfText(text);
        if (!clean) return;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(fontSize);
        doc.setTextColor(...color);
        const lines = doc.splitTextToSize(clean, contentW - indent);
        const lineH = fontSize * 0.45;
        ensureSpace(lines.length * lineH + 2);
        doc.text(lines, marginX + indent, y);
        y += lines.length * lineH + 2;
    };

    const drawKeyValueRow = (label: string, value: string, highlight = false) => {
        ensureSpace(6);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(71, 85, 105);
        doc.text(sanitizePdfText(label), marginX + 2, y);
        doc.setFont('helvetica', highlight ? 'bold' : 'normal');
        doc.setTextColor(15, 23, 42);
        const valLines = doc.splitTextToSize(sanitizePdfText(value), contentW - 56);
        doc.text(valLines, marginX + 54, y);
        y += Math.max(5.2, valLines.length * 4.2);
    };

    // ================= COVER HEADER =================
    doc.setFillColor(10, 15, 30);
    doc.rect(0, 0, pageW, 54, 'F');
    doc.setFillColor(245, 158, 11);
    doc.rect(0, 52.5, pageW, 1.5, 'F');

    // President Photo Frame (Top-Left of Cover)
    const photoX = marginX;
    const photoY = 10;
    const photoSize = 32;
    doc.setFillColor(22, 32, 56);
    doc.setDrawColor(245, 158, 11);
    doc.setLineWidth(0.7);
    doc.roundedRect(photoX, photoY, photoSize, photoSize, 2.5, 2.5, 'FD');

    if (photoDataUrl) {
        try {
            const imgType = photoDataUrl.includes('image/png') ? 'PNG' : 'JPEG';
            doc.addImage(photoDataUrl, imgType, photoX + 0.8, photoY + 0.8, photoSize - 1.6, photoSize - 1.6);
        } catch {
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(14);
            doc.setTextColor(255, 201, 64);
            const initials = dossier.president.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'PR';
            doc.text(initials, photoX + photoSize / 2, photoY + 18, { align: 'center' });
        }
    } else {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(14);
        doc.setTextColor(255, 201, 64);
        const initials = dossier.president.name.split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'PR';
        doc.text(initials, photoX + photoSize / 2, photoY + 18, { align: 'center' });
        doc.setFontSize(6.5);
        doc.setTextColor(148, 163, 184);
        doc.text('PRESIDENTE', photoX + photoSize / 2, photoY + 25, { align: 'center' });
    }

    const headerTextX = photoX + photoSize + 6;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(255, 201, 64);
    doc.text('APEX FUTBOL · MEMORIA Y BALANCE OFICIAL PARA AUDITORIA IA', headerTextX, 14);

    doc.setFontSize(17);
    doc.setTextColor(255, 255, 255);
    doc.text(sanitizePdfText(dossier.president.name), headerTextX, 22);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(203, 213, 225);
    doc.text(
        sanitizePdfText(`Presidente de ${dossier.currentClub.name} · Temp. ${dossier.season} (Sem. ${dossier.currentWeek})`),
        headerTextX,
        28.5
    );

    doc.setFontSize(8.2);
    doc.setTextColor(148, 163, 184);
    doc.text(
        sanitizePdfText(
            `${dossier.president.nationality}${dossier.president.age ? ` · ${dossier.president.age} años` : ''} · Estilo: ${dossier.president.style} · Nivel ${dossier.president.level} (${dossier.president.levelTitle})`
        ),
        headerTextX,
        34.5
    );
    doc.text(
        sanitizePdfText(
            `Carrera: ${dossier.president.totalMatches} PJ (${dossier.president.wins}G-${dossier.president.draws}E-${dossier.president.losses}P · ${dossier.president.winRate}% ef.) · ${dossier.president.careerTrophiesCount} titulos · Emitido: ${dossier.generatedAt}`
        ),
        headerTextX,
        40.5
    );

    y = 62;

    // ================= SECTION 1: BEFORE VS AFTER & PALMARES =================
    drawSectionHeader(`1. HERENCIA RECIBIDA VS. LEGADO ACTUAL (${dossier.currentClub.name})`);

    if (dossier.currentClub.inheritedHonours) {
        const h = dossier.currentClub.inheritedHonours;
        drawKeyValueRow(
            'Palmares Previo',
            `${h.totalOfficialTitles} titulos oficiales antes de asumir (${h.highlights.slice(0, 6).join(', ')})`
        );
    }
    drawKeyValueRow(
        'Titulos en tu Ciclo',
        dossier.currentClub.trophiesWonInCycle.length > 0
            ? dossier.currentClub.trophiesWonInCycle.map(t => `${t.name} (T.${t.season})`).join(' · ')
            : 'Sin titulos oficiales en este ciclo todavia',
        dossier.currentClub.trophiesWonInCycle.length > 0
    );
    drawKeyValueRow(
        'Politica y FFP',
        `Confianza Junta: ${dossier.currentClub.boardConfidence}% · Aprobacion Socios: ${dossier.currentClub.fanApproval}% · Fair Play: ${dossier.currentClub.ffpStatus} (${dossier.currentClub.ffpRatioPct}% masa/ingresos)`
    );
    y += 2;

    // Table Header: Before vs After
    ensureSpace(12);
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y, contentW, 6.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(30, 41, 59);
    doc.text('INDICADOR', marginX + 2, y + 4.4);
    doc.text('AL ASUMIR', marginX + 66, y + 4.4);
    doc.text('ACTUALIDAD', marginX + 108, y + 4.4);
    doc.text('VARIACION', marginX + 148, y + 4.4);
    y += 8.2;

    dossier.currentClub.beforeAfterRows.forEach((row, idx) => {
        ensureSpace(6.5);
        if (idx % 2 === 1) {
            doc.setFillColor(248, 250, 252);
            doc.rect(marginX, y - 3.8, contentW, 5.8, 'F');
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.2);
        doc.setTextColor(30, 41, 59);
        doc.text(sanitizePdfText(row.label), marginX + 2, y);
        doc.setFont('helvetica', 'normal');
        doc.setTextColor(71, 85, 105);
        doc.text(sanitizePdfText(row.before), marginX + 66, y);
        doc.setFont('helvetica', 'bold');
        doc.setTextColor(15, 23, 42);
        doc.text(sanitizePdfText(row.after), marginX + 108, y);
        doc.text(sanitizePdfText(row.delta), marginX + 148, y);
        y += 5.8;
    });
    y += 4;

    if (dossier.pastStints.length > 0) {
        drawSectionHeader('2. HISTORIAL DE CICLOS ANTERIORES EN OTROS CLUBES');
        dossier.pastStints.forEach(s => {
            drawWrappedParagraph(
                `${s.clubName} (Temp. ${s.startSeason}-${s.endSeason || '?'} · ${s.status}): ${s.wins}G-${s.draws}E-${s.losses}P (${s.winPercentage}%), ${s.trophiesWon.length} titulos [${s.trophiesWon.join(', ') || 'Ninguno'}]${s.baseline ? ` | Caja inicio: ${formatCurrencyShort(s.baseline.initialBalance)} -> Cierre: ${formatCurrencyShort(s.finalBalance ?? 0)}` : ''}`,
                8.5
            );
        });
        y += 2;
    }

    // ================= SECTION 3: SEASON-BY-SEASON WORLD CHRONICLE =================
    drawSectionHeader(`3. ANUARIO DE TEMPORADAS Y CAMPEONES DEL MUNDO (${dossier.seasons.length} archivadas)`);

    if (dossier.seasons.length === 0) {
        drawWrappedParagraph(
            `Temporada ${dossier.season} en curso (Semana ${dossier.currentWeek}). Posicion actual en liga: ${dossier.currentClub.liveStandingsPosition || '-'}o puesto (${dossier.currentClub.liveStandingsPoints ?? 0} pts).${dossier.currentClub.liveTopScorer ? ` Goleador actual del plantel: ${dossier.currentClub.liveTopScorer.name} (${dossier.currentClub.liveTopScorer.goals} goles).` : ''} Al finalizar la primera temporada, este anuario incluira todas las tablas finales, ascensos, descensos y premios individuales.`,
            8.8
        );
    } else {
        dossier.seasons.forEach(rec => {
            ensureSpace(22);
            doc.setFillColor(241, 245, 249);
            doc.roundedRect(marginX, y, contentW, 7, 1, 1, 'F');
            doc.setFont('helvetica', 'bold');
            doc.setFontSize(9.5);
            doc.setTextColor(15, 23, 42);
            doc.text(
                sanitizePdfText(`TEMPORADA ${rec.season} · ${rec.userTeamName} (${rec.leagueName}) — ${rec.userPosition}o puesto (${rec.userPoints} pts)`),
                marginX + 3,
                y + 4.8
            );
            y += 9.5;

            drawKeyValueRow(
                'Resumen Club',
                `${rec.userWon}G ${rec.userDrawn}E ${rec.userLost}P · Cierre de caja: ${formatCurrencyShort(rec.endBalance)}${rec.userClubAwards?.topScorer ? ` · Goleador club: ${rec.userClubAwards.topScorer.name} (${rec.userClubAwards.topScorer.goals})` : ''}`
            );

            if (rec.ballonDorWinner || rec.goldenBootWinner) {
                drawKeyValueRow(
                    'Premios Mundiales',
                    `Balon de Oro: ${rec.ballonDorWinner ? `${rec.ballonDorWinner.name} (${rec.ballonDorWinner.teamName}, ${rec.ballonDorWinner.rating} OVR)` : 'N/D'} | Bota de Oro: ${rec.goldenBootWinner ? `${rec.goldenBootWinner.name} (${rec.goldenBootWinner.teamName}, ${rec.goldenBootWinner.goals} goles)` : 'N/D'}`,
                    true
                );
            }

            if (rec.cupWinners?.length) {
                drawWrappedParagraph(
                    `Campeones de Copas: ${rec.cupWinners.map(c => `${c.cupName}: ${c.winnerName}`).join(' · ')}`,
                    8.3,
                    [30, 41, 59],
                    2
                );
            }

            if (rec.leagueChampions?.length) {
                drawWrappedParagraph(
                    `Campeones de Ligas Mundiales: ${rec.leagueChampions.map(l => `${l.leagueName}: ${l.champion}${l.runnerUp ? ` (Sub: ${l.runnerUp})` : ''}`).join(' | ')}`,
                    8.2,
                    [51, 65, 85],
                    2
                );
            } else {
                drawKeyValueRow('Campeon de Liga', rec.leagueChampion);
            }

            if (rec.promotionRelegationMap?.length) {
                drawWrappedParagraph(
                    `Ascensos y Descensos: ${rec.promotionRelegationMap.map(pr => `${pr.leagueName} [+${pr.promoted.join(', ') || '-'} / -${pr.relegated.join(', ') || '-'}]`).join(' | ')}`,
                    8.1,
                    [71, 85, 105],
                    2
                );
            } else if (rec.promotedTeams?.length || rec.relegatedTeams?.length) {
                drawWrappedParagraph(
                    `Ascensos: ${rec.promotedTeams.join(', ') || '-'} | Descensos: ${rec.relegatedTeams.join(', ') || '-'}`,
                    8.1,
                    [71, 85, 105],
                    2
                );
            }

            if (rec.worldTransfers?.length) {
                drawWrappedParagraph(
                    `Fichajes Destacados (${rec.season}): ${rec.worldTransfers.slice(0, 8).map(t => `${t.playerName} (${t.rating}) ${t.fromTeam} -> ${t.toTeam} (${formatCurrencyShort(t.fee)})${t.isUserClub ? ' [TU CLUB]' : ''}`).join(' · ')}`,
                    8.1,
                    [30, 64, 175],
                    2
                );
            }

            if (rec.retiredLegends?.length) {
                drawWrappedParagraph(
                    `Retiros de Leyendas: ${rec.retiredLegends.slice(0, 6).map(r => `${r.name} (${r.teamName}, ${r.age} años, ${r.rating})`).join(' · ')}`,
                    8.0,
                    [100, 116, 139],
                    2
                );
            }
            y += 2.5;
        });
    }

    // ================= SECTION 4: WORLD RECORDS & HALL OF FAME =================
    drawSectionHeader('4. RECORDS HISTORICOS DEL MUNDO FICTICIO Y SALON DE LA FAMA');

    if (dossier.worldRecords.topTransfersAllTime.length > 0) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(15, 23, 42);
        ensureSpace(7);
        doc.text('Ranking Historico de Fichajes Mas Caros:', marginX + 2, y);
        y += 5;

        dossier.worldRecords.topTransfersAllTime.slice(0, 12).forEach((t, idx) => {
            drawWrappedParagraph(
                `${idx + 1}. ${t.playerName} (${t.rating} OVR): ${t.fromTeam} -> ${t.toTeam} | ${formatCurrencyShort(t.fee)} (Temp. ${t.season})${t.isUserClub ? ' [TU CLUB]' : ''}`,
                8.2,
                t.isUserClub ? [180, 83, 9] : [30, 41, 59],
                3
            );
        });
    } else {
        drawWrappedParagraph('Aun no hay fichajes millonarios registrados en el archivo mundial de esta partida.');
    }

    if (dossier.worldRecords.dynastyLeaders.length > 0) {
        ensureSpace(10);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.8);
        doc.setTextColor(15, 23, 42);
        doc.text('Dinastias Mundiales (Clubes Mas Ganadores en la Partida):', marginX + 2, y);
        y += 5;
        drawWrappedParagraph(
            dossier.worldRecords.dynastyLeaders
                .slice(0, 10)
                .map((d, i) => `${i + 1}. ${d.clubName}: ${d.totalTitles} titulos (${d.leagueTitles} ligas, ${d.cupTitles} copas)`)
                .join(' · '),
            8.2,
            [30, 41, 59],
            3
        );
    }

    if (dossier.worldRecords.ballonDorHistory.length > 0) {
        drawWrappedParagraph(
            `Palmares Balon de Oro: ${dossier.worldRecords.ballonDorHistory.map(b => `T.${b.season}: ${b.playerName} (${b.teamName}, ${b.rating})`).join(' · ')}`,
            8.2,
            [120, 53, 15],
            2
        );
    }

    if (dossier.currentClub.recentLedger.length > 0) {
        drawSectionHeader('5. EXTRACTO DEL LIBRO MAYOR CONTABLE DEL CLUB');
        dossier.currentClub.recentLedger.slice(0, 8).forEach(entry => {
            drawWrappedParagraph(
                `Sem. ${entry.week} (${entry.date}) · ${entry.label}: ${entry.amount >= 0 ? '+' : ''}${formatCurrencyShort(entry.amount)} (Saldo: ${formatCurrencyShort(entry.balanceAfter)})`,
                8.0,
                entry.amount >= 0 ? [6, 95, 70] : [159, 18, 57],
                2
            );
        });
    }

    // ================= SECTION 6: AI PROMPT GUIDE =================
    drawSectionHeader('6. GUIA DE ANALISIS PARA INTELIGENCIA ARTIFICIAL');
    drawWrappedParagraph(getAiPersonaInstruction(persona), 8.6, [30, 41, 59], 2);

    // Running Footers on every page
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
        doc.setPage(i);
        doc.setDrawColor(226, 232, 240);
        doc.line(marginX, pageH - 12, pageW - marginX, pageH - 12);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(
            sanitizePdfText(`Apex Futbol · Memoria Presidencial de ${dossier.president.name} (${dossier.currentClub.name})`),
            marginX,
            pageH - 7
        );
        doc.text(`Pagina ${i} de ${pageCount}`, pageW - marginX, pageH - 7, { align: 'right' });
    }

    const safeClub = dossier.currentClub.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    const safePres = dossier.president.name.replace(/[^a-zA-Z0-9_-]+/g, '_');
    const filename = `Dossier_Apex_${safeClub}_${safePres}_T${dossier.season}.pdf`;
    doc.save(filename);
    return filename;
}
