package config

import (
	"fmt"
	"os"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	Port              string
	DatabaseURL       string
	SupabaseURL       string
	SupabaseJWTSecret string

	// Phase 2 — Gemini AI
	GeminiAPIKey string
	GeminiModel  string

	// Phase 2 — Supabase Storage (S3-compatible API)
	SupabaseS3Endpoint        string
	SupabaseS3Region          string
	SupabaseS3AccessKeyID     string
	SupabaseS3SecretAccessKey string
	SupabaseStorageBucket     string

	// Phase 4 — Runtime, Push Notifications & River Queue
	AppEnv                    string
	ExpoAccessToken           string
	RiverMigrationDatabaseURL string
}

func Load() (*Config, error) {
	// Load local .env file if present; ignore error in production environments.
	_ = godotenv.Load()

	port := strings.TrimSpace(os.Getenv("PORT"))
	if port == "" {
		port = "8080"
	}

	geminiModel := strings.TrimSpace(os.Getenv("GEMINI_MODEL"))
	if geminiModel == "" {
		geminiModel = "gemini-2.5-flash"
	}

	bucket := strings.TrimSpace(os.Getenv("SUPABASE_STORAGE_BUCKET"))
	if bucket == "" {
		bucket = "meal-photos"
	}

	s3Region := strings.TrimSpace(os.Getenv("SUPABASE_S3_REGION"))
	if s3Region == "" {
		s3Region = "us-east-1"
	}

	appEnv := strings.ToLower(strings.TrimSpace(os.Getenv("APP_ENV")))
	if appEnv == "" {
		appEnv = "production"
	}

	dbURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	riverMigURL := strings.TrimSpace(os.Getenv("RIVER_MIGRATION_DATABASE_URL"))
	if riverMigURL == "" {
		riverMigURL = dbURL
	}

	cfg := &Config{
		Port:              port,
		DatabaseURL:       dbURL,
		SupabaseURL:       strings.TrimRight(strings.TrimSpace(os.Getenv("SUPABASE_URL")), "/"),
		SupabaseJWTSecret: strings.TrimSpace(os.Getenv("SUPABASE_JWT_SECRET")),

		GeminiAPIKey: strings.TrimSpace(os.Getenv("GEMINI_API_KEY")),
		GeminiModel:  geminiModel,

		SupabaseS3Endpoint:        strings.TrimRight(strings.TrimSpace(os.Getenv("SUPABASE_S3_ENDPOINT")), "/"),
		SupabaseS3Region:          s3Region,
		SupabaseS3AccessKeyID:     strings.TrimSpace(os.Getenv("SUPABASE_S3_ACCESS_KEY_ID")),
		SupabaseS3SecretAccessKey: strings.TrimSpace(os.Getenv("SUPABASE_S3_SECRET_ACCESS_KEY")),
		SupabaseStorageBucket:     bucket,

		AppEnv:                    appEnv,
		ExpoAccessToken:           strings.TrimSpace(os.Getenv("EXPO_ACCESS_TOKEN")),
		RiverMigrationDatabaseURL: riverMigURL,
	}

	if cfg.DatabaseURL == "" {
		return nil, fmt.Errorf("DATABASE_URL is required")
	}
	if cfg.SupabaseURL == "" && cfg.SupabaseJWTSecret == "" {
		return nil, fmt.Errorf("at least one of SUPABASE_URL or SUPABASE_JWT_SECRET is required")
	}

	return cfg, nil
}
