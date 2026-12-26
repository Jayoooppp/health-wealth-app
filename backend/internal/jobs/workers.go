package jobs

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"math/rand"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/riverqueue/river"
	"github.com/riverqueue/river/riverdriver/riverpgxv5"
	"github.com/riverqueue/river/rivermigrate"

	"health-wealth/backend/internal/notifications"
	"health-wealth/backend/internal/service"
)

const maxNonEODNudgesPerDay = 4

// Deps bundles shared dependencies for all River workers.
type Deps struct {
	Pool   *pgxpool.Pool
	Sender notifications.PushSender
	River  *river.Client[pgx.Tx]
}

// MigrateRiver runs River's schema migrations using the provided URL
// (use Supabase Session Pooler on port 5432 if transaction pooler rejects DDL).
func MigrateRiver(ctx context.Context, migrationURL string) error {
	pool, err := pgxpool.New(ctx, migrationURL)
	if err != nil {
		return fmt.Errorf("connect river migration db: %w", err)
	}
	defer pool.Close()

	migrator, err := rivermigrate.New(riverpgxv5.New(pool), nil)
	if err != nil {
		return fmt.Errorf("create river migrator: %w", err)
	}

	_, err = migrator.Migrate(ctx, rivermigrate.DirectionUp, nil)
	if err != nil {
		return fmt.Errorf("apply river migrations: %w", err)
	}
	return nil
}

// NewRiverClient configures River with PollOnly: true for full compatibility
// with Supabase Supavisor Transaction Pooler (port 6543, no LISTEN/NOTIFY).
func NewRiverClient(ctx context.Context, pool *pgxpool.Pool, sender notifications.PushSender) (*river.Client[pgx.Tx], *Deps, error) {
	deps := &Deps{
		Pool:   pool,
		Sender: sender,
	}

	workers := river.NewWorkers()
	river.AddWorker(workers, &PostMealWalkWorker{deps: deps})
	river.AddWorker(workers, &DynamicRatioCheckWorker{deps: deps})
	river.AddWorker(workers, &EODSummaryWorker{deps: deps})
	river.AddWorker(workers, &DailyNotificationSchedulerWorker{deps: deps})

	periodicJobs := []*river.PeriodicJob{
		river.NewPeriodicJob(
			river.PeriodicInterval(60*time.Minute),
			func() (river.JobArgs, *river.InsertOpts) {
				return DailySchedulerArgs{}, nil
			},
			&river.PeriodicJobOpts{RunOnStart: false},
		),
	}

	client, err := river.NewClient(riverpgxv5.New(pool), &river.Config{
		PollOnly: true,
		Queues: map[string]river.QueueConfig{
			river.QueueDefault: {MaxWorkers: 5},
		},
		Workers:      workers,
		PeriodicJobs: periodicJobs,
	})
	if err != nil {
		return nil, nil, fmt.Errorf("init river client: %w", err)
	}

	deps.River = client
	return client, deps, nil
}

// --- Workers ---

type PostMealWalkWorker struct {
	river.WorkerDefaults[PostMealWalkArgs]
	deps *Deps
}

func (w *PostMealWalkWorker) Work(ctx context.Context, job *river.Job[PostMealWalkArgs]) error {
	return RunPostMealWalk(ctx, w.deps.Pool, w.deps.Sender, job.Args)
}

func RunPostMealWalk(ctx context.Context, pool *pgxpool.Pool, sender notifications.PushSender, args PostMealWalkArgs) error {
	tone, tz, activeStart, activeEnd, _, err := loadUserNotifSettings(ctx, pool, args.UserID)
	if err != nil {
		return err
	}
	loc := loadTZ(tz)
	nowLocal := time.Now().In(loc)

	if !service.IsWithinActiveHours(nowLocal, activeStart, activeEnd) {
		logNotification(ctx, pool, args.UserID, "post_meal_walk", "Post-meal walk", "Skipped (quiet hours)", "skipped", map[string]any{"meal_id": args.MealID})
		return nil
	}

	// Skip if user already logged a post-meal walk since this meal.
	var alreadyWalked bool
	_ = pool.QueryRow(ctx, `
		SELECT EXISTS (
			SELECT 1 FROM public.workout_logs
			WHERE user_id = $1 AND is_post_meal_walk = TRUE AND logged_at >= $2
		)
	`, args.UserID, args.LoggedAt).Scan(&alreadyWalked)
	if alreadyWalked {
		logNotification(ctx, pool, args.UserID, "post_meal_walk", "Post-meal walk", "Skipped (already walked)", "skipped", map[string]any{"meal_id": args.MealID})
		return nil
	}

	title, body := notifications.PostMealWalkCopy(tone, args.MealType)
	data := map[string]any{
		"route":   "workout",
		"action":  "start_post_meal_walk",
		"meal_id": args.MealID,
	}
	sendToUserTokens(ctx, pool, sender, args.UserID, "post_meal_walk", "reminders", title, body, data)
	return nil
}

