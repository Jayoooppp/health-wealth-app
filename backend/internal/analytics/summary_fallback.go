package analytics

import (
	"fmt"

	"health-wealth/backend/internal/models"
)

// BuildEmptySummary returns a friendly deterministic empty-period summary
// (zero LLM calls when logged_days == 0).
func BuildEmptySummary(domain, filterLabel, tone string) models.PastAnalyticsAISummary {
	roast := tone == "playful_roast"
	if domain == "health" {
		headline := "Quiet plate for this window"
		exec := fmt.Sprintf("No meal or workout entries matched %s yet.", filterLabel)
		if roast {
			headline = "Ghosting your food log?"
			exec = fmt.Sprintf("Zero entries matched %s. Either you're a ninja faster or you forgot to hit +.", filterLabel)
		}
		return models.PastAnalyticsAISummary{
			VibeTag:          "Blank Slate",
			Headline:         headline,
			ExecutiveSummary: exec,
			DataHighlights:   []models.AnalyticsHighlight{},
			PatternsNoticed:  []string{"No logged days in the selected period and filter combination."},
			ActionableSteps: []string{
				"Reset filters or step back to a week with logged meals.",
				"Tap or hold + on Today to start building your trend line.",
			},
		}
	}

	headline := "No spending recorded here"
	exec := fmt.Sprintf("No expense or income entries matched %s yet.", filterLabel)
	if roast {
		headline = "Zero spending? Suspiciously peaceful."
		exec = fmt.Sprintf("Nothing matched %s. Try widening your filter or enjoy the rare quiet wallet.", filterLabel)
	}
	return models.PastAnalyticsAISummary{
		VibeTag:          "Quiet Ledger",
		Headline:         headline,
		ExecutiveSummary: exec,
		DataHighlights:   []models.AnalyticsHighlight{},
		PatternsNoticed:  []string{"No financial transactions found for this window."},
		ActionableSteps: []string{
			"Reset filters or pick a wider horizon (Month / 3M).",
			"Tap or hold + anytime to log expenses, SIPs, or income.",
		},
	}
}

// BuildHealthFallbackSummary produces a data-backed deterministic summary when
// Gemini times out or is unavailable.
func BuildHealthFallbackSummary(resp models.HealthAnalyticsResponse, tone string) models.PastAnalyticsAISummary {
	k := resp.KPIs
	b := resp.Breakdowns
	roast := tone == "playful_roast"

	trendCal := "neutral"
	if k.AvgDailyCaloriesIn > k.DailyCalorieTarget {
		trendCal = "warning"
	} else if k.DaysOnTarget > 0 {
		trendCal = "positive"
	}

	vibe := "Steady Pace"
	headline := "Your health trend is taking shape"
	if k.AvgDailyCaloriesIn > k.DailyCalorieTarget {
		vibe = "Surplus Drift"
		if roast {
			headline = "Snacks had a strong week"
		} else {
			headline = "A bit above calorie target lately"
		}
	} else if k.PostMealWalkCombos > 0 {
		vibe = "Momentum Mode"
		headline = "Solid balance and post-meal walks"
	}

	exec := fmt.Sprintf(
		"Across %d logged day(s) in %s, you averaged %d kcal/day in against %d kcal/day burned (ratio %.2f) and %d steps/day.",
		resp.Meta.LoggedDays, resp.Meta.FilterLabel, k.AvgDailyCaloriesIn, k.AvgDailyCaloriesBurn, k.AvgIntakeBurnRatio, k.AvgDailySteps,
	)

	highlights := []models.AnalyticsHighlight{
		{
			Label:       "Avg Daily Intake",
			Metric:      fmt.Sprintf("%d kcal", k.AvgDailyCaloriesIn),
			Trend:       trendCal,
			Explanation: fmt.Sprintf("Target is %d kcal/day across this window.", k.DailyCalorieTarget),
		},
		{
			Label:       "Avg Daily Steps",
			Metric:      fmt.Sprintf("%d steps", k.AvgDailySteps),
			Trend:       map[bool]string{true: "positive", false: "neutral"}[k.AvgDailySteps >= 6000],
			Explanation: fmt.Sprintf("%d total steps and %d workouts logged.", k.TotalSteps, k.TotalWorkouts),
		},
		{
			Label:       "Post-Meal Combos",
			Metric:      fmt.Sprintf("%d combos", k.PostMealWalkCombos),
			Trend:       map[bool]string{true: "positive", false: "neutral"}[k.PostMealWalkCombos > 0],
			Explanation: fmt.Sprintf("%d total workout minutes recorded.", k.TotalWorkoutMins),
		},
	}

	patterns := []string{
		fmt.Sprintf("Weekday avg %d kcal vs weekend avg %d kcal.", b.WeekdayVsWeekend.WeekdayAvgCalories, b.WeekdayVsWeekend.WeekendAvgCalories),
		fmt.Sprintf("Best streak in this period: %d consecutive day(s).", k.BestStreakInPeriod),
	}

	return models.PastAnalyticsAISummary{
		VibeTag:          vibe,
		Headline:         headline,
		ExecutiveSummary: exec,
		DataHighlights:   highlights,
		PatternsNoticed:  patterns,
		ActionableSteps: []string{
			"Pair one 10-minute walk with your largest meal each day.",
			fmt.Sprintf("Aim to keep daily intake near %d kcal across the next window.", k.DailyCalorieTarget),
		},
	}
}

