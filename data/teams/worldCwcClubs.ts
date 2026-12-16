import { ConfederationCode, GuestConfederationLeagueId, LEAGUE_COUNTRY, LeagueId, Player, Team } from '../../types';
import { createGenericSquad } from './squadHelpers';
import { getTeamConmebolMeta } from './southAmericanClubs';
import { getUefaExtraMeta } from './uefaExtraClubs';

export interface WorldCwcTeamMeta {
    confederation: 'AFC' | 'CAF' | 'OFC';
    country: string;
    baselineRank: number;
}

const buildGuestSquad = (
    teamId: number,
    teamName: string,
    avgRating: number,
    primaryColor: string,
    secondaryColor: string,
    stars: Omit<Player, 'id'>[]
): Player[] => {
    const base: Player[] = stars.map((s, idx) => ({
        id: teamId * 100 + idx + 1,
        ...s,
    }));
    const fill = createGenericSquad(teamId * 100 + stars.length + 1, teamName, avgRating, primaryColor, secondaryColor);
    const needed = Math.max(0, 22 - base.length);
    return [...base, ...fill.slice(0, needed)];
};

/**
 * Authentic AFC (Asia), CAF (Africa), and OFC (Oceania) guest clubs for the
 * Quadrennial FIFA Club World Cup (32-team format).
 * IDs 9501..9529 (verified collision-free with all domestic and CONMEBOL extra clubs).
 */
