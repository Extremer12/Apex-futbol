import test from 'node:test';
import assert from 'node:assert/strict';
import {
    simulateFifaPenaltyShootout,
    isValidFifaShootoutScore,
} from '../../services/simulation/penaltyShootoutEngine.ts';
import { initializeGame } from '../../services/gameFactory';
import { getSeasonSummaryData } from '../../services/seasonUtils';
import { TEAMS } from '../../constants';
import { UEFA_EXTRA_TEAMS } from '../../data/teams/uefaExtraClubs';

test('PENALTIES: simulateFifaPenaltyShootout never produces impossible scores like 5-1 or 5-0', () => {
    const scenarios: Array<[number, number]> = [
        [0.75, 0.72],
        [0.90, 0.45],
        [0.45, 0.90],
        [0.62, 0.62],
    ];

    for (const [hProb, aProb] of scenarios) {
        for (let i = 0; i < 500; i++) {
            const res = simulateFifaPenaltyShootout(hProb, aProb);
            assert.ok(
                isValidFifaShootoutScore(res.home, res.away),
                `Invalid FIFA ABAB shootout score ${res.home}-${res.away} for probs (${hProb}, ${aProb})`
            );
        }
    }
});

test('SUPERCUP: getSeasonSummaryData resolves UEFA_EXTRA_TEAMS winners and never leaves UEFA Super Cup or domestic supercups as null', () => {
    const boca = TEAMS.find(t => t.id === 701)!;
    const state = initializeGame({
        selectedTeam: boca,
        playerProfile: { name: 'Tester Supercups', gameMode: 'REALISTIC' },
    });

    const extraClub = UEFA_EXTRA_TEAMS[0];
    assert.ok(extraClub, 'Expected UEFA_EXTRA_TEAMS to have at least one club');

    // Simulate UEFA Super Cup won by a UEFA_EXTRA_TEAMS club not in gameState.allTeams
    state.cups.uefaSuperCup = {
        ...state.cups.uefaSuperCup!,
        winnerId: extraClub.id,
        phase: 'finished',
        rounds: [
            {
                name: 'Final',
                completed: true,
                fixtures: [
                    {
                        week: 1,
                        homeTeamId: extraClub.id,
                        awayTeamId: 1,
                        competition: 'UEFA_Super_Cup',
                        isCupMatch: true,
                        result: { homeScore: 2, awayScore: 1, events: [], scorers: [] },
                    },
                ],
            },
        ],
    };

    const summary = getSeasonSummaryData(state);
    const uefaSuperCupItem = summary.allChampions.find(c => c.name === 'UEFA Super Cup');
    assert.ok(uefaSuperCupItem?.team, 'UEFA Super Cup must resolve team even when winner is in UEFA_EXTRA_TEAMS');
    assert.equal(uefaSuperCupItem?.team?.id, extraClub.id);

    // Every supercup in allChampions must have a defined champion team (never "Por definir")
    const supercupNames = [
        'UEFA Super Cup',
        'Recopa Sudamericana',
        'Copa Intercontinental',
        'Trofeo de Campeones LPF',
        'Supercopa Argentina',
        'Supercopa Internacional',
        'FA Community Shield',
        'Supercopa de España',
        'DFL-Supercup',
        'Supercoppa Italiana',
        'Trophée des Champions',
        'Supercopa do Brasil',
        'Superliga de Colombia',
        'Supercopa de Chile',
        'Supertaça de Portugal',
        'Johan Cruyff Shield',
        'Supercopa Paraguay',
        'Supercopa Uruguaya',
        'Supercopa Ecuador',
        'Campeón de Campeones',
    ];
    for (const name of supercupNames) {
        const item = summary.allChampions.find(c => c.name === name);
        assert.ok(item?.team, `${name} must have a champion team at season summary (got null / Por definir)`);
    }
});
