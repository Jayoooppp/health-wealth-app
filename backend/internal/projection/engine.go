package projection

import (
	"math"
	"strings"
	"time"

	"health-wealth/backend/internal/models"
)

const (
	kcalPerKg          = 7700.0
	minRealisticWeight = 30.0
	maxRealisticWeight = 250.0
)

// DailySummaryRow is the minimal projection input pulled from daily_summaries.
type DailySummaryRow struct {
	Date                string // YYYY-MM-DD
	CaloriesIn          int
	CaloriesBurnedBMR   int
	CaloriesBurnedAct   int
	Steps               int
	EssentialSpend      float64
	NotNecessarySpend   float64
	InvestmentSpend     float64
}

// HealthStats bundles computed metrics & projection for AI copy generation.
type HealthStats struct {
	Date       string
	Metrics    models.HealthMetrics
	Projection models.HealthProjection
	StreakDays int
}

// WealthStats bundles computed metrics & projection for AI copy generation.
type WealthStats struct {
	Date       string
	Currency   string
	Metrics    models.WealthMetrics
	Projection models.WealthProjection
	StreakDays int
}

// CalculateHealth computes deterministic health metrics, weight trajectory,
// next meal slot, and logging streak. Pure Go — zero AI or I/O.
func CalculateHealth(
	baseline models.HealthBaseline,
	todayRow DailySummaryRow,
	recent7Days []DailySummaryRow,
	loggedDates []string,
	nowLocal time.Time,
) (models.HealthMetrics, models.HealthProjection, int, models.NextMealSlot) {
	bmr := todayRow.CaloriesBurnedBMR
	if bmr <= 0 {
		bmr = baseline.BMRCalories
	}
	active := todayRow.CaloriesBurnedAct
	if active < 0 {
		active = 0
	}
	totalBurn := bmr + active
	if totalBurn < 1 {
		totalBurn = 1
	}

	calIn := todayRow.CaloriesIn
	if calIn < 0 {
		calIn = 0
	}

	ratio := round2(float64(calIn) / float64(totalBurn))
	remaining := baseline.DailyCalorieTarget - calIn

	metrics := models.HealthMetrics{
		CaloriesIn:          calIn,
		CaloriesBurnedBMR:   bmr,
		CaloriesBurnedAct:   active,
		TotalCaloriesBurned: totalBurn,
		DailyCalorieTarget:  baseline.DailyCalorieTarget,
		RemainingCalories:   remaining,
		IntakeToBurnRatio:   ratio,
		Steps:               todayRow.Steps,
		WeightKg:            baseline.WeightKg,
		TargetWeightKg:      baseline.TargetWeightKg,
	}

	// Compute rolling average daily delta across logged days in recent7Days
	// when at least 3 days exist; otherwise fall back to today's pace.
	loggedCount := 0
	sumDelta := 0.0
	for _, row := range recent7Days {
		if row.CaloriesIn <= 0 {
			continue
		}
		rowBMR := row.CaloriesBurnedBMR
		if rowBMR <= 0 {
			rowBMR = baseline.BMRCalories
		}
		rowBurn := rowBMR + maxInt(0, row.CaloriesBurnedAct)
		sumDelta += float64(row.CaloriesIn - rowBurn)
		loggedCount++
	}

	daysUsed := 0
	dailyDelta := 0
	if loggedCount >= 3 {
		daysUsed = loggedCount
		dailyDelta = int(math.Round(sumDelta / float64(loggedCount)))
	} else if calIn > 0 {
		daysUsed = 1
		dailyDelta = calIn - totalBurn
	}

	projected30d := clampWeight(round1(baseline.WeightKg + (float64(dailyDelta)*30.0)/kcalPerKg))

	// Playful milestone (16-30 days horizon depending on pace magnitude)
	milestoneDays := 30
	if math.Abs(float64(dailyDelta)) >= 800 {
		milestoneDays = 16
	}
	milestoneWeight := clampWeight(round1(baseline.WeightKg + (float64(dailyDelta)*float64(milestoneDays))/kcalPerKg))

	var daysToTarget *int
	weightDiff := baseline.TargetWeightKg - baseline.WeightKg
	if calIn > 0 && math.Abs(weightDiff) >= 0.2 {
		// Moving toward target:
		// losing weight needs dailyDelta < 0; gaining needs dailyDelta > 0.
		if (weightDiff < 0 && dailyDelta < -50) || (weightDiff > 0 && dailyDelta > 50) {
			kcalNeeded := math.Abs(weightDiff) * kcalPerKg
			d := int(math.Ceil(kcalNeeded / math.Abs(float64(dailyDelta))))
			if d > 0 && d <= 3650 {
				daysToTarget = &d
			}
		}
	}

	status := classifyHealthStatus(calIn, baseline.DailyCalorieTarget, totalBurn, baseline.WeightKg, baseline.TargetWeightKg)

	proj := models.HealthProjection{
		Status:                   status,
		DailyDeltaKcal:           dailyDelta,
		DaysUsedInAvg:            daysUsed,
		ProjectedWeight30dKg:     projected30d,
		DaysToTargetWeight:       daysToTarget,
		PlayfulMilestoneDays:     milestoneDays,
		PlayfulMilestoneWeightKg: milestoneWeight,
	}

	streak := ComputeStreakDays(loggedDates, nowLocal.Format("2006-01-02"))
	nextSlot := ComputeNextMealSlot(baseline, nowLocal)
	return metrics, proj, streak, nextSlot
}

