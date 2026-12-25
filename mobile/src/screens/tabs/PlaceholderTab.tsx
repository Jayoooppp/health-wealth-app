import React from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  Activity,
  BarChart3,
  Receipt,
  TrendingUp,
  Utensils,
} from "lucide-react-native";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { AppMode, TabKey } from "../../types/api";

interface PlaceholderTabProps {
  mode: AppMode;
  tab: Exclude<TabKey, "dashboard">;
}

const CONTENT: Record<
  AppMode,
  Record<
    Exclude<TabKey, "dashboard">,
    {
      kicker: string;
      phase: string;
      title: string;
      description: string;
      highlights: string[];
    }
  >
> = {
  health: {
    log: {
      kicker: "FOOD LOG",
      phase: "PHASE 2",
      title: "Meals & post-meal walks",
      description:
        "Snap a meal photo, speak in Hinglish or English, or type it in. Every meal queues a gentle 10-minute walk reminder.",
      highlights: [
        "Gemini multimodal photo & voice parsing",
        "Editable confirmation card before saving",
        "Automated 10-min post-meal walk loop",
      ],
    },
    active: {
      kicker: "WORKOUT & STEPS",
      phase: "PHASE 4",
      title: "Movement that counts",
      description:
        "Track daily steps, post-meal walks, and manual workouts with graceful phone pedometer fallback.",
      highlights: [
        "HealthKit & Health Connect sync",
        "10-minute walk timer fallback",
        "Active calorie burn added to Today",
      ],
    },
    past: {
      kicker: "HEALTH ANALYTICS",
      phase: "PHASE 5",
      title: "Day, Week & Month trends",
      description:
        "Fast trend charts powered directly by pre-aggregated daily_summaries in PostgreSQL.",
      highlights: [
        "Calorie intake vs. burn balance",
        "Step & walk streaks",
        "Weight trajectory projection",
      ],
    },
  },
  wealth: {
    log: {
      kicker: "EXPENSE LOG",
      phase: "PHASE 2",
      title: "Every rupee, categorized",
      description:
        "Log spending manually or via single-sentence dual voice notes alongside your meals.",
      highlights: [
        "Essential, Not Necessary & Investment buckets",
        "Dual meal + expense voice logging",
        "Instant impact on daily safe spend limit",
      ],
    },
    active: {
      kicker: "INVESTMENTS & GROWTH",
      phase: "PHASE 2",
      title: "Your wealth workouts",
      description:
        "SIPs, equity buys, and savings additions mirror workouts on the Health side as positive daily habits.",
      highlights: [
        "SIP & investment streak tracking",
        "Savings additions logged cleanly",
        "Feeds directly into savings runway",
      ],
    },
    past: {
      kicker: "WEALTH ANALYTICS",
      phase: "PHASE 5",
      title: "Day, Week & Month trends",
      description:
        "Track spending discipline, savings rate, and investment consistency from pre-aggregated daily_summaries.",
      highlights: [
        "Essential vs. Not Necessary ratios",
        "Monthly savings rate trend",
        "Investment consistency history",
      ],
    },
  },
};

export function PlaceholderTab({ mode, tab }: PlaceholderTabProps) {
  const info = CONTENT[mode][tab];

  const Icon =
    tab === "past"
      ? BarChart3
      : mode === "health"
      ? tab === "log"
        ? Utensils
        : Activity
      : tab === "log"
      ? Receipt
      : TrendingUp;

  return (
    <View style={styles.container}>
      <View style={styles.card}>
        <View style={styles.topRow}>
          <View style={styles.iconWrap}>
            <Icon size={20} strokeWidth={2} color={colors.primary} />
          </View>
          <View style={styles.phasePill}>
            <Text style={[typography.caption, { color: colors.onInverse }]}>
              {info.phase}
            </Text>
          </View>
        </View>

        <Text style={[typography.labelUppercase, styles.kicker]}>
          {info.kicker}
        </Text>
        <Text style={[typography.displayMd, styles.title]}>{info.title}</Text>
        <Text style={[typography.bodyMd, styles.desc]}>{info.description}</Text>

        <View style={styles.divider} />

        <View style={styles.list}>
          {info.highlights.map((item) => (
            <View key={item} style={styles.listItem}>
              <View style={styles.dot} />
              <Text style={[typography.bodySm, styles.itemText]}>{item}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.emptyCard}>
        <Text style={[typography.labelUppercase, styles.kicker]}>
          NO ENTRIES YET
        </Text>
        <Text style={[typography.bodySm, styles.desc]}>
          Tap the floating + button below to preview the Phase 2 quick-log menu.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: spacing.lg,
  },
  card: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: spacing.xs,
  },
  iconWrap: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceInverse,
    alignItems: "center",
    justifyContent: "center",
  },
  phasePill: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  kicker: {
    color: colors.onSurfaceVariant,
  },
  title: {
    color: colors.onSurface,
    fontSize: 28,
    lineHeight: 31,
  },
  desc: {
    color: colors.onSurfaceVariant,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.xs,
  },
  list: {
    gap: spacing.sm,
  },
  listItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceInverse,
  },
  itemText: {
    color: colors.onSurface,
    flex: 1,
  },
  emptyCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: 6,
  },
});