export const WORLD_CWC_GUEST_CLUBS: (Team & WorldCwcTeamMeta)[] = [
    // =========================================================================
    // AFC (ASIA - 8 clubs)
    // =========================================================================
    {
        id: 9501,
        name: 'Al-Hilal SFC',
        shortName: 'Al-Hilal',
        logo: '',
        leagueId: 'AFC',
        budget: 140_000_000,
        transferBudget: 45_000_000,
        tier: 'Top',
        teamMorale: 'Feliz',
        primaryColor: '#005BAC',
        secondaryColor: '#FFFFFF',
        stadiumName: 'Kingdom Arena',
        stadiumCapacity: 26000,
        city: 'Riad',
        confederation: 'AFC',
        country: 'KSA',
        baselineRank: 1,
        squad: buildGuestSquad(9501, 'Al-Hilal', 79, '#005BAC', '#FFFFFF', [
            { name: 'Y. Bounou', position: 'POR', rating: 83, value: 14_000_000, wage: 95_000, morale: 'Feliz', contractYears: 3, age: 35, nationality: 'MAR' },
            { name: 'João Cancelo', position: 'DEF', rating: 84, value: 28_000_000, wage: 140_000, morale: 'Feliz', contractYears: 3, age: 32, nationality: 'POR' },
            { name: 'K. Koulibaly', position: 'DEF', rating: 82, value: 15_000_000, wage: 150_000, morale: 'Contento', contractYears: 2, age: 35, nationality: 'SEN' },
            { name: 'Rúben Neves', position: 'CEN', rating: 84, value: 36_000_000, wage: 160_000, morale: 'Feliz', contractYears: 3, age: 29, nationality: 'POR' },
            { name: 'S. Milinković-Savić', position: 'CEN', rating: 85, value: 38_000_000, wage: 170_000, morale: 'Feliz', contractYears: 3, age: 31, nationality: 'SRB' },
            { name: 'Malcom', position: 'DEL', rating: 82, value: 28_000_000, wage: 130_000, morale: 'Feliz', contractYears: 3, age: 29, nationality: 'BRA' },
            { name: 'S. Al-Dawsari', position: 'DEL', rating: 80, value: 10_000_000, wage: 95_000, morale: 'Feliz', contractYears: 2, age: 34, nationality: 'KSA' },
            { name: 'A. Mitrović', position: 'DEL', rating: 84, value: 34_000_000, wage: 165_000, morale: 'Feliz', contractYears: 3, age: 31, nationality: 'SRB' },
        ]),
    },
    {
        id: 9502,
        name: 'Al-Nassr FC',
        shortName: 'Al-Nassr',
        logo: '',
        leagueId: 'AFC',
        budget: 130_000_000,
        transferBudget: 40_000_000,
        tier: 'Top',
        teamMorale: 'Feliz',
        primaryColor: '#FFD100',
        secondaryColor: '#002F6C',
        stadiumName: 'Al-Awwal Park',
        stadiumCapacity: 25000,
        city: 'Riad',
        confederation: 'AFC',
        country: 'KSA',
        baselineRank: 3,
        squad: buildGuestSquad(9502, 'Al-Nassr', 78, '#FFD100', '#002F6C', [
            { name: 'Bento', position: 'POR', rating: 81, value: 18_000_000, wage: 80_000, morale: 'Feliz', contractYears: 4, age: 27, nationality: 'BRA' },
            { name: 'A. Laporte', position: 'DEF', rating: 83, value: 22_000_000, wage: 150_000, morale: 'Contento', contractYears: 2, age: 32, nationality: 'ESP' },
            { name: 'M. Simakan', position: 'DEF', rating: 81, value: 30_000_000, wage: 110_000, morale: 'Feliz', contractYears: 4, age: 26, nationality: 'FRA' },
            { name: 'M. Brozović', position: 'CEN', rating: 83, value: 18_000_000, wage: 155_000, morale: 'Contento', contractYears: 2, age: 33, nationality: 'CRO' },
            { name: 'Otávio', position: 'CEN', rating: 82, value: 24_000_000, wage: 130_000, morale: 'Feliz', contractYears: 3, age: 31, nationality: 'POR' },
            { name: 'S. Mané', position: 'DEL', rating: 82, value: 18_000_000, wage: 165_000, morale: 'Contento', contractYears: 2, age: 34, nationality: 'SEN' },
            { name: 'Talisca', position: 'DEL', rating: 81, value: 16_000_000, wage: 120_000, morale: 'Feliz', contractYears: 2, age: 32, nationality: 'BRA' },
            { name: 'Cristiano Ronaldo', position: 'DEL', rating: 85, value: 20_000_000, wage: 220_000, morale: 'Feliz', contractYears: 1, age: 41, nationality: 'POR' },
        ]),
    },
    {
        id: 9503,
        name: 'Al-Ahli Saudi FC',
        shortName: 'Al-Ahli',
        logo: '',
        leagueId: 'AFC',
        budget: 110_000_000,
        transferBudget: 34_000_000,
        tier: 'Top',
        teamMorale: 'Feliz',
        primaryColor: '#006C35',
        secondaryColor: '#FFFFFF',
        stadiumName: 'King Abdullah Sports City',
        stadiumCapacity: 62345,
        city: 'Yeda',
        confederation: 'AFC',
        country: 'KSA',
        baselineRank: 4,
        squad: buildGuestSquad(9503, 'Al-Ahli', 77, '#006C35', '#FFFFFF', [
            { name: 'É. Mendy', position: 'POR', rating: 80, value: 10_000_000, wage: 85_000, morale: 'Feliz', contractYears: 2, age: 34, nationality: 'SEN' },
            { name: 'Roger Ibañez', position: 'DEF', rating: 81, value: 24_000_000, wage: 105_000, morale: 'Feliz', contractYears: 3, age: 27, nationality: 'BRA' },
            { name: 'F. Kessié', position: 'CEN', rating: 82, value: 22_000_000, wage: 135_000, morale: 'Feliz', contractYears: 3, age: 29, nationality: 'CIV' },
            { name: 'R. Mahrez', position: 'DEL', rating: 83, value: 18_000_000, wage: 155_000, morale: 'Feliz', contractYears: 2, age: 35, nationality: 'ALG' },
            { name: 'I. Toney', position: 'DEL', rating: 82, value: 30_000_000, wage: 145_000, morale: 'Feliz', contractYears: 4, age: 30, nationality: 'ENG' },
        ]),
    },
    {
        id: 9504,
        name: 'Urawa Red Diamonds',
        shortName: 'Urawa Reds',
        logo: '',
        leagueId: 'AFC',
        budget: 36_000_000,
        transferBudget: 12_000_000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#E60012',
        secondaryColor: '#111827',
        stadiumName: 'Saitama Stadium 2002',
        stadiumCapacity: 63700,
        city: 'Saitama',
        confederation: 'AFC',
        country: 'JPN',
        baselineRank: 5,
        squad: buildGuestSquad(9504, 'Urawa Reds', 74, '#E60012', '#111827', [
            { name: 'S. Nishikawa', position: 'POR', rating: 75, value: 2_500_000, wage: 22_000, morale: 'Feliz', contractYears: 2, age: 39, nationality: 'JPN' },
            { name: 'M. Høibråten', position: 'DEF', rating: 76, value: 4_800_000, wage: 26_000, morale: 'Feliz', contractYears: 3, age: 31, nationality: 'NOR' },
            { name: 'S. Gustafson', position: 'CEN', rating: 76, value: 5_200_000, wage: 28_000, morale: 'Contento', contractYears: 3, age: 31, nationality: 'SWE' },
            { name: 'Matheus Sávio', position: 'CEN', rating: 76, value: 5_500_000, wage: 27_000, morale: 'Feliz', contractYears: 3, age: 29, nationality: 'BRA' },
            { name: 'Thiago Santana', position: 'DEL', rating: 75, value: 4_500_000, wage: 24_000, morale: 'Contento', contractYears: 2, age: 33, nationality: 'BRA' },
        ]),
    },
    {
        id: 9505,
        name: 'Ulsan HD FC',
        shortName: 'Ulsan HD',
        logo: '',
        leagueId: 'AFC',
        budget: 34_000_000,
        transferBudget: 11_000_000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#004B9B',
        secondaryColor: '#FFD100',
        stadiumName: 'Munsu Football Stadium',
        stadiumCapacity: 44102,
        city: 'Ulsan',
        confederation: 'AFC',
        country: 'KOR',
        baselineRank: 2,
        squad: buildGuestSquad(9505, 'Ulsan HD', 74, '#004B9B', '#FFD100', [
            { name: 'Cho Hyun-woo', position: 'POR', rating: 78, value: 4_000_000, wage: 28_000, morale: 'Feliz', contractYears: 3, age: 34, nationality: 'KOR' },
            { name: 'Kim Young-gwon', position: 'DEF', rating: 76, value: 2_800_000, wage: 24_000, morale: 'Feliz', contractYears: 2, age: 36, nationality: 'KOR' },
            { name: 'D. Bojanić', position: 'CEN', rating: 76, value: 4_200_000, wage: 25_000, morale: 'Feliz', contractYears: 3, age: 31, nationality: 'SWE' },
            { name: 'Um Won-sang', position: 'DEL', rating: 76, value: 5_500_000, wage: 26_000, morale: 'Feliz', contractYears: 3, age: 27, nationality: 'KOR' },
            { name: 'Joo Min-kyu', position: 'DEL', rating: 76, value: 3_500_000, wage: 25_000, morale: 'Feliz', contractYears: 2, age: 36, nationality: 'KOR' },
        ]),
    },
    {
        id: 9506,
        name: 'Al-Ain FC',
        shortName: 'Al-Ain',
        logo: '',
        leagueId: 'AFC',
        budget: 48_000_000,
        transferBudget: 16_000_000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#5C2D91',
        secondaryColor: '#FFFFFF',
        stadiumName: 'Hazza bin Zayed Stadium',
        stadiumCapacity: 25965,
        city: 'Al Ain',
        confederation: 'AFC',
        country: 'UAE',
        baselineRank: 6,
        squad: buildGuestSquad(9506, 'Al-Ain', 75, '#5C2D91', '#FFFFFF', [
            { name: 'Khalid Eisa', position: 'POR', rating: 76, value: 3_000_000, wage: 26_000, morale: 'Feliz', contractYears: 3, age: 36, nationality: 'UAE' },
            { name: 'Kouame Autonne', position: 'DEF', rating: 75, value: 4_200_000, wage: 25_000, morale: 'Contento', contractYears: 3, age: 25, nationality: 'UAE' },
            { name: 'Kaku', position: 'CEN', rating: 78, value: 8_000_000, wage: 48_000, morale: 'Feliz', contractYears: 3, age: 31, nationality: 'PAR' },
            { name: 'S. Rahimi', position: 'DEL', rating: 80, value: 14_000_000, wage: 62_000, morale: 'Feliz', contractYears: 4, age: 30, nationality: 'MAR' },
            { name: 'Kodjo Laba', position: 'DEL', rating: 78, value: 8_500_000, wage: 52_000, morale: 'Feliz', contractYears: 3, age: 34, nationality: 'TOG' },
        ]),
    },
    {
        id: 9507,
        name: 'Kawasaki Frontale',
        shortName: 'Kawasaki',
        logo: '',
        leagueId: 'AFC',
        budget: 32_000_000,
        transferBudget: 10_000_000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#009EE2',
        secondaryColor: '#111827',
        stadiumName: 'Todoroki Athletics Stadium',
        stadiumCapacity: 26232,
        city: 'Kawasaki',
        confederation: 'AFC',
        country: 'JPN',
        baselineRank: 7,
        squad: createGenericSquad(950701, 'Kawasaki', 73, '#009EE2', '#111827'),
    },
    {
        id: 9508,
        name: 'Al-Sadd SC',
        shortName: 'Al-Sadd',
        logo: '',
        leagueId: 'AFC',
        budget: 45_000_000,
        transferBudget: 15_000_000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#FFFFFF',
        secondaryColor: '#111827',
        stadiumName: 'Jassim bin Hamad Stadium',
        stadiumCapacity: 15000,
        city: 'Doha',
        confederation: 'AFC',
        country: 'QAT',
        baselineRank: 8,
        squad: buildGuestSquad(9508, 'Al-Sadd', 74, '#FFFFFF', '#111827', [
            { name: 'M. Barsham', position: 'POR', rating: 75, value: 3_200_000, wage: 24_000, morale: 'Feliz', contractYears: 3, age: 28, nationality: 'QAT' },
            { name: 'B. Khoukhi', position: 'DEF', rating: 75, value: 3_000_000, wage: 26_000, morale: 'Feliz', contractYears: 2, age: 35, nationality: 'QAT' },
            { name: 'M. Camara', position: 'CEN', rating: 78, value: 12_000_000, wage: 55_000, morale: 'Feliz', contractYears: 4, age: 26, nationality: 'MLI' },
            { name: 'Akram Afif', position: 'DEL', rating: 80, value: 14_000_000, wage: 68_000, morale: 'Feliz', contractYears: 3, age: 29, nationality: 'QAT' },
        ]),
    },

    // =========================================================================
    // CAF (ÁFRICA - 7 clubs)
    // =========================================================================
    {
        id: 9511,
        name: 'Al Ahly SC',
        shortName: 'Al Ahly',
        logo: '',
        leagueId: 'CAF',
        budget: 42_000_000,
        transferBudget: 14_000_000,
        tier: 'Top',
        teamMorale: 'Feliz',
        primaryColor: '#C8102E',
        secondaryColor: '#FFFFFF',
        stadiumName: 'Cairo International Stadium',
        stadiumCapacity: 75000,
        city: 'El Cairo',
        confederation: 'CAF',
        country: 'EGY',
        baselineRank: 1,
        squad: buildGuestSquad(9511, 'Al Ahly', 76, '#C8102E', '#FFFFFF', [
            { name: 'M. El Shenawy', position: 'POR', rating: 78, value: 4_500_000, wage: 35_000, morale: 'Feliz', contractYears: 3, age: 37, nationality: 'EGY' },
            { name: 'R. Rabia', position: 'DEF', rating: 75, value: 3_200_000, wage: 24_000, morale: 'Feliz', contractYears: 2, age: 33, nationality: 'EGY' },
            { name: 'M. Attia', position: 'CEN', rating: 77, value: 6_500_000, wage: 30_000, morale: 'Feliz', contractYears: 4, age: 27, nationality: 'EGY' },
            { name: 'E. Ashour', position: 'CEN', rating: 79, value: 10_000_000, wage: 40_000, morale: 'Feliz', contractYears: 4, age: 28, nationality: 'EGY' },
            { name: 'W. Abou Ali', position: 'DEL', rating: 78, value: 8_500_000, wage: 36_000, morale: 'Feliz', contractYears: 4, age: 27, nationality: 'EGY' },
        ]),
    },
    {
        id: 9512,
        name: 'Espérance de Tunis',
        shortName: 'ES Tunis',
        logo: '',
        leagueId: 'CAF',
        budget: 24_000_000,
        transferBudget: 8_000_000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#D2122E',
        secondaryColor: '#FFD100',
        stadiumName: 'Stade Hammadi Agrebi',
        stadiumCapacity: 60000,
        city: 'Túnez',
        confederation: 'CAF',
        country: 'TUN',
        baselineRank: 2,
        squad: buildGuestSquad(9512, 'ES Tunis', 74, '#D2122E', '#FFD100', [
            { name: 'A. Memmiche', position: 'POR', rating: 75, value: 3_500_000, wage: 20_000, morale: 'Feliz', contractYears: 4, age: 22, nationality: 'TUN' },
            { name: 'M. Tougai', position: 'DEF', rating: 76, value: 4_800_000, wage: 25_000, morale: 'Feliz', contractYears: 3, age: 26, nationality: 'ALG' },
            { name: 'Y. Meriah', position: 'DEF', rating: 75, value: 3_500_000, wage: 24_000, morale: 'Feliz', contractYears: 2, age: 33, nationality: 'TUN' },
            { name: 'Yan Sasse', position: 'DEL', rating: 76, value: 5_000_000, wage: 28_000, morale: 'Feliz', contractYears: 3, age: 29, nationality: 'BRA' },
            { name: 'Y. Belaïli', position: 'DEL', rating: 77, value: 4_500_000, wage: 32_000, morale: 'Feliz', contractYears: 2, age: 34, nationality: 'ALG' },
        ]),
    },
    {
        id: 9513,
        name: 'Mamelodi Sundowns',
        shortName: 'Sundowns',
        logo: '',
        leagueId: 'CAF',
        budget: 28_000_000,
        transferBudget: 9_500_000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#FFD100',
        secondaryColor: '#006847',
        stadiumName: 'Loftus Versfeld Stadium',
        stadiumCapacity: 51762,
        city: 'Pretoria',
        confederation: 'CAF',
        country: 'RSA',
        baselineRank: 3,
        squad: buildGuestSquad(9513, 'Sundowns', 74, '#FFD100', '#006847', [
            { name: 'R. Williams', position: 'POR', rating: 78, value: 5_000_000, wage: 28_000, morale: 'Feliz', contractYears: 3, age: 34, nationality: 'RSA' },
            { name: 'K. Mudau', position: 'DEF', rating: 75, value: 4_000_000, wage: 24_000, morale: 'Feliz', contractYears: 3, age: 31, nationality: 'RSA' },
            { name: 'T. Mokoena', position: 'CEN', rating: 77, value: 6_500_000, wage: 30_000, morale: 'Feliz', contractYears: 4, age: 29, nationality: 'RSA' },
            { name: 'M. Allende', position: 'CEN', rating: 76, value: 5_500_000, wage: 28_000, morale: 'Feliz', contractYears: 3, age: 27, nationality: 'CHI' },
            { name: 'Lucas Ribeiro', position: 'DEL', rating: 78, value: 7_500_000, wage: 34_000, morale: 'Feliz', contractYears: 4, age: 27, nationality: 'BRA' },
        ]),
    },
    {
        id: 9514,
        name: 'Wydad AC',
        shortName: 'Wydad AC',
        logo: '',
        leagueId: 'CAF',
        budget: 25_000_000,
        transferBudget: 8_500_000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#D2122E',
        secondaryColor: '#FFFFFF',
        stadiumName: 'Stade Mohammed V',
        stadiumCapacity: 45891,
        city: 'Casablanca',
        confederation: 'CAF',
        country: 'MAR',
        baselineRank: 4,
        squad: buildGuestSquad(9514, 'Wydad AC', 74, '#D2122E', '#FFFFFF', [
            { name: 'M. Benabid', position: 'POR', rating: 75, value: 3_200_000, wage: 20_000, morale: 'Feliz', contractYears: 3, age: 28, nationality: 'MAR' },
            { name: 'J. Harkass', position: 'DEF', rating: 75, value: 3_800_000, wage: 22_000, morale: 'Feliz', contractYears: 3, age: 30, nationality: 'MAR' },
            { name: 'O. Zemraoui', position: 'CEN', rating: 75, value: 4_000_000, wage: 22_000, morale: 'Contento', contractYears: 3, age: 24, nationality: 'MAR' },
            { name: 'C. Mailula', position: 'DEL', rating: 75, value: 4_500_000, wage: 24_000, morale: 'Feliz', contractYears: 3, age: 25, nationality: 'RSA' },
        ]),
    },
    {
        id: 9515,
        name: 'Pyramids FC',
        shortName: 'Pyramids FC',
        logo: '',
        leagueId: 'CAF',
        budget: 30_000_000,
        transferBudget: 10_000_000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#002F6C',
        secondaryColor: '#00A3E0',
        stadiumName: '30 June Stadium',
        stadiumCapacity: 30000,
        city: 'El Cairo',
        confederation: 'CAF',
        country: 'EGY',
        baselineRank: 5,
        squad: createGenericSquad(951501, 'Pyramids FC', 74, '#002F6C', '#00A3E0'),
    },
    {
        id: 9516,
        name: 'Raja CA',
        shortName: 'Raja',
        logo: '',
        leagueId: 'CAF',
        budget: 22_000_000,
        transferBudget: 7_000_000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#00843D',
        secondaryColor: '#FFFFFF',
        stadiumName: 'Stade Mohammed V',
        stadiumCapacity: 45891,
        city: 'Casablanca',
        confederation: 'CAF',
        country: 'MAR',
        baselineRank: 6,
        squad: createGenericSquad(951601, 'Raja', 73, '#00843D', '#FFFFFF'),
    },
    {
        id: 9517,
        name: 'TP Mazembe',
        shortName: 'TP Mazembe',
        logo: '',
        leagueId: 'CAF',
        budget: 18_000_000,
        transferBudget: 5_500_000,
        tier: 'Lower',
        teamMorale: 'Contento',
        primaryColor: '#111827',
        secondaryColor: '#FFFFFF',
        stadiumName: 'Stade TP Mazembe',
        stadiumCapacity: 18500,
        city: 'Lubumbashi',
        confederation: 'CAF',
        country: 'COD',
        baselineRank: 7,
        squad: createGenericSquad(951701, 'TP Mazembe', 72, '#111827', '#FFFFFF'),
    },

    // =========================================================================
    // OFC (OCEANÍA - 3 clubs)
    // =========================================================================
    {
        id: 9521,
        name: 'Auckland City FC',
        shortName: 'Auckland City',
        logo: '',
        leagueId: 'OFC',
        budget: 8_000_000,
        transferBudget: 2_500_000,
        tier: 'Lower',
        teamMorale: 'Feliz',
        primaryColor: '#0033A0',
        secondaryColor: '#FFFFFF',
        stadiumName: 'Kiwitea Street',
        stadiumCapacity: 3250,
        city: 'Auckland',
        confederation: 'OFC',
        country: 'NZL',
        baselineRank: 1,
        squad: buildGuestSquad(9521, 'Auckland City', 68, '#0033A0', '#FFFFFF', [
            { name: 'C. Tracey', position: 'POR', rating: 69, value: 800_000, wage: 6_000, morale: 'Feliz', contractYears: 3, age: 29, nationality: 'NZL' },
            { name: 'A. Mitchell', position: 'DEF', rating: 69, value: 900_000, wage: 6_500, morale: 'Feliz', contractYears: 3, age: 30, nationality: 'NZL' },
            { name: 'M. Ilich', position: 'CEN', rating: 70, value: 1_200_000, wage: 7_500, morale: 'Feliz', contractYears: 3, age: 28, nationality: 'NZL' },
            { name: 'A. Bevan', position: 'DEL', rating: 70, value: 1_300_000, wage: 8_000, morale: 'Feliz', contractYears: 2, age: 29, nationality: 'NZL' },
        ]),
    },
    {
        id: 9522,
        name: 'Wellington Olympic',
        shortName: 'W. Olympic',
        logo: '',
        leagueId: 'OFC',
        budget: 5_000_000,
        transferBudget: 1_500_000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#0072CE',
        secondaryColor: '#FFFFFF',
        stadiumName: 'Wakefield Park',
        stadiumCapacity: 4000,
        city: 'Wellington',
        confederation: 'OFC',
        country: 'NZL',
        baselineRank: 2,
        squad: createGenericSquad(952201, 'W. Olympic', 66, '#0072CE', '#FFFFFF'),
    },
    {
        id: 9523,
        name: 'AS Pirae',
        shortName: 'AS Pirae',
        logo: '',
        leagueId: 'OFC',
        budget: 4_500_000,
        transferBudget: 1_200_000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#FF6B00',
        secondaryColor: '#FFFFFF',
        stadiumName: 'Stade Pater',
        stadiumCapacity: 11700,
        city: 'Pirae',
        confederation: 'OFC',
        country: 'TAH',
        baselineRank: 3,
        squad: createGenericSquad(952301, 'AS Pirae', 65, '#FF6B00', '#FFFFFF'),
    },
];

