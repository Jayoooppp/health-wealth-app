import React, { useMemo, useState } from "react";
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
import { Pencil, Receipt, Trash2, X } from "lucide-react-native";
import { Button } from "../../components/Button";
import { Chip } from "../../components/Chip";
import { useLogs } from "../../context/LogsContext";
import {
  colors,
  formatCurrency,
  radius,
  spacing,
  typography,
} from "../../theme/tokens";
import type {
  ExpenseCategory,
  ExpenseLog,
  ExpenseType,
  MeResponse,
} from "../../types/api";

interface ExpensesTabProps {
  me: MeResponse;
  onOpenQuickLog: () => void;
}

type FilterType = "all" | ExpenseType;

const FILTERS: { value: FilterType; label: string }[] = [
  { value: "all", label: "All" },
  { value: "essential", label: "Essential" },
  { value: "not_necessary", label: "Not Necessary" },
  { value: "investment", label: "Investment" },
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

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function typeBadgeLabel(t: ExpenseType): string {
  if (t === "essential") return "ESSENTIAL";
  if (t === "investment") return "INVEST";
  return "DISCRETIONARY";
}

export function ExpensesTab({ me, onOpenQuickLog }: ExpensesTabProps) {
  const { expenses, expenseTotals, currency, dateLabel, editExpense, removeExpense } =
    useLogs();
  const limit = me.wealth_baseline?.daily_safe_spend_limit ?? 0;

  const [filter, setFilter] = useState<FilterType>("all");
  const [editing, setEditing] = useState<ExpenseLog | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editType, setEditType] = useState<ExpenseType>("not_necessary");
  const [editCategory, setEditCategory] = useState<ExpenseCategory>("food");
  const [saving, setSaving] = useState(false);

  const visibleExpenses = useMemo(
    () =>
      filter === "all"
        ? expenses
        : expenses.filter((e) => e.expense_type === filter),
    [expenses, filter],
  );

  const openEdit = (e: ExpenseLog) => {
    setEditing(e);
    setEditTitle(e.title);
    setEditAmount(String(e.amount));
    setEditType(e.expense_type);
    setEditCategory(e.category);
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    if (!editTitle.trim()) return;
    setSaving(true);
    try {
      await editExpense(editing.id, {
        title: editTitle.trim(),
        amount: Math.max(0, Number(editAmount) || 0),
        expense_type: editType,
        category: editCategory,
      });
      setEditing(null);
    } catch (err) {
      Alert.alert(
        "Update Failed",
        err instanceof Error ? err.message : "Could not update expense.",
      );
    } finally {
      setSaving(false);
    }
  };

  const confirmDelete = (e: ExpenseLog) => {
    Alert.alert(
      "Delete Expense",
      `Remove "${e.title}" (${formatCurrency(e.amount, e.currency)})?`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            void removeExpense(e.id).catch((err) =>
              Alert.alert(
                "Delete Failed",
                err instanceof Error ? err.message : "Could not delete expense.",
              ),
            );
          },
        },
      ],
    );
  };

  return (
    <View style={styles.container}>
      {/* Daily Spend Summary Strip */}
      <View style={styles.summaryCard}>
        <View style={styles.summaryTop}>
          <Text style={[typography.labelUppercase, styles.kicker]}>
            {dateLabel || "TODAY"} · EXPENSES
          </Text>
          <Text style={[typography.labelSm, styles.kicker]}>
            Limit {formatCurrency(limit, currency)}
          </Text>
        </View>

        <Text style={[typography.displayMd, { color: colors.accent }]}>
          {formatCurrency(expenseTotals.total, currency)}
        </Text>

        <View style={styles.divider} />

        <View style={styles.stripRow}>
          <View style={styles.stripItem}>
            <Text style={[typography.caption, styles.kicker]}>ESSENTIAL</Text>
            <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
              {formatCurrency(expenseTotals.essential, currency)}
            </Text>
          </View>
          <View style={styles.stripItem}>
            <Text style={[typography.caption, styles.kicker]}>NOT NEC.</Text>
            <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
              {formatCurrency(expenseTotals.not_necessary, currency)}
            </Text>
          </View>
          <View style={styles.stripItem}>
            <Text style={[typography.caption, styles.kicker]}>INVESTED</Text>
            <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
              {formatCurrency(expenseTotals.investment, currency)}
            </Text>
          </View>
        </View>
      </View>

      {/* Filter Chips */}
      <View style={styles.chipRow}>
        {FILTERS.map((f) => (
          <Chip
            key={f.value}
            label={f.label}
            active={filter === f.value}
            onPress={() => setFilter(f.value)}
          />
        ))}
      </View>

      {/* Expense List */}
      {visibleExpenses.length === 0 ? (
        <View style={styles.emptyCard}>
          <View style={styles.emptyIcon}>
            <Receipt size={20} strokeWidth={2} color={colors.primary} />
          </View>
          <Text style={[typography.headlineMd, { color: colors.onSurface }]}>
            {filter === "all" ? "No expenses today" : `No ${filter.replace("_", " ")} entries`}
          </Text>
          <Text style={[typography.bodySm, styles.kicker, { textAlign: "center" }]}>
            Log manually or hold + to speak a meal and expense together in one
            sentence.
          </Text>
          <Button label="Add Expense" onPress={onOpenQuickLog} />
        </View>
      ) : (
        <View style={styles.list}>
          {visibleExpenses.map((e) => (
            <View key={e.id} style={styles.row}>
              <View style={styles.rowBody}>
                <View style={styles.metaTop}>
                  <View
                    style={[
                      styles.badge,
                      e.expense_type === "investment"
                        ? styles.badgeLime
                        : e.expense_type === "essential"
                        ? styles.badgeInk
                        : styles.badgeAlt,
                    ]}
                  >
                    <Text
                      style={[
                        typography.caption,
                        {
                          color:
                            e.expense_type === "investment"
                              ? colors.onPrimary
                              : e.expense_type === "essential"
                              ? colors.onInverse
                              : colors.onSurface,
                        },
                      ]}
                    >
                      {typeBadgeLabel(e.expense_type)}
                    </Text>
                  </View>
                  <Text style={[typography.caption, styles.kicker]}>
                    {e.category.toUpperCase()}
                  </Text>
                  <Text style={[typography.caption, styles.kicker]}>
                    · {formatTime(e.logged_at)}
                  </Text>
                </View>

                <Text style={[typography.cardTitle, { color: colors.onSurface }]}>
                  {e.title}
                </Text>
              </View>

              <View style={styles.rightCol}>
                <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
                  {formatCurrency(e.amount, e.currency)}
                </Text>
                <View style={styles.actions}>
                  <Pressable onPress={() => openEdit(e)} style={styles.iconBtn} hitSlop={6}>
                    <Pencil size={13} strokeWidth={2} color={colors.onSurface} />
                  </Pressable>
                  <Pressable onPress={() => confirmDelete(e)} style={styles.iconBtn} hitSlop={6}>
                    <Trash2 size={13} strokeWidth={2} color={colors.accent} />
                  </Pressable>
                </View>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Edit Expense Modal */}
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
                Edit expense
              </Text>
              <Pressable onPress={() => setEditing(null)}>
                <X size={18} strokeWidth={2} color={colors.onSurface} />
              </Pressable>
            </View>

            <TextInput
              value={editTitle}
              onChangeText={setEditTitle}
              placeholder="Title"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.editInput}
            />
            <TextInput
              value={editAmount}
              onChangeText={setEditAmount}
              keyboardType="decimal-pad"
              placeholder="Amount"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.editInput}
            />

            <View style={styles.chipRow}>
              {EXPENSE_TYPES.map((t) => (
                <Chip
                  key={t.value}
                  label={t.label}
                  active={editType === t.value}
                  onPress={() => setEditType(t.value)}
                />
              ))}
            </View>

            <View style={styles.chipRow}>
              {CATEGORIES.map((c) => (
                <Chip
                  key={c}
                  label={c.charAt(0).toUpperCase() + c.slice(1)}
                  active={editCategory === c}
                  onPress={() => setEditCategory(c)}
                />
              ))}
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
  kicker: {
    color: colors.onSurfaceVariant,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.xs,
  },
  stripRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  stripItem: {
    gap: 4,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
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
    alignItems: "center",
    gap: spacing.md,
  },
  rowBody: {
    flex: 1,
    gap: 6,
  },
  metaTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  badge: {
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  badgeInk: {
    backgroundColor: colors.surfaceInverse,
  },
  badgeLime: {
    backgroundColor: colors.primary,
  },
  badgeAlt: {
    backgroundColor: colors.surfaceAlt,
  },
  rightCol: {
    alignItems: "flex-end",
    gap: 6,
  },
  actions: {
    flexDirection: "row",
    gap: 6,
  },
  iconBtn: {
    width: 28,
    height: 28,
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
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  editInput: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    height: 44,
    ...typography.bodyMd,
    color: colors.onSurface,
    fontVariant: ["tabular-nums"],
  },
});
