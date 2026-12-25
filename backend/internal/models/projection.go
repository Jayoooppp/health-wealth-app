package models

// ProjectionCopy is the structured copy stored in daily_summaries.*_projection_meta.
type ProjectionCopy struct {
	Headline   string `json:"headline"`
	Body       string `json:"body"`
	BadgeLabel string `json:"badge_label"`
	Mood       string `json:"mood"` // "hype" | "chill" | "tease" | "alert"
	Tone       string `json:"tone"` // "gentle_coach" | "playful_roast"
}

type NextMealSlot struct {
	MealType string `json:"meal_type"`
	Label    string `json:"label"`
	Time     string `json:"time"` // HH:MM
}

type SpendSplit struct {
	Essential       float64 `json:"essential"`
	NotNecessary    float64 `json:"not_necessary"`
	Investment      float64 `json:"investment"`
	Total           float64 `json:"total"`
	EssentialPct    float64 `json:"essential_pct"`
	NotNecessaryPct float64 `json:"not_necessary_pct"`
	InvestmentPct   float64 `json:"investment_pct"`
}

type HealthMetrics struct {
	CaloriesIn          int     `json:"calories_in"`
	CaloriesBurnedBMR   int     `json:"calories_burned_bmr"`
	CaloriesBurnedAct   int     `json:"calories_burned_active"`
	TotalCaloriesBurned int     `json:"total_calories_burned"`
	DailyCalorieTarget  int     `json:"daily_calorie_target"`
	RemainingCalories   int     `json:"remaining_calories"`
	IntakeToBurnRatio   float64 `json:"intake_to_burn_ratio"`
	Steps               int     `json:"steps"`
	WeightKg            float64 `json:"weight_kg"`
	TargetWeightKg      float64 `json:"target_weight_kg"`
}

type HealthProjection struct {
	Status                   string   `json:"status"`
	DailyDeltaKcal           int      `json:"daily_delta_kcal"`
	DaysUsedInAvg            int      `json:"days_used_in_avg"`
	ProjectedWeight30dKg     float64  `json:"projected_weight_30d_kg"`
	DaysToTargetWeight       *int     `json:"days_to_target_weight,omitempty"`
	PlayfulMilestoneDays     int      `json:"playful_milestone_days"`
	PlayfulMilestoneWeightKg float64  `json:"playful_milestone_weight_kg"`
}

type HealthDashboardResponse struct {
	Date         string           `json:"date"`
	Tone         string           `json:"tone"`
	Metrics      HealthMetrics    `json:"metrics"`
	Projection   HealthProjection `json:"projection"`
	Copy         ProjectionCopy   `json:"copy"`
	StreakDays   int              `json:"streak_days"`
	NextMealSlot NextMealSlot     `json:"next_meal_slot"`
	RecentMeals  []MealLog        `json:"recent_meals"`
}

type WealthMetrics struct {
	TodayEssential          float64 `json:"today_essential"`
	TodayNotNecessary       float64 `json:"today_not_necessary"`
	TodayInvestment         float64 `json:"today_investment"`
	TodayTotalSpend         float64 `json:"today_total_spend"` // essential + not_necessary
	DailySafeSpendLimit     float64 `json:"daily_safe_spend_limit"`
	DailyRemaining          float64 `json:"daily_remaining"`
	DailySpendRatio         float64 `json:"daily_spend_ratio"`
	MTDEssential            float64 `json:"mtd_essential"`
	MTDNotNecessary         float64 `json:"mtd_not_necessary"`
	MTDInvestment           float64 `json:"mtd_investment"`
	MTDTotalSpend           float64 `json:"mtd_total_spend"`
	MonthlyIncome           float64 `json:"monthly_income"`
	MonthlyFixedEssentials  float64 `json:"monthly_fixed_essentials"`
	MonthlySavingsTarget    float64 `json:"monthly_savings_target"`
	CurrentSavings          float64 `json:"current_savings"`
	ElapsedDaysInMonth      int     `json:"elapsed_days_in_month"`
	DaysInMonth             int     `json:"days_in_month"`
}

type WealthProjection struct {
	Status                string   `json:"status"`
	DailyBurnRate         float64  `json:"daily_burn_rate"`
	ProjectedMonthlySpend float64  `json:"projected_monthly_spend"`
	ProjectedMonthlyNet   float64  `json:"projected_monthly_net"`
	SavingsRunwayMonths   *float64 `json:"savings_runway_months,omitempty"`
	SavingsRatePct        *float64 `json:"savings_rate_pct,omitempty"`
}

type WealthDashboardResponse struct {
	Date           string           `json:"date"`
	Tone           string           `json:"tone"`
	Currency       string           `json:"currency"`
	Metrics        WealthMetrics    `json:"metrics"`
	SplitToday     SpendSplit       `json:"split_today"`
	SplitMTD       SpendSplit       `json:"split_mtd"`
	Projection     WealthProjection `json:"projection"`
	Copy           ProjectionCopy   `json:"copy"`
	StreakDays     int              `json:"streak_days"`
	RecentExpenses []ExpenseLog     `json:"recent_expenses"`
}
