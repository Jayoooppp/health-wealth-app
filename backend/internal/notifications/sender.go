package notifications

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"strings"
	"time"
)

const expoPushEndpoint = "https://exp.host/--/api/v2/push/send"

// PushMessage represents a single push notification sent to an Expo token.
type PushMessage struct {
	To        string         `json:"to"`
	Title     string         `json:"title"`
	Body      string         `json:"body"`
	Sound     string         `json:"sound,omitempty"`
	ChannelID string         `json:"channelId,omitempty"`
	Data      map[string]any `json:"data,omitempty"`
}

// PushResult reports delivery status, including whether the device token is stale.
type PushResult struct {
	Status             string
	DeviceNotRegistered bool
	ErrorDetail        string
}

// PushSender abstracts push notification delivery so workers can be tested with mocks.
type PushSender interface {
	Send(ctx context.Context, msg PushMessage) (PushResult, error)
}

// ExpoPushSender sends notifications via the Expo Push API.
type ExpoPushSender struct {
	endpoint    string
	accessToken string
	client      *http.Client
}

func NewExpoPushSender(accessToken string) *ExpoPushSender {
	return &ExpoPushSender{
		endpoint:    expoPushEndpoint,
		accessToken: strings.TrimSpace(accessToken),
		client:      &http.Client{Timeout: 8 * time.Second},
	}
}

type expoPushResponse struct {
	Data struct {
		Status  string `json:"status"`
		Message string `json:"message"`
		Details struct {
			Error string `json:"error"`
		} `json:"details"`
	} `json:"data"`
}

func (s *ExpoPushSender) Send(ctx context.Context, msg PushMessage) (PushResult, error) {
	if msg.Sound == "" {
		msg.Sound = "default"
	}
	payload, err := json.Marshal(msg)
	if err != nil {
		return PushResult{Status: "failed", ErrorDetail: err.Error()}, err
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, s.endpoint, bytes.NewReader(payload))
	if err != nil {
		return PushResult{Status: "failed", ErrorDetail: err.Error()}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	if s.accessToken != "" {
		req.Header.Set("Authorization", "Bearer "+s.accessToken)
	}

	resp, err := s.client.Do(req)
	if err != nil {
		return PushResult{Status: "failed", ErrorDetail: err.Error()}, err
	}
	defer resp.Body.Close()

	if resp.StatusCode >= 400 {
		errMsg := fmt.Sprintf("expo push HTTP %d", resp.StatusCode)
		return PushResult{Status: "failed", ErrorDetail: errMsg}, fmt.Errorf("%s", errMsg)
	}

	var parsed expoPushResponse
	if err := json.NewDecoder(resp.Body).Decode(&parsed); err != nil {
		return PushResult{Status: "sent"}, nil
	}

	if parsed.Data.Status == "error" {
		notReg := parsed.Data.Details.Error == "DeviceNotRegistered"
		return PushResult{
			Status:              "failed",
			DeviceNotRegistered: notReg,
			ErrorDetail:         parsed.Data.Message,
		}, nil
	}

	return PushResult{Status: "sent"}, nil
}