export const UEFA_PLAYABLE_LEAGUES = new Set<string>([
    LeagueId.PREMIER_LEAGUE,
    LeagueId.CHAMPIONSHIP,
    LeagueId.LA_LIGA,
    LeagueId.SEGUNDA_DIVISION_ESP,
    LeagueId.BUNDESLIGA,
    LeagueId.ZWEITE_BUNDESLIGA,
    LeagueId.SERIE_A,
    LeagueId.SERIE_B_ITA,
    LeagueId.LIGUE_1,
    LeagueId.LIGUE_2,
    LeagueId.PRIMEIRA_LIGA,
    LeagueId.LIGA_PORTUGAL_2,
    LeagueId.EREDIVISIE,
    LeagueId.EERSTEDIVISIE,
]);

export const CONMEBOL_PLAYABLE_LEAGUES = new Set<string>([
    LeagueId.LIGA_ARGENTINA,
    LeagueId.PRIMERA_NACIONAL,
    LeagueId.BRASILEIRAO,
    LeagueId.SERIE_B_BR,
    LeagueId.COPA_DE_PRIMERA,
    LeagueId.DIVISION_INTERMEDIA_PAR,
    LeagueId.PRIMERA_DIVISION_CHILE,
    LeagueId.PRIMERA_B_CHILE,
    LeagueId.PRIMERA_A_COLOMBIA,
    LeagueId.PRIMERA_B_COLOMBIA,
    LeagueId.LIGA_URUGUAYA,
    LeagueId.SEGUNDA_DIVISION_URU,
    LeagueId.LIGA_ECUADOR,
    LeagueId.SERIE_B_ECU,
]);

