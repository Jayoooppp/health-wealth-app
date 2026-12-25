package ai

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"

	"google.golang.org/genai"

	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/service"
)

const systemInstruction = `You are a fast, precise multimodal extraction engine for a Health & Wealth tracking app.
Extract structured food and expense entries from the user's text, meal photo, or voice note (English or mixed-language/Hinglish).

Rules:
- For audio inputs, fill "transcript" with an accurate transcription of what the user said.
- If food or drink was eaten/shown, populate "meal" with meal_type, individual items (name, quantity, realistic estimated_calories in kcal), total_calories, and confidence (0.0-1.0). Otherwise set "meal" to null.
- If any money was spent, invested, or paid (including alongside a meal, or multiple expenses in a single sentence), populate "expenses". Otherwise return an empty array [].
- Set "is_linked_to_meal" to true only for an expense that paid for the extracted meal.
- Classify "expense_type" strictly as:
  - "essential" (groceries, rent, utilities, bills, medicines, commute, normal home-style meals)
  - "not_necessary" (eating out treats, impulse shopping, entertainment, coffee/snacks, cabs when avoidable)
  - "investment" (SIP, mutual funds, stocks, ETFs, FD, gold, savings deposits)
- Use the provided default currency when none is explicitly stated.
- Keep titles concise and human-readable (e.g., "Masala Dosa & Coffee", "Uber Ride").
- Set realistic confidence scores; lower (< 0.7) when portion sizes, amounts, or ambiguous words are unclear.
- Return valid JSON strictly conforming to the schema. No markdown, no extra text.`

// GeminiAnalyzer implements AIAnalyzer using direct structured-output calls
// via google.golang.org/genai (no multi-step agent loops).
type GeminiAnalyzer struct {
	client *genai.Client
	model  string
}

// NewGeminiAnalyzer initializes a Gemini client using GEMINI_API_KEY and model.
func NewGeminiAnalyzer(ctx context.Context, apiKey, model string) (*GeminiAnalyzer, error) {
	if strings.TrimSpace(apiKey) == "" {
		return nil, fmt.Errorf("GEMINI_API_KEY is not configured")
	}
	if strings.TrimSpace(model) == "" {
		model = "gemini-2.5-flash"
	}

	client, err := genai.NewClient(ctx, &genai.ClientConfig{
		APIKey:  apiKey,
		Backend: genai.BackendGeminiAPI,
	})
	if err != nil {
		return nil, fmt.Errorf("init genai client: %w", err)
	}

	return &GeminiAnalyzer{
		client: client,
		model:  model,
	}, nil
}

// ParseLogInput performs a single-step multimodal Gemini call returning a
// strictly typed, normalized ParsedLogDraft.
func (g *GeminiAnalyzer) ParseLogInput(ctx context.Context, input ParseInput) (*models.ParsedLogDraft, error) {
	defaultCurrency := strings.ToUpper(strings.TrimSpace(input.DefaultCurrency))
	if defaultCurrency == "" {
		defaultCurrency = "INR"
	}
	defaultMealType := strings.ToLower(strings.TrimSpace(input.DefaultMealType))
	if defaultMealType == "" {
		defaultMealType = "snack"
	}

	parts := make([]*genai.Part, 0, 2)

	contextHint := fmt.Sprintf(
		"Context: default_currency=%s, suggested_meal_type=%s, input_type=%s.",
		defaultCurrency, defaultMealType, input.InputType,
	)

	switch input.InputType {
	case "text":
		note := strings.TrimSpace(input.Text)
		if note == "" {
			return nil, fmt.Errorf("text input is empty")
		}
		parts = append(parts, genai.NewPartFromText(contextHint+"\nUser input: "+note))

	case "photo":
		if len(input.MediaBytes) == 0 {
			return nil, fmt.Errorf("photo bytes are empty")
		}
		detected := http.DetectContentType(input.MediaBytes)
		mimeType := normalizeImageMIME(detected, input.MediaMIMEType)
		log.Printf("gemini parse photo: bytes=%d header_mime=%q detected_mime=%q using_mime=%q",
			len(input.MediaBytes), input.MediaMIMEType, detected, mimeType)
		prompt := contextHint + "\nEstimate all visible food items and calories from this meal photo."
		if note := strings.TrimSpace(input.Text); note != "" {
			prompt += " User note: " + note
		}
		parts = append(parts, genai.NewPartFromText(prompt))
		parts = append(parts, genai.NewPartFromBytes(input.MediaBytes, mimeType))

	case "audio":
		if len(input.MediaBytes) == 0 {
			return nil, fmt.Errorf("audio bytes are empty")
		}
		mimeType := normalizeAudioMIME(input.MediaMIMEType)
		prompt := contextHint + "\nTranscribe this voice note (may be English or Hinglish/mixed language) and extract any meal and/or one or more expenses mentioned."
		parts = append(parts, genai.NewPartFromText(prompt))
		parts = append(parts, genai.NewPartFromBytes(input.MediaBytes, mimeType))

	default:
		return nil, fmt.Errorf("unsupported input_type: %q", input.InputType)
	}

	temp := float32(0.1)
	config := &genai.GenerateContentConfig{
		SystemInstruction: genai.NewContentFromText(systemInstruction, genai.RoleUser),
		ResponseMIMEType:  "application/json",
		ResponseSchema:    buildDraftSchema(),
		Temperature:       &temp,
	}

	contents := []*genai.Content{
		genai.NewContentFromParts(parts, genai.RoleUser),
	}

	resp, err := g.client.Models.GenerateContent(ctx, g.model, contents, config)
	if err != nil {
		return nil, fmt.Errorf("gemini generate content: %w", err)
	}

	raw := strings.TrimSpace(resp.Text())
	if raw == "" {
		return nil, fmt.Errorf("gemini returned empty response")
	}

	var draft models.ParsedLogDraft
	if err := json.Unmarshal([]byte(raw), &draft); err != nil {
		return nil, fmt.Errorf("decode structured gemini json: %w", err)
	}

	return service.NormalizeParsedDraft(&draft, defaultCurrency, defaultMealType), nil
}

