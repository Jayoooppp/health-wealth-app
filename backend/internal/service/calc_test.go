package service

import (
	"math"
	"testing"
)

func TestCalculateBMR(t *testing.T) {
	tests := []struct {
		name     string
		weight   float64
		height   float64
		age      int
		gender   string
		want     int
		wantErr  bool
	}{
		{
			name:   "male standard",
			weight: 70,
			height: 175,
			age:    28,
			gender: "male",
			// 700 + 1093.75 - 140 + 5 = 1658.75 -> 1659
			want: 1659,
		},
		{
			name:   "female standard",
			weight: 60,
			height: 165,
			age:    26,
			gender: "female",
			// 600 + 1031.25 - 130 - 161 = 1340.25 -> 1340
			want: 1340,
		},
		{
			name:   "other midpoint",
			weight: 65,
			height: 170,
			age:    30,
			gender: "other",
			// 650 + 1062.5 - 150 - 78 = 1484.5 -> 1485
			want: 1485,
		},
		{
			name:    "invalid gender",
			weight:  70,
			height:  175,
			age:     28,
			gender:  "unknown",
			wantErr: true,
		},
		{
			name:    "invalid age",
			weight:  70,
			height:  175,
			age:     5,
			gender:  "male",
			wantErr: true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := CalculateBMR(tc.weight, tc.height, tc.age, tc.gender)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected error, got nil")
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if got != tc.want {
				t.Fatalf("got %d, want %d", got, tc.want)
			}
		})
	}
}

func TestCalculateDailyCalorieTarget(t *testing.T) {
	tests := []struct {
		name     string
		bmr      int
		activity string
		weight   float64
		target   float64
		want     int
		wantErr  bool
	}{
		{
			name:     "weight loss moderately active",
			bmr:      1659,
			activity: "moderately_active",
			weight:   75,
			target:   68,
			// round(1659*1.55 - 400) = round(2571.45 - 400) = 2171
			want: 2171,
		},
		{
			name:     "maintenance within half kg",
			bmr:      1500,
			activity: "lightly_active",
			weight:   65,
			target:   64.7,
			// round(1500*1.375) = 2063
			want: 2063,
		},
		{
			name:     "weight gain very active",
			bmr:      1700,
			activity: "very_active",
			weight:   62,
			target:   68,
			// round(1700*1.725 + 300) = round(2932.5 + 300) = 3233
			want: 3233,
		},
		{
			name:     "safe floor applied",
			bmr:      1200,
			activity: "sedentary",
			weight:   55,
			target:   48,
			// 1200*1.2 - 400 = 1040 -> clamped to 1200
			want: 1200,
		},
		{
			name:     "invalid activity level",
			bmr:      1600,
			activity: "olympian",
			weight:   70,
			target:   70,
			wantErr:  true,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got, err := CalculateDailyCalorieTarget(tc.bmr, tc.activity, tc.weight, tc.target)
			if tc.wantErr {
				if err == nil {
					t.Fatalf("expected error, got nil")
				}
				return
			}
			if err != nil {
				t.Fatalf("unexpected error: %v", err)
			}
			if got != tc.want {
				t.Fatalf("got %d, want %d", got, tc.want)
			}
		})
	}
}

func TestCalculateDailySafeSpendLimit(t *testing.T) {
	tests := []struct {
		name          string
		income        float64
		essentials    float64
		savingsTarget float64
		discretionary float64
		want          float64
	}{
		{
			name:          "uncapped by discretionary limit",
			income:        100000,
			essentials:    40000,
			savingsTarget: 30000,
			discretionary: 40000,
			// available = 30000 -> /30 = 1000
			want: 1000.00,
		},
		{
			name:          "capped by discretionary limit",
			income:        100000,
			essentials:    40000,
			savingsTarget: 20000,
			discretionary: 15000,
			// available = 40000 capped to 15000 -> /30 = 500
			want: 500.00,
		},
		{
			name:          "zero discretionary limit ignored",
			income:        90000,
			essentials:    30000,
			savingsTarget: 30000,
			discretionary: 0,
			// available = 30000 -> /30 = 1000
			want: 1000.00,
		},
		{
			name:          "deficit clamps to zero",
			income:        50000,
			essentials:    40000,
			savingsTarget: 20000,
			discretionary: 10000,
			want:          0.00,
		},
		{
			name:          "rounds to two decimal places",
			income:        80000,
			essentials:    30000,
			savingsTarget: 20000,
			discretionary: 25000,
			// 25000 / 30 = 833.3333... -> 833.33
			want: 833.33,
		},
	}

	for _, tc := range tests {
		t.Run(tc.name, func(t *testing.T) {
			got := CalculateDailySafeSpendLimit(tc.income, tc.essentials, tc.savingsTarget, tc.discretionary)
			if math.Abs(got-tc.want) > 0.001 {
				t.Fatalf("got %.2f, want %.2f", got, tc.want)
			}
		})
	}
}