type DynamicRatioCheckWorker struct {
	river.WorkerDefaults[DynamicRatioCheckArgs]
	deps *Deps
}

func (w *DynamicRatioCheckWorker) Work(ctx context.Context, job *river.Job[DynamicRatioCheckArgs]) error {
	return RunDynamicRatioCheck(ctx, w.deps.Pool, w.deps.Sender, job.Args)
}

func RunDynamicRatioCheck(ctx context.Context, pool *pgxpool.Pool, sender notifications.PushSender, args PostRatioOrCheckArgs) error {
	tone, tz, activeStart, activeEnd, _, err := loadUserNotifSettings(ctx, pool, args.UserID)
	if err != nil {
		return err
	}
	loc := loadTZ(tz)
	nowLocal := time.Now().In(loc)

	notifType := "random_health_check"
	if args.Domain == "wealth" {
		notifType = "random_wealth_check"
	}

	if !service.IsWithinActiveHours(nowLocal, activeStart, activeEnd) {
		logNotification(ctx, pool, args.UserID, notifType, "Ratio check", "Skipped (quiet hours)", "skipped", map[string]any{"domain": args.Domain})
		return nil
	}

	// Daily cap: max 4 non-EOD dynamic nudges per user/day.
	dayStart, _ := time.ParseInLocation("2006-01-02", nowLocal.Format("2006-01-02"), loc)
	var sentToday int
	_ = pool.QueryRow(ctx, `
		SELECT COUNT(*)
		FROM public.notification_logs
		WHERE user_id = $1
		  AND status = 'sent'
		  AND notification_type IN ('post_meal_walk', 'random_health_check', 'random_wealth_check')
		  AND sent_at >= $2
	`, args.UserID, dayStart.UTC()).Scan(&sentToday)
	if sentToday >= maxNonEODNudgesPerDay {
		logNotification(ctx, pool, args.UserID, notifType, "Ratio check", "Skipped (daily cap)", "skipped", map[string]any{"sent_today": sentToday})
		return nil
	}

	dateStr := nowLocal.Format("2006-01-02")
	var title, body string
	var route string

	if args.Domain == "wealth" {
		route = "expenses"
		var limit float64
		var currency string
		_ = pool.QueryRow(ctx, `SELECT daily_safe_spend_limit::float8, currency FROM public.wealth_baselines WHERE user_id = $1`, args.UserID).Scan(&limit, &currency)
		if currency == "" {
			currency = "INR"
		}
		var ess, opt, inv float64
		_ = pool.QueryRow(ctx, `
			SELECT essential_spend::float8, not_necessary_spend::float8, investment_spend::float8
			FROM public.daily_summaries WHERE user_id = $1 AND summary_date = $2::date
		`, args.UserID, dateStr).Scan(&ess, &opt, &inv)
		title, body = notifications.WealthRatioNudgeCopy(tone, ess+opt, limit, inv, currency)
	} else {
		route = "dashboard"
		var target int
		_ = pool.QueryRow(ctx, `SELECT daily_calorie_target FROM public.health_baselines WHERE user_id = $1`, args.UserID).Scan(&target)
		var calIn, steps int
		_ = pool.QueryRow(ctx, `
			SELECT calories_in, steps FROM public.daily_summaries WHERE user_id = $1 AND summary_date = $2::date
		`, args.UserID, dateStr).Scan(&calIn, &steps)
		title, body = notifications.HealthRatioNudgeCopy(tone, calIn, target, steps)
	}

	data := map[string]any{
		"route":  route,
		"domain": args.Domain,
	}
	sendToUserTokens(ctx, pool, sender, args.UserID, notifType, "nudges", title, body, data)
	return nil
}

type PostRatioOrCheckArgs = DynamicRatioCheckArgs

type EODSummaryWorker struct {
	river.WorkerDefaults[EODSummaryArgs]
	deps *Deps
}

func (w *EODSummaryWorker) Work(ctx context.Context, job *river.Job[EODSummaryArgs]) error {
	return RunEODSummary(ctx, w.deps.Pool, w.deps.Sender, job.Args)
}

