import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AlertCircle, Check, Plus, Trash2, X } from "lucide-react-native";
import { api, type FileAttachment } from "../api/client";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type {
  ExpenseCategory,
  ExpenseDraft,
  ExpenseType,
  IncomeDraft,
  IncomeSourceType,
  MealDraft,
  MealItem,
  MealType,
  ParsedLogDraft,
  WorkoutDraft,
  WorkoutType,
} from "../types/api";
import { Button } from "./Button";
import { Chip } from "./Chip";

interface ConfirmationModalProps {
  visible: boolean;
  draft: ParsedLogDraft | null;
  inputMethod: string;
  localPhoto?: FileAttachment;
  defaultCurrency: string;
  onCancel: () => void;
  onConfirmed: (message: string) => void;
}

const MEAL_TYPES: { value: MealType; label: string }[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];

const EXPENSE_TYPES: { value: ExpenseType; label: string }[] = [
  { value: "essential", label: "Essential" },
  { value: "not_necessary", label: "Not Necessary" },
  { value: "investment", label: "Investment" },
];

const CATEGORIES: ExpenseCategory[] = [
  "food",
  "groceries",
  "travel",
  "bills",
  "shopping",
  "entertainment",
  "health",
  "investment",
  "other",
];

const WORKOUT_TYPES: { value: WorkoutType; label: string }[] = [
  { value: "walk", label: "Walk" },
  { value: "run", label: "Run" },
  { value: "strength", label: "Gym" },
  { value: "cycling", label: "Cycling" },
  { value: "yoga", label: "Yoga" },
  { value: "sports", label: "Sports" },
  { value: "other", label: "Other" },
];

const INCOME_SOURCES: { value: IncomeSourceType; label: string }[] = [
  { value: "salary", label: "Salary" },
  { value: "freelance", label: "Freelance" },
  { value: "dividend", label: "Dividend" },
  { value: "savings_transfer", label: "Savings" },
  { value: "other", label: "Other" },
];

