import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { Activity, ChevronRight, Receipt, Utensils, X } from "lucide-react-native";
import { colors, radius, spacing, typography } from "../theme/tokens";

interface QuickLogSheetProps {
  visible: boolean;
  onClose: () => void;
}

const OPTIONS = [
  {
    key: "meal",
    kicker: "HEALTH",
    title: "Log Meal",
    subtitle: "Photo, voice, or text with auto calorie parsing",
    icon: Utensils,
  },
  {
    key: "expense",
    kicker: "WEALTH",
    title: "Log Expense",
    subtitle: "Essential, Not Necessary, or Investment",
    icon: Receipt,
  },
  {
    key: "workout",
    kicker: "ACTIVE",
    title: "Log Workout",
    subtitle: "10-min post-meal walks and training sessions",
    icon: Activity,
  },
] as const;

export function QuickLogSheet({ visible, onClose }: QuickLogSheetProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={() => undefined}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View>
              <Text style={[typography.labelUppercase, styles.kicker]}>
                QUICK LOG
              </Text>
              <Text style={[typography.headlineMd, styles.title]}>
                What are you logging?
              </Text>
            </View>
            <Pressable style={styles.closeBtn} onPress={onClose}>
              <X size={18} strokeWidth={2} color={colors.onSurface} />
            </Pressable>
          </View>

          <View style={styles.list}>
            {OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <Pressable
                  key={opt.key}
                  onPress={onClose}
                  style={({ pressed }) => [
                    styles.row,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <View style={styles.iconBox}>
                    <Icon size={18} strokeWidth={2} color={colors.onInverse} />
                  </View>
                  <View style={styles.rowBody}>
                    <View style={styles.rowTop}>
                      <Text style={[typography.caption, styles.rowKicker]}>
                        {opt.kicker}
                      </Text>
                      <View style={styles.badge}>
                        <Text style={[typography.caption, styles.badgeText]}>
                          PHASE 2
                        </Text>
                      </View>
                    </View>
                    <Text style={[typography.cardTitle, styles.rowTitle]}>
                      {opt.title}
                    </Text>
                    <Text style={[typography.bodySm, styles.rowSub]}>
                      {opt.subtitle}
                    </Text>
                  </View>
                  <ChevronRight
                    size={18}
                    strokeWidth={2}
                    color={colors.onSurfaceVariant}
                  />
                </Pressable>
              );
            })}
          </View>

          <Text style={[typography.bodySm, styles.hint]}>
            Tip: Press and hold the + button anytime for bilingual dual voice
            logging (coming in Phase 2).
          </Text>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(14,15,12,0.45)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxxl,
    gap: spacing.lg,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: radius.full,
    backgroundColor: colors.borderStrong,
    alignSelf: "center",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  kicker: {
    color: colors.onSurfaceVariant,
    marginBottom: 4,
  },
  title: {
    color: colors.onSurface,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  list: {
    gap: spacing.md,
  },
  row: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.lg,
  },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceInverse,
    alignItems: "center",
    justifyContent: "center",
  },
  rowBody: {
    flex: 1,
    gap: 2,
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  rowKicker: {
    color: colors.onSurfaceVariant,
  },
  badge: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  badgeText: {
    color: colors.onSurface,
  },
  rowTitle: {
    color: colors.onSurface,
  },
  rowSub: {
    color: colors.onSurfaceVariant,
  },
  hint: {
    color: colors.onSurfaceVariant,
    textAlign: "center",
    paddingHorizontal: spacing.sm,
  },
});