func RunEODSummary(ctx context.Context, pool *pgxpool.Pool, sender notifications.PushSender, args EODSummaryArgs) error {
	tone, tz, _, _, _, err := loadUserNotifSettings(ctx, pool, args.UserID)
	if err != nil {
		return err
	}
	loc := loadTZ(tz)
	dateStr := args.LocalDate
	if dateStr == "" {
		dateStr = time.Now().In(loc).Format("2006-01-02")
	}

	var target int
	_ = pool.QueryRow(ctx, `SELECT daily_calorie_target FROM public.health_baselines WHERE user_id = $1`, args.UserID).Scan(&target)
	var limit float64
	var currency string
	_ = pool.QueryRow(ctx, `SELECT daily_safe_spend_limit::float8, currency FROM public.wealth_baselines WHERE user_id = $1`, args.UserID).Scan(&limit, &currency)
	if currency == "" {
		currency = "INR"
	}

	var calIn, steps int
	var ess, opt float64
	_ = pool.QueryRow(ctx, `
		SELECT calories_in, steps, essential_spend::float8, not_necessary_spend::float8
		FROM public.daily_summaries WHERE user_id = $1 AND summary_date = $2::date
	`, args.UserID, dateStr).Scan(&calIn, &steps, &ess, &opt)

	title, body := notifications.EODSummaryCopy(tone, calIn, target, ess+opt, limit, currency, steps)
	sendToUserTokens(ctx, pool, sender, args.UserID, "eod_summary", "eod_summary", title, body, map[string]any{
		"route": "dashboard",
		"type":  "eod_summary",
	})
	return nil
}

type DailyNotificationSchedulerWorker struct {
	river.WorkerDefaults[DailySchedulerArgs]
	deps *Deps
}

func (w *DailyNotificationSchedulerWorker) Work(ctx context.Context, _ *river.Job[DailySchedulerArgs]) error {
	if w.deps.River == nil {
		return nil
	}

	rows, err := w.deps.Pool.Query(ctx, `
		SELECT DISTINCT p.id, p.timezone,
		       to_char(p.active_hours_start, 'HH24:MI'),
		       to_char(p.active_hours_end, 'HH24:MI'),
		       to_char(p.eod_summary_time, 'HH24:MI')
		FROM public.user_profiles p
		INNER JOIN public.user_push_tokens t ON t.user_id = p.id
		WHERE p.onboarding_completed = TRUE
	`)
	if err != nil {
		return err
	}
	defer rows.Close()

	now := time.Now()
	for rows.Next() {
		var userID, tz, activeStart, activeEnd, eodTime string
		if rows.Scan(&userID, &tz, &activeStart, &activeEnd, &eodTime) != nil {
			continue
		}
		loc := loadTZ(tz)
		localNow := now.In(loc)
		dateStr := localNow.Format("2006-01-02")

		healthTimes, wealthTime, eodAt := PlanDailySchedule(localNow, activeStart, activeEnd, eodTime)
		for i, t := range healthTimes {
			if t.After(now) {
				_, _ = w.deps.River.Insert(ctx, DynamicRatioCheckArgs{
					UserID:    userID,
					Domain:    "health",
					LocalDate: dateStr,
					Slot:      fmt.Sprintf("health_%d", i+1),
				}, &river.InsertOpts{ScheduledAt: t.UTC()})
			}
		}
		if wealthTime.After(now) {
			_, _ = w.deps.River.Insert(ctx, DynamicRatioCheckArgs{
				UserID:    userID,
				Domain:    "wealth",
				LocalDate: dateStr,
				Slot:      "wealth_1",
			}, &river.InsertOpts{ScheduledAt: wealthTime.UTC()})
		}
		if eodAt.After(now) {
			_, _ = w.deps.River.Insert(ctx, EODSummaryArgs{
				UserID:    userID,
				LocalDate: dateStr,
			}, &river.InsertOpts{ScheduledAt: eodAt.UTC()})
		}
	}
	return nil
}

// PlanDailySchedule computes 2 randomized health check times (spaced >= 3h apart),
// 1 afternoon/evening wealth check time, and the fixed EOD summary time.
func PlanDailySchedule(localNow time.Time, activeStart, activeEnd, eodHHMM string) ([]time.Time, time.Time, time.Time) {
	loc := localNow.Location()
	y, m, d := localNow.Date()

	startH, startMin := parseHHMM(activeStart, 8, 0)
	endH, endMin := parseHHMM(activeEnd, 22, 0)
	eodH, eodMin := parseHHMM(eodHHMM, 21, 30)

	winStart := time.Date(y, m, d, startH, startMin, 0, 0, loc).Add(2 * time.Hour)
	winEnd := time.Date(y, m, d, endH, endMin, 0, 0, loc).Add(-1 * time.Hour)
	if !winEnd.After(winStart) {
		winStart = time.Date(y, m, d, 10, 0, 0, 0, loc)
		winEnd = time.Date(y, m, d, 20, 0, 0, 0, loc)
	}

	spanMins := int(winEnd.Sub(winStart).Minutes())
	if spanMins < 240 {
		h1 := winStart
		h2 := winStart.Add(3 * time.Hour)
		w1 := winStart.Add(90 * time.Minute)
		eod := time.Date(y, m, d, eodH, eodMin, 0, 0, loc)
		return []time.Time{h1, h2}, w1, eod
	}

	firstOffset := rand.Intn(spanMins/2 - 30)
	h1 := winStart.Add(time.Duration(firstOffset) * time.Minute)
	minH2 := h1.Add(3 * time.Hour)
	rem := int(winEnd.Sub(minH2).Minutes())
	if rem < 1 {
		rem = 1
	}
	h2 := minH2.Add(time.Duration(rand.Intn(rem)) * time.Minute)

	midPoint := winStart.Add(time.Duration(spanMins/2) * time.Minute)
	wRem := int(winEnd.Sub(midPoint).Minutes())
	if wRem < 1 {
		wRem = 1
	}
	w1 := midPoint.Add(time.Duration(rand.Intn(wRem)) * time.Minute)
	eod := time.Date(y, m, d, eodH, eodMin, 0, 0, loc)

	return []time.Time{h1, h2}, w1, eod
}

