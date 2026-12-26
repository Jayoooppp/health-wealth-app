package handlers

import (
	"context"
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"

	"health-wealth/backend/internal/jobs"
	"health-wealth/backend/internal/middleware"
	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/notifications"
	"health-wealth/backend/internal/service"
)

type DevicesHandler struct {
	pool   *pgxpool.Pool
	sender notifications.PushSender
}

func NewDevicesHandler(pool *pgxpool.Pool, sender notifications.PushSender) *DevicesHandler {
	return &DevicesHandler{pool: pool, sender: sender}
}

// RegisterPushToken handles POST /api/devices/push-token.
func (h *DevicesHandler) RegisterPushToken(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req models.PushTokenRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	token := strings.TrimSpace(req.ExpoPushToken)
	if !service.IsValidExpoPushToken(token) {
		writeError(w, http.StatusBadRequest, "invalid expo_push_token format")
		return
	}

	platform := strings.ToLower(strings.TrimSpace(req.Platform))
	if platform != "android" && platform != "ios" {
		writeError(w, http.StatusBadRequest, "platform must be 'android' or 'ios'")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	_, err := h.pool.Exec(ctx, `
		INSERT INTO public.user_push_tokens (user_id, expo_push_token, platform)
		VALUES ($1, $2, $3)
		ON CONFLICT (expo_push_token) DO UPDATE SET
			user_id = EXCLUDED.user_id,
			platform = EXCLUDED.platform,
			updated_at = NOW()
	`, userID, token, platform)
	if err != nil {
		writeError(w, http.StatusInternalServerError, "failed to save push token")
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"status": "registered"})
}

// DeletePushToken handles DELETE /api/devices/push-token.
func (h *DevicesHandler) DeletePushToken(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req models.PushTokenRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	token := strings.TrimSpace(req.ExpoPushToken)
	if token == "" {
		writeError(w, http.StatusBadRequest, "expo_push_token is required")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 5*time.Second)
	defer cancel()

	_, _ = h.pool.Exec(ctx, `
		DELETE FROM public.user_push_tokens
		WHERE user_id = $1 AND expo_push_token = $2
	`, userID, token)

	writeJSON(w, http.StatusOK, map[string]string{"status": "deleted"})
}

// DevTriggerNotification handles POST /api/dev/notifications/trigger
// (mounted ONLY when APP_ENV=development).
func (h *DevicesHandler) DevTriggerNotification(w http.ResponseWriter, r *http.Request) {
	userID, ok := middleware.UserIDFromContext(r.Context())
	if !ok {
		writeError(w, http.StatusUnauthorized, "unauthorized")
		return
	}

	var req models.DevTriggerNotificationRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeError(w, http.StatusBadRequest, "invalid JSON body")
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 10*time.Second)
	defer cancel()

	var err error
	switch strings.TrimSpace(req.Type) {
	case "post_meal_walk":
		err = jobs.RunPostMealWalk(ctx, h.pool, h.sender, jobs.PostMealWalkArgs{
			UserID:   userID,
			MealID:   "dev-test",
			MealType: "meal",
			LoggedAt: time.Now().UTC(),
		})
	case "random_health_check":
		err = jobs.RunDynamicRatioCheck(ctx, h.pool, h.sender, jobs.DynamicRatioCheckArgs{
			UserID:    userID,
			Domain:    "health",
			LocalDate: time.Now().Format("2006-01-02"),
			Slot:      "dev_health",
		})
	case "random_wealth_check":
		err = jobs.RunDynamicRatioCheck(ctx, h.pool, h.sender, jobs.DynamicRatioCheckArgs{
			UserID:    userID,
			Domain:    "wealth",
			LocalDate: time.Now().Format("2006-01-02"),
			Slot:      "dev_wealth",
		})
	case "eod_summary":
		err = jobs.RunEODSummary(ctx, h.pool, h.sender, jobs.EODSummaryArgs{
			UserID:    userID,
			LocalDate: time.Now().Format("2006-01-02"),
		})
	default:
		writeError(w, http.StatusBadRequest, "type must be post_meal_walk, random_health_check, random_wealth_check, or eod_summary")
		return
	}

	if err != nil {
		writeError(w, http.StatusInternalServerError, err.Error())
		return
	}

	writeJSON(w, http.StatusOK, map[string]string{"triggered": req.Type})
}
