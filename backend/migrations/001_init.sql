-- =============================================================================
-- Health & Wealth — V1 Initial Schema (Idempotent)
-- Target: Supabase PostgreSQL
--
-- Security Model:
--   - Row-Level Security (RLS) is ENABLED on every table with NO public client
--     policies. Direct mobile queries via Supabase PostgREST are blocked.
--   - All application reads/writes go strictly through the Go backend connected
--     via Supavisor transaction pooler.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Helper trigger to keep updated_at fresh on row updates
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. user_profiles
--    Matches auth.users.id 1:1.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.user_profiles (
    id                   UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name         TEXT NOT NULL DEFAULT '',
    onboarding_completed BOOLEAN NOT NULL DEFAULT FALSE,
    notification_tone    TEXT NOT NULL DEFAULT 'gentle_coach'
        CHECK (notification_tone IN ('gentle_coach', 'playful_roast')),
    active_hours_start   TIME NOT NULL DEFAULT '08:00:00',
    active_hours_end     TIME NOT NULL DEFAULT '22:00:00',
    eod_summary_time     TIME NOT NULL DEFAULT '21:30:00',
    timezone             TEXT NOT NULL DEFAULT 'Asia/Kolkata',
    created_at           TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_user_profiles_updated_at ON public.user_profiles;
CREATE TRIGGER trg_user_profiles_updated_at
    BEFORE UPDATE ON public.user_profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 2. health_baselines
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.health_baselines (
    user_id              UUID PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    weight_kg            NUMERIC(6,2) NOT NULL CHECK (weight_kg > 0),
    height_cm            NUMERIC(6,2) NOT NULL CHECK (height_cm > 0),
    age                  INT NOT NULL CHECK (age >= 10 AND age <= 120),
    gender               TEXT NOT NULL CHECK (gender IN ('male', 'female', 'other')),
    target_weight_kg     NUMERIC(6,2) NOT NULL CHECK (target_weight_kg > 0),
    activity_level       TEXT NOT NULL
        CHECK (activity_level IN ('sedentary', 'lightly_active', 'moderately_active', 'very_active')),
    bmr_calories         INT NOT NULL CHECK (bmr_calories > 0),
    daily_calorie_target INT NOT NULL CHECK (daily_calorie_target > 0),
    breakfast_time       TIME NOT NULL DEFAULT '08:30:00',
    lunch_time           TIME NOT NULL DEFAULT '13:00:00',
    dinner_time          TIME NOT NULL DEFAULT '20:00:00',
    updated_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_health_baselines_updated_at ON public.health_baselines;
CREATE TRIGGER trg_health_baselines_updated_at
    BEFORE UPDATE ON public.health_baselines
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 3. wealth_baselines
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.wealth_baselines (
    user_id                     UUID PRIMARY KEY REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    currency                    TEXT NOT NULL DEFAULT 'INR',
    monthly_income              NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (monthly_income >= 0),
    monthly_fixed_essentials    NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (monthly_fixed_essentials >= 0),
    monthly_savings_target      NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (monthly_savings_target >= 0),
    monthly_discretionary_limit NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (monthly_discretionary_limit >= 0),
    current_savings             NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (current_savings >= 0),
    daily_safe_spend_limit      NUMERIC(14,2) NOT NULL DEFAULT 0 CHECK (daily_safe_spend_limit >= 0),
    updated_at                  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_wealth_baselines_updated_at ON public.wealth_baselines;
CREATE TRIGGER trg_wealth_baselines_updated_at
    BEFORE UPDATE ON public.wealth_baselines
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 4. expense_logs (created before meal_logs so meal_logs.linked_expense_id can FK)
--    Future-phase V1 table (Phase 2+).
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expense_logs (
    id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id      UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    logged_at    TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    title        TEXT NOT NULL,
    amount       NUMERIC(14,2) NOT NULL CHECK (amount >= 0),
    currency     TEXT NOT NULL DEFAULT 'INR',
    expense_type TEXT NOT NULL CHECK (expense_type IN ('essential', 'not_necessary', 'investment')),
    category     TEXT NOT NULL DEFAULT 'other',
    input_method TEXT NOT NULL DEFAULT 'manual',
    created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expense_logs_user_logged_at
    ON public.expense_logs (user_id, logged_at DESC);

CREATE INDEX IF NOT EXISTS idx_expense_logs_user_type_logged_at
    ON public.expense_logs (user_id, expense_type, logged_at DESC);

-- -----------------------------------------------------------------------------
-- 5. meal_logs (Future-phase V1 table — Phase 2+)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.meal_logs (
    id                 UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id            UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    logged_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    meal_type          TEXT NOT NULL DEFAULT 'other',
    items              JSONB NOT NULL DEFAULT '[]'::jsonb,
    total_calories     INT NOT NULL DEFAULT 0 CHECK (total_calories >= 0),
    photo_storage_path TEXT,
    input_method       TEXT NOT NULL DEFAULT 'manual',
    linked_expense_id  UUID REFERENCES public.expense_logs(id) ON DELETE SET NULL,
    created_at         TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_meal_logs_user_logged_at
    ON public.meal_logs (user_id, logged_at DESC);

-- -----------------------------------------------------------------------------
-- 6. workout_logs (Future-phase V1 table — Phase 2+/4+)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.workout_logs (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    logged_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    workout_type      TEXT NOT NULL,
    duration_mins     INT NOT NULL DEFAULT 0 CHECK (duration_mins >= 0),
    calories_burned   INT NOT NULL DEFAULT 0 CHECK (calories_burned >= 0),
    is_post_meal_walk BOOLEAN NOT NULL DEFAULT FALSE,
    steps             INT NOT NULL DEFAULT 0 CHECK (steps >= 0),
    created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_workout_logs_user_logged_at
    ON public.workout_logs (user_id, logged_at DESC);

-- -----------------------------------------------------------------------------
-- 7. daily_summaries (Pre-aggregated analytics for the Past tab — Phase 3+/5+)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.daily_summaries (
    id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id                UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    summary_date           DATE NOT NULL,
    calories_in            INT NOT NULL DEFAULT 0,
    calories_burned_bmr    INT NOT NULL DEFAULT 0,
    calories_burned_active INT NOT NULL DEFAULT 0,
    steps                  INT NOT NULL DEFAULT 0,
    essential_spend        NUMERIC(14,2) NOT NULL DEFAULT 0,
    not_necessary_spend    NUMERIC(14,2) NOT NULL DEFAULT 0,
    investment_spend       NUMERIC(14,2) NOT NULL DEFAULT 0,
    health_projection_text TEXT,
    wealth_projection_text TEXT,
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_daily_summaries_user_date UNIQUE (user_id, summary_date)
);

CREATE INDEX IF NOT EXISTS idx_daily_summaries_user_date_desc
    ON public.daily_summaries (user_id, summary_date DESC);

DROP TRIGGER IF EXISTS trg_daily_summaries_updated_at ON public.daily_summaries;
CREATE TRIGGER trg_daily_summaries_updated_at
    BEFORE UPDATE ON public.daily_summaries
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 8. Row-Level Security (Strict Lockdown — NO public client policies)
--    The Go backend connects with a privileged DB role (postgres / service role)
--    which bypasses RLS, while Supabase anon/authenticated PostgREST access is
--    completely blocked.
-- -----------------------------------------------------------------------------
ALTER TABLE public.user_profiles    ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.health_baselines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wealth_baselines ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meal_logs        ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.workout_logs     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expense_logs     ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_summaries  ENABLE ROW LEVEL SECURITY;
