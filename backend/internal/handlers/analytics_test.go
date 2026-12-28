package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"health-wealth/backend/internal/ai"
	"health-wealth/backend/internal/analytics"
	"health-wealth/backend/internal/middleware"
	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/projection"
)

type mockAnalyticsAI struct {
	calls int
	resp  *models.PastAnalyticsAISummary
	err   error
}

func (m *mockAnalyticsAI) ParseLogInput(_ context.Context, _ ai.ParseInput) (*models.ParsedLogDraft, error) {
	return nil, nil
}
func (m *mockAnalyticsAI) GenerateHealthProjectionCopy(_ context.Context, _ projection.HealthStats, _ string) (*models.ProjectionCopy, error) {
	return nil, nil
}
func (m *mockAnalyticsAI) GenerateWealthProjectionCopy(_ context.Context, _ projection.WealthStats, _ string) (*models.ProjectionCopy, error) {
	return nil, nil
}
func (m *mockAnalyticsAI) GeneratePastAnalyticsSummary(_ context.Context, _ ai.PastAnalyticsSummaryInput) (*models.PastAnalyticsAISummary, error) {
	m.calls++
	return m.resp, m.err
}

func TestAnalyticsHandler_ForceRefreshCooldown(t *testing.T) {
	h := NewAnalyticsHandler(nil, nil, nil)
	if !h.allowForceRefresh("u1") {
		t.Fatal("first force refresh should be allowed")
	}
	if h.allowForceRefresh("u1") {
		t.Fatal("second immediate force refresh should be rate-limited")
	}
	if !h.allowForceRefresh("u2") {
		t.Fatal("different user should not be rate-limited")
	}
}

func TestAnalyticsHandler_NormalizeFilters(t *testing.T) {
	hf := normalizeHealthFilters("LUNCH", "invalid", "SURPLUS")
	if hf.MealType != "lunch" || hf.ActivityFilter != "all" || hf.CalorieStatus != "surplus" {
		t.Fatalf("unexpected normalized health filters: %+v", hf)
	}

	wf := normalizeWealthFilters("not_necessary", "unknown_cat")
	if wf.ExpenseType != "not_necessary" || wf.Category != "all" {
		t.Fatalf("unexpected normalized wealth filters: %+v", wf)
	}
}

func TestAnalyticsHandler_GetSummaryValidation(t *testing.T) {
	h := NewAnalyticsHandler(nil, &mockAnalyticsAI{}, nil)
	auth := middleware.NewSupabaseAuth("", "test-secret-for-handler-tests")
	srv := auth.RequireAuth(http.HandlerFunc(h.GetSummary))

	body, _ := json.Marshal(models.AnalyticsSummaryRequest{
		Domain:  "invalid",
		Horizon: "week",
	})
	req := makeAuthRequest(t, http.MethodPost, "/api/analytics/summary", bytes.NewBuffer(body), "application/json")
	rr := httptest.NewRecorder()
	srv.ServeHTTP(rr, req)

	if rr.Code != http.StatusBadRequest {
		t.Fatalf("got %d, want 400 (body: %s)", rr.Code, rr.Body.String())
	}
}

func TestAnalytics_EmptyWindowAndFallback(t *testing.T) {
	empty := analytics.BuildEmptySummary("health", "Last 7 Days", "playful_roast")
	if empty.VibeTag == "" || empty.Headline == "" {
		t.Fatalf("expected non-empty blank slate summary: %+v", empty)
	}

	now := time.Date(2026, 10, 20, 12, 0, 0, 0, time.UTC)
	win, err := analytics.ResolveWindow("week", "", "", "", now)
	if err != nil {
		t.Fatalf("ResolveWindow: %v", err)
	}
	hb := models.HealthBaseline{WeightKg: 70, BMRCalories: 1700, DailyCalorieTarget: 2100}
	resp := analytics.ComputeHealthAnalytics(win, hb, models.HealthAnalyticsFilters{MealType: "all"}, map[string]analytics.DayHealthRow{
		"2026-10-20": {Date: "2026-10-20", CaloriesIn: 2400, CaloriesBurnedBMR: 1700, Steps: 5200, HasLog: true},
	}, nil, nil)

	mock := &mockAnalyticsAI{err: errors.New("timeout")}
	_, err = mock.GeneratePastAnalyticsSummary(context.Background(), ai.PastAnalyticsSummaryInput{Domain: "health"})
	if err == nil || mock.calls != 1 {
		t.Fatalf("expected simulated AI error")
	}

	fb := analytics.BuildHealthFallbackSummary(resp, "gentle_coach")
	if fb.Headline == "" || len(fb.DataHighlights) == 0 || len(fb.ActionableSteps) == 0 {
		t.Fatalf("expected rich fallback summary, got %+v", fb)
	}
}
