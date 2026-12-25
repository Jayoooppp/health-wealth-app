import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type { AppMode } from "../types/api";

interface SegmentedToggleProps {
  mode: AppMode;
  onChange: (mode: AppMode) => void;
}

export function SegmentedToggle({ mode, onChange }: SegmentedToggleProps) {
  return (
    <View style={styles.track}>
      <Pressable
        onPress={() => onChange("health")}
        style={[styles.segment, mode === "health" && styles.segmentActive]}
      >
        <Text
          style={[
            typography.labelMd,
            {
              color:
                mode === "health"
                  ? colors.onInverse
                  : colors.onSurfaceVariant,
            },
          ]}
        >
          Health
        </Text>
      </Pressable>
      <Pressable
        onPress={() => onChange("wealth")}
        style={[styles.segment, mode === "wealth" && styles.segmentActive]}
      >
        <Text
          style={[
            typography.labelMd,
            {
              color:
                mode === "wealth"
                  ? colors.onInverse
                  : colors.onSurfaceVariant,
            },
          ]}
        >
          Wealth
        </Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    padding: 4,
    gap: 2,
  },
  segment: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  segmentActive: {
    backgroundColor: colors.surfaceInverse,
  },
});
