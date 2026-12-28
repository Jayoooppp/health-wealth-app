package analytics

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
	"sort"
	"strings"
	"time"

	"health-wealth/backend/internal/models"
)

const kcalPerKg = 7700.0

// DateWindow holds resolved inclusive YYYY-MM-DD bounds plus the equal-length
// immediately preceding window for period-over-period comparisons.
type DateWindow struct {
	Horizon     string
	StartDate   string
	EndDate     string
	PrevStart   string
	PrevEnd     string
	TotalDays   int
	BucketSize  string // "day" | "week" | "month"
	PeriodLabel string
}

// DayHealthRow is one calendar day's aggregated health metrics (YYYY-MM-DD).
type DayHealthRow struct {
	Date               string
	CaloriesIn         int
	CaloriesBurnedBMR  int
	CaloriesBurnedAct  int
	Steps              int
	WorkoutCount       int
	WorkoutMins        int
	PostMealWalkCombos int
	HasLog             bool
}

// DayWealthRow is one calendar day's aggregated wealth metrics (YYYY-MM-DD).
type DayWealthRow struct {
	Date         string
	Essential    float64
	NotNecessary float64
	Investment   float64
	Income       float64
	HasLog       bool
}

// ResolveWindow parses horizon/anchor_date/start_date/end_date into a clean
// DateWindow with automatic bucket downsampling.
func ResolveWindow(horizon, anchorDate, startDate, endDate string, nowLocal time.Time) (DateWindow, error) {
	h := strings.ToLower(strings.TrimSpace(horizon))
	if h == "" {
		h = "week"
	}

	today := time.Date(nowLocal.Year(), nowLocal.Month(), nowLocal.Day(), 0, 0, 0, 0, nowLocal.Location())
	anchor := today
	if strings.TrimSpace(anchorDate) != "" {
		parsed, err := time.ParseInLocation("2006-01-02", strings.TrimSpace(anchorDate), nowLocal.Location())
		if err != nil {
			return DateWindow{}, fmt.Errorf("invalid anchor_date (expected YYYY-MM-DD)")
		}
		anchor = parsed
		if anchor.After(today) {
			anchor = today
		}
	}

	var start, end time.Time
	switch h {
	case "day":
		start = anchor
		end = anchor
	case "week":
		end = anchor
		start = end.AddDate(0, 0, -6)
	case "month":
		end = anchor
		start = end.AddDate(0, 0, -29)
	case "quarter":
		end = anchor
		start = end.AddDate(0, 0, -89)
	case "custom":
		if strings.TrimSpace(startDate) == "" || strings.TrimSpace(endDate) == "" {
			return DateWindow{}, fmt.Errorf("start_date and end_date are required for custom horizon")
		}
		var err error
		start, err = time.ParseInLocation("2006-01-02", strings.TrimSpace(startDate), nowLocal.Location())
		if err != nil {
			return DateWindow{}, fmt.Errorf("invalid start_date (expected YYYY-MM-DD)")
		}
		end, err = time.ParseInLocation("2006-01-02", strings.TrimSpace(endDate), nowLocal.Location())
		if err != nil {
			return DateWindow{}, fmt.Errorf("invalid end_date (expected YYYY-MM-DD)")
		}
		if end.Before(start) {
			return DateWindow{}, fmt.Errorf("end_date must be on or after start_date")
		}
		if int(end.Sub(start).Hours()/24)+1 > 365 {
			return DateWindow{}, fmt.Errorf("custom range cannot exceed 365 days")
		}
	default:
		return DateWindow{}, fmt.Errorf("invalid horizon %q (expected day, week, month, quarter, or custom)", horizon)
	}

	totalDays := int(end.Sub(start).Hours()/24) + 1
	prevEnd := start.AddDate(0, 0, -1)
	prevStart := prevEnd.AddDate(0, 0, -(totalDays - 1))

	bucketSize := "day"
	if h != "day" {
		switch {
		case totalDays <= 31:
			bucketSize = "day"
		case totalDays <= 120:
			bucketSize = "week"
		default:
			bucketSize = "month"
		}
	}

	var periodLabel string
	switch h {
	case "day":
		periodLabel = end.Format("Jan 2, 2006")
	case "week":
		periodLabel = "Last 7 Days"
	case "month":
		periodLabel = "Last 30 Days"
	case "quarter":
		periodLabel = "Last 90 Days"
	default:
		periodLabel = fmt.Sprintf("%s – %s", start.Format("Jan 2"), end.Format("Jan 2"))
	}

	return DateWindow{
		Horizon:     h,
		StartDate:   start.Format("2006-01-02"),
		EndDate:     end.Format("2006-01-02"),
		PrevStart:   prevStart.Format("2006-01-02"),
		PrevEnd:     prevEnd.Format("2006-01-02"),
		TotalDays:   totalDays,
		BucketSize:  bucketSize,
		PeriodLabel: periodLabel,
	}, nil
}