func classifyHealthStatus(calIn, target, totalBurn int, weightKg, targetWeightKg float64) string {
	if calIn == 0 {
		return "no_logs_yet"
	}
	if target <= 0 {
		target = totalBurn
	}
	pctOfTarget := float64(calIn) / float64(target)

	switch {
	case calIn > target+350:
		return "heavy_surplus"
	case calIn > target+50:
		return "slight_surplus"
	case pctOfTarget < 0.45:
		return "under_eating"
	case targetWeightKg < weightKg-0.5 && calIn < totalBurn-150 && calIn <= target+50:
		return "healthy_deficit"
	default:
		return "on_track"
	}
}

// CalculateWealth computes deterministic spending metrics, 3-way splits,
// burn rate, projected monthly net, savings runway / rate, and logging streak.
func CalculateWealth(
	baseline models.WealthBaseline,
	todayRow DailySummaryRow,
	mtdRows []DailySummaryRow,
	loggedDates []string,
	nowLocal time.Time,
) (models.WealthMetrics, models.SpendSplit, models.SpendSplit, models.WealthProjection, int) {
	todayEss := round2(maxFloat(0, todayRow.EssentialSpend))
	todayOpt := round2(maxFloat(0, todayRow.NotNecessarySpend))
	todayInv := round2(maxFloat(0, todayRow.InvestmentSpend))
	todaySpend := round2(todayEss + todayOpt)

	var mtdEss, mtdOpt, mtdInv float64
	for _, r := range mtdRows {
		mtdEss += maxFloat(0, r.EssentialSpend)
		mtdOpt += maxFloat(0, r.NotNecessarySpend)
		mtdInv += maxFloat(0, r.InvestmentSpend)
	}
	mtdEss = round2(mtdEss)
	mtdOpt = round2(mtdOpt)
	mtdInv = round2(mtdInv)
	mtdSpend := round2(mtdEss + mtdOpt)

	limit := baseline.DailySafeSpendLimit
	dailyRemaining := round2(limit - todaySpend)
	dailyRatio := round2(todaySpend / math.Max(limit, 1))

	elapsedDays := nowLocal.Day()
	if elapsedDays < 1 {
		elapsedDays = 1
	}
	daysInMonth := time.Date(nowLocal.Year(), nowLocal.Month()+1, 0, 0, 0, 0, 0, nowLocal.Location()).Day()

	// Variable burn rate based on MTD discretionary + essential spending.
	// Guard against double-counting fixed essentials:
	// fixedBase = max(monthly_fixed_essentials, mtd_essential)
	// projectedVariable = (mtd_not_necessary / elapsedDays) * daysInMonth
	// projected_monthly_spend = fixedBase + projectedVariable
	dailyBurnRate := round2(mtdSpend / float64(elapsedDays))
	fixedBase := math.Max(baseline.MonthlyFixedEssentials, mtdEss)
	projectedVarSpend := (mtdOpt / float64(elapsedDays)) * float64(daysInMonth)
	projectedMonthlySpend := round2(fixedBase + projectedVarSpend)
	projectedMonthlyNet := round2(baseline.MonthlyIncome - projectedMonthlySpend)

	var runwayMonths *float64
	var savingsRatePct *float64

	if projectedMonthlyNet < 0 && baseline.CurrentSavings > 0 {
		rm := round1(baseline.CurrentSavings / math.Abs(projectedMonthlyNet))
		runwayMonths = &rm
	} else if projectedMonthlyNet >= 0 && baseline.MonthlyIncome > 0 {
		sr := round1(((projectedMonthlyNet + mtdInv) / baseline.MonthlyIncome) * 100.0)
		savingsRatePct = &sr
	}

	metrics := models.WealthMetrics{
		TodayEssential:         todayEss,
		TodayNotNecessary:      todayOpt,
		TodayInvestment:        todayInv,
		TodayTotalSpend:        todaySpend,
		DailySafeSpendLimit:    limit,
		DailyRemaining:         dailyRemaining,
		DailySpendRatio:        dailyRatio,
		MTDEssential:           mtdEss,
		MTDNotNecessary:        mtdOpt,
		MTDInvestment:          mtdInv,
		MTDTotalSpend:          mtdSpend,
		MonthlyIncome:          baseline.MonthlyIncome,
		MonthlyFixedEssentials: baseline.MonthlyFixedEssentials,
		MonthlySavingsTarget:   baseline.MonthlySavingsTarget,
		CurrentSavings:         baseline.CurrentSavings,
		ElapsedDaysInMonth:     elapsedDays,
		DaysInMonth:            daysInMonth,
	}

	splitToday := ComputeSpendSplit(todayEss, todayOpt, todayInv)
	splitMTD := ComputeSpendSplit(mtdEss, mtdOpt, mtdInv)

	status := classifyWealthStatus(todaySpend, todayInv, limit, mtdSpend, projectedMonthlyNet)

	proj := models.WealthProjection{
		Status:                status,
		DailyBurnRate:         dailyBurnRate,
		ProjectedMonthlySpend: projectedMonthlySpend,
		ProjectedMonthlyNet:   projectedMonthlyNet,
		SavingsRunwayMonths:   runwayMonths,
		SavingsRatePct:        savingsRatePct,
	}

	streak := ComputeStreakDays(loggedDates, nowLocal.Format("2006-01-02"))
	return metrics, splitToday, splitMTD, proj, streak
}

