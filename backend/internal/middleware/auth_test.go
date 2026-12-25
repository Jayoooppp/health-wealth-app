package middleware

import (
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

func TestRequireAuth_HS256(t *testing.T) {
	const secret = "test-super-secret-jwt-key-32-chars!"
	auth := NewSupabaseAuth("", secret)

	protected := auth.RequireAuth(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		uid, ok := UserIDFromContext(r.Context())
		if !ok || uid == "" {
			t.Fatal("expected user_id in context")
		}
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write([]byte(uid))
	}))

	t.Run("missing header returns 401", func(t *testing.T) {
		req := httptest.NewRequest(http.MethodGet, "/api/me", nil)
		rr := httptest.NewRecorder()
		protected.ServeHTTP(rr, req)
		if rr.Code != http.StatusUnauthorized {
			t.Fatalf("got %d, want 401", rr.Code)
		}
	})

	t.Run("valid HS256 token passes and injects sub", func(t *testing.T) {
		claims := jwt.RegisteredClaims{
			Subject:   "11111111-2222-3333-4444-555555555555",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(10 * time.Minute)),
		}
		tok, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(secret))
		if err != nil {
			t.Fatalf("sign token: %v", err)
		}

		req := httptest.NewRequest(http.MethodGet, "/api/me", nil)
		req.Header.Set("Authorization", "Bearer "+tok)
		rr := httptest.NewRecorder()
		protected.ServeHTTP(rr, req)

		if rr.Code != http.StatusOK {
			t.Fatalf("got %d, want 200 (body: %s)", rr.Code, rr.Body.String())
		}
		if rr.Body.String() != claims.Subject {
			t.Fatalf("got user_id %q, want %q", rr.Body.String(), claims.Subject)
		}
	})

	t.Run("expired token returns 401", func(t *testing.T) {
		claims := jwt.RegisteredClaims{
			Subject:   "11111111-2222-3333-4444-555555555555",
			ExpiresAt: jwt.NewNumericDate(time.Now().Add(-10 * time.Minute)),
		}
		tok, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(secret))
		if err != nil {
			t.Fatalf("sign token: %v", err)
		}

		req := httptest.NewRequest(http.MethodGet, "/api/me", nil)
		req.Header.Set("Authorization", "Bearer "+tok)
		rr := httptest.NewRecorder()
		protected.ServeHTTP(rr, req)

		if rr.Code != http.StatusUnauthorized {
			t.Fatalf("got %d, want 401", rr.Code)
		}
	})
}
