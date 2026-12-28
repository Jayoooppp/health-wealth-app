package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"health-wealth/backend/internal/ai"
	"health-wealth/backend/internal/analytics"
	"health-wealth/backend/internal/middleware"
	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/storage"
)

const (
	analyticsSummaryTimeout = 6 * time.Second
	forceRefreshCooldown    = 60 * time.Second
)

// AnalyticsHandler serves Phase 5 multi-horizon Past tab analytics and
// filter-aware, cached AI summaries.
type AnalyticsHandler struct {
	pool     *pgxpool.Pool
	analyzer ai.AIAnalyzer
	storage  storage.PhotoStorage

	mu              sync.Mutex
	lastForceRefMap map[string]time.Time
}

func NewAnalyticsHandler(pool *pgxpool.Pool, analyzer ai.AIAnalyzer, photoStorage storage.PhotoStorage) *AnalyticsHandler {
	return &AnalyticsHandler{
		pool:            pool,
		analyzer:        analyzer,
		storage:         photoStorage,
		lastForceRefMap: make(map[string]time.Time),
	}
}

// GetHealth handles GET /api/analytics/health.
func (h *AnalyticsHandler) GetHealth(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
	defer cancel()

	_, tz := lookupUserToneAndTZ(ctx, h.pool, userID)
	loc := loadLocation(tz)
	nowLocal := time.Now().In(loc)

	q := r.URL.Query()
	win, err := analytics.ResolveWindow(q.Get("horizon"), q.Get("anchor_date"), q.Get("start_date"), q.Get("end_date"), nowLocal)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	filters := normalizeHealthFilters(q.Get("meal_type"), q.Get("activity_filter"), q.Get("calorie_status"))
	hb, err := loadHealthBaseline(ctx, h.pool, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusBadRequest, "complete onboarding before viewing analytics")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to load health baseline")
		return
	}

	resp := h.buildHealthAnalytics(ctx, userID, tz, loc, win, hb, filters, win.Horizon == "day")
	writeJSON(w, http.StatusOK, resp)
}

// GetWealth handles GET /api/analytics/wealth.
func (h *AnalyticsHandler) GetWealth(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 12*time.Second)
	defer cancel()

	_, tz := lookupUserToneAndTZ(ctx, h.pool, userID)
	loc := loadLocation(tz)
	nowLocal := time.Now().In(loc)

	q := r.URL.Query()
	win, err := analytics.ResolveWindow(q.Get("horizon"), q.Get("anchor_date"), q.Get("start_date"), q.Get("end_date"), nowLocal)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	filters := normalizeWealthFilters(q.Get("expense_type"), q.Get("category"))
	wb, err := loadWealthBaseline(ctx, h.pool, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusBadRequest, "complete onboarding before viewing analytics")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to load wealth baseline")
		return
	}

	resp := h.buildWealthAnalytics(ctx, userID, tz, loc, win, wb, filters, win.Horizon == "day")
	writeJSON(w, http.StatusOK, resp)
}

