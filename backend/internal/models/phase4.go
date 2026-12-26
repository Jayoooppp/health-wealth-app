package models

import "time"

// --- Phase 4: Activity & Workouts ---

type StepsSyncRequest struct {
	Date   string `json:"date,omitempty"`
	Steps  int    `json:"steps"`
	Source string `json:"source"` // "health_connect" | "healthkit" | "pedometer"
}

type StepsSyncResponse struct {
	Date                string `json:"date"`
	Steps               int    `json:"steps"`
	StepCalories        int    `json:"step_calories"`
	WorkoutCalories     int    `json:"workout_calories"`
	TotalActiveCalories int    `json:"total_active_calories"`
}

type WorkoutLog struct {
	ID             string    `json:"id"`
	UserID         string    `json:"user_id"`
	LoggedAt       time.Time `json:"logged_at"`
	WorkoutType    string    `json:"workout_type"`
	DurationMins   int       `json:"duration_mins"`
	CaloriesBurned int       `json:"calories_burned"`
	IsPostMealWalk bool      `json:"is_post_meal_walk"`
	Steps          int       `json:"steps"`
	CreatedAt      time.Time `json:"created_at"`
}

type CreateWorkoutRequest struct {
	WorkoutType    string     `json:"workout_type"`
	DurationMins   int        `json:"duration_mins"`
	CaloriesBurned int        `json:"calories_burned,omitempty"`
	IsPostMealWalk bool       `json:"is_post_meal_walk"`
	Steps          int        `json:"steps,omitempty"`
	LoggedAt       *time.Time `json:"logged_at,omitempty"`
}

type CreateWorkoutResponse struct {
	Workout                WorkoutLog `json:"workout"`
	ComboUnlocked          bool       `json:"combo_unlocked"`
	PostMealWalkComboCount int        `json:"post_meal_walk_combo_count"`
	TotalActiveCalories    int        `json:"total_active_calories"`
}

type WorkoutsListResponse struct {
	Date                   string       `json:"date"`
	Workouts               []WorkoutLog `json:"workouts"`
	Steps                  int          `json:"steps"`
	StepCalories           int          `json:"step_calories"`
	WorkoutCalories        int          `json:"workout_calories"`
	TotalActiveCalories    int          `json:"total_active_calories"`
	PostMealWalkComboCount int          `json:"post_meal_walk_combo_count"`
}

// --- Phase 4: Wealth Growth (Investments & Income) ---

type IncomeLog struct {
	ID         string    `json:"id"`
	UserID     string    `json:"user_id"`
	LoggedAt   time.Time `json:"logged_at"`
	Title      string    `json:"title"`
	Amount     float64   `json:"amount"`
	Currency   string    `json:"currency"`
	SourceType string    `json:"source_type"` // "salary" | "freelance" | "dividend" | "savings_transfer" | "other"
	CreatedAt  time.Time `json:"created_at"`
}

type CreateInvestmentRequest struct {
	Title    string     `json:"title"`
	Amount   float64    `json:"amount"`
	Category string     `json:"category,omitempty"`
	LoggedAt *time.Time `json:"logged_at,omitempty"`
}

type CreateIncomeRequest struct {
	Title      string     `json:"title"`
	Amount     float64    `json:"amount"`
	SourceType string     `json:"source_type"`
	LoggedAt   *time.Time `json:"logged_at,omitempty"`
}

type WealthGrowthResponse struct {
	Month                string       `json:"month"`
	Currency             string       `json:"currency"`
	MonthlySavingsTarget float64      `json:"monthly_savings_target"`
	MTDInvested          float64      `json:"mtd_invested"`
	MTDIncome            float64      `json:"mtd_income"`
	TargetProgressPct    float64      `json:"target_progress_pct"`
	InvestmentStreakDays int          `json:"investment_streak_days"`
	Investments          []ExpenseLog `json:"investments"`
	Incomes              []IncomeLog  `json:"incomes"`
}

// --- Phase 4: Push Tokens & Dev Trigger ---

type PushTokenRequest struct {
	ExpoPushToken string `json:"expo_push_token"`
	Platform      string `json:"platform"` // "android" | "ios"
}

type DevTriggerNotificationRequest struct {
	Type string `json:"type"` // "post_meal_walk" | "random_health_check" | "random_wealth_check" | "eod_summary"
}
