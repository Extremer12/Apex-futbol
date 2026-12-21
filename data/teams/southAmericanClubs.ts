import { Team, LeagueId } from '../../types';
import { createGenericSquad } from './squadHelpers';

export interface ConmebolTeamMeta {
    country: 'ARG' | 'BRA' | 'BOL' | 'CHI' | 'COL' | 'ECU' | 'PAR' | 'PER' | 'URU' | 'VEN';
    conmebolRanking: number; // 1 (best) to 100+
}

export const SOUTH_AMERICAN_EXTRA_TEAMS: (Team & ConmebolTeamMeta)[] = [
    // --- BOLIVIA (4) ---
    {
        id: 9109,
        name: 'Club Bolívar',
        shortName: 'Bolívar',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 12000000,
        transferBudget: 4000000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#00A3E0',
        secondaryColor: '#FFFFFF',
        country: 'BOL',
        conmebolRanking: 27,
        squad: createGenericSquad(910901, 'Bolívar', 73, '#00A3E0', '#FFFFFF')
    },
    {
        id: 9110,
        name: 'The Strongest',
        shortName: 'The Strongest',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 10000000,
        transferBudget: 3200000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#FFD100',
        secondaryColor: '#000000',
        country: 'BOL',
        conmebolRanking: 36,
        squad: createGenericSquad(911001, 'The Strongest', 72, '#FFD100', '#000000')
    },
    {
        id: 9111,
        name: 'Always Ready',
        shortName: 'Always Ready',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 8000000,
        transferBudget: 2200000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#D22630',
        secondaryColor: '#FFFFFF',
        country: 'BOL',
        conmebolRanking: 62,
        squad: createGenericSquad(911101, 'Always Ready', 70, '#D22630', '#FFFFFF')
    },
    {
        id: 9112,
        name: 'Jorge Wilstermann',
        shortName: 'Wilstermann',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 7000000,
        transferBudget: 1800000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#C8102E',
        secondaryColor: '#002B49',
        country: 'BOL',
        conmebolRanking: 68,
        squad: createGenericSquad(911201, 'Wilstermann', 69, '#C8102E', '#002B49')
    },

    // --- ECUADOR (4) -> Promovidos a LigaPro Serie A (LIGA_ECUADOR) ---
    {
        id: 9113,
        name: 'LDU Quito',
        shortName: 'LDU Quito',
        logo: '',
        leagueId: LeagueId.LIGA_ECUADOR,
        budget: 18000000,
        transferBudget: 6000000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#FFFFFF',
        secondaryColor: '#C8102E',
        country: 'ECU',
        conmebolRanking: 12,
        squad: createGenericSquad(911301, 'LDU Quito', 76, '#FFFFFF', '#C8102E')
    },
    {
        id: 9114,
        name: 'Independiente del Valle',
        shortName: 'IDV',
        logo: '',
        leagueId: LeagueId.LIGA_ECUADOR,
        budget: 17000000,
        transferBudget: 5500000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#002F6C',
        secondaryColor: '#D8262E',
        country: 'ECU',
        conmebolRanking: 10,
        squad: createGenericSquad(911401, 'IDV', 76, '#002F6C', '#D8262E')
    },
    {
        id: 9115,
        name: 'Barcelona SC',
        shortName: 'Barcelona SC',
        logo: '',
        leagueId: LeagueId.LIGA_ECUADOR,
        budget: 15000000,
        transferBudget: 5000000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#FFD100',
        secondaryColor: '#000000',
        country: 'ECU',
        conmebolRanking: 22,
        squad: createGenericSquad(911501, 'Barcelona SC', 74, '#FFD100', '#000000')
    },
    {
        id: 9116,
        name: 'CS Emelec',
        shortName: 'Emelec',
        logo: '',
        leagueId: LeagueId.LIGA_ECUADOR,
        budget: 12000000,
        transferBudget: 3800000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#0033A0',
        secondaryColor: '#888888',
        country: 'ECU',
        conmebolRanking: 34,
        squad: createGenericSquad(911601, 'Emelec', 73, '#0033A0', '#888888')
    },

    // --- PERÚ (4) ---
    {
        id: 9117,
        name: 'Universitario de Deportes',
        shortName: 'Universitario',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 14000000,
        transferBudget: 4500000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#FFFDD0',
        secondaryColor: '#800000',
        country: 'PER',
        conmebolRanking: 31,
        squad: createGenericSquad(911701, 'Universitario', 74, '#FFFDD0', '#800000')
    },
    {
        id: 9118,
        name: 'Alianza Lima',
        shortName: 'Alianza Lima',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 13000000,
        transferBudget: 4200000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#002B49',
        secondaryColor: '#FFFFFF',
        country: 'PER',
        conmebolRanking: 37,
        squad: createGenericSquad(911801, 'Alianza Lima', 73, '#002B49', '#FFFFFF')
    },
    {
        id: 9119,
        name: 'Sporting Cristal',
        shortName: 'Sp. Cristal',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 12000000,
        transferBudget: 3800000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#6CACE4',
        secondaryColor: '#FFFFFF',
        country: 'PER',
        conmebolRanking: 40,
        squad: createGenericSquad(911901, 'Sp. Cristal', 73, '#6CACE4', '#FFFFFF')
    },
    {
        id: 9120,
        name: 'FBC Melgar',
        shortName: 'Melgar',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 9000000,
        transferBudget: 2500000,
        tier: 'Mid',
        teamMorale: 'Normal',
        primaryColor: '#C8102E',
        secondaryColor: '#000000',
        country: 'PER',
        conmebolRanking: 52,
        squad: createGenericSquad(912001, 'Melgar', 71, '#C8102E', '#000000')
    },

    // --- URUGUAY (4) -> Promovidos a Liga Uruguaya (LIGA_URUGUAYA) ---
    {
        id: 9121,
        name: 'Peñarol',
        shortName: 'Peñarol',
        logo: '',
        leagueId: LeagueId.LIGA_URUGUAYA,
        budget: 19000000,
        transferBudget: 6500000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#FFD100',
        secondaryColor: '#000000',
        country: 'URU',
        conmebolRanking: 9,
        squad: createGenericSquad(912101, 'Peñarol', 76, '#FFD100', '#000000')
    },
    {
        id: 9122,
        name: 'Club Nacional de Football',
        shortName: 'Nacional (Uru)',
        logo: '',
        leagueId: LeagueId.LIGA_URUGUAYA,
        budget: 18000000,
        transferBudget: 6000000,
        tier: 'Mid',
        teamMorale: 'Feliz',
        primaryColor: '#FFFFFF',
        secondaryColor: '#002B49',
        country: 'URU',
        conmebolRanking: 8,
        squad: createGenericSquad(912201, 'Nacional (Uru)', 76, '#FFFFFF', '#002B49')
    },
    {
        id: 9123,
        name: 'Defensor Sporting',
        shortName: 'Defensor Sp.',
        logo: '',
        leagueId: LeagueId.LIGA_URUGUAYA,
        budget: 9000000,
        transferBudget: 2600000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#5C2D91',
        secondaryColor: '#FFFFFF',
        country: 'URU',
        conmebolRanking: 48,
        squad: createGenericSquad(912301, 'Defensor Sp.', 72, '#5C2D91', '#FFFFFF')
    },
    {
        id: 9124,
        name: 'Liverpool FC (Uru)',
        shortName: 'Liverpool (Uru)',
        logo: '',
        leagueId: LeagueId.LIGA_URUGUAYA,
        budget: 8000000,
        transferBudget: 2200000,
        tier: 'Mid',
        teamMorale: 'Normal',
        primaryColor: '#002B49',
        secondaryColor: '#000000',
        country: 'URU',
        conmebolRanking: 58,
        squad: createGenericSquad(912401, 'Liverpool (Uru)', 71, '#002B49', '#000000')
    },

    // --- VENEZUELA (4) ---
    {
        id: 9125,
        name: 'Deportivo Táchira',
        shortName: 'Dep. Táchira',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 9000000,
        transferBudget: 2500000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#FFD100',
        secondaryColor: '#000000',
        country: 'VEN',
        conmebolRanking: 45,
        squad: createGenericSquad(912501, 'Dep. Táchira', 71, '#FFD100', '#000000')
    },
    {
        id: 9126,
        name: 'Caracas FC',
        shortName: 'Caracas FC',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 8000000,
        transferBudget: 2200000,
        tier: 'Mid',
        teamMorale: 'Normal',
        primaryColor: '#C8102E',
        secondaryColor: '#000000',
        country: 'VEN',
        conmebolRanking: 50,
        squad: createGenericSquad(912601, 'Caracas FC', 70, '#C8102E', '#000000')
    },
    {
        id: 9127,
        name: 'Carabobo FC',
        shortName: 'Carabobo',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 6500000,
        transferBudget: 1600000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#800020',
        secondaryColor: '#FFFFFF',
        country: 'VEN',
        conmebolRanking: 72,
        squad: createGenericSquad(912701, 'Carabobo', 69, '#800020', '#FFFFFF')
    },
    {
        id: 9128,
        name: 'Monagas SC',
        shortName: 'Monagas',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 6000000,
        transferBudget: 1400000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#0033A0',
        secondaryColor: '#C8102E',
        country: 'VEN',
        conmebolRanking: 78,
        squad: createGenericSquad(912801, 'Monagas', 68, '#0033A0', '#C8102E')
    },

    // --- BOLIVIA SUDAMERICANA (4) ---
    {
        id: 9137,
        name: 'Oriente Petrolero',
        shortName: 'Oriente Pet.',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 7000000,
        transferBudget: 2000000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#00843D',
        secondaryColor: '#FFFFFF',
        country: 'BOL',
        conmebolRanking: 68,
        squad: createGenericSquad(913701, 'Oriente Pet.', 70, '#00843D', '#FFFFFF')
    },
    {
        id: 9138,
        name: 'Club Blooming',
        shortName: 'Blooming',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 6500000,
        transferBudget: 1700000,
        tier: 'Mid',
        teamMorale: 'Normal',
        primaryColor: '#0099FF',
        secondaryColor: '#FFFFFF',
        country: 'BOL',
        conmebolRanking: 70,
        squad: createGenericSquad(913801, 'Blooming', 70, '#0099FF', '#FFFFFF')
    },
    {
        id: 9139,
        name: 'Real Tomayapo',
        shortName: 'Tomayapo',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 5000000,
        transferBudget: 1200000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#008080',
        secondaryColor: '#FFFFFF',
        country: 'BOL',
        conmebolRanking: 85,
        squad: createGenericSquad(913901, 'Tomayapo', 67, '#008080', '#FFFFFF')
    },
    {
        id: 9140,
        name: 'Nacional Potosí',
        shortName: 'Nac. Potosí',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 5500000,
        transferBudget: 1300000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#C8102E',
        secondaryColor: '#FFFFFF',
        country: 'BOL',
        conmebolRanking: 75,
        squad: createGenericSquad(914001, 'Nac. Potosí', 68, '#C8102E', '#FFFFFF')
    },

    // --- ECUADOR SUDAMERICANA (4) -> Promovidos a LIGA_ECUADOR ---
    {
        id: 9141,
        name: 'Universidad Católica (Ecu)',
        shortName: 'U. Católica (Ecu)',
        logo: '',
        leagueId: LeagueId.LIGA_ECUADOR,
        budget: 9500000,
        transferBudget: 2800000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#003366',
        secondaryColor: '#FFD100',
        country: 'ECU',
        conmebolRanking: 46,
        squad: createGenericSquad(914101, 'U. Católica (Ecu)', 72, '#003366', '#FFD100')
    },
    {
        id: 9142,
        name: 'Delfín SC',
        shortName: 'Delfín SC',
        logo: '',
        leagueId: LeagueId.SERIE_B_ECU,
        budget: 7000000,
        transferBudget: 2000000,
        tier: 'Mid',
        teamMorale: 'Normal',
        primaryColor: '#002B49',
        secondaryColor: '#FFD100',
        country: 'ECU',
        conmebolRanking: 64,
        squad: createGenericSquad(914201, 'Delfín SC', 70, '#002B49', '#FFD100')
    },
    {
        id: 9143,
        name: 'SD Aucas',
        shortName: 'Aucas',
        logo: '',
        leagueId: LeagueId.LIGA_ECUADOR,
        budget: 8500000,
        transferBudget: 2400000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#FFD100',
        secondaryColor: '#C8102E',
        country: 'ECU',
        conmebolRanking: 56,
        squad: createGenericSquad(914301, 'Aucas', 71, '#FFD100', '#C8102E')
    },
    {
        id: 9144,
        name: 'Deportivo Cuenca',
        shortName: 'Dep. Cuenca',
        logo: '',
        leagueId: LeagueId.LIGA_ECUADOR,
        budget: 6500000,
        transferBudget: 1800000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#C8102E',
        secondaryColor: '#000000',
        country: 'ECU',
        conmebolRanking: 74,
        squad: createGenericSquad(914401, 'Dep. Cuenca', 69, '#C8102E', '#000000')
    },

    // --- PERÚ SUDAMERICANA (4) ---
    {
        id: 9145,
        name: 'Universidad César Vallejo',
        shortName: 'César Vallejo',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 7500000,
        transferBudget: 2100000,
        tier: 'Mid',
        teamMorale: 'Normal',
        primaryColor: '#003366',
        secondaryColor: '#FF6600',
        country: 'PER',
        conmebolRanking: 66,
        squad: createGenericSquad(914501, 'César Vallejo', 70, '#003366', '#FF6600')
    },
    {
        id: 9146,
        name: 'Cusco FC',
        shortName: 'Cusco FC',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 6500000,
        transferBudget: 1700000,
        tier: 'Mid',
        teamMorale: 'Normal',
        primaryColor: '#000000',
        secondaryColor: '#FFD100',
        country: 'PER',
        conmebolRanking: 76,
        squad: createGenericSquad(914601, 'Cusco FC', 69, '#000000', '#FFD100')
    },
    {
        id: 9147,
        name: 'Cienciano',
        shortName: 'Cienciano',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 8000000,
        transferBudget: 2200000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#C8102E',
        secondaryColor: '#FFFFFF',
        country: 'PER',
        conmebolRanking: 57,
        squad: createGenericSquad(914701, 'Cienciano', 71, '#C8102E', '#FFFFFF')
    },
    {
        id: 9148,
        name: 'Sport Huancayo',
        shortName: 'Sp. Huancayo',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 6000000,
        transferBudget: 1500000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#C8102E',
        secondaryColor: '#008000',
        country: 'PER',
        conmebolRanking: 73,
        squad: createGenericSquad(914801, 'Sp. Huancayo', 69, '#C8102E', '#008000')
    },

    // --- URUGUAY SUDAMERICANA (4) -> Promovidos a LIGA_URUGUAYA ---
    {
        id: 9149,
        name: 'Danubio FC',
        shortName: 'Danubio',
        logo: '',
        leagueId: LeagueId.SEGUNDA_DIVISION_URU,
        budget: 9000000,
        transferBudget: 2600000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#FFFFFF',
        secondaryColor: '#000000',
        country: 'URU',
        conmebolRanking: 54,
        squad: createGenericSquad(914901, 'Danubio', 72, '#FFFFFF', '#000000')
    },
    {
        id: 9150,
        name: 'Montevideo Wanderers',
        shortName: 'Wanderers',
        logo: '',
        leagueId: LeagueId.LIGA_URUGUAYA,
        budget: 8500000,
        transferBudget: 2300000,
        tier: 'Mid',
        teamMorale: 'Contento',
        primaryColor: '#000000',
        secondaryColor: '#FFFFFF',
        country: 'URU',
        conmebolRanking: 59,
        squad: createGenericSquad(915001, 'Wanderers', 71, '#000000', '#FFFFFF')
    },
    {
        id: 9151,
        name: 'Cerro Largo FC',
        shortName: 'Cerro Largo',
        logo: '',
        leagueId: LeagueId.SEGUNDA_DIVISION_URU,
        budget: 6000000,
        transferBudget: 1500000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#003366',
        secondaryColor: '#FFFFFF',
        country: 'URU',
        conmebolRanking: 79,
        squad: createGenericSquad(915101, 'Cerro Largo', 69, '#003366', '#FFFFFF')
    },
    {
        id: 9152,
        name: 'Racing Club de Montevideo',
        shortName: 'Racing (Uru)',
        logo: '',
        leagueId: LeagueId.LIGA_URUGUAYA,
        budget: 7000000,
        transferBudget: 1900000,
        tier: 'Mid',
        teamMorale: 'Normal',
        primaryColor: '#008000',
        secondaryColor: '#FFFFFF',
        country: 'URU',
        conmebolRanking: 69,
        squad: createGenericSquad(915201, 'Racing (Uru)', 70, '#008000', '#FFFFFF')
    },

    // --- VENEZUELA SUDAMERICANA (4) ---
    {
        id: 9153,
        name: 'Metropolitanos FC',
        shortName: 'Metropolitanos',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 6500000,
        transferBudget: 1700000,
        tier: 'Mid',
        teamMorale: 'Normal',
        primaryColor: '#660099',
        secondaryColor: '#FFFFFF',
        country: 'VEN',
        conmebolRanking: 67,
        squad: createGenericSquad(915301, 'Metropolitanos', 70, '#660099', '#FFFFFF')
    },
    {
        id: 9154,
        name: 'Academia Puerto Cabello',
        shortName: 'Pto. Cabello',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 6000000,
        transferBudget: 1500000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#003366',
        secondaryColor: '#FF6600',
        country: 'VEN',
        conmebolRanking: 80,
        squad: createGenericSquad(915401, 'Pto. Cabello', 69, '#003366', '#FF6600')
    },
    {
        id: 9155,
        name: 'Deportivo La Guaira',
        shortName: 'La Guaira',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 6000000,
        transferBudget: 1500000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#FF6600',
        secondaryColor: '#5C2D91',
        country: 'VEN',
        conmebolRanking: 77,
        squad: createGenericSquad(915501, 'La Guaira', 69, '#FF6600', '#5C2D91')
    },
    {
        id: 9156,
        name: 'Deportivo Rayo Zuliano',
        shortName: 'Rayo Zuliano',
        logo: '',
        leagueId: 'CONMEBOL',
        budget: 5000000,
        transferBudget: 1200000,
        tier: 'Lower',
        teamMorale: 'Normal',
        primaryColor: '#FFD100',
        secondaryColor: '#003366',
        country: 'VEN',
        conmebolRanking: 88,
        squad: createGenericSquad(915601, 'Rayo Zuliano', 67, '#FFD100', '#003366')
    }
];

