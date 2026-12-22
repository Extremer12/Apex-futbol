-- ==============================================================================
-- Migration: 20261223010000_public_president_profile_rpc.sql
-- Description:
--   Safe, privacy-preserving RPC public.get_public_president_profile(uuid)
--   allowing players to inspect another president's public career, trophy
--   cabinet, club history, and prestige level from the leaderboard without
--   exposing email or private profile fields.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.get_public_president_profile(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_lb RECORD;
    v_career JSONB;
BEGIN
    IF p_user_id IS NULL THEN
        RETURN NULL;
    END IF;

    SELECT
        l.user_id,
        l.manager_name,
        l.team_name,
        l.season,
        l.nationality,
        l.avatar_url,
        l.score,
        l.president_level,
        l.president_xp,
        l.wins_count,
        l.trophies_count,
        l.league_titles,
        l.international_titles,
        l.mandates_completed,
        l.updated_at
    INTO v_lb
    FROM public.leaderboards l
    WHERE l.user_id = p_user_id
    LIMIT 1;

    IF NOT FOUND THEN
        RETURN NULL;
    END IF;

    SELECT p.president_career_data
    INTO v_career
    FROM public.profiles p
    WHERE p.id = p_user_id;

    RETURN jsonb_build_object(
        'userId', v_lb.user_id,
        'managerName', v_lb.manager_name,
        'teamName', v_lb.team_name,
        'season', v_lb.season,
        'nationality', COALESCE(v_lb.nationality, 'Argentina'),
        'avatarUrl', v_lb.avatar_url,
        'score', v_lb.score,
        'presidentLevel', v_lb.president_level,
        'presidentXp', v_lb.president_xp,
        'winsCount', v_lb.wins_count,
        'trophiesCount', v_lb.trophies_count,
        'leagueTitles', v_lb.league_titles,
        'internationalTitles', v_lb.international_titles,
        'mandatesCompleted', v_lb.mandates_completed,
        'updatedAt', v_lb.updated_at,
        'age', CASE WHEN (v_career->>'age') ~ '^\d+$' THEN (v_career->>'age')::integer ELSE NULL END,
        'style', COALESCE(v_career->>'style', 'Equilibrado'),
        'totalMatches', CASE WHEN (v_career->>'totalMatches') ~ '^\d+$' THEN (v_career->>'totalMatches')::integer ELSE NULL END,
        'careerWins', CASE WHEN (v_career->>'careerWins') ~ '^\d+$' THEN (v_career->>'careerWins')::integer ELSE v_lb.wins_count END,
        'careerDraws', CASE WHEN (v_career->>'careerDraws') ~ '^\d+$' THEN (v_career->>'careerDraws')::integer ELSE 0 END,
        'careerLosses', CASE WHEN (v_career->>'careerLosses') ~ '^\d+$' THEN (v_career->>'careerLosses')::integer ELSE 0 END,
        'cupTitles', CASE WHEN (v_career->>'cupTitles') ~ '^\d+$' THEN (v_career->>'cupTitles')::integer ELSE GREATEST(0, v_lb.trophies_count - v_lb.league_titles - v_lb.international_titles) END,
        'worldTitles', CASE WHEN (v_career->>'worldTitles') ~ '^\d+$' THEN (v_career->>'worldTitles')::integer ELSE 0 END,
        'continentalTitles', CASE WHEN (v_career->>'continentalTitles') ~ '^\d+$' THEN (v_career->>'continentalTitles')::integer ELSE v_lb.international_titles END,
        'promotions', CASE WHEN (v_career->>'promotions') ~ '^\d+$' THEN (v_career->>'promotions')::integer ELSE 0 END,
        'electionsWon', CASE WHEN (v_career->>'electionsWon') ~ '^\d+$' THEN (v_career->>'electionsWon')::integer ELSE v_lb.mandates_completed END,
        'peakNetWorth', CASE WHEN (v_career->>'peakNetWorth') ~ '^\d+$' THEN (v_career->>'peakNetWorth')::bigint ELSE 0 END,
        'clubsManaged', COALESCE(v_career->'clubsManaged', jsonb_build_array(v_lb.team_name)),
        'careerSnapshots', COALESCE(v_career->'careerSnapshots', '{}'::jsonb)
    );
END;
$$;

REVOKE ALL ON FUNCTION public.get_public_president_profile(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_president_profile(uuid) TO anon, authenticated;
