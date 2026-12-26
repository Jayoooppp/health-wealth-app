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
	"health-wealth/backend/internal/projection"
	"health-wealth/backend/internal/service"
)

const systemInstruction = `You are a fast, precise multimodal extraction engine for a Health & Wealth tracking app.
Extract structured food, expense, workout, and income entries from the user's text, meal photo, or voice note (English or mixed-language/Hinglish).

Rules:
- For audio inputs, fill "transcript" with an accurate transcription of what the user said.
- If food or drink was eaten/shown, populate "meal" with meal_type, individual items (name, quantity, realistic estimated_calories in kcal), total_calories, and confidence (0.0-1.0). Otherwise set "meal" to null.
- If any money was spent, invested, or paid (including alongside a meal, or multiple expenses/SIPs in a single sentence), populate "expenses". Investments/SIPs/stocks/mutual funds go in "expenses" with expense_type="investment" and category="investment". Otherwise return [].
- For text/audio ONLY (never photo), if any workout/exercise/walk/run/gym/yoga/sports was performed, populate "workouts" with workout_type (walk|run|strength|cycling|yoga|sports|other), duration_mins, realistic calories_burned (0 if unknown), is_post_meal_walk (true only if explicitly after a meal), steps (0 if unknown), and confidence. Otherwise return [].
- For text/audio ONLY (never photo), if any income/salary/freelance payment/dividend/savings transfer was received, populate "incomes" with title, amount, currency, source_type (salary|freelance|dividend|savings_transfer|other), and confidence. Otherwise return [].
- Set "is_linked_to_meal" to true only for an expense that paid for the extracted meal.
- Classify "expense_type" strictly as:
  - "essential" (groceries, rent, utilities, bills, medicines, commute, normal home-style meals)
  - "not_necessary" (eating out treats, impulse shopping, entertainment, coffee/snacks, cabs when avoidable)
  - "investment" (SIP, mutual funds, stocks, ETFs, FD, gold, savings deposits)
- Use the provided default currency when none is explicitly stated.
- Keep titles concise and human-readable (e.g., "Masala Dosa & Coffee", "Uber Ride", "Nifty 50 SIP", "Monthly Salary").
- Set realistic confidence scores; lower (< 0.7) when portion sizes, durations, amounts, or ambiguous words are unclear.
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
		log.Printf("gemini parse audio: bytes=%d header_mime=%q using_mime=%q",
			len(input.MediaBytes), input.MediaMIMEType, mimeType)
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

const copySystemInstruction = `You write ultra-short, punchy projection cards for a Health & Wealth mobile app.
STRICT RULES:
- Use ONLY the exact pre-calculated numbers provided in the prompt. NEVER invent, round differently, or recalculate any math.
- "headline": <= 7 words, snappy.
- "body": 1–2 concise sentences referencing the exact numbers given.
- "badge_label": 2–3 words (e.g. "Steady Pace", "Snack Attack", "Wealth Mode", "Wallet on Fire").
- "mood": strictly one of "hype", "chill", "tease", "alert".
- Tone "playful_roast": cheeky, witty, like a funny friend lightly teasing—never cruel, body-shaming, or anxiety-inducing.
- Tone "gentle_coach": warm, grounded, supportive, and encouraging.
- Return strictly valid JSON matching the schema.`

// GenerateHealthProjectionCopy converts deterministic HealthStats into playful or gentle copy.
func (g *GeminiAnalyzer) GenerateHealthProjectionCopy(
	ctx context.Context,
	stats projection.HealthStats,
	tone string,
) (*models.ProjectionCopy, error) {
	tone = normalizeTone(tone)
	payload, _ := json.Marshal(stats)
	prompt := fmt.Sprintf("Domain: health\nTone: %s\nVerified stats JSON:\n%s", tone, string(payload))
	return g.generateCopy(ctx, prompt, tone)
}

// GenerateWealthProjectionCopy converts deterministic WealthStats into playful or gentle copy.
func (g *GeminiAnalyzer) GenerateWealthProjectionCopy(
	ctx context.Context,
	stats projection.WealthStats,
	tone string,
) (*models.ProjectionCopy, error) {
	tone = normalizeTone(tone)
	payload, _ := json.Marshal(stats)
	prompt := fmt.Sprintf("Domain: wealth\nTone: %s\nVerified stats JSON:\n%s", tone, string(payload))
	return g.generateCopy(ctx, prompt, tone)
}

func (g *GeminiAnalyzer) generateCopy(ctx context.Context, prompt, tone string) (*models.ProjectionCopy, error) {
	temp := float32(0.75)
	cfg := &genai.GenerateContentConfig{
		SystemInstruction: genai.NewContentFromText(copySystemInstruction, genai.RoleUser),
		ResponseMIMEType:  "application/json",
		ResponseSchema:    buildCopySchema(),
		Temperature:       &temp,
	}

	resp, err := g.client.Models.GenerateContent(
		ctx,
		g.model,
		[]*genai.Content{genai.NewContentFromText(prompt, genai.RoleUser)},
		cfg,
	)
	if err != nil {
		return nil, fmt.Errorf("gemini copy generate: %w", err)
	}

	raw := strings.TrimSpace(resp.Text())
	if raw == "" {
		return nil, fmt.Errorf("gemini returned empty copy")
	}

	var out models.ProjectionCopy
	if err := json.Unmarshal([]byte(raw), &out); err != nil {
		return nil, fmt.Errorf("decode projection copy json: %w", err)
	}
	out.Headline = strings.TrimSpace(out.Headline)
	out.Body = strings.TrimSpace(out.Body)
	out.BadgeLabel = strings.TrimSpace(out.BadgeLabel)
	out.Tone = tone
	if out.Mood != "hype" && out.Mood != "chill" && out.Mood != "tease" && out.Mood != "alert" {
		out.Mood = "chill"
	}
	if out.Headline == "" || out.Body == "" {
		return nil, fmt.Errorf("gemini returned incomplete projection copy")
	}
	return &out, nil
}

func normalizeTone(t string) string {
	if strings.TrimSpace(t) == "playful_roast" {
		return "playful_roast"
	}
	return "gentle_coach"
}

func buildCopySchema() *genai.Schema {
	return &genai.Schema{
		Type: genai.TypeObject,
		Properties: map[string]*genai.Schema{
			"headline":    {Type: genai.TypeString},
			"body":        {Type: genai.TypeString},
			"badge_label": {Type: genai.TypeString},
			"mood": {
				Type: genai.TypeString,
				Enum: []string{"hype", "chill", "tease", "alert"},
			},
		},
		Required: []string{"headline", "body", "badge_label", "mood"},
	}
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
			"workouts": {
				Type:        genai.TypeArray,
				Description: "Zero or more extracted workouts from text/audio (never photo).",
				Items: &genai.Schema{
					Type: genai.TypeObject,
					Properties: map[string]*genai.Schema{
						"workout_type": {
							Type: genai.TypeString,
							Enum: []string{"walk", "run", "strength", "cycling", "yoga", "sports", "other"},
						},
						"duration_mins":     {Type: genai.TypeInteger},
						"calories_burned":   {Type: genai.TypeInteger},
						"is_post_meal_walk": {Type: genai.TypeBoolean},
						"steps":             {Type: genai.TypeInteger},
						"confidence":        {Type: genai.TypeNumber},
					},
					Required: []string{"workout_type", "duration_mins", "calories_burned", "is_post_meal_walk", "steps", "confidence"},
				},
			},
			"incomes": {
				Type:        genai.TypeArray,
				Description: "Zero or more extracted income/salary/savings inflow entries from text/audio (never photo).",
				Items: &genai.Schema{
					Type: genai.TypeObject,
					Properties: map[string]*genai.Schema{
						"title":    {Type: genai.TypeString},
						"amount":   {Type: genai.TypeNumber},
						"currency": {Type: genai.TypeString},
						"source_type": {
							Type: genai.TypeString,
							Enum: []string{"salary", "freelance", "dividend", "savings_transfer", "other"},
						},
						"confidence": {Type: genai.TypeNumber},
					},
					Required: []string{"title", "amount", "currency", "source_type", "confidence"},
				},
			},
		},
		Required: []string{"expenses"},
	}
}
