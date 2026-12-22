-- Migration: 20261222000000_official_president_ranking.sql
-- 1 Cuenta = 1 Presidente en public.leaderboards + Puntaje Oficial APEX validado en servidor

ALTER TABLE public.leaderboards
    ADD COLUMN IF NOT EXISTS avatar_url TEXT,
    ADD COLUMN IF NOT EXISTS nationality TEXT DEFAULT 'Argentina',
    ADD COLUMN IF NOT EXISTS president_level INTEGER NOT NULL DEFAULT 1,
    ADD COLUMN IF NOT EXISTS president_xp INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS wins_count INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS league_titles INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS international_titles INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS mandates_completed INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ DEFAULT now();

DELETE FROM public.leaderboards a
USING public.leaderboards b
WHERE a.user_id = b.user_id
  AND (a.score < b.score OR (a.score = b.score AND a.ctid < b.ctid));

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'leaderboards_user_id_unique'
    ) THEN
        ALTER TABLE public.leaderboards
            ADD CONSTRAINT leaderboards_user_id_unique UNIQUE (user_id);
    END IF;
END $$;

ALTER TABLE public.leaderboards
    DROP CONSTRAINT IF EXISTS leaderboards_bounds_check;

ALTER TABLE public.leaderboards
    ADD CONSTRAINT leaderboards_bounds_check CHECK (
        season BETWEEN 1 AND 2500
        AND COALESCE(trophies_count, 0) >= 0
        AND COALESCE(club_value, 0) >= 0
        AND COALESCE(fan_approval, 50) BETWEEN 0 AND 100
        AND COALESCE(board_confidence, 50) BETWEEN 0 AND 100
        AND president_level BETWEEN 1 AND 100
        AND president_xp >= 0
        AND wins_count >= 0
        AND league_titles >= 0
        AND international_titles >= 0
        AND mandates_completed >= 0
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
    v_xp INTEGER;
    v_level INTEGER;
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
    v_trophies := GREATEST(0, LEAST(COALESCE(NEW.trophies_count, 0), 2000));
    v_club_value := GREATEST(0, LEAST(COALESCE(NEW.club_value, 0), 100000000000::bigint));
    v_fan := GREATEST(0, LEAST(COALESCE(NEW.fan_approval, 50), 100));
    v_board := GREATEST(0, LEAST(COALESCE(NEW.board_confidence, 50), 100));

    v_xp := GREATEST(0, LEAST(COALESCE(NEW.president_xp, 0), 50000));
    v_level := GREATEST(1, LEAST(COALESCE(NEW.president_level, 1), 100));
    v_wins := GREATEST(0, LEAST(COALESCE(NEW.wins_count, 0), 20000));
    v_intl := GREATEST(0, LEAST(COALESCE(NEW.international_titles, 0), 500));
    v_leagues := GREATEST(0, LEAST(COALESCE(NEW.league_titles, 0), 500));
    v_mandates := GREATEST(0, LEAST(COALESCE(NEW.mandates_completed, 0), 500));

    NEW.season := v_season;
    NEW.trophies_count := v_trophies;
    NEW.club_value := v_club_value;
    NEW.fan_approval := v_fan;
    NEW.board_confidence := v_board;
    NEW.president_xp := v_xp;
    NEW.president_level := v_level;
    NEW.wins_count := v_wins;
    NEW.league_titles := v_leagues;
    NEW.international_titles := v_intl;
    NEW.mandates_completed := v_mandates;
    NEW.nationality := LEFT(BTRIM(COALESCE(NULLIF(NEW.nationality, ''), 'Argentina')), 40);
    NEW.manager_name := LEFT(BTRIM(COALESCE(NULLIF(NEW.manager_name, ''), 'Presidente')), 80);
    NEW.team_name := LEFT(BTRIM(COALESCE(NULLIF(NEW.team_name, ''), 'Club')), 80);
    NEW.updated_at := now();

    IF v_xp > 0 OR v_wins > 0 OR v_intl > 0 OR v_leagues > 0 OR v_mandates > 0 THEN
        v_other := GREATEST(0, v_trophies - v_intl - v_leagues);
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
        v_trophy_pts := v_trophies * 120.0;
        v_financial_pts := LEAST(2000.0, ROUND(v_club_value::numeric / 1000000.0));
        v_season_pts := v_seasons_managed * 40.0;
        v_multiplier := 0.6 + (LEAST(200, v_fan + v_board)::numeric / 200.0) * 0.6;
        NEW.score := GREATEST(0, ROUND((v_trophy_pts + v_financial_pts + v_season_pts) * v_multiplier))::integer;
    END IF;

    RETURN NEW;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_leaderboards_score_desc ON public.leaderboards (score DESC);
