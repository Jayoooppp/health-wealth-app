package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"health-wealth/backend/internal/ai"
	"health-wealth/backend/internal/middleware"
	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/projection"
	"health-wealth/backend/internal/service"
	"health-wealth/backend/internal/storage"
)

const aiCopyTimeout = 4 * time.Second

type DashboardHandler struct {
	pool     *pgxpool.Pool
	analyzer ai.AIAnalyzer
	storage  storage.PhotoStorage
}

func NewDashboardHandler(pool *pgxpool.Pool, analyzer ai.AIAnalyzer, photoStorage storage.PhotoStorage) *DashboardHandler {
	return &DashboardHandler{
		pool:     pool,
		analyzer: analyzer,
		storage:  photoStorage,
	}
}

// GetHealth handles GET /api/dashboard/health?date=YYYY-MM-DD.
// Serves cached projection copy directly from PostgreSQL without calling the LLM.
func (h *DashboardHandler) GetHealth(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	tone, tz := lookupUserToneAndTZ(ctx, h.pool, userID)
	dateStr, startUTC, endUTC, err := resolveQueryDate(r.URL.Query().Get("date"), tz)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	loc := loadLocation(tz)
	nowLocal := time.Now().In(loc)

	hb, err := loadHealthBaseline(ctx, h.pool, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusBadRequest, "complete onboarding before viewing health dashboard")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to load health baseline")
		return
	}

	todayRow, cachedCopy, _ := loadDailySummaryWithCache(ctx, h.pool, userID, dateStr, "health")
	recent7 := loadSummaryRowsRange(ctx, h.pool, userID, shiftDate(dateStr, -6), dateStr)
	mealDates := loadLoggedDates(ctx, h.pool, userID, "meal_logs", tz)

	metrics, proj, streak, nextSlot := projection.CalculateHealth(hb, todayRow, recent7, mealDates, nowLocal)

	copyOut := resolveDashboardCopy(
		cachedCopy,
		tone,
		proj.Status,
		func() models.ProjectionCopy {
			return h.generateAndCacheHealthCopy(ctx, userID, dateStr, projection.HealthStats{
				Date:       dateStr,
				Metrics:    metrics,
				Projection: proj,
				StreakDays: streak,
			}, tone)
		},
		func() models.ProjectionCopy {
			return service.FallbackHealthCopy(projection.HealthStats{
				Date:       dateStr,
				Metrics:    metrics,
				Projection: proj,
				StreakDays: streak,
			}, tone)
		},
	)

	recentMeals := loadRecentMeals(ctx, h.pool, h.storage, userID, startUTC, endUTC, 3)

	writeJSON(w, http.StatusOK, models.HealthDashboardResponse{
		Date:         dateStr,
		Tone:         tone,
		Metrics:      metrics,
		Projection:   proj,
		Copy:         copyOut,
		StreakDays:   streak,
		NextMealSlot: nextSlot,
		RecentMeals:  recentMeals,
	})
}