// GetSummary handles POST /api/analytics/summary.
// Recomputes deterministic stats server-side, checks analytics_summary_cache,
// bypasses the LLM on empty windows, rate-limits force_refresh, and gracefully
// falls back to deterministic copy without caching the fallback.
func (h *AnalyticsHandler) GetSummary(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req models.AnalyticsSummaryRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid request body")
		return
	}

	domain := strings.ToLower(strings.TrimSpace(req.Domain))
	if domain != "health" && domain != "wealth" {
		writeError(w, http.StatusBadRequest, "domain must be 'health' or 'wealth'")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()

	tone, tz := lookupUserToneAndTZ(ctx, h.pool, userID)
	loc := loadLocation(tz)
	nowLocal := time.Now().In(loc)

	win, err := analytics.ResolveWindow(req.Horizon, req.AnchorDate, req.StartDate, req.EndDate, nowLocal)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	var (
		filterHash      string
		dataFingerprint string
		filterLabel     string
		loggedDays      int
		aiInput         ai.PastAnalyticsSummaryInput
		fallbackFn      func() models.PastAnalyticsAISummary
	)

	if domain == "health" {
		hb, err := loadHealthBaseline(ctx, h.pool, userID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				writeError(w, http.StatusBadRequest, "complete onboarding before viewing analytics")
				return
			}
			writeError(w, http.StatusInternalServerError, "failed to load health baseline")
			return
		}
		filters := normalizeHealthFilters(
			req.Filters["meal_type"],
			req.Filters["activity_filter"],
			req.Filters["calorie_status"],
		)
		resp := h.buildHealthAnalytics(ctx, userID, tz, loc, win, hb, filters, false)
		filterHash = analytics.ComputeFilterHash(domain, win, resp.Meta.ActiveFilters, tone)
		dataFingerprint = resp.Meta.DataFingerprint
		filterLabel = resp.Meta.FilterLabel
		loggedDays = resp.Meta.LoggedDays
		aiInput = ai.PastAnalyticsSummaryInput{
			Domain:      domain,
			FilterLabel: filterLabel,
			Tone:        tone,
			LoggedDays:  loggedDays,
			TotalDays:   resp.Meta.TotalDays,
			KPIs:        resp.KPIs,
			Breakdowns:  resp.Breakdowns,
		}
		fallbackFn = func() models.PastAnalyticsAISummary {
			return analytics.BuildHealthFallbackSummary(resp, tone)
		}
	} else {
		wb, err := loadWealthBaseline(ctx, h.pool, userID)
		if err != nil {
			if errors.Is(err, pgx.ErrNoRows) {
				writeError(w, http.StatusBadRequest, "complete onboarding before viewing analytics")
				return
			}
			writeError(w, http.StatusInternalServerError, "failed to load wealth baseline")
			return
		}
		filters := normalizeWealthFilters(
			req.Filters["expense_type"],
			req.Filters["category"],
		)
		resp := h.buildWealthAnalytics(ctx, userID, tz, loc, win, wb, filters, false)
		filterHash = analytics.ComputeFilterHash(domain, win, resp.Meta.ActiveFilters, tone)
		dataFingerprint = resp.Meta.DataFingerprint
		filterLabel = resp.Meta.FilterLabel
		loggedDays = resp.Meta.LoggedDays
		aiInput = ai.PastAnalyticsSummaryInput{
			Domain:      domain,
			FilterLabel: filterLabel,
			Tone:        tone,
			Currency:    resp.Meta.Currency,
			LoggedDays:  loggedDays,
			TotalDays:   resp.Meta.TotalDays,
			KPIs:        resp.KPIs,
			Breakdowns:  resp.Breakdowns,
		}
		fallbackFn = func() models.PastAnalyticsAISummary {
			return analytics.BuildWealthFallbackSummary(resp, tone)
		}
	}

	// Zero-data bypass: never invoke LLM on empty periods.
	if loggedDays == 0 {
		writeJSON(w, http.StatusOK, models.AnalyticsSummaryResponse{
			Summary:         analytics.BuildEmptySummary(domain, filterLabel, tone),
			Cached:          false,
			GeneratedAt:     time.Now().UTC().Format(time.RFC3339),
			FilterLabel:     filterLabel,
			DataFingerprint: dataFingerprint,
			Tone:            tone,
			LoggedDays:      0,
		})
		return
	}

	// Check cache first.
	cachedSummary, cachedFP, cachedAt, cacheFound := h.loadSummaryCache(ctx, userID, domain, filterHash)
	allowForce := req.ForceRefresh && h.allowForceRefresh(userID)
	if cacheFound && cachedFP == dataFingerprint && !allowForce {
		writeJSON(w, http.StatusOK, models.AnalyticsSummaryResponse{
			Summary:         *cachedSummary,
			Cached:          true,
			GeneratedAt:     cachedAt.UTC().Format(time.RFC3339),
			FilterLabel:     filterLabel,
			DataFingerprint: dataFingerprint,
			Tone:            tone,
			LoggedDays:      loggedDays,
		})
		return
	}

	// Call LLM with tight timeout; fall back cleanly on error without caching fallback.
	if h.analyzer != nil {
		aiCtx, aiCancel := context.WithTimeout(ctx, analyticsSummaryTimeout)
		generated, err := h.analyzer.GeneratePastAnalyticsSummary(aiCtx, aiInput)
		aiCancel()
		if err == nil && generated != nil && strings.TrimSpace(generated.Headline) != "" {
			now := time.Now().UTC()
			h.upsertSummaryCache(ctx, userID, domain, filterHash, dataFingerprint, filterLabel, *generated)
			writeJSON(w, http.StatusOK, models.AnalyticsSummaryResponse{
				Summary:         *generated,
				Cached:          false,
				GeneratedAt:     now.Format(time.RFC3339),
				FilterLabel:     filterLabel,
				DataFingerprint: dataFingerprint,
				Tone:            tone,
				LoggedDays:      loggedDays,
			})
			return
		}
	}

	writeJSON(w, http.StatusOK, models.AnalyticsSummaryResponse{
		Summary:         fallbackFn(),
		Cached:          false,
		GeneratedAt:     time.Now().UTC().Format(time.RFC3339),
		FilterLabel:     filterLabel,
		DataFingerprint: dataFingerprint,
		Tone:            tone,
		LoggedDays:      loggedDays,
	})
}

