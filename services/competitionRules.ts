/**
 * Official Competition Regulations Registry (AFA / LPF, CONMEBOL, UEFA, FIFA)
 * Single source of truth for bracket progression, re-draws, two-legged ties,
 * extra-time vs direct penalties, and neutral-site rules.
 */

export type CupDrawMode =
    | 'fixed_bracket'
    | 'open_redraw'
    | 'second_div_home_redraw'
    | 'points_reseed';

export function normalizeCompetitionId(idOrComp?: string): string {
    return (idOrComp || '').trim().toLowerCase().replace(/[\s-]+/g, '_');
}

export function getCupDrawMode(cupId?: string): CupDrawMode {
    const id = normalizeCompetitionId(cupId);
    if (id === 'fa_cup' || id === 'carabao_cup' || id === 'coupe_de_france') return 'open_redraw';
    if (id === 'copa_del_rey' || id === 'dfb_pokal') return 'second_div_home_redraw';
    if (id === 'nacional_reducido') return 'points_reseed';
    return 'fixed_bracket';
}

export function shouldRedrawCupRound(cupId?: string, completedRoundIndex: number = 0): boolean {
    const id = normalizeCompetitionId(cupId);
    if (id === 'dfb_pokal') {
        // DFB-Pokal keeps 2nd-div home advantage in early rounds and re-draws each round
        return true;
    }
    if (id === 'fa_cup' || id === 'carabao_cup' || id === 'copa_del_rey' || id === 'coupe_de_france' || id === 'nacional_reducido') {
        return true;
    }
    void completedRoundIndex;
    return false;
}

export function isFixedBracketCup(cupId?: string): boolean {
    return getCupDrawMode(cupId) === 'fixed_bracket';
}

export function isTwoLeggedRound(cupId?: string, roundName?: string, teamsRemaining?: number): boolean {
    const id = normalizeCompetitionId(cupId);
    if (
        id === 'bundesliga_relegation_playoff' ||
        id === 'eredivisie_relegation_playoff' ||
        id === 'primeira_liga_relegation_playoff'
    ) {
        return true;
    }
    const isFinal = Boolean(
        teamsRemaining === 2 ||
        (roundName && roundName.toLowerCase().includes('final') && !roundName.toLowerCase().includes('semi') && !roundName.toLowerCase().includes('quarter'))
    );
    if (isFinal) return false;

    // International competitions (except single-leg Club World Cup & Intercontinental) are two-legged before the final
    if (
        id === 'champions_league' ||
        id === 'europa_league' ||
        id === 'copa_libertadores' ||
        id === 'copa_sudamericana'
    ) {
        return true;
    }

    // Domestic cups with two-legged Semi-Finals: Carabao Cup, Copa del Rey, Coppa Italia
    if (
        (id === 'carabao_cup' || id === 'copa_del_rey' || id === 'coppa_italia') &&
        (teamsRemaining === 4 || (roundName || '').toLowerCase().includes('semi'))
    ) {
        return true;
    }

    // Copa do Brasil: Quarter-Finals and Semi-Finals are two-legged (Final single-leg)
    if (
        id === 'copa_do_brasil' &&
        (teamsRemaining === 8 || teamsRemaining === 4 || (roundName || '').toLowerCase().includes('quarter') || (roundName || '').toLowerCase().includes('cuarto') || (roundName || '').toLowerCase().includes('semi'))
    ) {
        return true;
    }

    // European Promotion/Relegation Playoffs: Semi-Finals (CH/ESP/ITA) & Bundesliga Relegation Playoff are two-legged
    if (
        id === 'championship_playoffs' ||
        id === 'segunda_esp_playoffs' ||
        id === 'serie_b_ita_playoffs' ||
        id === 'uruguay_playoffs'
    ) {
        return teamsRemaining === 4 || (roundName || '').toLowerCase().includes('semi');
    }

    return false;
}

/**
 * Returns true if a tied knockout match plays 30' extra time before penalties,
 * or false if it goes straight to penalties at 90' per official regulations.
 */
