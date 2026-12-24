
// The React import is necessary to use the React.ReactNode type for component-based logos.
import React from 'react';

export type Morale = 'Feliz' | 'Contento' | 'Normal' | 'Descontento' | 'Enojado';

export interface Trophy {
  id: string;
  name: string; // Ej: "Premier League", "FA Cup"
  season: number;
  type: 'league' | 'cup';
}

export interface PlayerStats {
  goals: number;
  assists: number;
  minutes: number;
  appearances: number;
  yellowCards: number;
  redCards: number;
  cleanSheets?: number;
  averageRating?: number;
}

export type SquadRole = 'Key' | 'FirstTeam' | 'Rotation' | 'Prospect';
export type PotentialTier = 'Wonderkid' | 'Star' | 'Solid' | 'Veteran';
export type GameMode = 'REALISTIC' | 'FREE';

export interface LoanInfo {
  parentTeamId: number;
  parentTeamName: string;
  loanedToTeamId: number;
  loanedToTeamName: string;
  seasonsRemaining: number;
  wageSharePct: number; // % paid by borrowing club (0-100)
  originalWage: number;
  loanFee?: number;
  optionToBuyFee?: number;
}

export interface Player {
  id: number;
  name: string;
  position: 'POR' | 'DEF' | 'CEN' | 'DEL';
  rating: number; // 1-100
  potential?: number; // 1-100
  potentialTier?: PotentialTier;
  preferredRole?: SquadRole;
  releaseClause?: number; // in millions
  value: number; // in millions
  wage: number; // per week
  morale: Morale;
  contractYears: number; // years remaining
  isTransferListed?: boolean;
  isUntouchable?: boolean;
  isAcademyProduct?: boolean;
  requestedTransfer?: boolean;
  lastMoraleTalkWeek?: number;
  futureSellOnPct?: number;
  nationality?: PlayerNationality;
  age?: number; // Added for Regens system
  photo?: string; // Optional player face photo URL
  lastSeasonDelta?: number; // Último delta anual de OVR
  inSeasonOvrGain?: number; // Progreso OVR ya ganado durante la temporada en curso
  lastPotentialDelta?: number; // Último delta dinámico de potencial
  peakRating?: number; // Highest OVR reached during current career
  rebornCount?: number; // Number of times reborn after retirement (1, 2, 3...)
  previousPeakRating?: number; // Peak OVR from previous career cycle
  originalPlayerId?: number; // Original catalog player ID to preserve official portrait across rebirths
  loan?: LoanInfo;


  // FASE 6: Stats & Realismo
  stats?: PlayerStats;
  condition?: number; // 0-100 (Energía/Fatiga)
  consecutiveMatches?: number; // Partidos oficiales consecutivos como titular sin descanso
  isInjured?: boolean;
  injuryWeeksRemaining?: number;
  infiltratedRelapseRisk?: number;
  medicalTreatmentWeek?: number;
  isSuspended?: boolean;
  suspensionWeeksRemaining?: number;
}

export interface ContractOffer {
  wage: number; // weekly wage in EUR
  contractYears: number; // 1 to 5 years
  role: SquadRole;
  signingBonus: number; // in millions
}

export interface ContractNegotiationResult {
  decision: 'accepted' | 'rejected' | 'counter';
  message: string;
  patienceRemaining?: number;
  agentFee?: number;
  counterOffer?: {
    wage: number;
    contractYears: number;
    role: SquadRole;
    signingBonus: number;
    releaseClause?: number;
    agentFee?: number;
  };
}

export enum LeagueId {
  PREMIER_LEAGUE = 'PREMIER_LEAGUE',
  CHAMPIONSHIP = 'CHAMPIONSHIP',
  LA_LIGA = 'LA_LIGA',
  SEGUNDA_DIVISION_ESP = 'SEGUNDA_DIVISION_ESP',
  BUNDESLIGA = 'BUNDESLIGA',
  ZWEITE_BUNDESLIGA = 'ZWEITE_BUNDESLIGA',
  SERIE_A = 'SERIE_A',
  SERIE_B_ITA = 'SERIE_B_ITA',
  LIGUE_1 = 'LIGUE_1',
  LIGUE_2 = 'LIGUE_2',
  LIGA_ARGENTINA = 'LIGA_ARGENTINA',
  PRIMERA_NACIONAL = 'PRIMERA_NACIONAL',
  BRASILEIRAO = 'BRASILEIRAO',
  SERIE_B_BR = 'SERIE_B_BR',
  COPA_DE_PRIMERA = 'COPA_DE_PRIMERA',
  DIVISION_INTERMEDIA_PAR = 'DIVISION_INTERMEDIA_PAR',
  LIGA_MX = 'LIGA_MX',
  LIGA_EXPANSION_MX = 'LIGA_EXPANSION_MX',
  PRIMERA_DIVISION_CHILE = 'PRIMERA_DIVISION_CHILE',
  PRIMERA_B_CHILE = 'PRIMERA_B_CHILE',
  PRIMERA_A_COLOMBIA = 'PRIMERA_A_COLOMBIA',
  PRIMERA_B_COLOMBIA = 'PRIMERA_B_COLOMBIA',
  PRIMEIRA_LIGA = 'PRIMEIRA_LIGA',
  LIGA_PORTUGAL_2 = 'LIGA_PORTUGAL_2',
  EREDIVISIE = 'EREDIVISIE',
  EERSTEDIVISIE = 'EERSTEDIVISIE',
  LIGA_URUGUAYA = 'LIGA_URUGUAYA',
  SEGUNDA_DIVISION_URU = 'SEGUNDA_DIVISION_URU',
  LIGA_ECUADOR = 'LIGA_ECUADOR',
  SERIE_B_ECU = 'SERIE_B_ECU',
  MLS = 'MLS'
}

export type ConfederationCode = 'UEFA' | 'CONMEBOL' | 'CONCACAF' | 'AFC' | 'CAF' | 'OFC';

export type GuestConfederationLeagueId = 'UEFA' | 'CONMEBOL' | 'AFC' | 'CAF' | 'OFC';

export type CountryCode =
  | 'ENG' | 'ESP' | 'GER' | 'ITA' | 'FRA' | 'POR' | 'NED'
  | 'ARG' | 'BRA' | 'PAR' | 'MEX' | 'CHI' | 'COL' | 'URU' | 'ECU' | 'USA';

