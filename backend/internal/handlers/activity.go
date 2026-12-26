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
)

type ActivityHandler struct {
	pool      *pgxpool.Pool
	dashboard *DashboardHandler
}

func NewActivityHandler(pool *pgxpool.Pool, dash *DashboardHandler) *ActivityHandler {
	return &ActivityHandler{pool: pool, dashboard: dash}
}

// SyncSteps handles POST /api/activity/steps/sync.
// Uses GREATEST(existing_steps, incoming_steps) so duplicate syncs never double-count.
func (h *ActivityHandler) SyncSteps(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req models.StepsSyncRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if req.Steps < 0 {
		writeError(w, http.StatusBadRequest, "steps must be non-negative")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	_, tz := lookupUserContext(ctx, h.pool, userID)
	dateStr, startUTC, endUTC, err := resolveQueryDate(req.Date, tz)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	weightKg := lookupUserWeightKg(ctx, h.pool, userID)

	tx, err := h.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var prevSteps int
	_ = tx.QueryRow(ctx, `
		SELECT steps FROM public.daily_summaries
		WHERE user_id = $1 AND summary_date = $2::date
	`, userID, dateStr).Scan(&prevSteps)

	mergedSteps := service.MergeCumulativeSteps(prevSteps, req.Steps)
	stepCalories := service.CalculateStepCalories(mergedSteps, weightKg)

	var workoutCalories int
	_ = tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(calories_burned), 0)
		FROM public.workout_logs
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
	`, userID, startUTC, endUTC).Scan(&workoutCalories)

	totalActive := stepCalories + workoutCalories

	_, err = tx.Exec(ctx, `
		INSERT INTO public.daily_summaries (user_id, summary_date, steps, calories_burned_active)
		VALUES ($1, $2::date, $3, $4)
		ON CONFLICT (user_id, summary_date) DO UPDATE SET
			steps = GREATEST(public.daily_summaries.steps, EXCLUDED.steps),
			calories_burned_active = EXCLUDED.calories_burned_active
	`, userID, dateStr, mergedSteps, totalActive)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to sync steps")
		return
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit step sync")
		return
	}

	// Refresh Health projection copy only when steps rose by >= 500.
	if h.dashboard != nil && (mergedSteps-prevSteps) >= 500 {
		h.dashboard.RefreshHealthCache(ctx, userID, dateStr)
	}

	writeJSON(w, http.StatusOK, models.StepsSyncResponse{
		Date:                dateStr,
		Steps:               mergedSteps,
		StepCalories:        stepCalories,
		WorkoutCalories:     workoutCalories,
		TotalActiveCalories: totalActive,
	})
}

// ListWorkouts handles GET /api/workouts?date=YYYY-MM-DD.
func (h *ActivityHandler) ListWorkouts(w http.ResponseWriter, r *http.Request) {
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

	weightKg := lookupUserWeightKg(ctx, h.pool, userID)

	rows, err := h.pool.Query(ctx, `
		SELECT id, user_id, logged_at, workout_type, duration_mins, calories_burned, is_post_meal_walk, steps, created_at
		FROM public.workout_logs
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
		ORDER BY logged_at DESC
	`, userID, startUTC, endUTC)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load workouts")
		return
	}
	defer rows.Close()

	workouts := make([]models.WorkoutLog, 0)
	workoutCalories := 0
	for rows.Next() {
		var item models.WorkoutLog
		if rows.Scan(
			&item.ID, &item.UserID, &item.LoggedAt, &item.WorkoutType,
			&item.DurationMins, &item.CaloriesBurned, &item.IsPostMealWalk,
			&item.Steps, &item.CreatedAt,
		) == nil {
			workoutCalories += item.CaloriesBurned
			workouts = append(workouts, item)
		}
	}

	var steps, comboCount int
	_ = h.pool.QueryRow(ctx, `
		SELECT steps, post_meal_walk_combo_count
		FROM public.daily_summaries
		WHERE user_id = $1 AND summary_date = $2::date
	`, userID, dateStr).Scan(&steps, &comboCount)

	stepCalories := service.CalculateStepCalories(steps, weightKg)

	writeJSON(w, http.StatusOK, models.WorkoutsListResponse{
		Date:                   dateStr,
		Workouts:               workouts,
		Steps:                  steps,
		StepCalories:           stepCalories,
		WorkoutCalories:        workoutCalories,
		TotalActiveCalories:    stepCalories + workoutCalories,
		PostMealWalkComboCount: comboCount,
	})
}

// CreateWorkout handles POST /api/workouts.
func (h *ActivityHandler) CreateWorkout(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req models.CreateWorkoutRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}
	if req.DurationMins <= 0 {
		writeError(w, http.StatusBadRequest, "duration_mins must be greater than 0")
		return
	}

	workoutType := service.NormalizeWorkoutType(req.WorkoutType)
	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	_, tz := lookupUserContext(ctx, h.pool, userID)
	loc := loadLocation(tz)
	weightKg := lookupUserWeightKg(ctx, h.pool, userID)

	loggedAt := time.Now().UTC()
	if req.LoggedAt != nil {
		loggedAt = req.LoggedAt.UTC()
	}
	summaryDate := loggedAt.In(loc).Format("2006-01-02")
	dayStart, _ := time.ParseInLocation("2006-01-02", summaryDate, loc)
	dayEnd := dayStart.AddDate(0, 0, 1)

	calories := req.CaloriesBurned
	if calories <= 0 {
		calories = service.CalculateWorkoutCalories(workoutType, req.DurationMins, weightKg)
	}

	steps := req.Steps
	if steps < 0 {
		steps = 0
	}

	// Check 90-minute post-meal combo eligibility.
	comboUnlocked := false
	if req.IsPostMealWalk {
		var lastMealAt time.Time
		if err := h.pool.QueryRow(ctx, `
			SELECT logged_at FROM public.meal_logs
			WHERE user_id = $1 AND logged_at <= $2
			ORDER BY logged_at DESC
			LIMIT 1
		`, userID, loggedAt.Add(5*time.Minute)).Scan(&lastMealAt); err == nil {
			comboUnlocked = service.IsPostMealComboEligible(lastMealAt, loggedAt)
		}
	}

	tx, err := h.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var saved models.WorkoutLog
	err = tx.QueryRow(ctx, `
		INSERT INTO public.workout_logs (
			user_id, logged_at, workout_type, duration_mins, calories_burned, is_post_meal_walk, steps
		) VALUES ($1, $2, $3, $4, $5, $6, $7)
		RETURNING id, user_id, logged_at, workout_type, duration_mins, calories_burned, is_post_meal_walk, steps, created_at
	`, userID, loggedAt, workoutType, req.DurationMins, calories, req.IsPostMealWalk, steps).Scan(
		&saved.ID, &saved.UserID, &saved.LoggedAt, &saved.WorkoutType,
		&saved.DurationMins, &saved.CaloriesBurned, &saved.IsPostMealWalk,
		&saved.Steps, &saved.CreatedAt,
	)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save workout")
		return
	}

	var curSteps int
	_ = tx.QueryRow(ctx, `
		SELECT steps FROM public.daily_summaries
		WHERE user_id = $1 AND summary_date = $2::date
	`, userID, summaryDate).Scan(&curSteps)
	newSteps := service.MergeCumulativeSteps(curSteps, curSteps+steps)
	if steps == 0 {
		newSteps = curSteps
	}

	var totalWorkoutCals int
	_ = tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(calories_burned), 0)
		FROM public.workout_logs
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
	`, userID, dayStart.UTC(), dayEnd.UTC()).Scan(&totalWorkoutCals)

	totalActive := service.CalculateStepCalories(newSteps, weightKg) + totalWorkoutCals
	comboInc := 0
	if comboUnlocked {
		comboInc = 1
	}

	var comboCount int
	err = tx.QueryRow(ctx, `
		INSERT INTO public.daily_summaries (
			user_id, summary_date, steps, calories_burned_active, post_meal_walk_combo_count
		) VALUES ($1, $2::date, $3, $4, $5)
		ON CONFLICT (user_id, summary_date) DO UPDATE SET
			steps = GREATEST(public.daily_summaries.steps, EXCLUDED.steps),
			calories_burned_active = EXCLUDED.calories_burned_active,
			post_meal_walk_combo_count = public.daily_summaries.post_meal_walk_combo_count + $5
		RETURNING post_meal_walk_combo_count
	`, userID, summaryDate, newSteps, totalActive, comboInc).Scan(&comboCount)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update daily summary")
		return
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit workout")
		return
	}

	if h.dashboard != nil {
		h.dashboard.RefreshHealthCache(ctx, userID, summaryDate)
	}

	writeJSON(w, http.StatusCreated, models.CreateWorkoutResponse{
		Workout:                saved,
		ComboUnlocked:          comboUnlocked,
		PostMealWalkComboCount: comboCount,
		TotalActiveCalories:    totalActive,
	})
}

