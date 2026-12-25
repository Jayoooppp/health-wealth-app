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

	"health-wealth/backend/internal/ai"
	"health-wealth/backend/internal/config"
	"health-wealth/backend/internal/db"
	"health-wealth/backend/internal/handlers"
	"health-wealth/backend/internal/middleware"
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

	auth := middleware.NewSupabaseAuth(cfg.SupabaseURL, cfg.SupabaseJWTSecret)
	healthHandler := handlers.NewHealthHandler(pool)
	dashboardHandler := handlers.NewDashboardHandler(pool, analyzer, photoStorage)
	profileHandler := handlers.NewProfileHandler(pool, dashboardHandler)
	logsHandler := handlers.NewLogsHandler(pool, analyzer, photoStorage, dashboardHandler)
	mealsHandler := handlers.NewMealsHandler(pool, photoStorage, dashboardHandler)
	expensesHandler := handlers.NewExpensesHandler(pool, dashboardHandler)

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

			// Phase 3: Live Mirrored Dashboards (cached copy, deterministic math)
			r.Get("/dashboard/health", dashboardHandler.GetHealth)
			r.Get("/dashboard/wealth", dashboardHandler.GetWealth)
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