export type PlayerNationality =
  | CountryCode
  | 'URU' | 'PER' | 'ECU' | 'VEN' | 'BOL'
  | 'POR' | 'NED' | 'BEL' | 'CRO' | 'NOR' | 'DEN' | 'SWE' | 'POL' | 'SUI' | 'AUT'
  | 'SVN' | 'SRB' | 'TUR' | 'UKR' | 'SCO' | 'WAL' | 'IRL' | 'NIR' | 'CZE' | 'SVK'
  | 'HUN' | 'GEO' | 'GRE' | 'RUS' | 'ISL' | 'FIN' | 'ALB' | 'KOS' | 'BIH' | 'MKD' | 'ROU' | 'ARM'
  | 'EGY' | 'MAR' | 'SEN' | 'NGA' | 'CIV' | 'GHA' | 'CMR' | 'ALG' | 'MLI' | 'GUI' | 'COD' | 'ZIM' | 'ANG' | 'BFA' | 'TUN' | 'GAB' | 'TOG' | 'RSA'
  | 'USA' | 'CAN' | 'JAM' | 'CRC' | 'PAN'
  | 'JPN' | 'KOR' | 'IRN' | 'KSA' | 'UAE' | 'QAT' | 'AUS' | 'NZL' | 'ISR'
  | 'OTHER';

export const LEAGUE_COUNTRY: Record<LeagueId, CountryCode> = {
  [LeagueId.PREMIER_LEAGUE]: 'ENG',
  [LeagueId.CHAMPIONSHIP]: 'ENG',
  [LeagueId.LA_LIGA]: 'ESP',
  [LeagueId.SEGUNDA_DIVISION_ESP]: 'ESP',
  [LeagueId.BUNDESLIGA]: 'GER',
  [LeagueId.ZWEITE_BUNDESLIGA]: 'GER',
  [LeagueId.SERIE_A]: 'ITA',
  [LeagueId.SERIE_B_ITA]: 'ITA',
  [LeagueId.LIGUE_1]: 'FRA',
  [LeagueId.LIGUE_2]: 'FRA',
  [LeagueId.LIGA_ARGENTINA]: 'ARG',
  [LeagueId.PRIMERA_NACIONAL]: 'ARG',
  [LeagueId.BRASILEIRAO]: 'BRA',
  [LeagueId.SERIE_B_BR]: 'BRA',
  [LeagueId.COPA_DE_PRIMERA]: 'PAR',
  [LeagueId.DIVISION_INTERMEDIA_PAR]: 'PAR',
  [LeagueId.LIGA_MX]: 'MEX',
  [LeagueId.LIGA_EXPANSION_MX]: 'MEX',
  [LeagueId.PRIMERA_DIVISION_CHILE]: 'CHI',
  [LeagueId.PRIMERA_B_CHILE]: 'CHI',
  [LeagueId.PRIMERA_A_COLOMBIA]: 'COL',
  [LeagueId.PRIMERA_B_COLOMBIA]: 'COL',
  [LeagueId.PRIMEIRA_LIGA]: 'POR',
  [LeagueId.LIGA_PORTUGAL_2]: 'POR',
  [LeagueId.EREDIVISIE]: 'NED',
  [LeagueId.EERSTEDIVISIE]: 'NED',
  [LeagueId.LIGA_URUGUAYA]: 'URU',
  [LeagueId.SEGUNDA_DIVISION_URU]: 'URU',
  [LeagueId.LIGA_ECUADOR]: 'ECU',
  [LeagueId.SERIE_B_ECU]: 'ECU',
  [LeagueId.MLS]: 'USA'
};

export interface SquadPower {
  overall: number;   // Dynamic overall squad rating (e.g. 81)
  attack: number;    // Attack rating (e.g. 83)
  midfield: number;  // Midfield rating (e.g. 80)
  defense: number;   // Defense rating (e.g. 79)
}

export interface CustomLineup {
  formation: string; // e.g. '4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '5-3-2', '4-1-4-1', '3-4-3'
  starterIds: number[]; // Ordered starter player IDs matching FORMATION_SLOTS[formation]
  benchIds?: number[]; // Ordered substitute player IDs (up to 7)
  autoRotateTired?: boolean; // Automatically rotates critically fatigued (<65%) starters before match
}

export type ClubComplexKey =
  | 'stadium_vip'
  | 'training_center'
  | 'youth_academy'
  | 'medical_center'
  | 'commercial_complex';

export interface ClubFacilitySlot {
  level: number; // 1..10
  constructionWeeksRemaining?: number;
  constructionTotalWeeks?: number;
  pendingLevel?: number;
}

export interface ClubFacilities {
  trainingCenter: ClubFacilitySlot;    // Ciudad Deportiva / Centro de Entrenamiento
  youthAcademy: ClubFacilitySlot;      // Predio de Cantera y Residencia Juvenil
  medicalCenter: ClubFacilitySlot;     // Centro de Ciencias Médicas y Recuperación
  commercialComplex: ClubFacilitySlot; // Complejo Comercial, Museo y Megatienda
}

export interface Team {
  id: number;
  name: string;
  shortName?: string;
  logo: string;
  leagueId: LeagueId | GuestConfederationLeagueId; // Added for multi-league & CWC guest confederation support
  zone?: 'A' | 'B'; // For Argentine 2026 30-team format
  budget: number; // Main budget in millions
  transferBudget: number; // Transfer budget in millions
  squad: Player[];
  tier: 'Top' | 'Mid' | 'Lower';
  teamMorale: Morale;
  primaryColor: string;
  secondaryColor: string;
  coach?: Coach; // Added for Phase 2: Sports Delegation
  clubStaff?: ClubStaff; // Medical, fitness, sporting director, youth coach
  facilities?: ClubFacilities; // Phase 2: 4 Club Complexes (1..10) + Stadium VIP
  trophyCabinet?: Trophy[]; // Added for Phase 3: Trophies
  stadiumName?: string;
  stadiumCapacity?: number;
  city?: string;
  squadPower?: SquadPower; // Dynamic squad power calculated from active players
  customLineup?: CustomLineup; // User tactical lineup preference
  lastTacticalSignature?: string;
  tacticalStaleCount?: number;
}

export interface Coach {
  id: string;
  name: string;
  age: number;
  nationality: string;
  style: 'Attacking' | 'Defensive' | 'Possession' | 'Counter' | 'Balanced';
  prestige: number; // 1-100, affects signing cost and team morale
  salary: number; // Weekly salary
  signingBonus: number; // Cost to hire
  contractYears?: number; // Remaining contract duration (1-4 years)

