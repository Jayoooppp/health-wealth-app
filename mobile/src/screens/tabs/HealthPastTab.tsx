import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { BarChart, LineChart, PieChart } from "react-native-gifted-charts";
import { Flame, Footprints, Timer, Utensils } from "lucide-react-native";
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
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type {
  AnalyticsHorizon,
  AnalyticsSummaryResponse,
  HealthActivityFilter,
  HealthAnalyticsResponse,
  HealthCalorieStatusFilter,
  HealthMealFilter,
} from "../../types/api";

interface HealthPastTabProps {
  refreshSignal?: number;
  onOpenQuickLog: () => void;
}

type SecondaryTab = "steps" | "weight" | "meals";

const MEAL_PIE_COLORS: Record<string, string> = {
  breakfast: colors.primary,
  lunch: colors.surfaceInverse,
  dinner: colors.accent,
  snack: colors.neutralSoft,
};

export function HealthPastTab({
  refreshSignal = 0,
  onOpenQuickLog,
}: HealthPastTabProps) {
  const { width: winWidth } = useWindowDimensions();
  const chartWidth = Math.max(220, Math.min(winWidth, 430) - spacing.gutter * 2 - spacing.cardPadding * 2 - 28);
  const todayStr = useMemo(() => formatLocalYYYYMMDD(new Date()), []);

  const [horizon, setHorizon] = useState<AnalyticsHorizon>("week");
  const [anchorDate, setAnchorDate] = useState<string>(todayStr);
  const [customStart, setCustomStart] = useState<string>(shiftYYYYMMDD(todayStr, -13));
  const [customEnd, setCustomEnd] = useState<string>(todayStr);

  const [mealFilter, setMealFilter] = useState<HealthMealFilter>("all");
  const [activityFilter, setActivityFilter] = useState<HealthActivityFilter>("all");
  const [statusFilter, setStatusFilter] = useState<HealthCalorieStatusFilter>("all");
  const [secondaryTab, setSecondaryTab] = useState<SecondaryTab>("steps");

  const [data, setData] = useState<HealthAnalyticsResponse | null>(null);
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
      const resp = await api.getHealthAnalytics({
        horizon,
        anchor_date: horizon === "custom" ? undefined : anchorDate,
        start_date: horizon === "custom" ? customStart : undefined,
        end_date: horizon === "custom" ? customEnd : undefined,
        meal_type: mealFilter,
        activity_filter: activityFilter,
        calorie_status: statusFilter,
      });
      if (seq === dataSeqRef.current) {
        setData(resp);
      }
    } catch (err) {
      if (seq === dataSeqRef.current) {
        setError(err instanceof Error ? err.message : "Could not load health trends.");
      }
    } finally {
      if (seq === dataSeqRef.current) {
        setLoading(false);
      }
    }
  }, [horizon, anchorDate, customStart, customEnd, mealFilter, activityFilter, statusFilter]);

  const fetchSummary = useCallback(
    async (forceRefresh = false, signal?: AbortSignal) => {
      const seq = ++summarySeqRef.current;
      setSummaryLoading(true);
      setSummaryError(null);
      try {
        const resp = await api.getAnalyticsSummary(
          {
            domain: "health",
            horizon,
            anchor_date: horizon === "custom" ? undefined : anchorDate,
            start_date: horizon === "custom" ? customStart : undefined,
            end_date: horizon === "custom" ? customEnd : undefined,
            filters: {
              meal_type: mealFilter,
              activity_filter: activityFilter,
              calorie_status: statusFilter,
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
    [horizon, anchorDate, customStart, customEnd, mealFilter, activityFilter, statusFilter],
  );

  useEffect(() => {
    void fetchAnalytics();
  }, [fetchAnalytics, refreshSignal]);

  // Debounce AI summary fetch by 350ms to prevent excessive LLM calls when toggling chips.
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
    (mealFilter !== "all" ? 1 : 0) +
    (activityFilter !== "all" ? 1 : 0) +
    (statusFilter !== "all" ? 1 : 0);

  const filterGroups = useMemo<{ id: string; chips: FilterChipOption[] }[]>(
    () => [
      {
        id: "meal",
        chips: (
          [
            ["all", "All Meals"],
            ["breakfast", "Breakfast"],
            ["lunch", "Lunch"],
            ["dinner", "Dinner"],
            ["snack", "Snack"],
          ] as [HealthMealFilter, string][]
        ).map(([k, label]) => ({
          key: k,
          label,
          active: mealFilter === k,
          onPress: () => setMealFilter(k),
        })),
      },
      {
        id: "activity",
        chips: (
          [
            ["all", "All Activity"],
            ["workouts_only", "Workouts"],
            ["post_meal_walks", "Post-Meal Walks"],
          ] as [HealthActivityFilter, string][]
        ).map(([k, label]) => ({
          key: k,
          label,
          active: activityFilter === k,
          onPress: () => setActivityFilter(k),
        })),
      },
      {
        id: "status",
        chips: (
          [
            ["all", "All Days"],
            ["deficit", "Deficit"],
            ["on_target", "On Target"],
            ["surplus", "Surplus"],
          ] as [HealthCalorieStatusFilter, string][]
        ).map(([k, label]) => ({
          key: k,
          label,
          active: statusFilter === k,
          onPress: () => setStatusFilter(k),
        })),
      },
    ],
    [mealFilter, activityFilter, statusFilter],
  );

  const caloriesBarData = useMemo(() => {
    if (!data?.series?.length) return [];
    return data.series.map((pt, idx) => ({
      value: pt.calories_in,
      label:
        data.series.length > 10 && idx % Math.ceil(data.series.length / 6) !== 0
          ? ""
          : pt.label,
      frontColor:
        pt.status === "surplus"
          ? colors.accent
          : pt.status === "on_target"
          ? colors.primary
          : colors.surfaceInverse,
    }));
  }, [data?.series]);

  const stepsBarData = useMemo(() => {
    if (!data?.series?.length) return [];
    return data.series.map((pt, idx) => ({
      value: pt.steps,
      label:
        data.series.length > 10 && idx % Math.ceil(data.series.length / 6) !== 0
          ? ""
          : pt.label,
      frontColor: pt.steps >= 7500 ? colors.primary : colors.surfaceInverse,
    }));
  }, [data?.series]);

  const weightLineData = useMemo(() => {
    if (!data?.weight_trajectory?.length) return [];
    return data.weight_trajectory.map((pt, idx) => ({
      value: pt.estimated_weight_kg,
      label:
        data.weight_trajectory.length > 8 &&
        idx % Math.ceil(data.weight_trajectory.length / 5) !== 0
          ? ""
          : pt.label,
    }));
  }, [data?.weight_trajectory]);

  const mealPieData = useMemo(() => {
    if (!data?.breakdowns.by_meal_type?.length) return [];
    return data.breakdowns.by_meal_type.map((m) => ({
      value: m.total_calories,
      color: MEAL_PIE_COLORS[m.meal_type] ?? colors.neutralSoft,
      text: `${Math.round(m.pct_share)}%`,
    }));
  }, [data?.breakdowns.by_meal_type]);

  const canStepForward = anchorDate < todayStr;
  const kpis = data?.kpis;
  const calDelta = formatDeltaPill(kpis?.calories_in_delta_pct);
  const stepsDelta = formatDeltaPill(kpis?.steps_delta_pct);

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
          setMealFilter("all");
          setActivityFilter("all");
          setStatusFilter("all");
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
          <Text style={[typography.bodySm, styles.muted]}>Loading health trends...</Text>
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
              <Text style={[typography.caption, styles.muted]}>AVG CALORIES IN</Text>
              <Text style={[typography.numeralMd, styles.ink]}>
                {data.kpis.avg_daily_calories_in.toLocaleString()}
              </Text>
              {calDelta ? (
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color:
                        (data.kpis.calories_in_delta_pct ?? 0) > 0
                          ? colors.accent
                          : colors.onSurfaceVariant,
                    },
                  ]}
                >
                  {calDelta} vs prior
                </Text>
              ) : (
                <Text style={[typography.labelSm, styles.muted]}>
                  target {data.kpis.daily_calorie_target.toLocaleString()} kcal
                </Text>
              )}
            </View>

            <View style={styles.kpiTile}>
              <Text style={[typography.caption, styles.muted]}>AVG BURNED</Text>
              <Text style={[typography.numeralMd, styles.ink]}>
                {data.kpis.avg_daily_calories_burned.toLocaleString()}
              </Text>
              <Text style={[typography.labelSm, styles.muted]}>
                ratio {data.kpis.avg_intake_burn_ratio.toFixed(2)}x
              </Text>
            </View>

            <View style={styles.kpiTile}>
              <Text style={[typography.caption, styles.muted]}>AVG STEPS</Text>
              <Text style={[typography.numeralMd, styles.ink]}>
                {data.kpis.avg_daily_steps.toLocaleString()}
              </Text>
              {stepsDelta ? (
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color:
                        (data.kpis.steps_delta_pct ?? 0) >= 0
                          ? colors.onSurface
                          : colors.accent,
                    },
                  ]}
                >
                  {stepsDelta} vs prior
                </Text>
              ) : (
                <Text style={[typography.labelSm, styles.muted]}>
                  {data.kpis.total_workouts} workouts
                </Text>
              )}
            </View>

            <View style={styles.kpiTile}>
              <Text style={[typography.caption, styles.muted]}>BEST STREAK</Text>
              <Text style={[typography.numeralMd, styles.ink]}>
                {data.kpis.best_streak_in_period}d
              </Text>
              <Text style={[typography.labelSm, styles.muted]}>
                {data.kpis.post_meal_walk_combos} walk combos
              </Text>
            </View>
          </View>

          {data.meta.logged_days === 0 ? (
            <View style={styles.emptyCard}>
              <Utensils size={24} strokeWidth={1.8} color={colors.onSurfaceVariant} />
              <Text style={[typography.headlineSm, styles.ink]}>
                No logs match this filter
              </Text>
              <Text style={[typography.bodySm, styles.muted, { textAlign: "center" }]}>
                Try resetting filters, stepping to a wider horizon, or tap + to log a meal.
              </Text>
              <Pressable onPress={onOpenQuickLog} style={styles.retryBtn}>
                <Text style={[typography.labelMd, { color: colors.onInverse }]}>
                  Quick Log
                </Text>
              </Pressable>
            </View>
          ) : (
            <>
              {/* Primary Chart: Calories In vs Target */}
              {horizon !== "day" && caloriesBarData.length > 0 ? (
                <View style={styles.card}>
                  <View style={styles.cardHeader}>
                    <Text style={[typography.labelUppercase, styles.muted]}>
                      CALORIES INTAKE
                    </Text>
                    <Text style={[typography.labelSm, styles.muted]}>
                      Target {data.kpis.daily_calorie_target.toLocaleString()}
                    </Text>
                  </View>

                  <BarChart
                    data={caloriesBarData}
                    width={chartWidth}
                    barWidth={caloriesBarData.length > 12 ? 12 : 20}
                    spacing={caloriesBarData.length > 12 ? 8 : 14}
                    roundedTop
                    hideRules={false}
                    rulesColor={colors.border}
                    yAxisThickness={0}
                    xAxisThickness={1}
                    xAxisColor={colors.border}
                    yAxisTextStyle={styles.axisText}
                    xAxisLabelTextStyle={styles.axisText}
                    noOfSections={4}
                    showReferenceLine1={data.meta.bucket_size === "day" && data.kpis.daily_calorie_target > 0}
                    referenceLine1Position={data.kpis.daily_calorie_target}
                    referenceLine1Config={{
                      color: colors.accent,
                      dashWidth: 4,
                      dashGap: 4,
                      thickness: 1.5,
                    }}
                  />

                  <View style={styles.legendRow}>
                    <View style={styles.legendItem}>
                      <View style={[styles.dot, { backgroundColor: colors.primary }]} />
                      <Text style={[typography.labelSm, styles.muted]}>On Target</Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.dot, { backgroundColor: colors.accent }]} />
                      <Text style={[typography.labelSm, styles.muted]}>Surplus</Text>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.dot, { backgroundColor: colors.surfaceInverse }]} />
                      <Text style={[typography.labelSm, styles.muted]}>Deficit</Text>
                    </View>
                  </View>
                </View>
              ) : null}

              {/* Secondary Toggle Card: Steps | Weight Pace | Meals */}
              <View style={styles.card}>
                <View style={styles.subToggle}>
                  {(
                    [
                      ["steps", "Steps"],
                      ["weight", "Weight Pace"],
                      ["meals", "Meals"],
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

                {secondaryTab === "steps" && stepsBarData.length > 0 ? (
                  <View style={{ gap: spacing.sm }}>
                    <View style={styles.cardHeader}>
                      <Text style={[typography.labelUppercase, styles.muted]}>
                        STEPS TREND
                      </Text>
                      <Text style={[typography.labelSm, styles.muted]}>
                        {data.kpis.total_steps.toLocaleString()} total
                      </Text>
                    </View>
                    <BarChart
                      data={stepsBarData}
                      width={chartWidth}
                      barWidth={stepsBarData.length > 12 ? 12 : 20}
                      spacing={stepsBarData.length > 12 ? 8 : 14}
                      roundedTop
                      rulesColor={colors.border}
                      yAxisThickness={0}
                      xAxisThickness={1}
                      xAxisColor={colors.border}
                      yAxisTextStyle={styles.axisText}
                      xAxisLabelTextStyle={styles.axisText}
                      noOfSections={3}
                    />
                  </View>
                ) : null}

                {secondaryTab === "weight" && weightLineData.length > 0 ? (
                  <View style={{ gap: spacing.sm }}>
                    <Text style={[typography.labelUppercase, styles.muted]}>
                      ESTIMATED WEIGHT TRAJECTORY (KG)
                    </Text>
                    <LineChart
                      data={weightLineData}
                      width={chartWidth}
                      color={colors.surfaceInverse}
                      thickness={2.5}
                      dataPointsColor={colors.primary}
                      dataPointsRadius={4}
                      curved
                      rulesColor={colors.border}
                      yAxisThickness={0}
                      xAxisThickness={1}
                      xAxisColor={colors.border}
                      yAxisTextStyle={styles.axisText}
                      xAxisLabelTextStyle={styles.axisText}
                      noOfSections={3}
                    />
                  </View>
                ) : null}

                {secondaryTab === "meals" ? (
                  mealPieData.length > 0 ? (
                    <View style={styles.pieSection}>
                      <PieChart
                        data={mealPieData}
                        donut
                        radius={68}
                        innerRadius={44}
                        innerCircleColor={colors.surfaceAlt}
                        centerLabelComponent={() => (
                          <Text style={[typography.labelSm, styles.ink]}>
                            {data.kpis.total_calories_in.toLocaleString()}
                          </Text>
                        )}
                      />
                      <View style={styles.pieLegend}>
                        {data.breakdowns.by_meal_type.map((m) => (
                          <View key={m.meal_type} style={styles.pieRow}>
                            <View
                              style={[
                                styles.dot,
                                {
                                  backgroundColor:
                                    MEAL_PIE_COLORS[m.meal_type] ?? colors.neutralSoft,
                                },
                              ]}
                            />
                            <Text style={[typography.labelMd, styles.ink, { flex: 1 }]}>
                              {m.meal_type.charAt(0).toUpperCase() + m.meal_type.slice(1)}
                            </Text>
                            <Text style={[typography.labelSm, styles.muted]}>
                              {m.total_calories.toLocaleString()} ({Math.round(m.pct_share)}%)
                            </Text>
                          </View>
                        ))}
                      </View>
                    </View>
                  ) : (
                    <Text style={[typography.bodySm, styles.muted]}>
                      No meal breakdown data for this filter.
                    </Text>
                  )
                ) : null}
              </View>

              {/* Weekday vs Weekend Comparison */}
              <View style={styles.card}>
                <Text style={[typography.labelUppercase, styles.muted]}>
                  WEEKDAY VS WEEKEND
                </Text>
                <View style={styles.compareRow}>
                  <View style={styles.compareTile}>
                    <Flame size={15} strokeWidth={2} color={colors.accent} />
                    <Text style={[typography.caption, styles.muted]}>WEEKDAY AVG</Text>
                    <Text style={[typography.numeralSm, styles.ink]}>
                      {data.breakdowns.weekday_vs_weekend.weekday_avg_calories.toLocaleString()} kcal
                    </Text>
                    <Text style={[typography.labelSm, styles.muted]}>
                      {data.breakdowns.weekday_vs_weekend.weekday_avg_steps.toLocaleString()} steps
                    </Text>
                  </View>
                  <View style={styles.compareTile}>
                    <Footprints size={15} strokeWidth={2} color={colors.onSurface} />
                    <Text style={[typography.caption, styles.muted]}>WEEKEND AVG</Text>
                    <Text style={[typography.numeralSm, styles.ink]}>
                      {data.breakdowns.weekday_vs_weekend.weekend_avg_calories.toLocaleString()} kcal
                    </Text>
                    <Text style={[typography.labelSm, styles.muted]}>
                      {data.breakdowns.weekday_vs_weekend.weekend_avg_steps.toLocaleString()} steps
                    </Text>
                  </View>
                </View>
              </View>

              {/* Day Drilldown List */}
              {horizon === "day" && data.day_entries ? (
                <View style={styles.card}>
                  <Text style={[typography.labelUppercase, styles.muted]}>
                    DAY LOG ({data.day_entries.meals.length} MEALS •{" "}
                    {data.day_entries.workouts.length} WORKOUTS)
                  </Text>
                  {data.day_entries.meals.map((m) => (
                    <View key={m.id} style={styles.entryRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={[typography.labelMd, styles.ink]}>
                          {m.meal_type.charAt(0).toUpperCase() + m.meal_type.slice(1)}
                        </Text>
                        <Text style={[typography.bodySm, styles.muted]} numberOfLines={1}>
                          {m.items.map((i) => i.name).join(", ") || "Logged meal"}
                        </Text>
                      </View>
                      <Text style={[typography.headlineSm, styles.ink]}>
                        {m.total_calories} kcal
                      </Text>
                    </View>
                  ))}
                  {data.day_entries.workouts.map((w) => (
                    <View key={w.id} style={styles.entryRow}>
                      <Timer size={16} strokeWidth={2} color={colors.onSurface} />
                      <View style={{ flex: 1 }}>
                        <Text style={[typography.labelMd, styles.ink]}>
                          {w.is_post_meal_walk ? "Post-Meal Walk" : w.workout_type}
                        </Text>
                        <Text style={[typography.bodySm, styles.muted]}>
                          {w.duration_mins} min
                        </Text>
                      </View>
                      <Text style={[typography.headlineSm, styles.ink]}>
                        -{w.calories_burned} kcal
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
  pieSection: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  pieLegend: {
    flex: 1,
    gap: spacing.sm,
  },
  pieRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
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
