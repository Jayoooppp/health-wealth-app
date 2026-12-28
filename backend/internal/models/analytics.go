package models

// --- Phase 5: Multi-Horizon Past Analytics & Filter-Aware AI Summaries ---

type AnalyticsMeta struct {
	Domain          string            `json:"domain"`
	Currency        string            `json:"currency,omitempty"`
	Horizon         string            `json:"horizon"` // "day" | "week" | "month" | "quarter" | "custom"
	StartDate       string            `json:"start_date"`
	EndDate         string            `json:"end_date"`
	BucketSize      string            `json:"bucket_size"` // "day" | "week" | "month"
	FilterLabel     string            `json:"filter_label"`
	ActiveFilters   map[string]string `json:"active_filters"`
	LoggedDays      int               `json:"logged_days"`
	TotalDays       int               `json:"total_days"`
	DataFingerprint string            `json:"data_fingerprint"`
}

// --- Health Past Analytics ---

type HealthAnalyticsFilters struct {
	MealType       string `json:"meal_type"`       // "all" | "breakfast" | "lunch" | "dinner" | "snack"
	ActivityFilter string `json:"activity_filter"` // "all" | "workouts_only" | "post_meal_walks"
	CalorieStatus  string `json:"calorie_status"`  // "all" | "deficit" | "surplus" | "on_target"
}

type HealthAnalyticsKPIs struct {
	TotalCaloriesIn       int      `json:"total_calories_in"`
	AvgDailyCaloriesIn    int      `json:"avg_daily_calories_in"`
	CaloriesInDeltaPct    *float64 `json:"calories_in_delta_pct"`
	TotalCaloriesBurned   int      `json:"total_calories_burned"`
	AvgDailyCaloriesBurn  int      `json:"avg_daily_calories_burned"`
	NetCalorieDelta       int      `json:"net_calorie_delta"`
	AvgIntakeBurnRatio    float64  `json:"avg_intake_burn_ratio"`
	TotalSteps            int      `json:"total_steps"`
	AvgDailySteps         int      `json:"avg_daily_steps"`
	StepsDeltaPct         *float64 `json:"steps_delta_pct"`
	TotalWorkouts         int      `json:"total_workouts"`
	TotalWorkoutMins      int      `json:"total_workout_mins"`
	PostMealWalkCombos    int      `json:"post_meal_walk_combos"`
	DaysOnTarget          int      `json:"days_on_target"`
	ActiveStreakDays      int      `json:"active_streak_days"`
	BestStreakInPeriod    int      `json:"best_streak_in_period"`
	DailyCalorieTarget    int      `json:"daily_calorie_target"`
}

type HealthSeriesPoint struct {
	Label              string  `json:"label"`
	StartDate          string  `json:"start_date"`
	EndDate            string  `json:"end_date"`
	CaloriesIn         int     `json:"calories_in"`
	CaloriesBurnedBMR  int     `json:"calories_burned_bmr"`
	CaloriesBurnedAct  int     `json:"calories_burned_active"`
	TotalBurned        int     `json:"total_burned"`
	Steps              int     `json:"steps"`
	WorkoutMins        int     `json:"workout_mins"`
	IntakeBurnRatio    float64 `json:"intake_burn_ratio"`
	Status             string  `json:"status"` // "deficit" | "surplus" | "on_target" | "empty"
}

type WeightTrajectoryPoint struct {
	Label             string  `json:"label"`
	EstimatedWeightKg float64 `json:"estimated_weight_kg"`
}

type MealTypeBreakdownItem struct {
	MealType      string  `json:"meal_type"`
	TotalCalories int     `json:"total_calories"`
	PctShare      float64 `json:"pct_share"`
	EntryCount    int     `json:"entry_count"`
}

type HealthWeekdayWeekend struct {
	WeekdayAvgCalories int `json:"weekday_avg_calories"`
	WeekendAvgCalories int `json:"weekend_avg_calories"`
	WeekdayAvgSteps    int `json:"weekday_avg_steps"`
	WeekendAvgSteps    int `json:"weekend_avg_steps"`
}

type HealthHighlights struct {
	HighestCalorieDay string `json:"highest_calorie_day"`
	MostActiveDay     string `json:"most_active_day"`
	BestBalanceDay    string `json:"best_balance_day"`
}

type HealthBreakdowns struct {
	ByMealType       []MealTypeBreakdownItem `json:"by_meal_type"`
	WeekdayVsWeekend HealthWeekdayWeekend    `json:"weekday_vs_weekend"`
	Highlights       HealthHighlights        `json:"highlights"`
}

type HealthDayEntries struct {
	Meals    []MealLog    `json:"meals"`
	Workouts []WorkoutLog `json:"workouts"`
}

type HealthAnalyticsResponse struct {
	Meta             AnalyticsMeta           `json:"meta"`
	KPIs             HealthAnalyticsKPIs     `json:"kpis"`
	Series           []HealthSeriesPoint     `json:"series"`
	WeightTrajectory []WeightTrajectoryPoint `json:"weight_trajectory"`
	Breakdowns       HealthBreakdowns        `json:"breakdowns"`
	DayEntries       *HealthDayEntries       `json:"day_entries,omitempty"`
}

// --- Wealth Past Analytics ---

