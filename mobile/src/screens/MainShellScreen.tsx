import React, { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { User } from "lucide-react-native";
import { FloatingTabBar } from "../components/FloatingTabBar";
import { QuickLogSheet } from "../components/QuickLogSheet";
import { SegmentedToggle } from "../components/SegmentedToggle";
import { VoiceOverlay } from "../components/VoiceOverlay";
import { useAuth } from "../context/AuthContext";
import { useMode } from "../context/ModeContext";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type { MeResponse } from "../types/api";
import { ProfileSettingsModal } from "./ProfileSettingsModal";
import { HealthDashboard } from "./tabs/HealthDashboard";
import { PlaceholderTab } from "./tabs/PlaceholderTab";
import { WealthDashboard } from "./tabs/WealthDashboard";

interface MainShellScreenProps {
  me: MeResponse;
}

export function MainShellScreen({ me }: MainShellScreenProps) {
  const insets = useSafeAreaInsets();
  const { mode, setMode, activeTab, setActiveTab } = useMode();
  const { refreshMe, loadingMe } = useAuth();

  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [voiceActive, setVoiceActive] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  const firstName =
    me.user_profile.display_name.trim().split(" ")[0] || "There";

  const renderContent = () => {
    if (activeTab === "dashboard") {
      return mode === "health" ? (
        <HealthDashboard me={me} />
      ) : (
        <WealthDashboard me={me} />
      );
    }
    return <PlaceholderTab mode={mode} tab={activeTab} />;
  };

  return (
    <View style={styles.screen}>
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          {
            paddingTop: Math.max(insets.top + 12, 24),
            paddingBottom: Math.max(insets.bottom + 104, 118),
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={loadingMe}
            onRefresh={() => {
              void refreshMe();
            }}
            tintColor={colors.onSurface}
          />
        }
      >
        {/* Top App Bar */}
        <View style={styles.topBar}>
          <View style={styles.greetingBlock}>
            <Text style={[typography.labelUppercase, styles.kicker]}>
              {mode === "health" ? "HEALTH MODE" : "WEALTH MODE"}
            </Text>
            <Text style={[typography.headlineMd, styles.greeting]}>
              Hi, {firstName}
            </Text>
          </View>

          <Pressable
            onPress={() => setSettingsOpen(true)}
            style={({ pressed }) => [
              styles.profileBtn,
              pressed && { opacity: 0.8 },
            ]}
            accessibilityRole="button"
            accessibilityLabel="Profile and settings"
          >
            <User size={18} strokeWidth={2} color={colors.onSurface} />
          </Pressable>
        </View>

        {/* Global Health | Wealth Segmented Toggle */}
        <View style={styles.toggleRow}>
          <SegmentedToggle mode={mode} onChange={setMode} />
        </View>

        {/* Active Tab Content */}
        {renderContent()}
      </ScrollView>

      {/* Floating Pill Tab Bar with Center + Quick-Log / Voice Action */}
      <FloatingTabBar
        mode={mode}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onQuickLogTap={() => setQuickLogOpen(true)}
        onVoiceStart={() => setVoiceActive(true)}
        onVoiceEnd={() => setVoiceActive(false)}
        bottomOffset={insets.bottom + 12}
      />

      {/* Quick-Log Bottom Sheet (Tap +) */}
      <QuickLogSheet
        visible={quickLogOpen}
        onClose={() => setQuickLogOpen(false)}
      />

      {/* Voice Placeholder Overlay (Press & Hold +) */}
      <VoiceOverlay visible={voiceActive} />

      {/* Profile & Settings Modal */}
      <ProfileSettingsModal
        visible={settingsOpen}
        me={me}
        onClose={() => setSettingsOpen(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  scrollContent: {
    paddingHorizontal: spacing.gutter,
    gap: spacing.xl,
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  greetingBlock: {
    gap: 2,
  },
  kicker: {
    color: colors.onSurfaceVariant,
  },
  greeting: {
    color: colors.onSurface,
  },
  profileBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  toggleRow: {
    alignItems: "flex-start",
  },
});
