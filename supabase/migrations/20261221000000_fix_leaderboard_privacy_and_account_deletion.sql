-- ==============================================================================
-- Migration: 20261221000000_fix_leaderboard_privacy_and_account_deletion.sql
-- Description:
--   1. Fix public.leaderboards season constraint (support calendar years 2026+)
--      and sync enforce_leaderboard_score() with the rescaled client formula.
--   2. Protect public.profiles.email PII from public/anon SELECT queries.
--   3. Create authenticated RPC public.delete_own_account() for Google Play
--      Account Deletion compliance (deletes user data + auth.users record).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. LEADERBOARDS: Support calendar years & rescaled 100..15,000 score formula
-- ------------------------------------------------------------------------------
ALTER TABLE public.leaderboards
    DROP CONSTRAINT IF EXISTS leaderboards_bounds_check;

ALTER TABLE public.leaderboards
    ADD CONSTRAINT leaderboards_bounds_check CHECK (
        season BETWEEN 1 AND 2500
        AND COALESCE(trophies_count, 0) >= 0
        AND COALESCE(club_value, 0) >= 0
        AND COALESCE(fan_approval, 50) BETWEEN 0 AND 100
        AND COALESCE(board_confidence, 50) BETWEEN 0 AND 100
        AND score >= 0
    );

CREATE OR REPLACE FUNCTION public.enforce_leaderboard_score()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_season INTEGER;
    v_seasons_managed INTEGER;
    v_trophies INTEGER;
    v_club_value BIGINT;
    v_fan INTEGER;
    v_board INTEGER;
    v_trophy_pts NUMERIC;
    v_financial_pts NUMERIC;
    v_season_pts NUMERIC;
    v_multiplier NUMERIC;
BEGIN
    v_season := GREATEST(1, LEAST(COALESCE(NEW.season, 1), 2500));
    v_seasons_managed := CASE
        WHEN v_season >= 1900 THEN GREATEST(1, v_season - 2025)
        ELSE GREATEST(1, v_season)
    END;
    v_trophies := GREATEST(0, LEAST(COALESCE(NEW.trophies_count, 0), v_seasons_managed * 10));
    v_club_value := GREATEST(0, LEAST(COALESCE(NEW.club_value, 0), 100000000000::bigint));
    v_fan := GREATEST(0, LEAST(COALESCE(NEW.fan_approval, 50), 100));
    v_board := GREATEST(0, LEAST(COALESCE(NEW.board_confidence, 50), 100));

    NEW.season := v_season;
    NEW.trophies_count := v_trophies;
    NEW.club_value := v_club_value;
    NEW.fan_approval := v_fan;
    NEW.board_confidence := v_board;
    NEW.manager_name := LEFT(BTRIM(COALESCE(NULLIF(NEW.manager_name, ''), 'Presidente')), 80);
    NEW.team_name := LEFT(BTRIM(COALESCE(NULLIF(NEW.team_name, ''), 'Club')), 80);

    -- Matches client formula calculatePresidentialScore(trophies, clubValue, fanApproval, boardConfidence, seasons)
    v_trophy_pts := v_trophies * 120.0;
    v_financial_pts := LEAST(2000.0, ROUND(v_club_value::numeric / 1000000.0));
    v_season_pts := v_seasons_managed * 40.0;
    v_multiplier := 0.6 + (LEAST(200, v_fan + v_board)::numeric / 200.0) * 0.6;

    NEW.score := GREATEST(0, ROUND((v_trophy_pts + v_financial_pts + v_season_pts) * v_multiplier))::integer;

    RETURN NEW;
END;
$$;

-- ------------------------------------------------------------------------------
-- 2. PROFILES: Restrict SELECT/UPDATE to own authenticated row (protect email PII)
-- ------------------------------------------------------------------------------
DROP POLICY IF EXISTS "Profiles are viewable by everyone" ON public.profiles;
DROP POLICY IF EXISTS "Users can view their own profile" ON public.profiles;
CREATE POLICY "Users can view their own profile"
    ON public.profiles FOR SELECT
    TO authenticated
    USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can insert their own profile" ON public.profiles;
CREATE POLICY "Users can insert their own profile"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING ((select auth.uid()) = id)
    WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can delete their own profile" ON public.profiles;
CREATE POLICY "Users can delete their own profile"
    ON public.profiles FOR DELETE
    TO authenticated
    USING ((select auth.uid()) = id);

-- ------------------------------------------------------------------------------
-- 3. ACCOUNT DELETION: Authenticated RPC public.delete_own_account()
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.delete_own_account()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid UUID;
BEGIN
    v_uid := (select auth.uid());
    IF v_uid IS NULL THEN
        RAISE EXCEPTION 'Not authenticated';
    END IF;

    DELETE FROM public.cloud_saves WHERE user_id = v_uid;
    DELETE FROM public.leaderboards WHERE user_id = v_uid;
    DELETE FROM public.profiles WHERE id = v_uid;
    DELETE FROM auth.users WHERE id = v_uid;
END;
$$;

REVOKE ALL ON FUNCTION public.delete_own_account() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_own_account() TO authenticated;