// ComputeDeltaPct computes ((current - previous) / previous) * 100 rounded to 1 decimal.
// Returns nil when previous <= 0 so callers never see NaN or Inf.
func ComputeDeltaPct(current, previous float64) *float64 {
	if previous <= 0 {
		return nil
	}
	v := round1(((current - previous) / previous) * 100.0)
	return &v
}

// ComputeFilterHash produces a deterministic SHA-256 over canonical window,
// filters, and notification tone.
func ComputeFilterHash(domain string, w DateWindow, filters map[string]string, tone string) string {
	keys := make([]string, 0, len(filters))
	for k := range filters {
		keys = append(keys, k)
	}
	sort.Strings(keys)

	parts := []string{
		"domain=" + domain,
		"horizon=" + w.Horizon,
		"start=" + w.StartDate,
		"end=" + w.EndDate,
		"tone=" + tone,
	}
	for _, k := range keys {
		parts = append(parts, k+"="+strings.TrimSpace(filters[k]))
	}
	sum := sha256.Sum256([]byte(strings.Join(parts, "|")))
	return hex.EncodeToString(sum[:])
}

// ComputeFingerprint produces a SHA-256 over any deterministic analytics payload.
func ComputeFingerprint(v any) string {
	b, _ := json.Marshal(v)
	sum := sha256.Sum256(b)
	return hex.EncodeToString(sum[:])
}

// BuildHealthFilterLabel produces a human-readable subtitle for the active filter set.
func BuildHealthFilterLabel(w DateWindow, f models.HealthAnalyticsFilters) string {
	parts := []string{w.PeriodLabel}
	if f.MealType != "" && f.MealType != "all" {
		parts = append(parts, titleWord(f.MealType)+" Only")
	}
	if f.ActivityFilter == "workouts_only" {
		parts = append(parts, "Workouts Only")
	} else if f.ActivityFilter == "post_meal_walks" {
		parts = append(parts, "Post-Meal Walks")
	}
	if f.CalorieStatus != "" && f.CalorieStatus != "all" {
		parts = append(parts, strings.ReplaceAll(titleWord(f.CalorieStatus), "_", " "))
	}
	return strings.Join(parts, " • ")
}

// BuildWealthFilterLabel produces a human-readable subtitle for the active filter set.
func BuildWealthFilterLabel(w DateWindow, f models.WealthAnalyticsFilters) string {
	parts := []string{w.PeriodLabel}
	if f.ExpenseType != "" && f.ExpenseType != "all" {
		label := strings.ReplaceAll(titleWord(f.ExpenseType), "_", " ")
		parts = append(parts, label+" Only")
	}
	if f.Category != "" && f.Category != "all" {
		parts = append(parts, titleWord(f.Category))
	}
	return strings.Join(parts, " • ")
}