// GetWealth handles GET /api/dashboard/wealth?date=YYYY-MM-DD.
// Serves cached projection copy directly from PostgreSQL without calling the LLM.
func (h *DashboardHandler) GetWealth(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	tone, tz := lookupUserToneAndTZ(ctx, h.pool, userID)
	dateStr, startUTC, endUTC, err := resolveQueryDate(r.URL.Query().Get("date"), tz)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	loc := loadLocation(tz)
	nowLocal := time.Now().In(loc)

	wb, err := loadWealthBaseline(ctx, h.pool, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusBadRequest, "complete onboarding before viewing wealth dashboard")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to load wealth baseline")
		return
	}

	monthStart := dateStr[:7] + "-01"
	todayRow, cachedCopy, _ := loadDailySummaryWithCache(ctx, h.pool, userID, dateStr, "wealth")
	mtdRows := loadSummaryRowsRange(ctx, h.pool, userID, monthStart, dateStr)
	expenseDates := loadLoggedDates(ctx, h.pool, userID, "expense_logs", tz)

	metrics, splitToday, splitMTD, proj, streak := projection.CalculateWealth(wb, todayRow, mtdRows, expenseDates, nowLocal)

	copyOut := resolveDashboardCopy(
		cachedCopy,
		tone,
		proj.Status,
		func() models.ProjectionCopy {
			return h.generateAndCacheWealthCopy(ctx, userID, dateStr, projection.WealthStats{
				Date:       dateStr,
				Currency:   wb.Currency,
				Metrics:    metrics,
				Projection: proj,
				StreakDays: streak,
			}, tone)
		},
		func() models.ProjectionCopy {
			return service.FallbackWealthCopy(projection.WealthStats{
				Date:       dateStr,
				Currency:   wb.Currency,
				Metrics:    metrics,
				Projection: proj,
				StreakDays: streak,
			}, tone)
		},
	)

	recentExpenses := loadRecentExpenses(ctx, h.pool, userID, startUTC, endUTC, 3)

	writeJSON(w, http.StatusOK, models.WealthDashboardResponse{
		Date:           dateStr,
		Tone:           tone,
		Currency:       wb.Currency,
		Metrics:        metrics,
		SplitToday:     splitToday,
		SplitMTD:       splitMTD,
		Projection:     proj,
		Copy:           copyOut,
		StreakDays:     streak,
		RecentExpenses: recentExpenses,
	})
}

// resolveDashboardCopy enforces the caching invariant:
// - If cached copy exists AND matches current tone -> return it immediately (0 LLM calls).
// - If status is "no_logs_yet" -> return deterministic starter copy (0 LLM calls).
// - Otherwise (lazy backfill for NULL cache) -> invoke lazyGenerate.
func resolveDashboardCopy(
	cached *models.ProjectionCopy,
	tone string,
	status string,
	lazyGenerate func() models.ProjectionCopy,
	noLogsFallback func() models.ProjectionCopy,
) models.ProjectionCopy {
	if cached != nil && cached.Headline != "" && cached.Tone == tone {
		return *cached
	}
	if status == "no_logs_yet" {
		return noLogsFallback()
	}
	return lazyGenerate()
}

// RefreshHealthCache recalculates and persists health projection copy into daily_summaries.
// Called asynchronously or synchronously ONLY on log/settings writes.
func (h *DashboardHandler) RefreshHealthCache(ctx context.Context, userID, dateStr string) {
	if h == nil || h.pool == nil {
		return
	}
	tone, tz := lookupUserToneAndTZ(ctx, h.pool, userID)
	hb, err := loadHealthBaseline(ctx, h.pool, userID)
	if err != nil {
		return
	}
	loc := loadLocation(tz)
	todayRow, _, _ := loadDailySummaryWithCache(ctx, h.pool, userID, dateStr, "health")
	recent7 := loadSummaryRowsRange(ctx, h.pool, userID, shiftDate(dateStr, -6), dateStr)
	mealDates := loadLoggedDates(ctx, h.pool, userID, "meal_logs", tz)

	metrics, proj, streak, _ := projection.CalculateHealth(hb, todayRow, recent7, mealDates, time.Now().In(loc))
	stats := projection.HealthStats{
		Date:       dateStr,
		Metrics:    metrics,
		Projection: proj,
		StreakDays: streak,
	}
	_ = h.generateAndCacheHealthCopy(ctx, userID, dateStr, stats, tone)
}

// RefreshWealthCache recalculates and persists wealth projection copy into daily_summaries.
func (h *DashboardHandler) RefreshWealthCache(ctx context.Context, userID, dateStr string) {
	if h == nil || h.pool == nil {
		return
	}
	tone, tz := lookupUserToneAndTZ(ctx, h.pool, userID)
	wb, err := loadWealthBaseline(ctx, h.pool, userID)
	if err != nil {
		return
	}
	loc := loadLocation(tz)
	monthStart := dateStr[:7] + "-01"
	todayRow, _, _ := loadDailySummaryWithCache(ctx, h.pool, userID, dateStr, "wealth")
	mtdRows := loadSummaryRowsRange(ctx, h.pool, userID, monthStart, dateStr)
	expenseDates := loadLoggedDates(ctx, h.pool, userID, "expense_logs", tz)

	metrics, _, _, proj, streak := projection.CalculateWealth(wb, todayRow, mtdRows, expenseDates, time.Now().In(loc))
	stats := projection.WealthStats{
		Date:       dateStr,
		Currency:   wb.Currency,
		Metrics:    metrics,
		Projection: proj,
		StreakDays: streak,
	}
	_ = h.generateAndCacheWealthCopy(ctx, userID, dateStr, stats, tone)
}

