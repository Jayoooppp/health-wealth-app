-- =============================================================================
-- Health & Wealth — Phase 5 Migration (Idempotent)
-- Adds analytics performance indexes and analytics_summary_cache for
-- filter-aware, fingerprint-invalidated AI Past Analytics summaries.
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_daily_summaries_user_date
    ON public.daily_summaries (user_id, summary_date DESC);

CREATE INDEX IF NOT EXISTS idx_meal_logs_user_logged_at
    ON public.meal_logs (user_id, logged_at DESC);

CREATE INDEX IF NOT EXISTS idx_workout_logs_user_logged_at
    ON public.workout_logs (user_id, logged_at DESC);

CREATE INDEX IF NOT EXISTS idx_expense_logs_user_logged_type
    ON public.expense_logs (user_id, logged_at DESC, expense_type);

CREATE TABLE IF NOT EXISTS public.analytics_summary_cache (
    id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id          UUID NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
    domain           TEXT NOT NULL CHECK (domain IN ('health', 'wealth')),
    filter_hash      TEXT NOT NULL,
    data_fingerprint TEXT NOT NULL,
    filter_label     TEXT NOT NULL,
    summary_payload  JSONB NOT NULL,
    created_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at       TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_analytics_summary_cache_user_domain_hash UNIQUE (user_id, domain, filter_hash)
);

CREATE INDEX IF NOT EXISTS idx_analytics_summary_cache_lookup
    ON public.analytics_summary_cache (user_id, domain, filter_hash);

DROP TRIGGER IF EXISTS trg_analytics_summary_cache_updated_at ON public.analytics_summary_cache;
CREATE TRIGGER trg_analytics_summary_cache_updated_at
    BEFORE UPDATE ON public.analytics_summary_cache
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Strict RLS lockdown with NO public client policies.
ALTER TABLE public.analytics_summary_cache ENABLE ROW LEVEL SECURITY;