func (h *AnalyticsHandler) allowForceRefresh(userID string) bool {
	h.mu.Lock()
	defer h.mu.Unlock()
	last, exists := h.lastForceRefMap[userID]
	if exists && time.Since(last) < forceRefreshCooldown {
		return false
	}
	h.lastForceRefMap[userID] = time.Now()
	return true
}

func (h *AnalyticsHandler) buildHealthAnalytics(
	ctx context.Context,
	userID, tz string,
	loc *time.Location,
	win analytics.DateWindow,
	hb models.HealthBaseline,
	filters models.HealthAnalyticsFilters,
	includeDayEntries bool,
) models.HealthAnalyticsResponse {
	var curMap, prevMap map[string]analytics.DayHealthRow
	if filters.MealType == "all" && filters.ActivityFilter == "all" {
		curMap = loadHealthDailySummaryMap(ctx, h.pool, userID, tz, win.StartDate, win.EndDate)
		prevMap = loadHealthDailySummaryMap(ctx, h.pool, userID, tz, win.PrevStart, win.PrevEnd)
	} else {
		curMap = loadHealthFilteredMap(ctx, h.pool, userID, tz, win.StartDate, win.EndDate, filters)
		prevMap = loadHealthFilteredMap(ctx, h.pool, userID, tz, win.PrevStart, win.PrevEnd, filters)
	}

	byMeal := loadMealTypeBreakdown(ctx, h.pool, userID, tz, win.StartDate, win.EndDate, filters.MealType)
	resp := analytics.ComputeHealthAnalytics(win, hb, filters, curMap, prevMap, byMeal)

	if includeDayEntries {
		startUTC, endUTC := dateBoundsUTC(win.StartDate, loc)
		meals := loadRecentMeals(ctx, h.pool, h.storage, userID, startUTC, endUTC, 50)
		if filters.MealType != "all" {
			filtered := make([]models.MealLog, 0, len(meals))
			for _, m := range meals {
				if m.MealType == filters.MealType {
					filtered = append(filtered, m)
				}
			}
			meals = filtered
		}
		workouts := loadDayWorkoutsForAnalytics(ctx, h.pool, userID, startUTC, endUTC, filters.ActivityFilter)
		resp.DayEntries = &models.HealthDayEntries{
			Meals:    meals,
			Workouts: workouts,
		}
	}

	return resp
}

