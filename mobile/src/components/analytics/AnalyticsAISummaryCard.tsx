import React, { useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  ChevronDown,
  ChevronUp,
  RefreshCw,
  Sparkles,
} from "lucide-react-native";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { AnalyticsSummaryResponse, AnalyticsTrend } from "../../types/api";

interface AnalyticsAISummaryCardProps {
  data: AnalyticsSummaryResponse | null;
  loading: boolean;
  error: string | null;
  onRefresh: () => void;
}

function trendAccent(trend: AnalyticsTrend): {
  bg: string;
  fg: string;
  dot: string;
} {
  if (trend === "positive") {
    return { bg: colors.primary, fg: colors.onPrimary, dot: colors.primary };
  }
  if (trend === "warning") {
    return { bg: colors.accent, fg: colors.surfaceRaised, dot: colors.accent };
  }
  return {
    bg: "rgba(244, 242, 236, 0.14)",
    fg: colors.onInverse,
    dot: colors.neutralSoft,
  };
}

export function AnalyticsAISummaryCard({
  data,
  loading,
  error,
  onRefresh,
}: AnalyticsAISummaryCardProps) {
  const [expanded, setExpanded] = useState(false);

  if (loading && !data) {
    return (
      <View style={styles.card}>
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.primary} />
          <Text style={[typography.labelMd, { color: colors.onInverse }]}>
            Analyzing your filtered data...
          </Text>
        </View>
        <View style={styles.skelLg} />
        <View style={styles.skelMd} />
        <View style={styles.skelSm} />
      </View>
    );
  }

  if (error && !data) {
    return (
      <View style={styles.card}>
        <View style={styles.topRow}>
          <View style={styles.vibePill}>
            <Sparkles size={12} strokeWidth={2.2} color={colors.onPrimary} />
            <Text style={[typography.caption, { color: colors.onPrimary }]}>
              AI SUMMARY
            </Text>
          </View>
          <Pressable
            onPress={onRefresh}
            style={styles.refreshBtn}
            accessibilityLabel="Retry AI summary"
          >
            <RefreshCw size={14} strokeWidth={2.2} color={colors.onInverse} />
          </Pressable>
        </View>
        <Text style={[typography.bodyMd, { color: colors.onInverse, opacity: 0.8 }]}>
          {error}
        </Text>
      </View>
    );
  }

  if (!data) return null;

  const { summary, cached, filter_label, logged_days, tone } = data;
  const toneLabel = tone === "playful_roast" ? "Playful Roast" : "Gentle Coach";

  return (
    <View style={styles.card}>
      {/* Top Row: Vibe tag + Refresh */}
      <View style={styles.topRow}>
        <View style={styles.vibePill}>
          <Sparkles size={12} strokeWidth={2.2} color={colors.onPrimary} />
          <Text style={[typography.caption, { color: colors.onPrimary }]}>
            {summary.vibe_tag.toUpperCase()}
          </Text>
        </View>

        <Pressable
          onPress={onRefresh}
          disabled={loading}
          style={({ pressed }) => [
            styles.refreshBtn,
            pressed && { opacity: 0.75 },
          ]}
          accessibilityLabel="Refresh AI summary"
        >
          {loading ? (
            <ActivityIndicator size="small" color={colors.onInverse} />
          ) : (
            <RefreshCw size={14} strokeWidth={2.2} color={colors.onInverse} />
          )}
        </Pressable>
      </View>

      <Text style={[typography.caption, styles.filterLabel]}>
        {filter_label.toUpperCase()}
      </Text>

      <Text style={[typography.headlineMd, styles.headline]}>
        {summary.headline}
      </Text>

      <Text style={[typography.bodyMd, styles.body]}>
        {summary.executive_summary}
      </Text>

      {/* 2x2 Evidence Highlights Grid */}
      {summary.data_highlights.length > 0 ? (
        <View style={styles.highlightsGrid}>
          {summary.data_highlights.slice(0, 4).map((hl, idx) => {
            const accent = trendAccent(hl.trend);
            return (
              <View key={`${hl.label}-${idx}`} style={styles.highlightTile}>
                <View style={styles.highlightTop}>
                  <View
                    style={[styles.trendDot, { backgroundColor: accent.dot }]}
                  />
                  <Text
                    style={[typography.caption, styles.highlightLabel]}
                    numberOfLines={1}
                  >
                    {hl.label}
                  </Text>
                </View>
                <Text style={[typography.numeralSm, styles.highlightMetric]}>
                  {hl.metric}
                </Text>
                <Text style={[typography.bodySm, styles.highlightExplain]}>
                  {hl.explanation}
                </Text>
              </View>
            );
          })}
        </View>
      ) : null}

      {/* Expandable Patterns & Action Plan */}
      {summary.patterns_noticed.length > 0 ||
      summary.actionable_steps.length > 0 ? (
        <View style={styles.drawerWrap}>
          <Pressable
            onPress={() => setExpanded((v) => !v)}
            style={({ pressed }) => [
              styles.drawerToggle,
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text style={[typography.labelMd, { color: colors.primary }]}>
              {expanded ? "Hide" : "Show"} Patterns & Action Plan
            </Text>
            {expanded ? (
              <ChevronUp size={16} strokeWidth={2.2} color={colors.primary} />
            ) : (
              <ChevronDown size={16} strokeWidth={2.2} color={colors.primary} />
            )}
          </Pressable>

          {expanded ? (
            <View style={styles.drawerBody}>
              {summary.patterns_noticed.length > 0 ? (
                <View style={styles.sectionList}>
                  <Text style={[typography.caption, styles.drawerHeading]}>
                    PATTERNS NOTICED
                  </Text>
                  {summary.patterns_noticed.map((p, i) => (
                    <Text
                      key={`pat-${i}`}
                      style={[typography.bodySm, styles.drawerItem]}
                    >
                      • {p}
                    </Text>
                  ))}
                </View>
              ) : null}

              {summary.actionable_steps.length > 0 ? (
                <View style={styles.sectionList}>
                  <Text style={[typography.caption, styles.drawerHeading]}>
                    NEXT STEPS
                  </Text>
                  {summary.actionable_steps.map((step, i) => (
                    <Text
                      key={`step-${i}`}
                      style={[typography.bodySm, styles.drawerItem]}
                    >
                      {i + 1}. {step}
                    </Text>
                  ))}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      ) : null}

      {/* Footer Meta */}
      <Text style={[typography.labelSm, styles.footerMeta]}>
        Based on {logged_days} logged day{logged_days === 1 ? "" : "s"} •{" "}
        {cached ? "Cached" : "Fresh"} • {toneLabel}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.lg,
    padding: spacing.cardPadding,
    gap: spacing.md,
  },
  loadingRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  skelLg: {
    height: 22,
    width: "75%",
    borderRadius: radius.sm,
    backgroundColor: "rgba(244,242,236,0.12)",
  },
  skelMd: {
    height: 14,
    width: "100%",
    borderRadius: radius.sm,
    backgroundColor: "rgba(244,242,236,0.08)",
  },
  skelSm: {
    height: 14,
    width: "60%",
    borderRadius: radius.sm,
    backgroundColor: "rgba(244,242,236,0.08)",
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  vibePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  refreshBtn: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: "rgba(244,242,236,0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  filterLabel: {
    color: colors.neutralSoft,
  },
  headline: {
    color: colors.onInverse,
  },
  body: {
    color: "rgba(244,242,236,0.82)",
  },
  highlightsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
    marginTop: 2,
  },
  highlightTile: {
    width: "48.4%",
    backgroundColor: "rgba(244,242,236,0.08)",
    borderRadius: radius.md,
    padding: spacing.md,
    gap: 4,
  },
  highlightTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  trendDot: {
    width: 7,
    height: 7,
    borderRadius: radius.full,
  },
  highlightLabel: {
    color: colors.neutralSoft,
    flex: 1,
  },
  highlightMetric: {
    color: colors.onInverse,
  },
  highlightExplain: {
    color: "rgba(244,242,236,0.72)",
  },
  drawerWrap: {
    borderTopWidth: 1,
    borderTopColor: "rgba(244,242,236,0.12)",
    paddingTop: spacing.sm,
    gap: spacing.sm,
  },
  drawerToggle: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 4,
  },
  drawerBody: {
    gap: spacing.md,
    paddingBottom: 4,
  },
  sectionList: {
    gap: 4,
  },
  drawerHeading: {
    color: colors.neutralSoft,
  },
  drawerItem: {
    color: "rgba(244,242,236,0.85)",
  },
  footerMeta: {
    color: colors.neutralSoft,
    marginTop: 2,
  },
});
