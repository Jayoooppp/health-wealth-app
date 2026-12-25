package models

import "time"

type UserProfile struct {
	ID                  string    `json:"id"`
	DisplayName         string    `json:"display_name"`
	OnboardingCompleted bool      `json:"onboarding_completed"`
	NotificationTone    string    `json:"notification_tone"`
	ActiveHoursStart    string    `json:"active_hours_start"`
	ActiveHoursEnd      string    `json:"active_hours_end"`
	EODSummaryTime      string    `json:"eod_summary_time"`
	Timezone            string    `json:"timezone"`
	CreatedAt           time.Time `json:"created_at"`
	UpdatedAt           time.Time `json:"updated_at"`
}

type HealthBaseline struct {
	UserID             string    `json:"user_id"`
	WeightKg           float64   `json:"weight_kg"`
	HeightCm           float64   `json:"height_cm"`
	Age                int       `json:"age"`
	Gender             string    `json:"gender"`
	TargetWeightKg     float64   `json:"target_weight_kg"`
	ActivityLevel      string    `json:"activity_level"`
	BMRCalories        int       `json:"bmr_calories"`
	DailyCalorieTarget int       `json:"daily_calorie_target"`
	BreakfastTime      string    `json:"breakfast_time"`
	LunchTime          string    `json:"lunch_time"`
	DinnerTime         string    `json:"dinner_time"`
	UpdatedAt          time.Time `json:"updated_at"`
}

type WealthBaseline struct {
	UserID                    string    `json:"user_id"`
	Currency                  string    `json:"currency"`
	MonthlyIncome             float64   `json:"monthly_income"`
	MonthlyFixedEssentials    float64   `json:"monthly_fixed_essentials"`
	MonthlySavingsTarget      float64   `json:"monthly_savings_target"`
	MonthlyDiscretionaryLimit float64   `json:"monthly_discretionary_limit"`
	CurrentSavings            float64   `json:"current_savings"`
	DailySafeSpendLimit       float64   `json:"daily_safe_spend_limit"`
	UpdatedAt                 time.Time `json:"updated_at"`
}

type MeResponse struct {
	Profile             UserProfile     `json:"user_profile"`
	HealthBaseline      *HealthBaseline `json:"health_baseline"`
	WealthBaseline      *WealthBaseline `json:"wealth_baseline"`
	OnboardingCompleted bool            `json:"onboarding_completed"`
}

type OnboardingRequest struct {
	// Profile / vibe & schedule
	DisplayName      string `json:"display_name"`
	NotificationTone string `json:"notification_tone"`
	ActiveHoursStart string `json:"active_hours_start"`
	ActiveHoursEnd   string `json:"active_hours_end"`
	EODSummaryTime   string `json:"eod_summary_time"`
	Timezone         string `json:"timezone"`

	// Health baseline
	WeightKg       float64 `json:"weight_kg"`
	HeightCm       float64 `json:"height_cm"`
	Age            int     `json:"age"`
	Gender         string  `json:"gender"`
	TargetWeightKg float64 `json:"target_weight_kg"`
	ActivityLevel  string  `json:"activity_level"`
	BreakfastTime  string  `json:"breakfast_time"`
	LunchTime      string  `json:"lunch_time"`
	DinnerTime     string  `json:"dinner_time"`

	// Wealth baseline
	Currency                  string  `json:"currency"`
	MonthlyIncome             float64 `json:"monthly_income"`
	MonthlyFixedEssentials    float64 `json:"monthly_fixed_essentials"`
	MonthlySavingsTarget      float64 `json:"monthly_savings_target"`
	MonthlyDiscretionaryLimit float64 `json:"monthly_discretionary_limit"`
	CurrentSavings            float64 `json:"current_savings"`
}

type UpdateSettingsRequest struct {
	// Profile / vibe & schedule (optional pointers)
	DisplayName      *string `json:"display_name,omitempty"`
	NotificationTone *string `json:"notification_tone,omitempty"`
	ActiveHoursStart *string `json:"active_hours_start,omitempty"`
	ActiveHoursEnd   *string `json:"active_hours_end,omitempty"`
	EODSummaryTime   *string `json:"eod_summary_time,omitempty"`
	Timezone         *string `json:"timezone,omitempty"`

	// Health baseline (optional pointers)
	WeightKg       *float64 `json:"weight_kg,omitempty"`
	HeightCm       *float64 `json:"height_cm,omitempty"`
	Age            *int     `json:"age,omitempty"`
	Gender         *string  `json:"gender,omitempty"`
	TargetWeightKg *float64 `json:"target_weight_kg,omitempty"`
	ActivityLevel  *string  `json:"activity_level,omitempty"`
	BreakfastTime  *string  `json:"breakfast_time,omitempty"`
	LunchTime      *string  `json:"lunch_time,omitempty"`
	DinnerTime     *string  `json:"dinner_time,omitempty"`

	// Wealth baseline (optional pointers)
	Currency                  *string  `json:"currency,omitempty"`
	MonthlyIncome             *float64 `json:"monthly_income,omitempty"`
	MonthlyFixedEssentials    *float64 `json:"monthly_fixed_essentials,omitempty"`
	MonthlySavingsTarget      *float64 `json:"monthly_savings_target,omitempty"`
	MonthlyDiscretionaryLimit *float64 `json:"monthly_discretionary_limit,omitempty"`
	CurrentSavings            *float64 `json:"current_savings,omitempty"`
}

type ErrorResponse struct {
	Error string `json:"error"`
}
