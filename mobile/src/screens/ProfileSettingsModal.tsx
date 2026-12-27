import React, { useEffect, useMemo, useState } from "react";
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
  TextInput,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Bell,
  Check,
  Clock,
  Flame,
  LogOut,
  ShieldCheck,
  X,
} from "lucide-react-native";
import { api } from "../api/client";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { useAuth } from "../context/AuthContext";
import {
  getNotificationPermissionStatus,
  registerForPushNotificationsAsync,
  rescheduleLocalReminders,
} from "../services/notifications";
import {
  colors,
  fonts,
  formatCurrency,
  radius,
  spacing,
  typography,
} from "../theme/tokens";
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

type SectionKey = "vibe" | "health" | "wealth" | "device";

const SECTIONS: { key: SectionKey; label: string }[] = [
  { key: "vibe", label: "Vibe" },
  { key: "health", label: "Health" },
  { key: "wealth", label: "Wealth" },
  { key: "device", label: "Device" },
];

const GENDERS: { value: Gender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];

const ACTIVITY_LEVELS: { value: ActivityLevel; label: string }[] = [
  { value: "sedentary", label: "Sedentary" },
  { value: "lightly_active", label: "Light" },
  { value: "moderately_active", label: "Moderate" },
  { value: "very_active", label: "Very Active" },
];

const CURRENCIES = ["INR", "USD", "EUR", "GBP"];