// ComputeHealthAnalytics deterministically aggregates KPIs, downsampled series,
// weight trajectory, and breakdowns across the resolved DateWindow.
func ComputeHealthAnalytics(
	w DateWindow,
	baseline models.HealthBaseline,
	filters models.HealthAnalyticsFilters,
	curMap map[string]DayHealthRow,
	prevMap map[string]DayHealthRow,
	byMealType []models.MealTypeBreakdownItem,
) models.HealthAnalyticsResponse {
	startT, _ := time.Parse("2006-01-02", w.StartDate)
	days := make([]DayHealthRow, 0, w.TotalDays)

	var totalCalIn, totalBurn, totalSteps, totalWorkouts, totalWorkoutMins, totalCombos int
	var loggedDays, daysOnTarget int
	var bestStreak, curStreak int
	var wdCalSum, wdStepsSum, wdCount int
	var weCalSum, weStepsSum, weCount int

	highestCalVal := -1
	highestCalDay := ""
	mostActiveVal := -1
	mostActiveDay := ""
	bestBalDiff := math.MaxFloat64
	bestBalDay := ""

	for i := 0; i < w.TotalDays; i++ {
		d := startT.AddDate(0, 0, i)
		ds := d.Format("2006-01-02")
		row := curMap[ds]
		row.Date = ds
		if row.CaloriesBurnedBMR <= 0 {
			row.CaloriesBurnedBMR = baseline.BMRCalories
		}
		dayBurn := row.CaloriesBurnedBMR + row.CaloriesBurnedAct
		status := classifyDayCalorieStatus(row.CaloriesIn, baseline.DailyCalorieTarget, dayBurn, row.HasLog)

		// Apply calorie_status filter cleanly to included day stats.
		matchesStatus := filters.CalorieStatus == "" || filters.CalorieStatus == "all" || status == filters.CalorieStatus
		if !matchesStatus && row.HasLog {
			row = DayHealthRow{
				Date:              ds,
				CaloriesBurnedBMR: baseline.BMRCalories,
			}
			dayBurn = row.CaloriesBurnedBMR
			status = "empty"
		}

		days = append(days, row)
		if row.HasLog && matchesStatus {
			loggedDays++
			curStreak++
			if curStreak > bestStreak {
				bestStreak = curStreak
			}
			totalCalIn += row.CaloriesIn
			totalBurn += dayBurn
			totalSteps += row.Steps
			totalWorkouts += row.WorkoutCount
			totalWorkoutMins += row.WorkoutMins
			totalCombos += row.PostMealWalkCombos

			if status == "on_target" {
				daysOnTarget++
			}
			if row.CaloriesIn > highestCalVal {
				highestCalVal = row.CaloriesIn
				highestCalDay = d.Format("Jan 2")
			}
			if row.Steps > mostActiveVal {
				mostActiveVal = row.Steps
				mostActiveDay = d.Format("Jan 2")
			}
			diff := math.Abs(float64(row.CaloriesIn - baseline.DailyCalorieTarget))
			if diff < bestBalDiff && row.CaloriesIn > 0 {
				bestBalDiff = diff
				bestBalDay = d.Format("Jan 2")
			}
			if d.Weekday() == time.Saturday || d.Weekday() == time.Sunday {
				weCalSum += row.CaloriesIn
				weStepsSum += row.Steps
				weCount++
			} else {
				wdCalSum += row.CaloriesIn
				wdStepsSum += row.Steps
				wdCount++
			}
		} else {
			curStreak = 0
		}
	}

	// Trailing active streak ending at window end (or day before).
	activeStreak := 0
	for i := len(days) - 1; i >= 0; i-- {
		if days[i].HasLog {
			activeStreak++
		} else if i == len(days)-1 {
			continue
		} else {
			break
		}
	}

	// Previous period totals for deltas.
	var prevCalIn, prevSteps int
	for _, r := range prevMap {
		if r.HasLog {
			prevCalIn += r.CaloriesIn
			prevSteps += r.Steps
		}
	}

	denom := maxInt(1, loggedDays)
	avgCalIn := int(math.Round(float64(totalCalIn) / float64(denom)))
	avgBurn := int(math.Round(float64(totalBurn) / float64(denom)))
	avgSteps := int(math.Round(float64(totalSteps) / float64(denom)))
	if loggedDays == 0 {
		avgCalIn = 0
		avgBurn = 0
		avgSteps = 0
	}

	avgRatio := 0.0
	if totalBurn > 0 {
		avgRatio = round2(float64(totalCalIn) / float64(totalBurn))
	}

	series := bucketHealthSeries(days, w.BucketSize, baseline.DailyCalorieTarget)
	traj := buildWeightTrajectory(series, baseline.WeightKg)

	if byMealType == nil {
		byMealType = []models.MealTypeBreakdownItem{}
	}

	activeFilters := map[string]string{
		"meal_type":       defaultAll(filters.MealType),
		"activity_filter": defaultAll(filters.ActivityFilter),
		"calorie_status":  defaultAll(filters.CalorieStatus),
	}

	resp := models.HealthAnalyticsResponse{
		Meta: models.AnalyticsMeta{
			Domain:        "health",
			Horizon:       w.Horizon,
			StartDate:     w.StartDate,
			EndDate:       w.EndDate,
			BucketSize:    w.BucketSize,
			FilterLabel:   BuildHealthFilterLabel(w, filters),
			ActiveFilters: activeFilters,
			LoggedDays:    loggedDays,
			TotalDays:     w.TotalDays,
		},
		KPIs: models.HealthAnalyticsKPIs{
			TotalCaloriesIn:      totalCalIn,
			AvgDailyCaloriesIn:   avgCalIn,
			CaloriesInDeltaPct:   ComputeDeltaPct(float64(totalCalIn), float64(prevCalIn)),
			TotalCaloriesBurned:  totalBurn,
			AvgDailyCaloriesBurn: avgBurn,
			NetCalorieDelta:      totalCalIn - totalBurn,
			AvgIntakeBurnRatio:   avgRatio,
			TotalSteps:           totalSteps,
			AvgDailySteps:        avgSteps,
			StepsDeltaPct:        ComputeDeltaPct(float64(totalSteps), float64(prevSteps)),
			TotalWorkouts:        totalWorkouts,
			TotalWorkoutMins:     totalWorkoutMins,
			PostMealWalkCombos:   totalCombos,
			DaysOnTarget:         daysOnTarget,
			ActiveStreakDays:     activeStreak,
			BestStreakInPeriod:   bestStreak,
			DailyCalorieTarget:   baseline.DailyCalorieTarget,
		},
		Series:           series,
		WeightTrajectory: traj,
		Breakdowns: models.HealthBreakdowns{
			ByMealType: byMealType,
			WeekdayVsWeekend: models.HealthWeekdayWeekend{
				WeekdayAvgCalories: safeIntAvg(wdCalSum, wdCount),
				WeekendAvgCalories: safeIntAvg(weCalSum, weCount),
				WeekdayAvgSteps:    safeIntAvg(wdStepsSum, wdCount),
				WeekendAvgSteps:    safeIntAvg(weStepsSum, weCount),
			},
			Highlights: models.HealthHighlights{
				HighestCalorieDay: highestCalDay,
				MostActiveDay:     mostActiveDay,
				BestBalanceDay:    bestBalDay,
			},
		},
	}
	resp.Meta.DataFingerprint = ComputeFingerprint(struct {
		KPIs       models.HealthAnalyticsKPIs
		Breakdowns models.HealthBreakdowns
		LoggedDays int
	}{resp.KPIs, resp.Breakdowns, loggedDays})
	return resp
}

