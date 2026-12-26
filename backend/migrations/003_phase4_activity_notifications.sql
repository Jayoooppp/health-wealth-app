-- =============================================================================
-- Health & Wealth — Phase 4 Migration (Idempotent)
-- Adds push tokens, income logs, notification logs, and daily_summaries
-- columns for post-meal walk combos and daily income totals.
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.user_push_tokens (
    id              UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id         UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    expo_push_token TEXT NOT NULL UNIQUE,
    platform        TEXT NOT NULL CHECK (platform IN ('android', 'ios')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_user_push_tokens_user_id
    ON public.user_push_tokens (user_id);

DROP TRIGGER IF EXISTS trg_user_push_tokens_updated_at ON public.user_push_tokens;
CREATE TRIGGER trg_user_push_tokens_updated_at
    BEFORE UPDATE ON public.user_push_tokens
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.income_logs (
    id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id     UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    logged_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    title       TEXT NOT NULL,
    amount      NUMERIC(14,2) NOT NULL CHECK (amount > 0),
    currency    TEXT NOT NULL DEFAULT 'INR',
    source_type TEXT NOT NULL CHECK (source_type IN ('salary', 'freelance', 'dividend', 'savings_transfer', 'other')),
    created_at  TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_income_logs_user_logged_at
    ON public.income_logs (user_id, logged_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_logs (
    id                UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id           UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    notification_type TEXT NOT NULL CHECK (notification_type IN ('post_meal_walk', 'random_health_check', 'random_wealth_check', 'eod_summary')),
    title             TEXT NOT NULL,
    body              TEXT NOT NULL,
    status            TEXT NOT NULL CHECK (status IN ('sent', 'skipped', 'failed')),
    metadata          JSONB,
    sent_at           TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notification_logs_user_sent_at
    ON public.notification_logs (user_id, sent_at DESC);

ALTER TABLE public.daily_summaries
    ADD COLUMN IF NOT EXISTS post_meal_walk_combo_count INT NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS income_total NUMERIC(14,2) NOT NULL DEFAULT 0;

-- Security: strict RLS enabled with NO public client policies.
ALTER TABLE public.user_push_tokens  ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.income_logs       ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.daily_summaries   ENABLE ROW LEVEL SECURITY;