  // Tactical Profile
  preferredFormation: '4-3-3' | '4-4-2' | '3-5-2' | '4-2-3-1' | '5-3-2';
  youthDevelopment: number; // 1-100 (affects academy usage)
  riskTolerance: number; // 1-100 (affects rotations)

  // DT AI & Satisfaction
  satisfactionLevel: number; // 1-100
  requestedSignings: CoachRequest[];
  tacticalNotes: string;
}

export interface CoachRequest {
  id: string;
  position: Player['position'];
  minRating: number;
  reason: string;
  priority: 'critical' | 'important' | 'nice_to_have';
}

export type ScoutMissionType = 'WONDERKIDS' | 'EXPIRING_CONTRACTS' | 'FIRST_TEAM' | 'UNDERVALUED';

export type AcademyFocus = 'BALANCED' | 'DEFENSE_GK' | 'CREATIVE_MID' | 'FORWARDS';

export type TrainingRegime = 'BALANCED' | 'REGENERATIVE' | 'INTENSIVE_DEV' | 'TACTICAL_PREP';

export interface ScoutRecommendation {
  id: string;
  playerId: number;
  teamId: number;
  scoutId: string;
  scoutName: string;
  mission: ScoutMissionType;
  accuracy: number;
  estimatedPotentialRange: [number, number];
  foundWeek: number;
}

export interface Scout {
  id: string;
  name: string;
  efficiency: number; // 1-100, how fast they scout
  accuracy: number;   // 1-100, how narrow the rating range is
  specialty?: 'POR' | 'DEF' | 'CEN' | 'DEL' | 'Youth';
  mission?: ScoutMissionType;
  targetPosition?: 'POR' | 'DEF' | 'CEN' | 'DEL';
  salary: number;
  hiringFee: number;
  contractYears?: number;
}

export type StaffRole =
  | 'doctor'
  | 'fitness_coach'
  | 'sporting_director'
  | 'youth_coach'
  | 'commercial_director'
  | 'global_scout_director';

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  power: number; // 1-100 (Rating / Nivel de habilidad)
  salary: number; // Sueldo semanal
  hiringFee: number; // Coste de fichaje
  specialty?: string;
  age?: number;
  nationality?: string;
  contractYears?: number;
}

export interface ClubStaff {
  doctor?: StaffMember;
  fitnessCoach?: StaffMember;
  sportingDirector?: StaffMember;
  youthCoach?: StaffMember;
  commercialDirector?: StaffMember;
  globalScoutDirector?: StaffMember;
}

export interface ClubBaselineSnapshot {
  clubId: number;
  clubName: string;
  leagueId: string;
  startSeason: number;
  initialBalance: number;
  initialDebt: number;
  initialWeeklyWages: number;
  initialActiveMembers: number;
  initialStadiumCapacity: number;
  initialFacilityLevel: number;
  initialSquadOvr: number;
  historicalTitlesBefore: number;
  initialRosterSize: number;
}

export interface WorldTransferRecord {
  season: number;
  playerName: string;
  position?: string;
  rating: number;
  fromTeam: string;
  toTeam: string;
  fee: number;
  isUserClub?: boolean;
}

export interface PresidentialStint {
  clubId: number;
  clubName: string;
  clubLogo?: string;
  startSeason: number;
  endSeason?: number;
  seasonsManaged: number;
  mandatesCompleted: number;
  trophiesWon: string[];
  winPercentage: number;
  totalMatches: number;
  wins: number;
  draws: number;
  losses: number;
  electionsWon: number;
  status: 'ACTIVE' | 'REELECTED' | 'RESIGNED' | 'DEFEATED' | 'SACKED';
  baseline?: ClubBaselineSnapshot;
  finalBalance?: number;
  finalDebt?: number;
  finalActiveMembers?: number;
  finalStadiumCapacity?: number;
  finalFacilityLevel?: number;
  finalSquadOvr?: number;
}

export interface PlayerProfile {
  name: string;
  firstName?: string;
  lastName?: string;
  experience?: number; // Starts at 0
  photo?: string;     // Custom avatar image DataURL or URL
  nationality?: string;
  country?: string;   // Alternative alias for nationality
  age?: number;
  style?: string;     // 'Pragmático' | 'Canterano' | 'Galáctico' | 'Equilibrado'
  preferredStyle?: string;
  satisfaction?: number;
  difficulty?: string;
  gameMode?: GameMode;
  careerStints?: PresidentialStint[];
  careerWins?: number;
  careerDraws?: number;
  careerLosses?: number;
  accountProfileId?: string;
  totalMatches?: number;
  trophiesTotal?: number;
  leagueTitles?: number;
  cupTitles?: number;
  continentalTitles?: number;
  worldTitles?: number;
  promotions?: number;
  mandatesCompleted?: number;
  electionsWon?: number;
  clubsManaged?: string[];
  peakNetWorth?: number;
  careerSnapshots?: Record<string, CareerContributionSnapshot>;
  updatedAt?: string;
}

export interface CareerContributionSnapshot {
  careerId: string;
  clubId?: number;
  clubName: string;
  lastSeason: number;
  matches: number;
  wins: number;
  draws: number;
  losses: number;
  trophiesTotal: number;
  leagueTitles: number;
  cupTitles: number;
  continentalTitles: number;
  worldTitles: number;
  promotions: number;
  mandatesCompleted: number;
  electionsWon: number;
  clubsManaged: string[];
  peakNetWorth: number;
  xpEarned: number;
  updatedAt: string;
}

export type NewsCategory = 'standard' | 'match' | 'transfer' | 'achievement' | 'warning' | 'institutional';

export interface NewsMatchMeta {
  homeTeamId: number;
  awayTeamId: number;
  homeTeamName: string;
  awayTeamName: string;
  homeScore: number;
  awayScore: number;
  competition?: string;
  scorers?: { playerName: string; minute: number }[];
  isUserWin?: boolean;
  isUserDraw?: boolean;
  isUserLoss?: boolean;
  stageName?: string;
  leg?: 1 | 2;
  aggregateScore?: { home: number; away: number };
  penalties?: { home: number; away: number };
  isDerby?: boolean;
  derbyName?: string;
  isCupMatch?: boolean;
}

export interface NewsStatCallout {
  label: string;
  value: string;
  detail?: string;
}

