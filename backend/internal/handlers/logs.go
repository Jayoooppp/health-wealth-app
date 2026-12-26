package handlers

import (
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"

	"health-wealth/backend/internal/ai"
	"health-wealth/backend/internal/jobs"
	"health-wealth/backend/internal/middleware"
	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/service"
	"health-wealth/backend/internal/storage"
)

const maxUploadBytes = 5 << 20 // 5 MB strict cap

type LogsHandler struct {
	pool      *pgxpool.Pool
	analyzer  ai.AIAnalyzer
	storage   storage.PhotoStorage
	dashboard *DashboardHandler
	river     *river.Client[pgx.Tx]
}

func NewLogsHandler(pool *pgxpool.Pool, analyzer ai.AIAnalyzer, photoStorage storage.PhotoStorage, dash *DashboardHandler, riverClient ...*river.Client[pgx.Tx]) *LogsHandler {
	var rc *river.Client[pgx.Tx]
	if len(riverClient) > 0 {
		rc = riverClient[0]
	}
	return &LogsHandler{
		pool:      pool,
		analyzer:  analyzer,
		storage:   photoStorage,
		dashboard: dash,
		river:     rc,
	}
}

// Parse handles POST /api/logs/parse (multipart/form-data).
// It NEVER persists anything to PostgreSQL or Storage. Raw audio bytes stay in
// memory for the Gemini call and are discarded immediately afterwards.
func (h *LogsHandler) Parse(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	if h.analyzer == nil {
		writeError(w, http.StatusServiceUnavailable, "AI parsing is not configured (set GEMINI_API_KEY in backend/.env)")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxUploadBytes*2)
	if err := r.ParseMultipartForm(maxUploadBytes * 2); err != nil {
		writeError(w, http.StatusBadRequest, "invalid multipart form or file exceeds 5 MB limit")
		return
	}

	inputType := strings.ToLower(strings.TrimSpace(r.FormValue("input_type")))
	if inputType != "text" && inputType != "photo" && inputType != "audio" {
		writeError(w, http.StatusBadRequest, "input_type must be 'text', 'photo', or 'audio'")
		return
	}

	text := strings.TrimSpace(r.FormValue("text"))
	var mediaBytes []byte
	var mediaMIME string

	if inputType == "photo" || inputType == "audio" {
		if b64 := strings.TrimSpace(r.FormValue("file_base64")); b64 != "" {
			if idx := strings.Index(b64, ","); idx != -1 && strings.HasPrefix(b64[:idx], "data:") {
				b64 = b64[idx+1:]
			}
			decoded, err := base64.StdEncoding.DecodeString(b64)
			if err != nil {
				writeError(w, http.StatusBadRequest, "invalid base64 media payload")
				return
			}
			if int64(len(decoded)) > maxUploadBytes {
				writeError(w, http.StatusRequestEntityTooLarge, "uploaded file exceeds 5 MB limit")
				return
			}
			mediaBytes = decoded
			mediaMIME = strings.TrimSpace(r.FormValue("file_mime"))
			if mediaMIME == "" {
				if inputType == "photo" {
					mediaMIME = http.DetectContentType(decoded)
				} else {
					mediaMIME = "audio/mp4"
				}
			}
		} else {
			file, header, err := r.FormFile("file")
			if err != nil {
				writeError(w, http.StatusBadRequest, fmt.Sprintf("file is required for input_type=%s", inputType))
				return
			}
			defer file.Close()

			limited := io.LimitReader(file, maxUploadBytes+1)
			data, err := io.ReadAll(limited)
			if err != nil {
				writeError(w, http.StatusBadRequest, "failed to read uploaded file")
				return
			}
			if int64(len(data)) > maxUploadBytes {
				writeError(w, http.StatusRequestEntityTooLarge, "uploaded file exceeds 5 MB limit")
				return
			}
			mediaBytes = data
			mediaMIME = header.Header.Get("Content-Type")
			if mediaMIME == "" || mediaMIME == "application/octet-stream" {
				if inputType == "photo" {
					mediaMIME = http.DetectContentType(data)
				} else {
					mediaMIME = "audio/mp4"
				}
			}
		}
	} else if text == "" {
		writeError(w, http.StatusBadRequest, "text is required for input_type=text")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 30*time.Second)
	defer cancel()

	currency, tz := lookupUserContext(ctx, h.pool, userID)
	loc := loadLocation(tz)
	defaultMealType := service.InferMealType(time.Now().In(loc))

	draft, err := h.analyzer.ParseLogInput(ctx, ai.ParseInput{
		InputType:       inputType,
		Text:            text,
		MediaBytes:      mediaBytes,
		MediaMIMEType:   mediaMIME,
		DefaultCurrency: currency,
		DefaultMealType: defaultMealType,
	})
	// Explicitly drop reference to raw audio/photo bytes right after the AI call.
	mediaBytes = nil

	if err != nil {
		writeError(w, http.StatusBadGateway, fmt.Sprintf("failed to parse input: %v", err))
		return
	}

	writeJSON(w, http.StatusOK, draft)
}

