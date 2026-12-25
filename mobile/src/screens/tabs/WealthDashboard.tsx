import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  ArrowRight,
  Calendar,
  Flame,
  PiggyBank,
  Receipt,
  Sparkles,
} from "lucide-react-native";
import { useLogs } from "../../context/LogsContext";
import {
  colors,
  formatCurrency,
  radius,
  spacing,
  typography,
} from "../../theme/tokens";
import type { ExpenseType, MeResponse } from "../../types/api";

interface WealthDashboardProps {
  me: MeResponse;
  onOpenSettings: () => void;
  onSeeAll: () => void;
  onOpenQuickLog: () => void;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function badgeLabel(t: ExpenseType): string {
  if (t === "essential") return "ESSENTIAL";
  if (t === "investment") return "INVEST";
  return "NOT NEC.";
}

export function WealthDashboard({
  me,
  onOpenSettings,
  onSeeAll,
  onOpenQuickLog,
}: WealthDashboardProps) {
  const { wealthDashboard, expenses, expenseTotals, currency } = useLogs();
  const wb = me.wealth_baseline;
  const [splitWindow, setSplitWindow] = useState<"today" | "mtd">("today");

  const activeCurrency = wealthDashboard?.currency ?? currency ?? wb?.currency ?? "INR";
  const todaySpend =
    wealthDashboard?.metrics.today_total_spend ??
    expenseTotals.essential + expenseTotals.not_necessary;
  const limit =
    wealthDashboard?.metrics.daily_safe_spend_limit ??
    wb?.daily_safe_spend_limit ??
    0;
  const remaining = limit - todaySpend;
  const isOver = limit > 0 && todaySpend > limit;
  const progressPct =
    limit > 0 ? Math.min(100, Math.round((todaySpend / limit) * 100)) : 0;

  const tone = wealthDashboard?.tone ?? me.user_profile.notification_tone;
  const toneLabel = tone === "playful_roast" ? "Playful Roast" : "Gentle Coach";

  const copy = wealthDashboard?.copy ?? {
    headline: "Calm wallet, fresh day",
    body: `You have ${formatCurrency(limit, activeCurrency)} in safe spend room today. Log an expense or investment to unlock your projection.`,
    badge_label: "Wallet Safe",
    mood: "chill",
    tone,
  };

  const proj = wealthDashboard?.projection;
  const mtdSpend = wealthDashboard?.metrics.mtd_total_spend ?? todaySpend;
  const projectedNet = proj?.projected_monthly_net ?? 0;
  const streakDays = wealthDashboard?.streak_days ?? 0;

  const split =
    splitWindow === "today"
      ? wealthDashboard?.split_today ?? {
          essential: expenseTotals.essential,
          not_necessary: expenseTotals.not_necessary,
          investment: expenseTotals.investment,
          total: expenseTotals.total,
          essential_pct: 0,
          not_necessary_pct: 0,
          investment_pct: 0,
        }
      : wealthDashboard?.split_mtd ?? {
          essential: expenseTotals.essential,
          not_necessary: expenseTotals.not_necessary,
          investment: expenseTotals.investment,
          total: expenseTotals.total,
          essential_pct: 0,
          not_necessary_pct: 0,
          investment_pct: 0,
        };

  const recentExpenses =
    wealthDashboard?.recent_expenses ?? expenses.slice(0, 3);

  const badgeColor =
    copy.mood === "alert"
      ? colors.accent
      : copy.mood === "hype"
      ? colors.primary
      : "rgba(244,242,236,0.16)";
  const badgeTextColor =
    copy.mood === "alert" || copy.mood === "hype"
      ? colors.onPrimary
      : colors.onInverse;

  const heroMetricLabel =
    proj?.savings_runway_months != null
      ? "SAVINGS RUNWAY"
      : "PROJECTED SAVINGS RATE";
  const heroMetricValue =
    proj?.savings_runway_months != null
      ? `${proj.savings_runway_months.toFixed(1)} mo`
      : proj?.savings_rate_pct != null
      ? `${Math.round(proj.savings_rate_pct)}%`
      : "—";

  return (
    <View style={styles.container}>
      {/* 1. Top Hero Card — "Future You" Projection Card (Mirrored) */}
      <View style={styles.heroCard}>
        <View style={styles.heroTopRow}>
          <View style={[styles.moodBadge, { backgroundColor: badgeColor }]}>
            <Sparkles size={11} strokeWidth={2.2} color={badgeTextColor} />
            <Text style={[typography.caption, { color: badgeTextColor }]}>
              {copy.badge_label.toUpperCase()}
            </Text>
          </View>

          <Pressable
            onPress={onOpenSettings}
            style={({ pressed }) => [
              styles.tonePill,
              pressed && { opacity: 0.78 },
            ]}
          >
            <Text style={[typography.caption, { color: colors.onInverse }]}>
              {toneLabel.toUpperCase()}
            </Text>
          </Pressable>
        </View>

        <Text style={[typography.headlineMd, styles.heroHeadline]}>
          {copy.headline}
        </Text>
        <Text style={[typography.bodyMd, styles.heroBody]}>{copy.body}</Text>

        <View style={styles.heroDivider} />

        <View style={styles.heroCalloutRow}>
          <View style={{ gap: 2 }}>
            <Text style={[typography.caption, styles.heroMuted]}>
              {heroMetricLabel}
            </Text>
            <Text style={[typography.numeralMd, styles.heroCalloutValue]}>
              {heroMetricValue}
            </Text>
          </View>
          <View style={styles.ratioPill}>
            <Text style={[typography.caption, styles.heroMuted]}>
              BURN / DAY
            </Text>
            <Text style={[typography.numeralSm, { color: colors.primary }]}>
              {formatCurrency(proj?.daily_burn_rate ?? todaySpend, activeCurrency)}
            </Text>
          </View>
        </View>
      </View>

      {/* 2. Today's Spend Meter & Progress */}
      <View style={styles.meterCard}>
        <View style={styles.meterTop}>
          <Text style={[typography.labelUppercase, styles.kicker]}>
            TODAY · SPEND
          </Text>
          <Text style={[typography.labelSm, styles.kicker]}>
            Limit {formatCurrency(limit, activeCurrency)}
          </Text>
        </View>

        <View style={styles.meterValueRow}>
          <Text
            style={[
              typography.displayMd,
              { color: isOver ? colors.accent : colors.onSurface },
            ]}
          >
            {formatCurrency(todaySpend, activeCurrency)}
          </Text>
          <Text style={[typography.headlineSm, styles.kicker]}>spent</Text>
        </View>

        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              {
                width: `${progressPct}%`,
                backgroundColor: isOver ? colors.accent : colors.surfaceInverse,
              },
            ]}
          />
        </View>

