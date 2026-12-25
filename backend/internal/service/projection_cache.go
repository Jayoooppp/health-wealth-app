package service

import (
	"fmt"
	"math"

	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/projection"
)

// FallbackHealthCopy returns deterministic copy matching tone whenever status is
// "no_logs_yet" or when the Gemini copy call times out / is unavailable.
func FallbackHealthCopy(stats projection.HealthStats, tone string) models.ProjectionCopy {
	roast := tone == "playful_roast"
	m := stats.Metrics
	p := stats.Projection

	switch p.Status {
	case "no_logs_yet":
		if roast {
			return models.ProjectionCopy{
				Headline:   "Zero calories? Bold strategy.",
				Body:       fmt.Sprintf("Your %d kcal budget is untouched today. Tap or hold + to log your first bite.", m.DailyCalorieTarget),
				BadgeLabel: "Empty Plate",
				Mood:       "chill",
				Tone:       "playful_roast",
			}
		}
		return models.ProjectionCopy{
			Headline:   "Fresh day, blank slate",
			Body:       fmt.Sprintf("You have %d kcal planned today. Log your first meal whenever you are ready.", m.DailyCalorieTarget),
			BadgeLabel: "Ready to Go",
			Mood:       "chill",
			Tone:       "gentle_coach",
		}

	case "heavy_surplus":
		if roast {
			return models.ProjectionCopy{
				Headline:   "The kitchen filed a complaint",
				Body:       fmt.Sprintf("At %d kcal vs your %d target, this pace puts you near %.1f kg in %d days. Time for a brisk reset.", m.CaloriesIn, m.DailyCalorieTarget, p.PlayfulMilestoneWeightKg, p.PlayfulMilestoneDays),
				BadgeLabel: "Snack Attack",
				Mood:       "alert",
				Tone:       "playful_roast",
			}
		}
		return models.ProjectionCopy{
			Headline:   "A bit above today's target",
			Body:       fmt.Sprintf("You're at %d kcal against a %d kcal target. A lighter evening and a short walk will balance the week nicely.", m.CaloriesIn, m.DailyCalorieTarget),
			BadgeLabel: "Easy Reset",
			Mood:       "alert",
			Tone:       "gentle_coach",
		}

	case "slight_surplus":
		if roast {
			return models.ProjectionCopy{
				Headline:   "Living slightly large today",
				Body:       fmt.Sprintf("You're %d kcal over target (%d / %d). Not tragic—just don't make midnight snacks a hobby.", int(math.Abs(float64(m.RemainingCalories))), m.CaloriesIn, m.DailyCalorieTarget),
				BadgeLabel: "Bonus Bites",
				Mood:       "tease",
				Tone:       "playful_roast",
			}
		}
		return models.ProjectionCopy{
			Headline:   "Just a touch over target",
			Body:       fmt.Sprintf("You've logged %d of %d kcal today. Stay mindful for the rest of the day and you'll stay right on track.", m.CaloriesIn, m.DailyCalorieTarget),
			BadgeLabel: "Close Pace",
			Mood:       "tease",
			Tone:       "gentle_coach",
		}

	case "healthy_deficit":
		msg := fmt.Sprintf("You're at %d kcal with %d left today.", m.CaloriesIn, m.RemainingCalories)
		if p.DaysToTargetWeight != nil {
			msg = fmt.Sprintf("At this pace (%d kcal in), you're roughly %d days from %.1f kg.", m.CaloriesIn, *p.DaysToTargetWeight, m.TargetWeightKg)
		}
		if roast {
			return models.ProjectionCopy{
				Headline:   "Look at that discipline",
				Body:       msg + " Don't let it go to your head.",
				BadgeLabel: "Dialed In",
				Mood:       "hype",
				Tone:       "playful_roast",
			}
		}
		return models.ProjectionCopy{
			Headline:   "Right on track for your goal",
			Body:       msg,
			BadgeLabel: "Steady Pace",
			Mood:       "hype",
			Tone:       "gentle_coach",
		}

	case "under_eating":
		return models.ProjectionCopy{
			Headline:   "Plenty of fuel left today",
			Body:       fmt.Sprintf("Only %d of %d kcal logged so far. Make sure to grab a balanced meal when you can.", m.CaloriesIn, m.DailyCalorieTarget),
			BadgeLabel: "Light Start",
			Mood:       "chill",
			Tone:       tone,
		}

	default:
		return models.ProjectionCopy{
			Headline:   "Smooth, balanced energy",
			Body:       fmt.Sprintf("You're at %d / %d kcal today (ratio %.2f). Keeping things steady.", m.CaloriesIn, m.DailyCalorieTarget, m.IntakeToBurnRatio),
			BadgeLabel: "Steady Pace",
			Mood:       "hype",
			Tone:       tone,
		}
	}
}

