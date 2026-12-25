package projection

import (
	"math"
	"testing"
	"time"

	"health-wealth/backend/internal/models"
)

func TestCalculateHealth(t *testing.T) {
	base := models.HealthBaseline{
		WeightKg:           70,
		TargetWeightKg:     66,
		BMRCalories:        1650,
		DailyCalorieTarget: 2000,
		BreakfastTime:      "08:30",
		LunchTime:          "13:00",
		DinnerTime:         "20:00",
	}
	now := time.Date(2026, 12, 25, 11, 15, 0, 0, time.UTC)

	t.Run("no logs yet", func(t *testing.T) {
		m, p, streak, next := CalculateHealth(base, DailySummaryRow{Date: "2026-12-25"}, nil, nil, now)
		if p.Status != "no_logs_yet" {
			t.Fatalf("got status %q, want no_logs_yet", p.Status)
		}
		if m.TotalCaloriesBurned != 1650 {
			t.Fatalf("expected seeded BMR 1650, got %d", m.TotalCaloriesBurned)
		}
		if m.IntakeToBurnRatio != 0 || streak != 0 {
			t.Fatalf("unexpected ratio/streak: %.2f / %d", m.IntakeToBurnRatio, streak)
		}
		if next.MealType != "lunch" {
			t.Fatalf("expected next meal lunch, got %q", next.MealType)
		}
	})

	t.Run("healthy deficit with days to target", func(t *testing.T) {
		today := DailySummaryRow{Date: "2026-12-25", CaloriesIn: 1400, CaloriesBurnedBMR: 1650, CaloriesBurnedAct: 250}
		m, p, streak, _ := CalculateHealth(base, today, []DailySummaryRow{today}, []string{"2026-12-25", "2026-12-24"}, now)
		if p.Status != "healthy_deficit" {
			t.Fatalf("got status %q, want healthy_deficit", p.Status)
		}
		if m.RemainingCalories != 600 {
			t.Fatalf("got remaining %d, want 600", m.RemainingCalories)
		}
		if p.DailyDeltaKcal != -500 {
			t.Fatalf("got delta %d, want -500", p.DailyDeltaKcal)
		}
		if p.DaysToTargetWeight == nil || *p.DaysToTargetWeight != 62 {
			t.Fatalf("expected 62 days to target (4*7700/500=61.6 -> 62), got %v", p.DaysToTargetWeight)
		}
		if streak != 2 {
			t.Fatalf("got streak %d, want 2", streak)
		}
	})

	t.Run("heavy surplus rolling average 3 days", func(t *testing.T) {
		recent := []DailySummaryRow{
			{Date: "2026-12-25", CaloriesIn: 2650, CaloriesBurnedBMR: 1650}, // +1000
			{Date: "2026-12-24", CaloriesIn: 2450, CaloriesBurnedBMR: 1650}, // +800
			{Date: "2026-12-23", CaloriesIn: 2550, CaloriesBurnedBMR: 1650}, // +900
		}
		_, p, _, _ := CalculateHealth(base, recent[0], recent, nil, now)
		if p.Status != "heavy_surplus" {
			t.Fatalf("got status %q, want heavy_surplus", p.Status)
		}
		if p.DaysUsedInAvg != 3 || p.DailyDeltaKcal != 900 {
			t.Fatalf("expected 3-day avg delta 900, got days=%d delta=%d", p.DaysUsedInAvg, p.DailyDeltaKcal)
		}
		if p.PlayfulMilestoneDays != 16 {
			t.Fatalf("expected playful milestone 16d for heavy pace, got %d", p.PlayfulMilestoneDays)
		}
		if p.ProjectedWeight30dKg <= base.WeightKg {
			t.Fatalf("expected weight increase, got %.1f", p.ProjectedWeight30dKg)
		}
	})

	t.Run("after dinner rolls next meal to tomorrow breakfast", func(t *testing.T) {
		late := time.Date(2026, 12, 25, 22, 0, 0, 0, time.UTC)
		_, _, _, next := CalculateHealth(base, DailySummaryRow{}, nil, nil, late)
		if next.MealType != "breakfast" {
			t.Fatalf("expected breakfast after dinner, got %q", next.MealType)
		}
	})
}

