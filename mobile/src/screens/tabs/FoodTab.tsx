import React, { useState } from "react";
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
import { Image } from "expo-image";
import { Pencil, Receipt, Trash2, Utensils, X } from "lucide-react-native";
import { Button } from "../../components/Button";
import { Chip } from "../../components/Chip";
import { useLogs } from "../../context/LogsContext";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { MealLog, MealType, MeResponse } from "../../types/api";

interface FoodTabProps {
  me: MeResponse;
  onOpenQuickLog: () => void;
}

const MEAL_TYPES: { value: MealType; label: string }[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export function FoodTab({ me, onOpenQuickLog }: FoodTabProps) {
  const { meals, totalCalories, dateLabel, editMeal, removeMeal } = useLogs();
  const target = me.health_baseline?.daily_calorie_target ?? 2000;
  const pct = target > 0 ? Math.min(100, Math.round((totalCalories / target) * 100)) : 0;

  const [editing, setEditing] = useState<MealLog | null>(null);
  const [editType, setEditType] = useState<MealType>("lunch");
  const [editCalories, setEditCalories] = useState("");
  const [saving, setSaving] = useState(false);

  const openEdit = (meal: MealLog) => {
    setEditing(meal);
    setEditType(meal.meal_type);
    setEditCalories(String(meal.total_calories));
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    const kcal = Math.max(0, Math.round(Number(editCalories) || 0));
    setSaving(true);
    try {
      await editMeal(editing.id, {
        meal_type: editType,
        total_calories: kcal,
      });
      setEditing(null);
    } catch (err) {
      Alert.alert(
        "Update Failed",
        err instanceof Error ? err.message : "Could not update meal.",
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (meal: MealLog) => {
    Alert.alert(
      "Delete Meal",
      `Remove this ${meal.meal_type} (${meal.total_calories} kcal)?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void removeMeal(meal.id).catch((err) =>
              Alert.alert(
                "Delete Failed",
                err instanceof Error ? err.message : "Could not delete meal.",
              ),
            );
          },
        },
      ],
    );
  };

  return (
    <View style={styles.container}>
      {/* Summary Header */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <Text style={[typography.labelUppercase, styles.kicker]}>
            {dateLabel || "TODAY"} · FOOD LOG
          </Text>
          <Text style={[typography.labelSm, styles.kicker]}>{pct}% of goal</Text>
        </View>
        <View style={styles.summaryValueRow}>
          <Text style={[typography.displayMd, { color: colors.accent }]}>
            {totalCalories.toLocaleString("en-US")}
          </Text>
          <Text style={[typography.headlineSm, styles.kicker]}>
            / {target.toLocaleString("en-US")} kcal
          </Text>
        </View>
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${pct}%` }]} />
        </View>
      </View>

      {/* Meal Timeline */}
      {meals.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Utensils size={20} strokeWidth={2} color={colors.primary} />
          </View>
          <Text style={[typography.headlineMd, { color: colors.onSurface }]}>
            No meals logged yet
          </Text>
          <Text style={[typography.bodySm, styles.kicker, { textAlign: "center" }]}>
            Snap a meal photo, type a quick note, or press and hold + to speak in
            English or Hinglish.
          </Text>
          <Button label="Log First Meal" onPress={onOpenQuickLog} />
        </View>
      ) : (
        <View style={styles.list}>
          {meals.map((meal) => (
            <View key={meal.id} style={styles.row}>
              <View style={styles.thumbWrap}>
                {meal.photo_url ? (
                  <Image
                    source={{ uri: meal.photo_url }}
                    style={styles.thumb}
                    contentFit="cover"
                  />
                ) : (
                  <Utensils
                    size={22}
                    strokeWidth={1.8}
                    color="rgba(244,242,236,0.5)"
                  />
                )}
              </View>

              <View style={styles.rowBody}>
                <View style={styles.rowMetaTop}>
                  <View style={styles.typePill}>
                    <Text style={[typography.caption, { color: colors.onInverse }]}>
                      {meal.meal_type.toUpperCase()}
                    </Text>
                  </View>
                  <Text style={[typography.caption, styles.kicker]}>
                    {formatTime(meal.logged_at)}
                  </Text>
                  {meal.linked_expense_id ? (
                    <View style={styles.linkedTag}>
                      <Receipt size={10} strokeWidth={2} color={colors.onSurface} />
                      <Text style={[typography.caption, { color: colors.onSurface }]}>
                        PAID
                      </Text>
                    </View>
                  ) : null}
                </View>

                <Text style={[typography.cardTitle, { color: colors.onSurface }]} numberOfLines={2}>
                  {meal.items.length > 0
                    ? meal.items.map((i) => i.name).join(", ")
                    : `${meal.meal_type.charAt(0).toUpperCase() + meal.meal_type.slice(1)} meal`}
                </Text>

                <View style={styles.rowBottom}>
                  <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
                    {meal.total_calories}{" "}
                    <Text style={[typography.bodySm, styles.kicker]}>kcal</Text>
                  </Text>
                  <View style={styles.actions}>
                    <Pressable
                      onPress={() => openEdit(meal)}
                      style={styles.iconBtn}
                      hitSlop={6}
                    >
                      <Pencil size={14} strokeWidth={2} color={colors.onSurface} />
                    </Pressable>
                    <Pressable
                      onPress={() => confirmDelete(meal)}
                      style={styles.iconBtn}
                      hitSlop={6}
                    >
                      <Trash2 size={14} strokeWidth={2} color={colors.accent} />
                    </Pressable>
                  </View>
                </View>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Quick Edit Meal Modal */}
      <Modal
        visible={editing != null}
        transparent
        animationType="fade"
        onRequestClose={() => setEditing(null)}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={[typography.headlineMd, { color: colors.onSurface }]}>
                Edit meal
              </Text>
              <Pressable onPress={() => setEditing(null)}>
                <X size={18} strokeWidth={2} color={colors.onSurface} />
              </Pressable>
            </View>

            <View style={styles.chipRow}>
              {MEAL_TYPES.map((m) => (
                <Chip
                  key={m.value}
                  label={m.label}
                  active={editType === m.value}
                  onPress={() => setEditType(m.value)}
                />
              ))}
            </View>

            <View style={{ gap: 6 }}>
              <Text style={[typography.labelUppercase, styles.kicker]}>
                TOTAL CALORIES (KCAL)
              </Text>
              <TextInput
                value={editCalories}
                onChangeText={setEditCalories}
                keyboardType="number-pad"
                style={styles.editInput}
              />
            </View>

            <Button
              label="Save Changes"
              onPress={() => void handleSaveEdit()}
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
  summaryCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  summaryTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  summaryValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.sm,
  },
  kicker: {
    color: colors.onSurfaceVariant,
  },
  track: {
    height: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.borderStrong,
    overflow: "hidden",
    marginTop: 4,
  },
  fill: {
    height: "100%",
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceInverse,
  },
  emptyCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.xxl,
    alignItems: "center",
    gap: spacing.md,
  },
  emptyIcon: {
    width: 48,
    height: 48,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceInverse,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    gap: spacing.md,
  },
  row: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: "row",
    gap: spacing.lg,
    alignItems: "center",
  },
  thumbWrap: {
    width: 72,
    height: 72,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceInverse,
    overflow: "hidden",
    alignItems: "center",
    justifyContent: "center",
  },
  thumb: {
    width: "100%",
    height: "100%",
  },
  rowBody: {
    flex: 1,
    gap: 6,
  },
  rowMetaTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  typePill: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  linkedTag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  rowBottom: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  actions: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  iconBtn: {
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
    gap: spacing.lg,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  editInput: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 46,
    ...typography.bodyMd,
    fontSize: 16,
    color: colors.onSurface,
    fontVariant: ["tabular-nums"],
  },
});