type WealthAnalyticsFilters struct {
	ExpenseType string `json:"expense_type"` // "all" | "essential" | "not_necessary" | "investment"
	Category    string `json:"category"`     // "all" | "food" | "groceries" | ...
}

type WealthAnalyticsKPIs struct {
	TotalSpend               float64  `json:"total_spend"`
	SpendDeltaPct            *float64 `json:"spend_delta_pct"`
	EssentialTotal           float64  `json:"essential_total"`
	EssentialPct             float64  `json:"essential_pct"`
	NotNecessaryTotal        float64  `json:"not_necessary_total"`
	NotNecessaryPct          float64  `json:"not_necessary_pct"`
	NotNecessaryDeltaPct     *float64 `json:"not_necessary_delta_pct"`
	InvestmentTotal          float64  `json:"investment_total"`
	InvestmentPct            float64  `json:"investment_pct"`
	InvestmentDeltaPct       *float64 `json:"investment_delta_pct"`
	IncomeTotal              float64  `json:"income_total"`
	NetCashflow              float64  `json:"net_cashflow"`
	SavingsRatePct           float64  `json:"savings_rate_pct"`
	AvgDailySpend            float64  `json:"avg_daily_spend"`
	DaysUnderSafeLimit       int      `json:"days_under_safe_limit"`
	InvestmentConsistencyPct float64  `json:"investment_consistency_pct"`
	MealLinkedSpendTotal     float64  `json:"meal_linked_spend_total"`
	DailySafeSpendLimit      float64  `json:"daily_safe_spend_limit"`
}

type WealthSeriesPoint struct {
	Label        string  `json:"label"`
	StartDate    string  `json:"start_date"`
	EndDate      string  `json:"end_date"`
	Essential    float64 `json:"essential"`
	NotNecessary float64 `json:"not_necessary"`
	Investment   float64 `json:"investment"`
	Income       float64 `json:"income"`
	TotalSpend   float64 `json:"total_spend"`
}

type CategoryBreakdownItem struct {
	Category    string  `json:"category"`
	TotalAmount float64 `json:"total_amount"`
	PctShare    float64 `json:"pct_share"`
	TxCount     int     `json:"tx_count"`
}

type WealthWeekdayWeekend struct {
	WeekdayAvgSpend   float64 `json:"weekday_avg_spend"`
	WeekendAvgSpend   float64 `json:"weekend_avg_spend"`
	WeekdayImpulseAvg float64 `json:"weekday_impulse_avg"`
	WeekendImpulseAvg float64 `json:"weekend_impulse_avg"`
}

type WealthHighlights struct {
	HighestSpendDay    string `json:"highest_spend_day"`
	LowestSpendDay     string `json:"lowest_spend_day"`
	TopImpulseCategory string `json:"top_impulse_category"`
}

type WealthBreakdowns struct {
	ByCategory       []CategoryBreakdownItem `json:"by_category"`
	WeekdayVsWeekend WealthWeekdayWeekend    `json:"weekday_vs_weekend"`
	Highlights       WealthHighlights        `json:"highlights"`
}

type WealthDayEntries struct {
	Expenses []ExpenseLog `json:"expenses"`
	Incomes  []IncomeLog  `json:"incomes"`
}

type WealthAnalyticsResponse struct {
	Meta       AnalyticsMeta       `json:"meta"`
	KPIs       WealthAnalyticsKPIs `json:"kpis"`
	Series     []WealthSeriesPoint `json:"series"`
	Breakdowns WealthBreakdowns    `json:"breakdowns"`
	DayEntries *WealthDayEntries   `json:"day_entries,omitempty"`
}

// --- Filter-Aware AI Analytics Summary ---

type AnalyticsHighlight struct {
	Label       string `json:"label"`
	Metric      string `json:"metric"`
	Trend       string `json:"trend"` // "positive" | "warning" | "neutral"
	Explanation string `json:"explanation"`
}

type PastAnalyticsAISummary struct {
	VibeTag          string               `json:"vibe_tag"`
	Headline         string               `json:"headline"`
	ExecutiveSummary string               `json:"executive_summary"`
	DataHighlights   []AnalyticsHighlight `json:"data_highlights"`
	PatternsNoticed  []string             `json:"patterns_noticed"`
	ActionableSteps  []string             `json:"actionable_steps"`
}

type AnalyticsSummaryRequest struct {
	Domain       string            `json:"domain"` // "health" | "wealth"
	Horizon      string            `json:"horizon"`
	AnchorDate   string            `json:"anchor_date,omitempty"`
	StartDate    string            `json:"start_date,omitempty"`
	EndDate      string            `json:"end_date,omitempty"`
	Filters      map[string]string `json:"filters,omitempty"`
	ForceRefresh bool              `json:"force_refresh,omitempty"`
}

type AnalyticsSummaryResponse struct {
	Summary         PastAnalyticsAISummary `json:"summary"`
	Cached          bool                   `json:"cached"`
	GeneratedAt     string                 `json:"generated_at"`
	FilterLabel     string                 `json:"filter_label"`
	DataFingerprint string                 `json:"data_fingerprint"`
	Tone            string                 `json:"tone"`
	LoggedDays      int                    `json:"logged_days"`
}
