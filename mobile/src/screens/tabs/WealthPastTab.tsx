import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { BarChart, PieChart } from "react-native-gifted-charts";
import { TrendingUp, Utensils, Wallet } from "lucide-react-native";
import { api } from "../../api/client";
import { AnalyticsAISummaryCard } from "../../components/analytics/AnalyticsAISummaryCard";
import {
  AnalyticsControls,
  type FilterChipOption,
} from "../../components/analytics/AnalyticsControls";
import {
  formatDeltaPill,
  formatLocalYYYYMMDD,
  horizonStepDays,
  shiftYYYYMMDD,
} from "../../components/analytics/analyticsHelpers";
import {
  colors,
  formatCurrency,
  radius,
  spacing,
  typography,
} from "../../theme/tokens";
import type {
  AnalyticsHorizon,
  AnalyticsSummaryResponse,
  WealthAnalyticsResponse,
  WealthCategoryFilter,
  WealthTypeFilter,
} from "../../types/api";

interface WealthPastTabProps {
  refreshSignal?: number;
  onOpenQuickLog: () => void;
}

type SecondaryTab = "categories" | "patterns";

const CAT_PALETTE = [
  colors.surfaceInverse,
  colors.accent,
  colors.primary,
  colors.neutralSoft,
  "#6B6B63",
  "#A6A397",
];