func TestCalculateWealth(t *testing.T) {
	now := time.Date(2026, 12, 10, 18, 0, 0, 0, time.UTC) // day 10 of 31

	t.Run("no logs yet", func(t *testing.T) {
		base := models.WealthBaseline{
			MonthlyIncome:          100000,
			MonthlyFixedEssentials: 35000,
			CurrentSavings:         200000,
			DailySafeSpendLimit:    1000,
		}
		_, sToday, sMTD, p, streak := CalculateWealth(base, DailySummaryRow{}, nil, nil, now)
		if p.Status != "no_logs_yet" || streak != 0 {
			t.Fatalf("unexpected status/streak: %q / %d", p.Status, streak)
		}
		if sToday.Total != 0 || sMTD.Total != 0 {
			t.Fatalf("expected zero splits")
		}
	})

	t.Run("wealth builder positive savings rate", func(t *testing.T) {
		base := models.WealthBaseline{
			MonthlyIncome:          100000,
			MonthlyFixedEssentials: 30000,
			CurrentSavings:         250000,
			DailySafeSpendLimit:    1000,
		}
		today := DailySummaryRow{Date: "2026-12-10", EssentialSpend: 200, NotNecessarySpend: 300, InvestmentSpend: 5000}
		m, sToday, _, p, _ := CalculateWealth(base, today, []DailySummaryRow{today}, []string{"2026-12-10"}, now)
		if p.Status != "wealth_builder" {
			t.Fatalf("got status %q, want wealth_builder", p.Status)
		}
		if m.TodayTotalSpend != 500 || m.DailyRemaining != 500 {
			t.Fatalf("unexpected today spend/remaining: %.2f / %.2f", m.TodayTotalSpend, m.DailyRemaining)
		}
		if p.SavingsRatePct == nil || *p.SavingsRatePct <= 0 {
			t.Fatalf("expected positive savings rate, got %v", p.SavingsRatePct)
		}
		if math.Abs(sToday.EssentialPct+sToday.NotNecessaryPct+sToday.InvestmentPct-100.0) > 0.2 {
			t.Fatalf("split percentages do not sum to ~100: %+v", sToday)
		}
	})

	t.Run("in the red calculates savings runway", func(t *testing.T) {
		base := models.WealthBaseline{
			MonthlyIncome:          50000,
			MonthlyFixedEssentials: 40000,
			CurrentSavings:         60000,
			DailySafeSpendLimit:    500,
		}
		mtd := []DailySummaryRow{
			{Date: "2026-12-10", NotNecessarySpend: 10000}, // 1000/day -> 31000 projected var -> 71000 total -> -21000 net
		}
		_, _, _, p, _ := CalculateWealth(base, mtd[0], mtd, []string{"2026-12-09"}, now)
		if p.Status != "in_the_red" {
			t.Fatalf("got status %q, want in_the_red", p.Status)
		}
		if p.SavingsRunwayMonths == nil {
			t.Fatal("expected savings runway months when projected net < 0")
		}
		// 60000 / 21000 = 2.857... -> 2.9
		if math.Abs(*p.SavingsRunwayMonths-2.9) > 0.1 {
			t.Fatalf("got runway %.1f, want ~2.9", *p.SavingsRunwayMonths)
		}
	})

	t.Run("zero income and zero savings guards division", func(t *testing.T) {
		base := models.WealthBaseline{
			MonthlyIncome:       0,
			CurrentSavings:      0,
			DailySafeSpendLimit: 0,
		}
		today := DailySummaryRow{Date: "2026-12-10", NotNecessarySpend: 250}
		m, _, _, p, _ := CalculateWealth(base, today, []DailySummaryRow{today}, nil, now)
		if math.IsNaN(m.DailySpendRatio) || math.IsInf(m.DailySpendRatio, 0) {
			t.Fatalf("invalid daily spend ratio: %v", m.DailySpendRatio)
		}
		if p.SavingsRunwayMonths != nil || p.SavingsRatePct != nil {
			t.Fatalf("expected nil runway & savings rate on zero income/savings")
		}
	})
}

func TestComputeStreakDays(t *testing.T) {
	if got := ComputeStreakDays([]string{"2026-12-25", "2026-12-24", "2026-12-23"}, "2026-12-25"); got != 3 {
		t.Fatalf("got %d, want 3", got)
	}
	// Nothing logged today yet, streak continues from yesterday
	if got := ComputeStreakDays([]string{"2026-12-24", "2026-12-23"}, "2026-12-25"); got != 2 {
		t.Fatalf("got %d, want 2", got)
	}
	// Gap breaks streak
	if got := ComputeStreakDays([]string{"2026-12-23", "2026-12-22"}, "2026-12-25"); got != 0 {
		t.Fatalf("got %d, want 0", got)
	}
}
