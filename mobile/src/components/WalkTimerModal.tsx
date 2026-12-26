import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Pedometer } from "expo-sensors";
import { Check, Footprints, Pause, Play, X } from "lucide-react-native";
import { api } from "../api/client";
import {
  dismissWalkTimerNotifications,
  scheduleWalkCompleteAlert,
  updateWalkTimerNotification,
} from "../services/notifications";
import { colors, radius, spacing, typography } from "../theme/tokens";
import { Button } from "./Button";

interface WalkTimerModalProps {
  visible: boolean;
  onClose: () => void;
  onCompleted: (message: string) => void;
}

const TARGET_SECONDS = 600; // 10:00

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function WalkTimerModal({
  visible,
  onClose,
  onCompleted,
}: WalkTimerModalProps) {
  const [elapsed, setElapsed] = useState(0);
  const [running, setRunning] = useState(false);
  const [steps, setSteps] = useState(0);
  const [saving, setSaving] = useState(false);

  // Wall-clock refs so the timer stays accurate even when minimized/backgrounded.
  const startedAtRef = useRef<number | null>(null);
  const accumulatedRef = useRef(0);
  const stepsRef = useRef(0);
  const lastNotifElapsedRef = useRef(-999);
  const subRef = useRef<{ remove: () => void } | null>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const computeElapsed = useCallback(() => {
    const runningDelta = startedAtRef.current
      ? Math.max(0, Math.floor((Date.now() - startedAtRef.current) / 1000))
      : 0;
    return accumulatedRef.current + runningDelta;
  }, []);

  const pushShadeUpdate = useCallback(
    (curElapsed: number, paused: boolean) => {
      lastNotifElapsedRef.current = curElapsed;
      const curRemaining = Math.max(0, TARGET_SECONDS - curElapsed);
      void updateWalkTimerNotification({
        remainingSeconds: curRemaining,
        elapsedSeconds: curElapsed,
        steps: stepsRef.current,
        paused,
      });
    },
    [],
  );

  // Initialize / reset when modal opens or closes.
  useEffect(() => {
    if (!visible) {
      setElapsed(0);
      setRunning(false);
      setSteps(0);
      setSaving(false);
      startedAtRef.current = null;
      accumulatedRef.current = 0;
      stepsRef.current = 0;
      lastNotifElapsedRef.current = -999;
      if (timerRef.current) clearInterval(timerRef.current);
      subRef.current?.remove();
      subRef.current = null;
      void dismissWalkTimerNotifications();
      return;
    }

    accumulatedRef.current = 0;
    startedAtRef.current = Date.now();
    stepsRef.current = 0;
    setElapsed(0);
    setSteps(0);
    setRunning(true);
    pushShadeUpdate(0, false);
    void scheduleWalkCompleteAlert(TARGET_SECONDS);
  }, [visible, pushShadeUpdate]);

  // Tick based on wall-clock delta (never drifts or freezes across app switches).
  useEffect(() => {
    if (!visible || !running) {
      if (timerRef.current) {
        clearInterval(timerRef.current);
        timerRef.current = null;
      }
      return;
    }

    timerRef.current = setInterval(() => {
      const next = computeElapsed();
      setElapsed(next);
      // Update notification shade every 10 seconds to stay gentle on Android rate limits.
      if (next - lastNotifElapsedRef.current >= 10) {
        pushShadeUpdate(next, false);
      }
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [visible, running, computeElapsed, pushShadeUpdate]);

  // Immediately snap timer & shade notification when returning from background.
  useEffect(() => {
    if (!visible) return;
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        const cur = computeElapsed();
        setElapsed(cur);
        pushShadeUpdate(cur, !running);
      } else if (state === "background" && running) {
        const cur = computeElapsed();
        pushShadeUpdate(cur, false);
      }
    });
    return () => sub.remove();
  }, [visible, running, computeElapsed, pushShadeUpdate]);

  // Live pedometer step tracking during the walk session.
  useEffect(() => {
    if (!visible || Platform.OS === "web") return;
    let active = true;
    Pedometer.isAvailableAsync()
      .then((ok) => {
        if (!ok || !active) return;
        subRef.current = Pedometer.watchStepCount((res) => {
          const count = Math.max(0, Math.round(res.steps));
          stepsRef.current = count;
          setSteps(count);
        });
      })
      .catch(() => undefined);

    return () => {
      active = false;
      subRef.current?.remove();
      subRef.current = null;
    };
  }, [visible]);

  const handleTogglePause = () => {
    if (running) {
      accumulatedRef.current = computeElapsed();
      startedAtRef.current = null;
      setElapsed(accumulatedRef.current);
      setRunning(false);
      pushShadeUpdate(accumulatedRef.current, true);
      void dismissWalkTimerNotifications().then(() =>
        pushShadeUpdate(accumulatedRef.current, true),
      );
    } else {
      startedAtRef.current = Date.now();
      setRunning(true);
      const cur = accumulatedRef.current;
      pushShadeUpdate(cur, false);
      const left = TARGET_SECONDS - cur;
      if (left > 0) {
        void scheduleWalkCompleteAlert(left);
      }
    }
  };

  const remaining = Math.max(0, TARGET_SECONDS - elapsed);
  const progressPct = Math.min(100, Math.round((elapsed / TARGET_SECONDS) * 100));

  const handleFinish = async () => {
    const finalElapsed = computeElapsed();
    startedAtRef.current = null;
    setRunning(false);
    setSaving(true);
    await dismissWalkTimerNotifications();

    const durationMins = Math.max(1, Math.round(finalElapsed / 60));
    try {
      const res = await api.createWorkout({
        workout_type: "walk",
        duration_mins: durationMins,
        is_post_meal_walk: true,
        steps: stepsRef.current,
      });
      onClose();
      onCompleted(
        res.combo_unlocked
          ? "Combo Bonus Unlocked! Post-meal walk logged."
          : `Walk logged (${durationMins} min · ${res.workout.calories_burned} kcal).`,
      );
    } catch {
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <View style={styles.screen}>
        <View style={styles.header}>
          <Text style={[typography.labelUppercase, styles.kicker]}>
            10-MINUTE POST-MEAL WALK
          </Text>
          <Pressable style={styles.closeBtn} onPress={onClose}>
            <X size={18} strokeWidth={2} color={colors.onSurface} />
          </Pressable>
        </View>

        <View style={styles.center}>
          <View style={styles.timerCard}>
            <Text style={[typography.caption, { color: colors.primary }]}>
              {!running
                ? "PAUSED"
                : remaining > 0
                ? "COUNTDOWN"
                : "BONUS TIME"}
            </Text>
            <Text style={[typography.displayXl, styles.clock]}>
              {remaining > 0
                ? formatClock(remaining)
                : `+${formatClock(elapsed - TARGET_SECONDS)}`}
            </Text>
            <View style={styles.track}>
              <View style={[styles.fill, { width: `${progressPct}%` }]} />
            </View>
            <View style={styles.stepRow}>
              <Footprints size={16} strokeWidth={2} color={colors.primary} />
              <Text style={[typography.numeralSm, { color: colors.onInverse }]}>
                {steps.toLocaleString("en-US")}
              </Text>
              <Text
                style={[typography.labelSm, { color: "rgba(244,242,236,0.65)" }]}
              >
                live steps
              </Text>
            </View>
          </View>

          <Text style={[typography.bodyMd, styles.hint]}>
            Keeps counting even if you switch apps. Pull down your notifications
            anytime to check live progress.
          </Text>
        </View>

        <View style={styles.footer}>
          <Button
            label={running ? "Pause" : "Resume"}
            variant="secondary"
            onPress={handleTogglePause}
            icon={
              running ? (
                <Pause size={16} strokeWidth={2} color={colors.onSurface} />
              ) : (
                <Play size={16} strokeWidth={2} color={colors.onSurface} />
              )
            }
            style={{ flex: 0.48 }}
          />
          <Button
            label="Finish & Save"
            onPress={() => void handleFinish()}
            loading={saving}
            icon={<Check size={16} strokeWidth={2.2} color={colors.onInverse} />}
            style={{ flex: 1 }}
          />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.gutter,
    paddingTop: 56,
    paddingBottom: 36,
    justifyContent: "space-between",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  kicker: {
    color: colors.onSurfaceVariant,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  center: {
    gap: spacing.xl,
    alignItems: "center",
  },
  timerCard: {
    width: "100%",
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.lg,
    padding: spacing.xxxl,
    alignItems: "center",
    gap: spacing.lg,
  },
  clock: {
    color: colors.onInverse,
  },
  track: {
    width: "100%",
    height: 8,
    borderRadius: radius.sm,
    backgroundColor: "rgba(244,242,236,0.16)",
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    backgroundColor: colors.primary,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  hint: {
    color: colors.onSurfaceVariant,
    textAlign: "center",
    maxWidth: 300,
  },
  footer: {
    flexDirection: "row",
    gap: spacing.md,
  },
});