export interface NewsTransferMeta {
  playerId?: number;
  playerName: string;
  playerPhoto?: string;
  position?: string;
  rating?: number;
  fromTeamId?: number;
  fromTeamName: string;
  toTeamId?: number;
  toTeamName: string;
  fee: number;
  isFreeAgent?: boolean;
  isUserClub?: boolean;
}

export interface NewsItem {
  id: string;
  headline: string;
  subheadline?: string;
  body: string;
  quote?: string;
  quoteAuthor?: string;
  date: string;
  type?: NewsCategory;
  sourceName?: string;
  tags?: string[];
  badgeLabel?: string;
  statCallout?: NewsStatCallout;
  isBreaking?: boolean;
  playerId?: number;
  playerName?: string;
  playerPhoto?: string;
  teamId?: number;
  matchMeta?: NewsMatchMeta;
  transferMeta?: NewsTransferMeta;
  transferHighlights?: NewsTransferMeta[];
  image?: string;
}

export interface CwcCardEvent {
  teamId: number;
  playerId: number;
  week: number;
  roundName?: string;
  type: 'YELLOW' | 'SECOND_YELLOW' | 'DIRECT_RED' | 'YELLOW_AND_DIRECT_RED';
}

export interface MatchScorer {
  playerId: number;
  playerName: string;
  minute: number;
}

export interface Match {
  id?: string | number;
  week: number;
  homeTeamId: number;
  awayTeamId: number;
  result?: {
    homeScore: number;
    awayScore: number;
    ninetyMinScore?: { home: number; away: number };
    events?: string[];
    scorers?: MatchScorer[];
    penalties?: { home: number; away: number; };
    cardEvents?: CwcCardEvent[];
    fairPlayDelta?: { home: number; away: number };
  };
  competition?: string; // e.g. 'League', 'Torneo_Apertura', 'Torneo_Clausura', 'Playoffs_Apertura', etc.
  isCupMatch?: boolean;
  isMidweek?: boolean; // True for matches played on a midweek turn
  penalties?: { home: number; away: number; };
  leg?: 1 | 2; // 1 for first leg (ida), 2 for second leg (vuelta)
  aggregateScore?: { home: number; away: number }; // Cumulative aggregate for two-legged ties
  stageName?: string; // e.g. 'Cuartos de Final', 'Semifinal', 'Jornada 1'
}

export interface LeagueTableRow {
  teamId: number;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  form: ('W' | 'D' | 'L')[];
  zone?: 'A' | 'B';
  promedio?: number;
  playedTotal?: number;
  pointsTotal?: number;
}

export interface Offer {
  id: string;
  playerId: number;
  offeringTeamId: number;
  offerValue: number;
  message: string;
  status?: 'pending' | 'negotiating' | 'accepted' | 'rejected';
  counterOfferValue?: number;
  createdWeek?: number;
  expiresWeek?: number;
}

export interface CupRound {
  name: string;
  fixtures: Match[];
  secondLegFixtures?: Match[];
  completed: boolean;
}

export interface CupScorer {
  playerId: number;
  playerName: string;
  teamId: number;
  teamName: string;
  goals: number;
}

export interface CupChampion {
  season: number;
  winnerId: number;
  winnerName: string;
}

export interface CupAssister {
  playerId: number;
  playerName: string;
  teamId: number;
  teamName: string;
  assists: number;
}

export interface CupStatistics {
  topScorers: CupScorer[];
  topAssisters?: CupAssister[];
  championsHistory: CupChampion[];
}

export interface CupGroup {
  id: string;
  name: string;
  teams: number[]; // team IDs
  table: LeagueTableRow[];
  fixtures: Match[];
}

export interface CupCompetition {
  id: string;
  name: string;
  logo?: string;
  type: 'knockout' | 'groups' | 'swiss';
  phase: 'preliminary' | 'qualifying' | 'groups' | 'swiss' | 'knockout' | 'finished';
  groups?: CupGroup[];
  swissTable?: EuropeanTableRow[];
  swissFixtures?: Match[];
  rounds: CupRound[];
  currentRoundIndex: number;
  winnerId?: number;
  statistics?: CupStatistics;
  seededTeamIds?: number[];
  /** Lower number = higher seed (e.g., zone/group rank) for deterministic bracket home-advantage & re-seeding */
  seedRankByTeamId?: Record<number, number>;
  targetEditionYear?: number;
  hostCountry?: string;
  hostTeamId?: number;
  fairPlayByTeamId?: Record<number, number>;
  yellowAccumulatorByPlayerId?: Record<number, number>;
  yellowCardsResetAfterQuarterFinals?: boolean;
}

export interface CwcCycleChampionRecord {
  season: number;
  confederation: ConfederationCode;
  teamId: number;
  teamName: string;
  country: string;
}

export interface CwcClubCycleEntry {
  teamId: number;
  teamName: string;
  confederation: ConfederationCode;
  country: string;
  totalPoints: number;
  seasonPoints: Record<number, number>;
  bestSingleSeasonPoints: number;
  mostRecentSeasonPoints: number;
  goalDifference: number;
  goalsFor: number;
  continentalTitlesInCycle: number[];
}

export interface CwcCycleState {
  cycleStartSeason: number;
  cycleEndSeason: number;
  targetTournamentSeason: number;
  hostCountry: string;
  champions: CwcCycleChampionRecord[];
  clubEntries: Record<number, CwcClubCycleEntry>;
  archivedCycles?: Array<{
    targetTournamentSeason: number;
    hostCountry: string;
    winnerTeamId?: number;
    winnerTeamName?: string;
    qualifiedTeamIds: number[];
    champions: CwcCycleChampionRecord[];
  }>;
}

export interface EuropeanTableRow {
  teamId: number;
  position: number;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
}

export interface EuropeanCompetition {
  id: string;
  name: string;
  participants: number[]; // team IDs
  leagueTable: EuropeanTableRow[];
  leagueFixtures: Match[]; // Swiss format matches
  knockoutRounds: CupRound[];
  currentPhase: 'league' | 'playoff' | 'knockout' | 'finished';
  currentRoundIndex: number; // for knockouts
  winnerId?: number;
}

