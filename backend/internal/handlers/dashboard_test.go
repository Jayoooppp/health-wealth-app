package handlers

import (
	"testing"

	"health-wealth/backend/internal/models"
)

func TestResolveDashboardCopy_UsesCacheWithoutLLM(t *testing.T) {
	cached := &models.ProjectionCopy{
		Headline:   "Cached headline",
		Body:       "Cached body from PostgreSQL.",
		BadgeLabel: "Steady Pace",
		Mood:       "hype",
		Tone:       "gentle_coach",
	}

	llmCalled := false
	got := resolveDashboardCopy(
		cached,
		"gentle_coach",
		"on_track",
		func() models.ProjectionCopy {
			llmCalled = true
			return models.ProjectionCopy{Headline: "Should not run"}
		},
		func() models.ProjectionCopy {
			return models.ProjectionCopy{Headline: "Fallback"}
		},
	)

	if llmCalled {
		t.Fatal("expected LLM NOT to be called when cached copy matches tone")
	}
	if got.Headline != "Cached headline" {
		t.Fatalf("got %q, want Cached headline", got.Headline)
	}
}

func TestResolveDashboardCopy_NoLogsSkipsLLM(t *testing.T) {
	llmCalled := false
	got := resolveDashboardCopy(
		nil,
		"playful_roast",
		"no_logs_yet",
		func() models.ProjectionCopy {
			llmCalled = true
			return models.ProjectionCopy{Headline: "Should not run"}
		},
		func() models.ProjectionCopy {
			return models.ProjectionCopy{Headline: "Zero calories? Bold strategy."}
		},
	)

	if llmCalled {
		t.Fatal("expected LLM NOT to be called when status is no_logs_yet")
	}
	if got.Headline != "Zero calories? Bold strategy." {
		t.Fatalf("unexpected fallback headline: %q", got.Headline)
	}
}

func TestResolveDashboardCopy_ToneChangeTriggersRefresh(t *testing.T) {
	cached := &models.ProjectionCopy{
		Headline: "Old tone copy",
		Tone:     "gentle_coach",
	}

	llmCalled := false
	got := resolveDashboardCopy(
		cached,
		"playful_roast",
		"heavy_surplus",
		func() models.ProjectionCopy {
			llmCalled = true
			return models.ProjectionCopy{Headline: "Roast refreshed", Tone: "playful_roast"}
		},
		func() models.ProjectionCopy {
			return models.ProjectionCopy{Headline: "Fallback"}
		},
	)

	if !llmCalled {
		t.Fatal("expected refresh when cached tone differs from current tone")
	}
	if got.Headline != "Roast refreshed" {
		t.Fatalf("got %q, want Roast refreshed", got.Headline)
	}
}
