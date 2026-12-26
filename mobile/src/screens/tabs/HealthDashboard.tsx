import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Image } from "expo-image";
import {
  ArrowRight,
  Clock,
  Flame,
  Footprints,
  Sparkles,
  Utensils,
} from "lucide-react-native";
import { useLogs } from "../../context/LogsContext";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { MeResponse } from "../../types/api";

interface HealthDashboardProps {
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

export function HealthDashboard({
  me,
  onOpenSettings,
  onSeeAll,
  onOpenQuickLog,
}: HealthDashboardProps) {
  const { healthDashboard, meals, totalCalories } = useLogs();
  const hb = me.health_baseline;

  const calIn = healthDashboard?.metrics.calories_in ?? totalCalories;
  const target =
    healthDashboard?.metrics.daily_calorie_target ??
    hb?.daily_calorie_target ??
    2000;
  const bmr =
    healthDashboard?.metrics.calories_burned_bmr ?? hb?.bmr_calories ?? 0;
  const activeBurn = healthDashboard?.metrics.calories_burned_active ?? 0;
  const totalBurn =
    healthDashboard?.metrics.total_calories_burned ?? bmr + activeBurn;
  const remaining = target - calIn;
  const ratio =
    healthDashboard?.metrics.intake_to_burn_ratio ??
    (totalBurn > 0 ? Number((calIn / totalBurn).toFixed(2)) : 0);
  const steps = healthDashboard?.metrics.steps ?? 0;
  const isOver = target > 0 && calIn > target;
  const progressPct =
    target > 0 ? Math.min(100, Math.round((calIn / target) * 100)) : 0;

  const tone = healthDashboard?.tone ?? me.user_profile.notification_tone;
  const toneLabel = tone === "playful_roast" ? "Playful Roast" : "Gentle Coach";

  const copy = healthDashboard?.copy ?? {
    headline: "Fresh day, blank slate",
    body: `You have ${target.toLocaleString("en-US")} kcal planned today. Log your first meal to unlock your projection.`,
    badge_label: "Ready",
    mood: "chill",
    tone,
  };

  const proj = healthDashboard?.projection;
  const weightKg = healthDashboard?.metrics.weight_kg ?? hb?.weight_kg ?? 0;
  const proj30d = proj?.projected_weight_30d_kg ?? weightKg;
  const recentMeals = healthDashboard?.recent_meals ?? meals.slice(-3).reverse();
  const streakDays = healthDashboard?.streak_days ?? 0;
  const nextMeal = healthDashboard?.next_meal_slot;

  // Visual burn breakdown (BMR + Steps + Workouts) mirroring Wealth's Spend Split card
  const estimatedStepCals = Math.min(
    activeBurn,
    Math.round(steps * (weightKg > 0 ? weightKg : 70) * 0.0005),
  );
  const workoutCals = Math.max(0, activeBurn - estimatedStepCals);
  const burnTotal = Math.max(1, bmr + estimatedStepCals + workoutCals);
  const bmrPct = Math.round((bmr / burnTotal) * 100);
  const stepPct = Math.round((estimatedStepCals / burnTotal) * 100);
  const workoutPct = Math.max(0, 100 - bmrPct - stepPct);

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
              {proj?.days_to_target_weight
                ? "TARGET PACE"
                : "30-DAY TRAJECTORY"}
            </Text>
            <Text style={[typography.numeralMd, styles.heroCalloutValue]}>
              {proj?.days_to_target_weight
                ? `~${proj.days_to_target_weight} days to goal`
                : `${weightKg.toFixed(1)} → ${proj30d.toFixed(1)} kg`}
            </Text>
          </View>
          <View style={styles.ratioPill}>
            <Text style={[typography.caption, styles.heroMuted]}>RATIO</Text>
            <Text style={[typography.numeralSm, { color: colors.primary }]}>
              {ratio.toFixed(2)}×
            </Text>
          </View>
        </View>
      </View>

      {/* 2. Today's Calorie Meter & Progress */}
      <View style={styles.meterCard}>
        <View style={styles.meterTop}>
          <Text style={[typography.labelUppercase, styles.kicker]}>
            TODAY · CALORIES
          </Text>
          <Text style={[typography.labelSm, styles.kicker]}>
            {progressPct}% of target
          </Text>
        </View>

        <View style={styles.meterValueRow}>
          <Text
            style={[
              typography.displayMd,
              { color: isOver ? colors.accent : colors.onSurface },
            ]}
          >
            {calIn.toLocaleString("en-US")}
          </Text>
          <Text style={[typography.headlineSm, styles.kicker]}>
            kcal in / {target.toLocaleString("en-US")}
          </Text>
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
              ? `${remaining.toLocaleString("en-US")} kcal remaining`
              : `${Math.abs(remaining).toLocaleString("en-US")} kcal over target`}
          </Text>
        </View>
      </View>

      {/* 2b. Visual Calories Burn Breakdown Card (mirrors Wealth Spend Split) */}
      <View style={styles.splitCard}>
        <View style={styles.splitHeader}>
          <Text style={[typography.headlineSm, { color: colors.onSurface }]}>
            Calories Burned
          </Text>
          <Text style={[typography.labelSm, styles.kicker]}>
            {totalBurn.toLocaleString("en-US")} kcal total
          </Text>
        </View>

