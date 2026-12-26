package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"math"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"health-wealth/backend/internal/middleware"
	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/projection"
	"health-wealth/backend/internal/service"
)

type WealthGrowthHandler struct {
	pool      *pgxpool.Pool
	dashboard *DashboardHandler
}

func NewWealthGrowthHandler(pool *pgxpool.Pool, dash *DashboardHandler) *WealthGrowthHandler {
	return &WealthGrowthHandler{pool: pool, dashboard: dash}
}

// GetGrowth handles GET /api/wealth/growth?month=YYYY-MM.
func (h *WealthGrowthHandler) GetGrowth(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	currency, tz := lookupUserContext(ctx, h.pool, userID)
	loc := loadLocation(tz)
	nowLocal := time.Now().In(loc)

	monthStr := strings.TrimSpace(r.URL.Query().Get("month"))
	if monthStr == "" {
		monthStr = nowLocal.Format("2006-01")
	}
	monthStart, err := time.ParseInLocation("2006-01", monthStr, loc)
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid month (expected YYYY-MM)")
		return
	}
	monthEnd := monthStart.AddDate(0, 1, 0)

	var savingsTarget float64
	_ = h.pool.QueryRow(ctx, `SELECT monthly_savings_target::float8 FROM public.wealth_baselines WHERE user_id = $1`, userID).Scan(&savingsTarget)

	// Investments live in expense_logs with expense_type = 'investment'.
	invRows, err := h.pool.Query(ctx, `
		SELECT id, user_id, logged_at, title, amount::float8, currency, expense_type, category, input_method, created_at
		FROM public.expense_logs
		WHERE user_id = $1 AND expense_type = 'investment' AND logged_at >= $2 AND logged_at < $3
		ORDER BY logged_at DESC
	`, userID, monthStart.UTC(), monthEnd.UTC())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load investments")
		return
	}
	defer invRows.Close()

	investments := make([]models.ExpenseLog, 0)
	var mtdInvested float64
	for invRows.Next() {
		var e models.ExpenseLog
		if invRows.Scan(
			&e.ID, &e.UserID, &e.LoggedAt, &e.Title, &e.Amount,
			&e.Currency, &e.ExpenseType, &e.Category, &e.InputMethod, &e.CreatedAt,
		) == nil {
			mtdInvested += e.Amount
			investments = append(investments, e)
		}
	}

	incRows, err := h.pool.Query(ctx, `
		SELECT id, user_id, logged_at, title, amount::float8, currency, source_type, created_at
		FROM public.income_logs
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
		ORDER BY logged_at DESC
	`, userID, monthStart.UTC(), monthEnd.UTC())
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load income logs")
		return
	}
	defer incRows.Close()

	incomes := make([]models.IncomeLog, 0)
	var mtdIncome float64
	for incRows.Next() {
		var inc models.IncomeLog
		if incRows.Scan(
			&inc.ID, &inc.UserID, &inc.LoggedAt, &inc.Title,
			&inc.Amount, &inc.Currency, &inc.SourceType, &inc.CreatedAt,
		) == nil {
			mtdIncome += inc.Amount
			incomes = append(incomes, inc)
		}
	}

	// Investment streak across last 60 days.
	streakRows, _ := h.pool.Query(ctx, `
		SELECT DISTINCT to_char(logged_at AT TIME ZONE $2, 'YYYY-MM-DD')
		FROM public.expense_logs
		WHERE user_id = $1 AND expense_type = 'investment' AND logged_at >= NOW() - INTERVAL '60 days'
	`, userID, tz)
	var streakDates []string
	if streakRows != nil {
		defer streakRows.Close()
		for streakRows.Next() {
			var d string
			if streakRows.Scan(&d) == nil {
				streakDates = append(streakDates, d)
			}
		}
	}
	streak := projection.ComputeStreakDays(streakDates, nowLocal.Format("2006-01-02"))

	pct := 0.0
	if savingsTarget > 0 {
		pct = math.Round((mtdInvested/savingsTarget)*1000) / 10
	}

	writeJSON(w, http.StatusOK, models.WealthGrowthResponse{
		Month:                monthStr,
		Currency:             currency,
		MonthlySavingsTarget: savingsTarget,
		MTDInvested:          math.Round(mtdInvested*100) / 100,
		MTDIncome:            math.Round(mtdIncome*100) / 100,
		TargetProgressPct:    pct,
		InvestmentStreakDays: streak,
		Investments:          investments,
		Incomes:              incomes,
	})
}

