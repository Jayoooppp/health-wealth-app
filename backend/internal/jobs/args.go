package jobs

import (
	"time"

	"github.com/riverqueue/river"
)

// PostMealWalkArgs is enqueued 12 minutes after a meal is confirmed.
type PostMealWalkArgs struct {
	UserID   string    `json:"user_id"`
	MealID   string    `json:"meal_id"`
	MealType string    `json:"meal_type"`
	LoggedAt time.Time `json:"logged_at"`
}

func (PostMealWalkArgs) Kind() string { return "post_meal_walk" }

func (PostMealWalkArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{MaxAttempts: 3}
}

// DynamicRatioCheckArgs evaluates live Health or Wealth ratios and sends a nudge.
type DynamicRatioCheckArgs struct {
	UserID    string `json:"user_id"`
	Domain    string `json:"domain"` // "health" | "wealth"
	LocalDate string `json:"local_date"`
	Slot      string `json:"slot"` // e.g. "health_1", "health_2", "wealth_1", "wealth_overlimit_2026-12-26-16"
}

func (DynamicRatioCheckArgs) Kind() string { return "dynamic_ratio_check" }

func (DynamicRatioCheckArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{
		MaxAttempts: 3,
		UniqueOpts: river.UniqueOpts{
			ByArgs: true,
		},
	}
}

// EODSummaryArgs sends the single nightly combined Health & Wealth wrap-up.
type EODSummaryArgs struct {
	UserID    string `json:"user_id"`
	LocalDate string `json:"local_date"`
}

func (EODSummaryArgs) Kind() string { return "eod_summary" }

func (EODSummaryArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{
		MaxAttempts: 3,
		UniqueOpts: river.UniqueOpts{
			ByArgs: true,
		},
	}
}

// DailySchedulerArgs runs periodically every 60 minutes to schedule each user's
// randomized ratio checks and EOD wrap-up in their local timezone.
type DailySchedulerArgs struct{}

func (DailySchedulerArgs) Kind() string { return "daily_notification_scheduler" }

func (DailySchedulerArgs) InsertOpts() river.InsertOpts {
	return river.InsertOpts{MaxAttempts: 2}
}
