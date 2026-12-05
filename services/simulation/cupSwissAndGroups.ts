import { Team, Match, EuropeanTableRow, CupGroup } from '../../types';

export const createInitialEuropeanTable = (teamIds: number[]): EuropeanTableRow[] => {
    return teamIds.map(id => ({
        teamId: id, position: 0, played: 0, won: 0, drawn: 0, lost: 0,
        goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0
    }));
};

export const generateSwissPhase = (
    teams: Team[],
    competition: Match['competition'],
    numMatches: number = 8
): { table: EuropeanTableRow[], fixtures: Match[] } => {
    const teamIds = teams.map(t => t.id);
    const table: EuropeanTableRow[] = teams.map((t, idx) => ({
        teamId: t.id,
        position: idx + 1,
        played: 0,
        won: 0,
        drawn: 0,
        lost: 0,
        goalsFor: 0,
        goalsAgainst: 0,
        goalDifference: 0,
        points: 0
    }));

    const balancedFixtures: Match[] = [];

    if (teamIds.length >= 4 && teamIds.length % 2 === 0 && numMatches <= teamIds.length / 2) {
        // Bipartite 18 vs 18 rotation ensures ALL 36 clubs play exactly `numMatches` (8) matches with 0 duplicates
        const half = teamIds.length / 2;
        const potA = teamIds.slice(0, half);
        const potB = teamIds.slice(half);

        for (let r = 0; r < numMatches; r++) {
            const week = (r + 1) * 2;
            for (let k = 0; k < half; k++) {
                const a = potA[k];
                const b = potB[(k + r) % half];
                const aIsHome = (r + k) % 2 === 0;
                balancedFixtures.push({
                    week,
                    homeTeamId: aIsHome ? a : b,
                    awayTeamId: aIsHome ? b : a,
                    competition,
                    isCupMatch: true,
                    isMidweek: true
                });
            }
        }
    } else {
        for (let j = 1; j <= numMatches; j++) {
            const usedThisRound = new Set<number>();
            for (let i = 0; i < teamIds.length; i++) {
                const home = teamIds[i];
                if (usedThisRound.has(home)) continue;

                const away = teamIds[(i + j) % teamIds.length];
                if (usedThisRound.has(away) || away === home) continue;

                balancedFixtures.push({
                    week: j * 2,
                    homeTeamId: j % 2 === 0 ? home : away,
                    awayTeamId: j % 2 === 0 ? away : home,
                    competition,
                    isCupMatch: true,
                    isMidweek: true
                });

                usedThisRound.add(home);
                usedThisRound.add(away);
            }
        }
    }

    return { table, fixtures: balancedFixtures };
};

export const generateGroupPhase = (teams: Team[], competition: Match['competition']): CupGroup[] => {
    const shuffled = [...teams].sort(() => 0.5 - Math.random());
    const groups: CupGroup[] = [];
    const numGroups = Math.floor(teams.length / 4);

    for (let i = 0; i < numGroups; i++) {
        const groupTeams = shuffled.slice(i * 4, (i + 1) * 4);
        const teamIds = groupTeams.map(t => t.id);
        const groupTable = groupTeams.map(t => ({
            teamId: t.id,
            position: 0,
            played: 0,
            won: 0,
            drawn: 0,
            lost: 0,
            goalsFor: 0,
            goalsAgainst: 0,
            goalDifference: 0,
            points: 0,
            form: [] as ('W' | 'D' | 'L')[]
        }));

        const fixtures: Match[] = [];
        const pairings = [
            [0, 1], [2, 3],
            [0, 2], [1, 3],
            [0, 3], [1, 2],
        ];

        pairings.forEach((p, idx) => {
            fixtures.push({
                week: (idx + 1) * 2,
                homeTeamId: teamIds[p[0]],
                awayTeamId: teamIds[p[1]],
                competition,
                isCupMatch: true,
                isMidweek: true
            });
            fixtures.push({
                week: (idx + 4) * 2,
                homeTeamId: teamIds[p[1]],
                awayTeamId: teamIds[p[0]],
                competition,
                isCupMatch: true,
                isMidweek: true
            });
        });

        groups.push({
            id: `group_${String.fromCharCode(65 + i)}`,
            name: `Grupo ${String.fromCharCode(65 + i)}`,
            teams: teamIds,
            table: groupTable,
            fixtures
        });
    }

    return groups;
};