// ComputeWealthAnalytics deterministically aggregates KPIs, downsampled series,
// category rankings, and weekday/weekend patterns across the DateWindow.
func ComputeWealthAnalytics(
	w DateWindow,
	baseline models.WealthBaseline,
	filters models.WealthAnalyticsFilters,
	curMap map[string]DayWealthRow,
	prevMap map[string]DayWealthRow,
	byCategory []models.CategoryBreakdownItem,
	mealLinkedSpend float64,
) models.WealthAnalyticsResponse {
	startT, _ := time.Parse("2006-01-02", w.StartDate)
	days := make([]DayWealthRow, 0, w.TotalDays)

	var essTotal, optTotal, invTotal, incTotal float64
	var loggedDays, daysUnderLimit, daysInvested int
	var wdSpendSum, wdImpSum float64
	var weSpendSum, weImpSum float64
	var wdCount, weCount int

	highestVal := -1.0
	highestDay := ""
	lowestVal := math.MaxFloat64
	lowestDay := ""

	for i := 0; i < w.TotalDays; i++ {
		d := startT.AddDate(0, 0, i)
		ds := d.Format("2006-01-02")
		row := curMap[ds]
		row.Date = ds

		daySpend := row.Essential + row.NotNecessary
		days = append(days, row)

		if row.HasLog {
			loggedDays++
			essTotal += row.Essential
			optTotal += row.NotNecessary
			invTotal += row.Investment
			incTotal += row.Income
			if row.Investment > 0 {
				daysInvested++
			}
			if baseline.DailySafeSpendLimit <= 0 || daySpend <= baseline.DailySafeSpendLimit {
				daysUnderLimit++
			}
			if daySpend > highestVal {
				highestVal = daySpend
				highestDay = d.Format("Jan 2")
			}
			if daySpend < lowestVal {
				lowestVal = daySpend
				lowestDay = d.Format("Jan 2")
			}
			if d.Weekday() == time.Saturday || d.Weekday() == time.Sunday {
				weSpendSum += daySpend
				weImpSum += row.NotNecessary
				weCount++
			} else {
				wdSpendSum += daySpend
				wdImpSum += row.NotNecessary
				wdCount++
			}
		}
	}

	var prevSpend, prevOpt, prevInv float64
	for _, r := range prevMap {
		if r.HasLog {
			prevSpend += r.Essential + r.NotNecessary
			prevOpt += r.NotNecessary
			prevInv += r.Investment
		}
	}

	totalSpend := round2(essTotal + optTotal)
	totalOutflow := essTotal + optTotal + invTotal
	denom := maxInt(1, loggedDays)
	avgDailySpend := 0.0
	if loggedDays > 0 {
		avgDailySpend = round2(totalSpend / float64(denom))
	}

	netCashflow := round2(incTotal - totalSpend)
	savingsRate := 0.0
	if incTotal > 0 {
		savingsRate = round1(((incTotal - totalSpend) / incTotal) * 100.0)
	} else if totalOutflow > 0 && invTotal > 0 {
		savingsRate = round1((invTotal / totalOutflow) * 100.0)
	}

	invConsistency := 0.0
	if w.TotalDays > 0 {
		invConsistency = round1((float64(daysInvested) / float64(w.TotalDays)) * 100.0)
	}

	topImpCat := ""
	if len(byCategory) > 0 {
		topImpCat = byCategory[0].Category
	}
	if byCategory == nil {
		byCategory = []models.CategoryBreakdownItem{}
	}

	series := bucketWealthSeries(days, w.BucketSize)

	activeFilters := map[string]string{
		"expense_type": defaultAll(filters.ExpenseType),
		"category":     defaultAll(filters.Category),
	}

	resp := models.WealthAnalyticsResponse{
		Meta: models.AnalyticsMeta{
			Domain:        "wealth",
			Currency:      baseline.Currency,
			Horizon:       w.Horizon,
			StartDate:     w.StartDate,
			EndDate:       w.EndDate,
			BucketSize:    w.BucketSize,
			FilterLabel:   BuildWealthFilterLabel(w, filters),
			ActiveFilters: activeFilters,
			LoggedDays:    loggedDays,
			TotalDays:     w.TotalDays,
		},
		KPIs: models.WealthAnalyticsKPIs{
			TotalSpend:               totalSpend,
			SpendDeltaPct:            ComputeDeltaPct(totalSpend, prevSpend),
			EssentialTotal:           round2(essTotal),
			EssentialPct:             safePct(essTotal, totalOutflow),
			NotNecessaryTotal:        round2(optTotal),
			NotNecessaryPct:          safePct(optTotal, totalOutflow),
			NotNecessaryDeltaPct:     ComputeDeltaPct(optTotal, prevOpt),
			InvestmentTotal:          round2(invTotal),
			InvestmentPct:            safePct(invTotal, totalOutflow),
			InvestmentDeltaPct:       ComputeDeltaPct(invInv(invTotal), prevInv),
			IncomeTotal:              round2(incTotal),
			NetCashflow:              netCashflow,
			SavingsRatePct:           savingsRate,
			AvgDailySpend:            avgDailySpend,
			DaysUnderSafeLimit:       daysUnderLimit,
			InvestmentConsistencyPct: invConsistency,
			MealLinkedSpendTotal:     round2(mealLinkedSpend),
			DailySafeSpendLimit:      baseline.DailySafeSpendLimit,
		},
		Series: series,
		Breakdowns: models.WealthBreakdowns{
			ByCategory: byCategory,
			WeekdayVsWeekend: models.WealthWeekdayWeekend{
				WeekdayAvgSpend:   safeFloatAvg(wdSpendSum, wdCount),
				WeekendAvgSpend:   safeFloatAvg(weSpendSum, weCount),
				WeekdayImpulseAvg: safeFloatAvg(wdImpSum, wdCount),
				WeekendImpulseAvg: safeFloatAvg(weImpSum, weCount),
			},
			Highlights: models.WealthHighlights{
				HighestSpendDay:    highestDay,
				LowestSpendDay:     lowestDay,
				TopImpulseCategory: topImpCat,
			},
		},
	}
	resp.Meta.DataFingerprint = ComputeFingerprint(struct {
		KPIs       models.WealthAnalyticsKPIs
		Breakdowns models.WealthBreakdowns
		LoggedDays int
	}{resp.KPIs, resp.Breakdowns, loggedDays})
	return resp
}

