import { Team, Match, LeagueTableRow, LeagueId } from '../../types';
import { generateArgentineTournamentSchedule, generatePrimeraNacionalSchedule } from './argentineFormat';

/**
 * Generates a balanced double round-robin schedule using the circle method,
 * inserting a bye week when the league has an odd number of teams.
 */
export const buildDoubleRoundRobin = (
    teams: Team[],
    competition: Match['competition'] = 'League'
): Match[] => {
    if (teams.length < 2) return [];
    const shuffledIds: Array<number | null> = [...teams]
        .sort(() => 0.5 - Math.random())
        .map(t => t.id);
    if (shuffledIds.length % 2 !== 0) {
        shuffledIds.push(null); // Bye slot for odd-sized leagues
    }
    const schedule: Match[] = [];
    const numWeeks = shuffledIds.length - 1;
    const halfSeasonSize = shuffledIds.length / 2;
    const teamsSlice = shuffledIds.slice(1);

    for (let week = 0; week < numWeeks; week++) {
        const weekFixtures: { home: number | null; away: number | null }[] = [];
        const awayTeamIndex = week % teamsSlice.length;
        weekFixtures.push({ home: shuffledIds[0], away: teamsSlice[awayTeamIndex] });
        for (let i = 1; i < halfSeasonSize; i++) {
            const homeIndex = (week + i) % teamsSlice.length;
            const awayIndex = (week + teamsSlice.length - i) % teamsSlice.length;
            weekFixtures.push({ home: teamsSlice[homeIndex], away: teamsSlice[awayIndex] });
        }
        weekFixtures.forEach(fixture => {
            if (fixture.home === null || fixture.away === null) return;
            schedule.push({
                week: week + 1,
                homeTeamId: fixture.home,
                awayTeamId: fixture.away,
                competition,
                isCupMatch: false
            });
        });
    }
    const secondHalf = schedule.map(match => ({
        week: match.week + numWeeks,
        homeTeamId: match.awayTeamId,
        awayTeamId: match.homeTeamId,
        competition,
        isCupMatch: false
    }));
    return [...schedule, ...secondHalf];
};

/**
 * Generates an authentic 30-club, 34-week MLS regular season schedule
 * (Eastern vs Western Conferences, 28 intra-conference + 6 inter-conference matches).
 */
export const generateMlsSchedule = (teams: Team[]): Match[] => {
    if (teams.length !== 30) {
        return buildDoubleRoundRobin(teams, 'League');
    }
    const shuffled = [...teams].sort(() => 0.5 - Math.random());
    const east = shuffled.slice(0, 15);
    const west = shuffled.slice(15, 30);

    const eastIds: Array<number | null> = [...east.map(t => t.id), null];
    const westIds: Array<number | null> = [...west.map(t => t.id), null];
    const numWeeks = 15;
    const halfSeasonSize = 8;
    const eastSlice = eastIds.slice(1);
    const westSlice = westIds.slice(1);

    const firstHalf: Match[] = [];
    const secondHalf: Match[] = [];

    for (let week = 0; week < numWeeks; week++) {
        const eastPairs: { home: number | null; away: number | null }[] = [
            { home: eastIds[0], away: eastSlice[week % eastSlice.length] },
        ];
        const westPairs: { home: number | null; away: number | null }[] = [
            { home: westIds[0], away: westSlice[week % westSlice.length] },
        ];
        for (let i = 1; i < halfSeasonSize; i++) {
            const hIdx = (week + i) % eastSlice.length;
            const aIdx = (week + eastSlice.length - i) % eastSlice.length;
            eastPairs.push({ home: eastSlice[hIdx], away: eastSlice[aIdx] });
            westPairs.push({ home: westSlice[hIdx], away: westSlice[aIdx] });
        }

        let eastByeId: number | null = null;
        let westByeId: number | null = null;

        eastPairs.forEach(p => {
            if (p.home === null && p.away !== null) eastByeId = p.away;
            else if (p.away === null && p.home !== null) eastByeId = p.home;
            else if (p.home !== null && p.away !== null) {
                firstHalf.push({ week: week + 1, homeTeamId: p.home, awayTeamId: p.away, competition: 'League', isCupMatch: false });
                secondHalf.push({ week: week + 1 + numWeeks, homeTeamId: p.away, awayTeamId: p.home, competition: 'League', isCupMatch: false });
            }
        });

        westPairs.forEach(p => {
            if (p.home === null && p.away !== null) westByeId = p.away;
            else if (p.away === null && p.home !== null) westByeId = p.home;
            else if (p.home !== null && p.away !== null) {
                firstHalf.push({ week: week + 1, homeTeamId: p.home, awayTeamId: p.away, competition: 'League', isCupMatch: false });
                secondHalf.push({ week: week + 1 + numWeeks, homeTeamId: p.away, awayTeamId: p.home, competition: 'League', isCupMatch: false });
            }
        });

        if (eastByeId !== null && westByeId !== null) {
            firstHalf.push({ week: week + 1, homeTeamId: eastByeId, awayTeamId: westByeId, competition: 'League', isCupMatch: false });
            secondHalf.push({ week: week + 1 + numWeeks, homeTeamId: westByeId, awayTeamId: eastByeId, competition: 'League', isCupMatch: false });
        }
    }

    const extraInterConference: Match[] = [];
    for (let i = 0; i < 15; i++) {
        extraInterConference.push({ week: 31, homeTeamId: east[i].id, awayTeamId: west[(i + 1) % 15].id, competition: 'League', isCupMatch: false });
        extraInterConference.push({ week: 32, homeTeamId: west[(i + 2) % 15].id, awayTeamId: east[i].id, competition: 'League', isCupMatch: false });
        extraInterConference.push({ week: 33, homeTeamId: east[i].id, awayTeamId: west[(i + 3) % 15].id, competition: 'League', isCupMatch: false });
        extraInterConference.push({ week: 34, homeTeamId: west[(i + 4) % 15].id, awayTeamId: east[i].id, competition: 'League', isCupMatch: false });
    }

    return [...firstHalf, ...secondHalf, ...extraInterConference];
};

