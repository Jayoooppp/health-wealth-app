package service

import (
	"testing"
	"time"
)

func TestCalculateStepCalories(t *testing.T) {
	if got := CalculateStepCalories(0, 70); got != 0 {
		t.Fatalf("got %d, want 0", got)
	}
	// 10000 * 70 * 0.0005 = 350
	if got := CalculateStepCalories(10000, 70); got != 350 {
		t.Fatalf("got %d, want 350", got)
	}
	// negative steps clamped to 0
	if got := CalculateStepCalories(-120, 70); got != 0 {
		t.Fatalf("got %d, want 0", got)
	}
}

func TestCalculateWorkoutCalories(t *testing.T) {
	// 30 mins walk at 70kg: 3.5 * 70 * 0.5 = 122.5 -> 123
	if got := CalculateWorkoutCalories("walk", 30, 70); got != 123 {
		t.Fatalf("walk got %d, want 123", got)
	}
	// 60 mins run at 70kg: 9.8 * 70 * 1 = 686
	if got := CalculateWorkoutCalories("run", 60, 70); got != 686 {
		t.Fatalf("run got %d, want 686", got)
	}
	// unknown type uses "other" MET 4.5: 4.5 * 80 * 0.5 = 180
	if got := CalculateWorkoutCalories("zumba", 30, 80); got != 180 {
		t.Fatalf("other got %d, want 180", got)
	}
}

func TestMergeCumulativeSteps(t *testing.T) {
	if got := MergeCumulativeSteps(5000, 3200); got != 5000 {
		t.Fatalf("expected stale sync to preserve 5000, got %d", got)
	}
	if got := MergeCumulativeSteps(5000, 6400); got != 6400 {
		t.Fatalf("expected newer sync 6400, got %d", got)
	}
}

func TestIsPostMealComboEligible(t *testing.T) {
	meal := time.Date(2026, 12, 26, 13, 0, 0, 0, time.UTC)
	if !IsPostMealComboEligible(meal, meal.Add(15*time.Minute)) {
		t.Fatal("15 min after meal should unlock combo")
	}
	if !IsPostMealComboEligible(meal, meal.Add(90*time.Minute)) {
		t.Fatal("90 min after meal should unlock combo")
	}
	if IsPostMealComboEligible(meal, meal.Add(95*time.Minute)) {
		t.Fatal("95 min after meal should NOT unlock combo")
	}
}

func TestIsWithinActiveHours(t *testing.T) {
	morning := time.Date(2026, 12, 26, 9, 30, 0, 0, time.UTC)
	night := time.Date(2026, 12, 26, 23, 15, 0, 0, time.UTC)

	if !IsWithinActiveHours(morning, "08:00", "22:00") {
		t.Fatal("09:30 should be inside 08:00-22:00")
	}
	if IsWithinActiveHours(night, "08:00", "22:00") {
		t.Fatal("23:15 should be outside 08:00-22:00")
	}
}

func TestIsValidExpoPushToken(t *testing.T) {
	if !IsValidExpoPushToken("ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]") {
		t.Fatal("expected valid ExponentPushToken")
	}
	if !IsValidExpoPushToken("ExpoPushToken[abc123def456]") {
		t.Fatal("expected valid ExpoPushToken")
	}
	if IsValidExpoPushToken("fcm-raw-token") {
		t.Fatal("expected invalid token to be rejected")
	}
}
