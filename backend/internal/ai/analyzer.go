package ai

import (
	"context"

	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/projection"
)

// ParseInput holds raw multimodal input passed to an AIAnalyzer.
// Audio bytes are kept strictly in memory and discarded after parsing.
type ParseInput struct {
	InputType       string // "text" | "photo" | "audio"
	Text            string
	MediaBytes      []byte
	MediaMIMEType   string
	DefaultCurrency string
	DefaultMealType string
}

// PastAnalyticsSummaryInput holds verified Go-calculated analytics for summary generation.
type PastAnalyticsSummaryInput struct {
	Domain      string // "health" | "wealth"
	FilterLabel string
	Tone        string // "gentle_coach" | "playful_roast"
	Currency    string
	LoggedDays  int
	TotalDays   int
	KPIs        any
	Breakdowns  any
}

// AIAnalyzer decouples HTTP handlers and services from the underlying LLM SDK
// so tests can inject mocks cleanly.
type AIAnalyzer interface {
	ParseLogInput(ctx context.Context, input ParseInput) (*models.ParsedLogDraft, error)
	GenerateHealthProjectionCopy(ctx context.Context, stats projection.HealthStats, tone string) (*models.ProjectionCopy, error)
	GenerateWealthProjectionCopy(ctx context.Context, stats projection.WealthStats, tone string) (*models.ProjectionCopy, error)
	GeneratePastAnalyticsSummary(ctx context.Context, input PastAnalyticsSummaryInput) (*models.PastAnalyticsAISummary, error)
}
