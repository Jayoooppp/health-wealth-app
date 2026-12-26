package service

import (
	"fmt"
	"math"
	"strings"
	"time"

	"health-wealth/backend/internal/models"
)

var validMealTypes = map[string]bool{
	"breakfast": true,
	"lunch":     true,
	"dinner":    true,
	"snack":     true,
}

var validExpenseTypes = map[string]bool{
	"essential":     true,
	"not_necessary": true,
	"investment":    true,
}

var validCategories = map[string]bool{
	"food":          true,
	"groceries":     true,
	"travel":        true,
	"bills":         true,
	"shopping":      true,
	"entertainment": true,
	"health":        true,
	"investment":    true,
	"other":         true,
}

// DailySummaryDelta represents signed increments to apply to daily_summaries.
type DailySummaryDelta struct {
	CaloriesIn        int
	EssentialSpend    float64
	NotNecessarySpend float64
	InvestmentSpend   float64
}

// AddExpense applies a signed amount delta to the bucket matching expenseType.
func (d *DailySummaryDelta) AddExpense(expenseType string, amount float64) {
	rounded := math.Round(amount*100) / 100
	switch expenseType {
	case "essential":
		d.EssentialSpend = math.Round((d.EssentialSpend+rounded)*100) / 100
	case "not_necessary":
		d.NotNecessarySpend = math.Round((d.NotNecessarySpend+rounded)*100) / 100
	case "investment":
		d.InvestmentSpend = math.Round((d.InvestmentSpend+rounded)*100) / 100
	}
}

// ReconcileExpenseDelta computes the exact delta when updating an expense's
// amount and/or expense_type (including switches like essential -> not_necessary).
func ReconcileExpenseDelta(oldType string, oldAmount float64, newType string, newAmount float64) DailySummaryDelta {
	var delta DailySummaryDelta
	delta.AddExpense(oldType, -oldAmount)
	delta.AddExpense(newType, newAmount)
	return delta
}

// SumMealItems deterministically computes total calories from meal items.
func SumMealItems(items []models.MealItem) int {
	total := 0
	for _, item := range items {
		if item.EstimatedCalories > 0 {
			total += item.EstimatedCalories
		}
	}
	return total
}

// NormalizeParsedDraft deterministically normalizes and fills defaults on a
// draft returned by the AI layer.
func NormalizeParsedDraft(draft *models.ParsedLogDraft, defaultCurrency, defaultMealType string) *models.ParsedLogDraft {
	if draft == nil {
		return &models.ParsedLogDraft{Expenses: []models.ExpenseDraft{}}
	}
	if defaultCurrency == "" {
		defaultCurrency = "INR"
	}
	if defaultMealType == "" {
		defaultMealType = "snack"
	}

	if draft.Meal != nil {
		mt := strings.ToLower(strings.TrimSpace(draft.Meal.MealType))
		if !validMealTypes[mt] {
			mt = defaultMealType
		}
		draft.Meal.MealType = mt

		if draft.Meal.Items == nil {
			draft.Meal.Items = []models.MealItem{}
		}
		// Deterministically recompute total calories from items when present.
		if len(draft.Meal.Items) > 0 {
			draft.Meal.TotalCalories = SumMealItems(draft.Meal.Items)
		} else if draft.Meal.TotalCalories < 0 {
			draft.Meal.TotalCalories = 0
		}
		draft.Meal.Confidence = clampConfidence(draft.Meal.Confidence)
	}

	if draft.Expenses == nil {
		draft.Expenses = []models.ExpenseDraft{}
	}
	for i := range draft.Expenses {
		e := &draft.Expenses[i]
		e.Title = strings.TrimSpace(e.Title)
		if e.Amount < 0 {
			e.Amount = 0
		}
		e.Amount = math.Round(e.Amount*100) / 100

		cur := strings.ToUpper(strings.TrimSpace(e.Currency))
		if cur == "" {
			cur = strings.ToUpper(defaultCurrency)
		}
		e.Currency = cur

		et := strings.ToLower(strings.TrimSpace(e.ExpenseType))
		if !validExpenseTypes[et] {
			et = "not_necessary"
		}
		e.ExpenseType = et

		cat := strings.ToLower(strings.TrimSpace(e.Category))
		if !validCategories[cat] {
			cat = "other"
		}
		e.Category = cat
		e.Confidence = clampConfidence(e.Confidence)
	}

	if draft.Workouts == nil {
		draft.Workouts = []models.WorkoutDraft{}
	}
	for i := range draft.Workouts {
		w := &draft.Workouts[i]
		w.WorkoutType = NormalizeWorkoutType(w.WorkoutType)
		if w.DurationMins < 0 {
			w.DurationMins = 0
		}
		if w.CaloriesBurned < 0 {
			w.CaloriesBurned = 0
		}
		if w.Steps < 0 {
			w.Steps = 0
		}
		w.Confidence = clampConfidence(w.Confidence)
	}

	if draft.Incomes == nil {
		draft.Incomes = []models.IncomeDraft{}
	}
	for i := range draft.Incomes {
		inc := &draft.Incomes[i]
		inc.Title = strings.TrimSpace(inc.Title)
		if inc.Amount < 0 {
			inc.Amount = 0
		}
		inc.Amount = math.Round(inc.Amount*100) / 100
		cur := strings.ToUpper(strings.TrimSpace(inc.Currency))
		if cur == "" {
			cur = strings.ToUpper(defaultCurrency)
		}
		inc.Currency = cur
		src := strings.ToLower(strings.TrimSpace(inc.SourceType))
		if !IsValidIncomeSource(src) {
			src = "other"
		}
		inc.SourceType = src
		inc.Confidence = clampConfidence(inc.Confidence)
	}

	return draft
}