export function ConfirmationModal({
  visible,
  draft,
  inputMethod,
  localPhoto,
  defaultCurrency,
  onCancel,
  onConfirmed,
}: ConfirmationModalProps) {
  const insets = useSafeAreaInsets();
  const [meal, setMeal] = useState<MealDraft | null>(null);
  const [expenses, setExpenses] = useState<ExpenseDraft[]>([]);
  const [workouts, setWorkouts] = useState<WorkoutDraft[]>([]);
  const [incomes, setIncomes] = useState<IncomeDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible || !draft) return;
    setMeal(
      draft.meal
        ? {
            ...draft.meal,
            items: draft.meal.items.map((item) => ({ ...item })),
          }
        : null,
    );
    setExpenses(draft.expenses.map((e) => ({ ...e })));
    setWorkouts((draft.workouts ?? []).map((w) => ({ ...w })));
    setIncomes((draft.incomes ?? []).map((inc) => ({ ...inc })));
    setError(null);
    setSaving(false);
  }, [visible, draft]);

  const recalcCalories = (items: MealItem[]) =>
    items.reduce((sum, item) => sum + (Number(item.estimated_calories) || 0), 0);

  const updateMealItem = (
    idx: number,
    patch: Partial<MealItem>,
  ) => {
    setMeal((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((it, i) =>
        i === idx ? { ...it, ...patch } : it,
      );
      return {
        ...prev,
        items,
        total_calories: recalcCalories(items),
      };
    });
  };

  const removeMealItem = (idx: number) => {
    setMeal((prev) => {
      if (!prev) return prev;
      const items = prev.items.filter((_, i) => i !== idx);
      return {
        ...prev,
        items,
        total_calories: recalcCalories(items),
      };
    });
  };

  const addMealItem = () => {
    setMeal((prev) => {
      if (!prev) return prev;
      const items = [
        ...prev.items,
        { name: "", quantity: "1", estimated_calories: 0 },
      ];
      return { ...prev, items };
    });
  };

  const updateExpense = (idx: number, patch: Partial<ExpenseDraft>) => {
    setExpenses((prev) =>
      prev.map((e, i) => (i === idx ? { ...e, ...patch } : e)),
    );
  };

  const removeExpense = (idx: number) => {
    setExpenses((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAttachLinkedExpense = () => {
    const title =
      meal?.items?.[0]?.name?.trim() ||
      (meal?.meal_type
        ? `${meal.meal_type.charAt(0).toUpperCase() + meal.meal_type.slice(1)} meal`
        : "Meal");
    setExpenses((prev) => [
      ...prev,
      {
        title,
        amount: 0,
        currency: defaultCurrency,
        expense_type: "not_necessary",
        category: "food",
        is_linked_to_meal: true,
        confidence: 1,
      },
    ]);
  };

  const handleConfirm = async () => {
    setError(null);
    if (!meal && expenses.length === 0 && workouts.length === 0 && incomes.length === 0) {
      setError("Nothing to save. Add an entry or cancel.");
      return;
    }

    const cleanedMeal = meal
      ? {
          ...meal,
          items: meal.items.filter((it) => it.name.trim().length > 0),
          total_calories:
            meal.items.length > 0
              ? recalcCalories(meal.items)
              : meal.total_calories,
        }
      : null;

    const cleanedExpenses = expenses.map((e) => ({
      ...e,
      title: e.title.trim() || "Expense",
      amount: Math.max(0, Number(e.amount) || 0),
    }));

    const cleanedWorkouts = workouts.map((w) => ({
      ...w,
      duration_mins: Math.max(1, Math.round(Number(w.duration_mins) || 15)),
      calories_burned: Math.max(0, Math.round(Number(w.calories_burned) || 0)),
    }));

    const cleanedIncomes = incomes
      .filter((i) => Number(i.amount) > 0)
      .map((i) => ({
        ...i,
        title: i.title.trim() || "Income",
        amount: Math.max(0, Number(i.amount) || 0),
      }));

    setSaving(true);
    try {
      await api.confirmLog(
        {
          input_method: inputMethod,
          meal: cleanedMeal,
          expenses: cleanedExpenses,
          workouts: cleanedWorkouts,
          incomes: cleanedIncomes,
        },
        cleanedMeal ? localPhoto : undefined,
      );

      const parts: string[] = [];
      if (cleanedMeal) parts.push("Meal");
      if (cleanedExpenses.length > 0) {
        parts.push(
          cleanedExpenses.length === 1
            ? "expense"
            : `${cleanedExpenses.length} expenses`,
        );
      }
      if (cleanedWorkouts.length > 0) {
        parts.push(
          cleanedWorkouts.length === 1
            ? "workout"
            : `${cleanedWorkouts.length} workouts`,
        );
      }
      if (cleanedIncomes.length > 0) {
        parts.push(
          cleanedIncomes.length === 1
            ? "income"
            : `${cleanedIncomes.length} incomes`,
        );
      }
      onConfirmed(`Saved ${parts.join(" + ")}!`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save log.");
    } finally {
      setSaving(false);
    }
  };

  const mealLowConf = meal != null && meal.confidence < 0.7;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={onCancel}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.screen}
      >
        <View
          style={[
            styles.header,
            { paddingTop: Math.max(insets.top + 12, 24) },
          ]}
        >
          <View>
            <Text style={[typography.labelUppercase, styles.kicker]}>
              REVIEW & CONFIRM
            </Text>
            <Text style={[typography.headlineMd, { color: colors.onSurface }]}>
              Check before saving
            </Text>
          </View>
          <Pressable style={styles.closeBtn} onPress={onCancel}>
            <X size={18} strokeWidth={2} color={colors.onSurface} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.body,
            { paddingBottom: Math.max(insets.bottom + 28, 36) },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Voice transcript snippet */}
          {draft?.transcript ? (
            <View style={styles.transcriptCard}>
              <Text style={[typography.caption, { color: colors.primary }]}>
                HEARD TRANSCRIPT
              </Text>
              <Text style={[typography.bodyMd, { color: colors.onInverse }]}>
                &ldquo;{draft.transcript}&rdquo;
              </Text>
            </View>
          ) : null}

          {/* Meal Section */}
          {meal ? (
            <View
              style={[
                styles.card,
                mealLowConf && styles.lowConfCard,
              ]}
            >
              <View style={styles.sectionHeader}>
                <View style={styles.inlineRow}>
                  <Text style={[typography.labelUppercase, styles.kicker]}>
                    MEAL
                  </Text>
                  {mealLowConf ? (
                    <View style={styles.warnBadge}>
                      <AlertCircle size={12} strokeWidth={2} color={colors.accent} />
                      <Text style={[typography.caption, { color: colors.accent }]}>
                        DOUBLE CHECK
                      </Text>
                    </View>
                  ) : null}
                </View>
                <Pressable onPress={() => setMeal(null)}>
                  <Trash2 size={16} strokeWidth={2} color={colors.onSurfaceVariant} />
                </Pressable>
              </View>

              {localPhoto ? (
                <Image
                  source={{ uri: localPhoto.uri }}
                  style={styles.photoPreview}
                  contentFit="cover"
                />
              ) : null}

              <View style={styles.chipRow}>
                {MEAL_TYPES.map((m) => (
                  <Chip
                    key={m.value}
                    label={m.label}
                    active={meal.meal_type === m.value}
                    onPress={() => setMeal({ ...meal, meal_type: m.value })}
                  />
                ))}
              </View>

              <View style={styles.itemsList}>
                {meal.items.map((item, idx) => (
                  <View key={idx} style={styles.itemRow}>
                    <TextInput
                      value={item.name}
                      onChangeText={(val) => updateMealItem(idx, { name: val })}
                      placeholder="Item name"
                      placeholderTextColor={colors.onSurfaceVariant}
                      style={[styles.itemInput, { flex: 1.5 }]}
                    />
                    <TextInput
                      value={String(item.estimated_calories)}
                      onChangeText={(val) =>
                        updateMealItem(idx, {
                          estimated_calories: Math.max(0, Number(val) || 0),
                        })
                      }
                      keyboardType="number-pad"
                      placeholder="kcal"
                      placeholderTextColor={colors.onSurfaceVariant}
                      style={[styles.itemInput, styles.kcalInput]}
                    />
                    <Pressable onPress={() => removeMealItem(idx)} hitSlop={8}>
                      <X size={16} strokeWidth={2} color={colors.onSurfaceVariant} />
                    </Pressable>
                  </View>
                ))}
              </View>

              <View style={styles.mealFooter}>
                <Pressable onPress={addMealItem} style={styles.addRowBtn}>
                  <Plus size={14} strokeWidth={2} color={colors.onSurface} />
                  <Text style={[typography.labelSm, { color: colors.onSurface }]}>
                    Add item
                  </Text>
                </Pressable>
                <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
                  {meal.total_calories}{" "}
                  <Text style={[typography.labelSm, styles.kicker]}>kcal</Text>
                </Text>
              </View>

              {expenses.length === 0 ? (
                <Pressable
                  onPress={handleAttachLinkedExpense}
                  style={styles.paidToggle}
                >
                  <Plus size={14} strokeWidth={2} color={colors.onInverse} />
                  <Text style={[typography.labelMd, { color: colors.onInverse }]}>
                    Paid for this? Attach expense
                  </Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}

          {/* Expenses Section (supports 1 or multiple expenses) */}
          {expenses.map((exp, idx) => {
            const lowConf = exp.confidence < 0.7;
            return (
              <View
                key={idx}
                style={[styles.card, lowConf && styles.lowConfCard]}
              >
                <View style={styles.sectionHeader}>
                  <View style={styles.inlineRow}>
                    <Text style={[typography.labelUppercase, styles.kicker]}>
                      {exp.is_linked_to_meal ? "LINKED EXPENSE" : `EXPENSE ${idx + 1}`}
                    </Text>
                    {lowConf ? (
                      <View style={styles.warnBadge}>
                        <AlertCircle size={12} strokeWidth={2} color={colors.accent} />
                        <Text style={[typography.caption, { color: colors.accent }]}>
                          CHECK
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Pressable onPress={() => removeExpense(idx)}>
                    <Trash2 size={16} strokeWidth={2} color={colors.onSurfaceVariant} />
                  </Pressable>
                </View>

                <View style={styles.twoCol}>
                  <TextInput
                    value={exp.title}
                    onChangeText={(val) => updateExpense(idx, { title: val })}
                    placeholder="Title"
                    placeholderTextColor={colors.onSurfaceVariant}
                    style={[styles.fieldInput, { flex: 1.4 }]}
                  />
                  <TextInput
                    value={exp.amount === 0 ? "" : String(exp.amount)}
                    onChangeText={(val) =>
                      updateExpense(idx, { amount: Number(val) || 0 })
                    }
                    keyboardType="decimal-pad"
                    placeholder={`Amount (${exp.currency})`}
                    placeholderTextColor={colors.onSurfaceVariant}
                    style={[styles.fieldInput, { flex: 0.9 }]}
                  />
                </View>

                <View style={styles.chipRow}>
                  {EXPENSE_TYPES.map((t) => (
                    <Chip
                      key={t.value}
                      label={t.label}
                      active={exp.expense_type === t.value}
                      onPress={() =>
                        updateExpense(idx, { expense_type: t.value })
                      }
                    />
                  ))}
                </View>

                <View style={styles.chipRow}>
                  {CATEGORIES.map((c) => (
                    <Chip
                      key={c}
                      label={c.charAt(0).toUpperCase() + c.slice(1)}
                      active={exp.category === c}
                      onPress={() => updateExpense(idx, { category: c })}
                    />
                  ))}
                </View>
              </View>
            );
          })}

          {/* Workouts Section (text/audio) */}
          {workouts.map((w, idx) => (
            <View
              key={`workout-${idx}`}
              style={[styles.card, w.confidence < 0.7 && styles.lowConfCard]}
            >
              <View style={styles.sectionHeader}>
                <Text style={[typography.labelUppercase, styles.kicker]}>
                  WORKOUT {workouts.length > 1 ? idx + 1 : ""}
                </Text>
                <Pressable
                  onPress={() =>
                    setWorkouts((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <Trash2 size={16} strokeWidth={2} color={colors.onSurfaceVariant} />
                </Pressable>
              </View>

              <View style={styles.chipRow}>
                {WORKOUT_TYPES.map((wt) => (
                  <Chip
                    key={wt.value}
                    label={wt.label}
                    active={w.workout_type === wt.value}
                    onPress={() =>
                      setWorkouts((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, workout_type: wt.value } : item,
                        ),
                      )
                    }
                  />
                ))}
              </View>

              <View style={styles.twoCol}>
                <TextInput
                  value={w.duration_mins === 0 ? "" : String(w.duration_mins)}
                  onChangeText={(val) =>
                    setWorkouts((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, duration_mins: Number(val) || 0 }
                          : item,
                      ),
                    )
                  }
                  keyboardType="number-pad"
                  placeholder="Duration (min)"
                  placeholderTextColor={colors.onSurfaceVariant}
                  style={[styles.fieldInput, { flex: 1 }]}
                />
                <TextInput
                  value={w.calories_burned === 0 ? "" : String(w.calories_burned)}
                  onChangeText={(val) =>
                    setWorkouts((prev) =>
                      prev.map((item, i) =>
                        i === idx
                          ? { ...item, calories_burned: Number(val) || 0 }
                          : item,
                      ),
                    )
                  }
                  keyboardType="number-pad"
                  placeholder="kcal (auto if blank)"
                  placeholderTextColor={colors.onSurfaceVariant}
                  style={[styles.fieldInput, { flex: 1 }]}
                />
              </View>
            </View>
          ))}

          {/* Income Section (text/audio) */}
          {incomes.map((inc, idx) => (
            <View
              key={`income-${idx}`}
              style={[styles.card, inc.confidence < 0.7 && styles.lowConfCard]}
            >
              <View style={styles.sectionHeader}>
                <Text style={[typography.labelUppercase, styles.kicker]}>
                  INCOME {incomes.length > 1 ? idx + 1 : ""}
                </Text>
                <Pressable
                  onPress={() =>
                    setIncomes((prev) => prev.filter((_, i) => i !== idx))
                  }
                >
                  <Trash2 size={16} strokeWidth={2} color={colors.onSurfaceVariant} />
                </Pressable>
              </View>

              <View style={styles.twoCol}>
                <TextInput
                  value={inc.title}
                  onChangeText={(val) =>
                    setIncomes((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, title: val } : item,
                      ),
                    )
                  }
                  placeholder="Title"
                  placeholderTextColor={colors.onSurfaceVariant}
                  style={[styles.fieldInput, { flex: 1.4 }]}
                />
                <TextInput
                  value={inc.amount === 0 ? "" : String(inc.amount)}
                  onChangeText={(val) =>
                    setIncomes((prev) =>
                      prev.map((item, i) =>
                        i === idx ? { ...item, amount: Number(val) || 0 } : item,
                      ),
                    )
                  }
                  keyboardType="decimal-pad"
                  placeholder={`Amount (${inc.currency})`}
                  placeholderTextColor={colors.onSurfaceVariant}
                  style={[styles.fieldInput, { flex: 0.9 }]}
                />
              </View>

              <View style={styles.chipRow}>
                {INCOME_SOURCES.map((s) => (
                  <Chip
                    key={s.value}
                    label={s.label}
                    active={inc.source_type === s.value}
                    onPress={() =>
                      setIncomes((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, source_type: s.value } : item,
                        ),
                      )
                    }
                  />
                ))}
              </View>
            </View>
          ))}

          {!meal && expenses.length === 0 && workouts.length === 0 && incomes.length === 0 ? (
            <View style={styles.card}>
              <Text style={[typography.headlineSm, { color: colors.onSurface }]}>
                Nothing detected
              </Text>
              <Text style={[typography.bodySm, styles.kicker]}>
                No meal, expense, workout, or income items remain in this draft. Cancel to try again.
              </Text>
            </View>
          ) : null}

          {error ? (
            <Text style={[typography.bodySm, { color: colors.accent }]}>
              {error}
            </Text>
          ) : null}

          <View style={styles.footerActions}>
            <Button
              label="Cancel"
              variant="secondary"
              onPress={onCancel}
              style={{ flex: 0.42 }}
            />
            <Button
              label="Confirm & Save"
              onPress={() => void handleConfirm()}
              loading={saving}
              disabled={!meal && expenses.length === 0 && workouts.length === 0 && incomes.length === 0}
              icon={<Check size={16} strokeWidth={2.2} color={colors.onInverse} />}
              style={{ flex: 1 }}
            />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.lg,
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
  body: {
    paddingHorizontal: spacing.gutter,
    gap: spacing.lg,
  },
  transcriptCard: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 6,
  },
  card: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
  },
  lowConfCard: {
    borderWidth: 1.5,
    borderColor: colors.accent,
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  inlineRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  warnBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceRaised,
  },
  photoPreview: {
    width: "100%",
    height: 180,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceInverse,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  itemsList: {
    gap: spacing.sm,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  itemInput: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 42,
    ...typography.bodyMd,
    color: colors.onSurface,
  },
  kcalInput: {
    width: 78,
    textAlign: "right",
    fontVariant: ["tabular-nums"],
  },
  mealFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: spacing.xs,
  },
  addRowBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.surfaceRaised,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
  paidToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.full,
    paddingVertical: 10,
    marginTop: 4,
  },
  twoCol: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  fieldInput: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 44,
    ...typography.bodyMd,
    color: colors.onSurface,
    fontVariant: ["tabular-nums"],
  },
  footerActions: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.xs,
  },
});
