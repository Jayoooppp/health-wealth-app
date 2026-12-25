import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Activity,
  BarChart3,
  Home,
  Plus,
  Receipt,
  TrendingUp,
  Utensils,
} from "lucide-react-native";
import {
  colors,
  floatingNavShadow,
  radius,
  spacing,
  typography,
} from "../theme/tokens";
import type { AppMode, TabKey } from "../types/api";

interface FloatingTabBarProps {
  mode: AppMode;
  activeTab: TabKey;
  onSelectTab: (tab: TabKey) => void;
  onQuickLogTap: () => void;
  onVoiceStart: () => void;
  onVoiceEnd: () => void;
  bottomOffset: number;
}

interface TabDef {
  key: TabKey;
  label: string;
  renderIcon: (color: string) => React.ReactNode;
}

export function FloatingTabBar({
  mode,
  activeTab,
  onSelectTab,
  onQuickLogTap,
  onVoiceStart,
  onVoiceEnd,
  bottomOffset,
}: FloatingTabBarProps) {
  const tabs: TabDef[] =
    mode === "health"
      ? [
          {
            key: "dashboard",
            label: "Today",
            renderIcon: (color) => <Home size={18} strokeWidth={2} color={color} />,
          },
          {
            key: "log",
            label: "Food",
            renderIcon: (color) => (
              <Utensils size={18} strokeWidth={2} color={color} />
            ),
          },
          {
            key: "active",
            label: "Workout",
            renderIcon: (color) => (
              <Activity size={18} strokeWidth={2} color={color} />
            ),
          },
          {
            key: "past",
            label: "Past",
            renderIcon: (color) => (
              <BarChart3 size={18} strokeWidth={2} color={color} />
            ),
          },
        ]
      : [
          {
            key: "dashboard",
            label: "Today",
            renderIcon: (color) => <Home size={18} strokeWidth={2} color={color} />,
          },
          {
            key: "log",
            label: "Expenses",
            renderIcon: (color) => (
              <Receipt size={18} strokeWidth={2} color={color} />
            ),
          },
          {
            key: "active",
            label: "Invest",
            renderIcon: (color) => (
              <TrendingUp size={18} strokeWidth={2} color={color} />
            ),
          },
          {
            key: "past",
            label: "Past",
            renderIcon: (color) => (
              <BarChart3 size={18} strokeWidth={2} color={color} />
            ),
          },
        ];

  const renderTab = (tab: TabDef) => {
    const isActive = activeTab === tab.key;
    const iconColor = isActive ? colors.onPrimary : "rgba(244,242,236,0.72)";

    return (
      <Pressable
        key={tab.key}
        onPress={() => onSelectTab(tab.key)}
        style={[
          isActive ? styles.activeItem : styles.inactiveItem,
        ]}
        accessibilityRole="button"
        accessibilityLabel={tab.label}
      >
        {tab.renderIcon(iconColor)}
        {isActive ? (
          <Text style={[typography.labelMd, styles.activeLabel]} numberOfLines={1}>
            {tab.label}
          </Text>
        ) : null}
      </Pressable>
    );
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, { bottom: Math.max(bottomOffset, 16) }]}
    >
      <View style={[styles.capsule, floatingNavShadow]}>
        {renderTab(tabs[0])}
        {renderTab(tabs[1])}

        {/* Center inverted + button: Tap = Quick-Log sheet, Press-and-Hold = Voice */}
        <Pressable
          onPress={onQuickLogTap}
          onLongPress={onVoiceStart}
          onPressOut={onVoiceEnd}
          delayLongPress={260}
          style={({ pressed }) => [
            styles.plusButton,
            pressed && styles.plusPressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel="Quick Log (Tap for menu, hold for voice)"
        >
          <Plus size={20} strokeWidth={2.2} color={colors.onSurface} />
        </Pressable>

        {renderTab(tabs[2])}
        {renderTab(tabs[3])}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 30,
  },
  capsule: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(14,15,12,0.95)",
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    gap: 4,
    height: 60,
  },
  activeItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.primary,
    borderRadius: radius.full,
    paddingHorizontal: 14,
    height: 44,
  },
  activeLabel: {
    color: colors.onPrimary,
  },
  inactiveItem: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  plusButton: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    marginHorizontal: 2,
  },
  plusPressed: {
    opacity: 0.85,
  },
});
