package analytics

import (
	"math"
	"testing"
	"time"

	"health-wealth/backend/internal/models"
)

func TestResolveWindowAndBucketing(t *testing.T) {
	now := time.Date(2026, 12, 27, 15, 0, 0, 0, time.UTC)

	wWeek, err := ResolveWindow("week", "", "", "", now)
	if err != nil {
		t.Fatalf("week error: %v", err)
	}
	if wWeek.TotalDays != 7 || wWeek.BucketSize != "day" || wWeek.StartDate != "2026-12-21" || wWeek.EndDate != "2026-12-27" {
		t.Fatalf("unexpected week window: %+v", wWeek)
	}

	wQuarter, err := ResolveWindow("quarter", "", "", "", now)
	if err != nil {
		t.Fatalf("quarter error: %v", err)
	}
	if wQuarter.TotalDays != 90 || wQuarter.BucketSize != "week" {
		t.Fatalf("unexpected quarter window: %+v", wQuarter)
	}

	wCustom, err := ResolveWindow("custom", "", "2026-06-01", "2026-12-27", now)
	if err != nil {
		t.Fatalf("custom error: %v", err)
	}
	if wCustom.BucketSize != "month" {
		t.Fatalf("expected monthly bucketing for >120 days, got %q", wCustom.BucketSize)
	}

	if _, err := ResolveWindow("custom", "", "2025-01-01", "2026-12-27", now); err == nil {
		t.Fatal("expected error when custom range exceeds 365 days")
	}
}

func TestComputeDeltaPct(t *testing.T) {
	if got := ComputeDeltaPct(120, 0); got != nil {
		t.Fatalf("expected nil delta when previous is 0, got %v", *got)
	}
	got := ComputeDeltaPct(120, 100)
	if got == nil || math.Abs(*got-20.0) > 0.01 {
		t.Fatalf("expected 20.0, got %v", got)
	}
}

func TestComputeHealthAnalyticsAndFilterHash(t *testing.T) {
	now := time.Date(2026, 12, 27, 15, 0, 0, 0, time.UTC)
	w, _ := ResolveWindow("week", "", "", "", now)
	base := models.HealthBaseline{WeightKg: 70, BMRCalories: 1650, DailyCalorieTarget: 2000}

	cur := map[string]DayHealthRow{
		"2026-12-26": {Date: "2026-12-26", CaloriesIn: 2000, CaloriesBurnedBMR: 1650, CaloriesBurnedAct: 350, Steps: 7000, WorkoutCount: 1, WorkoutMins: 30, PostMealWalkCombos: 1, HasLog: true},
		"2026-12-27": {Date: "2026-12-27", CaloriesIn: 2500, CaloriesBurnedBMR: 1650, CaloriesBurnedAct: 200, Steps: 4000, HasLog: true},
	}
	prev := map[string]DayHealthRow{
		"2026-12-20": {Date: "2026-12-20", CaloriesIn: 3000, Steps: 5000, HasLog: true},
	}

	resp := ComputeHealthAnalytics(w, base, models.HealthAnalyticsFilters{MealType: "all", ActivityFilter: "all", CalorieStatus: "all"}, cur, prev, nil)
	if resp.Meta.LoggedDays != 2 {
		t.Fatalf("got logged_days %d, want 2", resp.Meta.LoggedDays)
	}
	if resp.KPIs.TotalCaloriesIn != 4500 || resp.KPIs.DaysOnTarget != 1 {
		t.Fatalf("unexpected KPIs: %+v", resp.KPIs)
	}
	if resp.KPIs.ActiveStreakDays != 2 || resp.KPIs.BestStreakInPeriod != 2 {
		t.Fatalf("unexpected streak: active=%d best=%d", resp.KPIs.ActiveStreakDays, resp.KPIs.BestStreakInPeriod)
	}
	if len(resp.Series) != 7 || len(resp.WeightTrajectory) != 7 {
		t.Fatalf("expected continuous 7-day series, got %d / %d", len(resp.Series), len(resp.WeightTrajectory))
	}

	// Filter hash changes when tone or filter changes
	h1 := ComputeFilterHash("health", w, map[string]string{"meal_type": "all"}, "gentle_coach")
	h2 := ComputeFilterHash("health", w, map[string]string{"meal_type": "breakfast"}, "gentle_coach")
	h3 := ComputeFilterHash("health", w, map[string]string{"meal_type": "all"}, "playful_roast")
	if h1 == h2 || h1 == h3 {
		t.Fatal("expected distinct filter hashes when filter or tone differs")
	}
}

func TestComputeWealthAnalytics(t *testing.T) {
	now := time.Date(2026, 12, 27, 15, 0, 0, 0, time.UTC)
	w, _ := ResolveWindow("week", "", "", "", now)
	base := models.WealthBaseline{Currency: "INR", DailySafeSpendLimit: 1000}

	cur := map[string]DayWealthRow{
		"2026-12-26": {Date: "2026-12-26", Essential: 400, NotNecessary: 200, Investment: 1000, Income: 5000, HasLog: true},
		"2026-12-27": {Date: "2026-12-27", Essential: 500, NotNecessary: 800, Investment: 0, Income: 0, HasLog: true},
	}
	resp := ComputeWealthAnalytics(w, base, models.WealthAnalyticsFilters{}, cur, nil, nil, 650)
	if resp.KPIs.TotalSpend != 1900 || resp.KPIs.InvestmentTotal != 1000 {
		t.Fatalf("unexpected wealth KPIs: %+v", resp.KPIs)
	}
	if resp.KPIs.DaysUnderSafeLimit != 1 || resp.KPIs.MealLinkedSpendTotal != 650 {
		t.Fatalf("unexpected limit/linked spend: %+v", resp.KPIs)
	}
	if resp.KPIs.SpendDeltaPct != nil {
		t.Fatalf("expected nil delta when prior period empty, got %v", resp.KPIs.SpendDeltaPct)
	}
}
