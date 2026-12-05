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
