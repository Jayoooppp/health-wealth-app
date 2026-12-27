import React, { useCallback, useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import {
  Activity,
  Flame,
  Footprints,
  Play,
  Plus,
  RefreshCw,
  Trash2,
  X,
} from "lucide-react-native";
import { api } from "../../api/client";
import { Button } from "../../components/Button";
import { Chip } from "../../components/Chip";
import { useLogs } from "../../context/LogsContext";
import { syncTodayStepsNow } from "../../services/activitySync";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { StepSource, WorkoutLog, WorkoutsListResponse, WorkoutType } from "../../types/api";

interface WorkoutTabProps {
  onStartWalk: () => void;
  onToast: (msg: string) => void;
  refreshSignal: number;
}

const PRESETS: { value: WorkoutType; label: string }[] = [
  { value: "walk", label: "Walk" },
  { value: "run", label: "Run" },
  { value: "strength", label: "Gym" },
  { value: "cycling", label: "Cycling" },
  { value: "yoga", label: "Yoga" },
  { value: "sports", label: "Sports" },
];

function sourceLabel(src: StepSource | null): string {
  if (src === "health_connect") return "Health Connect";
  if (src === "healthkit") return "HealthKit";
  if (src === "pedometer") return "Phone Pedometer";
  return "Not connected";
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function WorkoutTab({
  onStartWalk,
  onToast,
  refreshSignal,
}: WorkoutTabProps) {
  const { refreshLogs } = useLogs();
  const [data, setData] = useState<WorkoutsListResponse | null>(null);
  const [sensorSource, setSensorSource] = useState<StepSource | null>(null);
  const [syncing, setSyncing] = useState(false);

  // Manual workout modal
  const [modalOpen, setModalOpen] = useState(false);
  const [type, setType] = useState<WorkoutType>("walk");
  const [duration, setDuration] = useState("30");
  const [calories, setCalories] = useState("");
  const [saving, setSaving] = useState(false);

  const loadWorkouts = useCallback(async () => {
    try {
      const res = await api.getWorkouts();
      setData(res);
    } catch {
      // Keep previous state cleanly.
    }
  }, []);

  useEffect(() => {
    void loadWorkouts();
  }, [loadWorkouts, refreshSignal]);

  const handleSyncSteps = async (requestPerms: boolean) => {
    setSyncing(true);
    try {
      const res = await syncTodayStepsNow(requestPerms);
      if (res) {
        setSensorSource(res.source);
        await Promise.all([loadWorkouts(), refreshLogs()]);
        onToast(`Synced ${res.steps.toLocaleString("en-US")} steps.`);
      } else {
        onToast("No step sensor available yet. Use the 10-min timer anytime.");
      }
    } catch (err) {
      Alert.alert(
        "Sync Failed",
        err instanceof Error ? err.message : "Could not sync steps.",
      );
    } finally {
      setSyncing(false);
    }
  };

  const handleSaveWorkout = async () => {
    const mins = Math.round(Number(duration));
    if (!mins || mins <= 0) {
      Alert.alert("Invalid Duration", "Enter duration in minutes.");
      return;
    }
    setSaving(true);
    try {
      const calOverride = calories.trim() ? Math.round(Number(calories)) : undefined;
      const res = await api.createWorkout({
        workout_type: type,
        duration_mins: mins,
        calories_burned: calOverride,
        is_post_meal_walk: false,
      });
      setModalOpen(false);
      setCalories("");
      await Promise.all([loadWorkouts(), refreshLogs()]);
      onToast(`Logged ${mins} min ${type} (${res.workout.calories_burned} kcal).`);
    } catch (err) {
      Alert.alert(
        "Save Failed",
        err instanceof Error ? err.message : "Could not save workout.",
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (w: WorkoutLog) => {
    Alert.alert(
      "Delete Workout",
      `Remove ${w.workout_type} (${w.duration_mins} min)?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void api
              .deleteWorkout(w.id)
              .then(() => Promise.all([loadWorkouts(), refreshLogs()]))
              .catch(() => undefined);
          },
        },
      ],
    );
  };

  const steps = data?.steps ?? 0;
  const stepCals = data?.step_calories ?? 0;
  const totalActive = data?.total_active_calories ?? 0;
  const comboCount = data?.post_meal_walk_combo_count ?? 0;
  const workouts = data?.workouts ?? [];

  return (
    <View style={styles.container}>
      {/* Steps & Burn Hero Card */}
      <View style={styles.stepsCard}>
        <View style={styles.rowBetween}>
          <View style={styles.inlineRow}>
            <Footprints size={16} strokeWidth={2} color={colors.onSurface} />
            <Text style={[typography.labelUppercase, styles.kicker]}>
              STEPS & BURN
            </Text>
          </View>
          <View style={styles.sourcePill}>
            <Text style={[typography.caption, { color: colors.onSurface }]}>
              {sourceLabel(sensorSource).toUpperCase()}
            </Text>
          </View>
        </View>

        <View style={styles.stepValueRow}>
          <Text style={[typography.displayMd, { color: colors.onSurface }]}>
            {steps.toLocaleString("en-US")}
          </Text>
          <Text style={[typography.headlineSm, styles.kicker]}>steps</Text>
        </View>

        <View style={styles.rowBetween}>
          <Text style={[typography.bodySm, styles.kicker]}>
            Steps {stepCals} kcal · Total active {totalActive} kcal
          </Text>
          <Pressable
            onPress={() => void handleSyncSteps(!sensorSource)}
            disabled={syncing}
            style={styles.syncBtn}
          >
            <RefreshCw size={13} strokeWidth={2} color={colors.onInverse} />
            <Text style={[typography.caption, { color: colors.onInverse }]}>
              {syncing ? "SYNCING" : "SYNC"}
            </Text>
          </Pressable>
        </View>

        {!sensorSource ? (
          <Pressable
            onPress={() => void handleSyncSteps(true)}
            style={styles.connectBanner}
          >
            <Text style={[typography.labelMd, { color: colors.onPrimary }]}>
              Connect Step Tracking (Health Connect / HealthKit / Pedometer)
            </Text>
          </Pressable>
        ) : null}
      </View>

      {/* 10-Min Post-Meal Walk Card (Always Unlocked) */}
      <View style={styles.walkCard}>
        <View style={styles.rowBetween}>
          <Text style={[typography.labelUppercase, { color: colors.primary }]}>
            POST-MEAL WALK LOOP
          </Text>
          <View style={styles.comboPill}>
            <Flame size={11} strokeWidth={2} color={colors.onPrimary} />
            <Text style={[typography.caption, { color: colors.onPrimary }]}>
              {comboCount} COMBO{comboCount === 1 ? "" : "S"}
            </Text>
          </View>
        </View>

        <Text style={[typography.headlineMd, { color: colors.onInverse }]}>
          Walk 10 minutes anytime
        </Text>
        <Text style={[typography.bodySm, { color: "rgba(244,242,236,0.72)" }]}>
          Start right away — pair it within 90 minutes of a meal to earn a Combo
          Bonus. Works with a timer even without Health permissions.
        </Text>

        <Pressable onPress={onStartWalk} style={styles.startWalkBtn}>
          <Play size={15} strokeWidth={2.2} color={colors.onPrimary} />
          <Text style={[typography.labelMd, { color: colors.onPrimary }]}>
            Start 10-Min Walk
          </Text>
        </Pressable>
      </View>

      {/* Manual Workout Presets */}
      <View style={styles.presetsSection}>
        <View style={styles.rowBetween}>
          <Text style={[typography.headlineSm, { color: colors.onSurface }]}>
            Log Workout
          </Text>
          <Pressable onPress={() => setModalOpen(true)} style={styles.addBtn}>
            <Plus size={14} strokeWidth={2} color={colors.onInverse} />
            <Text style={[typography.labelSm, { color: colors.onInverse }]}>
              Add
            </Text>
          </Pressable>
        </View>
        <View style={styles.chipRow}>
          {PRESETS.map((p) => (
            <Chip
              key={p.value}
              label={p.label}
              onPress={() => {
                setType(p.value);
                setModalOpen(true);
              }}
            />
          ))}
        </View>
      </View>

      {/* Today's Workouts List */}
      <View style={styles.list}>
        {workouts.length === 0 ? (
          <View style={styles.emptyCard}>
            <Activity size={18} strokeWidth={2} color={colors.onSurfaceVariant} />
            <Text style={[typography.bodySm, styles.kicker]}>
              No workouts logged yet today.
            </Text>
          </View>
        ) : (
          workouts.map((w) => (
            <View key={w.id} style={styles.workoutRow}>
              <View style={{ flex: 1, gap: 4 }}>
                <View style={styles.inlineRow}>
                  <Text style={[typography.caption, styles.kicker]}>
                    {w.workout_type.toUpperCase()} · {formatTime(w.logged_at)}
                  </Text>
                  {w.is_post_meal_walk ? (
                    <View style={styles.walkBadge}>
                      <Text style={[typography.caption, { color: colors.onPrimary }]}>
                        POST-MEAL
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[typography.cardTitle, { color: colors.onSurface }]}>
                  {w.duration_mins} min · {w.calories_burned} kcal
                </Text>
              </View>
              <Pressable onPress={() => confirmDelete(w)} style={styles.deleteBtn}>
                <Trash2 size={14} strokeWidth={2} color={colors.accent} />
              </Pressable>
            </View>
          ))
        )}
      </View>

      {/* Manual Workout Modal */}
      <Modal
        visible={modalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setModalOpen(false)}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={[typography.headlineMd, { color: colors.onSurface }]}>
                Log workout
              </Text>
              <Pressable onPress={() => setModalOpen(false)}>
                <X size={18} strokeWidth={2} color={colors.onSurface} />
              </Pressable>
            </View>

            <View style={styles.chipRow}>
              {PRESETS.map((p) => (
                <Chip
                  key={p.value}
                  label={p.label}
                  active={type === p.value}
                  onPress={() => setType(p.value)}
                />
              ))}
            </View>

            <TextInput
              value={duration}
              onChangeText={setDuration}
              keyboardType="number-pad"
              placeholder="Duration (mins)"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.input}
            />
            <TextInput
              value={calories}
              onChangeText={setCalories}
              keyboardType="number-pad"
              placeholder="Calories (optional — auto MET estimate)"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.input}
            />

            <Button
              label="Save Workout"
              onPress={() => void handleSaveWorkout()}
              loading={saving}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  stepsCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  inlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  kicker: {
    color: colors.onSurfaceVariant,
    fontVariant: ["tabular-nums"],
  },
  sourcePill: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  stepValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
  },
  syncBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  connectBanner: {
    marginTop: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    alignItems: "center",
  },
  walkCard: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  comboPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  startWalkBtn: {
    marginTop: spacing.xs,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    height: 44,
  },
  presetsSection: {
    gap: spacing.sm,
  },
  addBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.full,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  list: {
    gap: spacing.sm,
  },
  emptyCard: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.xl,
  },
  workoutRow: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  walkBadge: {
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  deleteBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(14,15,12,0.5)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.gutter,
  },
  modalCard: {
    width: "100%",
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
  },
  input: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 44,
    ...typography.bodyMd,
    color: colors.onSurface,
    fontVariant: ["tabular-nums"],
  },
});