// Confirm handles POST /api/logs/confirm (multipart/form-data).
// Atomically uploads any attached meal photo, inserts expense_logs + meal_logs,
// and increments daily_summaries in the user's timezone.
func (h *LogsHandler) Confirm(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	r.Body = http.MaxBytesReader(w, r.Body, maxUploadBytes*2)
	if err := r.ParseMultipartForm(maxUploadBytes * 2); err != nil {
		writeError(w, http.StatusBadRequest, "invalid multipart form or file exceeds 5 MB limit")
		return
	}

	payloadRaw := strings.TrimSpace(r.FormValue("payload"))
	if payloadRaw == "" {
		writeError(w, http.StatusBadRequest, "payload JSON field is required")
		return
	}

	var payload models.ConfirmLogPayload
	if err := json.Unmarshal([]byte(payloadRaw), &payload); err != nil {
		writeError(w, http.StatusBadRequest, "invalid payload JSON")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 15*time.Second)
	defer cancel()

	currency, tz := lookupUserContext(ctx, h.pool, userID)
	if err := service.ValidateConfirmPayload(&payload, currency); err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}

	// Optional compressed meal photo attachment (supports both file_base64 and multipart file).
	var photoBytes []byte
	var photoMIME string
	if payload.Meal != nil {
		if b64 := strings.TrimSpace(r.FormValue("photo_base64")); b64 != "" {
			if idx := strings.Index(b64, ","); idx != -1 && strings.HasPrefix(b64[:idx], "data:") {
				b64 = b64[idx+1:]
			}
			decoded, err := base64.StdEncoding.DecodeString(b64)
			if err != nil {
				writeError(w, http.StatusBadRequest, "invalid base64 photo payload")
				return
			}
			if int64(len(decoded)) > maxUploadBytes {
				writeError(w, http.StatusRequestEntityTooLarge, "photo file exceeds 5 MB limit")
				return
			}
			photoBytes = decoded
			photoMIME = http.DetectContentType(decoded)
		} else if file, header, err := r.FormFile("photo"); err == nil {
			defer file.Close()
			data, readErr := io.ReadAll(io.LimitReader(file, maxUploadBytes+1))
			if readErr != nil {
				writeError(w, http.StatusBadRequest, "failed to read photo file")
				return
			}
			if int64(len(data)) > maxUploadBytes {
				writeError(w, http.StatusRequestEntityTooLarge, "photo file exceeds 5 MB limit")
				return
			}
			photoBytes = data
			photoMIME = header.Header.Get("Content-Type")
			if photoMIME == "" || photoMIME == "application/octet-stream" {
				photoMIME = "image/jpeg"
			}
		}
	}

	var uploadedKey *string
	if len(photoBytes) > 0 && h.storage != nil {
		key, err := h.storage.UploadPhoto(ctx, userID, photoBytes, photoMIME)
		if err != nil {
			writeError(w, http.StatusBadGateway, fmt.Sprintf("failed to upload meal photo: %v", err))
			return
		}
		uploadedKey = &key
	}

	loggedAt := time.Now().UTC()
	if payload.LoggedAt != nil {
		loggedAt = payload.LoggedAt.UTC()
	}
	loc := loadLocation(tz)
	summaryDate := loggedAt.In(loc).Format("2006-01-02")

	tx, err := h.pool.Begin(ctx)
	if err != nil {
		cleanupPhoto(ctx, h.storage, uploadedKey)
		writeError(w, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()

	var delta service.DailySummaryDelta
	persistedExpenses := make([]models.ExpenseLog, 0, len(payload.Expenses))
	persistedWorkouts := make([]models.WorkoutLog, 0, len(payload.Workouts))
	persistedIncomes := make([]models.IncomeLog, 0, len(payload.Incomes))
	var linkedExpenseID *string

	for _, exp := range payload.Expenses {
		var row models.ExpenseLog
		err := tx.QueryRow(ctx, `
			INSERT INTO public.expense_logs (
				user_id, logged_at, title, amount, currency, expense_type, category, input_method
			) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
			RETURNING id, user_id, logged_at, title, amount::float8, currency, expense_type, category, input_method, created_at
		`, userID, loggedAt, exp.Title, exp.Amount, exp.Currency, exp.ExpenseType, exp.Category, payload.InputMethod).Scan(
			&row.ID, &row.UserID, &row.LoggedAt, &row.Title, &row.Amount,
			&row.Currency, &row.ExpenseType, &row.Category, &row.InputMethod, &row.CreatedAt,
		)
		if err != nil {
			cleanupPhoto(ctx, h.storage, uploadedKey)
			writeError(w, http.StatusInternalServerError, "failed to save expense log")
			return
		}
		persistedExpenses = append(persistedExpenses, row)
		delta.AddExpense(exp.ExpenseType, exp.Amount)

		if exp.IsLinkedToMeal && linkedExpenseID == nil {
			idCopy := row.ID
			linkedExpenseID = &idCopy
		}
	}

	var persistedMeal *models.MealLog
	if payload.Meal != nil {
		itemsJSON, err := json.Marshal(payload.Meal.Items)
		if err != nil {
			cleanupPhoto(ctx, h.storage, uploadedKey)
			writeError(w, http.StatusInternalServerError, "failed to encode meal items")
			return
		}

		var m models.MealLog
		var rawItems []byte
		err = tx.QueryRow(ctx, `
			INSERT INTO public.meal_logs (
				user_id, logged_at, meal_type, items, total_calories,
				photo_storage_path, input_method, linked_expense_id
			) VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)
			RETURNING id, user_id, logged_at, meal_type, items, total_calories,
			          photo_storage_path, input_method, linked_expense_id, created_at
		`, userID, loggedAt, payload.Meal.MealType, string(itemsJSON), payload.Meal.TotalCalories,
			uploadedKey, payload.InputMethod, linkedExpenseID).Scan(
			&m.ID, &m.UserID, &m.LoggedAt, &m.MealType, &rawItems, &m.TotalCalories,
			&m.PhotoStoragePath, &m.InputMethod, &m.LinkedExpenseID, &m.CreatedAt,
		)
		if err != nil {
			cleanupPhoto(ctx, h.storage, uploadedKey)
			writeError(w, http.StatusInternalServerError, "failed to save meal log")
			return
		}
		_ = json.Unmarshal(rawItems, &m.Items)
		if m.Items == nil {
			m.Items = []models.MealItem{}
		}
		persistedMeal = &m
		delta.CaloriesIn += m.TotalCalories
	}

	if err := applyDailySummaryDelta(ctx, tx, userID, summaryDate, delta); err != nil {
		cleanupPhoto(ctx, h.storage, uploadedKey)
		writeError(w, http.StatusInternalServerError, "failed to update daily summary")
		return
	}

	// Phase 4: Persist any confirmed workouts atomically.
	if len(payload.Workouts) > 0 {
		weightKg := lookupUserWeightKg(ctx, h.pool, userID)
		dayStart, _ := time.ParseInLocation("2006-01-02", summaryDate, loc)
		dayEnd := dayStart.AddDate(0, 0, 1)

		for _, wd := range payload.Workouts {
			wType := service.NormalizeWorkoutType(wd.WorkoutType)
			dur := wd.DurationMins
			if dur <= 0 {
				dur = 15
			}
			cals := wd.CaloriesBurned
			if cals <= 0 {
				cals = service.CalculateWorkoutCalories(wType, dur, weightKg)
			}
			var savedW models.WorkoutLog
			err := tx.QueryRow(ctx, `
				INSERT INTO public.workout_logs (
					user_id, logged_at, workout_type, duration_mins, calories_burned, is_post_meal_walk, steps
				) VALUES ($1, $2, $3, $4, $5, $6, $7)
				RETURNING id, user_id, logged_at, workout_type, duration_mins, calories_burned, is_post_meal_walk, steps, created_at
			`, userID, loggedAt, wType, dur, cals, wd.IsPostMealWalk, wd.Steps).Scan(
				&savedW.ID, &savedW.UserID, &savedW.LoggedAt, &savedW.WorkoutType,
				&savedW.DurationMins, &savedW.CaloriesBurned, &savedW.IsPostMealWalk,
				&savedW.Steps, &savedW.CreatedAt,
			)
			if err != nil {
				cleanupPhoto(ctx, h.storage, uploadedKey)
				writeError(w, http.StatusInternalServerError, "failed to save workout log")
				return
			}
			persistedWorkouts = append(persistedWorkouts, savedW)
		}

		var curSteps, totalWorkoutCals int
		_ = tx.QueryRow(ctx, `SELECT steps FROM public.daily_summaries WHERE user_id = $1 AND summary_date = $2::date`, userID, summaryDate).Scan(&curSteps)
		_ = tx.QueryRow(ctx, `SELECT COALESCE(SUM(calories_burned), 0) FROM public.workout_logs WHERE user_id = $1 AND logged_at >= $2 AND logged_at < $3`, userID, dayStart.UTC(), dayEnd.UTC()).Scan(&totalWorkoutCals)
		totalActive := service.CalculateStepCalories(curSteps, weightKg) + totalWorkoutCals
		_, _ = tx.Exec(ctx, `
			UPDATE public.daily_summaries SET calories_burned_active = $3
			WHERE user_id = $1 AND summary_date = $2::date
		`, userID, summaryDate, totalActive)
	}

	// Phase 4: Persist any confirmed income inflows atomically.
	for _, inc := range payload.Incomes {
		title := strings.TrimSpace(inc.Title)
		if title == "" || inc.Amount <= 0 {
			continue
		}
		src := strings.ToLower(strings.TrimSpace(inc.SourceType))
		if !service.IsValidIncomeSource(src) {
			src = "other"
		}
		cur := strings.ToUpper(strings.TrimSpace(inc.Currency))
		if cur == "" {
			cur = currency
		}
		var savedInc models.IncomeLog
		err := tx.QueryRow(ctx, `
			INSERT INTO public.income_logs (user_id, logged_at, title, amount, currency, source_type)
			VALUES ($1, $2, $3, $4, $5, $6)
			RETURNING id, user_id, logged_at, title, amount::float8, currency, source_type, created_at
		`, userID, loggedAt, title, inc.Amount, cur, src).Scan(
			&savedInc.ID, &savedInc.UserID, &savedInc.LoggedAt, &savedInc.Title,
			&savedInc.Amount, &savedInc.Currency, &savedInc.SourceType, &savedInc.CreatedAt,
		)
		if err != nil {
			cleanupPhoto(ctx, h.storage, uploadedKey)
			writeError(w, http.StatusInternalServerError, "failed to save income log")
			return
		}
		persistedIncomes = append(persistedIncomes, savedInc)
		_, _ = tx.Exec(ctx, `
			INSERT INTO public.daily_summaries (user_id, summary_date, income_total)
			VALUES ($1, $2::date, $3)
			ON CONFLICT (user_id, summary_date) DO UPDATE SET
				income_total = GREATEST(0, public.daily_summaries.income_total + $3)
		`, userID, summaryDate, savedInc.Amount)
	}

	if err := tx.Commit(ctx); err != nil {
		cleanupPhoto(ctx, h.storage, uploadedKey)
		writeError(w, http.StatusInternalServerError, "failed to commit log")
		return
	}

	// Sign photo URL after commit.
	if persistedMeal != nil && persistedMeal.PhotoStoragePath != nil && h.storage != nil {
		if signed, err := h.storage.GetSignedURL(ctx, *persistedMeal.PhotoStoragePath); err == nil && signed != "" {
			persistedMeal.PhotoURL = &signed
		}
	}

	// Refresh cached projection copy only for the affected pillar(s).
	if h.dashboard != nil {
		if persistedMeal != nil || len(persistedWorkouts) > 0 {
			h.dashboard.RefreshHealthCache(ctx, userID, summaryDate)
		}
		if len(persistedExpenses) > 0 || len(persistedIncomes) > 0 {
			h.dashboard.RefreshWealthCache(ctx, userID, summaryDate)
		}
	}

	// Phase 4: Enqueue post-meal walk (+12m) and over-limit wealth nudge (+2m).
	if h.river != nil {
		if persistedMeal != nil {
			_, _ = h.river.Insert(ctx, jobs.PostMealWalkArgs{
				UserID:   userID,
				MealID:   persistedMeal.ID,
				MealType: persistedMeal.MealType,
				LoggedAt: persistedMeal.LoggedAt,
			}, &river.InsertOpts{ScheduledAt: time.Now().UTC().Add(12 * time.Minute)})
		}

		hasNotNecessary := false
		for _, e := range persistedExpenses {
			if e.ExpenseType == "not_necessary" {
				hasNotNecessary = true
				break
			}
		}
		if hasNotNecessary {
			var spendLimit, ess, opt float64
			_ = h.pool.QueryRow(ctx, `SELECT daily_safe_spend_limit::float8 FROM public.wealth_baselines WHERE user_id = $1`, userID).Scan(&spendLimit)
			_ = h.pool.QueryRow(ctx, `SELECT essential_spend::float8, not_necessary_spend::float8 FROM public.daily_summaries WHERE user_id = $1 AND summary_date = $2::date`, userID, summaryDate).Scan(&ess, &opt)
			if spendLimit > 0 && (ess+opt) > spendLimit {
				slotHour := time.Now().UTC().Hour() / 4
				_, _ = h.river.Insert(ctx, jobs.DynamicRatioCheckArgs{
					UserID:    userID,
					Domain:    "wealth",
					LocalDate: summaryDate,
					Slot:      fmt.Sprintf("wealth_overlimit_%s_%d", summaryDate, slotHour),
				}, &river.InsertOpts{ScheduledAt: time.Now().UTC().Add(2 * time.Minute)})
			}
		}
	}

	writeJSON(w, http.StatusCreated, models.ConfirmLogResponse{
		Meal:     persistedMeal,
		Expenses: persistedExpenses,
		Workouts: persistedWorkouts,
		Incomes:  persistedIncomes,
	})
}

func applyDailySummaryDelta(
	ctx context.Context,
	tx pgx.Tx,
	userID, summaryDate string,
	delta service.DailySummaryDelta,
) error {
	_, err := tx.Exec(ctx, `
		INSERT INTO public.daily_summaries (
			user_id, summary_date, calories_in,
			essential_spend, not_necessary_spend, investment_spend
		) VALUES (
			$1, $2::date, GREATEST(0, $3),
			GREATEST(0, $4), GREATEST(0, $5), GREATEST(0, $6)
		)
		ON CONFLICT (user_id, summary_date) DO UPDATE SET
			calories_in = GREATEST(0, public.daily_summaries.calories_in + $3),
			essential_spend = GREATEST(0, public.daily_summaries.essential_spend + $4),
			not_necessary_spend = GREATEST(0, public.daily_summaries.not_necessary_spend + $5),
			investment_spend = GREATEST(0, public.daily_summaries.investment_spend + $6)
	`, userID, summaryDate, delta.CaloriesIn, delta.EssentialSpend, delta.NotNecessarySpend, delta.InvestmentSpend)
	return err
}

func lookupUserContext(ctx context.Context, pool *pgxpool.Pool, userID string) (currency string, tz string) {
	currency = "INR"
	tz = "Asia/Kolkata"
	if pool == nil {
		return currency, tz
	}

	var fetchedTZ string
	err := pool.QueryRow(ctx, `SELECT timezone FROM public.user_profiles WHERE id = $1`, userID).Scan(&fetchedTZ)
	if err == nil && strings.TrimSpace(fetchedTZ) != "" {
		tz = strings.TrimSpace(fetchedTZ)
	}

	var fetchedCur string
	err = pool.QueryRow(ctx, `SELECT currency FROM public.wealth_baselines WHERE user_id = $1`, userID).Scan(&fetchedCur)
	if err == nil && strings.TrimSpace(fetchedCur) != "" {
		currency = strings.ToUpper(strings.TrimSpace(fetchedCur))
	} else if err != nil && !errors.Is(err, pgx.ErrNoRows) {
		return currency, tz
	}
	return currency, tz
}

func loadLocation(tz string) *time.Location {
	if loc, err := time.LoadLocation(tz); err == nil {
		return loc
	}
	// Fallback for Asia/Kolkata on Windows/containers without full tzdata.
	if tz == "Asia/Kolkata" || tz == "Asia/Calcutta" {
		return time.FixedZone("IST", 5*3600+30*60)
	}
	return time.UTC
}

func resolveQueryDate(rawDate, tz string) (dateStr string, startUTC, endUTC time.Time, err error) {
	loc := loadLocation(tz)
	if strings.TrimSpace(rawDate) == "" {
		nowLocal := time.Now().In(loc)
		dateStr = nowLocal.Format("2006-01-02")
	} else {
		parsed, parseErr := time.ParseInLocation("2006-01-02", strings.TrimSpace(rawDate), loc)
		if parseErr != nil {
			return "", time.Time{}, time.Time{}, fmt.Errorf("invalid date (expected YYYY-MM-DD)")
		}
		dateStr = parsed.Format("2006-01-02")
	}

	dayStart, _ := time.ParseInLocation("2006-01-02", dateStr, loc)
	dayEnd := dayStart.AddDate(0, 0, 1)
	return dateStr, dayStart.UTC(), dayEnd.UTC(), nil
}

func cleanupPhoto(ctx context.Context, photoStorage storage.PhotoStorage, key *string) {
	if key == nil || *key == "" || photoStorage == nil {
		return
	}
	_ = photoStorage.DeletePhoto(ctx, *key)
}
