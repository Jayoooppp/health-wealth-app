-- =============================================================================
-- Health & Wealth — Phase 3 Migration (Idempotent)
-- Adds structured JSONB cache columns for playful projection copy on
-- daily_summaries while keeping plain *_projection_text columns for Phase 4
-- push notifications.
-- =============================================================================

ALTER TABLE public.daily_summaries
    ADD COLUMN IF NOT EXISTS health_projection_meta JSONB,
    ADD COLUMN IF NOT EXISTS wealth_projection_meta JSONB;

-- RLS remains strictly enabled with NO public client policies.
ALTER TABLE public.daily_summaries ENABLE ROW LEVEL SECURITY;