func bucketHealthSeries(days []DayHealthRow, bucketSize string, target int) []models.HealthSeriesPoint {
	if len(days) == 0 {
		return []models.HealthSeriesPoint{}
	}
	if bucketSize == "day" {
		out := make([]models.HealthSeriesPoint, 0, len(days))
		for _, r := range days {
			t, _ := time.Parse("2006-01-02", r.Date)
			totalBurn := r.CaloriesBurnedBMR + r.CaloriesBurnedAct
			ratio := 0.0
			if totalBurn > 0 {
				ratio = round2(float64(r.CaloriesIn) / float64(totalBurn))
			}
			out = append(out, models.HealthSeriesPoint{
				Label:             t.Format("Jan 2"),
				StartDate:         r.Date,
				EndDate:           r.Date,
				CaloriesIn:        r.CaloriesIn,
				CaloriesBurnedBMR: r.CaloriesBurnedBMR,
				CaloriesBurnedAct: r.CaloriesBurnedAct,
				TotalBurned:       totalBurn,
				Steps:             r.Steps,
				WorkoutMins:       r.WorkoutMins,
				IntakeBurnRatio:   ratio,
				Status:            classifyDayCalorieStatus(r.CaloriesIn, target, totalBurn, r.HasLog),
			})
		}
		return out
	}

	step := 7
	if bucketSize == "month" {
		step = 30
	}
	out := make([]models.HealthSeriesPoint, 0)
	for i := 0; i < len(days); i += step {
		end := i + step
		if end > len(days) {
			end = len(days)
		}
		chunk := days[i:end]
		sT, _ := time.Parse("2006-01-02", chunk[0].Date)
		eT, _ := time.Parse("2006-01-02", chunk[len(chunk)-1].Date)
		label := sT.Format("Jan 2") + "–" + eT.Format("2")
		if bucketSize == "month" {
			label = sT.Format("Jan 2006")
		}
		var calIn, bmr, act, steps, wMins int
		var hasAny bool
		for _, r := range chunk {
			calIn += r.CaloriesIn
			bmr += r.CaloriesBurnedBMR
			act += r.CaloriesBurnedAct
			steps += r.Steps
			wMins += r.WorkoutMins
			if r.HasLog {
				hasAny = true
			}
		}
		totalBurn := bmr + act
		ratio := 0.0
		if totalBurn > 0 {
			ratio = round2(float64(calIn) / float64(totalBurn))
		}
		out = append(out, models.HealthSeriesPoint{
			Label:             label,
			StartDate:         chunk[0].Date,
			EndDate:           chunk[len(chunk)-1].Date,
			CaloriesIn:        calIn,
			CaloriesBurnedBMR: bmr,
			CaloriesBurnedAct: act,
			TotalBurned:       totalBurn,
			Steps:             steps,
			WorkoutMins:       wMins,
			IntakeBurnRatio:   ratio,
			Status:            classifyDayCalorieStatus(calIn, target*len(chunk), totalBurn, hasAny),
		})
	}
	return out
}

