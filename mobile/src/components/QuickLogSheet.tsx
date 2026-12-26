import React, { useState } from "react";
import {
  ActivityIndicator,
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
import * as ImagePicker from "expo-image-picker";
import * as ImageManipulator from "expo-image-manipulator";
import {
  Camera,
  Image as ImageIcon,
  Sparkles,
  X,
} from "lucide-react-native";
import { api, type FileAttachment } from "../api/client";
import { colors, radius, spacing, typography } from "../theme/tokens";
import type {
  ExpenseCategory,
  ExpenseType,
  MealType,
  ParsedLogDraft,
} from "../types/api";
import { Button } from "./Button";
import { Chip } from "./Chip";
import { Input } from "./Input";

type SheetTab = "smart" | "meal" | "expense";

interface QuickLogSheetProps {
  visible: boolean;
  defaultCurrency: string;
  onClose: () => void;
  onParsedDraft: (params: {
    draft: ParsedLogDraft;
    inputMethod: string;
    localPhoto?: FileAttachment;
  }) => void;
  onManualSaved: (message: string) => void;
}

const MEAL_TYPES: { value: MealType; label: string }[] = [
  { value: "breakfast", label: "Breakfast" },
  { value: "lunch", label: "Lunch" },
  { value: "dinner", label: "Dinner" },
  { value: "snack", label: "Snack" },
];

const EXPENSE_TYPES: { value: ExpenseType; label: string }[] = [
  { value: "essential", label: "Essential" },
  { value: "not_necessary", label: "Not Necessary" },
  { value: "investment", label: "Investment" },
];

const CATEGORIES: ExpenseCategory[] = [
  "food",
  "groceries",
  "travel",
  "bills",
  "shopping",
  "entertainment",
  "health",
  "investment",
  "other",
];

function inferDefaultMealType(): MealType {
  const h = new Date().getHours();
  if (h >= 5 && h < 11) return "breakfast";
  if (h >= 11 && h < 16) return "lunch";
  if (h >= 18 && h < 23) return "dinner";
  return "snack";
}

export function QuickLogSheet({
  visible,
  defaultCurrency,
  onClose,
  onParsedDraft,
  onManualSaved,
}: QuickLogSheetProps) {
  const [tab, setTab] = useState<SheetTab>("smart");
  const [smartText, setSmartText] = useState("");
  const [busy, setBusy] = useState(false);
  const [busyLabel, setBusyLabel] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Manual meal state
  const [mealType, setMealType] = useState<MealType>(inferDefaultMealType());
  const [mealName, setMealName] = useState("");
  const [mealCalories, setMealCalories] = useState("");

  // Manual expense state
  const [expTitle, setExpTitle] = useState("");
  const [expAmount, setExpAmount] = useState("");
  const [expType, setExpType] = useState<ExpenseType>("not_necessary");
  const [expCategory, setExpCategory] = useState<ExpenseCategory>("food");

  const resetAndClose = () => {
    setError(null);
    setBusy(false);
    setBusyLabel("");
    onClose();
  };

  const compressMealPhoto = async (uri: string): Promise<FileAttachment> => {
    const manipulated = await ImageManipulator.manipulateAsync(
      uri,
      [{ resize: { width: 1080 } }],
      {
        compress: 0.7,
        format: ImageManipulator.SaveFormat.JPEG,
        base64: true,
      },
    );
    return {
      uri: manipulated.uri,
      name: `meal-${Date.now()}.jpg`,
      type: "image/jpeg",
      base64: manipulated.base64,
    };
  };

  const handlePhotoPick = async (source: "camera" | "gallery") => {
    setError(null);
    try {
      const perm =
        source === "camera"
          ? await ImagePicker.requestCameraPermissionsAsync()
          : await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!perm.granted) {
        Alert.alert(
          source === "camera" ? "Camera Permission Needed" : "Photos Permission Needed",
          "Enable access in Settings to log meal photos.",
          [
            { text: "Cancel", style: "cancel" },
            { text: "Open Settings", onPress: () => void Linking.openSettings() },
          ],
        );
        return;
      }

      const result =
        source === "camera"
          ? await ImagePicker.launchCameraAsync({
              mediaTypes: ["images"],
              quality: 0.9,
              allowsEditing: false,
            })
          : await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ["images"],
              quality: 0.9,
              allowsEditing: false,
            });

      if (result.canceled || !result.assets?.[0]?.uri) return;

      setBusy(true);
      setBusyLabel("Compressing & analyzing photo...");
      const compressed = await compressMealPhoto(result.assets[0].uri);
      const draft = await api.parseLog({
        inputType: "photo",
        text: smartText.trim() || undefined,
        file: compressed,
      });

      setSmartText("");
      onClose();
      onParsedDraft({ draft, inputMethod: "photo", localPhoto: compressed });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not analyze photo.");
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  };

  const handleSmartParse = async () => {
    setError(null);
    if (!smartText.trim()) {
      setError("Type a meal or expense first (e.g. \"2 dosas & coffee 280\").");
      return;
    }
    setBusy(true);
    setBusyLabel("Parsing with Gemini...");
    try {
      const draft = await api.parseLog({
        inputType: "text",
        text: smartText.trim(),
      });
      setSmartText("");
      onClose();
      onParsedDraft({ draft, inputMethod: "text" });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not parse text.");
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  };

  const handleManualMealSave = async () => {
    setError(null);
    const name = mealName.trim();
    const kcal = Math.round(Number(mealCalories));
    if (!name || Number.isNaN(kcal) || kcal <= 0) {
      setError("Enter a meal name and positive calorie count.");
      return;
    }

    setBusy(true);
    setBusyLabel("Saving meal...");
    try {
      await api.confirmLog({
        input_method: "manual",
        meal: {
          meal_type: mealType,
          items: [{ name, quantity: "1 serving", estimated_calories: kcal }],
          total_calories: kcal,
          confidence: 1,
        },
      });
      setMealName("");
      setMealCalories("");
      onClose();
      onManualSaved("Meal logged.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save meal.");
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  };

  const handleManualExpenseSave = async () => {
    setError(null);
    const title = expTitle.trim();
    const amount = Number(expAmount);
    if (!title || Number.isNaN(amount) || amount <= 0) {
      setError("Enter a title and positive amount.");
      return;
    }

    setBusy(true);
    setBusyLabel("Saving expense...");
    try {
      await api.confirmLog({
        input_method: "manual",
        expenses: [
          {
            title,
            amount,
            currency: defaultCurrency,
            expense_type: expType,
            category: expCategory,
            is_linked_to_meal: false,
            confidence: 1,
          },
        ],
      });
      setExpTitle("");
      setExpAmount("");
      onClose();
      onManualSaved("Expense logged.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save expense.");
    } finally {
      setBusy(false);
      setBusyLabel("");
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={resetAndClose}
    >
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.backdrop}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={resetAndClose} />
        <View style={styles.sheet}>
          <View style={styles.handle} />

          <View style={styles.header}>
            <View>
              <Text style={[typography.labelUppercase, styles.kicker]}>
                QUICK LOG
              </Text>
              <Text style={[typography.headlineMd, { color: colors.onSurface }]}>
                Log meal or spend
              </Text>
            </View>
            <Pressable style={styles.closeBtn} onPress={resetAndClose}>
              <X size={18} strokeWidth={2} color={colors.onSurface} />
            </Pressable>
          </View>

          {/* Mode tabs: Smart AI | Manual Meal | Manual Expense */}
          <View style={styles.tabsRow}>
            {(
              [
                { key: "smart", label: "Smart AI" },
                { key: "meal", label: "Manual Meal" },
                { key: "expense", label: "Manual Spend" },
              ] as const
            ).map((item) => (
              <Pressable
                key={item.key}
                onPress={() => {
                  setTab(item.key);
                  setError(null);
                }}
                style={[styles.tabPill, tab === item.key && styles.tabPillActive]}
              >
                <Text
                  style={[
                    typography.labelSm,
                    {
                      color:
                        tab === item.key
                          ? colors.onInverse
                          : colors.onSurfaceVariant,
                    },
                  ]}
                >
                  {item.label}
                </Text>
              </Pressable>
            ))}
          </View>

          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {tab === "smart" ? (
              <>
                <Input
                  label="ONE-LINE SMART INPUT"
                  value={smartText}
                  onChangeText={setSmartText}
                  placeholder="e.g. 2 dosas 280, 30 min run, 5k SIP, or salary 80k"
                  returnKeyType="send"
                  onSubmitEditing={() => void handleSmartParse()}
                  editable={!busy}
                />

                <Button
                  label="Parse with AI"
                  onPress={() => void handleSmartParse()}
                  loading={busy && busyLabel.includes("Gemini")}
                  disabled={busy}
                  icon={
                    <Sparkles size={16} strokeWidth={2} color={colors.onInverse} />
                  }
                />

                <View style={styles.dividerRow}>
                  <View style={styles.dividerLine} />
                  <Text style={[typography.caption, styles.kicker]}>
                    OR SNAP MEAL PHOTO
                  </Text>
                  <View style={styles.dividerLine} />
                </View>

                <View style={styles.photoActions}>
                  <Pressable
                    onPress={() => void handlePhotoPick("camera")}
                    disabled={busy}
                    style={({ pressed }) => [
                      styles.photoCard,
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <View style={styles.photoIcon}>
                      <Camera size={18} strokeWidth={2} color={colors.onPrimary} />
                    </View>
                    <Text style={[typography.labelMd, { color: colors.onSurface }]}>
                      Take Photo
                    </Text>
                    <Text style={[typography.caption, styles.kicker]}>
                      AUTO-COMPRESSED
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => void handlePhotoPick("gallery")}
                    disabled={busy}
                    style={({ pressed }) => [
                      styles.photoCard,
                      pressed && { opacity: 0.8 },
                    ]}
                  >
                    <View style={[styles.photoIcon, { backgroundColor: colors.surfaceInverse }]}>
                      <ImageIcon size={18} strokeWidth={2} color={colors.onInverse} />
                    </View>
                    <Text style={[typography.labelMd, { color: colors.onSurface }]}>
                      From Gallery
                    </Text>
                    <Text style={[typography.caption, styles.kicker]}>
                      MAX 1080PX JPEG
                    </Text>
                  </Pressable>
                </View>

                <Text style={[typography.bodySm, styles.tip]}>
                  Hold the floating + button anytime to log meals, expenses,
                  workouts, investments, or income by voice.
                </Text>
              </>
            ) : null}

            {tab === "meal" ? (
              <>
                <View style={styles.chipSection}>
                  <Text style={[typography.labelUppercase, styles.kicker]}>
                    MEAL TYPE
                  </Text>
                  <View style={styles.chipRow}>
                    {MEAL_TYPES.map((m) => (
                      <Chip
                        key={m.value}
                        label={m.label}
                        active={mealType === m.value}
                        onPress={() => setMealType(m.value)}
                      />
                    ))}
                  </View>
                </View>

                <Input
                  label="MEAL NAME"
                  value={mealName}
                  onChangeText={setMealName}
                  placeholder="e.g. Paneer Roll"
                />
                <Input
                  label="ESTIMATED CALORIES"
                  value={mealCalories}
                  onChangeText={setMealCalories}
                  keyboardType="number-pad"
                  placeholder="e.g. 420"
                  suffix="kcal"
                />
                <Button
                  label="Save Meal"
                  onPress={() => void handleManualMealSave()}
                  loading={busy}
                />
              </>
            ) : null}

            {tab === "expense" ? (
              <>
                <Input
                  label="TITLE"
                  value={expTitle}
                  onChangeText={setExpTitle}
                  placeholder="e.g. Metro card top-up"
                />
                <Input
                  label="AMOUNT"
                  value={expAmount}
                  onChangeText={setExpAmount}
                  keyboardType="decimal-pad"
                  placeholder="e.g. 250"
                  suffix={defaultCurrency}
                />

                <View style={styles.chipSection}>
                  <Text style={[typography.labelUppercase, styles.kicker]}>
                    TYPE
                  </Text>
                  <View style={styles.chipRow}>
                    {EXPENSE_TYPES.map((t) => (
                      <Chip
                        key={t.value}
                        label={t.label}
                        active={expType === t.value}
                        onPress={() => setExpType(t.value)}
                      />
                    ))}
                  </View>
                </View>

                <View style={styles.chipSection}>
                  <Text style={[typography.labelUppercase, styles.kicker]}>
                    CATEGORY
                  </Text>
                  <View style={styles.chipRow}>
                    {CATEGORIES.map((c) => (
                      <Chip
                        key={c}
                        label={c.charAt(0).toUpperCase() + c.slice(1)}
                        active={expCategory === c}
                        onPress={() => setExpCategory(c)}
                      />
                    ))}
                  </View>
                </View>

                <Button
                  label="Save Expense"
                  onPress={() => void handleManualExpenseSave()}
                  loading={busy}
                />
              </>
            ) : null}

            {busy && busyLabel ? (
              <View style={styles.busyRow}>
                <ActivityIndicator size="small" color={colors.onSurface} />
                <Text style={[typography.bodySm, { color: colors.onSurfaceVariant }]}>
                  {busyLabel}
                </Text>
              </View>
            ) : null}

            {error ? (
              <Text style={[typography.bodySm, { color: colors.accent }]}>
                {error}
              </Text>
            ) : null}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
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
    maxHeight: "86%",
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
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  tabsRow: {
    flexDirection: "row",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    padding: 4,
    gap: 4,
  },
  tabPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.full,
    alignItems: "center",
  },
  tabPillActive: {
    backgroundColor: colors.surfaceInverse,
  },
  scroll: {
    flexGrow: 0,
  },
  scrollContent: {
    gap: spacing.lg,
    paddingBottom: spacing.sm,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  photoActions: {
    flexDirection: "row",
    gap: spacing.md,
  },
  photoCard: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 6,
    alignItems: "flex-start",
  },
  photoIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 4,
  },
  chipSection: {
    gap: spacing.sm,
  },
  chipRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  busyRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  tip: {
    color: colors.onSurfaceVariant,
    textAlign: "center",
  },
});