func (h *AnalyticsHandler) buildWealthAnalytics(
	ctx context.Context,
	userID, tz string,
	loc *time.Location,
	win analytics.DateWindow,
	wb models.WealthBaseline,
	filters models.WealthAnalyticsFilters,
	includeDayEntries bool,
) models.WealthAnalyticsResponse {
	var curMap, prevMap map[string]analytics.DayWealthRow
	if filters.ExpenseType == "all" && filters.Category == "all" {
		curMap = loadWealthDailySummaryMap(ctx, h.pool, userID, win.StartDate, win.EndDate)
		prevMap = loadWealthDailySummaryMap(ctx, h.pool, userID, win.PrevStart, win.PrevEnd)
	} else {
		curMap = loadWealthFilteredMap(ctx, h.pool, userID, tz, win.StartDate, win.EndDate, filters)
		prevMap = loadWealthFilteredMap(ctx, h.pool, userID, tz, win.PrevStart, win.PrevEnd, filters)
	}

	byCat := loadCategoryBreakdown(ctx, h.pool, userID, tz, win.StartDate, win.EndDate, filters)
	mealLinked := loadMealLinkedSpend(ctx, h.pool, userID, tz, win.StartDate, win.EndDate)
	resp := analytics.ComputeWealthAnalytics(win, wb, filters, curMap, prevMap, byCat, mealLinked)

	if includeDayEntries {
		startUTC, endUTC := dateBoundsUTC(win.StartDate, loc)
		expenses := loadRecentExpenses(ctx, h.pool, userID, startUTC, endUTC, 100)
		if filters.ExpenseType != "all" || filters.Category != "all" {
			filtered := make([]models.ExpenseLog, 0, len(expenses))
			for _, e := range expenses {
				if filters.ExpenseType != "all" && e.ExpenseType != filters.ExpenseType {
					continue
				}
				if filters.Category != "all" && e.Category != filters.Category {
					continue
				}
				filtered = append(filtered, e)
			}
			expenses = filtered
		}
		incomes := loadDayIncomesForAnalytics(ctx, h.pool, userID, startUTC, endUTC)
		resp.DayEntries = &models.WealthDayEntries{
			Expenses: expenses,
			Incomes:  incomes,
		}
	}

	return resp
}

func (h *AnalyticsHandler) loadSummaryCache(
	ctx context.Context,
	userID, domain, filterHash string,
) (*models.PastAnalyticsAISummary, string, time.Time, bool) {
	if h.pool == nil {
		return nil, "", time.Time{}, false
	}
	var raw []byte
	var fp string
	var updatedAt time.Time
	err := h.pool.QueryRow(ctx, `
		SELECT summary_payload, data_fingerprint, updated_at
		FROM public.analytics_summary_cache
		WHERE user_id = $1 AND domain = $2 AND filter_hash = $3
	`, userID, domain, filterHash).Scan(&raw, &fp, &updatedAt)
	if err != nil {
		return nil, "", time.Time{}, false
	}
	var parsed models.PastAnalyticsAISummary
	if json.Unmarshal(raw, &parsed) != nil || strings.TrimSpace(parsed.Headline) == "" {
		return nil, "", time.Time{}, false
	}
	return &parsed, fp, updatedAt, true
}

func (h *AnalyticsHandler) upsertSummaryCache(
	ctx context.Context,
	userID, domain, filterHash, dataFingerprint, filterLabel string,
	summary models.PastAnalyticsAISummary,
) {
	if h.pool == nil {
		return
	}
	raw, err := json.Marshal(summary)
	if err != nil {
		return
	}
	_, _ = h.pool.Exec(ctx, `
		INSERT INTO public.analytics_summary_cache (
			user_id, domain, filter_hash, data_fingerprint, filter_label, summary_payload, updated_at
		) VALUES ($1, $2, $3, $4, $5, $6::jsonb, NOW())
		ON CONFLICT (user_id, domain, filter_hash)
		DO UPDATE SET
			data_fingerprint = EXCLUDED.data_fingerprint,
			filter_label     = EXCLUDED.filter_label,
			summary_payload  = EXCLUDED.summary_payload,
			updated_at       = NOW()
	`, userID, domain, filterHash, dataFingerprint, filterLabel, string(raw))
}

