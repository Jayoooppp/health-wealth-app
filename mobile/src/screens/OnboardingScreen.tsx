import React, { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, ArrowRight, Flame, ShieldCheck, Sparkles } from "lucide-react-native";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { Input } from "../components/Input";
import { useAuth } from "../context/AuthContext";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type {
  ActivityLevel,
  Gender,
  NotificationTone,
  OnboardingPayload,
} from "../types/api";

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

const CURRENCIES = ["INR", "USD", "EUR", "GBP"];

export function OnboardingScreen() {
  const insets = useSafeAreaInsets();
  const { submitOnboarding, signOut } = useAuth();

  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Health Baseline
  const [displayName, setDisplayName] = useState("");
  const [weightKg, setWeightKg] = useState("70");
  const [heightCm, setHeightCm] = useState("172");
  const [age, setAge] = useState("26");
  const [gender, setGender] = useState<Gender>("male");
  const [targetWeightKg, setTargetWeightKg] = useState("66");
  const [activityLevel, setActivityLevel] =
    useState<ActivityLevel>("moderately_active");
  const [breakfastTime, setBreakfastTime] = useState("08:30");
  const [lunchTime, setLunchTime] = useState("13:00");
  const [dinnerTime, setDinnerTime] = useState("20:00");

  // Step 2: Wealth Baseline
  const [currency, setCurrency] = useState("INR");
  const [monthlyIncome, setMonthlyIncome] = useState("85000");
  const [monthlyFixedEssentials, setMonthlyFixedEssentials] = useState("30000");
  const [monthlySavingsTarget, setMonthlySavingsTarget] = useState("25000");
  const [monthlyDiscretionaryLimit, setMonthlyDiscretionaryLimit] =
    useState("20000");
  const [currentSavings, setCurrentSavings] = useState("150000");

  // Step 3: Vibe & Schedule
  const [notificationTone, setNotificationTone] =
    useState<NotificationTone>("gentle_coach");
  const [activeHoursStart, setActiveHoursStart] = useState("08:00");
  const [activeHoursEnd, setActiveHoursEnd] = useState("22:00");
  const [eodSummaryTime, setEodSummaryTime] = useState("21:30");

  const validateStep1 = (): boolean => {
    if (!displayName.trim()) {
      setError("Please enter your display name.");
      return false;
    }
    const w = Number(weightKg);
    const h = Number(heightCm);
    const a = Number(age);
    const tw = Number(targetWeightKg);
    if (!w || w <= 0 || !h || h <= 0 || !tw || tw <= 0) {
      setError("Weight, height, and target weight must be positive numbers.");
      return false;
    }
    if (!Number.isInteger(a) || a < 10 || a > 120) {
      setError("Age must be a whole number between 10 and 120.");
      return false;
    }
    return true;
  };

  const validateStep2 = (): boolean => {
    const nums = [
      Number(monthlyIncome),
      Number(monthlyFixedEssentials),
      Number(monthlySavingsTarget),
      Number(monthlyDiscretionaryLimit),
      Number(currentSavings),
    ];
    if (nums.some((n) => Number.isNaN(n) || n < 0)) {
      setError("All wealth figures must be zero or positive numbers.");
      return false;
    }
    return true;
  };

  const handleNext = () => {
    setError(null);
    if (step === 1 && !validateStep1()) return;
    if (step === 2 && !validateStep2()) return;
    setStep((s) => (s < 3 ? ((s + 1) as 1 | 2 | 3) : s));
  };

  const handleSubmit = async () => {
    setError(null);
    if (!validateStep1() || !validateStep2()) return;

    const payload: OnboardingPayload = {
      display_name: displayName.trim(),
      notification_tone: notificationTone,
      active_hours_start: activeHoursStart.trim() || "08:00",
      active_hours_end: activeHoursEnd.trim() || "22:00",
      eod_summary_time: eodSummaryTime.trim() || "21:30",
      timezone:
        Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kolkata",

      weight_kg: Number(weightKg),
      height_cm: Number(heightCm),
      age: Number(age),
      gender,
      target_weight_kg: Number(targetWeightKg),
      activity_level: activityLevel,
      breakfast_time: breakfastTime.trim() || "08:30",
      lunch_time: lunchTime.trim() || "13:00",
      dinner_time: dinnerTime.trim() || "20:00",

      currency,
      monthly_income: Number(monthlyIncome),
      monthly_fixed_essentials: Number(monthlyFixedEssentials),
      monthly_savings_target: Number(monthlySavingsTarget),
      monthly_discretionary_limit: Number(monthlyDiscretionaryLimit),
      current_savings: Number(currentSavings),
    };

    setSubmitting(true);
    try {
      await submitOnboarding(payload);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not save onboarding data.",
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      style={styles.flex}
    >
      <ScrollView
        contentContainerStyle={[
          styles.container,
          {
            paddingTop: Math.max(insets.top + 20, 40),
            paddingBottom: Math.max(insets.bottom + 28, 36),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Top bar */}
        <View style={styles.topRow}>
          <Text style={[typography.labelUppercase, styles.stepKicker]}>
            STEP {step} OF 3
          </Text>
          <Pressable onPress={signOut}>
            <Text style={[typography.labelSm, { color: colors.onSurfaceVariant }]}>
              Sign out
            </Text>
          </Pressable>
        </View>

        {/* Progress Track */}
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${(step / 3) * 100}%` },
            ]}
          />
        </View>

        <View style={styles.headerBlock}>
          <Text style={[typography.displayMd, { color: colors.onSurface }]}>
            {step === 1
              ? "Health baseline"
              : step === 2
              ? "Wealth baseline"
              : "App vibe & schedule"}
          </Text>
          <Text style={[typography.bodyMd, { color: colors.onSurfaceVariant }]}>
            {step === 1
              ? "We calculate your BMR and daily calorie target deterministically on our Go server."
              : step === 2
              ? "Set your monthly numbers so we can compute your exact daily safe spend limit."
              : "Choose how nudges sound and when we should keep quiet."}
          </Text>
        </View>

        {/* Step Content */}
        <View style={styles.card}>
          {step === 1 ? (
            <>
              <Input
                label="DISPLAY NAME"
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="e.g. Jay"
              />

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
                  label="TARGET WEIGHT"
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
                <Text style={[typography.labelUppercase, styles.chipLabel]}>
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
                <Text style={[typography.labelUppercase, styles.chipLabel]}>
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

              <View style={styles.divider} />

              <View style={styles.threeCol}>
                <Input
                  label="BREAKFAST"
                  value={breakfastTime}
                  onChangeText={setBreakfastTime}
                  placeholder="08:30"
                  containerStyle={styles.flex}
                />
                <Input
                  label="LUNCH"
                  value={lunchTime}
                  onChangeText={setLunchTime}
                  placeholder="13:00"
                  containerStyle={styles.flex}
                />
                <Input
                  label="DINNER"
                  value={dinnerTime}
                  onChangeText={setDinnerTime}
                  placeholder="20:00"
                  containerStyle={styles.flex}
                />
              </View>
            </>
          ) : null}

          {step === 2 ? (
            <>
              <View style={styles.chipSection}>
                <Text style={[typography.labelUppercase, styles.chipLabel]}>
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

              <Input
                label="MONTHLY INCOME"
                value={monthlyIncome}
                onChangeText={setMonthlyIncome}
                keyboardType="decimal-pad"
                suffix={currency}
              />
              <Input
                label="FIXED MONTHLY ESSENTIALS"
                value={monthlyFixedEssentials}
                onChangeText={setMonthlyFixedEssentials}
                keyboardType="decimal-pad"
                suffix={currency}
              />
              <Input
                label="MONTHLY SAVINGS / INVEST TARGET"
                value={monthlySavingsTarget}
                onChangeText={setMonthlySavingsTarget}
                keyboardType="decimal-pad"
                suffix={currency}
              />
              <Input
                label="MONTHLY DISCRETIONARY LIMIT"
                value={monthlyDiscretionaryLimit}
                onChangeText={setMonthlyDiscretionaryLimit}
                keyboardType="decimal-pad"
                suffix={currency}
              />
              <Input
                label="CURRENT SAVINGS"
                value={currentSavings}
                onChangeText={setCurrentSavings}
                keyboardType="decimal-pad"
                suffix={currency}
              />
            </>
          ) : null}

          {step === 3 ? (
            <>
              <View style={styles.chipSection}>
                <Text style={[typography.labelUppercase, styles.chipLabel]}>
                  NOTIFICATION TONE
                </Text>
                <View style={styles.toneList}>
                  <Pressable
                    onPress={() => setNotificationTone("gentle_coach")}
                    style={[
                      styles.toneCard,
                      notificationTone === "gentle_coach" &&
                        styles.toneCardActive,
                    ]}
                  >
                    <ShieldCheck
                      size={20}
                      strokeWidth={2}
                      color={
                        notificationTone === "gentle_coach"
                          ? colors.primary
                          : colors.onSurface
                      }
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[
                          typography.cardTitle,
                          {
                            color:
                              notificationTone === "gentle_coach"
                                ? colors.onInverse
                                : colors.onSurface,
                          },
                        ]}
                      >
                        Gentle Coach
                      </Text>
                      <Text
                        style={[
                          typography.bodySm,
                          {
                            color:
                              notificationTone === "gentle_coach"
                                ? "rgba(244,242,236,0.72)"
                                : colors.onSurfaceVariant,
                          },
                        ]}
                      >
                        Calm, encouraging nudges focused on steady progress.
                      </Text>
                    </View>
                  </Pressable>

                  <Pressable
                    onPress={() => setNotificationTone("playful_roast")}
                    style={[
                      styles.toneCard,
                      notificationTone === "playful_roast" &&
                        styles.toneCardActive,
                    ]}
                  >
                    <Flame
                      size={20}
                      strokeWidth={2}
                      color={
                        notificationTone === "playful_roast"
                          ? colors.primary
                          : colors.onSurface
                      }
                    />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text
                        style={[
                          typography.cardTitle,
                          {
                            color:
                              notificationTone === "playful_roast"
                                ? colors.onInverse
                                : colors.onSurface,
                          },
                        ]}
                      >
                        Playful Roast
                      </Text>
                      <Text
                        style={[
                          typography.bodySm,
                          {
                            color:
                              notificationTone === "playful_roast"
                                ? "rgba(244,242,236,0.72)"
                                : colors.onSurfaceVariant,
                          },
                        ]}
                      >
                        Tongue-in-cheek reality checks when habits drift.
                      </Text>
                    </View>
                  </Pressable>
                </View>
              </View>

              <View style={styles.divider} />

              <View style={styles.twoCol}>
                <Input
                  label="ACTIVE START"
                  value={activeHoursStart}
                  onChangeText={setActiveHoursStart}
                  placeholder="08:00"
                  containerStyle={styles.flex}
                />
                <Input
                  label="ACTIVE END"
                  value={activeHoursEnd}
                  onChangeText={setActiveHoursEnd}
                  placeholder="22:00"
                  containerStyle={styles.flex}
                />
              </View>

              <Input
                label="END-OF-DAY SUMMARY TIME"
                value={eodSummaryTime}
                onChangeText={setEodSummaryTime}
                placeholder="21:30"
              />
            </>
          ) : null}

          {error ? (
            <Text style={[typography.bodySm, { color: colors.accent }]}>
              {error}
            </Text>
          ) : null}
        </View>

        {/* Actions */}
        <View style={styles.actions}>
          {step > 1 ? (
            <Button
              label="Back"
              variant="secondary"
              onPress={() => {
                setError(null);
                setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3) : s));
              }}
              icon={
                <ArrowLeft size={16} strokeWidth={2} color={colors.onSurface} />
              }
              style={{ flex: 0.45 }}
            />
          ) : null}

          {step < 3 ? (
            <Button
              label="Continue"
              onPress={handleNext}
              icon={
                <ArrowRight size={16} strokeWidth={2} color={colors.onInverse} />
              }
              style={{ flex: 1 }}
            />
          ) : (
            <Button
              label="Calculate My Targets"
              onPress={handleSubmit}
              loading={submitting}
              icon={
                <Sparkles size={16} strokeWidth={2} color={colors.onInverse} />
              }
              style={{ flex: 1 }}
            />
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  container: {
    paddingHorizontal: spacing.gutter,
    gap: spacing.xl,
  },
  topRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  stepKicker: {
    color: colors.onSurfaceVariant,
  },
  progressTrack: {
    height: 6,
    borderRadius: radius.full,
    backgroundColor: colors.borderStrong,
    overflow: "hidden",
  },
  progressFill: {
    height: "100%",
    borderRadius: radius.full,
    backgroundColor: colors.surfaceInverse,
  },
  headerBlock: {
    gap: 6,
  },
  card: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  twoCol: {
    flexDirection: "row",
    gap: spacing.md,
  },
  threeCol: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  chipSection: {
    gap: spacing.sm,
  },
  chipLabel: {
    color: colors.onSurfaceVariant,
    paddingLeft: 4,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
  },
  toneList: {
    gap: spacing.md,
  },
  toneCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  toneCardActive: {
    backgroundColor: colors.surfaceInverse,
  },
  actions: {
    flexDirection: "row",
    gap: spacing.md,
  },
});