// FallbackWealthCopy returns deterministic copy matching tone whenever status is
// "no_logs_yet" or when the Gemini copy call times out / is unavailable.
func FallbackWealthCopy(stats projection.WealthStats, tone string) models.ProjectionCopy {
	roast := tone == "playful_roast"
	m := stats.Metrics
	p := stats.Projection
	cur := stats.Currency
	if cur == "" {
		cur = "INR"
	}

	switch p.Status {
	case "no_logs_yet":
		if roast {
			return models.ProjectionCopy{
				Headline:   "Zero spent. Miracles happen.",
				Body:       fmt.Sprintf("Safe limit is %.0f %s today. Keep it locked or tap + when reality strikes.", m.DailySafeSpendLimit, cur),
				BadgeLabel: "Wallet Safe",
				Mood:       "chill",
				Tone:       "playful_roast",
			}
		}
		return models.ProjectionCopy{
			Headline:   "Calm wallet, fresh day",
			Body:       fmt.Sprintf("You have %.0f %s in safe spend room today. Log expenses or investments anytime.", m.DailySafeSpendLimit, cur),
			BadgeLabel: "Fresh Start",
			Mood:       "chill",
			Tone:       "gentle_coach",
		}

	case "in_the_red":
		runwayText := "Your projected spend exceeds monthly income."
		if p.SavingsRunwayMonths != nil {
			runwayText = fmt.Sprintf("At this pace, current savings cover roughly %.1f months of shortfall.", *p.SavingsRunwayMonths)
		}
		if roast {
			return models.ProjectionCopy{
				Headline:   "Your card is sweating",
				Body:       runwayText + " Maybe cool it on the extras this week.",
				BadgeLabel: "Wallet on Fire",
				Mood:       "alert",
				Tone:       "playful_roast",
			}
		}
		return models.ProjectionCopy{
			Headline:   "Heads up on your pace",
			Body:       runwayText + " Trimming non-essentials can turn this month back around.",
			BadgeLabel: "Pace Check",
			Mood:       "alert",
			Tone:       "gentle_coach",
		}

	case "burn_rate_alert":
		if roast {
			return models.ProjectionCopy{
				Headline:   "Speedrunning your budget",
				Body:       fmt.Sprintf("You spent %.0f %s vs a %.0f %s safe limit today. Breathe before the next checkout.", m.TodayTotalSpend, cur, m.DailySafeSpendLimit, cur),
				BadgeLabel: "Wallet on Fire",
				Mood:       "alert",
				Tone:       "playful_roast",
			}
		}
		return models.ProjectionCopy{
			Headline:   "Over today's safe spend",
			Body:       fmt.Sprintf("Today sits at %.0f %s against a %.0f %s limit. A quieter tomorrow keeps your month balanced.", m.TodayTotalSpend, cur, m.DailySafeSpendLimit, cur),
			BadgeLabel: "Over Limit",
			Mood:       "alert",
			Tone:       "gentle_coach",
		}

	case "impulse_warning":
		if roast {
			return models.ProjectionCopy{
				Headline:   "Little treats add up fast",
				Body:       fmt.Sprintf("You're %.0f %s past today's limit (%.0f %s spent). Hide the shopping apps tonight.", math.Abs(m.DailyRemaining), cur, m.TodayTotalSpend, cur),
				BadgeLabel: "Treat Alert",
				Mood:       "tease",
				Tone:       "playful_roast",
			}
		}
		return models.ProjectionCopy{
			Headline:   "Slightly above daily limit",
			Body:       fmt.Sprintf("Spent %.0f %s today (limit %.0f %s). Pausing non-essentials tonight helps.", m.TodayTotalSpend, cur, m.DailySafeSpendLimit, cur),
			BadgeLabel: "Watch Pace",
			Mood:       "tease",
			Tone:       "gentle_coach",
		}

	case "wealth_builder":
		rateLine := fmt.Sprintf("Invested %.0f %s today while staying within your safe limit.", m.TodayInvestment, cur)
		if p.SavingsRatePct != nil {
			rateLine = fmt.Sprintf("Invested %.0f %s today — projected savings rate is %.0f%%.", m.TodayInvestment, cur, *p.SavingsRatePct)
		}
		return models.ProjectionCopy{
			Headline:   "Future you says thanks",
			Body:       rateLine,
			BadgeLabel: "Wealth Mode",
			Mood:       "hype",
			Tone:       tone,
		}

	default:
		rateLine := fmt.Sprintf("Spent %.0f / %.0f %s today with %.0f %s left.", m.TodayTotalSpend, m.DailySafeSpendLimit, cur, m.DailyRemaining, cur)
		if p.SavingsRatePct != nil {
			rateLine += fmt.Sprintf(" Projected savings rate: %.0f%%.", *p.SavingsRatePct)
		}
		return models.ProjectionCopy{
			Headline:   "Wallet is looking composed",
			Body:       rateLine,
			BadgeLabel: "Steady Pace",
			Mood:       "hype",
			Tone:       tone,
		}
	}
}
