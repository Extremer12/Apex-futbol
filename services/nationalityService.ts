import { CountryCode, GuestConfederationLeagueId, LEAGUE_COUNTRY, LeagueId, Player, PlayerNationality } from '../types';
import { LEAGUES_2024_AGE_BASELINE, REAL_PLAYER_METADATA } from '../data/realPlayerMetadata';
import { pickCulturalName } from '../data/nationalityNames';
import { getTeamConfederationAndCountry } from '../data/teams/worldCwcClubs';
import { GENERIC_GENERATED_PLAYERS } from '../data/teams/squadHelpers';

export interface CountryMetadata {
    code: PlayerNationality;
    name: string;
    flag: string;
    shortCode: string;
}

export const COUNTRY_META: Record<PlayerNationality, CountryMetadata> = {
    ARG: { code: 'ARG', name: 'Argentina', flag: '🇦🇷', shortCode: 'ARG' },
    BRA: { code: 'BRA', name: 'Brasil', flag: '🇧🇷', shortCode: 'BRA' },
    ESP: { code: 'ESP', name: 'España', flag: '🇪🇸', shortCode: 'ESP' },
    ENG: { code: 'ENG', name: 'Inglaterra', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿', shortCode: 'ING' },
    GER: { code: 'GER', name: 'Alemania', flag: '🇩🇪', shortCode: 'ALE' },
    ITA: { code: 'ITA', name: 'Italia', flag: '🇮🇹', shortCode: 'ITA' },
    FRA: { code: 'FRA', name: 'Francia', flag: '🇫🇷', shortCode: 'FRA' },
    PAR: { code: 'PAR', name: 'Paraguay', flag: '🇵🇾', shortCode: 'PAR' },
    MEX: { code: 'MEX', name: 'México', flag: '🇲🇽', shortCode: 'MEX' },
    CHI: { code: 'CHI', name: 'Chile', flag: '🇨🇱', shortCode: 'CHI' },
    COL: { code: 'COL', name: 'Colombia', flag: '🇨🇴', shortCode: 'COL' },
    URU: { code: 'URU', name: 'Uruguay', flag: '🇺🇾', shortCode: 'URU' },
    PER: { code: 'PER', name: 'Perú', flag: '🇵🇪', shortCode: 'PER' },
    ECU: { code: 'ECU', name: 'Ecuador', flag: '🇪🇨', shortCode: 'ECU' },
    VEN: { code: 'VEN', name: 'Venezuela', flag: '🇻🇪', shortCode: 'VEN' },
    BOL: { code: 'BOL', name: 'Bolivia', flag: '🇧🇴', shortCode: 'BOL' },
    POR: { code: 'POR', name: 'Portugal', flag: '🇵🇹', shortCode: 'POR' },
    NED: { code: 'NED', name: 'Países Bajos', flag: '🇳🇱', shortCode: 'NED' },
    BEL: { code: 'BEL', name: 'Bélgica', flag: '🇧🇪', shortCode: 'BEL' },
    CRO: { code: 'CRO', name: 'Croacia', flag: '🇭🇷', shortCode: 'CRO' },
    NOR: { code: 'NOR', name: 'Noruega', flag: '🇳🇴', shortCode: 'NOR' },
    DEN: { code: 'DEN', name: 'Dinamarca', flag: '🇩🇰', shortCode: 'DIN' },
    SWE: { code: 'SWE', name: 'Suecia', flag: '🇸🇪', shortCode: 'SUE' },
    POL: { code: 'POL', name: 'Polonia', flag: '🇵🇱', shortCode: 'POL' },
    SUI: { code: 'SUI', name: 'Suiza', flag: '🇨🇭', shortCode: 'SUI' },
    AUT: { code: 'AUT', name: 'Austria', flag: '🇦🇹', shortCode: 'AUT' },
    SVN: { code: 'SVN', name: 'Eslovenia', flag: '🇸🇮', shortCode: 'SVN' },
    SRB: { code: 'SRB', name: 'Serbia', flag: '🇷🇸', shortCode: 'SRB' },
    TUR: { code: 'TUR', name: 'Turquía', flag: '🇹🇷', shortCode: 'TUR' },
    UKR: { code: 'UKR', name: 'Ucrania', flag: '🇺🇦', shortCode: 'UKR' },
    SCO: { code: 'SCO', name: 'Escocia', flag: '🏴󠁧󠁢󠁳󠁣󠁴󠁿', shortCode: 'ESC' },
    WAL: { code: 'WAL', name: 'Gales', flag: '🏴󠁧󠁢󠁷󠁬󠁳󠁿', shortCode: 'GAL' },
    IRL: { code: 'IRL', name: 'Irlanda', flag: '🇮🇪', shortCode: 'IRL' },
    NIR: { code: 'NIR', name: 'Irlanda del Norte', flag: '🇬🇧', shortCode: 'NIR' },
    CZE: { code: 'CZE', name: 'Rep. Checa', flag: '🇨🇿', shortCode: 'CHE' },
    SVK: { code: 'SVK', name: 'Eslovaquia', flag: '🇸🇰', shortCode: 'ESQ' },
    HUN: { code: 'HUN', name: 'Hungría', flag: '🇭🇺', shortCode: 'HUN' },
    GEO: { code: 'GEO', name: 'Georgia', flag: '🇬🇪', shortCode: 'GEO' },
    GRE: { code: 'GRE', name: 'Grecia', flag: '🇬🇷', shortCode: 'GRE' },
    RUS: { code: 'RUS', name: 'Rusia', flag: '🇷🇺', shortCode: 'RUS' },
    ISL: { code: 'ISL', name: 'Islandia', flag: '🇮🇸', shortCode: 'ISL' },
    FIN: { code: 'FIN', name: 'Finlandia', flag: '🇫🇮', shortCode: 'FIN' },
    ALB: { code: 'ALB', name: 'Albania', flag: '🇦🇱', shortCode: 'ALB' },
    KOS: { code: 'KOS', name: 'Kosovo', flag: '🇽🇰', shortCode: 'KOS' },
    BIH: { code: 'BIH', name: 'Bosnia', flag: '🇧🇦', shortCode: 'BIH' },
    MKD: { code: 'MKD', name: 'Macedonia del Norte', flag: '🇲🇰', shortCode: 'MKD' },
    ROU: { code: 'ROU', name: 'Rumania', flag: '🇷🇴', shortCode: 'RUM' },
    ARM: { code: 'ARM', name: 'Armenia', flag: '🇦🇲', shortCode: 'ARM' },
    EGY: { code: 'EGY', name: 'Egipto', flag: '🇪🇬', shortCode: 'EGI' },
    MAR: { code: 'MAR', name: 'Marruecos', flag: '🇲🇦', shortCode: 'MAR' },
    SEN: { code: 'SEN', name: 'Senegal', flag: '🇸🇳', shortCode: 'SEN' },
    NGA: { code: 'NGA', name: 'Nigeria', flag: '🇳🇬', shortCode: 'NGA' },
    CIV: { code: 'CIV', name: 'Costa de Marfil', flag: '🇨🇮', shortCode: 'CIV' },
    GHA: { code: 'GHA', name: 'Ghana', flag: '🇬🇭', shortCode: 'GHA' },
    CMR: { code: 'CMR', name: 'Camerún', flag: '🇨🇲', shortCode: 'CMR' },
    ALG: { code: 'ALG', name: 'Argelia', flag: '🇩🇿', shortCode: 'ALG' },
    MLI: { code: 'MLI', name: 'Malí', flag: '🇲🇱', shortCode: 'MLI' },
    GUI: { code: 'GUI', name: 'Guinea', flag: '🇬🇳', shortCode: 'GUI' },
    COD: { code: 'COD', name: 'RD Congo', flag: '🇨🇩', shortCode: 'RDC' },
    ZIM: { code: 'ZIM', name: 'Zimbabue', flag: '🇿🇼', shortCode: 'ZIM' },
    ANG: { code: 'ANG', name: 'Angola', flag: '🇦🇴', shortCode: 'ANG' },
    BFA: { code: 'BFA', name: 'Burkina Faso', flag: '🇧🇫', shortCode: 'BFA' },
    TUN: { code: 'TUN', name: 'Túnez', flag: '🇹🇳', shortCode: 'TUN' },
    GAB: { code: 'GAB', name: 'Gabón', flag: '🇬🇦', shortCode: 'GAB' },
    TOG: { code: 'TOG', name: 'Togo', flag: '🇹🇬', shortCode: 'TOG' },
    RSA: { code: 'RSA', name: 'Sudáfrica', flag: '🇿🇦', shortCode: 'RSA' },
    USA: { code: 'USA', name: 'Estados Unidos', flag: '🇺🇸', shortCode: 'USA' },
    CAN: { code: 'CAN', name: 'Canadá', flag: '🇨🇦', shortCode: 'CAN' },
    JAM: { code: 'JAM', name: 'Jamaica', flag: '🇯🇲', shortCode: 'JAM' },
    CRC: { code: 'CRC', name: 'Costa Rica', flag: '🇨🇷', shortCode: 'CRC' },
    PAN: { code: 'PAN', name: 'Panamá', flag: '🇵🇦', shortCode: 'PAN' },
    JPN: { code: 'JPN', name: 'Japón', flag: '🇯🇵', shortCode: 'JPN' },
    KOR: { code: 'KOR', name: 'Corea del Sur', flag: '🇰🇷', shortCode: 'KOR' },
    IRN: { code: 'IRN', name: 'Irán', flag: '🇮🇷', shortCode: 'IRN' },
    KSA: { code: 'KSA', name: 'Arabia Saudita', flag: '🇸🇦', shortCode: 'KSA' },
    UAE: { code: 'UAE', name: 'Emiratos Árabes', flag: '🇦🇪', shortCode: 'UAE' },
    QAT: { code: 'QAT', name: 'Catar', flag: '🇶🇦', shortCode: 'QAT' },
    AUS: { code: 'AUS', name: 'Australia', flag: '🇦🇺', shortCode: 'AUS' },
    NZL: { code: 'NZL', name: 'Nueva Zelanda', flag: '🇳🇿', shortCode: 'NZL' },
    ISR: { code: 'ISR', name: 'Israel', flag: '🇮🇱', shortCode: 'ISR' },
    OTHER: { code: 'OTHER', name: 'Internacional', flag: '🌍', shortCode: 'INT' },
};

const LEAGUE_FOREIGN_POOLS: Partial<Record<PlayerNationality, PlayerNationality[]>> = {
    ARG: ['URU', 'COL', 'PAR', 'CHI', 'PER', 'ECU', 'BRA'],
    BRA: ['ARG', 'URU', 'COL', 'PAR', 'CHI', 'ECU'],
    ESP: ['ARG', 'BRA', 'FRA', 'URU', 'POR', 'ENG', 'GER'],
    ENG: ['FRA', 'BRA', 'ESP', 'ARG', 'POR', 'NED', 'BEL'],
    GER: ['FRA', 'NED', 'BEL', 'CRO', 'ESP', 'AUT', 'SUI'],
    ITA: ['ARG', 'BRA', 'FRA', 'NED', 'CRO', 'ESP', 'POR'],
    FRA: ['BRA', 'ALG', 'MAR', 'SEN', 'CIV', 'BEL', 'POR'],
    MEX: ['ARG', 'COL', 'URU', 'CHI', 'BRA', 'USA', 'ECU'],
    PAR: ['ARG', 'URU', 'BRA', 'COL'],
    CHI: ['ARG', 'URU', 'COL', 'PAR', 'PER'],
    COL: ['ARG', 'URU', 'BRA', 'PAR', 'ECU', 'VEN'],
    POR: ['BRA', 'ESP', 'ARG', 'ANG', 'FRA'],
    NED: ['BEL', 'GER', 'MAR', 'DEN', 'NOR'],
    URU: ['ARG', 'BRA', 'PAR', 'CHI'],
    ECU: ['COL', 'ARG', 'URU', 'PAR', 'BRA'],
    PER: ['ARG', 'COL', 'ECU', 'URU', 'PAR'],
    VEN: ['COL', 'ARG', 'BRA', 'ECU', 'URU'],
    BOL: ['ARG', 'PAR', 'CHI', 'URU', 'PER'],
    USA: ['ARG', 'MEX', 'CAN', 'BRA', 'COL', 'JAM'],
    CAN: ['USA', 'MEX', 'COL', 'ARG', 'FRA', 'JAM'],
    WAL: ['ENG', 'SCO', 'IRL', 'NIR', 'FRA'],
    SCO: ['ENG', 'IRL', 'WAL', 'NIR', 'NOR'],
    KSA: ['BRA', 'EGY', 'MAR', 'TUN', 'POR', 'ARG'],
    UAE: ['BRA', 'MAR', 'EGY', 'TUN', 'KSA', 'ARG'],
    QAT: ['BRA', 'MAR', 'ALG', 'TUN', 'ESP', 'ARG'],
    JPN: ['BRA', 'KOR', 'AUS', 'ARG'],
    KOR: ['BRA', 'JPN', 'AUS', 'COL'],
    IRN: ['TUR', 'KSA', 'UAE', 'GEO', 'RUS'],
    AUS: ['ENG', 'NZL', 'SCO', 'JPN', 'BRA'],
    NZL: ['AUS', 'ENG', 'RSA', 'IRL'],
    EGY: ['TUN', 'MAR', 'ALG', 'NGA', 'GHA', 'RSA'],
    TUN: ['ALG', 'MAR', 'CIV', 'SEN', 'MLI', 'NGA'],
    MAR: ['ALG', 'TUN', 'SEN', 'CIV', 'MLI', 'FRA'],
    ALG: ['MAR', 'TUN', 'FRA', 'CIV', 'SEN'],
    RSA: ['ZIM', 'COD', 'ANG', 'GHA', 'NGA', 'BRA'],
    COD: ['CIV', 'SEN', 'CMR', 'MLI', 'GHA', 'ANG'],
};

export function getRegionalForeignPool(country: PlayerNationality): PlayerNationality[] {
    return LEAGUE_FOREIGN_POOLS[country] || ['BRA', 'ARG', 'FRA', 'ESP', 'ENG'];
}

export function resolveForeignNationalityForClub(clubCountry: PlayerNationality, seed: number): PlayerNationality {
    const bucket = Math.abs(seed) % 100;
    if (bucket < 84) return clubCountry;
    const pool = getRegionalForeignPool(clubCountry);
    return pool[Math.abs(seed) % pool.length];
}

export function getClubCountryCode(team?: {
    id: number;
    name: string;
    leagueId?: LeagueId | GuestConfederationLeagueId;
    country?: PlayerNationality;
}): PlayerNationality {
    if (!team) return 'ARG';
    if (team.country && COUNTRY_META[team.country]) {
        return team.country;
    }
    const { country } = getTeamConfederationAndCountry(team as any);
    if (country && COUNTRY_META[country as PlayerNationality]) {
        return country as PlayerNationality;
    }
    return getLeagueCountryCode(team.leagueId);
}

export function getCoachNationalityForClub(leagueId?: string, clubCountry?: PlayerNationality): PlayerNationality {
    const domestic = (clubCountry && COUNTRY_META[clubCountry])
        ? clubCountry
        : getLeagueCountryCode(leagueId as LeagueId | GuestConfederationLeagueId);
    // ~72% domestic manager, ~28% culturally plausible regional manager
    if (Math.random() < 0.72) return domestic;
    const pool = getRegionalForeignPool(domestic);
    return pool[Math.floor(Math.random() * pool.length)] || domestic;
}

export function getLeagueCountryCode(leagueId?: LeagueId | GuestConfederationLeagueId): CountryCode {
    if (!leagueId || leagueId === 'CONMEBOL') return 'ARG';
    if (leagueId === 'UEFA' || leagueId === 'AFC' || leagueId === 'CAF' || leagueId === 'OFC') return 'ENG';
    return LEAGUE_COUNTRY[leagueId] || 'ENG';
}

const GUEST_DEFAULT_PLAYER_NATIONALITY: Partial<Record<GuestConfederationLeagueId, PlayerNationality>> = {
    UEFA: 'NED',
    CONMEBOL: 'ARG',
    AFC: 'KSA',
    CAF: 'EGY',
    OFC: 'NZL',
};

export function getCountryMeta(code?: PlayerNationality): CountryMetadata {
    return COUNTRY_META[code || 'OTHER'] || COUNTRY_META.OTHER;
}

export function generateNameByNationality(
    country: PlayerNationality,
    options?: { seed?: number; abbreviated?: boolean }
): string {
    return pickCulturalName(country, options).displayName;
}

/**
 * Resolves the authoritative nationality for any player:
 * 1. Exact ID lookup in REAL_PLAYER_METADATA (highest priority so saved bugs self-heal)
 * 2. Player's already assigned valid nationality (for regens & migrated players)
 * 3. Deterministic name/league recognition + true clubCountry for generic squads
 */
export function resolvePlayerNationality(
    player: Player,
    leagueId?: LeagueId | GuestConfederationLeagueId,
    options?: { allowForeignMix?: boolean; clubCountry?: PlayerNationality }
): PlayerNationality {
    const realMeta = REAL_PLAYER_METADATA[player.id];
    if (realMeta?.nationality && COUNTRY_META[realMeta.nationality]) {
        return realMeta.nationality;
    }

    if (player.nationality && COUNTRY_META[player.nationality]) {
        return player.nationality;
    }

    const baseCountry: PlayerNationality = options?.clubCountry && COUNTRY_META[options.clubCountry]
        ? options.clubCountry
        : (GUEST_DEFAULT_PLAYER_NATIONALITY[leagueId as GuestConfederationLeagueId] || getLeagueCountryCode(leagueId));
    const n = (player.name || '').toLowerCase();

    if (/(v\. junior|vinícius|rodrygo|neymar|raphinha|endrick|alisson|ederson|casemiro|marquinhos|guimarães|paquetá|gabriel m|gabriel j|savinho|militao|militão)/.test(n)) {
        return 'BRA';
    }
    if (/(kane|bellingham|foden|saka|palmer|rice|alexander-arnold|pickford|stones|watkins|grealish|rashford|maguire)/.test(n)) {
        return 'ENG';
    }
    if (/(haaland|ødegaard|ødegard|sørloth|ryerson)/.test(n)) {
        return 'NOR';
    }
    if (/(mbappé|griezmann|dembélé|camavinga|tchouaméni|koundé|saliba|kanté|giroud|thuram|maignan)/.test(n)) {
        return 'FRA';
    }
    if (/(musiala|wirtz|kimmich|neuer|havertz|sané|gündogan|rüdiger|kroos|ter stegen)/.test(n)) {
        return 'GER';
    }
    if (/(cavani|merentiel|valverde|bentancur|ugarte|araujo|de la cruz|arrascaeta)/.test(n)) {
        return 'URU';
    }
    if (/(messi|di maría|maradona|lautaro|mac allister|paredes|dybala|romero|tagliafico|de paul|álvarez|martínez|otamendi|garnacho)/.test(n)) {
        if (/(messi|di maría|paredes|dybala|tagliafico|de paul|mac allister|otamendi|garnacho|lautaro)/.test(n)) return 'ARG';
    }

    if (options?.allowForeignMix) {
        const hash = Math.abs((player.id || 1) * 31 + n.length * 17);
        return resolveForeignNationalityForClub(baseCountry, hash);
    }

    return baseCountry;
}

/**
 * Computes exact 2026 baseline age for real catalog players without ever overwriting
 * existing regens or generating random ages on named superstars.
 */
export function resolveBase2026Age(
    player: Player,
    leagueId?: LeagueId | GuestConfederationLeagueId,
    isGenericClub: boolean = false
): number {
    const realMeta = REAL_PLAYER_METADATA[player.id];
    if (realMeta?.age2026 !== undefined) {
        return realMeta.age2026;
    }

    if (player.age !== undefined && player.age > 0) {
        const isGuestLeague = leagueId === 'UEFA' || leagueId === 'CONMEBOL' || leagueId === 'AFC' || leagueId === 'CAF' || leagueId === 'OFC';
        if (!isGenericClub && leagueId && !isGuestLeague && LEAGUES_2024_AGE_BASELINE.has(leagueId)) {
            return player.age + 2;
        }
        return player.age;
    }

    const hash = Math.abs((player.id || 1) * 19) % 11;
    return 19 + hash;
}

/**
 * Populates nationalities and 2026 ages without ever altering or capping real foreign nationalities.
 */
export function ensureSquadNationalities(
    squad: Player[],
    leagueId?: LeagueId | GuestConfederationLeagueId,
    options?: {
        isGenericClub?: boolean;
        clubCountry?: PlayerNationality;
        seasonOffset?: number;
        forceBase2026Age?: boolean;
        originalById?: Map<number, { player: Player; leagueId: LeagueId | GuestConfederationLeagueId; isGeneric: boolean; clubCountry?: PlayerNationality }>;
    }
): Player[] {
    const seasonOffset = options?.seasonOffset ?? 0;

    return squad.map(player => {
        const origEntry = options?.originalById?.get(player.id);
        const effectiveLeague = origEntry?.leagueId || leagueId;
        const effectiveCountry = origEntry?.clubCountry || options?.clubCountry;
        const isFillerPlayer = GENERIC_GENERATED_PLAYERS.has(player) || (origEntry ? GENERIC_GENERATED_PLAYERS.has(origEntry.player) : false);
        const isGeneric = origEntry ? (origEntry.isGeneric || isFillerPlayer) : (Boolean(options?.isGenericClub) || isFillerPlayer);

        const realMeta = REAL_PLAYER_METADATA[player.id];
        let nat: PlayerNationality;
        if (realMeta?.nationality) {
            nat = realMeta.nationality;
        } else if (origEntry) {
            nat = resolvePlayerNationality(origEntry.player, effectiveLeague, { allowForeignMix: isGeneric, clubCountry: effectiveCountry });
        } else {
            nat = resolvePlayerNationality(player, effectiveLeague, { allowForeignMix: isGeneric, clubCountry: effectiveCountry });
        }

        let resolvedAge = player.age;
        if (origEntry) {
            resolvedAge = resolveBase2026Age(origEntry.player, effectiveLeague, origEntry.isGeneric) + seasonOffset;
        } else if (options?.forceBase2026Age) {
            resolvedAge = resolveBase2026Age(player, effectiveLeague, isGeneric) + seasonOffset;
        } else if (!resolvedAge || resolvedAge <= 0) {
            resolvedAge = resolveBase2026Age(player, effectiveLeague, isGeneric);
        }

        if (player.nationality === nat && player.age === resolvedAge) {
            return player;
        }
        return {
            ...player,
            nationality: nat,
            age: resolvedAge
        };
    });
}

const PLAYABLE_COUNTRIES = new Set<PlayerNationality>(['ARG', 'BRA', 'ESP', 'ENG', 'GER', 'ITA', 'FRA', 'MEX', 'PAR', 'CHI', 'COL']);

export function getRegenDestinationCountries(nationality: PlayerNationality): CountryCode[] {
    if (PLAYABLE_COUNTRIES.has(nationality)) {
        return [nationality as CountryCode];
    }
    switch (nationality) {
        case 'URU':
        case 'PER':
        case 'ECU':
        case 'VEN':
        case 'BOL':
            return ['ARG', 'BRA', 'COL', 'CHI'];
        case 'POR':
            return ['ESP', 'FRA', 'ENG'];
        case 'NED':
        case 'BEL':
        case 'AUT':
        case 'SUI':
            return ['GER', 'ENG', 'FRA'];
        case 'SCO':
        case 'WAL':
        case 'IRL':
        case 'NIR':
        case 'AUS':
            return ['ENG'];
        case 'NOR':
        case 'DEN':
        case 'SWE':
            return ['ENG', 'GER'];
        case 'CRO':
        case 'SRB':
        case 'SVN':
            return ['ITA', 'GER', 'ESP'];
        case 'USA':
        case 'CAN':
        case 'CRC':
        case 'PAN':
        case 'JAM':
            return ['MEX', 'ENG'];
        default:
            return ['ESP', 'ENG', 'GER', 'ITA', 'FRA', 'ARG'];
    }
}