        <View style={styles.meterFooter}>
          <Text
            style={[
              typography.bodySm,
              isOver ? { color: colors.accent } : styles.kicker,
            ]}
          >
            {remaining >= 0
              ? `${formatCurrency(remaining, activeCurrency)} remaining`
              : `${formatCurrency(Math.abs(remaining), activeCurrency)} over limit`}
          </Text>
          <Text style={[typography.bodySm, styles.kicker]}>
            Invested {formatCurrency(wealthDashboard?.metrics.today_investment ?? expenseTotals.investment, activeCurrency)}
          </Text>
        </View>
      </View>

      {/* 3. 3-Way Categorized Split Card (Today | This Month) */}
      <View style={styles.splitCard}>
        <View style={styles.splitHeader}>
          <Text style={[typography.headlineSm, { color: colors.onSurface }]}>
            Spend Split
          </Text>
          <View style={styles.splitToggle}>
            <Pressable
              onPress={() => setSplitWindow("today")}
              style={[
                styles.splitTab,
                splitWindow === "today" && styles.splitTabActive,
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color:
                      splitWindow === "today"
                        ? colors.onInverse
                        : colors.onSurfaceVariant,
                  },
                ]}
              >
                TODAY
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSplitWindow("mtd")}
              style={[
                styles.splitTab,
                splitWindow === "mtd" && styles.splitTabActive,
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color:
                      splitWindow === "mtd"
                        ? colors.onInverse
                        : colors.onSurfaceVariant,
                  },
                ]}
              >
                MONTH
              </Text>
            </Pressable>
          </View>
        </View>

        <View style={styles.stackedBar}>
          {split.total <= 0 ? (
            <View style={[styles.barSeg, { flex: 1, backgroundColor: colors.borderStrong }]} />
          ) : (
            <>
              {split.essential_pct > 0 ? (
                <View
                  style={[
                    styles.barSeg,
                    { flex: split.essential_pct, backgroundColor: colors.surfaceInverse },
                  ]}
                />
              ) : null}
              {split.not_necessary_pct > 0 ? (
                <View
                  style={[
                    styles.barSeg,
                    { flex: split.not_necessary_pct, backgroundColor: colors.accent },
                  ]}
                />
              ) : null}
              {split.investment_pct > 0 ? (
                <View
                  style={[
                    styles.barSeg,
                    { flex: split.investment_pct, backgroundColor: colors.primary },
                  ]}
                />
              ) : null}
            </>
          )}
        </View>

        <View style={styles.legendRow}>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.surfaceInverse }]} />
            <Text style={[typography.caption, styles.kicker]}>
              ESS {Math.round(split.essential_pct)}%
            </Text>
            <Text style={[typography.labelMd, { color: colors.onSurface }]}>
              {formatCurrency(split.essential, activeCurrency)}
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.accent }]} />
            <Text style={[typography.caption, styles.kicker]}>
              OPT {Math.round(split.not_necessary_pct)}%
            </Text>
            <Text style={[typography.labelMd, { color: colors.onSurface }]}>
              {formatCurrency(split.not_necessary, activeCurrency)}
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.primary }]} />
            <Text style={[typography.caption, styles.kicker]}>
              INV {Math.round(split.investment_pct)}%
            </Text>
            <Text style={[typography.labelMd, { color: colors.onSurface }]}>
              {formatCurrency(split.investment, activeCurrency)}
            </Text>
          </View>
        </View>
      </View>

      {/* 4. Compact 3-Column Stat Tiles */}
      <View style={styles.statsRow}>
        <View style={styles.statTile}>
          <Flame size={16} strokeWidth={2} color={colors.onSurface} />
          <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
            {streakDays}d
          </Text>
          <Text style={[typography.caption, styles.kicker]}>STREAK</Text>
        </View>

        <View style={styles.statTile}>
          <Calendar size={16} strokeWidth={2} color={colors.onSurface} />
          <Text
            style={[typography.numeralSm, { color: colors.onSurface }]}
            numberOfLines={1}
          >
            {formatCurrency(mtdSpend, activeCurrency)}
          </Text>
          <Text style={[typography.caption, styles.kicker]}>MTD SPEND</Text>
        </View>

        <View style={styles.statTile}>
          <PiggyBank size={16} strokeWidth={2} color={colors.onSurface} />
          <Text
            style={[
              typography.numeralSm,
              { color: projectedNet < 0 ? colors.accent : colors.onSurface },
            ]}
            numberOfLines={1}
          >
            {formatCurrency(projectedNet, activeCurrency)}
          </Text>
          <Text style={[typography.caption, styles.kicker]}>NET PACE</Text>
        </View>
      </View>

      {/* 5. Today's Recent Activity */}
      <View style={styles.recentSection}>
        <View style={styles.recentHeader}>
          <Text style={[typography.headlineSm, { color: colors.onSurface }]}>
            Recent Expenses
          </Text>
          <Pressable onPress={onSeeAll} style={styles.seeAllBtn}>
            <Text style={[typography.labelMd, { color: colors.onSurface }]}>
              See all
            </Text>
            <ArrowRight size={14} strokeWidth={2} color={colors.onSurface} />
          </Pressable>
        </View>

        {recentExpenses.length === 0 ? (
          <Pressable onPress={onOpenQuickLog} style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Receipt size={18} strokeWidth={2} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.cardTitle, { color: colors.onSurface }]}>
                No expenses logged today
              </Text>
              <Text style={[typography.bodySm, styles.kicker]}>
                Tap or hold + to log a spend or dual meal+expense.
              </Text>
            </View>
          </Pressable>
        ) : (
          <View style={styles.recentList}>
            {recentExpenses.map((e) => (
              <Pressable key={e.id} onPress={onSeeAll} style={styles.recentRow}>
                <View style={styles.rowBody}>
                  <View style={styles.metaTop}>
                    <View
                      style={[
                        styles.typeBadge,
                        e.expense_type === "investment"
                          ? { backgroundColor: colors.primary }
                          : e.expense_type === "essential"
                          ? { backgroundColor: colors.surfaceInverse }
                          : { backgroundColor: colors.surfaceAlt },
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
                        {badgeLabel(e.expense_type)}
                      </Text>
                    </View>
                    <Text style={[typography.caption, styles.kicker]}>
                      {e.category.toUpperCase()} · {formatTime(e.logged_at)}
                    </Text>
                  </View>
                  <Text
                    style={[typography.cardTitle, { color: colors.onSurface }]}
                    numberOfLines={1}
                  >
                    {e.title}
                  </Text>
                </View>
                <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
                  {formatCurrency(e.amount, e.currency)}
                </Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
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
    gap: spacing.md,
  },
  heroTopRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  moodBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tonePill: {
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
    backgroundColor: "rgba(244,242,236,0.12)",
  },
  heroHeadline: {
    color: colors.onInverse,
    fontSize: 21,
    lineHeight: 25,
  },
  heroBody: {
    color: "rgba(244,242,236,0.74)",
  },
  heroDivider: {
    height: 1,
    backgroundColor: "rgba(244,242,236,0.14)",
  },
  heroCalloutRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  heroMuted: {
    color: "rgba(244,242,236,0.52)",
  },
  heroCalloutValue: {
    color: colors.onInverse,
    fontSize: 22,
  },
  ratioPill: {
    alignItems: "flex-end",
    gap: 2,
  },
  meterCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.sm,
  },
  meterTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  meterValueRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.sm,
  },
  progressTrack: {
    height: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.borderStrong,
    overflow: "hidden",
    marginTop: 4,
  },
  progressFill: {
    height: "100%",
    borderRadius: radius.sm,
  },
  meterFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: 2,
  },
  kicker: {
    color: colors.onSurfaceVariant,
    fontVariant: ["tabular-nums"],
  },
  splitCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
  },
  splitHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  splitToggle: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    padding: 3,
    gap: 2,
  },
  splitTab: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  splitTabActive: {
    backgroundColor: colors.surfaceInverse,
  },
  stackedBar: {
    flexDirection: "row",
    height: 12,
    borderRadius: radius.sm,
    overflow: "hidden",
    gap: 2,
  },
  barSeg: {
    height: "100%",
  },
  legendRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  legendItem: {
    gap: 3,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
  },
  statsRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  statTile: {
    flex: 1,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 6,
    alignItems: "flex-start",
  },
  recentSection: {
    gap: spacing.md,
  },
  recentHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  seeAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
  },
  emptyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  emptyIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceInverse,
    alignItems: "center",
    justifyContent: "center",
  },
  recentList: {
    gap: spacing.sm,
  },
  recentRow: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  rowBody: {
    flex: 1,
    gap: 4,
  },
  metaTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexWrap: "wrap",
  },
  typeBadge: {
    borderRadius: radius.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
});