export function WealthPastTab({
  refreshSignal = 0,
  onOpenQuickLog,
}: WealthPastTabProps) {
  const { width: winWidth } = useWindowDimensions();
  const chartWidth = Math.max(220, Math.min(winWidth, 430) - spacing.gutter * 2 - spacing.cardPadding * 2 - 28);
  const todayStr = useMemo(() => formatLocalYYYYMMDD(new Date()), []);

  const [horizon, setHorizon] = useState<AnalyticsHorizon>("week");
  const [anchorDate, setAnchorDate] = useState<string>(todayStr);
  const [customStart, setCustomStart] = useState<string>(shiftYYYYMMDD(todayStr, -13));
  const [customEnd, setCustomEnd] = useState<string>(todayStr);

  const [typeFilter, setTypeFilter] = useState<WealthTypeFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<WealthCategoryFilter>("all");
  const [secondaryTab, setSecondaryTab] = useState<SecondaryTab>("categories");

  const [data, setData] = useState<WealthAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [summary, setSummary] = useState<AnalyticsSummaryResponse | null>(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const dataSeqRef = useRef(0);
  const summarySeqRef = useRef(0);

  const fetchAnalytics = useCallback(async () => {
    const seq = ++dataSeqRef.current;
    setLoading(true);
    setError(null);
    try {
      const resp = await api.getWealthAnalytics({
        horizon,
        anchor_date: horizon === "custom" ? undefined : anchorDate,
        start_date: horizon === "custom" ? customStart : undefined,
        end_date: horizon === "custom" ? customEnd : undefined,
        expense_type: typeFilter,
        category: categoryFilter,
      });
      if (seq === dataSeqRef.current) {
        setData(resp);
      }
    } catch (err) {
      if (seq === dataSeqRef.current) {
        setError(err instanceof Error ? err.message : "Could not load wealth trends.");
      }
    } finally {
      if (seq === dataSeqRef.current) {
        setLoading(false);
      }
    }
  }, [horizon, anchorDate, customStart, customEnd, typeFilter, categoryFilter]);

  const fetchSummary = useCallback(
    async (forceRefresh = false, signal?: AbortSignal) => {
      const seq = ++summarySeqRef.current;
      setSummaryLoading(true);
      setSummaryError(null);
      try {
        const resp = await api.getAnalyticsSummary(
          {
            domain: "wealth",
            horizon,
            anchor_date: horizon === "custom" ? undefined : anchorDate,
            start_date: horizon === "custom" ? customStart : undefined,
            end_date: horizon === "custom" ? customEnd : undefined,
            filters: {
              expense_type: typeFilter,
              category: categoryFilter,
            },
            force_refresh: forceRefresh,
          },
          signal,
        );
        if (seq === summarySeqRef.current) {
          setSummary(resp);
        }
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        if (seq === summarySeqRef.current) {
          setSummaryError(err instanceof Error ? err.message : "AI summary unavailable.");
        }
      } finally {
        if (seq === summarySeqRef.current) {
          setSummaryLoading(false);
        }
      }
    },
    [horizon, anchorDate, customStart, customEnd, typeFilter, categoryFilter],
  );

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics, refreshSignal]);

  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void fetchSummary(false, controller.signal);
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [fetchSummary, refreshSignal]);

  const activeFilterCount =
    (typeFilter !== "all" ? 1 : 0) + (categoryFilter !== "all" ? 1 : 0);

  const filterGroups = useMemo<{ id: string; chips: FilterChipOption[] }[]>(
    () => [
      {
        id: "type",
        chips: (
          [
            ["all", "All Types"],
            ["essential", "Essential"],
            ["not_necessary", "Not Necessary"],
            ["investment", "Investment"],
          ] as [WealthTypeFilter, string][]
        ).map(([k, label]) => ({
          key: k,
          label,
          active: typeFilter === k,
          onPress: () => setTypeFilter(k),
        })),
      },
      {
        id: "category",
        chips: (
          [
            ["all", "All Categories"],
            ["food", "Food"],
            ["groceries", "Groceries"],
            ["travel", "Travel"],
            ["bills", "Bills"],
            ["shopping", "Shopping"],
            ["entertainment", "Entertainment"],
            ["health", "Health"],
            ["investment", "Investment"],
            ["other", "Other"],
          ] as [WealthCategoryFilter, string][]
        ).map(([k, label]) => ({
          key: k,
          label,
          active: categoryFilter === k,
          onPress: () => setCategoryFilter(k),
        })),
      },
    ],
    [typeFilter, categoryFilter],
  );

  const stackedData = useMemo(() => {
    if (!data?.series?.length) return [];
    return data.series.map((pt, idx) => ({
      label:
        data.series.length > 10 && idx % Math.ceil(data.series.length / 6) !== 0
          ? ""
          : pt.label,
      stacks: [
        { value: pt.essential, color: colors.surfaceInverse },
        { value: pt.not_necessary, color: colors.accent },
        { value: pt.investment, color: colors.primary },
      ],
    }));
  }, [data?.series]);

  const categoryPieData = useMemo(() => {
    if (!data?.breakdowns.by_category?.length) return [];
    return data.breakdowns.by_category.slice(0, 6).map((c, idx) => ({
      value: c.total_amount,
      color: CAT_PALETTE[idx % CAT_PALETTE.length],
      text: `${Math.round(c.pct_share)}%`,
    }));
  }, [data?.breakdowns.by_category]);

  const cur = data?.meta.currency ?? "INR";
  const canStepForward = anchorDate < todayStr;
  const spendDelta = formatDeltaPill(data?.kpis.spend_delta_pct);
  const invDelta = formatDeltaPill(data?.kpis.investment_delta_pct);

  return (
    <View style={styles.container}>
      <AnalyticsControls
        horizon={horizon}
        onSelectHorizon={(h) => {
          setHorizon(h);
          if (anchorDate > todayStr) setAnchorDate(todayStr);
        }}
        startDate={data?.meta.start_date}
        endDate={data?.meta.end_date}
        canStepForward={canStepForward}
        onStepPrev={() =>
          setAnchorDate((d) => shiftYYYYMMDD(d, -horizonStepDays(horizon)))
        }
        onStepNext={() =>
          setAnchorDate((d) => {
            const next = shiftYYYYMMDD(d, horizonStepDays(horizon));
            return next > todayStr ? todayStr : next;
          })
        }
        customStart={customStart}
        customEnd={customEnd}
        onApplyCustomRange={(s, e) => {
          setCustomStart(s);
          setCustomEnd(e);
          setHorizon("custom");
        }}
        filterGroups={filterGroups}
        activeFilterCount={activeFilterCount}
        onResetFilters={() => {
          setTypeFilter("all");
          setCategoryFilter("all");
        }}
      />

      {/* Filter-Aware AI Summary Card */}
      <AnalyticsAISummaryCard
        data={summary}
        loading={summaryLoading}
        error={summaryError}
        onRefresh={() => void fetchSummary(true)}
      />

      {loading && !data ? (
        <View style={styles.loadingBox}>
          <ActivityIndicator size="small" color={colors.onSurface} />
          <Text style={[typography.bodySm, styles.muted]}>Loading wealth trends...</Text>
        </View>
      ) : error && !data ? (
        <View style={styles.card}>
          <Text style={[typography.bodyMd, { color: colors.accent }]}>{error}</Text>
          <Pressable onPress={() => void fetchAnalytics()} style={styles.retryBtn}>
            <Text style={[typography.labelMd, { color: colors.onInverse }]}>Retry</Text>
          </Pressable>
        </View>
      ) : data ? (
        <>
          {/* 2x2 Deterministic KPI Grid */}
          <View style={styles.kpiGrid}>
            <View style={styles.kpiTile}>
              <Text style={[typography.caption, styles.muted]}>TOTAL SPEND</Text>
              <Text style={[typography.numeralMd, styles.ink]}>
                {formatCurrency(data.kpis.total_spend, cur)}
              </Text>
              {spendDelta ? (
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color:
                        (data.kpis.spend_delta_pct ?? 0) > 0
                          ? colors.accent
                          : colors.onSurfaceVariant,
                    },
                  ]}
                >
                  {spendDelta} vs prior
                </Text>
              ) : (
                <Text style={[typography.labelSm, styles.muted]}>
                  avg {formatCurrency(data.kpis.avg_daily_spend, cur)}/day
                </Text>
              )}
            </View>

            <View style={styles.kpiTile}>
              <Text style={[typography.caption, styles.muted]}>NOT NECESSARY</Text>
              <Text style={[typography.numeralMd, styles.ink]}>
                {formatCurrency(data.kpis.not_necessary_total, cur)}
              </Text>
              <Text style={[typography.labelSm, styles.muted]}>
                {Math.round(data.kpis.not_necessary_pct)}% of outflow
              </Text>
            </View>

            <View style={styles.kpiTile}>
              <Text style={[typography.caption, styles.muted]}>INVESTED</Text>
              <Text style={[typography.numeralMd, styles.ink]}>
                {formatCurrency(data.kpis.investment_total, cur)}
              </Text>
              {invDelta ? (
                <Text style={[typography.labelSm, styles.ink]}>
                  {invDelta} vs prior
                </Text>
              ) : (
                <Text style={[typography.labelSm, styles.muted]}>
                  {Math.round(data.kpis.investment_consistency_pct)}% days active
                </Text>
              )}
            </View>

            <View style={styles.kpiTile}>
              <Text style={[typography.caption, styles.muted]}>SAFE LIMIT DAYS</Text>
              <Text style={[typography.numeralMd, styles.ink]}>
                {data.kpis.days_under_safe_limit}/{data.meta.logged_days}
              </Text>
              <Text style={[typography.labelSm, styles.muted]}>
                limit {formatCurrency(data.kpis.daily_safe_spend_limit, cur)}
              </Text>
            </View>
          </View>

          {data.meta.logged_days === 0 ? (
            <View style={styles.emptyCard}>
              <Wallet size={24} strokeWidth={1.8} color={colors.onSurfaceVariant} />
              <Text style={[typography.headlineSm, styles.ink]}>
                No transactions match this filter
              </Text>
              <Text style={[typography.bodySm, styles.muted, { textAlign: "center" }]}>
                Try clearing filters, stepping to a wider horizon, or tap + to log spend.
              </Text>
              <Pressable onPress={onOpenQuickLog} style={styles.retryBtn}>
                <Text style={[typography.labelMd, { color: colors.onInverse }]}>
                  Quick Log
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              {/* Primary Chart: Stacked Essential / Not Necessary / Investment */}
              {horizon !== "day" && stackedData.length > 0 ? (
                <View style={styles.card}>
                  <View style={styles.cardHeader}>
                    <Text style={[typography.labelUppercase, styles.muted]}>
                      CASH OUTFLOW MIX
                    </Text>
                    <Text style={[typography.labelSm, styles.muted]}>
                      Limit {formatCurrency(data.kpis.daily_safe_spend_limit, cur)}
                    </Text>
                  </View>

                  <BarChart
                    stackData={stackedData}
                    width={chartWidth}
                    barWidth={stackedData.length > 12 ? 12 : 20}
                    spacing={stackedData.length > 12 ? 8 : 14}
                    rulesColor={colors.border}
                    yAxisThickness={0}
                    xAxisThickness={1}
                    xAxisColor={colors.border}
                    yAxisTextStyle={styles.axisText}
                    xAxisLabelTextStyle={styles.axisText}
                    noOfSections={4}
                    showReferenceLine1={
                      data.meta.bucket_size === "day" &&
                      data.kpis.daily_safe_spend_limit > 0
                    }
                    referenceLine1Position={data.kpis.daily_safe_spend_limit}
                    referenceLine1Config={{
                      color: colors.accent,
                      dashWidth: 4,
                      dashGap: 4,
                      thickness: 1.5,
                    }}
                  />

                  <View style={styles.legendRow}>
                    <View style={styles.legendItem}>
                      <View
                        style={[styles.dot, { backgroundColor: colors.surfaceInverse }]}
                      />
                      <Text style={[typography.labelSm, styles.muted]}>Essential</Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.dot, { backgroundColor: colors.accent }]} />
                      <Text style={[typography.labelSm, styles.muted]}>Not Necessary</Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                      <Text style={[typography.labelSm, styles.muted]}>Investment</Text>
                    </View>
                  </View>
                </View>
              ) : null}

              {/* Secondary Toggle Card: Categories | Patterns */}
              <View style={styles.card}>
                <View style={styles.subToggle}>
                  {(
                    [
                      ["categories", "Categories"],
                      ["patterns", "Patterns"],
                    ] as [SecondaryTab, string][]
                  ).map(([key, label]) => {
                    const active = secondaryTab === key;
                    return (
                      <Pressable
                        key={key}
                        onPress={() => setSecondaryTab(key)}
                        style={[
                          styles.subToggleBtn,
                          active && styles.subToggleBtnActive,
                        ]}
                      >
                        <Text
                          style={[
                            typography.labelSm,
                            {
                              color: active
                                ? colors.onInverse
                                : colors.onSurfaceVariant,
                            },
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {secondaryTab === "categories" ? (
                  categoryPieData.length > 0 ? (
                    <View style={styles.catBody}>
                      <View style={styles.pieCenter}>
                        <PieChart
                          data={categoryPieData}
                          donut
                          radius={68}
                          innerRadius={44}
                          innerCircleColor={colors.surfaceAlt}
                          centerLabelComponent={() => (
                            <Text style={[typography.labelSm, styles.ink]}>
                              {formatCurrency(data.kpis.total_spend, cur)}
                            </Text>
                          )}
                        />
                      </View>
                      <View style={styles.rankList}>
                        {data.breakdowns.by_category.map((c, idx) => (
                          <View key={c.category} style={styles.pieRow}>
                            <View
                              style={[
                                styles.dot,
                                {
                                  backgroundColor:
                                    CAT_PALETTE[idx % CAT_PALETTE.length],
                                },
                              ]}
                            />
                            <Text style={[typography.labelMd, styles.ink, { flex: 1 }]}>
                              {c.category.charAt(0).toUpperCase() + c.category.slice(1)}
                            </Text>
                            <Text style={[typography.labelSm, styles.muted]}>
                              {formatCurrency(c.total_amount, cur)} ({Math.round(c.pct_share)}%)
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : (
                    <Text style={[typography.bodySm, styles.muted]}>
                      No category breakdown available for this filter.
                    </Text>
                  )
                ) : (
                  <View style={styles.patternsWrap}>
                    <View style={styles.compareRow}>
                      <View style={styles.compareTile}>
                        <Text style={[typography.caption, styles.muted]}>
                          WEEKDAY AVG
                        </Text>
                        <Text style={[typography.numeralSm, styles.ink]}>
                          {formatCurrency(
                            data.breakdowns.weekday_vs_weekend.weekday_avg_spend,
                            cur,
                          )}
                        </Text>
                        <Text style={[typography.labelSm, styles.muted]}>
                          impulse{" "}
                          {formatCurrency(
                            data.breakdowns.weekday_vs_weekend.weekday_impulse_avg,
                            cur,
                          )}
                        </Text>
                      </View>
                      <View style={styles.compareTile}>
                        <Text style={[typography.caption, styles.muted]}>
                          WEEKEND AVG
                        </Text>
                        <Text style={[typography.numeralSm, styles.ink]}>
                          {formatCurrency(
                            data.breakdowns.weekday_vs_weekend.weekend_avg_spend,
                            cur,
                          )}
                        </Text>
                        <Text style={[typography.labelSm, styles.muted]}>
                          impulse{" "}
                          {formatCurrency(
                            data.breakdowns.weekday_vs_weekend.weekend_impulse_avg,
                            cur,
                          )}
                        </Text>
                      </View>
                    </View>

                    {/* Food-to-Wallet Overlap Card */}
                    <View style={styles.overlapRow}>
                      <Utensils size={16} strokeWidth={2} color={colors.accent} />
                      <View style={{ flex: 1 }}>
                        <Text style={[typography.labelMd, styles.ink]}>
                          Food-to-Wallet Overlap
                        </Text>
                        <Text style={[typography.bodySm, styles.muted]}>
                          Expenses directly linked to logged meals
                        </Text>
                      </View>
                      <Text style={[typography.headlineSm, styles.ink]}>
                        {formatCurrency(data.kpis.meal_linked_spend_total, cur)}
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Day Drilldown List */}
              {horizon === "day" && data.day_entries ? (
                <View style={styles.card}>
                  <Text style={[typography.labelUppercase, styles.muted]}>
                    DAY LEDGER ({data.day_entries.expenses.length} EXPENSES •{" "}
                    {data.day_entries.incomes.length} INCOME)
                  </Text>
                  {data.day_entries.expenses.map((e) => (
                    <View key={e.id} style={styles.entryRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[typography.labelMd, styles.ink]}>{e.title}</Text>
                        <Text style={[typography.bodySm, styles.muted]}>
                          {e.category} • {e.expense_type.replace("_", " ")}
                        </Text>
                      </View>
                      <Text style={[typography.headlineSm, styles.ink]}>
                        {formatCurrency(e.amount, e.currency || cur)}
                      </Text>
                    </View>
                  ))}
                  {data.day_entries.incomes.map((inc) => (
                    <View key={inc.id} style={styles.entryRow}>
                      <TrendingUp size={16} strokeWidth={2} color={colors.onSurface} />
                      <View style={{ flex: 1 }}>
                        <Text style={[typography.labelMd, styles.ink]}>
                          {inc.title}
                        </Text>
                        <Text style={[typography.bodySm, styles.muted]}>
                          {inc.source_type.replace("_", " ")}
                        </Text>
                      </View>
                      <Text style={[typography.headlineSm, styles.ink]}>
                        +{formatCurrency(inc.amount, inc.currency || cur)}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
            </>
          )}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  loadingBox: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xxl,
    alignItems: "center",
    gap: spacing.sm,
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  kpiTile: {
    width: "48.8%",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    padding: spacing.tilePadding,
    gap: 4,
  },
  card: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.cardPadding,
    gap: spacing.md,
  },
  emptyCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xxl,
    alignItems: "center",
    gap: spacing.sm,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  axisText: {
    color: colors.onSurfaceVariant,
    fontSize: 10,
  },
  legendRow: {
    flexDirection: "row",
    gap: spacing.md,
    flexWrap: "wrap",
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
  },
  subToggle: {
    flexDirection: "row",
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.full,
    padding: 3,
    gap: 2,
  },
  subToggleBtn: {
    flex: 1,
    paddingVertical: 7,
    alignItems: "center",
    borderRadius: radius.full,
  },
  subToggleBtnActive: {
    backgroundColor: colors.surfaceInverse,
  },
  catBody: {
    gap: spacing.md,
  },
  pieCenter: {
    alignItems: "center",
  },
  rankList: {
    gap: spacing.sm,
  },
  pieRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  patternsWrap: {
    gap: spacing.md,
  },
  compareRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  compareTile: {
    flex: 1,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  overlapRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  entryRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  retryBtn: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.full,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    alignSelf: "center",
  },
  ink: {
    color: colors.onSurface,
  },
  muted: {
    color: colors.onSurfaceVariant,
  },
});