export type CupKey =
  | 'faCup'
  | 'carabaoCup'
  | 'copaDelRey'
  | 'dfbPokal'
  | 'coppaItalia'
  | 'coupeDeFrance'
  | 'communityShield'
  | 'supercopaEspana'
  | 'dflSupercup'
  | 'supercoppaItaliana'
  | 'tropheeDesChampions'
  | 'copaDoBrasil'
  | 'supercopaDoBrasil'
  | 'copaColombia'
  | 'superligaColombia'
  | 'copaChile'
  | 'supercopaChile'
  | 'tacaPortugal'
  | 'supertacaPortugal'
  | 'knvbBeker'
  | 'johanCruyffShield'
  | 'copaParaguay'
  | 'supercopaParaguay'
  | 'copaUruguay'
  | 'supercopaUruguay'
  | 'copaEcuador'
  | 'supercopaEcuador'
  | 'usOpenCup'
  | 'mlsCupPlayoffs'
  | 'liguillaMx'
  | 'campeonDeCampeones'
  | 'championshipPlayoffs'
  | 'segundaEspPlayoffs'
  | 'serieBItaPlayoffs'
  | 'uruguayPlayoffs'
  | 'bundesligaRelegationPlayoff'
  | 'eredivisieRelegationPlayoff'
  | 'primeiraLigaRelegationPlayoff'
  | 'copaArgentina'
  | 'copaMx'
  | 'aperturaPlayoffs'
  | 'clausuraPlayoffs'
  | 'nacionalPrimerAscenso'
  | 'nacionalReducido'
  | 'championsLeague'
  | 'europaLeague'
  | 'copaLibertadores'
  | 'copaSudamericana'
  | 'recopaSudamericana'
  | 'uefaSuperCup'
  | 'trofeoCampeones'
  | 'supercopaArgentina'
  | 'supercopaInternacional'
  | 'copaIntercontinental'
  | 'clubWorldCup';

export const COMPETITION_TO_CUP_KEY: Record<string, CupKey> = {
  'FA_Cup': 'faCup',
  'Carabao_Cup': 'carabaoCup',
  'Copa_del_Rey': 'copaDelRey',
  'DFB_Pokal': 'dfbPokal',
  'Coppa_Italia': 'coppaItalia',
  'Coupe_de_France': 'coupeDeFrance',
  'Community_Shield': 'communityShield',
  'Supercopa_Espana': 'supercopaEspana',
  'DFL_Supercup': 'dflSupercup',
  'Supercoppa_Italiana': 'supercoppaItaliana',
  'Trophee_des_Champions': 'tropheeDesChampions',
  'Copa_do_Brasil': 'copaDoBrasil',
  'Supercopa_do_Brasil': 'supercopaDoBrasil',
  'Copa_Colombia': 'copaColombia',
  'Superliga_Colombia': 'superligaColombia',
  'Copa_Chile': 'copaChile',
  'Supercopa_Chile': 'supercopaChile',
  'Taca_de_Portugal': 'tacaPortugal',
  'Supertaca_Portugal': 'supertacaPortugal',
  'KNVB_Beker': 'knvbBeker',
  'Johan_Cruyff_Shield': 'johanCruyffShield',
  'Copa_Paraguay': 'copaParaguay',
  'Supercopa_Paraguay': 'supercopaParaguay',
  'Copa_Uruguay': 'copaUruguay',
  'Supercopa_Uruguay': 'supercopaUruguay',
  'Copa_Ecuador': 'copaEcuador',
  'Supercopa_Ecuador': 'supercopaEcuador',
  'US_Open_Cup': 'usOpenCup',
  'MLS_Cup_Playoffs': 'mlsCupPlayoffs',
  'Liguilla_Liga_MX': 'liguillaMx',
  'Campeon_de_Campeones': 'campeonDeCampeones',
  'Championship_Playoffs': 'championshipPlayoffs',
  'Segunda_Esp_Playoffs': 'segundaEspPlayoffs',
  'Serie_B_Ita_Playoffs': 'serieBItaPlayoffs',
  'Uruguay_Playoffs': 'uruguayPlayoffs',
  'Bundesliga_Relegation_Playoff': 'bundesligaRelegationPlayoff',
  'Eredivisie_Relegation_Playoff': 'eredivisieRelegationPlayoff',
  'Primeira_Liga_Relegation_Playoff': 'primeiraLigaRelegationPlayoff',
  'Copa_Argentina': 'copaArgentina',
  'Copa_MX': 'copaMx',
  'Playoffs_Apertura': 'aperturaPlayoffs',
  'Playoffs_Clausura': 'clausuraPlayoffs',
  'Nacional_Primer_Ascenso': 'nacionalPrimerAscenso',
  'Nacional_Reducido': 'nacionalReducido',
  'Champions_League': 'championsLeague',
  'Europa_League': 'europaLeague',
  'Copa_Libertadores': 'copaLibertadores',
  'Copa_Sudamericana': 'copaSudamericana',
  'Recopa_Sudamericana': 'recopaSudamericana',
  'UEFA_Super_Cup': 'uefaSuperCup',
  'Trofeo_de_Campeones': 'trofeoCampeones',
  'Supercopa_Argentina': 'supercopaArgentina',
  'Supercopa_Internacional': 'supercopaInternacional',
  'Copa_Intercontinental': 'copaIntercontinental',
  'Club_World_Cup': 'clubWorldCup',
};

// Presidential System Types
export type PresidentialSalaryRegime = 'STANDARD' | 'HIGH_BONUS' | 'AD_HONOREM';

export interface PresidentialContract {
  regime: PresidentialSalaryRegime;
  weeklySalary: number;
  titleBonus: number;
  signedSeason: number;
}

export interface PresidentialMandate {
  startYear: number;           // Año en que comenzó el mandato
  currentYear: number;          // Año actual del mandato (1-4)
  nextElectionSeason: number;   // Temporada en que habrá elecciones
  isElectionYear: boolean;      // Flag para año electoral
  totalMandates: number;        // Cuántos mandatos ha tenido el presidente
}

export interface FanApproval {
  rating: number;               // 0-100 (votos en elecciones)
  trend: 'rising' | 'stable' | 'falling';
  factors: {
    results: number;            // -20 a +20 (basado en posición liga)
    transfers: number;          // -10 a +10 (fichajes galácticos vs ventas)
    finances: number;           // -10 a +10 (deuda vs superávit)
    promises: number;           // -20 a +20 (promesas cumplidas)
  };
}

