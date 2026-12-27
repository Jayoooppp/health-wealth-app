import React, { useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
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
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronRight,
  Clock,
  Flame,
  HeartPulse,
  ShieldCheck,
  Sparkles,
  Wallet,
  Zap,
} from "lucide-react-native";
import { Button } from "../components/Button";
import { Chip } from "../components/Chip";
import { useAuth } from "../context/AuthContext";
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
  NotificationTone,
  OnboardingPayload,
} from "../types/api";

const GENDERS: { value: Gender; label: string }[] = [
  { value: "male", label: "Male" },
  { value: "female", label: "Female" },
  { value: "other", label: "Other" },
];

const ACTIVITY_LEVELS: {
  value: ActivityLevel;
  label: string;
  mult: number;
}[] = [
  { value: "sedentary", label: "Sedentary", mult: 1.2 },
  { value: "lightly_active", label: "Light", mult: 1.375 },
  { value: "moderately_active", label: "Moderate", mult: 1.55 },
  { value: "very_active", label: "Very Active", mult: 1.725 },
];

const CURRENCIES = ["INR", "USD", "EUR", "GBP"];

const STEPS = [
  { num: 1 as const, label: "Health", icon: HeartPulse },
  { num: 2 as const, label: "Wealth", icon: Wallet },
  { num: 3 as const, label: "Vibe", icon: Sparkles },
];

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
            <Text style={[typography.caption, styles.unitText]}>{suffix}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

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

  // Live deterministic preview matching backend Mifflin-St Jeor & safe spend math
  const liveHealthPreview = useMemo(() => {
    const w = Number(weightKg) || 0;
    const h = Number(heightCm) || 0;
    const a = Number(age) || 0;
    const tw = Number(targetWeightKg) || 0;
    if (w <= 0 || h <= 0 || a < 10) return { bmr: 0, target: 0 };
    const adj = gender === "male" ? 5 : gender === "female" ? -161 : -78;
    const bmr = Math.round(10 * w + 6.25 * h - 5 * a + adj);
    const mult =
      ACTIVITY_LEVELS.find((x) => x.value === activityLevel)?.mult ?? 1.55;
    let target = bmr * mult;
    if (tw > 0 && tw < w - 0.5) target -= 400;
    else if (tw > w + 0.5) target += 300;
    return { bmr, target: Math.max(1200, Math.round(target)) };
  }, [weightKg, heightCm, age, gender, targetWeightKg, activityLevel]);

  const liveDailySpend = useMemo(() => {
    const inc = Number(monthlyIncome) || 0;
    const ess = Number(monthlyFixedEssentials) || 0;
    const sav = Number(monthlySavingsTarget) || 0;
    const cap = Number(monthlyDiscretionaryLimit) || 0;
    let avail = Math.max(0, inc - ess - sav);
    if (cap > 0 && cap < avail) avail = cap;
    return Math.round(avail / 30);
  }, [
    monthlyIncome,
    monthlyFixedEssentials,
    monthlySavingsTarget,
    monthlyDiscretionaryLimit,
  ]);

  const validateStep1 = (): boolean => {
    if (!displayName.trim()) {
      setError("Please enter your name so we know what to call you.");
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

  const jumpToStep = (target: 1 | 2 | 3) => {
    if (target === step) return;
    setError(null);
    if (target > 1 && !validateStep1()) return;
    if (target > 2 && !validateStep2()) return;
    setStep(target);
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
      behavior="padding"
      style={styles.screen}
    >
      {/* Top Fixed Brand + Breadcrumb Header */}
      <View
        style={[
          styles.topHeader,
          { paddingTop: Math.max(insets.top + 12, 28) },
        ]}
      >
        <View style={styles.brandRow}>
          <View style={styles.brandLeft}>
            <View style={styles.logoMark}>
              <Zap size={16} strokeWidth={2.3} color={colors.onPrimary} />
            </View>
            <Text style={[typography.labelUppercase, styles.brandTitle]}>
              SETUP · {step} OF 3
            </Text>
          </View>
          <Pressable
            onPress={signOut}
            style={styles.signOutPill}
            hitSlop={6}
          >
            <Text style={[typography.labelSm, { color: colors.onSurfaceVariant }]}>
              Sign out
            </Text>
          </Pressable>
        </View>

        {/* Interactive Breadcrumb Stepper */}
        <View style={styles.breadcrumbBar}>
          {STEPS.map((s, idx) => {
            const isActive = step === s.num;
            const isDone = step > s.num;
            return (
              <React.Fragment key={s.num}>
                <Pressable
                  onPress={() => jumpToStep(s.num)}
                  style={[
                    styles.crumbPill,
                    isActive && styles.crumbActive,
                    isDone && styles.crumbDone,
                  ]}
                >
                  <View
                    style={[
                      styles.crumbDot,
                      isActive && styles.crumbDotActive,
                      isDone && styles.crumbDotDone,
                    ]}
                  >
                    {isDone ? (
                      <Check size={10} strokeWidth={3} color={colors.onPrimary} />
                    ) : (
                      <Text
                        style={[
                          styles.crumbNum,
                          {
                            color: isActive
                              ? colors.onPrimary
                              : colors.onSurfaceVariant,
                          },
                        ]}
                      >
                        {s.num}
                      </Text>
                    )}
                  </View>
                  <Text
                    style={[
                      typography.labelSm,
                      {
                        color: isActive
                          ? colors.onInverse
                          : isDone
                          ? colors.onSurface
                          : colors.onSurfaceVariant,
                      },
                    ]}
                  >
                    {s.label}
                  </Text>
                </Pressable>
                {idx < STEPS.length - 1 ? (
                  <ChevronRight
                    size={14}
                    strokeWidth={2}
                    color={colors.neutralSoft}
                  />
                ) : null}
              </React.Fragment>
            );
          })}
        </View>
      </View>

      {/* Scrollable Body */}
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: 24 },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.heroIntro}>
          <Text style={[typography.displayMd, styles.heroTitle]}>
            {step === 1
              ? "Tune your\nhealth baseline"
              : step === 2
              ? "Set your\nmoney guardrails"
              : "Pick your vibe\n& daily rhythm"}
          </Text>
          <Text style={[typography.bodyMd, styles.heroSub]}>
            {step === 1
              ? "Used for exact Mifflin-St Jeor BMR and daily calorie targets."
              : step === 2
              ? "Powers your live safe spend limit and savings runway."
              : "Choose how projections talk to you and your quiet hours."}
          </Text>
        </View>

        {step === 1 ? (
          <View style={styles.sectionStack}>
            {/* Live Preview Hero Card */}
            <View style={styles.previewCard}>
              <View style={styles.previewCol}>
                <Text style={[typography.caption, styles.previewKicker]}>
                  EST. BMR
                </Text>
                <Text style={[typography.numeralMd, styles.previewValue]}>
                  {liveHealthPreview.bmr.toLocaleString("en-US")}{" "}
                  <Text style={styles.previewUnit}>kcal</Text>
                </Text>
              </View>
              <View style={styles.previewDivider} />
              <View style={styles.previewCol}>
                <Text style={[typography.caption, { color: colors.primary }]}>
                  DAILY TARGET
                </Text>
                <Text style={[typography.numeralMd, { color: colors.primary }]}>
                  {liveHealthPreview.target.toLocaleString("en-US")}{" "}
                  <Text style={styles.previewUnitLime}>kcal</Text>
                </Text>
              </View>
            </View>

            {/* Name Hero Input */}
            <View style={styles.nameCard}>
              <Text style={[typography.caption, styles.tileKicker]}>
                WHAT SHOULD WE CALL YOU?
              </Text>
              <TextInput
                value={displayName}
                onChangeText={setDisplayName}
                placeholder="Your first name"
                placeholderTextColor={colors.neutralSoft}
                style={styles.nameInput}
                autoCapitalize="words"
              />
            </View>

            {/* 2x2 Metric Tiles */}
            <View style={styles.twoCol}>
              <MetricTile
                label="CURRENT WEIGHT"
                value={weightKg}
                onChangeText={setWeightKg}
                suffix="KG"
              />
              <MetricTile
                label="TARGET WEIGHT"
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

            {/* Selection Pills */}
            <View style={styles.softGroup}>
              <View style={styles.chipSection}>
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
              </View>

              <View style={styles.hairline} />

              <View style={styles.chipSection}>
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
            </View>

            {/* Meal Windows */}
            <View style={styles.softGroup}>
              <View style={styles.groupHeader}>
                <Clock size={14} strokeWidth={2} color={colors.onSurfaceVariant} />
                <Text style={[typography.caption, styles.tileKicker]}>
                  MEAL WINDOWS (24H)
                </Text>
              </View>
              <View style={styles.threeCol}>
                <MetricTile
                  label="BREAKFAST"
                  value={breakfastTime}
                  onChangeText={setBreakfastTime}
                  placeholder="08:30"
                  keyboardType="default"
                  compact
                />
                <MetricTile
                  label="LUNCH"
                  value={lunchTime}
                  onChangeText={setLunchTime}
                  placeholder="13:00"
                  keyboardType="default"
                  compact
                />
                <MetricTile
                  label="DINNER"
                  value={dinnerTime}
                  onChangeText={setDinnerTime}
                  placeholder="20:00"
                  keyboardType="default"
                  compact
                />
              </View>
            </View>
          </View>
        ) : null}

        {step === 2 ? (
          <View style={styles.sectionStack}>
            {/* Live Preview Card */}
            <View style={styles.previewCard}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={[typography.caption, { color: colors.primary }]}>
                  LIVE DAILY SAFE SPEND LIMIT
                </Text>
                <Text style={[typography.displayMd, { color: colors.primary }]}>
                  {formatCurrency(liveDailySpend, currency)}
                  <Text style={styles.previewUnitLime}> / day</Text>
                </Text>
              </View>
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
                label="MONTHLY INCOME"
                value={monthlyIncome}
                onChangeText={setMonthlyIncome}
                suffix={currency}
              />
              <MetricTile
                label="FIXED ESSENTIALS"
                value={monthlyFixedEssentials}
                onChangeText={setMonthlyFixedEssentials}
                suffix={currency}
              />
            </View>

            <View style={styles.twoCol}>
              <MetricTile
                label="SAVINGS TARGET"
                value={monthlySavingsTarget}
                onChangeText={setMonthlySavingsTarget}
                suffix={currency}
              />
              <MetricTile
                label="DISCRETIONARY CAP"
                value={monthlyDiscretionaryLimit}
                onChangeText={setMonthlyDiscretionaryLimit}
                suffix={currency}
              />
            </View>

            <MetricTile
              label="CURRENT SAVINGS BALANCE"
              value={currentSavings}
              onChangeText={setCurrentSavings}
              suffix={currency}
            />
          </View>
        ) : null}

        {step === 3 ? (
          <View style={styles.sectionStack}>
            {/* Personality Comparison Cards */}
            <Pressable
              onPress={() => setNotificationTone("gentle_coach")}
              style={[
                styles.toneCard,
                notificationTone === "gentle_coach" && styles.toneCardActive,
              ]}
            >
              <View style={styles.toneHeader}>
                <View
                  style={[
                    styles.toneIconBox,
                    notificationTone === "gentle_coach" && styles.toneIconBoxLime,
                  ]}
                >
                  <ShieldCheck
                    size={18}
                    strokeWidth={2}
                    color={colors.onPrimary}
                  />
                </View>
                <View style={{ flex: 1 }}>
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
                      typography.caption,
                      {
                        color:
                          notificationTone === "gentle_coach"
                            ? "rgba(244,242,236,0.58)"
                            : colors.onSurfaceVariant,
                      },
                    ]}
                  >
                    ENCOURAGING & CALM
                  </Text>
                </View>
                {notificationTone === "gentle_coach" ? (
                  <View style={styles.checkCircle}>
                    <Check size={12} strokeWidth={3} color={colors.onPrimary} />
                  </View>
                ) : null}
              </View>
              <Text
                style={[
                  typography.bodySm,
                  {
                    color:
                      notificationTone === "gentle_coach"
                        ? "rgba(244,242,236,0.8)"
                        : colors.onSurfaceVariant,
                    fontStyle: "italic",
                  },
                ]}
              >
                &ldquo;A bit above today&rsquo;s target. A lighter evening and a
                short walk will balance the week nicely.&rdquo;
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setNotificationTone("playful_roast")}
              style={[
                styles.toneCard,
                notificationTone === "playful_roast" && styles.toneCardActive,
              ]}
            >
              <View style={styles.toneHeader}>
                <View
                  style={[
                    styles.toneIconBox,
                    notificationTone === "playful_roast" && styles.toneIconBoxLime,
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
                      typography.caption,
                      {
                        color:
                          notificationTone === "playful_roast"
                            ? "rgba(244,242,236,0.58)"
                            : colors.onSurfaceVariant,
                      },
                    ]}
                  >
                    CHEEKY & WITTY
                  </Text>
                </View>
                {notificationTone === "playful_roast" ? (
                  <View style={styles.checkCircle}>
                    <Check size={12} strokeWidth={3} color={colors.onPrimary} />
                  </View>
                ) : null}
              </View>
              <Text
                style={[
                  typography.bodySm,
                  {
                    color:
                      notificationTone === "playful_roast"
                        ? "rgba(244,242,236,0.8)"
                        : colors.onSurfaceVariant,
                    fontStyle: "italic",
                  },
                ]}
              >
                &ldquo;The kitchen filed a complaint. Time for a brisk reset
                before midnight snacks become a hobby.&rdquo;
              </Text>
            </Pressable>

            <View style={styles.softGroup}>
              <View style={styles.groupHeader}>
                <Clock size={14} strokeWidth={2} color={colors.onSurfaceVariant} />
                <Text style={[typography.caption, styles.tileKicker]}>
                  ACTIVE & SUMMARY HOURS (24H)
                </Text>
              </View>
              <View style={styles.twoCol}>
                <MetricTile
                  label="ACTIVE START"
                  value={activeHoursStart}
                  onChangeText={setActiveHoursStart}
                  placeholder="08:00"
                  keyboardType="default"
                />
                <MetricTile
                  label="ACTIVE END"
                  value={activeHoursEnd}
                  onChangeText={setActiveHoursEnd}
                  placeholder="22:00"
                  keyboardType="default"
                />
              </View>
              <MetricTile
                label="NIGHTLY WRAP-UP TIME"
                value={eodSummaryTime}
                onChangeText={setEodSummaryTime}
                placeholder="21:30"
                keyboardType="default"
              />
            </View>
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

      {/* Sticky Bottom Action Bar */}
      <View
        style={[
          styles.stickyFooter,
          { paddingBottom: Math.max(insets.bottom + 12, 20) },
        ]}
      >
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
            style={{ flex: 0.42 }}
          />
        ) : null}

        {step < 3 ? (
          <Button
            label={`Next: ${STEPS[step].label}`}
            onPress={handleNext}
            icon={
              <ArrowRight size={16} strokeWidth={2} color={colors.onInverse} />
            }
            style={{ flex: 1 }}
          />
        ) : (
          <Button
            label="Launch My Dashboard"
            onPress={() => void handleSubmit()}
            loading={submitting}
            icon={<Sparkles size={16} strokeWidth={2} color={colors.onInverse} />}
            style={{ flex: 1 }}
          />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  topHeader: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.lg,
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  brandLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  logoMark: {
    width: 30,
    height: 30,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  brandTitle: {
    color: colors.onSurface,
  },
  signOutPill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
  },
  breadcrumbBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 4,
  },
  crumbPill: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
  },
  crumbActive: {
    backgroundColor: colors.surfaceInverse,
  },
  crumbDone: {
    backgroundColor: colors.surfaceRaised,
  },
  crumbDot: {
    width: 18,
    height: 18,
    borderRadius: radius.full,
    backgroundColor: colors.borderStrong,
    alignItems: "center",
    justifyContent: "center",
  },
  crumbDotActive: {
    backgroundColor: colors.primary,
  },
  crumbDotDone: {
    backgroundColor: colors.primary,
  },
  crumbNum: {
    fontFamily: fonts.displayBold,
    fontSize: 10,
  },
  scrollContent: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.xl,
    gap: spacing.lg,
  },
  heroIntro: {
    gap: 6,
  },
  heroTitle: {
    color: colors.onSurface,
    lineHeight: 37,
  },
  heroSub: {
    color: colors.onSurfaceVariant,
  },
  sectionStack: {
    gap: spacing.md,
  },
  previewCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  previewCol: {
    flex: 1,
    gap: 4,
  },
  previewDivider: {
    width: 1,
    height: 36,
    backgroundColor: "rgba(244,242,236,0.16)",
  },
  previewKicker: {
    color: "rgba(244,242,236,0.58)",
  },
  previewValue: {
    color: colors.onInverse,
  },
  previewUnit: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: "rgba(244,242,236,0.55)",
  },
  previewUnitLime: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    color: "rgba(215,254,71,0.7)",
  },
  nameCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 6,
  },
  nameInput: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 22,
    color: colors.onSurface,
    paddingVertical: 2,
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
    fontSize: 20,
    color: colors.onSurface,
    fontVariant: ["tabular-nums"],
    paddingVertical: 0,
  },
  tileValueCompact: {
    fontSize: 18,
  },
  unitPill: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  unitText: {
    color: colors.onSurfaceVariant,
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
  chipSection: {
    gap: spacing.sm,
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
  toneCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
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
    width: 40,
    height: 40,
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
  errorBanner: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
  },
  stickyFooter: {
    flexDirection: "row",
    gap: spacing.md,
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.surface,
  },
});
