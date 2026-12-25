package service

import (
	"fmt"
	"math"
)

// CalculateBMR computes Basal Metabolic Rate using the Mifflin-St Jeor equation.
func CalculateBMR(weightKg, heightCm float64, age int, gender string) (int, error) {
	if weightKg <= 0 {
		return 0, fmt.Errorf("weight_kg must be greater than 0")
	}
	if heightCm <= 0 {
		return 0, fmt.Errorf("height_cm must be greater than 0")
	}
	if age < 10 || age > 120 {
		return 0, fmt.Errorf("age must be between 10 and 120")
	}

	base := (10.0 * weightKg) + (6.25 * heightCm) - (5.0 * float64(age))

	var adjustment float64
	switch gender {
	case "male":
		adjustment = 5.0
	case "female":
		adjustment = -161.0
	case "other":
		adjustment = -78.0 // midpoint of male (+5) and female (-161)
	default:
		return 0, fmt.Errorf("invalid gender: %q", gender)
	}

	bmr := int(math.Round(base + adjustment))
	if bmr < 1 {
		bmr = 1
	}
	return bmr, nil
}

// ActivityMultiplier returns the standard TDEE multiplier for an activity level.
func ActivityMultiplier(activityLevel string) (float64, error) {
	switch activityLevel {
	case "sedentary":
		return 1.2, nil
	case "lightly_active":
		return 1.375, nil
	case "moderately_active":
		return 1.55, nil
	case "very_active":
		return 1.725, nil
	default:
		return 0, fmt.Errorf("invalid activity_level: %q", activityLevel)
	}
}

// CalculateDailyCalorieTarget computes a deterministic daily calorie target
// from BMR, activity level, and weight goal (target_weight_kg vs weight_kg).
func CalculateDailyCalorieTarget(bmr int, activityLevel string, weightKg, targetWeightKg float64) (int, error) {
	if bmr <= 0 {
		return 0, fmt.Errorf("bmr must be greater than 0")
	}
	if weightKg <= 0 || targetWeightKg <= 0 {
		return 0, fmt.Errorf("weights must be greater than 0")
	}

	mult, err := ActivityMultiplier(activityLevel)
	if err != nil {
		return 0, err
	}

	tdee := float64(bmr) * mult

	// Apply a modest, sustainable deficit/surplus based on goal direction.
	target := tdee
	if targetWeightKg < weightKg-0.5 {
		target = tdee - 400.0
	} else if targetWeightKg > weightKg+0.5 {
		target = tdee + 300.0
	}

	rounded := int(math.Round(target))

	// Enforce a safe minimum floor when BMR itself permits it.
	if bmr >= 1200 && rounded < 1200 {
		rounded = 1200
	} else if rounded < 1 {
		rounded = 1
	}

	return rounded, nil
}

// CalculateDailySafeSpendLimit computes the daily safe discretionary spend limit:
//   (monthly_income - monthly_fixed_essentials - monthly_savings_target)
// capped by monthly_discretionary_limit (when > 0), then divided by 30.
func CalculateDailySafeSpendLimit(
	monthlyIncome,
	monthlyFixedEssentials,
	monthlySavingsTarget,
	monthlyDiscretionaryLimit float64,
) float64 {
	available := monthlyIncome - monthlyFixedEssentials - monthlySavingsTarget
	if available < 0 {
		available = 0
	}
	if monthlyDiscretionaryLimit > 0 && monthlyDiscretionaryLimit < available {
		available = monthlyDiscretionaryLimit
	}
	daily := available / 30.0
	return math.Round(daily*100.0) / 100.0
}