export interface ElectoralPromise {
  id: string;
  description: string;
  type: 'league_position' | 'trophy' | 'stadium' | 'transfer' | 'finances' | 'youth' | 'squad_value';
  target: string | number;      // Ej: "Champions League", "PROMOTION", "training:6" o 3
  baseline?: number;            // Valor inicial al asumir/renovar mandato
  baselineIds?: number[];       // IDs de jugadores ya existentes al inicio del mandato
  deadline: number;              // Temporada límite
  fulfilled: boolean;
  impact: number;                // +/- puntos de aprobación si se cumple/falla
}

// Advanced Economy Types
export interface Stadium {
  name: string;
  capacity: number;
  city?: string;
  ticketPrice: number;          // Precio promedio por entrada
  maintenanceCost: number;      // Coste semanal de mantenimiento
  expansionCost?: number;       // Coste de expansión (si disponible)
  expansionCapacity?: number;   // Nueva capacidad tras expansión
  constructionWeeksRemaining?: number; // Semanas para terminar obra de gradas
  constructionTotalWeeks?: number;     // Duración total de la obra de gradas en curso
  pendingExpansionCapacity?: number;   // Capacidad objetivo al finalizar la obra
  facilityLevel: number;        // 1-10 (Hospitalidad, accesos y categoría de estadio)
  facilityConstructionWeeks?: number;  // Semanas restantes para modernización de estadio
  facilityTotalWeeks?: number;         // Duración total de la obra de modernización
  pendingFacilityLevel?: number;       // Nivel objetivo al finalizar obra
  landAcquired?: boolean;              // Proyecto Adquisición de Terrenos / Permiso Urbano (req. Tramo 4)
  coliseumProjectApproved?: boolean;   // Proyecto Nuevo Coliseo / Remodelación Integral (req. Tramo 5)
}

export type SponsorSector = 'apparel' | 'airline' | 'tech' | 'betting' | 'automotive' | 'beverage' | 'banking';
export type SponsorPrestige = 'Global' | 'Continental' | 'Regional';
export type TicketPolicy = 'cheap' | 'standard' | 'premium';
export type MembershipPolicy = 'popular' | 'standard' | 'exclusive';

export interface ClubMembership {
  activeMembers: number;        // Padrón activo de socios / abonados que pagan cuota
  baseMembers: number;          // Padrón histórico base del club
  weeklyFeePerMember: number;   // Cuota semanal promedio base por socio (en EUR)
  lastWeeklyDelta: number;      // Altas o bajas netas de la última semana
  lastDeltaReason?: string;     // Motivo resumido de la última variación
  totalPeakMembers: number;     // Máximo histórico alcanzado durante la gestión
}

export interface Sponsor {
  id: string;
  name: string;
  type: 'shirt' | 'stadium' | 'training' | 'kit';
  logo?: string;
  weeklyIncome: number;
  duration: number;             // Semanas restantes
  bonus?: {                     // Bonos por rendimiento
    condition: 'top4' | 'top6' | 'win_cup' | 'promotion';
    amount: number;
  };
  sector?: SponsorSector;
  prestige?: SponsorPrestige;
  signingBonus?: number;
  fanApprovalImpact?: number;   // e.g. -6 for betting, +5 for local brewery, 0 standard
  clauses?: string[];           // e.g. ["Bono Champions League", "Penalización por Descenso"]
  brandColor?: string;
  description?: string;
  performanceCommitment?: boolean; // Contrato sujeto a objetivos deportivos con penalización por incumplimiento
}

export interface BankLoan {
  id: string;
  lineId?: 'loan_micro' | 'loan_expansion' | 'loan_structural';
  name: string;
  principal: number;
  remainingAmount: number;
  weeklyPayment: number;
  remainingWeeks: number;
  interestRate: number;         // e.g. 0.05
}

export type PreseasonTourKey = 'regional' | 'north_america' | 'europe' | 'asia';

export interface ClubDirectives {
  youthInvestment: 'low' | 'medium' | 'high';
  globalMarketing: boolean;
  winBonuses: 'none' | 'normal' | 'high';
}

export type FfpStage = 'compliant' | 'warning' | 'embargo' | 'ultimatum';

export interface FinancialFairPlayState {
  status: FfpStage;
  consecutiveViolationWeeks: number;
  wageToRevenueRatio: number; // e.g. 0.65 = 65% of recurring revenue
  reason?: string;
  embargoActive: boolean;
  ultimatumWeeksLeft?: number;
}

export type FinancialLedgerCategory =
  | 'matchday'
  | 'transfer_in'
  | 'transfer_out'
  | 'contract'
  | 'sponsor'
  | 'loan'
  | 'stadium'
  | 'prize'
  | 'weekly_close';

export interface FinancialLedgerEntry {
  id: string;
  week: number;
  date: string;
  category: FinancialLedgerCategory;
  label: string;
  amount: number;
  balanceAfter: number;
}

export interface FinancialBreakdown {
  // Ingresos
  matchdayRevenue: number;      // Entradas
  sponsorshipRevenue: number;   // Sponsors
  tvRevenue: number;            // Derechos de TV
  membershipRevenue?: number;   // Cuota social de socios y abonados
  prizeMoneyRevenue: number;    // Premios de liga/copa
  transferRevenue: number;      // Ventas de jugadores
  merchandisingRevenue?: number;// Venta de indumentaria y marketing global

  // Gastos
  wageExpenses: number;         // Salarios jugadores
  coachExpenses: number;        // Salario DT
  stadiumExpenses: number;      // Mantenimiento estadio
  facilitiesExpenses?: number;  // Mantenimiento complejos del club
  operationalExpenses: number;  // Gastos operativos generales
  transferExpenses: number;     // Compras de jugadores
  loanExpenses?: number;        // Amortización e intereses de préstamos
  youthAcademyExpenses?: number;// Inversión en fuerzas básicas y scouting
  merchandisingExpenses?: number;// Costo de campañas comerciales
  winBonusExpenses?: number;    // Primas a la plantilla por victorias
  presidentSalaryExpenses?: number; // Sueldo semanal del presidente
}


export interface CinematicEventMetadata {
  competition?: string;
  team?: Team;
  accentColor?: string;
  bgClass?: string;
  logoUrl?: string;
  stats?: {
    played: number;
    won: number;
    goalsFor: number;
    goalDifference: number;
  };
  customBadge?: string;
  transfer?: {
    playerId?: number;
    playerName: string;
    playerPhoto?: string;
    position?: string;
    rating?: number;
    fromTeamId?: number;
    fromTeamName: string;
    toTeamId?: number;
    toTeamName: string;
    fee: number;
    isFreeAgent?: boolean;
    direction: 'IN' | 'OUT';
  };
  [key: string]: unknown;
}