// BuildWealthFallbackSummary produces a data-backed deterministic summary when
// Gemini times out or is unavailable.
func BuildWealthFallbackSummary(resp models.WealthAnalyticsResponse, tone string) models.PastAnalyticsAISummary {
	k := resp.KPIs
	cur := resp.Meta.Currency
	if cur == "" {
		cur = "INR"
	}
	roast := tone == "playful_roast"

	vibe := "Composed Pace"
	headline := "Clear view of your spending habits"
	if k.NotNecessaryPct > 40 {
		vibe = "Impulse Creep"
		if roast {
			headline = "Not-necessary spending stole the show"
		} else {
			headline = "Discretionary share is running high"
		}
	} else if k.InvestmentTotal > 0 {
		vibe = "Wealth Builder"
		headline = "Consistent investing in this period"
	}

	exec := fmt.Sprintf(
		"Across %d logged day(s) in %s, total spending was %.0f %s (Essential %.0f%%, Not Necessary %.0f%%) with %.0f %s invested.",
		resp.Meta.LoggedDays, resp.Meta.FilterLabel, k.TotalSpend, cur, k.EssentialPct, k.NotNecessaryPct, k.InvestmentTotal, cur,
	)

	highlights := []models.AnalyticsHighlight{
		{
			Label:       "Total Spend",
			Metric:      fmt.Sprintf("%.0f %s", k.TotalSpend, cur),
			Trend:       map[bool]string{true: "warning", false: "neutral"}[k.AvgDailySpend > k.DailySafeSpendLimit && k.DailySafeSpendLimit > 0],
			Explanation: fmt.Sprintf("Averaged %.0f %s/day against a %.0f %s limit.", k.AvgDailySpend, cur, k.DailySafeSpendLimit, cur),
		},
		{
			Label:       "Invested",
			Metric:      fmt.Sprintf("%.0f %s", k.InvestmentTotal, cur),
			Trend:       map[bool]string{true: "positive", false: "neutral"}[k.InvestmentTotal > 0],
			Explanation: fmt.Sprintf("%.0f%% investment consistency across this window.", k.InvestmentConsistencyPct),
		},
		{
			Label:       "Food-to-Wallet",
			Metric:      fmt.Sprintf("%.0f %s", k.MealLinkedSpendTotal, cur),
			Trend:       "neutral",
			Explanation: "Spending linked directly to logged meals.",
		},
	}

	patterns := []string{
		fmt.Sprintf("Weekday avg spend %.0f %s vs weekend avg %.0f %s.", resp.Breakdowns.WeekdayVsWeekend.WeekdayAvgSpend, cur, resp.Breakdowns.WeekdayVsWeekend.WeekendAvgSpend, cur),
	}
	if resp.Breakdowns.Highlights.TopImpulseCategory != "" {
		patterns = append(patterns, fmt.Sprintf("Top category in this period: %s.", resp.Breakdowns.Highlights.TopImpulseCategory))
	}

	return models.PastAnalyticsAISummary{
		VibeTag:          vibe,
		Headline:         headline,
		ExecutiveSummary: exec,
		DataHighlights:   highlights,
		PatternsNoticed:  patterns,
		ActionableSteps: []string{
			"Review your top discretionary category and set a smaller weekly cap.",
			"Keep routing part of any surplus into investments/SIPs.",
		},
	}
}
