package service

import (
	"math"
	"strings"
	"time"
)

var workoutMETs = map[string]float64{
	"walk":     3.5,
	"run":      9.8,
	"strength": 6.0,
	"cycling":  7.5,
	"yoga":     2.8,
	"sports":   7.0,
	"other":    4.5,
}

var validIncomeSources = map[string]bool{
	"salary":           true,
	"freelance":        true,
	"dividend":         true,
	"savings_transfer": true,
	"other":            true,
}

// CalculateStepCalories deterministically computes active calories burned from steps.
func CalculateStepCalories(steps int, weightKg float64) int {
	if steps <= 0 {
		return 0
	}
	if weightKg <= 0 {
		weightKg = 70
	}
	return int(math.Round(float64(steps) * weightKg * 0.0005))
}

// CalculateWorkoutCalories computes calories burned via standard MET formula:
// MET * weight_kg * (duration_mins / 60.0)
func CalculateWorkoutCalories(workoutType string, durationMins int, weightKg float64) int {
	if durationMins <= 0 {
		return 0
	}
	if weightKg <= 0 {
		weightKg = 70
	}
	key := strings.ToLower(strings.TrimSpace(workoutType))
	met, ok := workoutMETs[key]
	if !ok {
		met = workoutMETs["other"]
	}
	hours := float64(durationMins) / 60.0
	return int(math.Round(met * weightKg * hours))
}

// NormalizeWorkoutType maps arbitrary labels onto canonical workout categories.
func NormalizeWorkoutType(raw string) string {
	key := strings.ToLower(strings.TrimSpace(raw))
	if _, ok := workoutMETs[key]; ok {
		return key
	}
	switch {
	case strings.Contains(key, "walk"):
		return "walk"
	case strings.Contains(key, "run"), strings.Contains(key, "jog"):
		return "run"
	case strings.Contains(key, "gym"), strings.Contains(key, "weight"), strings.Contains(key, "strength"):
		return "strength"
	case strings.Contains(key, "cycl"), strings.Contains(key, "bike"):
		return "cycling"
	case strings.Contains(key, "yoga"), strings.Contains(key, "stretch"):
		return "yoga"
	case strings.Contains(key, "sport"), strings.Contains(key, "badminton"), strings.Contains(key, "cricket"), strings.Contains(key, "football"):
		return "sports"
	default:
		return "other"
	}
}

// IsValidIncomeSource validates income_logs.source_type.
func IsValidIncomeSource(src string) bool {
	return validIncomeSources[strings.ToLower(strings.TrimSpace(src))]
}

// MergeCumulativeSteps prevents duplicate or stale step syncs from double-counting
// or regressing today's cumulative step count.
func MergeCumulativeSteps(existingSteps, incomingSteps int) int {
	if incomingSteps < 0 {
		incomingSteps = 0
	}
	if existingSteps > incomingSteps {
		return existingSteps
	}
	return incomingSteps
}

// IsValidExpoPushToken validates ExponentPushToken[...] or ExpoPushToken[...].
func IsValidExpoPushToken(token string) bool {
	t := strings.TrimSpace(token)
	return (strings.HasPrefix(t, "ExponentPushToken[") || strings.HasPrefix(t, "ExpoPushToken[")) &&
		strings.HasSuffix(t, "]") &&
		len(t) > len("ExpoPushToken[]")+4
}

// IsWithinActiveHours checks whether nowLocal falls within [startHHMM, endHHMM].
// Supports both normal windows (08:00–22:00) and overnight windows (22:00–06:00).
func IsWithinActiveHours(nowLocal time.Time, startHHMM, endHHMM string) bool {
	startMins, ok1 := parseHHMMMinutes(startHHMM)
	endMins, ok2 := parseHHMMMinutes(endHHMM)
	if !ok1 || !ok2 {
		return true
	}
	nowMins := nowLocal.Hour()*60 + nowLocal.Minute()
	if startMins <= endMins {
		return nowMins >= startMins && nowMins <= endMins
	}
	// Overnight range
	return nowMins >= startMins || nowMins <= endMins
}

func parseHHMMMinutes(raw string) (int, bool) {
	v := strings.TrimSpace(raw)
	if len(v) >= 5 {
		v = v[:5]
	}
	t, err := time.Parse("15:04", v)
	if err != nil {
		return 0, false
	}
	return t.Hour()*60 + t.Minute(), true
}

// IsPostMealComboEligible checks whether a walk completed at walkTime is within
// 90 minutes of the most recent meal logged at lastMealTime.
func IsPostMealComboEligible(lastMealTime, walkTime time.Time) bool {
	if lastMealTime.IsZero() {
		return false
	}
	diff := walkTime.Sub(lastMealTime)
	return diff >= -5*time.Minute && diff <= 90*time.Minute
}