// CreateInvestment handles POST /api/investments.
// Inserts into expense_logs with expense_type='investment' (single source of truth).
func (h *WealthGrowthHandler) CreateInvestment(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req models.CreateInvestmentRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	title := strings.TrimSpace(req.Title)
	if title == "" {
		writeError(w, http.StatusBadRequest, "title is required")
		return
	}
	if req.Amount <= 0 {
		writeError(w, http.StatusBadRequest, "amount must be greater than 0")
		return
	}
	category := strings.ToLower(strings.TrimSpace(req.Category))
	if category == "" || !service.IsValidCategory(category) {
		category = "investment"
	}

	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	currency, tz := lookupUserContext(ctx, h.pool, userID)
	loc := loadLocation(tz)
	loggedAt := time.Now().UTC()
	if req.LoggedAt != nil {
		loggedAt = req.LoggedAt.UTC()
	}
	summaryDate := loggedAt.In(loc).Format("2006-01-02")

	tx, err := h.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var saved models.ExpenseLog
	err = tx.QueryRow(ctx, `
		INSERT INTO public.expense_logs (
			user_id, logged_at, title, amount, currency, expense_type, category, input_method
		) VALUES ($1, $2, $3, $4, $5, 'investment', $6, 'manual')
		RETURNING id, user_id, logged_at, title, amount::float8, currency, expense_type, category, input_method, created_at
	`, userID, loggedAt, title, math.Round(req.Amount*100)/100, currency, category).Scan(
		&saved.ID, &saved.UserID, &saved.LoggedAt, &saved.Title, &saved.Amount,
		&saved.Currency, &saved.ExpenseType, &saved.Category, &saved.InputMethod, &saved.CreatedAt,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save investment")
		return
	}

	var delta service.DailySummaryDelta
	delta.AddExpense("investment", saved.Amount)
	if err := applyDailySummaryDelta(ctx, tx, userID, summaryDate, delta); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update daily summary")
		return
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit investment")
		return
	}

	if h.dashboard != nil {
		h.dashboard.RefreshWealthCache(ctx, userID, summaryDate)
	}

	writeJSON(w, http.StatusCreated, saved)
}

// CreateIncome handles POST /api/income.
func (h *WealthGrowthHandler) CreateIncome(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req models.CreateIncomeRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	title := strings.TrimSpace(req.Title)
	if title == "" {
		writeError(w, http.StatusBadRequest, "title is required")
		return
	}
	if req.Amount <= 0 {
		writeError(w, http.StatusBadRequest, "amount must be greater than 0")
		return
	}
	src := strings.ToLower(strings.TrimSpace(req.SourceType))
	if !service.IsValidIncomeSource(src) {
		src = "other"
	}

	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	currency, tz := lookupUserContext(ctx, h.pool, userID)
	loc := loadLocation(tz)
	loggedAt := time.Now().UTC()
	if req.LoggedAt != nil {
		loggedAt = req.LoggedAt.UTC()
	}
	summaryDate := loggedAt.In(loc).Format("2006-01-02")

	tx, err := h.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var saved models.IncomeLog
	err = tx.QueryRow(ctx, `
		INSERT INTO public.income_logs (user_id, logged_at, title, amount, currency, source_type)
		VALUES ($1, $2, $3, $4, $5, $6)
		RETURNING id, user_id, logged_at, title, amount::float8, currency, source_type, created_at
	`, userID, loggedAt, title, math.Round(req.Amount*100)/100, currency, src).Scan(
		&saved.ID, &saved.UserID, &saved.LoggedAt, &saved.Title,
		&saved.Amount, &saved.Currency, &saved.SourceType, &saved.CreatedAt,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save income")
		return
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO public.daily_summaries (user_id, summary_date, income_total)
		VALUES ($1, $2::date, $3)
		ON CONFLICT (user_id, summary_date) DO UPDATE SET
			income_total = GREATEST(0, public.daily_summaries.income_total + $3)
	`, userID, summaryDate, saved.Amount)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update daily summary")
		return
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit income")
		return
	}

	writeJSON(w, http.StatusCreated, saved)
}

// DeleteIncome handles DELETE /api/income/{id}.
func (h *WealthGrowthHandler) DeleteIncome(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	incomeID := strings.TrimSpace(chi.URLParam(r, "id"))
	if incomeID == "" {
		writeError(w, http.StatusBadRequest, "income id is required")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	_, tz := lookupUserContext(ctx, h.pool, userID)
	loc := loadLocation(tz)

	tx, err := h.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var loggedAt time.Time
	var amount float64
	err = tx.QueryRow(ctx, `
		DELETE FROM public.income_logs
		WHERE id = $1 AND user_id = $2
		RETURNING logged_at, amount::float8
	`, incomeID, userID).Scan(&loggedAt, &amount)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "income entry not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to delete income entry")
		return
	}

	summaryDate := loggedAt.In(loc).Format("2006-01-02")
	_, err = tx.Exec(ctx, `
		UPDATE public.daily_summaries
		SET income_total = GREATEST(0, income_total - $3)
		WHERE user_id = $1 AND summary_date = $2::date
	`, userID, summaryDate, amount)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update daily summary")
		return
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit income deletion")
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"deleted": incomeID})
}