        <View style={styles.stackedBar}>
          {bmr + estimatedStepCals + workoutCals <= 0 ? (
            <View
              style={[
                styles.barSeg,
                { flex: 1, backgroundColor: colors.borderStrong },
              ]}
            />
          ) : (
            <>
              {bmr > 0 ? (
                <View
                  style={[
                    styles.barSeg,
                    { flex: bmr, backgroundColor: colors.surfaceInverse },
                  ]}
                />
              ) : null}
              {estimatedStepCals > 0 ? (
                <View
                  style={[
                    styles.barSeg,
                    { flex: estimatedStepCals, backgroundColor: colors.accent },
                  ]}
                />
              ) : null}
              {workoutCals > 0 ? (
                <View
                  style={[
                    styles.barSeg,
                    { flex: workoutCals, backgroundColor: colors.primary },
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
              BMR {bmrPct}%
            </Text>
            <Text style={[typography.labelMd, { color: colors.onSurface }]}>
              {bmr.toLocaleString("en-US")} kcal
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.accent }]} />
            <Text style={[typography.caption, styles.kicker]}>
              STEPS {stepPct}%
            </Text>
            <Text style={[typography.labelMd, { color: colors.onSurface }]}>
              {estimatedStepCals.toLocaleString("en-US")} kcal
            </Text>
          </View>
          <View style={styles.legendItem}>
            <View style={[styles.dot, { backgroundColor: colors.primary }]} />
            <Text style={[typography.caption, styles.kicker]}>
              WORKOUT {workoutPct}%
            </Text>
            <Text style={[typography.labelMd, { color: colors.onSurface }]}>
              {workoutCals.toLocaleString("en-US")} kcal
            </Text>
          </View>
        </View>
      </View>

      {/* 3. Compact 3-Column Stat Tiles */}
      <View style={styles.statsRow}>
        <View style={styles.statTile}>
          <Flame size={16} strokeWidth={2} color={colors.onSurface} />
          <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
            {streakDays}d
          </Text>
          <Text style={[typography.caption, styles.kicker]}>STREAK</Text>
        </View>

        <View style={styles.statTile}>
          <Clock size={16} strokeWidth={2} color={colors.onSurface} />
          <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
            {nextMeal?.time ?? hb?.lunch_time ?? "13:00"}
          </Text>
          <Text style={[typography.caption, styles.kicker]}>
            {(nextMeal?.label ?? "Next").toUpperCase()}
          </Text>
        </View>

        <View style={styles.statTile}>
          <Footprints size={16} strokeWidth={2} color={colors.onSurface} />
          <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
            {steps.toLocaleString("en-US")}
          </Text>
          <Text style={[typography.caption, styles.kicker]}>STEPS</Text>
        </View>
      </View>

      {/* 4. Today's Recent Activity */}
      <View style={styles.recentSection}>
        <View style={styles.recentHeader}>
          <Text style={[typography.headlineSm, { color: colors.onSurface }]}>
            Recent Meals
          </Text>
          <Pressable onPress={onSeeAll} style={styles.seeAllBtn}>
            <Text style={[typography.labelMd, { color: colors.onSurface }]}>
              See all
            </Text>
            <ArrowRight size={14} strokeWidth={2} color={colors.onSurface} />
          </Pressable>
        </View>

        {recentMeals.length === 0 ? (
          <Pressable onPress={onOpenQuickLog} style={styles.emptyCard}>
            <View style={styles.emptyIcon}>
              <Utensils size={18} strokeWidth={2} color={colors.primary} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[typography.cardTitle, { color: colors.onSurface }]}>
                No meals logged today
              </Text>
              <Text style={[typography.bodySm, styles.kicker]}>
                Tap or hold + to log a photo, note, or voice memo.
              </Text>
            </View>
          </Pressable>
        ) : (
          <View style={styles.recentList}>
            {recentMeals.map((m) => (
              <Pressable key={m.id} onPress={onSeeAll} style={styles.recentRow}>
                <View style={styles.thumbWrap}>
                  {m.photo_url ? (
                    <Image
                      source={{ uri: m.photo_url }}
                      style={styles.thumb}
                      contentFit="cover"
                    />
                  ) : (
                    <Utensils
                      size={18}
                      strokeWidth={1.8}
                      color="rgba(244,242,236,0.55)"
                    />
                  )}
                </View>
                <View style={styles.rowBody}>
                  <Text style={[typography.caption, styles.kicker]}>
                    {m.meal_type.toUpperCase()} · {formatTime(m.logged_at)}
                  </Text>
                  <Text
                    style={[typography.cardTitle, { color: colors.onSurface }]}
                    numberOfLines={1}
                  >
                    {m.items.length > 0
                      ? m.items.map((i) => i.name).join(", ")
                      : `${m.meal_type} meal`}
                  </Text>
                </View>
                <Text style={[typography.numeralSm, { color: colors.onSurface }]}>
                  {m.total_calories}
                  <Text style={[typography.caption, styles.kicker]}> kcal</Text>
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
    flexWrap: "wrap",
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
    padding: spacing.md,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  thumbWrap: {
    width: 52,
    height: 52,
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
    gap: 3,
  },
});
