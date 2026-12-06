import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { gameReducer } from '../../state/reducer';
import {
    buildCareerDossierData,
    formatDossierForAiMarkdown,
} from '../../services/dossierReportService';
import { simulateAITransferWindow } from '../../services/squadProgressionService';
import { getClubHistoricalHonours } from '../../data/historicalHonours';

test('Presidential Dossier & World Yearbook — Baseline Before/After, President Photo, World Records & AI Markdown', () => {
    const boca = TEAMS.find(t => t.id === 701) || TEAMS[0];
    const mockPhoto = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

    let state = initializeGame({
        selectedTeam: boca,
        playerProfile: {
            name: 'Julián Riquelme',
            firstName: 'Julián',
            lastName: 'Riquelme',
            nationality: 'Argentina',
            age: 41,
            style: 'Galáctico',
            photo: mockPhoto,
            gameMode: 'REALISTIC',
        },
    });

    assert.ok(state.currentStintBaseline, 'Captures Day-1 club baseline snapshot on initializeGame');
    assert.equal(state.currentStintBaseline!.clubId, boca.id);
    assert.equal(state.currentStintBaseline!.startSeason, 2026);
    assert.ok(state.currentStintBaseline!.historicalTitlesBefore >= 0);

    // Mutate state cleanly: win a trophy, execute a blockbuster transfer record, and archive a complete SeasonHistoryRecord
    const buyer = state.allTeams.find(t => t.id !== state.team.id)!;
    const starForSale = state.team.squad[0];
    state = {
        ...state,
        team: {
            ...state.team,
            trophyCabinet: [{ id: 'tr_lib_2026', name: 'Copa Libertadores', season: 2026, type: 'cup' }],
        },
        finances: {
            ...state.finances,
            balance: state.finances.balance + 25_000_000,
        },
        seasonHistory: [
            {
                season: 2026,
                leagueId: LeagueId.LIGA_ARGENTINA,
                leagueName: 'Liga Argentina',
                userTeamId: boca.id,
                userTeamName: boca.name,
                userPosition: 1,
                userPoints: 62,
                userWon: 19,
                userDrawn: 5,
                userLost: 4,
                leagueChampion: boca.name,
                cupWinners: [
                    { cupName: 'Copa Libertadores', winnerName: boca.name },
                    { cupName: 'UEFA Champions League', winnerName: 'Real Madrid' },
                ],
                ballonDorWinner: { name: 'Kylian Mbappé', teamName: 'Real Madrid', rating: 92 },
                goldenBootWinner: { name: 'Erling Haaland', teamName: 'Man City', goals: 34 },
                promotedTeams: ['Ferro Carril Oeste', 'San Martín (T)'],
                relegatedTeams: ['Aldosivi', 'Sarmiento'],
                endBalance: state.finances.balance + 25_000_000,
                leagueChampions: [
                    { leagueId: 'LIGA_ARGENTINA', leagueName: 'Liga Argentina', champion: boca.name, runnerUp: 'River Plate', points: 62 },
                    { leagueId: 'PREMIER_LEAGUE', leagueName: 'Premier League', champion: 'Manchester City', runnerUp: 'Arsenal', points: 89 },
                ],
                promotionRelegationMap: [
                    { leagueName: 'Liga Argentina', promoted: ['Ferro Carril Oeste'], relegated: ['Aldosivi'] },
                    { leagueName: 'Premier League', promoted: ['Leeds United', 'Burnley'], relegated: ['Southampton', 'Ipswich'] },
                ],
                worldTransfers: [
                    { season: 2026, playerName: 'Vinícius Jr.', rating: 91, fromTeam: 'Real Madrid', toTeam: 'PSG', fee: 165_000_000, isUserClub: false },
                ],
                retiredLegends: [
                    { name: 'Luka Modrić', teamName: 'Real Madrid', age: 40, rating: 81 },
                ],
            },
        ],
    };

    state = gameReducer(state, {
        type: 'ADD_OFFER',
        payload: {
            id: 'offer_dossier_record',
            playerId: starForSale.id,
            offeringTeamId: buyer.id,
            offerValue: 45_000_000,
            message: 'Oferta récord',
        },
    })!;
    state = gameReducer(state, {
        type: 'ACCEPT_OFFER',
        payload: { offerId: 'offer_dossier_record' },
    })!;

    assert.ok(
        (state.worldTransferRecords || []).some(w => w.playerName === starForSale.name && w.fee === 45_000_000 && w.isUserClub),
        'Records user club blockbuster transfer in worldTransferRecords'
    );

    const dossier = buildCareerDossierData(state, { scope: 'FULL_CAREER' });
    assert.equal(dossier.president.name, 'Julián Riquelme');
    assert.equal(dossier.president.photo, mockPhoto, 'Preserves uploaded president photo DataURL');
    assert.ok(dossier.currentClub.beforeAfterRows.length >= 6, 'Generates Before vs After comparison rows');
    assert.equal(dossier.worldRecords.topTransfersAllTime[0].playerName, 'Vinícius Jr.', 'Ranks all-time costliest fictional world transfer first');
    assert.equal(dossier.worldRecords.topTransfersAllTime[0].fee, 165_000_000);
    assert.ok(dossier.worldRecords.dynastyLeaders.some(d => d.clubName === boca.name && d.totalTitles >= 2));
    assert.equal(dossier.worldRecords.ballonDorHistory[0].playerName, 'Kylian Mbappé');

    const md = formatDossierForAiMarkdown(dossier, 'HISTORIAN');
    assert.ok(md.includes('Julián Riquelme'), 'Markdown contains president name');
    assert.ok(md.includes('Herencia Recibida') || md.includes('HERENCIA RECIBIDA'), 'Markdown contains Before vs After audit');
    assert.ok(md.includes('Aldosivi'), 'Markdown contains relegated teams');
    assert.ok(md.includes('Vinícius Jr.'), 'Markdown contains world record transfers');
    assert.ok(md.includes('Kylian Mbappé'), 'Markdown contains Ballon dOr winner');
    assert.ok(md.includes('Manchester City'), 'Markdown contains global league champions');
});