func normalizeHealthFilters(mealType, activityFilter, calorieStatus string) models.HealthAnalyticsFilters {
	mt := strings.ToLower(strings.TrimSpace(mealType))
	switch mt {
	case "breakfast", "lunch", "dinner", "snack":
	default:
		mt = "all"
	}
	af := strings.ToLower(strings.TrimSpace(activityFilter))
	switch af {
	case "workouts_only", "post_meal_walks":
	default:
		af = "all"
	}
	cs := strings.ToLower(strings.TrimSpace(calorieStatus))
	switch cs {
	case "deficit", "surplus", "on_target":
	default:
		cs = "all"
	}
	return models.HealthAnalyticsFilters{
		MealType:       mt,
		ActivityFilter: af,
		CalorieStatus:  cs,
	}
}

func normalizeWealthFilters(expenseType, category string) models.WealthAnalyticsFilters {
	et := strings.ToLower(strings.TrimSpace(expenseType))
	switch et {
	case "essential", "not_necessary", "investment":
	default:
		et = "all"
	}
	cat := strings.ToLower(strings.TrimSpace(category))
	switch cat {
	case "food", "groceries", "travel", "bills", "shopping", "entertainment", "health", "investment", "other":
	default:
		cat = "all"
	}
	return models.WealthAnalyticsFilters{
		ExpenseType: et,
		Category:    cat,
	}
}

func dateBoundsUTC(dateStr string, loc *time.Location) (time.Time, time.Time) {
	t, err := time.ParseInLocation("2006-01-02", dateStr, loc)
	if err != nil {
		now := time.Now().In(loc)
		t = time.Date(now.Year(), now.Month(), now.Day(), 0, 0, 0, 0, loc)
	}
	return t.UTC(), t.AddDate(0, 0, 1).UTC()
}

func loadHealthDailySummaryMap(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID, tz, startDate, endDate string,
) map[string]analytics.DayHealthRow {
	out := make(map[string]analytics.DayHealthRow)
	if pool == nil {
		return out
	}

	rows, err := pool.Query(ctx, `
		SELECT to_char(summary_date, 'YYYY-MM-DD'),
		       calories_in, calories_burned_bmr, calories_burned_active,
		       steps, post_meal_walk_combo_count
		FROM public.daily_summaries
		WHERE user_id = $1 AND summary_date >= $2::date AND summary_date <= $3::date
	`, userID, startDate, endDate)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var r analytics.DayHealthRow
			if err := rows.Scan(&r.Date, &r.CaloriesIn, &r.CaloriesBurnedBMR, &r.CaloriesBurnedAct, &r.Steps, &r.PostMealWalkCombos); err == nil {
				r.HasLog = r.CaloriesIn > 0 || r.CaloriesBurnedAct > 0 || r.Steps > 0 || r.PostMealWalkCombos > 0
				out[r.Date] = r
			}
		}
	}

	// Merge workout counts & minutes for accurate KPI totals.
	wRows, err := pool.Query(ctx, `
		SELECT to_char(logged_at AT TIME ZONE $2, 'YYYY-MM-DD'),
		       COUNT(*)::int, COALESCE(SUM(duration_mins), 0)::int
		FROM public.workout_logs
		WHERE user_id = $1
		  AND (logged_at AT TIME ZONE $2)::date >= $3::date
		  AND (logged_at AT TIME ZONE $2)::date <= $4::date
		GROUP BY 1
	`, userID, tz, startDate, endDate)
	if err == nil {
		defer wRows.Close()
		for wRows.Next() {
			var d string
			var cnt, mins int
			if wRows.Scan(&d, &cnt, &mins) == nil {
				r := out[d]
				r.Date = d
				r.WorkoutCount = cnt
				r.WorkoutMins = mins
				if cnt > 0 {
					r.HasLog = true
				}
				out[d] = r
			}
		}
	}

	return out
}

