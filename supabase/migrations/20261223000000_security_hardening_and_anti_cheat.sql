-- ==============================================================================
-- Migration: 20261223000000_security_hardening_and_anti_cheat.sql
-- Description:
--   1. Attach missing trg_leaderboards_enforce_score trigger & upgrade
--      enforce_leaderboard_score() with server-side level derivation, physical
--      anti-cheat plausibility bounds, and avatar_url validation.
--   2. Harden table GRANTs (least privilege for anon/authenticated) and RLS
--      policies (TO authenticated + explicit WITH CHECK on UPDATE).
--   3. Harden SECURITY DEFINER functions (SET search_path = '') and rate-limit
--      increment_pack_downloads(uuid).
--   4. Drop duplicate index idx_leaderboards_score on public.leaderboards.
--   5. Option A: Recalculate J J's legacy/duplicated XP to canonical scale.
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. LEADERBOARDS: Server-side score, level derivation & anti-cheat trigger
-- ------------------------------------------------------------------------------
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
    v_xp INTEGER;
    v_max_xp INTEGER;
    v_level INTEGER;
    v_lvl_idx INTEGER;
    v_x INTEGER;
    v_req_xp INTEGER;
    v_wins INTEGER;
    v_intl INTEGER;
    v_leagues INTEGER;
    v_other INTEGER;
    v_mandates INTEGER;
    v_trophy_pts NUMERIC;
    v_financial_pts NUMERIC;
    v_season_pts NUMERIC;
    v_multiplier NUMERIC;
