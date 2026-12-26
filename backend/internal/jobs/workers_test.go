package jobs

import (
	"testing"
	"time"
)

func TestPlanDailySchedule(t *testing.T) {
	now := time.Date(2026, 12, 26, 8, 0, 0, 0, time.UTC)
	healthTimes, wealthTime, eodAt := PlanDailySchedule(now, "08:00", "22:00", "21:30")

	if len(healthTimes) != 2 {
		t.Fatalf("expected 2 health check times, got %d", len(healthTimes))
	}
	if healthTimes[1].Sub(healthTimes[0]) < 3*time.Hour {
		t.Fatalf("health checks must be spaced >= 3h apart: %v and %v", healthTimes[0], healthTimes[1])
	}
	if wealthTime.Hour() < 10 || wealthTime.Hour() > 21 {
		t.Fatalf("unexpected wealth check hour: %v", wealthTime)
	}
	if eodAt.Hour() != 21 || eodAt.Minute() != 30 {
		t.Fatalf("expected EOD at 21:30, got %v", eodAt)
	}
}
