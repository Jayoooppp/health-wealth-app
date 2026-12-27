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
  Flame,
  Plus,
  Trash2,
  TrendingUp,
  Wallet,
  X,
} from "lucide-react-native";
import { api } from "../../api/client";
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
  ExpenseLog,
  IncomeLog,
  IncomeSourceType,
  WealthGrowthResponse,
} from "../../types/api";

interface InvestmentsTabProps {
  onToast: (msg: string) => void;
  refreshSignal: number;
}

const INCOME_SOURCES: { value: IncomeSourceType; label: string }[] = [
  { value: "salary", label: "Salary" },
  { value: "freelance", label: "Freelance" },
  { value: "dividend", label: "Dividend" },
  { value: "savings_transfer", label: "Savings" },
  { value: "other", label: "Other" },
];

export function InvestmentsTab({ onToast, refreshSignal }: InvestmentsTabProps) {
  const { refreshLogs } = useLogs();
  const [data, setData] = useState<WealthGrowthResponse | null>(null);
  const [segment, setSegment] = useState<"investments" | "income">("investments");

  // Investment modal
  const [invOpen, setInvOpen] = useState(false);
  const [invTitle, setInvTitle] = useState("");
  const [invAmount, setInvAmount] = useState("");
  const [savingInv, setSavingInv] = useState(false);

  // Income modal
  const [incOpen, setIncOpen] = useState(false);
  const [incTitle, setIncTitle] = useState("");
  const [incAmount, setIncAmount] = useState("");
  const [incSource, setIncSource] = useState<IncomeSourceType>("salary");
  const [savingInc, setSavingInc] = useState(false);

  const loadGrowth = useCallback(async () => {
    try {
      const res = await api.getWealthGrowth();
      setData(res);
    } catch {
      // Keep previous data cleanly.
    }
  }, []);

  useEffect(() => {
    void loadGrowth();
  }, [loadGrowth, refreshSignal]);

  const handleSaveInvestment = async () => {
    const amount = Number(invAmount);
    if (!invTitle.trim() || !amount || amount <= 0) {
      Alert.alert("Invalid Entry", "Enter a title and positive amount.");
      return;
    }
    setSavingInv(true);
    try {
      await api.createInvestment({ title: invTitle.trim(), amount });
      setInvTitle("");
      setInvAmount("");
      setInvOpen(false);
      await Promise.all([loadGrowth(), refreshLogs()]);
      onToast("Investment logged.");
    } catch (err) {
      Alert.alert(
        "Save Failed",
        err instanceof Error ? err.message : "Could not save investment.",
      );
    } finally {
      setSavingInv(false);
    }
  };

  const handleSaveIncome = async () => {
    const amount = Number(incAmount);
    if (!incTitle.trim() || !amount || amount <= 0) {
      Alert.alert("Invalid Entry", "Enter a title and positive amount.");
      return;
    }
    setSavingInc(true);
    try {
      await api.createIncome({
        title: incTitle.trim(),
        amount,
        source_type: incSource,
      });
      setIncTitle("");
      setIncAmount("");
      setIncOpen(false);
      await Promise.all([loadGrowth(), refreshLogs()]);
      onToast("Income logged.");
    } catch (err) {
      Alert.alert(
        "Save Failed",
        err instanceof Error ? err.message : "Could not save income.",
      );
    } finally {
      setSavingInc(false);
    }
  };

  const confirmDeleteInvestment = (item: ExpenseLog) => {
    Alert.alert("Delete Investment", `Remove "${item.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void api
            .deleteExpense(item.id)
            .then(() => Promise.all([loadGrowth(), refreshLogs()]))
            .catch(() => undefined);
        },
      },
    ]);
  };

  const confirmDeleteIncome = (item: IncomeLog) => {
    Alert.alert("Delete Income", `Remove "${item.title}"?`, [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => {
          void api
            .deleteIncome(item.id)
            .then(() => Promise.all([loadGrowth(), refreshLogs()]))
            .catch(() => undefined);
        },
      },
    ]);
  };

  const currency = data?.currency ?? "INR";
  const invested = data?.mtd_invested ?? 0;
  const target = data?.monthly_savings_target ?? 0;
  const income = data?.mtd_income ?? 0;
  const pct = Math.min(100, Math.round(data?.target_progress_pct ?? 0));
  const streak = data?.investment_streak_days ?? 0;

  return (
    <View style={styles.container}>
      {/* Monthly Growth Hero Card */}
      <View style={styles.heroCard}>
        <View style={styles.rowBetween}>
          <Text style={[typography.labelUppercase, { color: colors.primary }]}>
            {data?.month ?? "THIS MONTH"} · GROWTH
          </Text>
          <View style={styles.streakPill}>
            <Flame size={11} strokeWidth={2} color={colors.onPrimary} />
            <Text style={[typography.caption, { color: colors.onPrimary }]}>
              {streak}D STREAK
            </Text>
          </View>
        </View>

        <View style={styles.valueRow}>
          <Text style={[typography.displayMd, { color: colors.onInverse }]}>
            {formatCurrency(invested, currency)}
          </Text>
          <Text style={[typography.labelMd, { color: "rgba(244,242,236,0.6)" }]}>
            / {formatCurrency(target, currency)} goal
          </Text>
        </View>

        <View style={styles.track}>
          <View style={[styles.fill, { width: `${pct}%` }]} />
        </View>

        <View style={styles.rowBetween}>
          <Text style={[typography.bodySm, { color: "rgba(244,242,236,0.7)" }]}>
            {pct}% of savings target
          </Text>
          <Text style={[typography.bodySm, { color: "rgba(244,242,236,0.7)" }]}>
            Income {formatCurrency(income, currency)}
          </Text>
        </View>
      </View>

      {/* Quick Action Buttons */}
      <View style={styles.actionRow}>
        <Button
          label="Log Investment"
          onPress={() => setInvOpen(true)}
          icon={<Plus size={15} strokeWidth={2.2} color={colors.onInverse} />}
          style={{ flex: 1 }}
        />
        <Button
          label="Log Income"
          variant="secondary"
          onPress={() => setIncOpen(true)}
          icon={<Wallet size={15} strokeWidth={2} color={colors.onSurface} />}
          style={{ flex: 1 }}
        />
      </View>

      {/* Segmented Activity Switch */}
      <View style={styles.segTrack}>
        <Pressable
          onPress={() => setSegment("investments")}
          style={[
            styles.segPill,
            segment === "investments" && styles.segActive,
          ]}
        >
          <Text
            style={[
              typography.labelMd,
              {
                color:
                  segment === "investments"
                    ? colors.onInverse
                    : colors.onSurfaceVariant,
              },
            ]}
          >
            Investments ({data?.investments.length ?? 0})
          </Text>
        </Pressable>
        <Pressable
          onPress={() => setSegment("income")}
          style={[styles.segPill, segment === "income" && styles.segActive]}
        >
          <Text
            style={[
              typography.labelMd,
              {
                color:
                  segment === "income"
                    ? colors.onInverse
                    : colors.onSurfaceVariant,
              },
            ]}
          >
            Income ({data?.incomes.length ?? 0})
          </Text>
        </Pressable>
      </View>

      {/* Activity List */}
      <View style={styles.list}>
        {segment === "investments" ? (
          (data?.investments.length ?? 0) === 0 ? (
            <View style={styles.emptyCard}>
              <TrendingUp size={18} strokeWidth={2} color={colors.onSurfaceVariant} />
              <Text style={[typography.bodySm, styles.kicker]}>
                No investments logged this month yet.
              </Text>
            </View>
          ) : (
            data?.investments.map((item) => (
              <View key={item.id} style={styles.rowCard}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={[typography.caption, styles.kicker]}>
                    {item.category.toUpperCase()}
                  </Text>
                  <Text style={[typography.cardTitle, { color: colors.onSurface }]}>
                    {item.title}
                  </Text>
                </View>
                <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
                  {formatCurrency(item.amount, item.currency)}
                </Text>
                <Pressable
                  onPress={() => confirmDeleteInvestment(item)}
                  style={styles.deleteBtn}
                >
                  <Trash2 size={14} strokeWidth={2} color={colors.accent} />
                </Pressable>
              </View>
            ))
          )
        ) : (data?.incomes.length ?? 0) === 0 ? (
          <View style={styles.emptyCard}>
            <Wallet size={18} strokeWidth={2} color={colors.onSurfaceVariant} />
            <Text style={[typography.bodySm, styles.kicker]}>
              No income entries logged this month yet.
            </Text>
          </View>
        ) : (
          data?.incomes.map((item) => (
            <View key={item.id} style={styles.rowCard}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[typography.caption, styles.kicker]}>
                  {item.source_type.replace("_", " ").toUpperCase()}
                </Text>
                <Text style={[typography.cardTitle, { color: colors.onSurface }]}>
                  {item.title}
                </Text>
              </View>
              <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
                {formatCurrency(item.amount, item.currency)}
              </Text>
              <Pressable
                onPress={() => confirmDeleteIncome(item)}
                style={styles.deleteBtn}
              >
                <Trash2 size={14} strokeWidth={2} color={colors.accent} />
              </Pressable>
            </View>
          ))
        )}
      </View>

      {/* Log Investment Modal */}
      <Modal
        visible={invOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setInvOpen(false)}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={[typography.headlineMd, { color: colors.onSurface }]}>
                Log investment / SIP
              </Text>
              <Pressable onPress={() => setInvOpen(false)}>
                <X size={18} strokeWidth={2} color={colors.onSurface} />
              </Pressable>
            </View>
            <TextInput
              value={invTitle}
              onChangeText={setInvTitle}
              placeholder="e.g. Nifty 50 Index SIP"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.input}
            />
            <TextInput
              value={invAmount}
              onChangeText={setInvAmount}
              keyboardType="decimal-pad"
              placeholder={`Amount (${currency})`}
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.input}
            />
            <Button
              label="Save Investment"
              onPress={() => void handleSaveInvestment()}
              loading={savingInv}
            />
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Log Income Modal */}
      <Modal
        visible={incOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setIncOpen(false)}
      >
        <KeyboardAvoidingView behavior="padding" style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.rowBetween}>
              <Text style={[typography.headlineMd, { color: colors.onSurface }]}>
                Log income / savings
              </Text>
              <Pressable onPress={() => setIncOpen(false)}>
                <X size={18} strokeWidth={2} color={colors.onSurface} />
              </Pressable>
            </View>
            <TextInput
              value={incTitle}
              onChangeText={setIncTitle}
              placeholder="e.g. Monthly Salary"
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.input}
            />
            <TextInput
              value={incAmount}
              onChangeText={setIncAmount}
              keyboardType="decimal-pad"
              placeholder={`Amount (${currency})`}
              placeholderTextColor={colors.onSurfaceVariant}
              style={styles.input}
            />
            <View style={styles.chipRow}>
              {INCOME_SOURCES.map((s) => (
                <Chip
                  key={s.value}
                  label={s.label}
                  active={incSource === s.value}
                  onPress={() => setIncSource(s.value)}
                />
              ))}
            </View>
            <Button
              label="Save Income"
              onPress={() => void handleSaveIncome()}
              loading={savingInc}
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
  heroCard: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  rowBetween: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  streakPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  valueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    flexWrap: "wrap",
  },
  track: {
    height: 8,
    borderRadius: radius.sm,
    backgroundColor: "rgba(244,242,236,0.18)",
    overflow: "hidden",
    marginTop: 4,
  },
  fill: {
    height: "100%",
    backgroundColor: colors.primary,
  },
  actionRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  segTrack: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    padding: 4,
    gap: 4,
  },
  segPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.full,
    alignItems: "center",
  },
  segActive: {
    backgroundColor: colors.surfaceInverse,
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
  rowCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  kicker: {
    color: colors.onSurfaceVariant,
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
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
});
