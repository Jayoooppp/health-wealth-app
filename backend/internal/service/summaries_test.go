package service

import (
	"math"
	"testing"

	"health-wealth/backend/internal/models"
)

func TestReconcileExpenseDelta(t *testing.T) {
	t.Run("same bucket amount increase", func(t *testing.T) {
		d := ReconcileExpenseDelta("essential", 200, "essential", 350.50)
		if math.Abs(d.EssentialSpend-150.50) > 0.001 {
			t.Fatalf("got essential %.2f, want 150.50", d.EssentialSpend)
		}
		if d.NotNecessarySpend != 0 || d.InvestmentSpend != 0 {
			t.Fatalf("unexpected other bucket changes: %+v", d)
		}
	})

	t.Run("switch type essential to not_necessary", func(t *testing.T) {
		d := ReconcileExpenseDelta("essential", 400, "not_necessary", 450)
		if math.Abs(d.EssentialSpend-(-400)) > 0.001 {
			t.Fatalf("got essential %.2f, want -400.00", d.EssentialSpend)
		}
		if math.Abs(d.NotNecessarySpend-450) > 0.001 {
			t.Fatalf("got not_necessary %.2f, want 450.00", d.NotNecessarySpend)
		}
		if d.InvestmentSpend != 0 {
			t.Fatalf("expected 0 investment delta, got %.2f", d.InvestmentSpend)
		}
	})

	t.Run("switch type not_necessary to investment", func(t *testing.T) {
		d := ReconcileExpenseDelta("not_necessary", 1000, "investment", 1000)
		if d.NotNecessarySpend != -1000 || d.InvestmentSpend != 1000 {
			t.Fatalf("unexpected delta: %+v", d)
		}
	})
}

func TestNormalizeParsedDraft(t *testing.T) {
	raw := &models.ParsedLogDraft{
		Transcript: "Do roti aur paneer khaya 180 ka",
		Meal: &models.MealDraft{
			MealType: "INVALID",
			Items: []models.MealItem{
				{Name: "Roti", Quantity: "2", EstimatedCalories: 220},
				{Name: "Paneer Curry", Quantity: "1 bowl", EstimatedCalories: 310},
			},
			TotalCalories: 999, // should be deterministically recomputed to 530
			Confidence:    1.5, // clamped to 1.0
		},
		Expenses: []models.ExpenseDraft{
			{
				Title:       "  Dinner  ",
				Amount:      180.456,
				Currency:    "",
				ExpenseType: "BOGUS",
				Category:    "unknown_cat",
				Confidence:  -0.2,
			},
		},
	}

	got := NormalizeParsedDraft(raw, "INR", "dinner")

	if got.Meal.MealType != "dinner" {
		t.Fatalf("got meal_type %q, want dinner", got.Meal.MealType)
	}
	if got.Meal.TotalCalories != 530 {
		t.Fatalf("got total_calories %d, want 530", got.Meal.TotalCalories)
	}
	if got.Meal.Confidence != 1.0 {
		t.Fatalf("got meal confidence %.2f, want 1.00", got.Meal.Confidence)
	}
	exp := got.Expenses[0]
	if exp.Title != "Dinner" || exp.Currency != "INR" || exp.Amount != 180.46 {
		t.Fatalf("unexpected normalized expense: %+v", exp)
	}
	if exp.ExpenseType != "not_necessary" || exp.Category != "other" || exp.Confidence != 0 {
		t.Fatalf("unexpected expense fallback fields: %+v", exp)
	}
}

func TestValidateConfirmPayload(t *testing.T) {
	t.Run("empty payload rejected", func(t *testing.T) {
		err := ValidateConfirmPayload(&models.ConfirmLogPayload{}, "INR")
		if err == nil {
			t.Fatal("expected error for empty payload")
		}
	})

	t.Run("valid dual log passes", func(t *testing.T) {
		p := &models.ConfirmLogPayload{
			InputMethod: "voice",
			Meal: &models.MealDraft{
				MealType: "lunch",
				Items: []models.MealItem{
					{Name: "Masala Dosa", Quantity: "2", EstimatedCalories: 600},
				},
			},
			Expenses: []models.ExpenseDraft{
				{
					Title:          "Masala Dosa",
					Amount:         280,
					ExpenseType:    "not_necessary",
					Category:       "food",
					IsLinkedToMeal: true,
				},
			},
		}
		if err := ValidateConfirmPayload(p, "INR"); err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if p.Meal.TotalCalories != 600 {
			t.Fatalf("expected auto-summed 600 kcal, got %d", p.Meal.TotalCalories)
		}
		if p.Expenses[0].Currency != "INR" {
			t.Fatalf("expected default INR currency, got %q", p.Expenses[0].Currency)
		}
	})

	t.Run("negative expense amount rejected", func(t *testing.T) {
		p := &models.ConfirmLogPayload{
			Expenses: []models.ExpenseDraft{
				{Title: "Bad", Amount: -5, ExpenseType: "essential", Category: "other"},
			},
		}
		if err := ValidateConfirmPayload(p, "INR"); err == nil {
			t.Fatal("expected error for negative amount")
		}
	})
}