export const CONCACAF_PLAYABLE_LEAGUES = new Set<string>([
    LeagueId.LIGA_MX,
    LeagueId.LIGA_EXPANSION_MX,
    LeagueId.MLS,
]);

const GUEST_CLUB_BY_ID = new Map<number, Team & WorldCwcTeamMeta>(
    WORLD_CWC_GUEST_CLUBS.map(t => [t.id, t])
);

const COUNTRY_OVERRIDES_BY_TEAM_ID: Record<number, string> = {
    2414: 'CAN', // Toronto FC (MLS Canadian franchise)
    111: 'WAL',  // Cardiff City
    114: 'WAL',  // Swansea City
};

/**
 * Resolves exact FIFA Confederation and Member Association country code for any club in the game.
 */
export function getTeamConfederationAndCountry(team: Team): {
    confederation: ConfederationCode;
    country: string;
} {
    const worldGuest = GUEST_CLUB_BY_ID.get(team.id);
    if (worldGuest) {
        return {
            confederation: worldGuest.confederation,
            country: worldGuest.country,
        };
    }

    if (team.leagueId === 'AFC' || team.leagueId === 'CAF' || team.leagueId === 'OFC') {
        const byName = WORLD_CWC_GUEST_CLUBS.find(g => g.name.toLowerCase() === team.name.toLowerCase());
        if (byName) return { confederation: byName.confederation, country: byName.country };
        return {
            confederation: team.leagueId,
            country: team.leagueId === 'OFC' ? 'NZL' : team.leagueId === 'AFC' ? 'KSA' : 'EGY',
        };
    }

    if (team.leagueId === 'CONMEBOL' || CONMEBOL_PLAYABLE_LEAGUES.has(team.leagueId)) {
        const meta = getTeamConmebolMeta(team);
        const mappedCountry = COUNTRY_OVERRIDES_BY_TEAM_ID[team.id]
            || meta.country
            || LEAGUE_COUNTRY[team.leagueId as LeagueId]
            || 'ARG';
        return { confederation: 'CONMEBOL', country: mappedCountry };
    }

    if (CONCACAF_PLAYABLE_LEAGUES.has(team.leagueId)) {
        const country = COUNTRY_OVERRIDES_BY_TEAM_ID[team.id]
            || LEAGUE_COUNTRY[team.leagueId as LeagueId]
            || 'MEX';
        return { confederation: 'CONCACAF', country };
    }

    // Default UEFA
    const uefaMeta = team.leagueId === 'UEFA' ? getUefaExtraMeta(team.id) : undefined;
    const country = COUNTRY_OVERRIDES_BY_TEAM_ID[team.id]
        || uefaMeta?.country
        || LEAGUE_COUNTRY[team.leagueId as LeagueId]
        || 'ENG';
    return { confederation: 'UEFA', country };
}

export function isGuestConfederationLeagueId(leagueId?: string): leagueId is GuestConfederationLeagueId {
    return leagueId === 'UEFA' || leagueId === 'CONMEBOL' || leagueId === 'AFC' || leagueId === 'CAF' || leagueId === 'OFC';
}
