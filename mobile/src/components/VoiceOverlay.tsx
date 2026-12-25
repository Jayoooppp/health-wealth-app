import React, { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { Mic, X } from "lucide-react-native";
import { colors, radius, spacing, typography } from "../theme/tokens";

interface VoiceOverlayProps {
  visible: boolean;
  elapsedSeconds: number;
  parsing?: boolean;
  onCancel?: () => void;
}

function formatTimer(secs: number): string {
  const m = Math.floor(secs / 60);
  const s = secs % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export function VoiceOverlay({
  visible,
  elapsedSeconds,
  parsing = false,
  onCancel,
}: VoiceOverlayProps) {
  const pulse = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    if (!visible || parsing) {
      pulse.setValue(1);
      return;
    }

    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1.18,
          duration: 520,
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 1,
          duration: 520,
          useNativeDriver: true,
        }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [visible, parsing, pulse]);

  if (!visible) return null;

  return (
    <View style={styles.backdrop}>
      <View style={styles.card}>
        <Animated.View
          style={[
            styles.micRing,
            { transform: [{ scale: pulse }] },
          ]}
        >
          <View style={styles.micCore}>
            <Mic size={28} strokeWidth={2} color={colors.onPrimary} />
          </View>
        </Animated.View>

        <Text style={[typography.labelUppercase, styles.kicker]}>
          {parsing ? "PARSING VOICE NOTE" : "LISTENING · MAX 60S"}
        </Text>

        <Text style={[typography.displayMd, styles.timer]}>
          {parsing ? "Analyzing..." : formatTimer(elapsedSeconds)}
        </Text>

        <Text style={[typography.bodyMd, styles.subtitle]}>
          {parsing
            ? "Extracting meals and expenses. Raw audio is discarded right after parsing."
            : "Try: \"Do roti aur paneer khaya, 180 ka\". Release + when done."}
        </Text>

        {!parsing && onCancel ? (
          <Pressable
            onPress={onCancel}
            style={({ pressed }) => [
              styles.cancelBtn,
              pressed && { opacity: 0.78 },
            ]}
          >
            <X size={16} strokeWidth={2} color={colors.onInverse} />
            <Text style={[typography.labelMd, { color: colors.onInverse }]}>
              Cancel
            </Text>
          </Pressable>
        ) : null}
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
    backgroundColor: "rgba(14,15,12,0.76)",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.gutter,
    zIndex: 60,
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
    width: 92,
    height: 92,
    borderRadius: radius.full,
    backgroundColor: "rgba(215,254,71,0.18)",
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
  timer: {
    color: colors.onInverse,
  },
  subtitle: {
    color: "rgba(244,242,236,0.72)",
    textAlign: "center",
  },
  cancelBtn: {
    marginTop: spacing.xs,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    borderRadius: radius.full,
    backgroundColor: "rgba(244,242,236,0.12)",
  },
});
