import { Team, LeagueId, Player } from '../../types';
import { createGenericSquad } from './squadHelpers';

const buildSquad = (
    teamId: number,
    teamName: string,
    avgRating: number,
    primaryColor: string,
    secondaryColor: string,
    stars: Omit<Player, 'id'>[]
): Player[] => {
    const base = stars.map((s, idx) => ({
        id: teamId * 100 + idx + 1,
        ...s,
    }));
    const fill = createGenericSquad(teamId * 100 + stars.length + 1, teamName, avgRating, primaryColor, secondaryColor);
    const needed = Math.max(0, 18 - base.length);
    return [...base, ...fill.slice(0, needed)];
};

// Extra clubs to round out Uruguay (promoted from southAmericanClubs.ts: 9121..9124, 9149..9152 -> 8 + 4 = 12)
export const uruguayExpansionTeams: Team[] = [
    { id: 2201, name: 'CA Boston River', shortName: 'Boston River', logo: '', leagueId: LeagueId.LIGA_URUGUAYA, budget: 6500000, transferBudget: 1800000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#C8102E', secondaryColor: '#00843D', squad: createGenericSquad(220101, 'Boston River', 70, '#C8102E', '#00843D') },
    { id: 2202, name: 'Club Atlético Progreso', shortName: 'Progreso', logo: '', leagueId: LeagueId.LIGA_URUGUAYA, budget: 5500000, transferBudget: 1400000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#FFD100', secondaryColor: '#C8102E', squad: createGenericSquad(220201, 'Progreso', 68, '#FFD100', '#C8102E') },
    { id: 2203, name: 'River Plate (Uru)', shortName: 'River Plate UY', logo: '', leagueId: LeagueId.LIGA_URUGUAYA, budget: 6000000, transferBudget: 1600000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#C8102E', secondaryColor: '#FFFFFF', squad: createGenericSquad(220301, 'River UY', 69, '#C8102E', '#FFFFFF') },
    { id: 2204, name: 'Miramar Misiones', shortName: 'Miramar', logo: '', leagueId: LeagueId.LIGA_URUGUAYA, budget: 5000000, transferBudget: 1200000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#000000', secondaryColor: '#FFFFFF', squad: createGenericSquad(220401, 'Miramar', 67, '#000000', '#FFFFFF') },
    { id: 2205, name: 'CA Cerro', shortName: 'Cerro', logo: '', leagueId: LeagueId.LIGA_URUGUAYA, budget: 5200000, transferBudget: 1300000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#6CB4EE', secondaryColor: '#FFFFFF', squad: createGenericSquad(220501, 'CA Cerro', 68, '#6CB4EE', '#FFFFFF') },
    { id: 2206, name: 'Montevideo City Torque', shortName: 'MC Torque', logo: '', leagueId: LeagueId.LIGA_URUGUAYA, budget: 7500000, transferBudget: 2400000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#6CABDD', secondaryColor: '#1C2C5B', squad: createGenericSquad(220601, 'MC Torque', 69, '#6CABDD', '#1C2C5B') },
    { id: 2207, name: 'Juventud de Las Piedras', shortName: 'Juventud', logo: '', leagueId: LeagueId.LIGA_URUGUAYA, budget: 4800000, transferBudget: 1100000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#0055A5', secondaryColor: '#FFFFFF', squad: createGenericSquad(220701, 'Juventud', 67, '#0055A5', '#FFFFFF') },
    { id: 2208, name: 'Plaza Colonia', shortName: 'Plaza Colonia', logo: '', leagueId: LeagueId.LIGA_URUGUAYA, budget: 4900000, transferBudget: 1200000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#00843D', secondaryColor: '#FFFFFF', squad: createGenericSquad(220801, 'Plaza Colonia', 68, '#00843D', '#FFFFFF') },
    // Segunda División Profesional Uruguay (14 clubes)
    { id: 2701, name: 'Rampla Juniors', shortName: 'Rampla', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2400000, transferBudget: 500000, tier: 'Top', teamMorale: 'Normal', primaryColor: '#C8102E', secondaryColor: '#00843D', squad: createGenericSquad(270101, 'Rampla', 65, '#C8102E', '#00843D') },
    { id: 2702, name: 'CA Fénix', shortName: 'Fénix', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2500000, transferBudget: 550000, tier: 'Top', teamMorale: 'Normal', primaryColor: '#662D91', secondaryColor: '#FFFFFF', squad: createGenericSquad(270201, 'Fénix', 65, '#662D91', '#FFFFFF') },
    { id: 2703, name: 'Deportivo Maldonado', shortName: 'Dep. Maldonado', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2600000, transferBudget: 600000, tier: 'Top', teamMorale: 'Contento', primaryColor: '#C8102E', secondaryColor: '#00843D', squad: createGenericSquad(270301, 'Maldonado', 65, '#C8102E', '#00843D') },
    { id: 2704, name: 'Albion FC', shortName: 'Albion', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2300000, transferBudget: 480000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#C8102E', secondaryColor: '#002B7F', squad: createGenericSquad(270401, 'Albion', 64, '#C8102E', '#002B7F') },
    { id: 2705, name: 'CA Rentistas', shortName: 'Rentistas', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2200000, transferBudget: 450000, tier: 'Mid', teamMorale: 'Normal', primaryColor: '#C8102E', secondaryColor: '#FFFFFF', squad: createGenericSquad(270501, 'Rentistas', 64, '#C8102E', '#FFFFFF') },
    { id: 2706, name: 'Atenas de San Carlos', shortName: 'Atenas SC', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2100000, transferBudget: 420000, tier: 'Mid', teamMorale: 'Normal', primaryColor: '#0055A5', secondaryColor: '#FFFFFF', squad: createGenericSquad(270601, 'Atenas SC', 64, '#0055A5', '#FFFFFF') },
    { id: 2707, name: 'Tacuarembó FC', shortName: 'Tacuarembó', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2100000, transferBudget: 420000, tier: 'Mid', teamMorale: 'Normal', primaryColor: '#C8102E', secondaryColor: '#FFFFFF', squad: createGenericSquad(270701, 'Tacuarembó', 63, '#C8102E', '#FFFFFF') },
    { id: 2708, name: 'Oriental de La Paz', shortName: 'Oriental', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2000000, transferBudget: 400000, tier: 'Mid', teamMorale: 'Normal', primaryColor: '#87CEEB', secondaryColor: '#FFFFFF', squad: createGenericSquad(270801, 'Oriental', 63, '#87CEEB', '#FFFFFF') },
    { id: 2709, name: 'Uruguay Montevideo', shortName: 'U. Montevideo', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2200000, transferBudget: 450000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#87CEEB', secondaryColor: '#000000', squad: createGenericSquad(270901, 'U. Montevideo', 64, '#87CEEB', '#000000') },
    { id: 2710, name: 'CS Cerrito', shortName: 'Cerrito', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2000000, transferBudget: 400000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#00843D', secondaryColor: '#FFD100', squad: createGenericSquad(271001, 'Cerrito', 63, '#00843D', '#FFD100') },
    { id: 2711, name: 'La Luz FC', shortName: 'La Luz', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2000000, transferBudget: 400000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#00843D', secondaryColor: '#FFFFFF', squad: createGenericSquad(271101, 'La Luz', 63, '#00843D', '#FFFFFF') },
    { id: 2712, name: 'IA Sud América', shortName: 'Sud América', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2100000, transferBudget: 420000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#FF6600', secondaryColor: '#000000', squad: createGenericSquad(271201, 'Sud América', 63, '#FF6600', '#000000') },
    { id: 2713, name: 'Colón FC', shortName: 'Colón FC', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 2000000, transferBudget: 400000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#00843D', secondaryColor: '#FFFFFF', squad: createGenericSquad(271301, 'Colón FC', 63, '#00843D', '#FFFFFF') },
    { id: 2714, name: 'Artigas SAD', shortName: 'Artigas', logo: '', leagueId: LeagueId.SEGUNDA_DIVISION_URU, budget: 1900000, transferBudget: 380000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#0038A8', secondaryColor: '#C8102E', squad: createGenericSquad(271401, 'Artigas', 62, '#0038A8', '#C8102E') },
];

// Extra clubs to round out Ecuador (promoted from southAmericanClubs.ts: 9113..9116, 9141..9144 -> 8 + 4 = 12)
export const ecuadorExpansionTeams: Team[] = [
    { id: 2301, name: 'El Nacional', shortName: 'El Nacional', logo: '', leagueId: LeagueId.LIGA_ECUADOR, budget: 8000000, transferBudget: 2400000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#C8102E', secondaryColor: '#002B7F', squad: createGenericSquad(230101, 'El Nacional', 70, '#C8102E', '#002B7F') },
    { id: 2302, name: 'Orense SC', shortName: 'Orense', logo: '', leagueId: LeagueId.LIGA_ECUADOR, budget: 6500000, transferBudget: 1900000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#00843D', secondaryColor: '#FFFFFF', squad: createGenericSquad(230201, 'Orense', 69, '#00843D', '#FFFFFF') },
    { id: 2303, name: 'Mushuc Runa SC', shortName: 'Mushuc Runa', logo: '', leagueId: LeagueId.LIGA_ECUADOR, budget: 6000000, transferBudget: 1700000, tier: 'Lower', teamMorale: 'Contento', primaryColor: '#00843D', secondaryColor: '#C8102E', squad: createGenericSquad(230301, 'Mushuc Runa', 69, '#00843D', '#C8102E') },
    { id: 2304, name: 'CSD Macará', shortName: 'Macará', logo: '', leagueId: LeagueId.LIGA_ECUADOR, budget: 5800000, transferBudget: 1500000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#0072CE', secondaryColor: '#FFFFFF', squad: createGenericSquad(230401, 'Macará', 68, '#0072CE', '#FFFFFF') },
    { id: 2305, name: 'Técnico Universitario', shortName: 'Téc. Univ.', logo: '', leagueId: LeagueId.LIGA_ECUADOR, budget: 5600000, transferBudget: 1400000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#C8102E', secondaryColor: '#FFFFFF', squad: createGenericSquad(230501, 'Téc. Univ.', 68, '#C8102E', '#FFFFFF') },
    { id: 2306, name: 'Libertad FC (Ecu)', shortName: 'Libertad EC', logo: '', leagueId: LeagueId.LIGA_ECUADOR, budget: 5200000, transferBudget: 1300000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#FF6600', secondaryColor: '#000000', squad: createGenericSquad(230601, 'Libertad EC', 67, '#FF6600', '#000000') },
    { id: 2307, name: 'Vinotinto Ecuador', shortName: 'Vinotinto EC', logo: '', leagueId: LeagueId.LIGA_ECUADOR, budget: 5500000, transferBudget: 1400000, tier: 'Lower', teamMorale: 'Contento', primaryColor: '#7A0026', secondaryColor: '#FFFFFF', squad: createGenericSquad(230701, 'Vinotinto EC', 68, '#7A0026', '#FFFFFF') },
    { id: 2308, name: 'Manta FC', shortName: 'Manta FC', logo: '', leagueId: LeagueId.LIGA_ECUADOR, budget: 5200000, transferBudget: 1300000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#0072CE', secondaryColor: '#FFFFFF', squad: createGenericSquad(230801, 'Manta FC', 67, '#0072CE', '#FFFFFF') },
    // LigaPro Serie B Ecuador (12 clubes)
    { id: 2601, name: 'Imbabura SC', shortName: 'Imbabura', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 2500000, transferBudget: 550000, tier: 'Top', teamMorale: 'Normal', primaryColor: '#002B7F', secondaryColor: '#C8102E', squad: createGenericSquad(260101, 'Imbabura', 65, '#002B7F', '#C8102E') },
    { id: 2602, name: 'Cumbayá FC', shortName: 'Cumbayá', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 2400000, transferBudget: 500000, tier: 'Top', teamMorale: 'Normal', primaryColor: '#FFD100', secondaryColor: '#000000', squad: createGenericSquad(260201, 'Cumbayá', 65, '#FFD100', '#000000') },
    { id: 2603, name: 'Guayaquil City FC', shortName: 'Guayaquil City', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 2700000, transferBudget: 620000, tier: 'Top', teamMorale: 'Contento', primaryColor: '#6CABDD', secondaryColor: '#FFFFFF', squad: createGenericSquad(260301, 'Guayaquil City', 66, '#6CABDD', '#FFFFFF') },
    { id: 2604, name: '9 de Octubre FC', shortName: '9 de Octubre', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 2400000, transferBudget: 500000, tier: 'Mid', teamMorale: 'Normal', primaryColor: '#6CABDD', secondaryColor: '#FFFFFF', squad: createGenericSquad(260401, '9 de Octubre', 64, '#6CABDD', '#FFFFFF') },
    { id: 2605, name: 'Independiente Juniors', shortName: 'IDV Juniors', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 2600000, transferBudget: 600000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#002B7F', secondaryColor: '#FF1493', squad: createGenericSquad(260501, 'IDV Juniors', 65, '#002B7F', '#FF1493') },
    { id: 2606, name: 'Gualaceo SC', shortName: 'Gualaceo', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 2200000, transferBudget: 450000, tier: 'Mid', teamMorale: 'Normal', primaryColor: '#00843D', secondaryColor: '#FFD100', squad: createGenericSquad(260601, 'Gualaceo', 64, '#00843D', '#FFD100') },
    { id: 2607, name: 'Chacaritas FC', shortName: 'Chacaritas', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 2100000, transferBudget: 420000, tier: 'Mid', teamMorale: 'Normal', primaryColor: '#C8102E', secondaryColor: '#000000', squad: createGenericSquad(260701, 'Chacaritas', 63, '#C8102E', '#000000') },
    { id: 2608, name: 'Vargas Torres', shortName: 'Vargas Torres', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 2000000, transferBudget: 400000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#00843D', secondaryColor: '#FFFFFF', squad: createGenericSquad(260801, 'Vargas Torres', 63, '#00843D', '#FFFFFF') },
    { id: 2609, name: 'San Antonio FC', shortName: 'San Antonio', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 2100000, transferBudget: 420000, tier: 'Lower', teamMorale: 'Contento', primaryColor: '#0038A8', secondaryColor: '#FFFFFF', squad: createGenericSquad(260901, 'San Antonio', 63, '#0038A8', '#FFFFFF') },
    { id: 2610, name: 'Leones del Norte', shortName: 'Leones Norte', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 2100000, transferBudget: 420000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#C8102E', secondaryColor: '#FFD100', squad: createGenericSquad(261001, 'Leones Norte', 63, '#C8102E', '#FFD100') },
    { id: 2611, name: '22 de Julio FC', shortName: '22 de Julio', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 1900000, transferBudget: 380000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#00843D', secondaryColor: '#FFFFFF', squad: createGenericSquad(261101, '22 de Julio', 62, '#00843D', '#FFFFFF') },
    { id: 2612, name: 'Atlético Vinotinto', shortName: 'Atl. Vinotinto', logo: '', leagueId: LeagueId.SERIE_B_ECU, budget: 2000000, transferBudget: 400000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#7A0026', secondaryColor: '#FFFFFF', squad: createGenericSquad(261201, 'Atl. Vinotinto', 63, '#7A0026', '#FFFFFF') },
];

// Major League Soccer (MLS - 30 real 2026 franchises, Eastern & Western Conferences)
export const mlsTeams: Team[] = [
    {
        id: 2401, name: 'Inter Miami CF', shortName: 'Inter Miami', logo: '', leagueId: LeagueId.MLS,
        budget: 95000000, transferBudget: 35000000, tier: 'Top', teamMorale: 'Feliz',
        primaryColor: '#F7B5CD', secondaryColor: '#231F20',
        squad: buildSquad(2401, 'Inter Miami', 76, '#F7B5CD', '#231F20', [
            { name: 'L. Messi', position: 'DEL', rating: 88, value: 25000000, wage: 180000, morale: 'Feliz', contractYears: 2, age: 37 },
            { name: 'L. Suárez', position: 'DEL', rating: 81, value: 4000000, wage: 85000, morale: 'Feliz', contractYears: 1, age: 37 },
            { name: 'S. Busquets', position: 'CEN', rating: 80, value: 3000000, wage: 75000, morale: 'Feliz', contractYears: 1, age: 36 },
            { name: 'Jordi Alba', position: 'DEF', rating: 79, value: 3000000, wage: 70000, morale: 'Feliz', contractYears: 1, age: 35 },
            { name: 'F. Redondo', position: 'CEN', rating: 76, value: 9000000, wage: 35000, morale: 'Feliz', contractYears: 4, age: 21 },
            { name: 'D. Callender', position: 'POR', rating: 75, value: 4000000, wage: 28000, morale: 'Contento', contractYears: 3, age: 27 },
        ])
    },
    {
        id: 2402, name: 'LAFC', shortName: 'LAFC', logo: '', leagueId: LeagueId.MLS,
        budget: 65000000, transferBudget: 24000000, tier: 'Top', teamMorale: 'Feliz',
        primaryColor: '#000000', secondaryColor: '#C39E6D',
        squad: buildSquad(2402, 'LAFC', 75, '#000000', '#C39E6D', [
            { name: 'D. Bouanga', position: 'DEL', rating: 80, value: 14000000, wage: 68000, morale: 'Feliz', contractYears: 3, age: 29 },
            { name: 'O. Giroud', position: 'DEL', rating: 79, value: 4000000, wage: 72000, morale: 'Contento', contractYears: 2, age: 38 },
            { name: 'H. Lloris', position: 'POR', rating: 77, value: 2500000, wage: 45000, morale: 'Feliz', contractYears: 2, age: 37 },
            { name: 'M. Bogusz', position: 'CEN', rating: 77, value: 10000000, wage: 36000, morale: 'Feliz', contractYears: 3, age: 23 },
        ])
    },
    {
        id: 2403, name: 'LA Galaxy', shortName: 'LA Galaxy', logo: '', leagueId: LeagueId.MLS,
        budget: 62000000, transferBudget: 22000000, tier: 'Top', teamMorale: 'Feliz',
        primaryColor: '#00245D', secondaryColor: '#FFD200',
        squad: buildSquad(2403, 'LA Galaxy', 75, '#00245D', '#FFD200', [
            { name: 'Riqui Puig', position: 'CEN', rating: 81, value: 20000000, wage: 75000, morale: 'Feliz', contractYears: 4, age: 25 },
            { name: 'Gabriel Pec', position: 'DEL', rating: 78, value: 14000000, wage: 48000, morale: 'Feliz', contractYears: 4, age: 23 },
            { name: 'J. Paintsil', position: 'DEL', rating: 77, value: 11000000, wage: 45000, morale: 'Feliz', contractYears: 4, age: 26 },
        ])
    },
    {
        id: 2404, name: 'Columbus Crew', shortName: 'Columbus', logo: '', leagueId: LeagueId.MLS,
        budget: 56000000, transferBudget: 19000000, tier: 'Top', teamMorale: 'Feliz',
        primaryColor: '#FEDD00', secondaryColor: '#000000',
        squad: buildSquad(2404, 'Columbus', 75, '#FEDD00', '#000000', [
            { name: 'Cucho Hernández', position: 'DEL', rating: 81, value: 18000000, wage: 68000, morale: 'Feliz', contractYears: 3, age: 25 },
            { name: 'Diego Rossi', position: 'DEL', rating: 77, value: 11000000, wage: 48000, morale: 'Feliz', contractYears: 3, age: 26 },
            { name: 'D. Nagbe', position: 'CEN', rating: 76, value: 4500000, wage: 42000, morale: 'Feliz', contractYears: 2, age: 34 },
        ])
    },
    {
        id: 2405, name: 'Seattle Sounders FC', shortName: 'Seattle', logo: '', leagueId: LeagueId.MLS,
        budget: 50000000, transferBudget: 16000000, tier: 'Top', teamMorale: 'Contento',
        primaryColor: '#5D9741', secondaryColor: '#005595',
        squad: buildSquad(2405, 'Seattle', 74, '#5D9741', '#005595', [
            { name: 'Jordan Morris', position: 'DEL', rating: 76, value: 7500000, wage: 45000, morale: 'Feliz', contractYears: 3, age: 30 },
            { name: 'Pedro de la Vega', position: 'DEL', rating: 75, value: 8500000, wage: 38000, morale: 'Contento', contractYears: 4, age: 23 },
            { name: 'S. Frei', position: 'POR', rating: 75, value: 2000000, wage: 30000, morale: 'Feliz', contractYears: 2, age: 38 },
        ])
    },
    { id: 2406, name: 'FC Cincinnati', shortName: 'Cincinnati', logo: '', leagueId: LeagueId.MLS, budget: 48000000, transferBudget: 15000000, tier: 'Top', teamMorale: 'Feliz', primaryColor: '#F05323', secondaryColor: '#263B80', squad: createGenericSquad(240601, 'Cincinnati', 74, '#F05323', '#263B80') },
    { id: 2407, name: 'Atlanta United', shortName: 'Atlanta Utd', logo: '', leagueId: LeagueId.MLS, budget: 52000000, transferBudget: 17000000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#A2001D', secondaryColor: '#000000', squad: createGenericSquad(240701, 'Atlanta Utd', 73, '#A2001D', '#000000') },
    { id: 2408, name: 'New York City FC', shortName: 'NYCFC', logo: '', leagueId: LeagueId.MLS, budget: 44000000, transferBudget: 14000000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#6CACE4', secondaryColor: '#041E42', squad: createGenericSquad(240801, 'NYCFC', 73, '#6CACE4', '#041E42') },
    { id: 2409, name: 'New York Red Bulls', shortName: 'NY Red Bulls', logo: '', leagueId: LeagueId.MLS, budget: 42000000, transferBudget: 13000000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#D50032', secondaryColor: '#FFFFFF', squad: createGenericSquad(240901, 'NY Red Bulls', 73, '#D50032', '#FFFFFF') },
    { id: 2410, name: 'Orlando City SC', shortName: 'Orlando City', logo: '', leagueId: LeagueId.MLS, budget: 40000000, transferBudget: 12000000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#633492', secondaryColor: '#FDE192', squad: createGenericSquad(241001, 'Orlando City', 72, '#633492', '#FDE192') },
    { id: 2411, name: 'Philadelphia Union', shortName: 'Philadelphia', logo: '', leagueId: LeagueId.MLS, budget: 38000000, transferBudget: 11000000, tier: 'Mid', teamMorale: 'Normal', primaryColor: '#071B2C', secondaryColor: '#B19B69', squad: createGenericSquad(241101, 'Philadelphia', 72, '#071B2C', '#B19B69') },
    { id: 2412, name: 'Houston Dynamo FC', shortName: 'Houston', logo: '', leagueId: LeagueId.MLS, budget: 35000000, transferBudget: 10000000, tier: 'Mid', teamMorale: 'Normal', primaryColor: '#F68712', secondaryColor: '#101820', squad: createGenericSquad(241201, 'Houston', 72, '#F68712', '#101820') },
    { id: 2413, name: 'Portland Timbers', shortName: 'Portland', logo: '', leagueId: LeagueId.MLS, budget: 34000000, transferBudget: 9500000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#00482B', secondaryColor: '#D69A00', squad: createGenericSquad(241301, 'Portland', 71, '#00482B', '#D69A00') },
    { id: 2414, name: 'Toronto FC', shortName: 'Toronto FC', logo: '', leagueId: LeagueId.MLS, budget: 40000000, transferBudget: 12000000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#E31937', secondaryColor: '#455560', squad: createGenericSquad(241401, 'Toronto FC', 71, '#E31937', '#455560') },
    { id: 2415, name: 'Austin FC', shortName: 'Austin FC', logo: '', leagueId: LeagueId.MLS, budget: 36000000, transferBudget: 10500000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#00B140', secondaryColor: '#000000', squad: createGenericSquad(241501, 'Austin FC', 72, '#00B140', '#000000') },
    { id: 2416, name: 'Charlotte FC', shortName: 'Charlotte', logo: '', leagueId: LeagueId.MLS, budget: 38000000, transferBudget: 11500000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#1A85C8', secondaryColor: '#000000', squad: createGenericSquad(241601, 'Charlotte', 72, '#1A85C8', '#000000') },
    { id: 2417, name: 'Chicago Fire FC', shortName: 'Chicago Fire', logo: '', leagueId: LeagueId.MLS, budget: 37000000, transferBudget: 11000000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#FF0000', secondaryColor: '#141B4D', squad: createGenericSquad(241701, 'Chicago Fire', 71, '#FF0000', '#141B4D') },
    { id: 2418, name: 'Colorado Rapids', shortName: 'Colorado', logo: '', leagueId: LeagueId.MLS, budget: 33000000, transferBudget: 9500000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#862633', secondaryColor: '#9CC2EA', squad: createGenericSquad(241801, 'Colorado', 71, '#862633', '#9CC2EA') },
    { id: 2419, name: 'FC Dallas', shortName: 'FC Dallas', logo: '', leagueId: LeagueId.MLS, budget: 36000000, transferBudget: 10500000, tier: 'Mid', teamMorale: 'Normal', primaryColor: '#BF0D3E', secondaryColor: '#00205B', squad: createGenericSquad(241901, 'FC Dallas', 72, '#BF0D3E', '#00205B') },
    { id: 2420, name: 'D.C. United', shortName: 'D.C. United', logo: '', leagueId: LeagueId.MLS, budget: 34000000, transferBudget: 10000000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#000000', secondaryColor: '#EF3E42', squad: createGenericSquad(242001, 'D.C. United', 71, '#000000', '#EF3E42') },
    { id: 2421, name: 'Minnesota United FC', shortName: 'Minnesota', logo: '', leagueId: LeagueId.MLS, budget: 36000000, transferBudget: 10500000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#8CD2F4', secondaryColor: '#231F20', squad: createGenericSquad(242101, 'Minnesota', 72, '#8CD2F4', '#231F20') },
    { id: 2422, name: 'CF Montréal', shortName: 'Montréal', logo: '', leagueId: LeagueId.MLS, budget: 31000000, transferBudget: 8500000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#0033A1', secondaryColor: '#000000', squad: createGenericSquad(242201, 'Montréal', 70, '#0033A1', '#000000') },
    { id: 2423, name: 'Nashville SC', shortName: 'Nashville SC', logo: '', leagueId: LeagueId.MLS, budget: 37000000, transferBudget: 11000000, tier: 'Mid', teamMorale: 'Normal', primaryColor: '#ECE83A', secondaryColor: '#1F1646', squad: createGenericSquad(242301, 'Nashville SC', 72, '#ECE83A', '#1F1646') },
    { id: 2424, name: 'New England Revolution', shortName: 'New England', logo: '', leagueId: LeagueId.MLS, budget: 35000000, transferBudget: 10000000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#0A2240', secondaryColor: '#CE0E2D', squad: createGenericSquad(242401, 'New England', 71, '#0A2240', '#CE0E2D') },
    { id: 2425, name: 'Real Salt Lake', shortName: 'Real Salt Lake', logo: '', leagueId: LeagueId.MLS, budget: 36000000, transferBudget: 10500000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#B30838', secondaryColor: '#013A81', squad: createGenericSquad(242501, 'Real Salt Lake', 72, '#B30838', '#013A81') },
    { id: 2426, name: 'San Diego FC', shortName: 'San Diego FC', logo: '', leagueId: LeagueId.MLS, budget: 44000000, transferBudget: 14000000, tier: 'Mid', teamMorale: 'Feliz', primaryColor: '#002D62', secondaryColor: '#A6B1B9', squad: createGenericSquad(242601, 'San Diego FC', 72, '#002D62', '#A6B1B9') },
    { id: 2427, name: 'San Jose Earthquakes', shortName: 'San Jose', logo: '', leagueId: LeagueId.MLS, budget: 32000000, transferBudget: 9000000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#0067B1', secondaryColor: '#000000', squad: createGenericSquad(242701, 'San Jose', 70, '#0067B1', '#000000') },
    { id: 2428, name: 'Sporting Kansas City', shortName: 'Sporting KC', logo: '', leagueId: LeagueId.MLS, budget: 35000000, transferBudget: 10000000, tier: 'Lower', teamMorale: 'Normal', primaryColor: '#002F65', secondaryColor: '#91B0D5', squad: createGenericSquad(242801, 'Sporting KC', 71, '#002F65', '#91B0D5') },
    { id: 2429, name: 'St. Louis City SC', shortName: 'St. Louis City', logo: '', leagueId: LeagueId.MLS, budget: 36000000, transferBudget: 10500000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#DD004A', secondaryColor: '#00153C', squad: createGenericSquad(242901, 'St. Louis City', 72, '#DD004A', '#00153C') },
    { id: 2430, name: 'Vancouver Whitecaps FC', shortName: 'Vancouver', logo: '', leagueId: LeagueId.MLS, budget: 37000000, transferBudget: 11000000, tier: 'Mid', teamMorale: 'Contento', primaryColor: '#00245E', secondaryColor: '#9DC2EA', squad: createGenericSquad(243001, 'Vancouver', 72, '#00245E', '#9DC2EA') },
];