func loadHealthFilteredMap(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID, tz, startDate, endDate string,
	filters models.HealthAnalyticsFilters,
) map[string]analytics.DayHealthRow {
	out := make(map[string]analytics.DayHealthRow)
	if pool == nil {
		return out
	}

	// Meals filtered by meal_type.
	if filters.MealType != "all" {
		rows, err := pool.Query(ctx, `
			SELECT to_char(logged_at AT TIME ZONE $2, 'YYYY-MM-DD'),
			       COALESCE(SUM(total_calories), 0)::int
			FROM public.meal_logs
			WHERE user_id = $1
			  AND meal_type = $5
			  AND (logged_at AT TIME ZONE $2)::date >= $3::date
			  AND (logged_at AT TIME ZONE $2)::date <= $4::date
			GROUP BY 1
		`, userID, tz, startDate, endDate, filters.MealType)
		if err == nil {
			defer rows.Close()
			for rows.Next() {
				var d string
				var cal int
				if rows.Scan(&d, &cal) == nil {
					r := out[d]
					r.Date = d
					r.CaloriesIn = cal
					r.HasLog = cal > 0
					out[d] = r
				}
			}
		}
	} else {
		rows, err := pool.Query(ctx, `
			SELECT to_char(summary_date, 'YYYY-MM-DD'), calories_in, calories_burned_bmr, steps
			FROM public.daily_summaries
			WHERE user_id = $1 AND summary_date >= $2::date AND summary_date <= $3::date
		`, userID, startDate, endDate)
		if err == nil {
			defer rows.Close()
			for rows.Next() {
				var r analytics.DayHealthRow
				if rows.Scan(&r.Date, &r.CaloriesIn, &r.CaloriesBurnedBMR, &r.Steps) == nil {
					out[r.Date] = r
				}
			}
		}
	}

	// Workouts filtered by activity_filter.
	wQuery := `
		SELECT to_char(logged_at AT TIME ZONE $2, 'YYYY-MM-DD'),
		       COUNT(*)::int,
		       COALESCE(SUM(duration_mins), 0)::int,
		       COALESCE(SUM(calories_burned), 0)::int,
		       COALESCE(SUM(CASE WHEN is_post_meal_walk THEN 1 ELSE 0 END), 0)::int,
		       COALESCE(SUM(steps), 0)::int
		FROM public.workout_logs
		WHERE user_id = $1
		  AND (logged_at AT TIME ZONE $2)::date >= $3::date
		  AND (logged_at AT TIME ZONE $2)::date <= $4::date
	`
	if filters.ActivityFilter == "post_meal_walks" {
		wQuery += " AND is_post_meal_walk = true"
	}
	wQuery += " GROUP BY 1"

	wRows, err := pool.Query(ctx, wQuery, userID, tz, startDate, endDate)
	if err == nil {
		defer wRows.Close()
		for wRows.Next() {
			var d string
			var cnt, mins, burn, combos, steps int
			if wRows.Scan(&d, &cnt, &mins, &burn, &combos, &steps) == nil {
				r := out[d]
				r.Date = d
				r.WorkoutCount = cnt
				r.WorkoutMins = mins
				r.CaloriesBurnedAct = burn
				r.PostMealWalkCombos = combos
				if filters.ActivityFilter != "all" {
					r.Steps = steps
				}
				if cnt > 0 {
					r.HasLog = true
				}
				out[d] = r
			}
		}
	}

	// If filtering strictly by activity, drop days with no matching workouts.
	if filters.ActivityFilter != "all" {
		for d, r := range out {
			if r.WorkoutCount == 0 {
				delete(out, d)
			}
		}
	}

	return out
}

