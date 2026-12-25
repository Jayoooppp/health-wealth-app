import React from "react";
import { StyleSheet, Text, View } from "react-native";
import { Mic } from "lucide-react-native";
import { colors, radius, spacing, typography } from "../theme/tokens";

interface VoiceOverlayProps {
  visible: boolean;
}

/**
 * Press-and-hold visual feedback placeholder.
 * Real audio streaming + Gemini multimodal parsing arrives in Phase 2.
 */
export function VoiceOverlay({ visible }: VoiceOverlayProps) {
  if (!visible) return null;

  return (
    <View style={styles.backdrop} pointerEvents="none">
      <View style={styles.card}>
        <View style={styles.micRing}>
          <View style={styles.micCore}>
            <Mic size={28} strokeWidth={2} color={colors.onPrimary} />
          </View>
        </View>
        <Text style={[typography.labelUppercase, styles.kicker]}>
          VOICE LOGGING · PHASE 2
        </Text>
        <Text style={[typography.headlineMd, styles.title]}>
          Release to dismiss
        </Text>
        <Text style={[typography.bodyMd, styles.subtitle]}>
          Single-sentence bilingual logging (meal + expense together) unlocks in
          Phase 2.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: "rgba(14,15,12,0.72)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.gutter,
    zIndex: 50,
  },
  card: {
    width: "100%",
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.lg,
    padding: spacing.xxl,
    alignItems: "center",
    gap: spacing.md,
  },
  micRing: {
    width: 88,
    height: 88,
    borderRadius: radius.full,
    backgroundColor: "rgba(215,254,71,0.16)",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: spacing.xs,
  },
  micCore: {
    width: 60,
    height: 60,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  kicker: {
    color: colors.primary,
  },
  title: {
    color: colors.onInverse,
  },
  subtitle: {
    color: "rgba(244,242,236,0.7)",
    textAlign: "center",
  },
});