// Map of CONMEBOL ranking points and country for Argentina, Brazil and Paraguay teams
export const KNOWN_CONMEBOL_META: Record<string, { country: ConmebolTeamMeta['country']; ranking: number }> = {
    // Argentina
    'River Plate': { country: 'ARG', ranking: 1 },
    'Palmeiras': { country: 'BRA', ranking: 2 },
    'Flamengo': { country: 'BRA', ranking: 3 },
    'Boca Juniors': { country: 'ARG', ranking: 4 },
    'São Paulo': { country: 'BRA', ranking: 5 },
    'Fluminense': { country: 'BRA', ranking: 6 },
    'Atlético Mineiro': { country: 'BRA', ranking: 7 },
    'Club Nacional de Football': { country: 'URU', ranking: 8 },
    'Peñarol': { country: 'URU', ranking: 9 },
    'Independiente del Valle': { country: 'ECU', ranking: 10 },
    'Club Olimpia': { country: 'PAR', ranking: 11 },
    'LDU Quito': { country: 'ECU', ranking: 12 },
    'Racing Club': { country: 'ARG', ranking: 13 },
    'Sport Club Internacional': { country: 'BRA', ranking: 14 },
    'Grêmio': { country: 'BRA', ranking: 15 },
    'Atlético Nacional': { country: 'COL', ranking: 16 },
    'Cerro Porteño': { country: 'PAR', ranking: 17 },
    'Colo-Colo': { country: 'CHI', ranking: 18 },
    'Estudiantes de La Plata': { country: 'ARG', ranking: 19 },
    'Club Libertad': { country: 'PAR', ranking: 20 },
    'Botafogo': { country: 'BRA', ranking: 21 },
    'Barcelona SC': { country: 'ECU', ranking: 22 },
    'Vélez Sarsfield': { country: 'ARG', ranking: 23 },
    'Corinthians': { country: 'BRA', ranking: 24 },
    'San Lorenzo': { country: 'ARG', ranking: 25 },
    'Talleres (Córdoba)': { country: 'ARG', ranking: 26 },
    'Club Bolívar': { country: 'BOL', ranking: 27 },
    'Junior de Barranquilla': { country: 'COL', ranking: 28 },
    'Junior': { country: 'COL', ranking: 28 },
    'Defensa y Justicia': { country: 'ARG', ranking: 29 },
    'Millonarios': { country: 'COL', ranking: 30 },
    'América de Cali': { country: 'COL', ranking: 33 },
    'Independiente Medellín': { country: 'COL', ranking: 36 },
    'DIM': { country: 'COL', ranking: 36 },
    'Deportes Tolima': { country: 'COL', ranking: 40 },
    'Independiente Santa Fe': { country: 'COL', ranking: 44 },
    'Santa Fe': { country: 'COL', ranking: 44 },
    'Once Caldas': { country: 'COL', ranking: 48 },
    'Deportivo Cali': { country: 'COL', ranking: 50 },
};

