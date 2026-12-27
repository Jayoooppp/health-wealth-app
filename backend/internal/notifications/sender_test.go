package notifications

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestExpoPushSender_Send(t *testing.T) {
	t.Run("successful delivery", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			if r.Header.Get("Authorization") != "Bearer test-token" {
				t.Errorf("expected Bearer test-token header, got %q", r.Header.Get("Authorization"))
			}
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"data":{"status":"ok","id":"ticket-123"}}`))
		}))
		defer srv.Close()

		sender := NewExpoPushSender("test-token")
		sender.endpoint = srv.URL

		res, err := sender.Send(context.Background(), PushMessage{
			To:    "ExponentPushToken[valid-token-12345]",
			Title: "Hello",
			Body:  "World",
		})
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if res.Status != "sent" || res.DeviceNotRegistered {
			t.Fatalf("unexpected result: %+v", res)
		}
	})

	t.Run("detects DeviceNotRegistered for stale token cleanup", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "application/json")
			_, _ = w.Write([]byte(`{"data":{"status":"error","message":"Token not registered","details":{"error":"DeviceNotRegistered"}}}`))
		}))
		defer srv.Close()

		sender := NewExpoPushSender("")
		sender.endpoint = srv.URL

		res, err := sender.Send(context.Background(), PushMessage{
			To:    "ExponentPushToken[stale-token-12345]",
			Title: "Hello",
			Body:  "World",
		})
		if err != nil {
			t.Fatalf("unexpected error: %v", err)
		}
		if res.Status != "failed" || !res.DeviceNotRegistered {
			t.Fatalf("expected failed + DeviceNotRegistered, got %+v", res)
		}
	})

	t.Run("returns error on HTTP 500", func(t *testing.T) {
		srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.WriteHeader(http.StatusInternalServerError)
		}))
		defer srv.Close()

		sender := NewExpoPushSender("")
		sender.endpoint = srv.URL

		res, err := sender.Send(context.Background(), PushMessage{To: "ExponentPushToken[abc12345]"})
		if err == nil || res.Status != "failed" {
			t.Fatalf("expected error and failed status, got res=%+v err=%v", res, err)
		}
	})
}

func TestNotificationCopyTemplates(t *testing.T) {
	title, body := PostMealWalkCopy("playful_roast", "lunch")
	if title == "" || !strings.Contains(body, "lunch") {
		t.Fatalf("unexpected roast walk copy: %q / %q", title, body)
	}

	hTitle, hBody := HealthRatioNudgeCopy("gentle_coach", 2400, 2000, 3200)
	if hTitle == "" || !strings.Contains(hBody, "2400") {
		t.Fatalf("unexpected health copy: %q / %q", hTitle, hBody)
	}

	wTitle, wBody := WealthRatioNudgeCopy("playful_roast", 1200, 800, 0, "INR")
	if wTitle == "" || !strings.Contains(wBody, "1200") {
		t.Fatalf("unexpected wealth copy: %q / %q", wTitle, wBody)
	}

	eTitle, eBody := EODSummaryCopy("gentle_coach", 1850, 2000, 500, 800, "INR", 7500)
	if !strings.Contains(strings.ToLower(eTitle), "clean sweep") || !strings.Contains(eBody, "7500") {
		t.Fatalf("unexpected EOD copy: %q / %q", eTitle, eBody)
	}
}