// DeleteWorkout handles DELETE /api/workouts/{id}.
func (h *ActivityHandler) DeleteWorkout(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	workoutID := strings.TrimSpace(chi.URLParam(r, "id"))
	if workoutID == "" {
		writeError(w, http.StatusBadRequest, "workout id is required")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	_, tz := lookupUserContext(ctx, h.pool, userID)
	loc := loadLocation(tz)
	weightKg := lookupUserWeightKg(ctx, h.pool, userID)

	tx, err := h.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var loggedAt time.Time
	var isPostMeal bool
	err = tx.QueryRow(ctx, `
		DELETE FROM public.workout_logs
		WHERE id = $1 AND user_id = $2
		RETURNING logged_at, is_post_meal_walk
	`, workoutID, userID).Scan(&loggedAt, &isPostMeal)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "workout not found")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to delete workout")
		return
	}

	summaryDate := loggedAt.In(loc).Format("2006-01-02")
	dayStart, _ := time.ParseInLocation("2006-01-02", summaryDate, loc)
	dayEnd := dayStart.AddDate(0, 0, 1)

	var totalWorkoutCals int
	_ = tx.QueryRow(ctx, `
		SELECT COALESCE(SUM(calories_burned), 0)
		FROM public.workout_logs
		WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3
	`, userID, dayStart.UTC(), dayEnd.UTC()).Scan(&totalWorkoutCals)

	var curSteps int
	_ = tx.QueryRow(ctx, `
		SELECT steps FROM public.daily_summaries
		WHERE user_id = $1 AND summary_date = $2::date
	`, userID, summaryDate).Scan(&curSteps)

	comboDec := 0
	if isPostMeal {
		comboDec = 1
	}
	totalActive := service.CalculateStepCalories(curSteps, weightKg) + totalWorkoutCals

	_, err = tx.Exec(ctx, `
		UPDATE public.daily_summaries
		SET calories_burned_active = $3,
		    post_meal_walk_combo_count = GREATEST(0, post_meal_walk_combo_count - $4)
		WHERE user_id = $1 AND summary_date = $2::date
	`, userID, summaryDate, totalActive, comboDec)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update daily summary")
		return
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit workout deletion")
		return
	}

	if h.dashboard != nil {
		h.dashboard.RefreshHealthCache(ctx, userID, summaryDate)
	}

	writeJSON(w, http.StatusOK, map[string]string{"deleted": workoutID})
}

func lookupUserWeightKg(ctx context.Context, pool *pgxpool.Pool, userID string) float64 {
	var w float64
	if err := pool.QueryRow(ctx, `SELECT weight_kg::float8 FROM public.health_baselines WHERE user_id = $1`, userID).Scan(&w); err == nil && w > 0 {
		return w
	}
	return 70.0
}