function MetricTile({
  label,
  value,
  onChangeText,
  suffix,
  placeholder,
  keyboardType = "decimal-pad",
  compact = false,
}: {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  suffix?: string;
  placeholder?: string;
  keyboardType?: "default" | "decimal-pad" | "number-pad";
  compact?: boolean;
}) {
  return (
    <View style={[styles.metricTile, compact && styles.metricTileCompact]}>
      <Text
        style={[
          typography.caption,
          styles.tileKicker,
          compact && styles.tileKickerCompact,
        ]}
        numberOfLines={1}
        adjustsFontSizeToFit
      >
        {label}
      </Text>
      <View style={styles.tileInputRow}>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder ?? "0"}
          placeholderTextColor={colors.neutralSoft}
          keyboardType={keyboardType}
          style={[styles.tileValueInput, compact && styles.tileValueCompact]}
        />
        {suffix ? (
          <View style={styles.unitPill}>
            <Text style={[typography.caption, styles.tileKicker]}>{suffix}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

export function ProfileSettingsModal({
  visible,
  me,
  onClose,
}: ProfileSettingsModalProps) {
  const insets = useSafeAreaInsets();
  const { saveSettings, signOut } = useAuth();
  const [section, setSection] = useState<SectionKey>("vibe");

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
  const [notifStatus, setNotifStatus] = useState<string>("undetermined");

  useEffect(() => {
    if (!visible) return;
    setSection("vibe");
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
  }, [visible, me]);

  const initials = useMemo(() => {
    const parts = (displayName || me.user_profile.display_name || "HW")
      .trim()
      .split(/\s+/);
    return parts
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() ?? "")
      .join("");
  }, [displayName, me.user_profile.display_name]);

  const liveDailySpend = useMemo(() => {
    const inc = Number(monthlyIncome) || 0;
    const ess = Number(monthlyEssentials) || 0;
    const sav = Number(monthlySavingsTarget) || 0;
    const cap = Number(monthlyDiscretionary) || 0;
    let avail = Math.max(0, inc - ess - sav);
    if (cap > 0 && cap < avail) avail = cap;
    return Math.round(avail / 30);
  }, [
    monthlyIncome,
    monthlyEssentials,
    monthlySavingsTarget,
    monthlyDiscretionary,
  ]);

  const handleSave = async () => {
    setError(null);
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
        behavior="padding"
        style={styles.screen}
      >
        {/* Top Bar */}
        <View
          style={[
            styles.header,
            { paddingTop: Math.max(insets.top + 12, 24) },
          ]}
        >
          <Text style={[typography.labelUppercase, styles.tileKicker]}>
            PROFILE & SETTINGS
          </Text>
          <Pressable style={styles.closeBtn} onPress={onClose}>
            <X size={18} strokeWidth={2} color={colors.onSurface} />
          </Pressable>
        </View>

        <ScrollView
          contentContainerStyle={styles.body}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {/* Ink Profile Identity Hero Card */}
          <View style={styles.heroCard}>
            <View style={styles.heroIdentityRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initials || "HW"}</Text>
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <Text
                  style={[typography.headlineMd, { color: colors.onInverse, fontSize: 20 }]}
                  numberOfLines={1}
                >
                  {displayName || "Your Account"}
                </Text>
                <View style={styles.toneBadge}>
                  <Text style={[typography.caption, { color: colors.primary }]}>
                    {tone === "playful_roast" ? "PLAYFUL ROAST" : "GENTLE COACH"}
                  </Text>
                </View>
              </View>
            </View>

            <View style={styles.heroDivider} />

            <View style={styles.heroMetricsRow}>
              <View style={styles.heroMetricCol}>
                <Text style={[typography.caption, styles.heroMuted]}>
                  DAILY TARGET
                </Text>
                <Text style={[typography.numeralSm, { color: colors.onInverse }]}>
                  {(me.health_baseline?.daily_calorie_target ?? 0).toLocaleString("en-US")}{" "}
                  <Text style={styles.heroUnit}>kcal</Text>
                </Text>
              </View>
              <View style={styles.heroVertLine} />
              <View style={styles.heroMetricCol}>
                <Text style={[typography.caption, styles.heroMuted]}>
                  SAFE SPEND
                </Text>
                <Text style={[typography.numeralSm, { color: colors.primary }]}>
                  {formatCurrency(
                    me.wealth_baseline?.daily_safe_spend_limit ?? 0,
                    currency,
                  )}
                  <Text style={styles.heroUnitLime}> / day</Text>
                </Text>
              </View>
            </View>
          </View>

          {/* 4-Pill Section Switcher */}
          <View style={styles.sectionTabs}>
            {SECTIONS.map((s) => (
              <Pressable
                key={s.key}
                onPress={() => setSection(s.key)}
                style={[
                  styles.sectionTabPill,
                  section === s.key && styles.sectionTabActive,
                ]}
              >
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color:
                        section === s.key
                          ? colors.onInverse
                          : colors.onSurfaceVariant,
                    },
                  ]}
                >
                  {s.label}
                </Text>
              </Pressable>
            ))}
          </View>

          {/* Section Content */}
          {section === "vibe" ? (
            <View style={styles.sectionStack}>
              <View style={styles.nameTile}>
                <Text style={[typography.caption, styles.tileKicker]}>
                  DISPLAY NAME
                </Text>
                <TextInput
                  value={displayName}
                  onChangeText={setDisplayName}
                  placeholder="Your name"
                  placeholderTextColor={colors.neutralSoft}
                  style={styles.nameInput}
                />
              </View>

              <Pressable
                onPress={() => setTone("gentle_coach")}
                style={[
                  styles.toneCard,
                  tone === "gentle_coach" && styles.toneCardActive,
                ]}
              >
                <View style={styles.toneHeader}>
                  <View
                    style={[
                      styles.toneIconBox,
                      tone === "gentle_coach" && styles.toneIconBoxLime,
                    ]}
                  >
                    <ShieldCheck size={18} strokeWidth={2} color={colors.onPrimary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        typography.cardTitle,
                        {
                          color:
                            tone === "gentle_coach"
                              ? colors.onInverse
                              : colors.onSurface,
                        },
                      ]}
                    >
                      Gentle Coach
                    </Text>
                    <Text
                      style={[
                        typography.caption,
                        {
                          color:
                            tone === "gentle_coach"
                              ? "rgba(244,242,236,0.58)"
                              : colors.onSurfaceVariant,
                        },
                      ]}
                    >
                      SUPPORTIVE & GROUNDED
                    </Text>
                  </View>
                  {tone === "gentle_coach" ? (
                    <View style={styles.checkCircle}>
                      <Check size={12} strokeWidth={3} color={colors.onPrimary} />
                    </View>
                  ) : null}
                </View>
              </Pressable>

              <Pressable
                onPress={() => setTone("playful_roast")}
                style={[
                  styles.toneCard,
                  tone === "playful_roast" && styles.toneCardActive,
                ]}
              >
                <View style={styles.toneHeader}>
                  <View
                    style={[
                      styles.toneIconBox,
                      tone === "playful_roast" && styles.toneIconBoxLime,
                    ]}
                  >
                    <Flame size={18} strokeWidth={2} color={colors.onPrimary} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        typography.cardTitle,
                        {
                          color:
                            tone === "playful_roast"
                              ? colors.onInverse
                              : colors.onSurface,
                        },
                      ]}
                    >
                      Playful Roast
                    </Text>
                    <Text
                      style={[
                        typography.caption,
                        {
                          color:
                            tone === "playful_roast"
                              ? "rgba(244,242,236,0.58)"
                              : colors.onSurfaceVariant,
                        },
                      ]}
                    >
                      WITTY & ACCOUNTABLE
                    </Text>
                  </View>
                  {tone === "playful_roast" ? (
                    <View style={styles.checkCircle}>
                      <Check size={12} strokeWidth={3} color={colors.onPrimary} />
                    </View>
                  ) : null}
                </View>
              </Pressable>

              <View style={styles.softGroup}>
                <View style={styles.groupHeader}>
                  <Clock size={14} strokeWidth={2} color={colors.onSurfaceVariant} />
                  <Text style={[typography.caption, styles.tileKicker]}>
                    QUIET HOURS & WRAP-UP (24H)
                  </Text>
                </View>
                <View style={styles.twoCol}>
                  <MetricTile
                    label="ACTIVE START"
                    value={activeStart}
                    onChangeText={setActiveStart}
                    placeholder="08:00"
                    keyboardType="default"
                  />
                  <MetricTile
                    label="ACTIVE END"
                    value={activeEnd}
                    onChangeText={setActiveEnd}
                    placeholder="22:00"
                    keyboardType="default"
                  />
                </View>
                <MetricTile
                  label="EOD SUMMARY TIME"
                  value={eodTime}
                  onChangeText={setEodTime}
                  placeholder="21:30"
                  keyboardType="default"
                />
              </View>
            </View>
          ) : null}

          {section === "health" ? (
            <View style={styles.sectionStack}>
              <View style={styles.twoCol}>
                <MetricTile
                  label="WEIGHT"
                  value={weightKg}
                  onChangeText={setWeightKg}
                  suffix="KG"
                />
                <MetricTile
                  label="TARGET"
                  value={targetWeightKg}
                  onChangeText={setTargetWeightKg}
                  suffix="KG"
                />
              </View>
              <View style={styles.twoCol}>
                <MetricTile
                  label="HEIGHT"
                  value={heightCm}
                  onChangeText={setHeightCm}
                  suffix="CM"
                />
                <MetricTile
                  label="AGE"
                  value={age}
                  onChangeText={setAge}
                  suffix="YRS"
                  keyboardType="number-pad"
                />
              </View>
              <View style={styles.softGroup}>
                <Text style={[typography.caption, styles.tileKicker]}>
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
                <View style={styles.hairline} />
                <Text style={[typography.caption, styles.tileKicker]}>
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
              <View style={styles.softGroup}>
                <Text style={[typography.caption, styles.tileKicker]}>
                  MEAL WINDOWS (24H)
                </Text>
                <View style={styles.threeCol}>
                  <MetricTile
                    label="BREAKFAST"
                    value={breakfastTime}
                    onChangeText={setBreakfastTime}
                    keyboardType="default"
                    compact
                  />
                  <MetricTile
                    label="LUNCH"
                    value={lunchTime}
                    onChangeText={setLunchTime}
                    keyboardType="default"
                    compact
                  />
                  <MetricTile
                    label="DINNER"
                    value={dinnerTime}
                    onChangeText={setDinnerTime}
                    keyboardType="default"
                    compact
                  />
                </View>
              </View>
            </View>
          ) : null}

          {section === "wealth" ? (
            <View style={styles.sectionStack}>
              <View style={styles.liveWealthBanner}>
                <Text style={[typography.caption, { color: colors.onPrimary }]}>
                  PREVIEW DAILY SAFE SPEND
                </Text>
                <Text style={[typography.numeralMd, { color: colors.onPrimary }]}>
                  {formatCurrency(liveDailySpend, currency)} / day
                </Text>
              </View>

              <View style={styles.softGroup}>
                <Text style={[typography.caption, styles.tileKicker]}>
                  CURRENCY
                </Text>
                <View style={styles.chipRow}>
                  {CURRENCIES.map((c) => (
                    <Chip
                      key={c}
                      label={c}
                      active={currency === c}
                      onPress={() => setCurrency(c)}
                    />
                  ))}
                </View>
              </View>

              <View style={styles.twoCol}>
                <MetricTile
                  label="INCOME / MO"
                  value={monthlyIncome}
                  onChangeText={setMonthlyIncome}
                  suffix={currency}
                />
                <MetricTile
                  label="ESSENTIALS"
                  value={monthlyEssentials}
                  onChangeText={setMonthlyEssentials}
                  suffix={currency}
                />
              </View>
              <View style={styles.twoCol}>
                <MetricTile
                  label="SAVINGS GOAL"
                  value={monthlySavingsTarget}
                  onChangeText={setMonthlySavingsTarget}
                  suffix={currency}
                />
                <MetricTile
                  label="DISCRETIONARY"
                  value={monthlyDiscretionary}
                  onChangeText={setMonthlyDiscretionary}
                  suffix={currency}
                />
              </View>
              <MetricTile
                label="CURRENT SAVINGS"
                value={currentSavings}
                onChangeText={setCurrentSavings}
                suffix={currency}
              />
            </View>
          ) : null}

          {section === "device" ? (
            <View style={styles.sectionStack}>
              <View style={styles.softGroup}>
                <View style={styles.groupHeader}>
                  <Bell size={16} strokeWidth={2} color={colors.onSurface} />
                  <Text style={[typography.headlineSm, { color: colors.onSurface }]}>
                    Notifications & Sensors
                  </Text>
                </View>
                <Text style={[typography.bodySm, styles.tileKicker]}>
                  Permission status: {notifStatus.toUpperCase()}
                </Text>
                <Button
                  label={
                    notifStatus === "granted"
                      ? "Refresh Push Token"
                      : "Enable Notifications"
                  }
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
                          err instanceof Error
                            ? err.message
                            : "Ensure APP_ENV=development on backend.",
                        );
                      }
                    }}
                  />
                ) : null}
              </View>

              <Button
                label="Sign Out"
                variant="danger"
                onPress={async () => {
                  onClose();
                  await signOut();
                }}
                icon={<LogOut size={16} strokeWidth={2} color={colors.accent} />}
              />
            </View>
          ) : null}

          {error ? (
            <View style={styles.errorBanner}>
              <Text style={[typography.bodySm, { color: colors.accent }]}>
                {error}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        {/* Sticky Footer Save Button (for editable sections) */}
        {section !== "device" ? (
          <View
            style={[
              styles.stickyFooter,
              { paddingBottom: Math.max(insets.bottom + 12, 20) },
            ]}
          >
            <Button
              label="Save & Recalculate"
              onPress={() => void handleSave()}
              loading={saving}
              style={{ flex: 1 }}
            />
          </View>
        ) : null}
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
    paddingBottom: spacing.md,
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
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  heroCard: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  heroIdentityRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: {
    fontFamily: fonts.displayBold,
    fontSize: 18,
    color: colors.onPrimary,
  },
  toneBadge: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(215,254,71,0.14)",
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  heroDivider: {
    height: 1,
    backgroundColor: "rgba(244,242,236,0.14)",
  },
  heroMetricsRow: {
    flexDirection: "row",
    alignItems: "center",
  },
  heroMetricCol: {
    flex: 1,
    gap: 3,
  },
  heroVertLine: {
    width: 1,
    height: 30,
    backgroundColor: "rgba(244,242,236,0.14)",
    marginHorizontal: spacing.lg,
  },
  heroMuted: {
    color: "rgba(244,242,236,0.52)",
  },
  heroUnit: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: "rgba(244,242,236,0.55)",
  },
  heroUnitLime: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    color: "rgba(215,254,71,0.7)",
  },
  sectionTabs: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    padding: 4,
    gap: 4,
  },
  sectionTabPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.full,
    alignItems: "center",
  },
  sectionTabActive: {
    backgroundColor: colors.surfaceInverse,
  },
  sectionStack: {
    gap: spacing.md,
  },
  nameTile: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 4,
  },
  nameInput: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 20,
    color: colors.onSurface,
    paddingVertical: 2,
  },
  toneCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  toneCardActive: {
    backgroundColor: colors.surfaceInverse,
  },
  toneHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  toneIconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  toneIconBoxLime: {
    backgroundColor: colors.primary,
  },
  checkCircle: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  softGroup: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.md,
  },
  groupHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  twoCol: {
    flexDirection: "row",
    gap: spacing.md,
  },
  threeCol: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  metricTile: {
    flex: 1,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 8,
  },
  metricTileCompact: {
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
  },
  tileKicker: {
    color: colors.onSurfaceVariant,
  },
  tileKickerCompact: {
    letterSpacing: 0.7,
    fontSize: 9,
  },
  tileInputRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  tileValueInput: {
    flex: 1,
    fontFamily: fonts.displayBold,
    fontSize: 19,
    color: colors.onSurface,
    fontVariant: ["tabular-nums"],
    paddingVertical: 0,
  },
  tileValueCompact: {
    fontSize: 17,
  },
  unitPill: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  hairline: {
    height: 1,
    backgroundColor: colors.border,
  },
  liveWealthBanner: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: spacing.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  errorBanner: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  stickyFooter: {
    flexDirection: "row",
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