func bucketWealthSeries(days []DayWealthRow, bucketSize string) []models.WealthSeriesPoint {
	if len(days) == 0 {
		return []models.WealthSeriesPoint{}
	}
	if bucketSize == "day" {
		out := make([]models.WealthSeriesPoint, 0, len(days))
		for _, r := range days {
			t, _ := time.Parse("2006-01-02", r.Date)
			out = append(out, models.WealthSeriesPoint{
				Label:        t.Format("Jan 2"),
				StartDate:    r.Date,
				EndDate:      r.Date,
				Essential:    round2(r.Essential),
				NotNecessary: round2(r.NotNecessary),
				Investment:   round2(r.Investment),
				Income:       round2(r.Income),
				TotalSpend:   round2(r.Essential + r.NotNecessary),
			})
		}
		return out
	}

	step := 7
	if bucketSize == "month" {
		step = 30
	}
	out := make([]models.WealthSeriesPoint, 0)
	for i := 0; i < len(days); i += step {
		end := i + step
		if end > len(days) {
			end = len(days)
		}
		chunk := days[i:end]
		sT, _ := time.Parse("2006-01-02", chunk[0].Date)
		eT, _ := time.Parse("2006-01-02", chunk[len(chunk)-1].Date)
		label := sT.Format("Jan 2") + "–" + eT.Format("2")
		if bucketSize == "month" {
			label = sT.Format("Jan 2006")
		}
		var ess, opt, inv, inc float64
		for _, r := range chunk {
			ess += r.Essential
			opt += r.NotNecessary
			inv += r.Investment
			inc += r.Income
		}
		out = append(out, models.WealthSeriesPoint{
			Label:        label,
			StartDate:    chunk[0].Date,
			EndDate:      chunk[len(chunk)-1].Date,
			Essential:    round2(ess),
			NotNecessary: round2(opt),
			Investment:   round2(inv),
			Income:       round2(inc),
			TotalSpend:   round2(ess + opt),
		})
	}
	return out
}

