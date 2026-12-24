import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { evolveDynamicClubTiers } from '../../services/clubPrestigeEngine';
import { evaluateTransferAttractiveness } from '../../services/transferAttractiveness';
import {
    generateTransferNegotiationResponse,
    generatePlayerContractNegotiationResponse,
    getEstimatedClubDemand,
} from '../../services/gameLogic';

test('TRANSFER ATTRACTIVENESS (1): Deportivo La Coruña campeón de La Liga y en Champions ficha figuras 83+ y convence estrellas 88+', async () => {
    const depor = TEAMS.find(t => t.id === 909)!;
    assert.ok(depor, 'Deportivo La Coruña must exist');

    const state = initializeGame({ selectedTeam: depor });
    // Simulate Deportivo winning La Liga, competing in Champions League, and holding strong treasury
    state.finances.balance = 160_000_000;
    state.team.trophyCabinet = [
        ...(state.team.trophyCabinet || []),
        { id: 't_laliga_2027', name: 'LaLiga EA Sports', season: state.season, type: 'league' },
    ];
    state.cups.championsLeague = {
        ...state.cups.championsLeague,
        phase: 'swiss',
        swissTable: [
            {
                teamId: depor.id,
                position: 5,
                played: 6,
                won: 4,
                drawn: 1,
                lost: 1,
                goalsFor: 12,
                goalsAgainst: 6,
                goalDifference: 6,
                points: 13,
            },
        ],
    };

    const realMadrid = state.allTeams.find(t => t.leagueId === LeagueId.LA_LIGA && t.tier === 'Top')!;
    const star84 = { ...realMadrid.squad[0], rating: 84, age: 25, value: 45_000_000, isTransferListed: false };
    const superstar88 = { ...realMadrid.squad[0], id: 999888, rating: 88, age: 24, value: 95_000_000, isTransferListed: false };

    const att84 = evaluateTransferAttractiveness({
        player: star84,
        buyingTeam: state.team,
        sellingTeam: realMadrid,
        gameState: state,
        gameMode: 'REALISTIC',
    });
    assert.equal(att84.status, 'interested', `84 OVR star must be interested in La Liga champion in UCL, got ${att84.status} (${att84.projectAppeal})`);

    const att88 = evaluateTransferAttractiveness({
        player: superstar88,
        buyingTeam: state.team,
        sellingTeam: realMadrid,
        gameState: state,
        gameMode: 'REALISTIC',
    });
    assert.notEqual(att88.status, 'rejected', `88 OVR superstar must NOT be flatly rejected by La Liga champion in UCL, got ${att88.status}`);

    const demand84 = getEstimatedClubDemand(star84, state.team, realMadrid);
    const clubRes = await generateTransferNegotiationResponse(star84, demand84, state.team, realMadrid, 1, 'REALISTIC', state);
    assert.equal(clubRes.decision, 'accepted', 'Selling club negotiates transfer fee cleanly');

    if (att88.status === 'convincible') {
        const lowRoleRes = await generatePlayerContractNegotiationResponse(
            superstar88,
            500_000,
            4,
            'Rotation',
            0,
            state.team,
            'REALISTIC',
            { gameState: state }
        );
        assert.equal(lowRoleRes.decision, 'rejected', 'Convincible superstar demands Key/FirstTeam role');
    }
});

test('TRANSFER ATTRACTIVENESS (2): evolveDynamicClubTiers promotes current-season La Liga champion immediately using treasury', () => {
    const depor = { ...TEAMS.find(t => t.id === 909)!, tier: 'Lower' as const };
    const state = initializeGame({ selectedTeam: depor });
    const laLigaRows = state.leagueTables[LeagueId.LA_LIGA].map((r, idx) => ({
        ...r,
        played: 38,
        points: r.teamId === depor.id ? 90 : Math.max(20, 80 - idx * 2),
        goalDifference: r.teamId === depor.id ? 45 : 5,
    }));

    const { updatedTeams } = evolveDynamicClubTiers(state.allTeams, {
        seasonHistory: [],
        leagueTables: { ...state.leagueTables, [LeagueId.LA_LIGA]: laLigaRows },
        cups: state.cups,
        userTeamId: depor.id,
        userTreasuryBalance: 150_000_000,
    });

    const evolvedDepor = updatedTeams.find(t => t.id === depor.id)!;
    assert.notEqual(evolvedDepor.tier, 'Lower', `Reigning La Liga champion with €150M must evolve out of Lower tier, got ${evolvedDepor.tier}`);
});

test('TRANSFER ATTRACTIVENESS (3): Second division clubs still cannot sign 80+ OVR stars in REALISTIC mode', () => {
    const segundaClub = TEAMS.find(t => t.leagueId === LeagueId.SEGUNDA_DIVISION_ESP)!;
    const state = initializeGame({ selectedTeam: segundaClub });
    const laLigaClub = state.allTeams.find(t => t.leagueId === LeagueId.LA_LIGA)!;
    const star82 = { ...laLigaClub.squad[0], rating: 82, age: 25, value: 25_000_000 };

    const att = evaluateTransferAttractiveness({
        player: star82,
        buyingTeam: state.team,
        sellingTeam: laLigaClub,
        gameState: state,
        gameMode: 'REALISTIC',
    });
    assert.equal(att.status, 'rejected');
});
