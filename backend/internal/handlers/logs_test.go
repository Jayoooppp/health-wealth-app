package handlers

import (
	"bytes"
	"context"
	"encoding/json"
	"mime/multipart"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"

	"health-wealth/backend/internal/ai"
	"health-wealth/backend/internal/middleware"
	"health-wealth/backend/internal/models"
	"health-wealth/backend/internal/projection"
)

type mockAnalyzer struct {
	called    bool
	lastInput ai.ParseInput
	resp      *models.ParsedLogDraft
	err       error
}

func (m *mockAnalyzer) ParseLogInput(_ context.Context, input ai.ParseInput) (*models.ParsedLogDraft, error) {
	m.called = true
	m.lastInput = input
	return m.resp, m.err
}

func (m *mockAnalyzer) GenerateHealthProjectionCopy(_ context.Context, _ projection.HealthStats, _ string) (*models.ProjectionCopy, error) {
	return nil, nil
}

func (m *mockAnalyzer) GenerateWealthProjectionCopy(_ context.Context, _ projection.WealthStats, _ string) (*models.ProjectionCopy, error) {
	return nil, nil
}

func (m *mockAnalyzer) GeneratePastAnalyticsSummary(_ context.Context, _ ai.PastAnalyticsSummaryInput) (*models.PastAnalyticsAISummary, error) {
	return nil, nil
}

func makeAuthRequest(t *testing.T, method, target string, body *bytes.Buffer, contentType string) *http.Request {
	t.Helper()
	const secret = "test-secret-for-handler-tests"
	claims := jwt.RegisteredClaims{
		Subject:   "11111111-2222-3333-4444-555555555555",
		ExpiresAt: jwt.NewNumericDate(time.Now().Add(5 * time.Minute)),
	}
	tok, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(secret))
	if err != nil {
		t.Fatalf("sign token: %v", err)
	}
	req := httptest.NewRequest(method, target, body)
	req.Header.Set("Authorization", "Bearer "+tok)
	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}
	return req
}

func TestLogsHandler_ParseWithMockAI(t *testing.T) {
	mock := &mockAnalyzer{
		resp: &models.ParsedLogDraft{
			Meal: &models.MealDraft{
				MealType: "lunch",
				Items: []models.MealItem{
					{Name: "Masala Dosa", Quantity: "2", EstimatedCalories: 580},
				},
				TotalCalories: 580,
				Confidence:    0.92,
			},
			Expenses: []models.ExpenseDraft{
				{
					Title:          "Masala Dosa & Coffee",
					Amount:         280,
					Currency:       "INR",
					ExpenseType:    "not_necessary",
					Category:       "food",
					IsLinkedToMeal: true,
					Confidence:     0.95,
				},
			},
		},
	}

	h := NewLogsHandler(nil, mock, nil, nil)
	auth := middleware.NewSupabaseAuth("", "test-secret-for-handler-tests")
	srv := auth.RequireAuth(http.HandlerFunc(h.Parse))

	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	_ = mw.WriteField("input_type", "text")
	_ = mw.WriteField("text", "2 masala dosas and coffee 280")
	_ = mw.Close()

	req := makeAuthRequest(t, http.MethodPost, "/api/logs/parse", &buf, mw.FormDataContentType())
	rr := httptest.NewRecorder()
	srv.ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("got %d, want 200 (body: %s)", rr.Code, rr.Body.String())
	}
	if !mock.called {
		t.Fatal("expected mock analyzer to be called")
	}
	if mock.lastInput.InputType != "text" || mock.lastInput.Text != "2 masala dosas and coffee 280" {
		t.Fatalf("unexpected analyzer input: %+v", mock.lastInput)
	}

	var got models.ParsedLogDraft
	if err := json.NewDecoder(rr.Body).Decode(&got); err != nil {
		t.Fatalf("decode response: %v", err)
	}
	if got.Meal == nil || got.Meal.TotalCalories != 580 {
		t.Fatalf("unexpected meal response: %+v", got.Meal)
	}
	if len(got.Expenses) != 1 || got.Expenses[0].Amount != 280 {
		t.Fatalf("unexpected expenses response: %+v", got.Expenses)
	}
}

func TestLogsHandler_ParseRejectsMissingAudioFile(t *testing.T) {
	mock := &mockAnalyzer{}
	h := NewLogsHandler(nil, mock, nil, nil)
	auth := middleware.NewSupabaseAuth("", "test-secret-for-handler-tests")
	srv := auth.RequireAuth(http.HandlerFunc(h.Parse))

	var buf bytes.Buffer
	mw := multipart.NewWriter(&buf)
	_ = mw.WriteField("input_type", "audio")
	_ = mw.Close()

	req := makeAuthRequest(t, http.MethodPost, "/api/logs/parse", &buf, mw.FormDataContentType())
	rr := httptest.NewRecorder()
	srv.ServeHTTP(rr, req)

	if rr.Code != http.StatusBadRequest {
		t.Fatalf("got %d, want 400 (body: %s)", rr.Code, rr.Body.String())
	}
	if mock.called {
		t.Fatal("analyzer should not be called when audio file is missing")
	}
}
