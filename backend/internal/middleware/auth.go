package middleware

import (
	"context"
	"crypto/ecdsa"
	"crypto/elliptic"
	"crypto/rsa"
	"encoding/base64"
	"encoding/json"
	"fmt"
	"math/big"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/golang-jwt/jwt/v5"
)

type contextKey string

const userIDKey contextKey = "user_id"

// UserIDFromContext returns the authenticated Supabase user UUID stored in ctx.
func UserIDFromContext(ctx context.Context) (string, bool) {
	id, ok := ctx.Value(userIDKey).(string)
	return id, ok && id != ""
}

type jwksResponse struct {
	Keys []jwkKey `json:"keys"`
}

type jwkKey struct {
	Kid string `json:"kid"`
	Kty string `json:"kty"`
	Alg string `json:"alg"`
	Use string `json:"use"`
	Crv string `json:"crv"`
	X   string `json:"x"`
	Y   string `json:"y"`
	N   string `json:"n"`
	E   string `json:"e"`
}

// SupabaseAuth validates Bearer JWTs issued by Supabase Auth.
// It supports JWKS verification (ES256 / RS256) against
// <SUPABASE_URL>/auth/v1/.well-known/jwks.json as well as HS256 fallback
// when SUPABASE_JWT_SECRET is configured.
type SupabaseAuth struct {
	jwksURL   string
	jwtSecret []byte
	client    *http.Client

	mu        sync.RWMutex
	keys      map[string]any
	fetchedAt time.Time
	cacheTTL  time.Duration
}

func NewSupabaseAuth(supabaseURL, jwtSecret string) *SupabaseAuth {
	var jwksURL string
	if supabaseURL != "" {
		jwksURL = strings.TrimRight(supabaseURL, "/") + "/auth/v1/.well-known/jwks.json"
	}

	var secret []byte
	if jwtSecret != "" {
		secret = []byte(jwtSecret)
	}

	return &SupabaseAuth{
		jwksURL:   jwksURL,
		jwtSecret: secret,
		client:    &http.Client{Timeout: 5 * time.Second},
		keys:      make(map[string]any),
		cacheTTL:  1 * time.Hour,
	}
}

// RequireAuth is HTTP middleware that rejects unauthenticated requests with 401.
func (a *SupabaseAuth) RequireAuth(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		tokenString := extractBearerToken(r.Header.Get("Authorization"))
		if tokenString == "" {
			writeUnauthorized(w, "missing or invalid authorization header")
			return
		}

		claims := &jwt.RegisteredClaims{}
		token, err := jwt.ParseWithClaims(
			tokenString,
			claims,
			a.keyFunc,
			jwt.WithExpirationRequired(),
			jwt.WithValidMethods([]string{"ES256", "RS256", "HS256"}),
		)
		if err != nil || !token.Valid {
			writeUnauthorized(w, "invalid or expired token")
			return
		}

		sub := strings.TrimSpace(claims.Subject)
		if sub == "" {
			writeUnauthorized(w, "token missing subject claim")
			return
		}

		ctx := context.WithValue(r.Context(), userIDKey, sub)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func (a *SupabaseAuth) keyFunc(token *jwt.Token) (any, error) {
	alg := token.Method.Alg()

	if alg == "HS256" {
		if len(a.jwtSecret) == 0 {
			return nil, fmt.Errorf("HS256 token received but SUPABASE_JWT_SECRET is not configured")
		}
		return a.jwtSecret, nil
	}

	// ES256 or RS256 -> look up public key in JWKS cache.
	if a.jwksURL == "" {
		return nil, fmt.Errorf("asymmetric token (%s) received but SUPABASE_URL is not configured", alg)
	}

	kid, _ := token.Header["kid"].(string)
	if key := a.getCachedKey(kid); key != nil {
		return key, nil
	}

	if err := a.refreshJWKS(); err != nil {
		return nil, fmt.Errorf("refresh jwks: %w", err)
	}

	if key := a.getCachedKey(kid); key != nil {
		return key, nil
	}

	return nil, fmt.Errorf("signing key not found in JWKS (kid=%q)", kid)
}

func (a *SupabaseAuth) getCachedKey(kid string) any {
	a.mu.RLock()
	defer a.mu.RUnlock()

	if time.Since(a.fetchedAt) > a.cacheTTL || len(a.keys) == 0 {
		return nil
	}
	if kid != "" {
		return a.keys[kid]
	}
	// If token has no kid and JWKS has a single key, return it.
	if len(a.keys) == 1 {
		for _, k := range a.keys {
			return k
		}
	}
	return nil
}

func (a *SupabaseAuth) refreshJWKS() error {
	resp, err := a.client.Get(a.jwksURL)
	if err != nil {
		return err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		return fmt.Errorf("JWKS endpoint returned HTTP %d", resp.StatusCode)
	}

	var doc jwksResponse
	if err := json.NewDecoder(resp.Body).Decode(&doc); err != nil {
		return err
	}

	parsed := make(map[string]any, len(doc.Keys))
	for _, k := range doc.Keys {
		pub, err := parseJWK(k)
		if err != nil {
			continue
		}
		parsed[k.Kid] = pub
	}

	a.mu.Lock()
	a.keys = parsed
	a.fetchedAt = time.Now()
	a.mu.Unlock()
	return nil
}

func parseJWK(k jwkKey) (any, error) {
	switch k.Kty {
	case "EC":
		if k.Crv != "P-256" {
			return nil, fmt.Errorf("unsupported EC curve %q", k.Crv)
		}
		xb, err := base64.RawURLEncoding.DecodeString(k.X)
		if err != nil {
			return nil, err
		}
		yb, err := base64.RawURLEncoding.DecodeString(k.Y)
		if err != nil {
			return nil, err
		}
		return &ecdsa.PublicKey{
			Curve: elliptic.P256(),
			X:     new(big.Int).SetBytes(xb),
			Y:     new(big.Int).SetBytes(yb),
		}, nil
	case "RSA":
		nb, err := base64.RawURLEncoding.DecodeString(k.N)
		if err != nil {
			return nil, err
		}
		eb, err := base64.RawURLEncoding.DecodeString(k.E)
		if err != nil {
			return nil, err
		}
		e := 0
		for _, b := range eb {
			e = (e << 8) | int(b)
		}
		return &rsa.PublicKey{
			N: new(big.Int).SetBytes(nb),
			E: e,
		}, nil
	default:
		return nil, fmt.Errorf("unsupported JWK kty %q", k.Kty)
	}
}

func extractBearerToken(header string) string {
	parts := strings.SplitN(strings.TrimSpace(header), " ", 2)
	if len(parts) != 2 || !strings.EqualFold(parts[0], "Bearer") {
		return ""
	}
	return strings.TrimSpace(parts[1])
}

func writeUnauthorized(w http.ResponseWriter, msg string) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(http.StatusUnauthorized)
	_ = json.NewEncoder(w).Encode(map[string]string{"error": msg})
}