export interface CinematicEvent {
  id: string;
  type: 'LEAGUE_WIN' | 'CUP_WIN' | 'PROMOTION' | 'RELEGATION' | 'SEASON_SUMMARY' | 'CUP_KICKOFF' | 'GROUP_DRAW' | 'TRANSFER_CONFIRMED';
  title: string;
  subtitle: string;
  metadata?: CinematicEventMetadata;
}

export interface GameState {
  careerId?: string; // Identificador único y persistente de la carrera para evitar duplicados
  careerReputation?: number; // Reputación dirigenical (0-100) dentro de la partida
  personalWealth?: number; // Patrimonio personal acumulado del presidente dentro de la carrera
  presidentialContract?: PresidentialContract; // Régimen salarial vigente en el club actual
  team: Team;
  allTeams: Team[];
  currentDate: Date;
  currentWeek: number;
  currentTurn: 'weekend' | 'midweek'; // New time structure
  newsFeed: NewsItem[]; // Kept as newsFeed to match App.tsx
  schedule: Match[];
  leagueTables: Record<LeagueId, LeagueTableRow[]>; // Unified league tables
  finances: {
    balance: number;
    transferBudget: number;
    wageBudget?: number;
    weeklyIncome: number;
    weeklyWages: number;
    balanceHistory: number[];
    breakdown?: FinancialBreakdown; // Detailed breakdown
    ticketPolicy?: TicketPolicy;
    membershipPolicy?: MembershipPolicy;
    activeLoans?: BankLoan[];
    clubDirectives?: ClubDirectives;
    activeEventEffects?: {
      weeklyWagesPct?: number;
      sponsorRevenuePct?: number;
      matchdayRevenuePct?: number;
    };
    ffp?: FinancialFairPlayState;
    ledger?: FinancialLedgerEntry[];
    preseasonTourSeason?: number;
    preseasonTourKey?: PreseasonTourKey;
    stadiumEventSeason?: number;
  };
  stadium: Stadium;
  membership?: ClubMembership;
  sponsors: Sponsor[];
  availableSponsors: Sponsor[];  // Market of sponsor offers
  // Political System (Separated from tactical management)
  boardConfidence: number;      // 0-100 (Junta Directiva - despido inmediato)
  fanApproval: FanApproval;     // Aprobación de socios (elecciones)
  mandate: PresidentialMandate; // Sistema de mandato presidencial
  electoralPromises: ElectoralPromise[]; // Promesas electorales

  incomingOffers: Offer[];
  negotiationLockouts?: Record<number, number>;
  cups: {
    faCup: CupCompetition;
    carabaoCup: CupCompetition;
    copaDelRey: CupCompetition;
    dfbPokal: CupCompetition;
    coppaItalia: CupCompetition;
    coupeDeFrance?: CupCompetition;
    communityShield?: CupCompetition;
    supercopaEspana?: CupCompetition;
    dflSupercup?: CupCompetition;
    supercoppaItaliana?: CupCompetition;
    tropheeDesChampions?: CupCompetition;
    copaDoBrasil?: CupCompetition;
    supercopaDoBrasil?: CupCompetition;
    copaColombia?: CupCompetition;
    superligaColombia?: CupCompetition;
    copaChile?: CupCompetition;
    supercopaChile?: CupCompetition;
    tacaPortugal?: CupCompetition;
    supertacaPortugal?: CupCompetition;
    knvbBeker?: CupCompetition;
    johanCruyffShield?: CupCompetition;
    copaParaguay?: CupCompetition;
    supercopaParaguay?: CupCompetition;
    copaUruguay?: CupCompetition;
    supercopaUruguay?: CupCompetition;
    copaEcuador?: CupCompetition;
    supercopaEcuador?: CupCompetition;
    usOpenCup?: CupCompetition;
    mlsCupPlayoffs?: CupCompetition;
    liguillaMx?: CupCompetition;
    campeonDeCampeones?: CupCompetition;
    championshipPlayoffs?: CupCompetition;
    segundaEspPlayoffs?: CupCompetition;
    serieBItaPlayoffs?: CupCompetition;
    uruguayPlayoffs?: CupCompetition;
    bundesligaRelegationPlayoff?: CupCompetition;
    eredivisieRelegationPlayoff?: CupCompetition;
    primeiraLigaRelegationPlayoff?: CupCompetition;
    copaArgentina?: CupCompetition;
    copaMx?: CupCompetition;
    aperturaPlayoffs?: CupCompetition;
    clausuraPlayoffs?: CupCompetition;
    nacionalPrimerAscenso?: CupCompetition;
    nacionalReducido?: CupCompetition;
    championsLeague: CupCompetition;
    europaLeague: CupCompetition;
    copaLibertadores: CupCompetition;
    copaSudamericana?: CupCompetition;
    recopaSudamericana?: CupCompetition;
    uefaSuperCup?: CupCompetition;
    trofeoCampeones?: CupCompetition;
    supercopaArgentina?: CupCompetition;
    supercopaInternacional?: CupCompetition;
    copaIntercontinental: CupCompetition;
    clubWorldCup?: CupCompetition;
  };
  availableCoaches: Coach[]; // Market of available coaches
  clubStaff?: ClubStaff; // Active club staff (doctor, fitness coach, sporting director, youth coach)
  availableStaff?: StaffMember[]; // Market of available staff specialists
  availableScouts?: Scout[]; // Market of available scouts scaled by region
  lastStaffMarketRefreshWeek?: number;
  lastSponsorMarketRefreshWeek?: number;
  coachReport?: CoachReport;
  // New Fields for Academy & Regens
  playerProfile?: PlayerProfile;
  youthAcademy: Player[];
  freeAgents?: Player[]; // Pool global de agentes libres (contratos vencidos / Ley Bosman)
  season: number;
  // Scouting System
  scouts: Scout[];
  scoutedPlayerIds: Record<number, number>; // playerId -> scoutingLevel (0-100)
  scoutRecommendations?: ScoutRecommendation[];
  academyFocus?: AcademyFocus;
  trainingRegime?: TrainingRegime;
  cinematicQueue: CinematicEvent[];
  preferredCurrency: 'EUR' | 'USD';
  preferredLanguage: 'en' | 'es'; // Added for Phase 7: i18n
  gameMode?: GameMode;
  achievements?: Achievement[];
  seasonHistory?: SeasonHistoryRecord[];
  currentStintBaseline?: ClubBaselineSnapshot;
  worldTransferRecords?: WorldTransferRecord[];
  triggeredEventIds?: string[];
  cwcCycle?: CwcCycleState;
  rivalryHistory?: Record<number, RivalryHeadToHeadRecord>;
  activeDilemma?: PresidentialDilemma | null;
}

