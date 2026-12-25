package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"strings"
	"time"

	"github.com/go-chi/chi/v5"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"health-wealth/backend/internal/middleware"
	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/service"
	"health-wealth/backend/internal/storage"
)

type MealsHandler struct {
	pool      *pgxpool.Pool
	storage   storage.PhotoStorage
	dashboard *DashboardHandler
}

func NewMealsHandler(pool *pgxpool.Pool, photoStorage storage.PhotoStorage, dash *DashboardHandler) *MealsHandler {
	return &MealsHandler{pool: pool, storage: photoStorage, dashboard: dash}
}

// List handles GET /api/meals?date=YYYY-MM-DD.
func (h *MealsHandler) List(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	_, tz := lookupUserContext(ctx, h.pool, userID)
	dateStr, startUTC, endUTC, err := resolveQueryDate(r.URL.Query().Get("date"), tz)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	rows, err := h.pool.Query(ctx, `
		SELECT id, user_id, logged_at, meal_type, items, total_calories,
		       photo_storage_path, input_method, linked_expense_id, created_at
		FROM public.meal_logs
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
		ORDER BY logged_at ASC
	`, userID, startUTC, endUTC)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load meals")
		return
	}
	defer rows.Close()

	meals := make([]models.MealLog, 0)
	totalCalories := 0

	for rows.Next() {
		var m models.MealLog
		var rawItems []byte
		if err := rows.Scan(
			&m.ID, &m.UserID, &m.LoggedAt, &m.MealType, &rawItems, &m.TotalCalories,
			&m.PhotoStoragePath, &m.InputMethod, &m.LinkedExpenseID, &m.CreatedAt,
		); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to read meal row")
			return
		}
		_ = json.Unmarshal(rawItems, &m.Items)
		if m.Items == nil {
			m.Items = []models.MealItem{}
		}
		if m.PhotoStoragePath != nil && *m.PhotoStoragePath != "" && h.storage != nil {
			if signed, err := h.storage.GetSignedURL(ctx, *m.PhotoStoragePath); err == nil && signed != "" {
				m.PhotoURL = &signed
			}
		}
		totalCalories += m.TotalCalories
		meals = append(meals, m)
	}

	writeJSON(w, http.StatusOK, models.MealsListResponse{
		Date:          dateStr,
		Meals:         meals,
		TotalCalories: totalCalories,
	})
}

// Update handles PATCH /api/meals/{id}.
func (h *MealsHandler) Update(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	mealID := strings.TrimSpace(chi.URLParam(r, "id"))
	if mealID == "" {
		writeError(w, http.StatusBadRequest, "meal id is required")
		return
	}

	var req models.UpdateMealRequest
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

	var current models.MealLog
	var rawItems []byte
	err = tx.QueryRow(ctx, `
		SELECT id, user_id, logged_at, meal_type, items, total_calories,
		       photo_storage_path, input_method, linked_expense_id, created_at
		FROM public.meal_logs
		WHERE id = $1 AND user_id = $2
		FOR UPDATE
	`, mealID, userID).Scan(
		&current.ID, &current.UserID, &current.LoggedAt, &current.MealType, &rawItems,
		&current.TotalCalories, &current.PhotoStoragePath, &current.InputMethod,
		&current.LinkedExpenseID, &current.CreatedAt,
	)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "meal not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to fetch meal")
		return
	}
	_ = json.Unmarshal(rawItems, &current.Items)
	if current.Items == nil {
		current.Items = []models.MealItem{}
	}

	oldCalories := current.TotalCalories

	if req.MealType != nil {
		if !service.IsValidMealType(*req.MealType) {
			writeError(w, http.StatusBadRequest, "invalid meal_type")
			return
		}
		current.MealType = strings.ToLower(strings.TrimSpace(*req.MealType))
	}
	if req.Items != nil {
		current.Items = *req.Items
		if req.TotalCalories == nil {
			current.TotalCalories = service.SumMealItems(current.Items)
		}
	}
	if req.TotalCalories != nil {
		if *req.TotalCalories < 0 {
			writeError(w, http.StatusBadRequest, "total_calories cannot be negative")
			return
		}
		current.TotalCalories = *req.TotalCalories
	}

	itemsJSON, err := json.Marshal(current.Items)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to encode meal items")
		return
	}

	_, err = tx.Exec(ctx, `
		UPDATE public.meal_logs
		SET meal_type = $3, items = $4::jsonb, total_calories = $5
		WHERE id = $1 AND user_id = $2
	`, mealID, userID, current.MealType, string(itemsJSON), current.TotalCalories)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update meal")
		return
	}

	calDelta := current.TotalCalories - oldCalories
	if calDelta != 0 {
		summaryDate := current.LoggedAt.In(loc).Format("2006-01-02")
		if err := applyDailySummaryDelta(ctx, tx, userID, summaryDate, service.DailySummaryDelta{
			CaloriesIn: calDelta,
		}); err != nil {
			writeError(w, http.StatusInternalServerError, "failed to update daily summary")
			return
		}
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit meal update")
		return
	}

	if h.dashboard != nil {
		h.dashboard.RefreshHealthCache(ctx, userID, current.LoggedAt.In(loc).Format("2006-01-02"))
	}

	if current.PhotoStoragePath != nil && *current.PhotoStoragePath != "" && h.storage != nil {
		if signed, err := h.storage.GetSignedURL(ctx, *current.PhotoStoragePath); err == nil && signed != "" {
			current.PhotoURL = &signed
		}
	}

	writeJSON(w, http.StatusOK, current)
}

// Delete handles DELETE /api/meals/{id}.
func (h *MealsHandler) Delete(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	mealID := strings.TrimSpace(chi.URLParam(r, "id"))
	if mealID == "" {
		writeError(w, http.StatusBadRequest, "meal id is required")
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
	var totalCalories int
	var photoPath *string
	err = tx.QueryRow(ctx, `
		DELETE FROM public.meal_logs
		WHERE id = $1 AND user_id = $2
		RETURNING logged_at, total_calories, photo_storage_path
	`, mealID, userID).Scan(&loggedAt, &totalCalories, &photoPath)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "meal not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to delete meal")
		return
	}

	summaryDate := loggedAt.In(loc).Format("2006-01-02")
	if err := applyDailySummaryDelta(ctx, tx, userID, summaryDate, service.DailySummaryDelta{
		CaloriesIn: -totalCalories,
	}); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update daily summary")
		return
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit meal deletion")
		return
	}

	// Best-effort cleanup of the private meal photo object after DB commit.
	cleanupPhoto(ctx, h.storage, photoPath)

	if h.dashboard != nil {
		h.dashboard.RefreshHealthCache(ctx, userID, summaryDate)
	}

	writeJSON(w, http.StatusOK, map[string]string{"deleted": mealID})
}
