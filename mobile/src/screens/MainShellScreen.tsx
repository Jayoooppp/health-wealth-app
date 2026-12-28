import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  Alert,
  AppState,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import * as Notifications from "expo-notifications";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
} from "expo-audio";
import { Check, User } from "lucide-react-native";
import { api, type FileAttachment } from "../api/client";
import { ConfirmationModal } from "../components/ConfirmationModal";
import { FloatingTabBar } from "../components/FloatingTabBar";
import { QuickLogSheet } from "../components/QuickLogSheet";
import { SegmentedToggle } from "../components/SegmentedToggle";
import { VoiceOverlay } from "../components/VoiceOverlay";
import { WalkTimerModal } from "../components/WalkTimerModal";
import { useAuth } from "../context/AuthContext";
import { useLogs } from "../context/LogsContext";
import { useMode } from "../context/ModeContext";
import {
  registerBackgroundStepSync,
  syncTodayStepsNow,
} from "../services/activitySync";
import {
  registerForPushNotificationsAsync,
  rescheduleLocalReminders,
} from "../services/notifications";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type { MeResponse, ParsedLogDraft } from "../types/api";
import { ProfileSettingsModal } from "./ProfileSettingsModal";
import { ExpensesTab } from "./tabs/ExpensesTab";
import { FoodTab } from "./tabs/FoodTab";
import { HealthDashboard } from "./tabs/HealthDashboard";
import { HealthPastTab } from "./tabs/HealthPastTab";
import { InvestmentsTab } from "./tabs/InvestmentsTab";
import { WealthDashboard } from "./tabs/WealthDashboard";
import { WealthPastTab } from "./tabs/WealthPastTab";
import { WorkoutTab } from "./tabs/WorkoutTab";

interface MainShellScreenProps {
  me: MeResponse;
}

const MAX_VOICE_SECONDS = 60;

/**
 * Read a local audio file URI into base64 using XMLHttpRequest + FileReader.
 * Avoids Expo SDK 58 / RN 0.88 winter fetch(file://) Uint8Array corruption.
 */
function readLocalFileAsBase64(uri: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.onload = () => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const result = typeof reader.result === "string" ? reader.result : "";
        const idx = result.indexOf(",");
        resolve(idx !== -1 ? result.slice(idx + 1) : result);
      };
      reader.onerror = () => reject(new Error("Failed to encode audio clip."));
      reader.readAsDataURL(xhr.response as Blob);
    };
    xhr.onerror = () => reject(new Error("Failed to read recorded audio."));
    xhr.responseType = "blob";
    xhr.open("GET", uri, true);
    xhr.send(null);
  });
}

