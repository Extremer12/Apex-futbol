import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId, PlayerProfile } from '../../types';
import {
    analyzeClubElectorate,
    createInitialDebateState,
    selectDebateQuestions,
    applyDebateAnswer,
    finalizeDebate,
    generateAssemblyQuestions,
} from '../../services/electionDebate';
import { initializeGame } from '../../services/gameFactory';
import { buildMandatePromises } from '../../components/gameflow/PromiseSelection';

const baseProfile: PlayerProfile = {
    name: 'Julián Presidente',
    age: 38,
    nationality: 'Argentina',
    gameMode: 'REALISTIC',
    experience: 0,
};

test('ELECTION SYSTEM 1: Spamming evasive answers loses due to tibieza penalty; coherent club-DNA campaign wins across Top/Mid/Lower', () => {
    const boca = TEAMS.find(t => t.id === 701)!; // Top (giant)
    const midClub = TEAMS.find(t => t.tier === 'Mid')!;
    const lowerClub = TEAMS.find(t => t.tier === 'Lower' && t.leagueId === LeagueId.PRIMERA_NACIONAL) || TEAMS.find(t => t.tier === 'Lower')!;

    for (const club of [boca, midClub, lowerClub]) {
        const elecProfile = analyzeClubElectorate(club);
        const questions = selectDebateQuestions(club, elecProfile);
        assert.equal(questions.length, 6, `Expected 6 questions for ${club.name}`);

        // 1A. Always picking evasive loses cleanly
        let evasiveState = createInitialDebateState(club, baseProfile, elecProfile);
        for (const q of questions) {
            const evOpt = q.options.find(o => o.stance === 'evasive')!;
            assert.ok(evOpt, 'Every question must include an evasive option');
            const out = applyDebateAnswer(evasiveState, q, evOpt, elecProfile);
            evasiveState = out.nextState;
            const stepSum = evasiveState.playerVotes + evasiveState.undecided + evasiveState.rivals.reduce((s, r) => s + r.votes, 0);
            assert.equal(stepSum, 100, `Vote shares must sum to 100 during debate, got ${stepSum}`);
        }
        const evasiveResult = finalizeDebate(evasiveState, club, elecProfile);
        const finalSumEv = evasiveResult.playerVotes + evasiveResult.rivals.reduce((s, r) => s + r.votes, 0);
        assert.equal(finalSumEv, 100, 'Final vote shares must sum to 100');
        assert.equal(evasiveResult.success, false, `Spamming evasive answers must lose at ${club.name}`);
        assert.ok(evasiveState.evasiveCount === 6);

        // 1B. Picking the club's strongest DNA stance consistently wins cleanly
        const bestStance = elecProfile.archetype === 'giant'
            ? 'ambitious'
            : elecProfile.archetype === 'rebuilding'
            ? 'institutional'
            : 'youth';

        let smartState = createInitialDebateState(club, baseProfile, elecProfile);
        for (const q of questions) {
            const bestOpt = q.options.find(o => o.stance === bestStance) || q.options[0];
            const out = applyDebateAnswer(smartState, q, bestOpt, elecProfile);
            smartState = out.nextState;
            const stepSum = smartState.playerVotes + smartState.undecided + smartState.rivals.reduce((s, r) => s + r.votes, 0);
            assert.equal(stepSum, 100, `Vote shares must sum to 100 during smart debate, got ${stepSum}`);
        }
        const smartResult = finalizeDebate(smartState, club, elecProfile);
        const finalSumSmart = smartResult.playerVotes + smartResult.rivals.reduce((s, r) => s + r.votes, 0);
        assert.equal(finalSumSmart, 100, 'Final vote shares must sum to 100');
        assert.equal(smartResult.success, smartResult.playerVotes > smartResult.rivals[0].votes);
        assert.equal(smartResult.success, true, `Coherent club-DNA campaign (${bestStance}) must win at ${club.name}`);
        assert.equal(smartState.coherenceAwarded, true, 'Coherence bonus must trigger on 3+ consistent answers');
    }
});

test('ELECTION SYSTEM 2: Contextual questions inject real club names/scaled offers, Day-1 political capital applies, and promises have real season deadlines', () => {
    const lowerArg = TEAMS.find(t => t.leagueId === LeagueId.PRIMERA_NACIONAL) || TEAMS.find(t => t.tier === 'Lower')!;
    const profile = analyzeClubElectorate(lowerArg);
    const questions = selectDebateQuestions(lowerArg, profile);

    const allText = questions.map(q => q.question).join(' ');
    assert.ok(!allText.includes('100M€'), 'Lower-tier Argentine clubs must never receive €100M transfer questions');
    assert.ok(!allText.toLowerCase().includes('zona de descenso en navidad'), 'Pre-season debate must never ask about Christmas relegation');

    // Verify electionOutcome propagates to Day-1 fanApproval, boardConfidence, and playerProfile.style
    const boca = TEAMS.find(t => t.id === 701)!;
    const bocaProfile = analyzeClubElectorate(boca);
    const bocaQs = selectDebateQuestions(boca, bocaProfile);
    let state = createInitialDebateState(boca, baseProfile, bocaProfile);
    for (const q of bocaQs) {
        const opt = q.options.find(o => o.stance === 'ambitious')!;
        state = applyDebateAnswer(state, q, opt, bocaProfile).nextState;
    }
    const result = finalizeDebate(state, boca, bocaProfile);
    assert.equal(result.success, true);
    assert.equal(result.suggestedStyle, 'Galáctico');

    const promises = buildMandatePromises(boca, 2026);
    for (const p of promises) {
        assert.ok(p.deadline >= 2026, `Promise ${p.id} must have real season deadline >= 2026, got ${p.deadline}`);
    }

    const baseGame = initializeGame({ selectedTeam: boca, playerProfile: baseProfile, initialPromises: promises.slice(0, 2) });
    const boostedGame = initializeGame({
        selectedTeam: boca,
        playerProfile: baseProfile,
        initialPromises: promises.slice(0, 2),
        electionOutcome: result,
    });
    assert.equal(boostedGame.playerProfile?.style, 'Galáctico');
    assert.ok(boostedGame.fanApproval.rating >= baseGame.fanApproval.rating, 'Strong election win should preserve or boost starting fan approval');
    assert.ok(boostedGame.boardConfidence >= baseGame.boardConfidence, 'Strong election credibility should preserve or boost starting board confidence');

    // Verify Year-4 Assembly questions generator returns 3 valid questions
    const assemblyQs = generateAssemblyQuestions(boostedGame);
    assert.equal(assemblyQs.length, 3);
    for (const aq of assemblyQs) {
        assert.equal(aq.options.length, 3);
    }
});
