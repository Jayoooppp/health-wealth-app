package handlers

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"

	"health-wealth/backend/internal/middleware"
	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/service"
)

type ProfileHandler struct {
	pool      *pgxpool.Pool
	dashboard *DashboardHandler
}

func NewProfileHandler(pool *pgxpool.Pool, dash ...*DashboardHandler) *ProfileHandler {
	var d *DashboardHandler
	if len(dash) > 0 {
		d = dash[0]
	}
	return &ProfileHandler{pool: pool, dashboard: d}
}

// GetMe returns the authenticated user's profile, baselines, and onboarding flag.
// If this is the user's first login, a minimal user_profiles row is auto-created.
func (h *ProfileHandler) GetMe(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	// Ensure minimal profile exists on first login.
	_, err := h.pool.Exec(ctx, `
		INSERT INTO public.user_profiles (id)
		VALUES ($1)
		ON CONFLICT (id) DO NOTHING
	`, userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to initialize user profile")
		return
	}

	resp, err := fetchMe(ctx, h.pool, userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load profile")
		return
	}

	writeJSON(w, http.StatusOK, resp)
}

// CompleteOnboarding validates onboarding inputs, computes deterministic targets,
// upserts user_profiles, health_baselines, and wealth_baselines inside a single
// DB transaction, sets onboarding_completed = true, and returns the full profile.
func (h *ProfileHandler) CompleteOnboarding(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req models.OnboardingRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	// Normalize defaults.
	req.DisplayName = strings.TrimSpace(req.DisplayName)
	if req.DisplayName == "" {
		writeError(w, http.StatusBadRequest, "display_name is required")
		return
	}
	if req.NotificationTone == "" {
		req.NotificationTone = "gentle_coach"
	}
	if req.NotificationTone != "gentle_coach" && req.NotificationTone != "playful_roast" {
		writeError(w, http.StatusBadRequest, "notification_tone must be 'gentle_coach' or 'playful_roast'")
		return
	}
	if req.Timezone == "" {
		req.Timezone = "Asia/Kolkata"
	}
	if req.Currency == "" {
		req.Currency = "INR"
	}

	activeStart, err := normalizeTimeOrDefault(req.ActiveHoursStart, "08:00:00")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid active_hours_start (expected HH:MM)")
		return
	}
	activeEnd, err := normalizeTimeOrDefault(req.ActiveHoursEnd, "22:00:00")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid active_hours_end (expected HH:MM)")
		return
	}
	eodTime, err := normalizeTimeOrDefault(req.EODSummaryTime, "21:30:00")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid eod_summary_time (expected HH:MM)")
		return
	}
	breakfastTime, err := normalizeTimeOrDefault(req.BreakfastTime, "08:30:00")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid breakfast_time (expected HH:MM)")
		return
	}
	lunchTime, err := normalizeTimeOrDefault(req.LunchTime, "13:00:00")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid lunch_time (expected HH:MM)")
		return
	}
	dinnerTime, err := normalizeTimeOrDefault(req.DinnerTime, "20:00:00")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid dinner_time (expected HH:MM)")
		return
	}

	// Validate wealth non-negative amounts.
	if req.MonthlyIncome < 0 || req.MonthlyFixedEssentials < 0 ||
		req.MonthlySavingsTarget < 0 || req.MonthlyDiscretionaryLimit < 0 ||
		req.CurrentSavings < 0 {
		writeError(w, http.StatusBadRequest, "wealth amounts must be non-negative")
		return
	}

	// Deterministic calculations (pure Go — zero AI).
	bmr, err := service.CalculateBMR(req.WeightKg, req.HeightCm, req.Age, req.Gender)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	dailyCalories, err := service.CalculateDailyCalorieTarget(bmr, req.ActivityLevel, req.WeightKg, req.TargetWeightKg)
	if err != nil {
		writeError(w, http.StatusBadRequest, err.Error())
		return
	}
	dailySafeSpend := service.CalculateDailySafeSpendLimit(
		req.MonthlyIncome,
		req.MonthlyFixedEssentials,
		req.MonthlySavingsTarget,
		req.MonthlyDiscretionaryLimit,
	)

	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	tx, err := h.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()

	_, err = tx.Exec(ctx, `
		INSERT INTO public.user_profiles (
			id, display_name, onboarding_completed, notification_tone,
			active_hours_start, active_hours_end, eod_summary_time, timezone
		) VALUES ($1, $2, TRUE, $3, $4::time, $5::time, $6::time, $7)
		ON CONFLICT (id) DO UPDATE SET
			display_name = EXCLUDED.display_name,
			onboarding_completed = TRUE,
			notification_tone = EXCLUDED.notification_tone,
			active_hours_start = EXCLUDED.active_hours_start,
			active_hours_end = EXCLUDED.active_hours_end,
			eod_summary_time = EXCLUDED.eod_summary_time,
			timezone = EXCLUDED.timezone
	`, userID, req.DisplayName, req.NotificationTone, activeStart, activeEnd, eodTime, req.Timezone)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save user profile")
		return
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO public.health_baselines (
			user_id, weight_kg, height_cm, age, gender, target_weight_kg,
			activity_level, bmr_calories, daily_calorie_target,
			breakfast_time, lunch_time, dinner_time
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::time, $11::time, $12::time)
		ON CONFLICT (user_id) DO UPDATE SET
			weight_kg = EXCLUDED.weight_kg,
			height_cm = EXCLUDED.height_cm,
			age = EXCLUDED.age,
			gender = EXCLUDED.gender,
			target_weight_kg = EXCLUDED.target_weight_kg,
			activity_level = EXCLUDED.activity_level,
			bmr_calories = EXCLUDED.bmr_calories,
			daily_calorie_target = EXCLUDED.daily_calorie_target,
			breakfast_time = EXCLUDED.breakfast_time,
			lunch_time = EXCLUDED.lunch_time,
			dinner_time = EXCLUDED.dinner_time
	`, userID, req.WeightKg, req.HeightCm, req.Age, req.Gender, req.TargetWeightKg,
		req.ActivityLevel, bmr, dailyCalories, breakfastTime, lunchTime, dinnerTime)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save health baselines")
		return
	}

	_, err = tx.Exec(ctx, `
		INSERT INTO public.wealth_baselines (
			user_id, currency, monthly_income, monthly_fixed_essentials,
			monthly_savings_target, monthly_discretionary_limit,
			current_savings, daily_safe_spend_limit
		) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
		ON CONFLICT (user_id) DO UPDATE SET
			currency = EXCLUDED.currency,
			monthly_income = EXCLUDED.monthly_income,
			monthly_fixed_essentials = EXCLUDED.monthly_fixed_essentials,
			monthly_savings_target = EXCLUDED.monthly_savings_target,
			monthly_discretionary_limit = EXCLUDED.monthly_discretionary_limit,
			current_savings = EXCLUDED.current_savings,
			daily_safe_spend_limit = EXCLUDED.daily_safe_spend_limit
	`, userID, strings.ToUpper(req.Currency), req.MonthlyIncome, req.MonthlyFixedEssentials,
		req.MonthlySavingsTarget, req.MonthlyDiscretionaryLimit, req.CurrentSavings, dailySafeSpend)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save wealth baselines")
		return
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit onboarding")
		return
	}

	resp, err := fetchMe(ctx, h.pool, userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to load updated profile")
		return
	}

	writeJSON(w, http.StatusOK, resp)
}

// UpdateSettings updates profile, notification tone, schedule, and/or health &
// wealth baselines, recalculating deterministic targets whenever relevant fields change.
func (h *ProfileHandler) UpdateSettings(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req models.UpdateSettingsRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 8*time.Second)
	defer cancel()

	current, err := fetchMe(ctx, h.pool, userID)
	if err != nil {
		if errors.Is(err, pgx.ErrNoRows) {
			writeError(w, http.StatusNotFound, "user profile not found; call /api/me or /api/onboarding first")
			return
		}
		writeError(w, http.StatusInternalServerError, "failed to load current settings")
		return
	}

	// Merge profile fields.
	profile := current.Profile
	if req.DisplayName != nil {
		name := strings.TrimSpace(*req.DisplayName)
		if name == "" {
			writeError(w, http.StatusBadRequest, "display_name cannot be empty")
			return
		}
		profile.DisplayName = name
	}
	if req.NotificationTone != nil {
		if *req.NotificationTone != "gentle_coach" && *req.NotificationTone != "playful_roast" {
			writeError(w, http.StatusBadRequest, "notification_tone must be 'gentle_coach' or 'playful_roast'")
			return
		}
		profile.NotificationTone = *req.NotificationTone
	}
	if req.ActiveHoursStart != nil {
		t, err := normalizeTimeOrDefault(*req.ActiveHoursStart, "")
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid active_hours_start (expected HH:MM)")
			return
		}
		profile.ActiveHoursStart = t
	}
	if req.ActiveHoursEnd != nil {
		t, err := normalizeTimeOrDefault(*req.ActiveHoursEnd, "")
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid active_hours_end (expected HH:MM)")
			return
		}
		profile.ActiveHoursEnd = t
	}
	if req.EODSummaryTime != nil {
		t, err := normalizeTimeOrDefault(*req.EODSummaryTime, "")
		if err != nil {
			writeError(w, http.StatusBadRequest, "invalid eod_summary_time (expected HH:MM)")
			return
		}
		profile.EODSummaryTime = t
	}
	if req.Timezone != nil && strings.TrimSpace(*req.Timezone) != "" {
		profile.Timezone = strings.TrimSpace(*req.Timezone)
	}

	hasHealthUpdate := req.WeightKg != nil || req.HeightCm != nil || req.Age != nil ||
		req.Gender != nil || req.TargetWeightKg != nil || req.ActivityLevel != nil ||
		req.BreakfastTime != nil || req.LunchTime != nil || req.DinnerTime != nil

	var updatedHealth *models.HealthBaseline
	if hasHealthUpdate {
		if current.HealthBaseline == nil {
			writeError(w, http.StatusBadRequest, "complete onboarding before updating health baselines")
			return
		}
		hb := *current.HealthBaseline
		if req.WeightKg != nil {
			hb.WeightKg = *req.WeightKg
		}
		if req.HeightCm != nil {
			hb.HeightCm = *req.HeightCm
		}
		if req.Age != nil {
			hb.Age = *req.Age
		}
		if req.Gender != nil {
			hb.Gender = *req.Gender
		}
		if req.TargetWeightKg != nil {
			hb.TargetWeightKg = *req.TargetWeightKg
		}
		if req.ActivityLevel != nil {
			hb.ActivityLevel = *req.ActivityLevel
		}
		if req.BreakfastTime != nil {
			t, err := normalizeTimeOrDefault(*req.BreakfastTime, "")
			if err != nil {
				writeError(w, http.StatusBadRequest, "invalid breakfast_time (expected HH:MM)")
				return
			}
			hb.BreakfastTime = t
		}
		if req.LunchTime != nil {
			t, err := normalizeTimeOrDefault(*req.LunchTime, "")
			if err != nil {
				writeError(w, http.StatusBadRequest, "invalid lunch_time (expected HH:MM)")
				return
			}
			hb.LunchTime = t
		}
		if req.DinnerTime != nil {
			t, err := normalizeTimeOrDefault(*req.DinnerTime, "")
			if err != nil {
				writeError(w, http.StatusBadRequest, "invalid dinner_time (expected HH:MM)")
				return
			}
			hb.DinnerTime = t
		}

		bmr, err := service.CalculateBMR(hb.WeightKg, hb.HeightCm, hb.Age, hb.Gender)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		dailyCalories, err := service.CalculateDailyCalorieTarget(bmr, hb.ActivityLevel, hb.WeightKg, hb.TargetWeightKg)
		if err != nil {
			writeError(w, http.StatusBadRequest, err.Error())
			return
		}
		hb.BMRCalories = bmr
		hb.DailyCalorieTarget = dailyCalories
		updatedHealth = &hb
	}

	hasWealthUpdate := req.Currency != nil || req.MonthlyIncome != nil ||
		req.MonthlyFixedEssentials != nil || req.MonthlySavingsTarget != nil ||
		req.MonthlyDiscretionaryLimit != nil || req.CurrentSavings != nil

	var updatedWealth *models.WealthBaseline
	if hasWealthUpdate {
		if current.WealthBaseline == nil {
			writeError(w, http.StatusBadRequest, "complete onboarding before updating wealth baselines")
			return
		}
		wb := *current.WealthBaseline
		if req.Currency != nil && strings.TrimSpace(*req.Currency) != "" {
			wb.Currency = strings.ToUpper(strings.TrimSpace(*req.Currency))
		}
		if req.MonthlyIncome != nil {
			wb.MonthlyIncome = *req.MonthlyIncome
		}
		if req.MonthlyFixedEssentials != nil {
			wb.MonthlyFixedEssentials = *req.MonthlyFixedEssentials
		}
		if req.MonthlySavingsTarget != nil {
			wb.MonthlySavingsTarget = *req.MonthlySavingsTarget
		}
		if req.MonthlyDiscretionaryLimit != nil {
			wb.MonthlyDiscretionaryLimit = *req.MonthlyDiscretionaryLimit
		}
		if req.CurrentSavings != nil {
			wb.CurrentSavings = *req.CurrentSavings
		}

		if wb.MonthlyIncome < 0 || wb.MonthlyFixedEssentials < 0 ||
			wb.MonthlySavingsTarget < 0 || wb.MonthlyDiscretionaryLimit < 0 ||
			wb.CurrentSavings < 0 {
			writeError(w, http.StatusBadRequest, "wealth amounts must be non-negative")
			return
		}

		wb.DailySafeSpendLimit = service.CalculateDailySafeSpendLimit(
			wb.MonthlyIncome,
			wb.MonthlyFixedEssentials,
			wb.MonthlySavingsTarget,
			wb.MonthlyDiscretionaryLimit,
		)
		updatedWealth = &wb
	}

	tx, err := h.pool.Begin(ctx)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to start transaction")
		return
	}
	defer func() { _ = tx.Rollback(ctx) }()

	_, err = tx.Exec(ctx, `
		UPDATE public.user_profiles SET
			display_name = $2,
			notification_tone = $3,
			active_hours_start = $4::time,
			active_hours_end = $5::time,
			eod_summary_time = $6::time,
			timezone = $7
		WHERE id = $1
	`, userID, profile.DisplayName, profile.NotificationTone,
		normalizeTimeForSQL(profile.ActiveHoursStart),
		normalizeTimeForSQL(profile.ActiveHoursEnd),
		normalizeTimeForSQL(profile.EODSummaryTime),
		profile.Timezone)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to update user profile")
		return
	}

	if updatedHealth != nil {
		_, err = tx.Exec(ctx, `
			UPDATE public.health_baselines SET
				weight_kg = $2,
				height_cm = $3,
				age = $4,
				gender = $5,
				target_weight_kg = $6,
				activity_level = $7,
				bmr_calories = $8,
				daily_calorie_target = $9,
				breakfast_time = $10::time,
				lunch_time = $11::time,
				dinner_time = $12::time
			WHERE user_id = $1
		`, userID, updatedHealth.WeightKg, updatedHealth.HeightCm, updatedHealth.Age,
			updatedHealth.Gender, updatedHealth.TargetWeightKg, updatedHealth.ActivityLevel,
			updatedHealth.BMRCalories, updatedHealth.DailyCalorieTarget,
			normalizeTimeForSQL(updatedHealth.BreakfastTime),
			normalizeTimeForSQL(updatedHealth.LunchTime),
			normalizeTimeForSQL(updatedHealth.DinnerTime))
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to update health baselines")
			return
		}
	}

	if updatedWealth != nil {
		_, err = tx.Exec(ctx, `
			UPDATE public.wealth_baselines SET
				currency = $2,
				monthly_income = $3,
				monthly_fixed_essentials = $4,
				monthly_savings_target = $5,
				monthly_discretionary_limit = $6,
				current_savings = $7,
				daily_safe_spend_limit = $8
			WHERE user_id = $1
		`, userID, updatedWealth.Currency, updatedWealth.MonthlyIncome,
			updatedWealth.MonthlyFixedEssentials, updatedWealth.MonthlySavingsTarget,
			updatedWealth.MonthlyDiscretionaryLimit, updatedWealth.CurrentSavings,
			updatedWealth.DailySafeSpendLimit)
		if err != nil {
			writeError(w, http.StatusInternalServerError, "failed to update wealth baselines")
			return
		}
	}

	if err := tx.Commit(ctx); err != nil {
		writeError(w, http.StatusInternalServerError, "failed to commit settings update")
		return
	}

	resp, err := fetchMe(ctx, h.pool, userID)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to reload updated profile")
		return
	}

	// Regenerate cached projection copy when tone or relevant baselines change.
	if h.dashboard != nil {
		loc := loadLocation(profile.Timezone)
		todayStr := time.Now().In(loc).Format("2006-01-02")
		toneChanged := req.NotificationTone != nil && *req.NotificationTone != current.Profile.NotificationTone
		if toneChanged || hasHealthUpdate {
			h.dashboard.RefreshHealthCache(ctx, userID, todayStr)
		}
		if toneChanged || hasWealthUpdate {
			h.dashboard.RefreshWealthCache(ctx, userID, todayStr)
		}
	}

	writeJSON(w, http.StatusOK, resp)
}

func fetchMe(ctx context.Context, pool *pgxpool.Pool, userID string) (*models.MeResponse, error) {
	var p models.UserProfile
	err := pool.QueryRow(ctx, `
		SELECT
			id, display_name, onboarding_completed, notification_tone,
			to_char(active_hours_start, 'HH24:MI'),
			to_char(active_hours_end, 'HH24:MI'),
			to_char(eod_summary_time, 'HH24:MI'),
			timezone, created_at, updated_at
		FROM public.user_profiles
		WHERE id = $1
	`, userID).Scan(
		&p.ID, &p.DisplayName, &p.OnboardingCompleted, &p.NotificationTone,
		&p.ActiveHoursStart, &p.ActiveHoursEnd, &p.EODSummaryTime,
		&p.Timezone, &p.CreatedAt, &p.UpdatedAt,
	)
	if err != nil {
		return nil, err
	}

	resp := &models.MeResponse{
		Profile:             p,
		OnboardingCompleted: p.OnboardingCompleted,
	}

	var hb models.HealthBaseline
	err = pool.QueryRow(ctx, `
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
	if err == nil {
		resp.HealthBaseline = &hb
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}

	var wb models.WealthBaseline
	err = pool.QueryRow(ctx, `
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
	if err == nil {
		resp.WealthBaseline = &wb
	} else if !errors.Is(err, pgx.ErrNoRows) {
		return nil, err
	}

	return resp, nil
}

func normalizeTimeOrDefault(raw, fallback string) (string, error) {
	v := strings.TrimSpace(raw)
	if v == "" {
		if fallback == "" {
			return "", fmt.Errorf("empty time")
		}
		return fallback, nil
	}
	if t, err := time.Parse("15:04", v); err == nil {
		return t.Format("15:04:05"), nil
	}
	if t, err := time.Parse("15:04:05", v); err == nil {
		return t.Format("15:04:05"), nil
	}
	return "", fmt.Errorf("invalid time format: %q", v)
}

func normalizeTimeForSQL(v string) string {
	t, err := normalizeTimeOrDefault(v, "00:00:00")
	if err != nil {
		return "00:00:00"
	}
	return t
}