BEGIN
    v_season := GREATEST(1, LEAST(COALESCE(NEW.season, 1), 2500));
    v_club_value := GREATEST(0, LEAST(COALESCE(NEW.club_value, 0), 100000000000::bigint));
    v_fan := GREATEST(0, LEAST(COALESCE(NEW.fan_approval, 50), 100));
    v_board := GREATEST(0, LEAST(COALESCE(NEW.board_confidence, 50), 100));
    v_wins := GREATEST(0, LEAST(COALESCE(NEW.wins_count, 0), 20000));

    -- Sanitize avatar_url (prevent oversized payloads or non-image URIs)
    IF NEW.avatar_url IS NOT NULL AND NOT (
        octet_length(NEW.avatar_url) <= 30000
        AND (NEW.avatar_url LIKE 'data:image/%' OR NEW.avatar_url LIKE 'https://%')
    ) THEN
        NEW.avatar_url := NULL;
    END IF;

    NEW.season := v_season;
    NEW.club_value := v_club_value;
    NEW.fan_approval := v_fan;
    NEW.board_confidence := v_board;
    NEW.wins_count := v_wins;
    NEW.nationality := LEFT(BTRIM(COALESCE(NULLIF(NEW.nationality, ''), 'Argentina')), 40);
    NEW.manager_name := LEFT(BTRIM(COALESCE(NULLIF(NEW.manager_name, ''), 'Presidente')), 80);
    NEW.team_name := LEFT(BTRIM(COALESCE(NULLIF(NEW.team_name, ''), 'Club')), 80);
    NEW.updated_at := now();

    IF COALESCE(NEW.president_xp, 0) > 0
       OR v_wins > 0
       OR COALESCE(NEW.international_titles, 0) > 0
       OR COALESCE(NEW.league_titles, 0) > 0
       OR COALESCE(NEW.mandates_completed, 0) > 0 THEN

        -- Physical plausibility bounds: trophies & mandates cannot exceed what wins justify
        v_trophies := GREATEST(0, LEAST(COALESCE(NEW.trophies_count, 0), LEAST(2000, (v_wins / 3) + 5)));
        v_intl := GREATEST(0, LEAST(COALESCE(NEW.international_titles, 0), v_trophies));
        v_leagues := GREATEST(0, LEAST(COALESCE(NEW.league_titles, 0), v_trophies - v_intl));
        v_other := GREATEST(0, v_trophies - v_intl - v_leagues);
        v_mandates := GREATEST(0, LEAST(COALESCE(NEW.mandates_completed, 0), v_wins / 30));

        -- Maximum mathematically plausible XP for these wins, titles and mandates
        v_max_xp := LEAST(
            50000,
            GREATEST(
                0,
                ROUND(
                    v_wins * 2.6
                    + v_intl * 80
                    + v_leagues * 30
                    + v_other * 20
                    + v_mandates * 25
                    + GREATEST(30, v_wins * 0.8)
                )::integer
            )
        );
        v_xp := GREATEST(0, LEAST(COALESCE(NEW.president_xp, 0), v_max_xp));

        -- Derive president_level strictly on server from validated v_xp
        v_level := 1;
        FOR v_lvl_idx IN 2..100 LOOP
            v_x := v_lvl_idx - 1;
            v_req_xp := (ROUND((25.0 * v_x + 2.8 * v_x * v_x + 0.008 * v_x * v_x * v_x) / 5.0) * 5)::integer;
            IF v_xp >= v_req_xp THEN
                v_level := v_lvl_idx;
            ELSE
                EXIT;
            END IF;
        END LOOP;

        NEW.trophies_count := v_trophies;
        NEW.international_titles := v_intl;
        NEW.league_titles := v_leagues;
        NEW.mandates_completed := v_mandates;
        NEW.president_xp := v_xp;
        NEW.president_level := v_level;

        NEW.score := GREATEST(0, ROUND(
            v_xp * 0.4
            + v_level * 25
            + v_intl * 220
            + v_leagues * 120
            + v_other * 45
            + v_mandates * 60
            + v_wins * 3
        ))::integer;
    ELSE
        v_seasons_managed := CASE
            WHEN v_season >= 1900 THEN GREATEST(1, v_season - 2025)
            ELSE GREATEST(1, v_season)
        END;
        v_trophies := GREATEST(0, LEAST(COALESCE(NEW.trophies_count, 0), v_seasons_managed * 10));
        NEW.trophies_count := v_trophies;
        NEW.president_xp := 0;
        NEW.president_level := 1;
        NEW.league_titles := 0;
        NEW.international_titles := 0;
        NEW.mandates_completed := 0;

        v_trophy_pts := v_trophies * 120.0;
        v_financial_pts := LEAST(2000.0, ROUND(v_club_value::numeric / 1000000.0));
        v_season_pts := v_seasons_managed * 40.0;
        v_multiplier := 0.6 + (LEAST(200, v_fan + v_board)::numeric / 200.0) * 0.6;
        NEW.score := GREATEST(0, ROUND((v_trophy_pts + v_financial_pts + v_season_pts) * v_multiplier))::integer;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_leaderboards_enforce_score ON public.leaderboards;
CREATE TRIGGER trg_leaderboards_enforce_score
    BEFORE INSERT OR UPDATE ON public.leaderboards
    FOR EACH ROW
    EXECUTE FUNCTION public.enforce_leaderboard_score();

UPDATE public.leaderboards
SET avatar_url = NULL
WHERE avatar_url IS NOT NULL
  AND NOT (
      octet_length(avatar_url) <= 30000
      AND (avatar_url LIKE 'data:image/%' OR avatar_url LIKE 'https://%')
  );

ALTER TABLE public.leaderboards
    DROP CONSTRAINT IF EXISTS leaderboards_avatar_url_check;

ALTER TABLE public.leaderboards
    ADD CONSTRAINT leaderboards_avatar_url_check CHECK (
        avatar_url IS NULL OR (
            octet_length(avatar_url) <= 30000
            AND (avatar_url LIKE 'data:image/%' OR avatar_url LIKE 'https://%')
        )
    );

-- Drop duplicate index flagged by Supabase performance advisor
DROP INDEX IF EXISTS public.idx_leaderboards_score;

