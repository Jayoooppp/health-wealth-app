package notifications

import "fmt"

// PostMealWalkCopy returns tone-matched title/body for the 12-min post-meal walk reminder.
func PostMealWalkCopy(tone, mealType string) (string, string) {
	if tone == "playful_roast" {
		return "Time to walk off that meal",
			fmt.Sprintf("That %s won't digest itself. Take 10 quick minutes to lock in your Combo Bonus.", mealType)
	}
	return "10-minute post-meal walk",
		fmt.Sprintf("Nice %s! A light 10-minute stroll helps digestion and unlocks your Combo Bonus.", mealType)
}

// HealthRatioNudgeCopy returns a punchy deterministic health ratio notification.
func HealthRatioNudgeCopy(tone string, calIn, target, steps int) (string, string) {
	roast := tone == "playful_roast"
	if calIn > target {
		if roast {
			return "Snack attack detected",
				fmt.Sprintf("%d kcal logged vs %d target with %d steps. A quick walk would earn some goodwill.", calIn, target, steps)
		}
		return "Quick balance check",
			fmt.Sprintf("You're at %d / %d kcal today (%d steps). A short walk will help balance your day.", calIn, target, steps)
	}
	if calIn == 0 {
		if roast {
			return "Running on pure vibes?",
				fmt.Sprintf("Zero meals logged today with a %d kcal budget. Fuel up and tap +.", target)
		}
		return "Time to fuel up",
			fmt.Sprintf("No meals logged yet today (%d kcal target). Log your next bite anytime.", target)
	}
	if steps < 2500 {
		if roast {
			return "Your couch misses you already",
				fmt.Sprintf("%d steps so far with %d kcal in. Take a 10-minute lap to wake up the legs.", steps, calIn)
		}
		return "Midday movement nudge",
			fmt.Sprintf("You're at %d steps and %d kcal today. A quick 10-minute walk is a great boost.", steps, calIn)
	}
	return "Steady pace today",
		fmt.Sprintf("%d / %d kcal logged and %d steps on the board. Keep rolling.", calIn, target, steps)
}

// WealthRatioNudgeCopy returns a punchy deterministic wealth pace notification.
func WealthRatioNudgeCopy(tone string, spend, limit, invested float64, currency string) (string, string) {
	roast := tone == "playful_roast"
	if limit > 0 && spend > limit {
		if roast {
			return "Wallet is sweating",
				fmt.Sprintf("%.0f %s spent vs %.0f %s safe limit today. Maybe pause the checkout button.", spend, currency, limit, currency)
		}
		return "Daily spend check-in",
			fmt.Sprintf("Today sits at %.0f %s against a %.0f %s safe limit. Pausing extras helps your month.", spend, currency, limit, currency)
	}
	if invested > 0 {
		return "Wealth mode active",
			fmt.Sprintf("%.0f %s invested today while keeping spending at %.0f %s. Strong move.", invested, currency, spend, currency)
	}
	if roast {
		return "Wallet check — still safe?",
			fmt.Sprintf("%.0f / %.0f %s spent today. Don't ruin a good streak with late-night treats.", spend, limit, currency)
	}
	return "Smooth wallet pace",
		fmt.Sprintf("%.0f / %.0f %s spent so far today. Right inside your safe zone.", spend, limit, currency)
}

// EODSummaryCopy returns a combined Health + Wealth nightly wrap-up notification.
func EODSummaryCopy(tone string, calIn, target int, spend, limit float64, currency string, steps int) (string, string) {
	healthOK := calIn <= target
	wealthOK := limit <= 0 || spend <= limit
	roast := tone == "playful_roast"

	if healthOK && wealthOK {
		return "Nightly wrap: clean sweep",
			fmt.Sprintf("%d / %d kcal, %d steps, and %.0f / %.0f %s spent. Solid day on both sides.", calIn, target, steps, spend, limit, currency)
	}
	if roast {
		return "Nightly wrap: interesting choices",
			fmt.Sprintf("Final score: %d / %d kcal, %d steps, and %.0f / %.0f %s spent. Fresh slate tomorrow.", calIn, target, steps, spend, limit, currency)
	}
	return "Nightly Health & Wealth wrap",
		fmt.Sprintf("Today closed at %d / %d kcal, %d steps, and %.0f / %.0f %s spent. Tomorrow is a fresh reset.", calIn, target, steps, spend, limit, currency)
}
