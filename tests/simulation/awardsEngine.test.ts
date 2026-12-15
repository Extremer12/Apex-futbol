import test from 'node:test';
import assert from 'node:assert/strict';
import { CupCompetition, LeagueId, LeagueTableRow, Player, Team } from '../../types';
import {
    computeSeasonIndividualAwards,
    getGoldenBootLeagueCoefficient
} from '../../services/seasonAwardsEngine';

const mkPlayer = (
    id: number,
    name: string,
    position: Player['position'],
    rating: number,
    goals: number,
    assists: number,
    appearances: number,
    cleanSheets = 0
): Player => ({
    id,
    name,
    position,
    rating,
    age: 25,
    nationality: 'ARG',
    value: 10_000_000,
    wage: 30_000,
    contractYears: 3,
    morale: 'Normal',
    condition: 100,
    isInjured: false,
    isSuspended: false,
    stats: { goals, assists, minutes: appearances * 90, appearances, yellowCards: 0, redCards: 0, cleanSheets },
});

const mkTeam = (id: number, name: string, leagueId: LeagueId, squad: Player[]): Team => ({
    id,
    name,
    leagueId,
    tier: 'Top',
    budget: 50_000_000,
    squad,
} as unknown as Team);

const mkCup = (id: string, winnerId?: number): CupCompetition => ({
    id,
    name: id,
    type: 'knockout',
    phase: 'knockout',
    rounds: [],
    currentRoundIndex: 0,
    winnerId,
    statistics: { topScorers: [], championsHistory: [] },
});

const mkTable = (teamId: number): LeagueTableRow[] => [{
    teamId,
    position: 1,
    played: 38,
    won: 28,
    drawn: 6,
    lost: 4,
    goalsFor: 80,
    goalsAgainst: 25,
    goalDifference: 55,
    points: 90,
    form: [],
}];

test('BLOQUE 2: Golden Boot uses official league coefficients (2.0 / 1.5 / 1.0) while League Golden Boot tracks domestic goals', () => {
    assert.equal(getGoldenBootLeagueCoefficient(LeagueId.PREMIER_LEAGUE), 2.0);
    assert.equal(getGoldenBootLeagueCoefficient(LeagueId.LIGA_ARGENTINA), 1.5);
    assert.equal(getGoldenBootLeagueCoefficient(LeagueId.PRIMERA_NACIONAL), 1.0);

    const euroScorer = mkPlayer(1, 'Haaland Euro', 'DEL', 90, 28, 5, 36);
    const argScorer = mkPlayer(2, 'Goleador Argentino', 'DEL', 78, 33, 4, 48);
    const secondDivScorer = mkPlayer(3, 'Goleador B Nacional', 'DEL', 70, 38, 2, 38);

    const city = mkTeam(10, 'Man City', LeagueId.PREMIER_LEAGUE, [euroScorer]);
    const boca = mkTeam(20, 'Boca Juniors', LeagueId.LIGA_ARGENTINA, [argScorer]);
    const ferro = mkTeam(30, 'Ferro', LeagueId.PRIMERA_NACIONAL, [secondDivScorer]);

    const awards = computeSeasonIndividualAwards({
        teams: [city, boca, ferro],
        userLeagueId: LeagueId.LIGA_ARGENTINA,
    });

    assert.equal(awards.goldenBoot?.player.id, 1, '28G x 2.0 (56.0 pts) in Top-5 Europe must beat 33G x 1.5 and 38G x 1.0');
    assert.equal(awards.goldenBoot?.weightedPoints, 56);
    assert.equal(awards.goldenBoot?.coefficient, 2.0);
    assert.equal(awards.leagueGoldenBoot?.player.id, 2, 'Domestic League Golden Boot must still crown Liga Argentina top scorer');
    assert.equal(awards.leagueGoldenBoot?.value, 33);
});

test('BLOQUE 2: Ballon d Or favors elite OVR + Champions + Top-5 Europe over normal Argentine season', () => {
    const euroStar = mkPlayer(101, 'Vinicius Euro', 'DEL', 90, 27, 14, 46);
    const argNormal = mkPlayer(102, 'Delantero Local', 'DEL', 78, 30, 6, 56);

    const realMadrid = mkTeam(201, 'Real Madrid', LeagueId.LA_LIGA, [euroStar]);
    const boca = mkTeam(701, 'Boca Juniors', LeagueId.LIGA_ARGENTINA, [argNormal]);

    const awards = computeSeasonIndividualAwards({
        teams: [realMadrid, boca],
        userLeagueId: LeagueId.LIGA_ARGENTINA,
        leagueTables: {
            [LeagueId.LA_LIGA]: mkTable(201),
            [LeagueId.LIGA_ARGENTINA]: mkTable(701),
        },
        cups: {
            championsLeague: mkCup('champions_league', 201),
            aperturaPlayoffs: mkCup('apertura_playoffs', 701),
            copaArgentina: mkCup('copa_argentina', 701),
        },
    });

    assert.equal(awards.ballonDor?.player.id, 101, '90 OVR UCL + La Liga winner must beat 78 OVR domestic Argentine scorer');
});

test('BLOQUE 2: Legendary 86+ OVR South American winning Libertadores + Club World Cup can win Ballon d Or', () => {
    const euroContender = mkPlayer(201, 'Euro Contender', 'DEL', 84, 22, 6, 44);
    const argLegend = mkPlayer(202, 'Leyenda Xeneize', 'DEL', 87, 36, 12, 48);

    const arsenal = mkTeam(1, 'Arsenal', LeagueId.PREMIER_LEAGUE, [euroContender]);
    const boca = mkTeam(701, 'Boca Juniors', LeagueId.LIGA_ARGENTINA, [argLegend]);

    const awards = computeSeasonIndividualAwards({
        teams: [arsenal, boca],
        userLeagueId: LeagueId.LIGA_ARGENTINA,
        leagueTables: {
            [LeagueId.LIGA_ARGENTINA]: mkTable(701),
        },
        cups: {
            copaLibertadores: mkCup('copa_libertadores', 701),
            clubWorldCup: mkCup('club_world_cup', 701),
            aperturaPlayoffs: mkCup('apertura_playoffs', 701),
            clausuraPlayoffs: mkCup('clausura_playoffs', 701),
        },
    });

    assert.equal(awards.ballonDor?.player.id, 202, '87 OVR Libertadores + Club World Cup legend should be able to win Ballon d Or');
});