-- ------------------------------------------------------------------------------
-- 2. LEAST-PRIVILEGE GRANTS & HARDENED RLS POLICIES
-- ------------------------------------------------------------------------------
REVOKE ALL ON public.profiles, public.cloud_saves, public.leaderboards, public.community_packs FROM PUBLIC, anon, authenticated;

GRANT SELECT ON public.leaderboards, public.community_packs TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.profiles, public.cloud_saves, public.leaderboards TO authenticated;
GRANT SELECT ON public.community_packs TO authenticated;

-- cloud_saves: restrict to authenticated + explicit WITH CHECK on UPDATE
DROP POLICY IF EXISTS "Users can view their own cloud saves" ON public.cloud_saves;
CREATE POLICY "Users can view their own cloud saves"
    ON public.cloud_saves FOR SELECT
    TO authenticated
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can insert their own cloud saves" ON public.cloud_saves;
CREATE POLICY "Users can insert their own cloud saves"
    ON public.cloud_saves FOR INSERT
    TO authenticated
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update their own cloud saves" ON public.cloud_saves;
CREATE POLICY "Users can update their own cloud saves"
    ON public.cloud_saves FOR UPDATE
    TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete their own cloud saves" ON public.cloud_saves;
CREATE POLICY "Users can delete their own cloud saves"
    ON public.cloud_saves FOR DELETE
    TO authenticated
    USING ((select auth.uid()) = user_id);

-- leaderboards: public read, authenticated owner-only write with WITH CHECK
DROP POLICY IF EXISTS "Leaderboards are viewable by everyone" ON public.leaderboards;
CREATE POLICY "Leaderboards are viewable by everyone"
    ON public.leaderboards FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Users can insert their own score" ON public.leaderboards;
CREATE POLICY "Users can insert their own score"
    ON public.leaderboards FOR INSERT
    TO authenticated
    WITH CHECK ((select auth.uid()) IS NOT NULL AND (select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can update their own leaderboard scores" ON public.leaderboards;
DROP POLICY IF EXISTS "Users can update their own score" ON public.leaderboards;
CREATE POLICY "Users can update their own leaderboard scores"
    ON public.leaderboards FOR UPDATE
    TO authenticated
    USING ((select auth.uid()) = user_id)
    WITH CHECK ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can delete their own leaderboard scores" ON public.leaderboards;
CREATE POLICY "Users can delete their own leaderboard scores"
    ON public.leaderboards FOR DELETE
    TO authenticated
    USING ((select auth.uid()) = user_id);

-- community_packs: public read only (disable unmoderated client inserts/updates/deletes)
DROP POLICY IF EXISTS "Community packs are viewable by everyone" ON public.community_packs;
CREATE POLICY "Community packs are viewable by everyone"
    ON public.community_packs FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Authenticated users can upload packs" ON public.community_packs;
DROP POLICY IF EXISTS "Packs update policy" ON public.community_packs;
DROP POLICY IF EXISTS "Users can delete their own packs" ON public.community_packs;

-- ------------------------------------------------------------------------------
-- 3. HARDEN FUNCTIONS (search_path = '', rate-limited increment_pack_downloads)
-- ------------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.check_cloud_saves_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    current_save_count INTEGER;
    slot_exists BOOLEAN;
BEGIN
    SELECT EXISTS (
        SELECT 1 FROM public.cloud_saves
        WHERE user_id = NEW.user_id AND slot_id = NEW.slot_id
    ) INTO slot_exists;

    IF slot_exists THEN
        RETURN NEW;
    END IF;

    SELECT COUNT(*) INTO current_save_count
    FROM public.cloud_saves
    WHERE user_id = NEW.user_id;

    IF current_save_count >= 3 THEN
        RAISE EXCEPTION 'Límite alcanzado: Cada cuenta tiene un máximo de 3 ranuras de guardado en la nube. Sobrescribe o elimina una existente para continuar.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, avatar_url)
    VALUES (
        new.id,
        new.email,
        COALESCE(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)),
        COALESCE(new.raw_user_meta_data->>'avatar_url', new.raw_user_meta_data->>'picture', '')
    )
    ON CONFLICT (id) DO UPDATE
    SET
        email = EXCLUDED.email,
        full_name = EXCLUDED.full_name,
        avatar_url = EXCLUDED.avatar_url,
        updated_at = timezone('utc'::text, now());
    RETURN new;
END;
$$;

CREATE TABLE IF NOT EXISTS public.pack_download_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    pack_id UUID NOT NULL REFERENCES public.community_packs(id) ON DELETE CASCADE,
    requester_key TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc'::text, now())
);

