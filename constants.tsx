import { Team } from './types';
import { calculateIntrinsicPlayerValue, getRegionalWageScale } from './services/economy';
import { ensureMinimumSquadDepth, GENERIC_GENERATED_PLAYERS, localizeGenericSquad } from './data/teams/squadHelpers';
import { getClubCountryCode, resolveForeignNationalityForClub } from './services/nationalityService';
import { registerTeamCatalog } from './services/teamCatalogRegistry';
import { premierLeagueTeams } from './data/teams/premierLeague';
import { championshipTeams } from './data/teams/championship';
import { laLigaTeams } from './data/teams/laLiga';
import { bundesligaTeams } from './data/teams/bundesliga';
import { serieATeams } from './data/teams/serieA';
import { ligue1Teams, ligue2Teams } from './data/teams/ligue1';
import { ligaArgentinaTeams, primeraNacionalTeams } from './data/teams/ligaArgentina';
import { brasileiraoTeams, serieBBrTeams } from './data/teams/brasileirao';
import { copaDePrimeraTeams } from './data/teams/copaDePrimera';
import { ligaMxTeams, ligaExpansionMxTeams } from './data/teams/ligaMx';
import { chileanTeams, chileanExpansionTeams } from './data/teams/ligaChile';
import { colombianTeams, colombianExpansionTeams } from './data/teams/ligaColombia';
import { segundaDivisionTeams, zweiteBundesligaTeams, serieBItaTeams } from './data/teams/secondDivisions';
import { primeiraLigaTeams, ligaPortugal2Teams, eredivisieTeams, eersteDivisieTeams } from './data/teams/europeExpansion';
import { mlsTeams, uruguayExpansionTeams, ecuadorExpansionTeams } from './data/teams/americasExpansion';
import { SOUTH_AMERICAN_EXTRA_TEAMS } from './data/teams/southAmericanClubs';
import { WORLD_CWC_GUEST_CLUBS } from './data/teams/worldCwcClubs';
import { UEFA_EXTRA_TEAMS } from './data/teams/uefaExtraClubs';

export * from './data/teams/helpers';

const rawTeams: Team[] = [
  ...(premierLeagueTeams || []),
  ...(championshipTeams || []),
  ...(laLigaTeams || []),
  ...(segundaDivisionTeams || []),
  ...(bundesligaTeams || []),
  ...(zweiteBundesligaTeams || []),
  ...(serieATeams || []),
  ...(serieBItaTeams || []),
  ...(ligue1Teams || []),
  ...(ligue2Teams || []),
  ...(ligaArgentinaTeams || []),
  ...(primeraNacionalTeams || []),
  ...(brasileiraoTeams || []),
  ...(serieBBrTeams || []),
  ...(copaDePrimeraTeams || []),
  ...(ligaMxTeams || []),
  ...(ligaExpansionMxTeams || []),
  ...(chileanTeams || []),
  ...(chileanExpansionTeams || []),
  ...(colombianTeams || []),
  ...(colombianExpansionTeams || []),
  ...(primeiraLigaTeams || []),
  ...(ligaPortugal2Teams || []),
  ...(eredivisieTeams || []),
  ...(eersteDivisieTeams || []),
  ...(uruguayExpansionTeams || []),
  ...(ecuadorExpansionTeams || []),
  ...(mlsTeams || []),
  ...(SOUTH_AMERICAN_EXTRA_TEAMS || []),
  ...(UEFA_EXTRA_TEAMS || []),
  ...(WORLD_CWC_GUEST_CLUBS || []),
];

export const TEAMS: Team[] = rawTeams.map(team => {
  const wageScale = getRegionalWageScale(team.leagueId, team.tier);
  const clubCountry = getClubCountryCode(team);
  const rawSquad = ensureMinimumSquadDepth(team.squad || [], team.id, 70, 18, clubCountry);
  const normalizedSquad = rawSquad.map(player => {
    const isGeneric = GENERIC_GENERATED_PLAYERS.has(player);
    const normalizedVal = player.value && player.value < 10_000 ? player.value * 1_000_000 : (player.value || 1_000_000);
    const resolvedValue = isGeneric
      ? calculateIntrinsicPlayerValue(
          { ...player, value: normalizedVal },
          { leagueId: team.leagueId, teamTier: team.tier, contractYears: player.contractYears }
        )
      : normalizedVal;
    const updated = {
      ...player,
      value: resolvedValue,
      wage: wageScale !== 1.0
        ? Math.max(1_000, Math.round((player.wage * wageScale) / 250) * 250)
        : player.wage
    };
    return updated;
  });
  // Preserve WeakSet generic tag if rawSquad item was generated filler
  rawSquad.forEach((orig, idx) => {
    if (GENERIC_GENERATED_PLAYERS.has(orig)) {
      GENERIC_GENERATED_PLAYERS.add(normalizedSquad[idx]);
    }
  });
  const localizedSquad = localizeGenericSquad(normalizedSquad, clubCountry, team.id, resolveForeignNationalityForClub);
  return {
    ...team,
    budget: team.budget && team.budget < 10_000 ? team.budget * 1_000_000 : (team.budget || 10_000_000),
    transferBudget: team.transferBudget && team.transferBudget < 10_000 ? team.transferBudget * 1_000_000 : (team.transferBudget || 5_000_000),
    squad: localizedSquad
  };
});

// Safety guard for sorting to prevent crashes if any team object is malformed
TEAMS.sort((a, b) => (a?.name || '').localeCompare(b?.name || ''));
registerTeamCatalog(TEAMS);