export function hasExtraTimeBeforePenalties(
    competitionOrCupId?: string,
    roundName?: string,
    isFinalRound?: boolean
): boolean {
    const id = normalizeCompetitionId(competitionOrCupId);
    const r = (roundName || '').toLowerCase();
    const isFinal = Boolean(
        isFinalRound ||
        (r.includes('final') && !r.includes('semi') && !r.includes('quarter') && !r.includes('cuarto') && !r.includes('octavo') && !r.includes('16'))
    );
    const isSemi = r.includes('semi');

    // Copa Argentina, Supercopas nacionales, Copas Sudamericanas nacionales y UEFA Super Cup: ALWAYS 90' -> direct penalties
    if (
        id === 'copa_argentina' ||
        id === 'supercopa_argentina' ||
        id === 'uefa_super_cup' ||
        id === 'community_shield' ||
        id === 'supercopa_espana' ||
        id === 'dfl_supercup' ||
        id === 'supercoppa_italiana' ||
        id === 'trophee_des_champions' ||
        id === 'copa_do_brasil' ||
        id === 'supercopa_do_brasil' ||
        id === 'copa_colombia' ||
        id === 'superliga_colombia' ||
        id === 'copa_chile' ||
        id === 'supercopa_chile' ||
        id === 'supertaca_portugal' ||
        id === 'johan_cruyff_shield' ||
        id === 'copa_paraguay' ||
        id === 'supercopa_paraguay' ||
        id === 'copa_uruguay' ||
        id === 'supercopa_uruguay' ||
        id === 'copa_ecuador' ||
        id === 'supercopa_ecuador' ||
        id === 'campeon_de_campeones'
    ) {
        return false;
    }

    // Coupe de France: 90' -> direct penalties until Final (only Final has extra time)
    if (id === 'coupe_de_france') {
        return isFinal;
    }

    // Apertura / Clausura / Reducido LPF: 90' -> direct penalties until Semi-Finals; ONLY Final has extra time
    if (id === 'apertura_playoffs' || id === 'playoffs_apertura' || id === 'clausura_playoffs' || id === 'playoffs_clausura' || id === 'nacional_reducido') {
        return isFinal;
    }

    // CONMEBOL Libertadores & Sudamericana: 90' -> direct penalties in all rounds until Final (Final & Recopa have extra time)
    if (id === 'copa_libertadores' || id === 'copa_sudamericana') {
        return isFinal;
    }

    // Carabao Cup & Coppa Italia: 90' -> direct penalties through Quarter-Finals; Semi-Final & Final have extra time
    if (id === 'carabao_cup' || id === 'coppa_italia') {
        return isSemi || isFinal;
    }

    // FA Cup, Copa del Rey, DFB-Pokal, UCL, UEL, Club World Cup, Intercontinental, Recopa, Trofeo de Campeones, Supercopa Internacional
    return true;
}

/**
 * Returns true if the match is played at a neutral venue (disabling home-crowd boost).
 */
export function isNeutralVenueMatch(
    competitionOrCupId?: string,
    roundName?: string,
    isFinalRound?: boolean
): boolean {
    const id = normalizeCompetitionId(competitionOrCupId);
    const r = (roundName || '').toLowerCase();
    const isFinal = Boolean(
        isFinalRound ||
        (r.includes('final') && !r.includes('semi') && !r.includes('quarter') && !r.includes('cuarto') && !r.includes('octavo') && !r.includes('16'))
    );
    const isSemi = r.includes('semi');

    // Copa Argentina: ALL rounds played at neutral stadiums
    if (id === 'copa_argentina') return true;

    // FA Cup & Championship Playoffs Final at Wembley
    if ((id === 'fa_cup' && (isSemi || isFinal)) || (id === 'championship_playoffs' && isFinal)) return true;

    // Club World Cup, Intercontinental, Supercups
    if (
        id === 'club_world_cup' ||
        id === 'copa_intercontinental' ||
        id === 'trofeo_de_campeones' ||
        id === 'supercopa_argentina' ||
        id === 'supercopa_internacional' ||
        id === 'uefa_super_cup' ||
        id === 'community_shield' ||
        id === 'supercopa_espana' ||
        id === 'dfl_supercup' ||
        id === 'supercoppa_italiana' ||
        id === 'trophee_des_champions' ||
        id === 'supercopa_do_brasil' ||
        id === 'superliga_colombia' ||
        id === 'supercopa_chile' ||
        id === 'supertaca_portugal' ||
        id === 'johan_cruyff_shield' ||
        id === 'supercopa_paraguay' ||
        id === 'supercopa_uruguay' ||
        id === 'supercopa_ecuador' ||
        id === 'campeon_de_campeones'
    ) {
        return true;
    }

    // All single-leg Finals
    return isFinal;
}
