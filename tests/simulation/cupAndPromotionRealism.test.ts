import test from 'node:test';
import assert from 'node:assert/strict';
import { TEAMS } from '../../constants';
import { LeagueId } from '../../types';
import { initializeGame } from '../../services/gameFactory';
import { startNewSeason } from '../../services/seasonManager';
import { finalizeTablesAndCups } from '../../services/season/seasonMatchFinalizer';
import { isSecondDivisionLeague } from '../../services/simulation';

test('Multi-season realism: promoted clubs enter as Lower tier, finish realistically, and domestic cups favor 1st-div clubs', () => {
    const baseClub = TEAMS.find(t => t.leagueId === LeagueId.PREMIER_LEAGUE) || TEAMS[0];
    let state = initializeGame({
        selectedTeam: baseClub,
        playerProfile: {
            name: 'Auditor',
            nationality: 'España',
            age: 40,
            style: 'Equilibrado',
        },
    });

    // Verify all AI clubs have tiered clubStaff and 2nd-div clubs have >= 18 players & <= 74 staff power
    const secondDivClubs = state.allTeams.filter(t => isSecondDivisionLeague(t.leagueId));
    assert.ok(secondDivClubs.length > 0, 'Expected 2nd-division clubs');
    for (const club of secondDivClubs) {
        assert.ok(club.squad.length >= 18, `${club.name} should have >= 18 players, got ${club.squad.length}`);
        assert.ok(club.clubStaff?.doctor && club.clubStaff?.fitnessCoach, `${club.name} should have clubStaff`);
        assert.ok((club.clubStaff?.doctor?.power ?? 0) <= 74, `${club.name} doctor power capped <= 74`);
        assert.ok((club.clubStaff?.fitnessCoach?.power ?? 0) <= 74, `${club.name} fitness power capped <= 74`);
        assert.ok((club.coach?.prestige ?? 0) <= 74, `${club.name} coach prestige capped <= 74`);
    }

    const promotedTrackIdsByLeague = new Map<LeagueId, Set<number>>([
        [LeagueId.PREMIER_LEAGUE, new Set<number>()],
        [LeagueId.SERIE_A, new Set<number>()],
    ]);
    const postPromotionPositions: number[] = [];
    let nonPromotedCupWinners = 0;
    let totalCupWinnersChecked = 0;

    for (let seasonIdx = 0; seasonIdx < 3; seasonIdx++) {
        const prevPlIds = new Set(
            state.allTeams.filter(t => t.leagueId === LeagueId.PREMIER_LEAGUE).map(t => t.id)
        );
        const prevSaIds = new Set(
            state.allTeams.filter(t => t.leagueId === LeagueId.SERIE_A).map(t => t.id)
        );

        // Inspect finalized tables of the season about to conclude
        if (seasonIdx >= 1) {
            const { workingLeagueTables } = finalizeTablesAndCups({
                currentState: state,
                processedTeams: state.allTeams.map(t => ({ ...t, squad: t.squad.map(p => ({ ...p })) })),
                currentSeason: state.season,
            });
            for (const lid of [LeagueId.PREMIER_LEAGUE, LeagueId.SERIE_A] as const) {
                const finalTable = workingLeagueTables[lid] || [];
                const trackedSet = promotedTrackIdsByLeague.get(lid)!;
                for (const pId of trackedSet) {
                    const posIdx = finalTable.findIndex(r => r.teamId === pId);
                    if (posIdx >= 0) {
                        postPromotionPositions.push(posIdx + 1);
                    }
                }
            }
        }

        state = startNewSeason(state);

        // Check newly promoted clubs in Premier League & Serie A
        for (const [lid, prevIds] of [[LeagueId.PREMIER_LEAGUE, prevPlIds], [LeagueId.SERIE_A, prevSaIds]] as const) {
            const currentDiv1 = state.allTeams.filter(t => t.leagueId === lid);
            const newlyPromoted = currentDiv1.filter(t => !prevIds.has(t.id));
            const trackedSet = promotedTrackIdsByLeague.get(lid)!;

            for (const pClub of newlyPromoted) {
                assert.equal(pClub.tier, 'Lower', `Promoted club ${pClub.name} must enter 1st division as Lower tier`);
                assert.ok(
                    (pClub.squadPower?.overall ?? 72) <= 78,
                    `Promoted club ${pClub.name} OVR (${pClub.squadPower?.overall}) should remain realistic (<= 78)`
                );
                trackedSet.add(pClub.id);
            }
        }

        // Check FA Cup & Coppa Italia winners recorded in championsHistory
        for (const cupKey of ['faCup', 'coppaItalia'] as const) {
            const cupWinnerId = state.cups[cupKey]?.statistics?.championsHistory?.[0]?.winnerId;
            if (cupWinnerId) {
                totalCupWinnersChecked++;
                const isPromotedWinner =
                    promotedTrackIdsByLeague.get(LeagueId.PREMIER_LEAGUE)!.has(cupWinnerId) ||
                    promotedTrackIdsByLeague.get(LeagueId.SERIE_A)!.has(cupWinnerId);
                const winnerTeam = state.allTeams.find(t => t.id === cupWinnerId);
                const isSecondDivWinner = winnerTeam ? isSecondDivisionLeague(winnerTeam.leagueId) : false;
                if (!isPromotedWinner && !isSecondDivWinner) {
                    nonPromotedCupWinners++;
                }
            }
        }
    }

    if (postPromotionPositions.length > 0) {
        const avgPos = postPromotionPositions.reduce((s, v) => s + v, 0) / postPromotionPositions.length;
        assert.ok(avgPos > 9.0, `Average post-promotion standing (${avgPos.toFixed(2)}) should be in lower half (> 9.0)`);
    }

    if (totalCupWinnersChecked > 0) {
        assert.ok(
            nonPromotedCupWinners >= Math.ceil(totalCupWinnersChecked * 0.66),
            `Established 1st-div clubs should win majority of domestic cups (${nonPromotedCupWinners}/${totalCupWinnersChecked})`
        );
    }
});