export function MainShellScreen({ me }: MainShellScreenProps) {
  const insets = useSafeAreaInsets();
  const { mode, setMode, activeTab, setActiveTab } = useMode();
  const { refreshMe, loadingMe } = useAuth();
  const { refreshLogs, loadingLogs } = useLogs();

  const [quickLogOpen, setQuickLogOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [walkModalOpen, setWalkModalOpen] = useState(false);
  const [tabRefreshSignal, setTabRefreshSignal] = useState(0);

  // Voice recording state (expo-audio)
  const audioRecorder = useAudioRecorder({
    ...RecordingPresets.LOW_QUALITY,
    sampleRate: 16000,
    numberOfChannels: 1,
    bitRate: 32000,
  });
  const [voiceActive, setVoiceActive] = useState(false);
  const [voiceParsing, setVoiceParsing] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const isRecordingRef = useRef(false);
  const cancelledRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  // Confirmation modal state
  const [pendingDraft, setPendingDraft] = useState<ParsedLogDraft | null>(null);
  const [pendingInputMethod, setPendingInputMethod] = useState("text");
  const [pendingPhoto, setPendingPhoto] = useState<FileAttachment | undefined>(
    undefined,
  );
  const [confirmOpen, setConfirmOpen] = useState(false);

  // Toast feedback
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), 2600);
  }, []);

  const clearVoiceTimer = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      clearVoiceTimer();
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  // Phase 4: Push registration, local reminders, background sync & foreground step sync
  useEffect(() => {
    void registerForPushNotificationsAsync();
    void rescheduleLocalReminders(me.health_baseline);
    void registerBackgroundStepSync();
    void syncTodayStepsNow(false).then((res) => {
      if (res) {
        setTabRefreshSignal((s) => s + 1);
        void refreshLogs();
      }
    });

    const appSub = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        void syncTodayStepsNow(false).then((res) => {
          if (res) {
            setTabRefreshSignal((s) => s + 1);
            void refreshLogs();
          }
        });
      }
    });

    const handleNotifData = (data: Record<string, unknown> | undefined) => {
      if (!data) return;
      const route = String(data.route ?? "");
      if (route === "workout" || data.action === "start_post_meal_walk") {
        setMode("health");
        setActiveTab("active");
        setWalkModalOpen(true);
      } else if (route === "food") {
        setMode("health");
        setActiveTab("log");
      } else if (route === "expenses") {
        setMode("wealth");
        setActiveTab("log");
      } else if (route === "wallet_checkin") {
        setMode("wealth");
        setQuickLogOpen(true);
      } else if (route === "dashboard" || data.type === "eod_summary") {
        setActiveTab("dashboard");
      }
    };

    const notifSub = Notifications.addNotificationResponseReceivedListener(
      (resp) => {
        handleNotifData(
          resp.notification.request.content.data as Record<string, unknown>,
        );
      },
    );

    void Notifications.getLastNotificationResponseAsync()
      .then((resp) => {
        if (resp) {
          handleNotifData(
            resp.notification.request.content.data as Record<string, unknown>,
          );
        }
      })
      .catch(() => undefined);

    return () => {
      appSub.remove();
      notifSub.remove();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetAudioMode = async () => {
    try {
      await setAudioModeAsync({
        allowsRecording: false,
        playsInSilentMode: true,
      });
    } catch {
      // Ignore audio mode reset errors on web/simulators.
    }
  };

  const stopAndParseVoice = useCallback(
    async (discard: boolean) => {
      if (!isRecordingRef.current) return;
      isRecordingRef.current = false;
      clearVoiceTimer();

      let uri: string | null = null;
      try {
        await audioRecorder.stop();
        uri = audioRecorder.uri;
      } catch {
        uri = null;
      } finally {
        await resetAudioMode();
      }

      if (discard || cancelledRef.current || !uri) {
        setVoiceActive(false);
        setVoiceParsing(false);
        setElapsedSeconds(0);
        return;
      }

      setVoiceParsing(true);
      try {
        const base64 = await readLocalFileAsBase64(uri);
        if (!base64 || base64.length < 100) {
          throw new Error("Recording was too short. Hold + a bit longer while speaking.");
        }
        const draft = await api.parseLog({
          inputType: "audio",
          file: {
            uri,
            name: `voice-${Date.now()}.m4a`,
            type: "audio/mp4",
            base64,
          },
        });
        setVoiceActive(false);
        setVoiceParsing(false);
        setElapsedSeconds(0);

        setPendingDraft(draft);
        setPendingInputMethod("voice");
        setPendingPhoto(undefined);
        setConfirmOpen(true);
      } catch (err) {
        setVoiceActive(false);
        setVoiceParsing(false);
        setElapsedSeconds(0);
        Alert.alert(
          "Voice Parsing Failed",
          err instanceof Error ? err.message : "Could not parse voice note.",
        );
      }
    },
    [audioRecorder],
  );

  const handleVoiceStart = async () => {
    if (isRecordingRef.current || voiceParsing) return;

    try {
      const perm = await AudioModule.requestRecordingPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          "Microphone Permission Needed",
          "Enable microphone access in Settings to use press-and-hold voice logging.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: () => void Linking.openSettings() },
          ],
        );
        return;
      }

      cancelledRef.current = false;
      setElapsedSeconds(0);
      setVoiceActive(true);

      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
      });

      await audioRecorder.prepareToRecordAsync();
      audioRecorder.record();
      isRecordingRef.current = true;

      timerRef.current = setInterval(() => {
        setElapsedSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_VOICE_SECONDS) {
            void stopAndParseVoice(false);
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      isRecordingRef.current = false;
      clearVoiceTimer();
      setVoiceActive(false);
      await resetAudioMode();
      Alert.alert(
        "Recording Error",
        err instanceof Error ? err.message : "Could not start recording.",
      );
    }
  };

  const handleVoiceEnd = () => {
    if (isRecordingRef.current) {
      void stopAndParseVoice(false);
    }
  };

  const handleVoiceCancel = () => {
    cancelledRef.current = true;
    void stopAndParseVoice(true);
  };

  const handleParsedDraft = ({
    draft,
    inputMethod,
    localPhoto,
  }: {
    draft: ParsedLogDraft;
    inputMethod: string;
    localPhoto?: FileAttachment;
  }) => {
    setPendingDraft(draft);
    setPendingInputMethod(inputMethod);
    setPendingPhoto(localPhoto);
    setConfirmOpen(true);
  };

  const handleConfirmSuccess = (message: string) => {
    setConfirmOpen(false);
    setPendingDraft(null);
    setPendingPhoto(undefined);
    showToast(message);
    setTabRefreshSignal((s) => s + 1);
    void refreshLogs();
  };

  const handleManualSuccess = (message: string) => {
    showToast(message);
    void refreshLogs();
  };

  const defaultCurrency = me.wealth_baseline?.currency ?? "INR";
  const firstName =
    me.user_profile.display_name.trim().split(" ")[0] || "There";

  const renderContent = () => {
    if (activeTab === "dashboard") {
      return mode === "health" ? (
        <HealthDashboard
          me={me}
          onOpenSettings={() => setSettingsOpen(true)}
          onSeeAll={() => setActiveTab("log")}
          onOpenQuickLog={() => setQuickLogOpen(true)}
        />
      ) : (
        <WealthDashboard
          me={me}
          onOpenSettings={() => setSettingsOpen(true)}
          onSeeAll={() => setActiveTab("log")}
          onOpenQuickLog={() => setQuickLogOpen(true)}
        />
      );
    }
    if (activeTab === "log") {
      return mode === "health" ? (
        <FoodTab me={me} onOpenQuickLog={() => setQuickLogOpen(true)} />
      ) : (
        <ExpensesTab me={me} onOpenQuickLog={() => setQuickLogOpen(true)} />
      );
    }
    if (activeTab === "active") {
      return mode === "health" ? (
        <WorkoutTab
          onStartWalk={() => setWalkModalOpen(true)}
          onToast={showToast}
          refreshSignal={tabRefreshSignal}
        />
      ) : (
        <InvestmentsTab
          onToast={showToast}
          refreshSignal={tabRefreshSignal}
        />
      );
    }
    return mode === "health" ? (
      <HealthPastTab
        refreshSignal={tabRefreshSignal}
        onOpenQuickLog={() => setQuickLogOpen(true)}
      />
    ) : (
      <WealthPastTab
        refreshSignal={tabRefreshSignal}
        onOpenQuickLog={() => setQuickLogOpen(true)}
      />
    );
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
            refreshing={loadingMe || loadingLogs}
            onRefresh={() => {
              void Promise.all([refreshMe(), refreshLogs()]);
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

      {/* Brief Confirmation Toast */}
      {toast ? (
        <View
          style={[
            styles.toast,
            { bottom: Math.max(insets.bottom + 84, 96) },
          ]}
        >
          <Check size={14} strokeWidth={2.4} color={colors.primary} />
          <Text style={[typography.labelMd, { color: colors.onInverse }]}>
            {toast}
          </Text>
        </View>
      ) : null}

      {/* Floating Pill Tab Bar with Center + Quick-Log / Voice Action */}
      <FloatingTabBar
        mode={mode}
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        onQuickLogTap={() => setQuickLogOpen(true)}
        onVoiceStart={() => {
          void handleVoiceStart();
        }}
        onVoiceEnd={handleVoiceEnd}
        bottomOffset={insets.bottom + 12}
      />

      {/* Quick-Log Bottom Sheet (Tap +) */}
      <QuickLogSheet
        visible={quickLogOpen}
        defaultCurrency={defaultCurrency}
        onClose={() => setQuickLogOpen(false)}
        onParsedDraft={handleParsedDraft}
        onManualSaved={handleManualSuccess}
      />

      {/* Editable Confirmation Card Modal */}
      <ConfirmationModal
        visible={confirmOpen}
        draft={pendingDraft}
        inputMethod={pendingInputMethod}
        localPhoto={pendingPhoto}
        defaultCurrency={defaultCurrency}
        onCancel={() => {
          setConfirmOpen(false);
          setPendingDraft(null);
          setPendingPhoto(undefined);
        }}
        onConfirmed={handleConfirmSuccess}
      />

      {/* Press-and-Hold Voice Recording Overlay */}
      <VoiceOverlay
        visible={voiceActive}
        elapsedSeconds={elapsedSeconds}
        parsing={voiceParsing}
        onCancel={handleVoiceCancel}
      />

      {/* 10-Min Post-Meal Walk Tracker Modal */}
      <WalkTimerModal
        visible={walkModalOpen}
        onClose={() => setWalkModalOpen(false)}
        onCompleted={(msg) => {
          showToast(msg);
          setTabRefreshSignal((s) => s + 1);
          void refreshLogs();
        }}
      />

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
  toast: {
    position: "absolute",
    alignSelf: "center",
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.full,
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    zIndex: 40,
  },
});