func classifyWealthStatus(todaySpend, todayInv, limit, mtdSpend, projectedNet float64) string {
	if todaySpend == 0 && todayInv == 0 && mtdSpend == 0 {
		return "no_logs_yet"
	}
	if projectedNet < 0 {
		return "in_the_red"
	}
	if todayInv > 0 && (limit <= 0 || todaySpend <= limit) {
		return "wealth_builder"
	}
	if limit > 0 && todaySpend > limit*1.5 {
		return "burn_rate_alert"
	}
	if limit > 0 && todaySpend > limit {
		return "impulse_warning"
	}
	return "on_track"
}

// ComputeSpendSplit computes exact totals and percentages with zero-division safety.
func ComputeSpendSplit(essential, notNecessary, investment float64) models.SpendSplit {
	ess := round2(maxFloat(0, essential))
	opt := round2(maxFloat(0, notNecessary))
	inv := round2(maxFloat(0, investment))
	total := round2(ess + opt + inv)
	if total <= 0 {
		return models.SpendSplit{}
	}
	return models.SpendSplit{
		Essential:       ess,
		NotNecessary:    opt,
		Investment:      inv,
		Total:           total,
		EssentialPct:    round1((ess / total) * 100.0),
		NotNecessaryPct: round1((opt / total) * 100.0),
		InvestmentPct:   round1((inv / total) * 100.0),
	}
}

// ComputeStreakDays counts consecutive logged dates ending today (or yesterday
// if nothing has been logged yet today). Expects YYYY-MM-DD strings.
func ComputeStreakDays(loggedDates []string, todayStr string) int {
	if len(loggedDates) == 0 {
		return 0
	}
	set := make(map[string]bool, len(loggedDates))
	for _, d := range loggedDates {
		d = strings.TrimSpace(d)
		if d != "" {
			set[d] = true
		}
	}

	today, err := time.Parse("2006-01-02", todayStr)
	if err != nil {
		return 0
	}

	cursor := today
	if !set[todayStr] {
		yesterday := today.AddDate(0, 0, -1)
		if !set[yesterday.Format("2006-01-02")] {
			return 0
		}
		cursor = yesterday
	}

	streak := 0
	for set[cursor.Format("2006-01-02")] {
		streak++
		cursor = cursor.AddDate(0, 0, -1)
	}
	return streak
}

// ComputeNextMealSlot selects the next upcoming meal timing from health_baselines.
func ComputeNextMealSlot(b models.HealthBaseline, nowLocal time.Time) models.NextMealSlot {
	slots := []models.NextMealSlot{
		{MealType: "breakfast", Label: "Breakfast", Time: normalizeHHMM(b.BreakfastTime, "08:30")},
		{MealType: "lunch", Label: "Lunch", Time: normalizeHHMM(b.LunchTime, "13:00")},
		{MealType: "dinner", Label: "Dinner", Time: normalizeHHMM(b.DinnerTime, "20:00")},
	}
	nowMins := nowLocal.Hour()*60 + nowLocal.Minute()

	for _, slot := range slots {
		if t, err := time.Parse("15:04", slot.Time); err == nil {
			if t.Hour()*60+t.Minute() >= nowMins {
				return slot
			}
		}
	}
	// After dinner -> next slot is tomorrow's breakfast.
	return slots[0]
}

func normalizeHHMM(raw, fallback string) string {
	v := strings.TrimSpace(raw)
	if len(v) >= 5 {
		v = v[:5]
	}
	if _, err := time.Parse("15:04", v); err == nil {
		return v
	}
	return fallback
}

func round1(v float64) float64 {
	return math.Round(v*10) / 10
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

func clampWeight(w float64) float64 {
	if w < minRealisticWeight {
		return minRealisticWeight
	}
	if w > maxRealisticWeight {
		return maxRealisticWeight
	}
	return w
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}

func maxFloat(a, b float64) float64 {
	if a > b {
		return a
	}
	return b
}