/**
 * Generates a standard double round-robin league schedule.
 */
export const generateLeagueSchedule = (teams: Team[], _leagueId: string): Match[] => {
    return buildDoubleRoundRobin(teams, 'League');
};

/**
 * Initializes a clean league table for an array of teams.
 */
export const createInitialLeagueTable = (teams: Team[]): LeagueTableRow[] => {
    return teams.map(team => ({
        teamId: team.id, position: 0, played: 0, won: 0, drawn: 0, lost: 0,
        goalsFor: 0, goalsAgainst: 0, goalDifference: 0, points: 0, form: [],
        zone: team.zone,
        promedio: 0,
        playedTotal: 0,
        pointsTotal: 0,
    })).sort((a, b) => teams.find(t => t.id === a.teamId)!.name.localeCompare(teams.find(t => t.id === b.teamId)!.name));
};

/**
 * Generates the unified season schedule across all supported leagues.
 */
export const generateSeasonSchedule = (allTeams: Team[], season: number = 2026): Match[] => {
    const leaguesToSchedule = Object.values(LeagueId);

    let fullSchedule: Match[] = [];

    for (const leagueId of leaguesToSchedule) {
        const teamsInLeague = allTeams.filter(t => t.leagueId === leagueId);
        if (teamsInLeague.length > 0) {
            if (leagueId === LeagueId.LIGA_ARGENTINA) {
                const schedule = generateArgentineTournamentSchedule(teamsInLeague, season);
                fullSchedule = [...fullSchedule, ...schedule];
            } else if (leagueId === LeagueId.PRIMERA_NACIONAL) {
                const schedule = generatePrimeraNacionalSchedule(teamsInLeague);
                fullSchedule = [...fullSchedule, ...schedule];
            } else if (leagueId === LeagueId.MLS) {
                const schedule = generateMlsSchedule(teamsInLeague);
                fullSchedule = [...fullSchedule, ...schedule];
            } else if (leagueId === LeagueId.COPA_DE_PRIMERA) {
                const apertura = buildDoubleRoundRobin(teamsInLeague, 'League');
                const clausura = buildDoubleRoundRobin(teamsInLeague, 'League').map(m => ({ ...m, week: (m.week || 1) + 22 }));
                fullSchedule = [...fullSchedule, ...apertura, ...clausura];
            } else {
                const schedule = generateLeagueSchedule(teamsInLeague, leagueId);
                fullSchedule = [...fullSchedule, ...schedule];
            }
        }
    }

    return fullSchedule;
};