// --- Shared Helpers ---

func sendToUserTokens(
	ctx context.Context,
	pool *pgxpool.Pool,
	sender notifications.PushSender,
	userID, notifType, channelID, title, body string,
	data map[string]any,
) {
	if sender == nil {
		logNotification(ctx, pool, userID, notifType, title, body, "skipped", map[string]any{"reason": "sender_nil"})
		return
	}

	rows, err := pool.Query(ctx, `
		SELECT expo_push_token FROM public.user_push_tokens WHERE user_id = $1
	`, userID)
	if err != nil {
		logNotification(ctx, pool, userID, notifType, title, body, "failed", map[string]any{"error": err.Error()})
		return
	}
	defer rows.Close()

	var tokens []string
	for rows.Next() {
		var tok string
		if rows.Scan(&tok) == nil && tok != "" {
			tokens = append(tokens, tok)
		}
	}

	if len(tokens) == 0 {
		logNotification(ctx, pool, userID, notifType, title, body, "skipped", map[string]any{"reason": "no_push_tokens"})
		return
	}

	anySent := false
	for _, tok := range tokens {
		res, sendErr := sender.Send(ctx, notifications.PushMessage{
			To:        tok,
			Title:     title,
			Body:      body,
			Sound:     "default",
			ChannelID: channelID,
			Data:      data,
		})
		if res.DeviceNotRegistered {
			_, _ = pool.Exec(ctx, `DELETE FROM public.user_push_tokens WHERE expo_push_token = $1`, tok)
			log.Printf("removed stale push token for user %s", userID)
			continue
		}
		if sendErr == nil && res.Status == "sent" {
			anySent = true
		}
	}

	status := "failed"
	if anySent {
		status = "sent"
	}
	logNotification(ctx, pool, userID, notifType, title, body, status, data)
}

func logNotification(
	ctx context.Context,
	pool *pgxpool.Pool,
	userID, notifType, title, body, status string,
	metadata map[string]any,
) {
	if pool == nil {
		return
	}
	var metaJSON *string
	if metadata != nil {
		if b, err := json.Marshal(metadata); err == nil {
			s := string(b)
			metaJSON = &s
		}
	}
	_, _ = pool.Exec(ctx, `
		INSERT INTO public.notification_logs (user_id, notification_type, title, body, status, metadata)
		VALUES ($1, $2, $3, $4, $5, $6::jsonb)
	`, userID, notifType, title, body, status, metaJSON)
}

func loadUserNotifSettings(ctx context.Context, pool *pgxpool.Pool, userID string) (tone, tz, activeStart, activeEnd, eodTime string, err error) {
	err = pool.QueryRow(ctx, `
		SELECT notification_tone, timezone,
		       to_char(active_hours_start, 'HH24:MI'),
		       to_char(active_hours_end, 'HH24:MI'),
		       to_char(eod_summary_time, 'HH24:MI')
		FROM public.user_profiles
		WHERE id = $1
	`, userID).Scan(&tone, &tz, &activeStart, &activeEnd, &eodTime)
	if strings.TrimSpace(tone) == "" {
		tone = "gentle_coach"
	}
	if strings.TrimSpace(tz) == "" {
		tz = "Asia/Kolkata"
	}
	return tone, tz, activeStart, activeEnd, eodTime, err
}

func loadTZ(tz string) *time.Location {
	if loc, err := time.LoadLocation(tz); err == nil {
		return loc
	}
	if tz == "Asia/Kolkata" || tz == "Asia/Calcutta" {
		return time.FixedZone("IST", 5*3600+30*60)
	}
	return time.UTC
}

func parseHHMM(raw string, defH, defM int) (int, int) {
	v := strings.TrimSpace(raw)
	if len(v) >= 5 {
		v = v[:5]
	}
	if t, err := time.Parse("15:04", v); err == nil {
		return t.Hour(), t.Minute()
	}
	return defH, defM
}
