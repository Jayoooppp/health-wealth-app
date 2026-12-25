import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Clock, Flame, Footprints, Target } from "lucide-react-native";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import { useLogs } from "../../context/LogsContext";
import type { MeResponse } from "../../types/api";

interface HealthDashboardProps {
  me: MeResponse;
}

const ACTIVITY_LABELS: Record<string, string> = {
  sedentary: "Sedentary",
  lightly_active: "Lightly Active",
  moderately_active: "Moderate",
  very_active: "Very Active",
};

export function HealthDashboard({ me }: HealthDashboardProps) {
  const { totalCalories, meals } = useLogs();
  const hb = me.health_baseline;
  const toneLabel =
    me.user_profile.notification_tone === "playful_roast"
      ? "PLAYFUL ROAST"
      : "GENTLE COACH";

  const weightDiff = hb ? Number((hb.target_weight_kg - hb.weight_kg).toFixed(1)) : 0;
  const remaining = hb ? hb.daily_calorie_target - totalCalories : 0;
  const isOverCalories = hb != null && totalCalories > hb.daily_calorie_target;

  return (
    <View style={styles.container}>
      {/* Hero Metric Card — single ember numeral on screen per style.md */}
      <View style={styles.heroCard}>
        <Text style={[typography.labelUppercase, styles.kicker]}>
          DAILY CALORIE TARGET
        </Text>
        <View style={styles.heroRow}>
          <Text
            style={[
              typography.displayXl,
              isOverCalories ? styles.heroNumeralMuted : styles.heroNumeral,
            ]}
          >
            {hb ? hb.daily_calorie_target.toLocaleString("en-US") : "—"}
          </Text>
          <Text style={[typography.headlineSm, styles.heroUnit]}>kcal / day</Text>
        </View>
        <View style={styles.heroMetaRow}>
          <View style={styles.inlineMeta}>
            <Flame size={14} strokeWidth={2} color={colors.onSurfaceVariant} />
            <Text style={[typography.bodySm, styles.metaText]}>
              BMR{" "}
              <Text style={styles.metaBold}>
                {hb ? hb.bmr_calories.toLocaleString("en-US") : "—"}
              </Text>{" "}
              kcal
            </Text>
          </View>
          <View style={styles.metaDivider} />
          <Text style={[typography.bodySm, styles.metaText]}>
            {hb ? ACTIVITY_LABELS[hb.activity_level] ?? hb.activity_level : "—"}
          </Text>
        </View>
      </View>

      {/* 2-column stat tiles — single lime tile per screen per style.md */}
      <View style={styles.grid}>
        <View style={styles.accentTile}>
          <View style={styles.tileHeader}>
            <Target size={18} strokeWidth={2} color={colors.onPrimary} />
            <Text style={[typography.labelUppercase, { color: "rgba(14,15,12,0.6)" }]}>
              GOAL
            </Text>
          </View>
          <View>
            <View style={styles.tileValueRow}>
              <Text style={[typography.displayMd, { color: colors.onPrimary }]}>
                {hb ? hb.target_weight_kg : "—"}
              </Text>
              <Text style={[typography.labelMd, { color: "rgba(14,15,12,0.55)" }]}>
                kg
              </Text>
            </View>
            <Text style={[typography.bodySm, { color: "rgba(14,15,12,0.65)", marginTop: 4 }]}>
              {hb
                ? weightDiff === 0
                  ? "Maintain weight"
                  : `${weightDiff > 0 ? "+" : ""}${weightDiff} kg from ${hb.weight_kg}`
                : "Not set"}
            </Text>
          </View>
        </View>

        <View style={styles.softTile}>
          <View style={styles.tileHeader}>
            <Footprints size={18} strokeWidth={2} color={colors.onSurface} />
            <Text style={[typography.labelUppercase, styles.kicker]}>
              TODAY
            </Text>
          </View>
          <View>
            <View style={styles.tileValueRow}>
              <Text
                style={[
                  typography.displayMd,
                  { color: isOverCalories ? colors.accent : colors.onSurface },
                ]}
              >
                {totalCalories.toLocaleString("en-US")}
              </Text>
              <Text style={[typography.labelMd, { color: colors.onSurfaceVariant }]}>
                kcal in
              </Text>
            </View>
            <Text
              style={[
                typography.bodySm,
                styles.metaText,
                { marginTop: 4 },
                isOverCalories && { color: colors.accent },
              ]}
            >
              {meals.length === 0
                ? "Tap + to log your first meal"
                : `${meals.length} ${meals.length === 1 ? "meal" : "meals"} · ${
                    remaining >= 0 ? `${remaining} left` : `${Math.abs(remaining)} over`
                  }`}
            </Text>
          </View>
        </View>
      </View>

      {/* Dark Feature Card (one ink card per screen) */}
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
          Your baselines are locked in.
        </Text>
        <Text style={[typography.bodySm, { color: "rgba(244,242,236,0.68)" }]}>
          Once meal and workout logging go live, this card will display your
          live intake-to-burn ratio and playful Future You projection.
        </Text>
      </View>

      {/* Meal Schedule Strip */}
      <View style={styles.scheduleCard}>
        <View style={styles.scheduleHeader}>
          <Text style={[typography.headlineSm, { color: colors.onSurface }]}>
            Meal Schedule
          </Text>
          <View style={styles.inlineMeta}>
            <Clock size={14} strokeWidth={2} color={colors.onSurfaceVariant} />
            <Text style={[typography.labelSm, styles.metaText]}>
              Active {me.user_profile.active_hours_start}–{me.user_profile.active_hours_end}
            </Text>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.stripRow}>
          <View style={styles.stripItem}>
            <Text style={[typography.caption, styles.kicker]}>BREAKFAST</Text>
            <Text style={[typography.numeralSm, styles.stripVal]}>
              {hb?.breakfast_time ?? "08:30"}
            </Text>
          </View>
          <View style={styles.stripItem}>
            <Text style={[typography.caption, styles.kicker]}>LUNCH</Text>
            <Text style={[typography.numeralSm, styles.stripVal]}>
              {hb?.lunch_time ?? "13:00"}
            </Text>
          </View>
          <View style={styles.stripItem}>
            <Text style={[typography.caption, styles.kicker]}>DINNER</Text>
            <Text style={[typography.numeralSm, styles.stripVal]}>
              {hb?.dinner_time ?? "20:00"}
            </Text>
          </View>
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
  },
  heroNumeralMuted: {
    color: colors.onSurface,
  },
  heroUnit: {
    color: colors.onSurfaceVariant,
  },
  heroMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  inlineMeta: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  metaText: {
    color: colors.onSurfaceVariant,
    fontVariant: ["tabular-nums"],
  },
  metaBold: {
    color: colors.onSurface,
    fontFamily: typography.labelMd.fontFamily,
  },
  metaDivider: {
    width: 1,
    height: 12,
    backgroundColor: colors.border,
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
    minHeight: 142,
    justifyContent: "space-between",
  },
  softTile: {
    flex: 1,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    minHeight: 142,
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
  scheduleCard: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
  },
  scheduleHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.lg,
  },
  stripRow: {
    flexDirection: "row",
    justifyContent: "space-between",
  },
  stripItem: {
    gap: 6,
  },
  stripVal: {
    color: colors.onSurface,
  },
});
