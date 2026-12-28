package main

import (
	"context"
	"errors"
	"log"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"

	"github.com/go-chi/chi/v5"
	chimw "github.com/go-chi/chi/v5/middleware"
	"github.com/jackc/pgx/v5"
	"github.com/riverqueue/river"

	"health-wealth/backend/internal/ai"
	"health-wealth/backend/internal/config"
	"health-wealth/backend/internal/db"
	"health-wealth/backend/internal/handlers"
	"health-wealth/backend/internal/jobs"
	"health-wealth/backend/internal/middleware"
	"health-wealth/backend/internal/notifications"
	"health-wealth/backend/internal/storage"
)

func main() {
	cfg, err := config.Load()
	if err != nil {
		log.Fatalf("config error: %v", err)
	}

	ctx := context.Background()
	pool, err := db.NewPool(ctx, cfg.DatabaseURL)
	if err != nil {
		log.Fatalf("database error: %v", err)
	}
	defer pool.Close()

	// Phase 2: Optional Gemini AI analyzer (gracefully degrades if key is unset).
	var analyzer ai.AIAnalyzer
	if cfg.GeminiAPIKey != "" {
		g, err := ai.NewGeminiAnalyzer(ctx, cfg.GeminiAPIKey, cfg.GeminiModel)
		if err != nil {
			log.Printf("warning: Gemini analyzer disabled: %v", err)
		} else {
			analyzer = g
			log.Printf("Gemini AI analyzer enabled (model: %s)", cfg.GeminiModel)
		}
	} else {
		log.Println("warning: GEMINI_API_KEY not set; /api/logs/parse will return 503 until configured")
	}

	// Phase 2: Optional Supabase S3 private photo storage.
	var photoStorage storage.PhotoStorage
	if cfg.SupabaseS3Endpoint != "" && cfg.SupabaseS3AccessKeyID != "" && cfg.SupabaseS3SecretAccessKey != "" {
		s3Store, err := storage.NewS3PhotoStorage(
			ctx,
			cfg.SupabaseS3Endpoint,
			cfg.SupabaseS3Region,
			cfg.SupabaseS3AccessKeyID,
			cfg.SupabaseS3SecretAccessKey,
			cfg.SupabaseStorageBucket,
		)
		if err != nil {
			log.Printf("warning: S3 photo storage disabled: %v", err)
		} else {
			photoStorage = s3Store
			log.Printf("Supabase S3 photo storage enabled (bucket: %s)", cfg.SupabaseStorageBucket)
		}
	} else {
		log.Println("warning: SUPABASE_S3_* not set; meal photos will not be persisted until configured")
	}

	// Phase 4: Expo Push Sender & River Queue (PollOnly: true for Supavisor).
	pushSender := notifications.NewExpoPushSender(cfg.ExpoAccessToken)

	var riverClient *river.Client[pgx.Tx]
	if err := jobs.MigrateRiver(ctx, cfg.RiverMigrationDatabaseURL); err != nil {
		log.Printf("warning: River migrations skipped/failed (set RIVER_MIGRATION_DATABASE_URL to port 5432 if needed): %v", err)
	} else {
		rc, _, err := jobs.NewRiverClient(ctx, pool, pushSender)
		if err != nil {
			log.Printf("warning: River client disabled: %v", err)
		} else if err := rc.Start(ctx); err != nil {
			log.Printf("warning: River start failed: %v", err)
		} else {
			riverClient = rc
			log.Println("River job queue started (PollOnly: true)")
		}
	}

	auth := middleware.NewSupabaseAuth(cfg.SupabaseURL, cfg.SupabaseJWTSecret)
	healthHandler := handlers.NewHealthHandler(pool)
	dashboardHandler := handlers.NewDashboardHandler(pool, analyzer, photoStorage)
	profileHandler := handlers.NewProfileHandler(pool, dashboardHandler)
	logsHandler := handlers.NewLogsHandler(pool, analyzer, photoStorage, dashboardHandler, riverClient)
	mealsHandler := handlers.NewMealsHandler(pool, photoStorage, dashboardHandler)
	expensesHandler := handlers.NewExpensesHandler(pool, dashboardHandler)
	activityHandler := handlers.NewActivityHandler(pool, dashboardHandler)
	growthHandler := handlers.NewWealthGrowthHandler(pool, dashboardHandler)
	devicesHandler := handlers.NewDevicesHandler(pool, pushSender)
	analyticsHandler := handlers.NewAnalyticsHandler(pool, analyzer, photoStorage)

	r := chi.NewRouter()
	r.Use(chimw.RequestID)
	r.Use(chimw.RealIP)
	r.Use(chimw.Logger)
	r.Use(chimw.Recoverer)
	r.Use(corsMiddleware)

	r.Route("/api", func(r chi.Router) {
		// Public health check
		r.Get("/health", healthHandler.Check)

		// Protected routes (Supabase JWT required)
		r.Group(func(r chi.Router) {
			r.Use(auth.RequireAuth)

			// Phase 1: Profile & Onboarding
			r.Get("/me", profileHandler.GetMe)
			r.Post("/onboarding", profileHandler.CompleteOnboarding)
			r.Patch("/profile/settings", profileHandler.UpdateSettings)

			// Phase 2: Multimodal Parsing & Atomic Confirmation
			r.Post("/logs/parse", logsHandler.Parse)
			r.Post("/logs/confirm", logsHandler.Confirm)

			// Phase 2: Food CRUD
			r.Get("/meals", mealsHandler.List)
			r.Patch("/meals/{id}", mealsHandler.Update)
			r.Delete("/meals/{id}", mealsHandler.Delete)

			// Phase 2: Expenses CRUD
			r.Get("/expenses", expensesHandler.List)
			r.Patch("/expenses/{id}", expensesHandler.Update)
			r.Delete("/expenses/{id}", expensesHandler.Delete)

			// Phase 3: Live Mirrored Dashboards
			r.Get("/dashboard/health", dashboardHandler.GetHealth)
			r.Get("/dashboard/wealth", dashboardHandler.GetWealth)

			// Phase 4: Activity, Steps & Workouts
			r.Post("/activity/steps/sync", activityHandler.SyncSteps)
			r.Get("/workouts", activityHandler.ListWorkouts)
			r.Post("/workouts", activityHandler.CreateWorkout)
			r.Delete("/workouts/{id}", activityHandler.DeleteWorkout)

			// Phase 4: Wealth Growth (Investments & Income)
			r.Get("/wealth/growth", growthHandler.GetGrowth)
			r.Post("/investments", growthHandler.CreateInvestment)
			r.Post("/income", growthHandler.CreateIncome)
			r.Delete("/income/{id}", growthHandler.DeleteIncome)

			// Phase 4: Push Token Registration
			r.Post("/devices/push-token", devicesHandler.RegisterPushToken)
			r.Delete("/devices/push-token", devicesHandler.DeletePushToken)

			// Phase 5: Past Tab Multi-Horizon Analytics & AI Summary
			r.Get("/analytics/health", analyticsHandler.GetHealth)
			r.Get("/analytics/wealth", analyticsHandler.GetWealth)
			r.Post("/analytics/summary", analyticsHandler.GetSummary)

			// Phase 4: Dev-only notification trigger
			if cfg.AppEnv == "development" {
				r.Post("/dev/notifications/trigger", devicesHandler.DevTriggerNotification)
				log.Println("Dev endpoint enabled: POST /api/dev/notifications/trigger")
			}
		})
	})

	srv := &http.Server{
		Addr:         ":" + cfg.Port,
		Handler:      r,
		ReadTimeout:  30 * time.Second,
		WriteTimeout: 45 * time.Second,
		IdleTimeout:  60 * time.Second,
	}

	go func() {
		log.Printf("Health & Wealth API listening on :%s", cfg.Port)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Fatalf("server error: %v", err)
		}
	}()

	stop := make(chan os.Signal, 1)
	signal.Notify(stop, syscall.SIGINT, syscall.SIGTERM)
	<-stop

	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if riverClient != nil {
		if err := riverClient.Stop(shutdownCtx); err != nil {
			log.Printf("river stop error: %v", err)
		}
	}
	if err := srv.Shutdown(shutdownCtx); err != nil {
		log.Printf("graceful shutdown error: %v", err)
	}
	log.Println("server stopped cleanly")
}

func corsMiddleware(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", "*")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Accept, Authorization, Content-Type")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		next.ServeHTTP(w, r)
	})
}
