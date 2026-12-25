import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { PiggyBank, Wallet } from "lucide-react-native";
import {
  colors,
  formatCurrency,
  radius,
  spacing,
  typography,
} from "../../theme/tokens";
import { useLogs } from "../../context/LogsContext";
import type { MeResponse } from "../../types/api";

interface WealthDashboardProps {
  me: MeResponse;
}

export function WealthDashboard({ me }: WealthDashboardProps) {
  const { expenseTotals, expenses } = useLogs();
  const wb = me.wealth_baseline;
  const currency = wb?.currency ?? "INR";
  const isOverLimit =
    wb != null &&
    wb.daily_safe_spend_limit > 0 &&
    expenseTotals.total > wb.daily_safe_spend_limit;
  const toneLabel =
    me.user_profile.notification_tone === "playful_roast"
      ? "PLAYFUL ROAST"
      : "GENTLE COACH";

  return (
    <View style={styles.container}>
      {/* Hero Metric Card — single ember numeral on screen per style.md */}
      <View style={styles.heroCard}>
        <Text style={[typography.labelUppercase, styles.kicker]}>
          DAILY SAFE SPEND LIMIT
        </Text>
        <View style={styles.heroRow}>
          <Text
            style={[
              typography.displayXl,
              isOverLimit ? styles.heroNumeralMuted : styles.heroNumeral,
            ]}
          >
            {wb ? formatCurrency(wb.daily_safe_spend_limit, currency) : "—"}
          </Text>
          <Text style={[typography.headlineSm, styles.heroUnit]}>/ day</Text>
        </View>
        <Text style={[typography.bodySm, styles.metaText]}>
          Derived from income minus fixed essentials & savings target, capped by
          your discretionary budget.
        </Text>
      </View>

      {/* 2-column stat tiles — single lime tile per screen per style.md */}
      <View style={styles.grid}>
        <View style={styles.accentTile}>
          <View style={styles.tileHeader}>
            <PiggyBank size={18} strokeWidth={2} color={colors.onPrimary} />
            <Text style={[typography.labelUppercase, { color: "rgba(14,15,12,0.6)" }]}>
              SAVINGS
            </Text>
          </View>
          <View>
            <Text
              style={[typography.numeralMd, { color: colors.onPrimary }]}
              numberOfLines={1}
            >
              {wb ? formatCurrency(wb.current_savings, currency) : "—"}
            </Text>
            <Text style={[typography.bodySm, { color: "rgba(14,15,12,0.65)", marginTop: 4 }]}>
              Current balance
            </Text>
          </View>
        </View>

        <View style={styles.softTile}>
          <View style={styles.tileHeader}>
            <Wallet size={18} strokeWidth={2} color={colors.onSurface} />
            <Text style={[typography.labelUppercase, styles.kicker]}>
              TODAY
            </Text>
          </View>
          <View>
            <View style={styles.tileValueRow}>
              <Text
                style={[
                  typography.numeralMd,
                  { color: isOverLimit ? colors.accent : colors.onSurface },
                ]}
                numberOfLines={1}
              >
                {formatCurrency(expenseTotals.total, currency)}
              </Text>
              <Text style={[typography.labelMd, { color: colors.onSurfaceVariant }]}>
                spent
              </Text>
            </View>
            <Text
              style={[
                typography.bodySm,
                styles.metaText,
                { marginTop: 4 },
                isOverLimit && { color: colors.accent },
              ]}
            >
              {expenses.length === 0
                ? "Tap + to log spend"
                : isOverLimit
                ? `${formatCurrency(expenseTotals.total - (wb?.daily_safe_spend_limit ?? 0), currency)} over limit`
                : `Ess ${formatCurrency(expenseTotals.essential, currency)} · Opt ${formatCurrency(expenseTotals.not_necessary, currency)}`}
            </Text>
          </View>
        </View>
      </View>

      {/* Dark Feature Card */}
      <View style={styles.inverseCard}>
        <View style={styles.inverseHeader}>
          <Text style={[typography.labelUppercase, { color: "rgba(244,242,236,0.6)" }]}>
            {toneLabel}
          </Text>
          <Text style={[typography.labelUppercase, { color: colors.primary }]}>
            PHASE 3
          </Text>
        </View>
        <Text style={[typography.headlineMd, { color: colors.onInverse }]}>
          Monthly guardrails ready.
        </Text>
        <Text style={[typography.bodySm, { color: "rgba(244,242,236,0.68)" }]}>
          Expense tracking splits every rupee into Essential, Not Necessary, and
          Investment—powering your live savings runway.
        </Text>
      </View>

      {/* Monthly Breakdown Strip */}
      <View style={styles.breakdownCard}>
        <Text style={[typography.headlineSm, { color: colors.onSurface }]}>
          Monthly Breakdown
        </Text>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={[typography.bodyMd, styles.metaText]}>Monthly Income</Text>
          <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
            {wb ? formatCurrency(wb.monthly_income, currency) : "—"}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={[typography.bodyMd, styles.metaText]}>
            Fixed Essentials
          </Text>
          <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
            {wb ? formatCurrency(wb.monthly_fixed_essentials, currency) : "—"}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={[typography.bodyMd, styles.metaText]}>Savings Target</Text>
          <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
            {wb ? formatCurrency(wb.monthly_savings_target, currency) : "—"}
          </Text>
        </View>
        <View style={styles.row}>
          <Text style={[typography.bodyMd, styles.metaText]}>
            Discretionary Cap
          </Text>
          <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
            {wb ? formatCurrency(wb.monthly_discretionary_limit, currency) : "—"}
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  heroCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  kicker: {
    color: colors.onSurfaceVariant,
  },
  heroRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.sm,
    marginTop: 2,
  },
  heroNumeral: {
    color: colors.accent, // single ember hero metric
    fontSize: 48,
    lineHeight: 50,
  },
  heroNumeralMuted: {
    color: colors.onSurface,
    fontSize: 48,
    lineHeight: 50,
  },
  heroUnit: {
    color: colors.onSurfaceVariant,
  },
  metaText: {
    color: colors.onSurfaceVariant,
    fontVariant: ["tabular-nums"],
  },
  grid: {
    flexDirection: "row",
    gap: spacing.md,
  },
  accentTile: {
    flex: 1,
    backgroundColor: colors.primary, // single lime tile on screen
    borderRadius: radius.lg,
    padding: spacing.lg,
    minHeight: 138,
    justifyContent: "space-between",
  },
  softTile: {
    flex: 1,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    minHeight: 138,
    justifyContent: "space-between",
  },
  tileHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  tileValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
    flexWrap: "wrap",
  },
  inverseCard: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  inverseHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  breakdownCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
});
