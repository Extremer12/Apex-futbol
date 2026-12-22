import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { initializeGame } from '../../services/gameFactory';
import { buildCareerDossierData, formatDossierForAiMarkdown } from '../../services/dossierReportService';

test('DOSSIER IA: incluye copas recientemente ganadas en la temporada actual aunque aún no se haya archivado', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const state = initializeGame({ selectedTeam: boca });
    state.cups.copaArgentina = {
        ...state.cups.copaArgentina!,
        winnerId: boca.id,
        phase: 'finished',
    };
    state.cups.copaLibertadores = {
        ...state.cups.copaLibertadores,
        winnerId: boca.id,
        phase: 'finished',
    };

    const dossier = buildCareerDossierData(state, { scope: 'LATEST_SEASON' });
    assert.ok(
        dossier.currentSeasonCupWinners.some(c => c.cupName === state.cups.copaArgentina!.name && c.isUserClub),
        'Copa Argentina ganada debe figurar en currentSeasonCupWinners'
    );
    assert.ok(
        dossier.currentClub.trophiesWonInCycle.some(t => t.name === state.cups.copaLibertadores.name),
        'Copa Libertadores ganada debe figurar en trophiesWonInCycle'
    );

    const md = formatDossierForAiMarkdown(dossier, 'ANALYST');
    assert.ok(md.includes('Copa Argentina'), 'Markdown debe mencionar Copa Argentina');
    assert.ok(md.includes('Copa Libertadores'), 'Markdown debe mencionar Copa Libertadores');
});
