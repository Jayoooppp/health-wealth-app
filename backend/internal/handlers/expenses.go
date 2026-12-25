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
	"health-wealth/backend/internal/service"
)

type ExpensesHandler struct {
	pool      *pgxpool.Pool
	dashboard *DashboardHandler
}

func NewExpensesHandler(pool *pgxpool.Pool, dash *DashboardHandler) *ExpensesHandler {
	return &ExpensesHandler{pool: pool, dashboard: dash}
}

// List handles GET /api/expenses?date=YYYY-MM-DD.
func (h *ExpensesHandler) List(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	currency, tz := lookupUserContext(ctx, h.pool, userID)
	dateStr, startUTC, endUTC, err := resolveQueryDate(r.URL.Query().Get("date"), tz)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	rows, err := h.pool.Query(ctx, `
		SELECT id, user_id, logged_at, title, amount::float8, currency, expense_type, category, input_method, created_at
		FROM public.expense_logs
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
		ORDER BY logged_at DESC
	`, userID, startUTC, endUTC)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load expenses")
		return
	}
	defer rows.Close()

	expenses := make([]models.ExpenseLog, 0)
	var totals models.ExpenseTotals

	for rows.Next() {
		var e models.ExpenseLog
		if err := rows.Scan(
			&e.ID, &e.UserID, &e.LoggedAt, &e.Title, &e.Amount,
			&e.Currency, &e.ExpenseType, &e.Category, &e.InputMethod, &e.CreatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to read expense row")
			return
		}
		switch e.ExpenseType {
		case "essential":
			totals.Essential += e.Amount
		case "not_necessary":
			totals.NotNecessary += e.Amount
		case "investment":
			totals.Investment += e.Amount
		}
		totals.Total += e.Amount
		expenses = append(expenses, e)
	}

	totals.Essential = math.Round(totals.Essential*100) / 100
	totals.NotNecessary = math.Round(totals.NotNecessary*100) / 100
	totals.Investment = math.Round(totals.Investment*100) / 100
	totals.Total = math.Round(totals.Total*100) / 100

	writeJSON(w, http.StatusOK, models.ExpensesListResponse{
		Date:     dateStr,
		Currency: currency,
		Expenses: expenses,
		Totals:   totals,
	})
}

// Update handles PATCH /api/expenses/{id}.
func (h *ExpensesHandler) Update(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	expenseID := strings.TrimSpace(chi.URLParam(r, "id"))
	if expenseID == "" {
		writeError(w, http.StatusBadRequest, "expense id is required")
		return
	}

	var req models.UpdateExpenseRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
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

	var current models.ExpenseLog
	err = tx.QueryRow(ctx, `
		SELECT id, user_id, logged_at, title, amount::float8, currency, expense_type, category, input_method, created_at
		FROM public.expense_logs
		WHERE id = $1 AND user_id = $2
		FOR UPDATE
	`, expenseID, userID).Scan(
		&current.ID, &current.UserID, &current.LoggedAt, &current.Title, &current.Amount,
		&current.Currency, &current.ExpenseType, &current.Category, &current.InputMethod, &current.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "expense not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to fetch expense")
		return
	}

	oldType := current.ExpenseType
	oldAmount := current.Amount

	if req.Title != nil {
		title := strings.TrimSpace(*req.Title)
		if title == "" {
			writeError(w, http.StatusBadRequest, "title cannot be empty")
			return
		}
		current.Title = title
	}
	if req.Amount != nil {
		if *req.Amount < 0 {
			writeError(w, http.StatusBadRequest, "amount cannot be negative")
			return
		}
		current.Amount = math.Round(*req.Amount*100) / 100
	}
	if req.ExpenseType != nil {
		if !service.IsValidExpenseType(*req.ExpenseType) {
			writeError(w, http.StatusBadRequest, "invalid expense_type")
			return
		}
		current.ExpenseType = strings.ToLower(strings.TrimSpace(*req.ExpenseType))
	}
	if req.Category != nil {
		if !service.IsValidCategory(*req.Category) {
			writeError(w, http.StatusBadRequest, "invalid category")
			return
		}
		current.Category = strings.ToLower(strings.TrimSpace(*req.Category))
	}

	_, err = tx.Exec(ctx, `
		UPDATE public.expense_logs
		SET title = $3, amount = $4, expense_type = $5, category = $6
		WHERE id = $1 AND user_id = $2
	`, expenseID, userID, current.Title, current.Amount, current.ExpenseType, current.Category)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update expense")
		return
	}

	delta := service.ReconcileExpenseDelta(oldType, oldAmount, current.ExpenseType, current.Amount)
	summaryDate := current.LoggedAt.In(loc).Format("2006-01-02")
	if err := applyDailySummaryDelta(ctx, tx, userID, summaryDate, delta); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update daily summary")
		return
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit expense update")
		return
	}

	if h.dashboard != nil {
		h.dashboard.RefreshWealthCache(ctx, userID, summaryDate)
	}

	writeJSON(w, http.StatusOK, current)
}

// Delete handles DELETE /api/expenses/{id}.
func (h *ExpensesHandler) Delete(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	expenseID := strings.TrimSpace(chi.URLParam(r, "id"))
	if expenseID == "" {
		writeError(w, http.StatusBadRequest, "expense id is required")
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

	// Clear any meal_logs.linked_expense_id references first.
	if _, err := tx.Exec(ctx, `
		UPDATE public.meal_logs
		SET linked_expense_id = NULL
		WHERE user_id = $1 AND linked_expense_id = $2
	`, userID, expenseID); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to unlink meal reference")
		return
	}

	var loggedAt time.Time
	var amount float64
	var expenseType string
	err = tx.QueryRow(ctx, `
		DELETE FROM public.expense_logs
		WHERE id = $1 AND user_id = $2
		RETURNING logged_at, amount::float8, expense_type
	`, expenseID, userID).Scan(&loggedAt, &amount, &expenseType)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "expense not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to delete expense")
		return
	}

	var delta service.DailySummaryDelta
	delta.AddExpense(expenseType, -amount)
	summaryDate := loggedAt.In(loc).Format("2006-01-02")
	if err := applyDailySummaryDelta(ctx, tx, userID, summaryDate, delta); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update daily summary")
		return
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit expense deletion")
		return
	}

	if h.dashboard != nil {
		h.dashboard.RefreshWealthCache(ctx, userID, summaryDate)
	}

	writeJSON(w, http.StatusOK, map[string]string{"deleted": expenseID})
}