test('Audit Calibration — Inherited 0-baseline fallback, Active AI Marquee Transfers & Live Worker Transfer Records', () => {
    const boca = TEAMS.find(t => t.id === 701) || TEAMS[0];
    let state = initializeGame({
        selectedTeam: boca,
        playerProfile: { name: 'Auditor Calibración', gameMode: 'REALISTIC' },
    });

    // 1. Even if a loaded save had historicalTitlesBefore = 0 on baseline, dossier restores club's true historical titles
    const expectedHonours = getClubHistoricalHonours(boca.name)?.totalOfficialTitles || 0;
    const staleBaselineState = {
        ...state,
        currentStintBaseline: { ...state.currentStintBaseline!, historicalTitlesBefore: 0 },
    };
    const rebuiltDossier = buildCareerDossierData(staleBaselineState, { scope: 'CURRENT_STINT' });
    const titlesRow = rebuiltDossier.currentClub.beforeAfterRows.find(r => r.label === 'Títulos del Club')!;
    assert.ok(
        expectedHonours === 0 || titlesRow.before.startsWith(`${expectedHonours} `),
        'Baseline titles row faithfully reflects club historical honours even on legacy saves'
    );

    // 2. AI Transfer Window unblocks European/Top squads and produces multi-million transfers
    const windowRes = simulateAITransferWindow(state.allTeams, state.team.id, 24, 2026);
    assert.ok(windowRes.notableTransfers.length >= 2, 'AI clubs complete multiple notable transfers in a window');
    const maxAiFee = Math.max(0, ...windowRes.notableTransfers.map(t => t.fee));
    assert.ok(maxAiFee >= 8_000_000, `AI window completes substantial multi-million deals (max €${Math.round(maxAiFee / 1_000_000)}M)`);

    // 3. ADVANCE_WEEK_SUCCESS persists live AI window deals into state.worldTransferRecords
    state = gameReducer(state, {
        type: 'ADVANCE_WEEK_SUCCESS',
        payload: {
            newsItems: [],
            newSchedule: state.schedule,
            newLeagueTables: state.leagueTables,
            newAllTeams: windowRes.updatedTeams,
            newConfidence: state.boardConfidence,
            newOffers: state.incomingOffers,
            aiTransfers: [
                {
                    season: 2026,
                    playerName: 'Florian Wirtz',
                    position: 'CEN',
                    rating: 88,
                    fromTeam: 'Bayer Leverkusen',
                    toTeam: 'Bayern Munich',
                    fee: 95_000_000,
                    isUserClub: false,
                },
            ],
        },
    })!;
    assert.ok(
        (state.worldTransferRecords || []).some(w => w.playerName === 'Florian Wirtz' && w.fee === 95_000_000),
        'Weekly AI blockbuster transfer archived immediately into worldTransferRecords'
    );
});