// ValidateConfirmPayload checks a user-confirmed payload before DB persistence.
func ValidateConfirmPayload(p *models.ConfirmLogPayload, defaultCurrency string) error {
	if p == nil || (p.Meal == nil && len(p.Expenses) == 0 && len(p.Workouts) == 0 && len(p.Incomes) == 0) {
		return fmt.Errorf("at least one meal, expense, workout, or income is required")
	}

	if p.Meal != nil {
		mt := strings.ToLower(strings.TrimSpace(p.Meal.MealType))
		if !validMealTypes[mt] {
			return fmt.Errorf("invalid meal_type: %q", p.Meal.MealType)
		}
		p.Meal.MealType = mt
		if p.Meal.Items == nil {
			p.Meal.Items = []models.MealItem{}
		}
		for _, item := range p.Meal.Items {
			if item.EstimatedCalories < 0 {
				return fmt.Errorf("estimated_calories cannot be negative")
			}
		}
		if len(p.Meal.Items) > 0 && p.Meal.TotalCalories <= 0 {
			p.Meal.TotalCalories = SumMealItems(p.Meal.Items)
		}
		if p.Meal.TotalCalories < 0 {
			return fmt.Errorf("total_calories cannot be negative")
		}
	}

	for i := range p.Expenses {
		e := &p.Expenses[i]
		e.Title = strings.TrimSpace(e.Title)
		if e.Title == "" {
			return fmt.Errorf("expense title is required")
		}
		if e.Amount < 0 {
			return fmt.Errorf("expense amount cannot be negative")
		}
		e.Amount = math.Round(e.Amount*100) / 100

		cur := strings.ToUpper(strings.TrimSpace(e.Currency))
		if cur == "" {
			if defaultCurrency == "" {
				defaultCurrency = "INR"
			}
			cur = strings.ToUpper(defaultCurrency)
		}
		e.Currency = cur

		et := strings.ToLower(strings.TrimSpace(e.ExpenseType))
		if !validExpenseTypes[et] {
			return fmt.Errorf("invalid expense_type: %q", e.ExpenseType)
		}
		e.ExpenseType = et

		cat := strings.ToLower(strings.TrimSpace(e.Category))
		if !validCategories[cat] {
			cat = "other"
		}
		e.Category = cat
	}

	if p.InputMethod == "" {
		p.InputMethod = "manual"
	}

	return nil
}

// IsValidExpenseType validates an expense_type string.
func IsValidExpenseType(t string) bool {
	return validExpenseTypes[strings.ToLower(strings.TrimSpace(t))]
}

// IsValidMealType validates a meal_type string.
func IsValidMealType(t string) bool {
	return validMealTypes[strings.ToLower(strings.TrimSpace(t))]
}

// IsValidCategory validates a category string.
func IsValidCategory(c string) bool {
	return validCategories[strings.ToLower(strings.TrimSpace(c))]
}

// InferMealType returns a sensible default meal type based on local hour.
func InferMealType(now time.Time) string {
	h := now.Hour()
	switch {
	case h >= 5 && h < 11:
		return "breakfast"
	case h >= 11 && h < 16:
		return "lunch"
	case h >= 18 && h < 23:
		return "dinner"
	default:
		return "snack"
	}
}

func clampConfidence(c float64) float64 {
	if c < 0 {
		return 0
	}
	if c > 1 {
		return 1
	}
	return math.Round(c*100) / 100
}