func (h *DashboardHandler) generateAndCacheHealthCopy(
	ctx context.Context,
	userID, dateStr string,
	stats projection.HealthStats,
	tone string,
) models.ProjectionCopy {
	copyOut := service.FallbackHealthCopy(stats, tone)
	if stats.Projection.Status != "no_logs_yet" && h.analyzer != nil {
		aiCtx, cancel := context.WithTimeout(ctx, aiCopyTimeout)
		defer cancel()
		if generated, err := h.analyzer.GenerateHealthProjectionCopy(aiCtx, stats, tone); err == nil && generated != nil {
			copyOut = *generated
		}
	}
	persistProjectionCache(ctx, h.pool, userID, dateStr, "health", copyOut)
	return copyOut
}

func (h *DashboardHandler) generateAndCacheWealthCopy(
	ctx context.Context,
	userID, dateStr string,
	stats projection.WealthStats,
	tone string,
) models.ProjectionCopy {
	copyOut := service.FallbackWealthCopy(stats, tone)
	if stats.Projection.Status != "no_logs_yet" && h.analyzer != nil {
		aiCtx, cancel := context.WithTimeout(ctx, aiCopyTimeout)
		defer cancel()
		if generated, err := h.analyzer.GenerateWealthProjectionCopy(aiCtx, stats, tone); err == nil && generated != nil {
			copyOut = *generated
		}
	}
	persistProjectionCache(ctx, h.pool, userID, dateStr, "wealth", copyOut)
	return copyOut
}

func persistProjectionCache(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID, dateStr, domain string,
	copyOut models.ProjectionCopy,
) {
	if pool == nil {
		return
	}
	metaBytes, err := json.Marshal(copyOut)
	if err != nil {
		return
	}
	plain := strings.TrimSpace(copyOut.Headline + " — " + copyOut.Body)
	if domain == "health" {
		_, _ = pool.Exec(ctx, `
			INSERT INTO public.daily_summaries (user_id, summary_date, health_projection_text, health_projection_meta)
			VALUES ($1, $2::date, $3, $4::jsonb)
			ON CONFLICT (user_id, summary_date) DO UPDATE SET
				health_projection_text = EXCLUDED.health_projection_text,
				health_projection_meta = EXCLUDED.health_projection_meta
		`, userID, dateStr, plain, string(metaBytes))
	} else {
		_, _ = pool.Exec(ctx, `
			INSERT INTO public.daily_summaries (user_id, summary_date, wealth_projection_text, wealth_projection_meta)
			VALUES ($1, $2::date, $3, $4::jsonb)
			ON CONFLICT (user_id, summary_date) DO UPDATE SET
				wealth_projection_text = EXCLUDED.wealth_projection_text,
				wealth_projection_meta = EXCLUDED.wealth_projection_meta
		`, userID, dateStr, plain, string(metaBytes))
	}
}

func lookupUserToneAndTZ(ctx context.Context, pool *pgxpool.Pool, userID string) (tone, tz string) {
	tone = "gentle_coach"
	tz = "Asia/Kolkata"
	if pool == nil {
		return tone, tz
	}
	var t, z string
	err := pool.QueryRow(ctx, `SELECT notification_tone, timezone FROM public.user_profiles WHERE id = $1`, userID).Scan(&t, &z)
	if err == nil {
		if t == "playful_roast" || t == "gentle_coach" {
			tone = t
		}
		if strings.TrimSpace(z) != "" {
			tz = strings.TrimSpace(z)
		}
	}
	return tone, tz
}

