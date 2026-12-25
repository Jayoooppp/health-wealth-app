package ai

import (
	"context"

	"health-wealth/backend/internal/models"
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

// AIAnalyzer decouples HTTP handlers from the underlying LLM SDK so tests
// can inject mocks cleanly.
type AIAnalyzer interface {
	ParseLogInput(ctx context.Context, input ParseInput) (*models.ParsedLogDraft, error)
}