export const getTeamConmebolMeta = (team: Team): ConmebolTeamMeta => {
    // Check if team is in extra list
    const extra = SOUTH_AMERICAN_EXTRA_TEAMS.find(t => t.id === team.id);
    if (extra) {
        return { country: extra.country, conmebolRanking: extra.conmebolRanking };
    }
    // Check by name in known meta
    const match = KNOWN_CONMEBOL_META[team.name] || KNOWN_CONMEBOL_META[team.shortName || ''];
    if (match) {
        return { country: match.country, conmebolRanking: match.ranking };
    }
    // Fallback by leagueId
    if (team.leagueId === LeagueId.LIGA_ARGENTINA || team.leagueId === LeagueId.PRIMERA_NACIONAL) {
        return { country: 'ARG', conmebolRanking: 40 + (team.id % 40) };
    }
    if (team.leagueId === LeagueId.BRASILEIRAO || team.leagueId === LeagueId.SERIE_B_BR) {
        return { country: 'BRA', conmebolRanking: 25 + (team.id % 40) };
    }
    if (team.leagueId === LeagueId.COPA_DE_PRIMERA || team.leagueId === LeagueId.DIVISION_INTERMEDIA_PAR) {
        return { country: 'PAR', conmebolRanking: 35 + (team.id % 35) };
    }
    if (team.leagueId === LeagueId.PRIMERA_DIVISION_CHILE || team.leagueId === LeagueId.PRIMERA_B_CHILE) {
        return { country: 'CHI', conmebolRanking: 35 + (team.id % 35) };
    }
    if (team.leagueId === LeagueId.PRIMERA_A_COLOMBIA || team.leagueId === LeagueId.PRIMERA_B_COLOMBIA) {
        return { country: 'COL', conmebolRanking: 35 + (team.id % 35) };
    }
    if (team.leagueId === LeagueId.LIGA_URUGUAYA || team.leagueId === LeagueId.SEGUNDA_DIVISION_URU) {
        return { country: 'URU', conmebolRanking: 42 + (team.id % 35) };
    }
    if (team.leagueId === LeagueId.LIGA_ECUADOR || team.leagueId === LeagueId.SERIE_B_ECU) {
        return { country: 'ECU', conmebolRanking: 42 + (team.id % 35) };
    }
    return { country: 'ARG', conmebolRanking: 99 };
};