func loadHealthBaseline(ctx context.Context, pool *pgxpool.Pool, userID string) (models.HealthBaseline, error) {
	var hb models.HealthBaseline
	err := pool.QueryRow(ctx, `
		SELECT
			user_id, weight_kg::float8, height_cm::float8, age, gender,
			target_weight_kg::float8, activity_level, bmr_calories, daily_calorie_target,
			to_char(breakfast_time, 'HH24:MI'),
			to_char(lunch_time, 'HH24:MI'),
			to_char(dinner_time, 'HH24:MI'),
			updated_at
		FROM public.health_baselines
		WHERE user_id = $1
	`, userID).Scan(
		&hb.UserID, &hb.WeightKg, &hb.HeightCm, &hb.Age, &hb.Gender,
		&hb.TargetWeightKg, &hb.ActivityLevel, &hb.BMRCalories, &hb.DailyCalorieTarget,
		&hb.BreakfastTime, &hb.LunchTime, &hb.DinnerTime, &hb.UpdatedAt,
	)
	return hb, err
}

func loadWealthBaseline(ctx context.Context, pool *pgxpool.Pool, userID string) (models.WealthBaseline, error) {
	var wb models.WealthBaseline
	err := pool.QueryRow(ctx, `
		SELECT
			user_id, currency, monthly_income::float8, monthly_fixed_essentials::float8,
			monthly_savings_target::float8, monthly_discretionary_limit::float8,
			current_savings::float8, daily_safe_spend_limit::float8, updated_at
		FROM public.wealth_baselines
		WHERE user_id = $1
	`, userID).Scan(
		&wb.UserID, &wb.Currency, &wb.MonthlyIncome, &wb.MonthlyFixedEssentials,
		&wb.MonthlySavingsTarget, &wb.MonthlyDiscretionaryLimit,
		&wb.CurrentSavings, &wb.DailySafeSpendLimit, &wb.UpdatedAt,
	)
	return wb, err
}

func loadDailySummaryWithCache(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID, dateStr, domain string,
) (projection.DailySummaryRow, *models.ProjectionCopy, error) {
	row := projection.DailySummaryRow{Date: dateStr}
	var rawMeta []byte
	var err error
	if domain == "health" {
		err = pool.QueryRow(ctx, `
			SELECT calories_in, calories_burned_bmr, calories_burned_active, steps,
			       essential_spend::float8, not_necessary_spend::float8, investment_spend::float8,
			       health_projection_meta
			FROM public.daily_summaries
			WHERE user_id = $1 AND summary_date = $2::date
		`, userID, dateStr).Scan(
			&row.CaloriesIn, &row.CaloriesBurnedBMR, &row.CaloriesBurnedAct, &row.Steps,
			&row.EssentialSpend, &row.NotNecessarySpend, &row.InvestmentSpend,
			&rawMeta,
		)
	} else {
		err = pool.QueryRow(ctx, `
			SELECT calories_in, calories_burned_bmr, calories_burned_active, steps,
			       essential_spend::float8, not_necessary_spend::float8, investment_spend::float8,
			       wealth_projection_meta
			FROM public.daily_summaries
			WHERE user_id = $1 AND summary_date = $2::date
		`, userID, dateStr).Scan(
			&row.CaloriesIn, &row.CaloriesBurnedBMR, &row.CaloriesBurnedAct, &row.Steps,
			&row.EssentialSpend, &row.NotNecessarySpend, &row.InvestmentSpend,
			&rawMeta,
		)
	}
	if err != nil {
		return row, nil, err
	}
	if len(rawMeta) > 0 {
		var parsed models.ProjectionCopy
		if json.Unmarshal(rawMeta, &parsed) == nil && parsed.Headline != "" {
			return row, &parsed, nil
		}
	}
	return row, nil, nil
}

func loadSummaryRowsRange(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID, startDate, endDate string,
) []projection.DailySummaryRow {
	rows, err := pool.Query(ctx, `
		SELECT to_char(summary_date, 'YYYY-MM-DD'),
		       calories_in, calories_burned_bmr, calories_burned_active, steps,
		       essential_spend::float8, not_necessary_spend::float8, investment_spend::float8
		FROM public.daily_summaries
		WHERE user_id = $1 AND summary_date >= $2::date AND summary_date <= $3::date
		ORDER BY summary_date DESC
	`, userID, startDate, endDate)
	if err != nil {
		return nil
	}
	defer rows.Close()

	var out []projection.DailySummaryRow
	for rows.Next() {
		var r projection.DailySummaryRow
		if err := rows.Scan(
			&r.Date, &r.CaloriesIn, &r.CaloriesBurnedBMR, &r.CaloriesBurnedAct, &r.Steps,
			&r.EssentialSpend, &r.NotNecessarySpend, &r.InvestmentSpend,
		); err == nil {
			out = append(out, r)
		}
	}
	return out
}