func normalizeImageMIME(detected, header string) string {
	for _, raw := range []string{detected, header} {
		m := strings.ToLower(strings.TrimSpace(raw))
		if idx := strings.Index(m, ";"); idx != -1 {
			m = strings.TrimSpace(m[:idx])
		}
		switch m {
		case "image/jpeg", "image/jpg":
			return "image/jpeg"
		case "image/png":
			return "image/png"
		case "image/webp":
			return "image/webp"
		case "image/heic":
			return "image/heic"
		case "image/heif":
			return "image/heif"
		}
	}
	return "image/jpeg"
}

func normalizeAudioMIME(mime string) string {
	m := strings.ToLower(strings.TrimSpace(mime))
	switch {
	case strings.Contains(m, "m4a"):
		return "audio/mp4"
	case strings.Contains(m, "mp4"):
		return "audio/mp4"
	case strings.Contains(m, "webm"):
		return "audio/webm"
	case strings.Contains(m, "mpeg"), strings.Contains(m, "mp3"):
		return "audio/mpeg"
	case strings.Contains(m, "wav"):
		return "audio/wav"
	default:
		return "audio/mp4"
	}
}

func buildDraftSchema() *genai.Schema {
	return &genai.Schema{
		Type: genai.TypeObject,
		Properties: map[string]*genai.Schema{
			"transcript": {
				Type:        genai.TypeString,
				Description: "Verbatim transcript for audio inputs, empty string otherwise.",
				Nullable:    genai.Ptr(true),
			},
			"meal": {
				Type:        genai.TypeObject,
				Description: "Extracted meal details if any food or drink was logged; null otherwise.",
				Nullable:    genai.Ptr(true),
				Properties: map[string]*genai.Schema{
					"meal_type": {
						Type: genai.TypeString,
						Enum: []string{"breakfast", "lunch", "dinner", "snack"},
					},
					"items": {
						Type: genai.TypeArray,
						Items: &genai.Schema{
							Type: genai.TypeObject,
							Properties: map[string]*genai.Schema{
								"name":               {Type: genai.TypeString},
								"quantity":           {Type: genai.TypeString},
								"estimated_calories": {Type: genai.TypeInteger},
							},
							Required: []string{"name", "quantity", "estimated_calories"},
						},
					},
					"total_calories": {Type: genai.TypeInteger},
					"confidence":     {Type: genai.TypeNumber},
				},
				Required: []string{"meal_type", "items", "total_calories", "confidence"},
			},
			"expenses": {
				Type:        genai.TypeArray,
				Description: "Zero or more extracted expenses (supports dual meal+expense and batch expenses).",
				Items: &genai.Schema{
					Type: genai.TypeObject,
					Properties: map[string]*genai.Schema{
						"title":    {Type: genai.TypeString},
						"amount":   {Type: genai.TypeNumber},
						"currency": {Type: genai.TypeString},
						"expense_type": {
							Type: genai.TypeString,
							Enum: []string{"essential", "not_necessary", "investment"},
						},
						"category": {
							Type: genai.TypeString,
							Enum: []string{
								"food", "groceries", "travel", "bills",
								"shopping", "entertainment", "health", "investment", "other",
							},
						},
						"is_linked_to_meal": {Type: genai.TypeBoolean},
						"confidence":        {Type: genai.TypeNumber},
					},
					Required: []string{
						"title", "amount", "currency", "expense_type",
						"category", "is_linked_to_meal", "confidence",
					},
				},
			},
		},
		Required: []string{"expenses"},
	}
}