ALTER TABLE public.pack_download_events ENABLE ROW LEVEL SECURITY;

CREATE INDEX IF NOT EXISTS idx_pack_download_events_lookup
    ON public.pack_download_events (pack_id, requester_key, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_pack_download_events_created_at
    ON public.pack_download_events (created_at);

CREATE OR REPLACE FUNCTION public.increment_pack_downloads(pack_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_uid UUID;
    v_requester TEXT;
    v_exists BOOLEAN;
BEGIN
    IF pack_id IS NULL THEN
        RETURN;
    END IF;

    v_uid := (select auth.uid());
    IF v_uid IS NULL THEN
        RETURN;
    END IF;

    SELECT EXISTS (
        SELECT 1 FROM public.community_packs WHERE id = pack_id
    ) INTO v_exists;

    IF NOT v_exists THEN
        RETURN;
    END IF;

    v_requester := 'u:' || v_uid::text;

    PERFORM pg_advisory_xact_lock(hashtext(pack_id::text || ':' || v_requester));

    IF EXISTS (
        SELECT 1
        FROM public.pack_download_events e
        WHERE e.pack_id = increment_pack_downloads.pack_id
          AND e.requester_key = v_requester
          AND e.created_at > timezone('utc'::text, now()) - INTERVAL '1 hour'
    ) THEN
        RETURN;
    END IF;

    INSERT INTO public.pack_download_events (pack_id, requester_key)
    VALUES (pack_id, v_requester);

    UPDATE public.community_packs
    SET downloads_count = COALESCE(downloads_count, 0) + 1
    WHERE id = pack_id;

    DELETE FROM public.pack_download_events
    WHERE created_at < timezone('utc'::text, now()) - INTERVAL '24 hours';
END;
$$;

REVOKE ALL ON FUNCTION public.check_cloud_saves_limit() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.check_pack_update() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.enforce_leaderboard_score() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.increment_pack_downloads(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_pack_downloads(uuid) TO authenticated;

-- ------------------------------------------------------------------------------
-- 4. OPTION A: Recalculate J J's legacy/duplicated XP cleanly on profiles & leaderboards
-- ------------------------------------------------------------------------------
UPDATE public.profiles
SET
    president_career_data = jsonb_set(
        jsonb_set(
            jsonb_set(
                jsonb_set(
                    jsonb_set(
                        jsonb_set(
                            president_career_data,
                            '{experience}', '9322'::jsonb
                        ),
                        '{careerSnapshots,career_6_1797137885761,xpEarned}', '4702'::jsonb
                    ),
                    '{careerSnapshots,career_201_1797951175995,xpEarned}', '420'::jsonb
                ),
                '{careerSnapshots,career_203_1797961348142,xpEarned}', '345'::jsonb
            ),
            '{careerSnapshots,career_502_1797948831205,xpEarned}', '204'::jsonb
        ),
        '{careerSnapshots,career_701_1797281868117,xpEarned}', '3651'::jsonb
    ),
    updated_at = now()
WHERE id = '26c46eb0-6522-442a-9b50-8032a9dd95d5'
  AND president_career_data IS NOT NULL;

UPDATE public.leaderboards
SET
    president_xp = 9322,
    wins_count = 1294,
    trophies_count = 168,
    league_titles = 40,
    international_titles = 60,
    mandates_completed = 7
WHERE user_id = '26c46eb0-6522-442a-9b50-8032a9dd95d5';