func loadLoggedDates(ctx context.Context, pool *pgxpool.Pool, userID, table, tz string) []string {
	var query string
	if table == "meal_logs" {
		query = `
			SELECT DISTINCT to_char(logged_at AT TIME ZONE $2, 'YYYY-MM-DD')
			FROM public.meal_logs
			WHERE user_id = $1 AND logged_at >= NOW() - INTERVAL '60 days'
		`
	} else {
		query = `
			SELECT DISTINCT to_char(logged_at AT TIME ZONE $2, 'YYYY-MM-DD')
			FROM public.expense_logs
			WHERE user_id = $1 AND logged_at >= NOW() - INTERVAL '60 days'
		`
	}
	rows, err := pool.Query(ctx, query, userID, tz)
	if err != nil {
		return nil
	}
	defer rows.Close()
	var dates []string
	for rows.Next() {
		var d string
		if rows.Scan(&d) == nil {
			dates = append(dates, d)
		}
	}
	return dates
}

func loadRecentMeals(
	ctx context.Context,
	pool *pgxpool.Pool,
	photoStorage storage.PhotoStorage,
	userID string,
	startUTC, endUTC time.Time,
	limit int,
) []models.MealLog {
	rows, err := pool.Query(ctx, `
		SELECT id, user_id, logged_at, meal_type, items, total_calories,
		       photo_storage_path, input_method, linked_expense_id, created_at
		FROM public.meal_logs
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
		ORDER BY logged_at DESC
		LIMIT $4
	`, userID, startUTC, endUTC, limit)
	if err != nil {
		return []models.MealLog{}
	}
	defer rows.Close()

	out := make([]models.MealLog, 0)
	for rows.Next() {
		var m models.MealLog
		var rawItems []byte
		if err := rows.Scan(
			&m.ID, &m.UserID, &m.LoggedAt, &m.MealType, &rawItems, &m.TotalCalories,
			&m.PhotoStoragePath, &m.InputMethod, &m.LinkedExpenseID, &m.CreatedAt,
		); err != nil {
			continue
		}
		_ = json.Unmarshal(rawItems, &m.Items)
		if m.Items == nil {
			m.Items = []models.MealItem{}
		}
		if m.PhotoStoragePath != nil && *m.PhotoStoragePath != "" && photoStorage != nil {
			if signed, err := photoStorage.GetSignedURL(ctx, *m.PhotoStoragePath); err == nil && signed != "" {
				m.PhotoURL = &signed
			}
		}
		out = append(out, m)
	}
	return out
}

func loadRecentExpenses(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID string,
	startUTC, endUTC time.Time,
	limit int,
) []models.ExpenseLog {
	rows, err := pool.Query(ctx, `
		SELECT id, user_id, logged_at, title, amount::float8, currency, expense_type, category, input_method, created_at
		FROM public.expense_logs
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
		ORDER BY logged_at DESC
		LIMIT $4
	`, userID, startUTC, endUTC, limit)
	if err != nil {
		return []models.ExpenseLog{}
	}
	defer rows.Close()

	out := make([]models.ExpenseLog, 0)
	for rows.Next() {
		var e models.ExpenseLog
		if err := rows.Scan(
			&e.ID, &e.UserID, &e.LoggedAt, &e.Title, &e.Amount,
			&e.Currency, &e.ExpenseType, &e.Category, &e.InputMethod, &e.CreatedAt,
		); err == nil {
			out = append(out, e)
		}
	}
	return out
}

func shiftDate(dateStr string, days int) string {
	t, err := time.Parse("2006-01-02", dateStr)
	if err != nil {
		return dateStr
	}
	return t.AddDate(0, 0, days).Format("2006-01-02")
}
