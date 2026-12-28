import React, { useState } from "react";
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react-native";
import { colors, radius, spacing, typography } from "../../theme/tokens";
import type { AnalyticsHorizon } from "../../types/api";
import { formatRangeLabel } from "./analyticsHelpers";
import { DateRangeCalendarModal } from "./DateRangeCalendarModal";

export interface FilterChipOption {
  key: string;
  label: string;
  active: boolean;
  onPress: () => void;
}

interface AnalyticsControlsProps {
  horizon: AnalyticsHorizon;
  onSelectHorizon: (h: AnalyticsHorizon) => void;
  startDate?: string;
  endDate?: string;
  canStepForward: boolean;
  onStepPrev: () => void;
  onStepNext: () => void;
  customStart: string;
  customEnd: string;
  onApplyCustomRange: (start: string, end: string) => void;
  filterGroups: { id: string; chips: FilterChipOption[] }[];
  activeFilterCount: number;
  onResetFilters: () => void;
}

const HORIZONS: { key: AnalyticsHorizon; label: string }[] = [
  { key: "day", label: "Day" },
  { key: "week", label: "Week" },
  { key: "month", label: "Month" },
  { key: "quarter", label: "3M" },
  { key: "custom", label: "Custom" },
];

export function AnalyticsControls({
  horizon,
  onSelectHorizon,
  startDate,
  endDate,
  canStepForward,
  onStepPrev,
  onStepNext,
  customStart,
  customEnd,
  onApplyCustomRange,
  filterGroups,
  activeFilterCount,
  onResetFilters,
}: AnalyticsControlsProps) {
  const [customModalOpen, setCustomModalOpen] = useState(false);

  const openCustomModal = () => {
    setCustomModalOpen(true);
  };

  return (
    <View style={styles.wrapper}>
      {/* Horizon Segmented Bar */}
      <View style={styles.horizonBar}>
        {HORIZONS.map((item) => {
          const active = horizon === item.key;
          return (
            <Pressable
              key={item.key}
              onPress={() => {
                if (item.key === "custom") {
                  openCustomModal();
                } else {
                  onSelectHorizon(item.key);
                }
              }}
              style={({ pressed }) => [
                styles.horizonPill,
                active && styles.horizonPillActive,
                pressed && { opacity: 0.85 },
              ]}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
            >
              <Text
                style={[
                  typography.labelMd,
                  { color: active ? colors.onInverse : colors.onSurfaceVariant },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {/* Date Range Stepper */}
      <View style={styles.stepperRow}>
        <Pressable
          onPress={horizon === "custom" ? openCustomModal : onStepPrev}
          style={({ pressed }) => [
            styles.stepBtn,
            pressed && { opacity: 0.75 },
          ]}
          accessibilityLabel="Previous period"
        >
          <ChevronLeft size={18} strokeWidth={2} color={colors.onSurface} />
        </Pressable>

        <Pressable
          onPress={horizon === "custom" ? openCustomModal : undefined}
          style={styles.rangeLabelWrap}
        >
          <Calendar size={14} strokeWidth={2} color={colors.onSurfaceVariant} />
          <Text style={[typography.headlineSm, styles.rangeText]}>
            {formatRangeLabel(horizon, startDate, endDate)}
          </Text>
        </Pressable>

        <Pressable
          onPress={onStepNext}
          disabled={!canStepForward || horizon === "custom"}
          style={({ pressed }) => [
            styles.stepBtn,
            (!canStepForward || horizon === "custom") && { opacity: 0.35 },
            pressed && canStepForward && horizon !== "custom" && { opacity: 0.75 },
          ]}
          accessibilityLabel="Next period"
        >
          <ChevronRight size={18} strokeWidth={2} color={colors.onSurface} />
        </Pressable>
      </View>

      {/* Filter Chips + Active Count & Reset */}
      <View style={styles.filtersBlock}>
        {filterGroups.map((group) => (
          <ScrollView
            key={group.id}
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
          >
            {group.chips.map((chip) => (
              <Pressable
                key={chip.key}
                onPress={chip.onPress}
                style={({ pressed }) => [
                  styles.chip,
                  chip.active && styles.chipActive,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color: chip.active
                        ? colors.onInverse
                        : colors.onSurface,
                    },
                  ]}
                >
                  {chip.label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ))}

        {activeFilterCount > 0 ? (
          <View style={styles.resetRow}>
            <View style={styles.countBadge}>
              <Text style={[typography.caption, { color: colors.onPrimary }]}>
                {activeFilterCount} FILTER{activeFilterCount > 1 ? "S" : ""} ACTIVE
              </Text>
            </View>
            <Pressable
              onPress={onResetFilters}
              style={({ pressed }) => [
                styles.resetBtn,
                pressed && { opacity: 0.75 },
              ]}
            >
              <RotateCcw size={12} strokeWidth={2.2} color={colors.onSurface} />
              <Text style={[typography.labelSm, { color: colors.onSurface }]}>
                Reset
              </Text>
            </Pressable>
          </View>
        ) : null}
      </View>

      {/* Custom Date Range Calendar Picker Modal */}
      <DateRangeCalendarModal
        visible={customModalOpen}
        initialStart={customStart}
        initialEnd={customEnd}
        onClose={() => setCustomModalOpen(false)}
        onApply={(s, e) => {
          setCustomModalOpen(false);
          onApplyCustomRange(s, e);
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    gap: spacing.md,
  },
  horizonBar: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    padding: 4,
    gap: 2,
  },
  horizonPill: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 8,
    borderRadius: radius.full,
  },
  horizonPillActive: {
    backgroundColor: colors.surfaceInverse,
  },
  stepperRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceRaised,
    alignItems: "center",
    justifyContent: "center",
  },
  rangeLabelWrap: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  rangeText: {
    color: colors.onSurface,
  },
  filtersBlock: {
    gap: spacing.sm,
  },
  chipsRow: {
    gap: spacing.sm,
    paddingRight: spacing.sm,
  },
  chip: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  chipActive: {
    backgroundColor: colors.surfaceInverse,
  },
  resetRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingTop: 2,
  },
  countBadge: {
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  resetBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
  },
});