func loadMealTypeBreakdown(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID, tz, startDate, endDate, mealTypeFilter string,
) []models.MealTypeBreakdownItem {
	out := make([]models.MealTypeBreakdownItem, 0)
	if pool == nil {
		return out
	}

	query := `
		SELECT meal_type, COALESCE(SUM(total_calories), 0)::int, COUNT(*)::int
		FROM public.meal_logs
		WHERE user_id = $1
		  AND (logged_at AT TIME ZONE $2)::date >= $3::date
		  AND (logged_at AT TIME ZONE $2)::date <= $4::date
	`
	args := []any{userID, tz, startDate, endDate}
	if mealTypeFilter != "all" {
		query += " AND meal_type = $5"
		args = append(args, mealTypeFilter)
	}
	query += " GROUP BY meal_type ORDER BY 2 DESC"

	rows, err := pool.Query(ctx, query, args...)
	if err != nil {
		return out
	}
	defer rows.Close()

	var grandTotal int
	for rows.Next() {
		var item models.MealTypeBreakdownItem
		if rows.Scan(&item.MealType, &item.TotalCalories, &item.EntryCount) == nil {
			grandTotal += item.TotalCalories
			out = append(out, item)
		}
	}
	if grandTotal > 0 {
		for i := range out {
			out[i].PctShare = math.Round((float64(out[i].TotalCalories)/float64(grandTotal))*1000) / 10
		}
	}
	return out
}

func loadWealthDailySummaryMap(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID, startDate, endDate string,
) map[string]analytics.DayWealthRow {
	out := make(map[string]analytics.DayWealthRow)
	if pool == nil {
		return out
	}
	rows, err := pool.Query(ctx, `
		SELECT to_char(summary_date, 'YYYY-MM-DD'),
		       essential_spend::float8, not_necessary_spend::float8,
		       investment_spend::float8, income_total::float8
		FROM public.daily_summaries
		WHERE user_id = $1 AND summary_date >= $2::date AND summary_date <= $3::date
	`, userID, startDate, endDate)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var r analytics.DayWealthRow
		if rows.Scan(&r.Date, &r.Essential, &r.NotNecessary, &r.Investment, &r.Income) == nil {
			r.HasLog = r.Essential > 0 || r.NotNecessary > 0 || r.Investment > 0 || r.Income > 0
			out[r.Date] = r
		}
	}
	return out
}

func loadWealthFilteredMap(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID, tz, startDate, endDate string,
	filters models.WealthAnalyticsFilters,
) map[string]analytics.DayWealthRow {
	out := make(map[string]analytics.DayWealthRow)
	if pool == nil {
		return out
	}

	query := `
		SELECT to_char(logged_at AT TIME ZONE $2, 'YYYY-MM-DD'),
		       expense_type,
		       COALESCE(SUM(amount), 0)::float8
		FROM public.expense_logs
		WHERE user_id = $1
		  AND (logged_at AT TIME ZONE $2)::date >= $3::date
		  AND (logged_at AT TIME ZONE $2)::date <= $4::date
	`
	args := []any{userID, tz, startDate, endDate}
	if filters.ExpenseType != "all" {
		query += " AND expense_type = $5"
		args = append(args, filters.ExpenseType)
		if filters.Category != "all" {
			query += " AND category = $6"
			args = append(args, filters.Category)
		}
	} else if filters.Category != "all" {
		query += " AND category = $5"
		args = append(args, filters.Category)
	}
	query += " GROUP BY 1, 2"

	rows, err := pool.Query(ctx, query, args...)
	if err == nil {
		defer rows.Close()
		for rows.Next() {
			var d, et string
			var amt float64
			if rows.Scan(&d, &et, &amt) == nil {
				r := out[d]
				r.Date = d
				switch et {
				case "essential":
					r.Essential += amt
				case "not_necessary":
					r.NotNecessary += amt
				case "investment":
					r.Investment += amt
				}
				if amt > 0 {
					r.HasLog = true
				}
				out[d] = r
			}
		}
	}
	return out
}