export interface RivalryHeadToHeadRecord {
  opponentId: number;
  opponentName: string;
  isDerby: boolean;
  derbyName?: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  finalsPlayed: number;
  finalsWon: number;
  biggestWin?: { score: string; season: number };
  biggestLoss?: { score: string; season: number };
  currentStreak: { type: 'W' | 'D' | 'L'; count: number };
  lastResults: Array<{
    season: number;
    week: number;
    competition: string;
    homeScore: number;
    awayScore: number;
    wasHome: boolean;
    outcome: 'W' | 'D' | 'L';
  }>;
}

export interface PresidentialDilemmaChoice {
  id: string;
  label: string;
  impactHint: string;
  boardConfidenceDelta?: number;
  fanApprovalDelta?: number;
  balanceDelta?: number;
  moraleDelta?: number;
  promoteYouthId?: number;
  newsHeadline: string;
  newsBody: string;
}

export interface PresidentialDilemma {
  id: string;
  category: 'sporting' | 'academy' | 'market' | 'institutional';
  title: string;
  subtitle: string;
  description: string;
  createdWeek: number;
  createdSeason: number;
  choices: PresidentialDilemmaChoice[];
}

export type AchievementCategory = 'trophies' | 'management' | 'transfers' | 'special';

export interface Achievement {
  id: string;
  title: string;
  description: string;
  icon: string;
  category: AchievementCategory;
  isUnlocked: boolean;
  unlockedAt?: string;
  progress?: number;
  maxProgress?: number;
}

export interface SeasonHistoryRecord {
  season: number;
  leagueId: LeagueId | GuestConfederationLeagueId;
  leagueName: string;
  userTeamId: number;
  userTeamName: string;
  userPosition: number;
  userPoints: number;
  userWon: number;
  userDrawn: number;
  userLost: number;
  leagueChampion: string;
  cupWinners: { cupName: string; winnerName: string }[];
  ballonDorWinner?: { playerId?: number; name: string; teamName: string; rating: number; photo?: string };
  goldenBootWinner?: { playerId?: number; name: string; teamName: string; goals: number; photo?: string };
  promotedTeams: string[];
  relegatedTeams: string[];
  endBalance: number;
  leagueChampions?: Array<{
    leagueId: string;
    leagueName: string;
    champion: string;
    runnerUp?: string;
    points?: number;
  }>;
  promotionRelegationMap?: Array<{
    leagueName: string;
    promoted: string[];
    relegated: string[];
  }>;
  worldTransfers?: WorldTransferRecord[];
  retiredLegends?: Array<{
    name: string;
    teamName: string;
    age: number;
    rating: number;
  }>;
  userClubAwards?: {
    topScorer?: { playerId?: number; name: string; goals: number; photo?: string };
    bestPlayer?: { playerId?: number; name: string; rating: number; photo?: string };
    endBalance: number;
    endDebt: number;
    endMembers: number;
    endStadiumCapacity: number;
    endFacilityLevel: number;
    endSquadOvr: number;
    ffpStatus?: FfpStage;
    promisesFulfilled: number;
    promisesTotal: number;
  };
}

export enum Screen {
  Dashboard = 'PANEL',
  Squad = 'PLANTILLA',
  Transfers = 'FICHAJES',
  Finances = 'FINANZAS',
  League = 'LIGA',
  Statistics = 'ESTADÍSTICAS',
  Calendar = 'CALENDARIO',
  Settings = 'AJUSTES',
  Staff = 'PERSONAL',
  Club = 'CLUB',
  Sponsorships = 'PATROCINIOS',
  Stadium = 'ESTADIO',
  Trophies = 'TROFEOS',
  Profile = 'PERFIL',
}

export type MatchPhase = 'PRE' | 'TACTICS' | 'LIVE' | 'POST';

export interface CoachReport {
  summary: string;
  satisfaction: number;
  requests: CoachRequest[];
  tacticalUpdate: string;
  promotions: Player[];
  answeredRequests?: Record<string, 'PROMISE' | 'DELEGATE'>;
  bonusAwarded?: boolean;
}

export type PresidentialMatchInstruction = 'ATTACK_SURGE' | 'LOCK_DOWN' | 'WIN_BONUS' | 'KEEP_TACTIC';

export interface MatchLiveStats {
  homePossession: number;
  awayPossession: number;
  homeShots: number;
  awayShots: number;
  homeShotsOnTarget: number;
  awayShotsOnTarget: number;
  homeFouls: number;
  awayFouls: number;
  homeXg?: number;
  awayXg?: number;
  homeCorners?: number;
  awayCorners?: number;
  homeSaves?: number;
  awaySaves?: number;
  homeYellowCards?: number;
  awayYellowCards?: number;
  homeRedCards?: number;
  awayRedCards?: number;
  stadiumAttendance?: number;
  stadiumOccupancyPct?: number;
  isDerby?: boolean;
  derbyName?: string;
}

export interface PlayerMatchResult {
  homeTeamId?: number;
  awayTeamId?: number;
  competition?: string;
  week?: number;
  isMidweek?: boolean;
  homeScore: number;
  awayScore: number;
  penalties?: { home: number; away: number };
  events?: string[];
  scorers?: { playerId: number; playerName: string; minute: number }[];
  leg?: number;
  aggregateScore?: { home: number; away: number };
  stats?: MatchLiveStats;
}

export interface PendingSimulationResults {
  newsToAdd: NewsItem[];
  updatedSchedule: Match[];
  updatedLeagueTables: Record<LeagueId, LeagueTableRow[]>;
  updatedAllTeams: Team[];
  confidenceChange: number;
  newOffers: Offer[];
  playerMatchResult: PlayerMatchResult | null;
  updatedCups: GameState['cups'];
  updatedScoutedPlayerIds?: Record<number, number>;
  coachReport?: CoachReport;
  cinematicEvents?: CinematicEvent[];
  cupPrizeMoney?: number;
  cupPrizeNotes?: string[];
  aiTransfers?: WorldTransferRecord[];
}