func buildWeightTrajectory(series []models.HealthSeriesPoint, baseWeight float64) []models.WeightTrajectoryPoint {
	if baseWeight <= 0 || len(series) == 0 {
		return []models.WeightTrajectoryPoint{}
	}
	out := make([]models.WeightTrajectoryPoint, 0, len(series))
	cumDelta := 0
	for _, s := range series {
		if s.CaloriesIn > 0 {
			cumDelta += s.CaloriesIn - s.TotalBurned
		}
		est := baseWeight + (float64(cumDelta) / kcalPerKg)
		if est < 30 {
			est = 30
		} else if est > 250 {
			est = 250
		}
		out = append(out, models.WeightTrajectoryPoint{
			Label:             s.Label,
			EstimatedWeightKg: round2(est),
		})
	}
	return out
}

func classifyDayCalorieStatus(calIn, target, totalBurn int, hasLog bool) string {
	if !hasLog || calIn <= 0 {
		return "empty"
	}
	ref := target
	if ref <= 0 {
		ref = totalBurn
	}
	if ref <= 0 {
		return "on_target"
	}
	low := float64(ref) * 0.90
	high := float64(ref) * 1.10
	if float64(calIn) < low {
		return "deficit"
	}
	if float64(calIn) > high {
		return "surplus"
	}
	return "on_target"
}

func titleWord(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return ""
	}
	return strings.ToUpper(s[:1]) + strings.ToLower(s[1:])
}

func defaultAll(v string) string {
	v = strings.ToLower(strings.TrimSpace(v))
	if v == "" {
		return "all"
	}
	return v
}

func invInv(v float64) float64 { return v }

func round1(v float64) float64 { return math.Round(v*10) / 10 }
func round2(v float64) float64 { return math.Round(v*100) / 100 }
func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
func safeIntAvg(sum, count int) int {
	if count <= 0 {
		return 0
	}
	return int(math.Round(float64(sum) / float64(count)))
}
func safeFloatAvg(sum float64, count int) float64 {
	if count <= 0 {
		return 0
	}
	return round2(sum / float64(count))
}
func safePct(part, total float64) float64 {
	if total <= 0 {
		return 0
	}
	return round1((part / total) * 100.0)
}