func loadCategoryBreakdown(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID, tz, startDate, endDate string,
	filters models.WealthAnalyticsFilters,
) []models.CategoryBreakdownItem {
	out := make([]models.CategoryBreakdownItem, 0)
	if pool == nil {
		return out
	}

	query := `
		SELECT category, COALESCE(SUM(amount), 0)::float8, COUNT(*)::int
		FROM public.expense_logs
		WHERE user_id = $1
		  AND (logged_at AT TIME ZONE $2)::date >= $3::date
		  AND (logged_at AT TIME ZONE $2)::date <= $4::date
	`
	args := []any{userID, tz, startDate, endDate}
	if filters.ExpenseType != "all" {
		query += " AND expense_type = $5"
		args = append(args, filters.ExpenseType)
		if filters.Category != "all" {
			query += " AND category = $6"
			args = append(args, filters.Category)
		}
	} else if filters.Category != "all" {
		query += " AND category = $5"
		args = append(args, filters.Category)
	}
	query += " GROUP BY category ORDER BY 2 DESC"

	rows, err := pool.Query(ctx, query, args...)
	if err != nil {
		return out
	}
	defer rows.Close()

	var grandTotal float64
	for rows.Next() {
		var item models.CategoryBreakdownItem
		if rows.Scan(&item.Category, &item.TotalAmount, &item.TxCount) == nil {
			grandTotal += item.TotalAmount
			out = append(out, item)
		}
	}
	if grandTotal > 0 {
		for i := range out {
			out[i].PctShare = math.Round((out[i].TotalAmount/grandTotal)*1000) / 10
		}
	}
	return out
}

func loadMealLinkedSpend(ctx context.Context, pool *pgxpool.Pool, userID, tz, startDate, endDate string) float64 {
	if pool == nil {
		return 0
	}
	var total float64
	_ = pool.QueryRow(ctx, `
		SELECT COALESCE(SUM(e.amount), 0)::float8
		FROM public.meal_logs m
		JOIN public.expense_logs e ON e.id = m.linked_expense_id
		WHERE m.user_id = $1
		  AND (m.logged_at AT TIME ZONE $2)::date >= $3::date
		  AND (m.logged_at AT TIME ZONE $2)::date <= $4::date
	`, userID, tz, startDate, endDate).Scan(&total)
	return total
}

func loadDayWorkoutsForAnalytics(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID string,
	startUTC, endUTC time.Time,
	activityFilter string,
) []models.WorkoutLog {
	out := make([]models.WorkoutLog, 0)
	if pool == nil {
		return out
	}
	query := `
		SELECT id, user_id, logged_at, workout_type, duration_mins, calories_burned, is_post_meal_walk, steps, created_at
		FROM public.workout_logs
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
	`
	if activityFilter == "post_meal_walks" {
		query += " AND is_post_meal_walk = true"
	}
	query += " ORDER BY logged_at DESC"
	rows, err := pool.Query(ctx, query, userID, startUTC, endUTC)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var w models.WorkoutLog
		if rows.Scan(&w.ID, &w.UserID, &w.LoggedAt, &w.WorkoutType, &w.DurationMins, &w.CaloriesBurned, &w.IsPostMealWalk, &w.Steps, &w.CreatedAt) == nil {
			out = append(out, w)
		}
	}
	return out
}

func loadDayIncomesForAnalytics(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID string,
	startUTC, endUTC time.Time,
) []models.IncomeLog {
	out := make([]models.IncomeLog, 0)
	if pool == nil {
		return out
	}
	rows, err := pool.Query(ctx, `
		SELECT id, user_id, logged_at, title, amount::float8, currency, source_type, created_at
		FROM public.income_logs
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
		ORDER BY logged_at DESC
	`, userID, startUTC, endUTC)
	if err != nil {
		return out
	}
	defer rows.Close()
	for rows.Next() {
		var inc models.IncomeLog
		if rows.Scan(&inc.ID, &inc.UserID, &inc.LoggedAt, &inc.Title, &inc.Amount, &inc.Currency, &inc.SourceType, &inc.CreatedAt) == nil {
			out = append(out, inc)
		}
	}
	return out
}
