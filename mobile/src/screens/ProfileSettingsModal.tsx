import React, { useEffect, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bell, LogOut, X } from "lucide-react-native";
import { api } from "../api/client";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { Input } from "../components/Input";
import { useAuth } from "../context/AuthContext";
import {
  getNotificationPermissionStatus,
  registerForPushNotificationsAsync,
  rescheduleLocalReminders,
} from "../services/notifications";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type {
  ActivityLevel,
  Gender,
  MeResponse,
  NotificationTone,
} from "../types/api";

interface ProfileSettingsModalProps {
  visible: boolean;
  me: MeResponse;
  onClose: () => void;
}

const GENDERS: { value: Gender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];

const ACTIVITY_LEVELS: { value: ActivityLevel; label: string }[] = [
  { value: "sedentary", label: "Sedentary" },
  { value: "lightly_active", label: "Lightly Active" },
  { value: "moderately_active", label: "Moderate" },
  { value: "very_active", label: "Very Active" },
];

export function ProfileSettingsModal({
  visible,
  me,
  onClose,
}: ProfileSettingsModalProps) {
  const insets = useSafeAreaInsets();
  const { saveSettings, signOut } = useAuth();

  const [displayName, setDisplayName] = useState(me.user_profile.display_name);
  const [tone, setTone] = useState<NotificationTone>(
    me.user_profile.notification_tone,
  );
  const [activeStart, setActiveStart] = useState(
    me.user_profile.active_hours_start,
  );
  const [activeEnd, setActiveEnd] = useState(me.user_profile.active_hours_end);
  const [eodTime, setEodTime] = useState(me.user_profile.eod_summary_time);

  const [weightKg, setWeightKg] = useState(
    String(me.health_baseline?.weight_kg ?? ""),
  );
  const [heightCm, setHeightCm] = useState(
    String(me.health_baseline?.height_cm ?? ""),
  );
  const [age, setAge] = useState(String(me.health_baseline?.age ?? ""));
  const [gender, setGender] = useState<Gender>(
    me.health_baseline?.gender ?? "male",
  );
  const [targetWeightKg, setTargetWeightKg] = useState(
    String(me.health_baseline?.target_weight_kg ?? ""),
  );
  const [activityLevel, setActivityLevel] = useState<ActivityLevel>(
    me.health_baseline?.activity_level ?? "moderately_active",
  );
  const [breakfastTime, setBreakfastTime] = useState(
    me.health_baseline?.breakfast_time ?? "08:30",
  );
  const [lunchTime, setLunchTime] = useState(
    me.health_baseline?.lunch_time ?? "13:00",
  );
  const [dinnerTime, setDinnerTime] = useState(
    me.health_baseline?.dinner_time ?? "20:00",
  );

  const [currency, setCurrency] = useState(
    me.wealth_baseline?.currency ?? "INR",
  );
  const [monthlyIncome, setMonthlyIncome] = useState(
    String(me.wealth_baseline?.monthly_income ?? ""),
  );
  const [monthlyEssentials, setMonthlyEssentials] = useState(
    String(me.wealth_baseline?.monthly_fixed_essentials ?? ""),
  );
  const [monthlySavingsTarget, setMonthlySavingsTarget] = useState(
    String(me.wealth_baseline?.monthly_savings_target ?? ""),
  );
  const [monthlyDiscretionary, setMonthlyDiscretionary] = useState(
    String(me.wealth_baseline?.monthly_discretionary_limit ?? ""),
  );
  const [currentSavings, setCurrentSavings] = useState(
    String(me.wealth_baseline?.current_savings ?? ""),
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [notifStatus, setNotifStatus] = useState<string>("undetermined");

  useEffect(() => {
    if (!visible) return;
    void getNotificationPermissionStatus().then(setNotifStatus);
    setDisplayName(me.user_profile.display_name);
    setTone(me.user_profile.notification_tone);
    setActiveStart(me.user_profile.active_hours_start);
    setActiveEnd(me.user_profile.active_hours_end);
    setEodTime(me.user_profile.eod_summary_time);

    setWeightKg(String(me.health_baseline?.weight_kg ?? ""));
    setHeightCm(String(me.health_baseline?.height_cm ?? ""));
    setAge(String(me.health_baseline?.age ?? ""));
    setGender(me.health_baseline?.gender ?? "male");
    setTargetWeightKg(String(me.health_baseline?.target_weight_kg ?? ""));
    setActivityLevel(me.health_baseline?.activity_level ?? "moderately_active");
    setBreakfastTime(me.health_baseline?.breakfast_time ?? "08:30");
    setLunchTime(me.health_baseline?.lunch_time ?? "13:00");
    setDinnerTime(me.health_baseline?.dinner_time ?? "20:00");

    setCurrency(me.wealth_baseline?.currency ?? "INR");
    setMonthlyIncome(String(me.wealth_baseline?.monthly_income ?? ""));
    setMonthlyEssentials(
      String(me.wealth_baseline?.monthly_fixed_essentials ?? ""),
    );
    setMonthlySavingsTarget(
      String(me.wealth_baseline?.monthly_savings_target ?? ""),
    );
    setMonthlyDiscretionary(
      String(me.wealth_baseline?.monthly_discretionary_limit ?? ""),
    );
    setCurrentSavings(String(me.wealth_baseline?.current_savings ?? ""));
    setError(null);
    setSavedMsg(null);
  }, [visible, me]);

  const handleSave = async () => {
    setError(null);
    setSavedMsg(null);
    if (!displayName.trim()) {
      setError("Display name cannot be empty.");
      return;
    }

    setSaving(true);
    try {
      const updated = await saveSettings({
        display_name: displayName.trim(),
        notification_tone: tone,
        active_hours_start: activeStart.trim(),
        active_hours_end: activeEnd.trim(),
        eod_summary_time: eodTime.trim(),
        weight_kg: Number(weightKg),
        height_cm: Number(heightCm),
        age: Number(age),
        gender,
        target_weight_kg: Number(targetWeightKg),
        activity_level: activityLevel,
        breakfast_time: breakfastTime.trim(),
        lunch_time: lunchTime.trim(),
        dinner_time: dinnerTime.trim(),
        currency: currency.trim().toUpperCase() || "INR",
        monthly_income: Number(monthlyIncome),
        monthly_fixed_essentials: Number(monthlyEssentials),
        monthly_savings_target: Number(monthlySavingsTarget),
        monthly_discretionary_limit: Number(monthlyDiscretionary),
        current_savings: Number(currentSavings),
      });
      await rescheduleLocalReminders(updated.health_baseline);
      setSavedMsg("Settings saved & targets recalculated.");
      onClose();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update settings.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.screen}
      >
        <View
          style={[
            styles.header,
            { paddingTop: Math.max(insets.top + 12, 24) },
          ]}
        >
          <View>
            <Text style={[typography.labelUppercase, styles.kicker]}>
              PROFILE & SETTINGS
            </Text>
            <Text style={[typography.headlineMd, { color: colors.onSurface }]}>
              {me.user_profile.display_name || "Your Account"}
            </Text>
          </View>
          <Pressable style={styles.closeBtn} onPress={onClose}>
            <X size={18} strokeWidth={2} color={colors.onSurface} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={[
            styles.body,
            { paddingBottom: Math.max(insets.bottom + 32, 40) },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Vibe & Schedule */}
          <View style={styles.card}>
            <Text style={[typography.headlineSm, styles.cardTitle]}>
              Vibe & Schedule
            </Text>
            <Input
              label="DISPLAY NAME"
              value={displayName}
              onChangeText={setDisplayName}
            />
            <View style={styles.chipSection}>
              <Text style={[typography.labelUppercase, styles.kicker]}>
                NOTIFICATION TONE
              </Text>
              <View style={styles.chipRow}>
                <Chip
                  label="Gentle Coach"
                  active={tone === "gentle_coach"}
                  onPress={() => setTone("gentle_coach")}
                />
                <Chip
                  label="Playful Roast"
                  active={tone === "playful_roast"}
                  onPress={() => setTone("playful_roast")}
                />
              </View>
            </View>
            <View style={styles.twoCol}>
              <Input
                label="ACTIVE START"
                value={activeStart}
                onChangeText={setActiveStart}
                placeholder="08:00"
                containerStyle={styles.flex}
              />
              <Input
                label="ACTIVE END"
                value={activeEnd}
                onChangeText={setActiveEnd}
                placeholder="22:00"
                containerStyle={styles.flex}
              />
            </View>
            <Input
              label="END-OF-DAY SUMMARY"
              value={eodTime}
              onChangeText={setEodTime}
              placeholder="21:30"
            />
          </View>

          {/* Health Baselines */}
          <View style={styles.card}>
            <Text style={[typography.headlineSm, styles.cardTitle]}>
              Health Baselines
            </Text>
            <View style={styles.twoCol}>
              <Input
                label="WEIGHT"
                value={weightKg}
                onChangeText={setWeightKg}
                keyboardType="decimal-pad"
                suffix="kg"
                containerStyle={styles.flex}
              />
              <Input
                label="TARGET"
                value={targetWeightKg}
                onChangeText={setTargetWeightKg}
                keyboardType="decimal-pad"
                suffix="kg"
                containerStyle={styles.flex}
              />
            </View>
            <View style={styles.twoCol}>
              <Input
                label="HEIGHT"
                value={heightCm}
                onChangeText={setHeightCm}
                keyboardType="decimal-pad"
                suffix="cm"
                containerStyle={styles.flex}
              />
              <Input
                label="AGE"
                value={age}
                onChangeText={setAge}
                keyboardType="number-pad"
                suffix="yrs"
                containerStyle={styles.flex}
              />
            </View>
            <View style={styles.chipSection}>
              <Text style={[typography.labelUppercase, styles.kicker]}>
                GENDER
              </Text>
              <View style={styles.chipRow}>
                {GENDERS.map((g) => (
                  <Chip
                    key={g.value}
                    label={g.label}
                    active={gender === g.value}
                    onPress={() => setGender(g.value)}
                  />
                ))}
              </View>
            </View>
            <View style={styles.chipSection}>
              <Text style={[typography.labelUppercase, styles.kicker]}>
                ACTIVITY LEVEL
              </Text>
              <View style={styles.chipRow}>
                {ACTIVITY_LEVELS.map((a) => (
                  <Chip
                    key={a.value}
                    label={a.label}
                    active={activityLevel === a.value}
                    onPress={() => setActivityLevel(a.value)}
                  />
                ))}
              </View>
            </View>
            <View style={styles.threeCol}>
              <Input
                label="BREAKFAST"
                value={breakfastTime}
                onChangeText={setBreakfastTime}
                containerStyle={styles.flex}
              />
              <Input
                label="LUNCH"
                value={lunchTime}
                onChangeText={setLunchTime}
                containerStyle={styles.flex}
              />
              <Input
                label="DINNER"
                value={dinnerTime}
                onChangeText={setDinnerTime}
                containerStyle={styles.flex}
              />
            </View>
          </View>

          {/* Wealth Baselines */}
          <View style={styles.card}>
            <Text style={[typography.headlineSm, styles.cardTitle]}>
              Wealth Baselines
            </Text>
            <Input
              label="CURRENCY"
              value={currency}
              onChangeText={setCurrency}
              autoCapitalize="characters"
            />
            <Input
              label="MONTHLY INCOME"
              value={monthlyIncome}
              onChangeText={setMonthlyIncome}
              keyboardType="decimal-pad"
            />
            <Input
              label="FIXED ESSENTIALS"
              value={monthlyEssentials}
              onChangeText={setMonthlyEssentials}
              keyboardType="decimal-pad"
            />
            <Input
              label="SAVINGS TARGET"
              value={monthlySavingsTarget}
              onChangeText={setMonthlySavingsTarget}
              keyboardType="decimal-pad"
            />
            <Input
              label="DISCRETIONARY LIMIT"
              value={monthlyDiscretionary}
              onChangeText={setMonthlyDiscretionary}
              keyboardType="decimal-pad"
            />
            <Input
              label="CURRENT SAVINGS"
              value={currentSavings}
              onChangeText={setCurrentSavings}
              keyboardType="decimal-pad"
            />
          </View>

          {/* Notifications & Sensors */}
          <View style={styles.card}>
            <Text style={[typography.headlineSm, styles.cardTitle]}>
              Notifications & Sensors
            </Text>
            <Text style={[typography.bodySm, styles.kicker]}>
              Notification status: {notifStatus.toUpperCase()}
            </Text>
            <Button
              label={notifStatus === "granted" ? "Refresh Push Token" : "Enable Notifications"}
              variant="secondary"
              icon={<Bell size={15} strokeWidth={2} color={colors.onSurface} />}
              onPress={async () => {
                if (notifStatus === "denied") {
                  void Linking.openSettings();
                  return;
                }
                const tok = await registerForPushNotificationsAsync();
                const status = await getNotificationPermissionStatus();
                setNotifStatus(status);
                if (status === "granted") {
                  await rescheduleLocalReminders(me.health_baseline);
                  Alert.alert(
                    "Notifications Active",
                    tok
                      ? "Push token registered and daily reminders scheduled."
                      : "Local reminders scheduled. Add FCM credentials to receive remote pushes.",
                  );
                }
              }}
            />
            {__DEV__ ? (
              <Button
                label="Test Push Nudge (Dev)"
                variant="outline"
                onPress={async () => {
                  try {
                    await api.triggerDevNotification("random_health_check");
                    Alert.alert("Sent", "Triggered dev health ratio nudge.");
                  } catch (err) {
                    Alert.alert(
                      "Dev Trigger Failed",
                      err instanceof Error ? err.message : "Ensure APP_ENV=development on backend.",
                    );
                  }
                }}
              />
            ) : null}
          </View>

          {error ? (
            <Text style={[typography.bodySm, { color: colors.accent }]}>
              {error}
            </Text>
          ) : null}
          {savedMsg ? (
            <Text style={[typography.bodySm, { color: colors.onSurface }]}>
              {savedMsg}
            </Text>
          ) : null}

          <Button
            label="Save & Recalculate"
            onPress={handleSave}
            loading={saving}
          />

          <Button
            label="Sign Out"
            variant="danger"
            onPress={async () => {
              onClose();
              await signOut();
            }}
            icon={<LogOut size={16} strokeWidth={2} color={colors.accent} />}
          />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.lg,
  },
  kicker: {
    color: colors.onSurfaceVariant,
    paddingLeft: 2,
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  body: {
    paddingHorizontal: spacing.gutter,
    gap: spacing.lg,
  },
  card: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
  },
  cardTitle: {
    color: colors.onSurface,
  },
  twoCol: {
    flexDirection: "row",
    gap: spacing.md,
  },
  threeCol: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  flex: {
    flex: 1,
  },
  chipSection: {
    gap: spacing.sm,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
});
