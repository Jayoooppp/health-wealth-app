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
import { Zap } from "lucide-react-native";
import { Button } from "../components/Button";
import { Input } from "../components/Input";
import { useAuth } from "../context/AuthContext";
import { colors, radius, spacing, typography } from "../theme/tokens";

export function AuthScreen() {
  const insets = useSafeAreaInsets();
  const { signIn, signUp, isConfigured } = useAuth();

  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const handleSubmit = async () => {
    setError(null);
    setNotice(null);

    if (!email.trim() || !password) {
      setError("Enter both your email and password.");
      return;
    }
    if (isSignUp && password.length < 6) {
      setError("Password must be at least 6 characters.");
      return;
    }

    setSubmitting(true);
    try {
      if (isSignUp) {
        const res = await signUp(email, password);
        if (res.needsEmailConfirm) {
          setNotice(
            "Check your inbox to confirm your email, then come back and sign in.",
          );
          setIsSignUp(false);
        }
      } else {
        await signIn(email, password);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Authentication failed. Try again.",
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
            paddingTop: Math.max(insets.top + 28, 48),
            paddingBottom: Math.max(insets.bottom + 24, 32),
          },
        ]}
        keyboardShouldPersistTaps="handled"
      >
        {/* Brand Header */}
        <View style={styles.brandRow}>
          <View style={styles.logoMark}>
            <Zap size={18} strokeWidth={2.2} color={colors.onPrimary} />
          </View>
          <Text style={[typography.labelUppercase, styles.brandKicker]}>
            HEALTH & WEALTH
          </Text>
        </View>

        <View style={styles.heroBlock}>
          <Text style={[typography.displayMd, styles.heroTitle]}>
            {isSignUp ? "Start playing\nyour habits." : "Welcome back\nto balance."}
          </Text>
          <Text style={[typography.bodyMd, styles.heroSub]}>
            One ledger for calories and cash. Sign in to load your baselines and
            daily targets.
          </Text>
        </View>

        {!isConfigured ? (
          <View style={styles.warningCard}>
            <Text style={[typography.labelUppercase, { color: colors.accent }]}>
              SETUP REQUIRED
            </Text>
            <Text style={[typography.bodySm, { color: colors.onSurface }]}>
              Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY to{" "}
              mobile/.env and restart Expo.
            </Text>
          </View>
        ) : null}

        {/* Auth Card */}
        <View style={styles.card}>
          <View style={styles.modeSwitch}>
            <Pressable
              onPress={() => {
                setIsSignUp(false);
                setError(null);
                setNotice(null);
              }}
              style={[styles.switchPill, !isSignUp && styles.switchPillActive]}
            >
              <Text
                style={[
                  typography.labelMd,
                  {
                    color: !isSignUp
                      ? colors.onInverse
                      : colors.onSurfaceVariant,
                  },
                ]}
              >
                Sign In
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setIsSignUp(true);
                setError(null);
                setNotice(null);
              }}
              style={[styles.switchPill, isSignUp && styles.switchPillActive]}
            >
              <Text
                style={[
                  typography.labelMd,
                  {
                    color: isSignUp
                      ? colors.onInverse
                      : colors.onSurfaceVariant,
                  },
                ]}
              >
                Sign Up
              </Text>
            </Pressable>
          </View>

          <Input
            label="EMAIL"
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
          />

          <Input
            label="PASSWORD"
            value={password}
            onChangeText={setPassword}
            placeholder="Minimum 6 characters"
            secureTextEntry
            textContentType={isSignUp ? "newPassword" : "password"}
          />

          {error ? (
            <Text style={[typography.bodySm, styles.errorText]}>{error}</Text>
          ) : null}
          {notice ? (
            <Text style={[typography.bodySm, styles.noticeText]}>{notice}</Text>
          ) : null}

          <Button
            label={isSignUp ? "Create Account" : "Sign In"}
            onPress={handleSubmit}
            loading={submitting}
            disabled={!isConfigured}
            style={{ marginTop: spacing.xs }}
          />

          <View style={styles.dividerRow}>
            <View style={styles.dividerLine} />
            <Text style={[typography.caption, styles.dividerText]}>
              SSO COMING SOON
            </Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Clean disabled OAuth placeholders ready for later wiring */}
          <View style={styles.oauthRow}>
            <Button
              label="Google"
              variant="outline"
              disabled
              onPress={() => undefined}
              style={styles.oauthBtn}
            />
            <Button
              label="Apple"
              variant="outline"
              disabled
              onPress={() => undefined}
              style={styles.oauthBtn}
            />
          </View>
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
    gap: spacing.xxl,
  },
  brandRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  logoMark: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  brandKicker: {
    color: colors.onSurface,
  },
  heroBlock: {
    gap: spacing.sm,
  },
  heroTitle: {
    color: colors.onSurface,
  },
  heroSub: {
    color: colors.onSurfaceVariant,
    maxWidth: 320,
  },
  warningCard: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: 6,
  },
  card: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  modeSwitch: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    padding: 4,
    gap: 4,
  },
  switchPill: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.full,
    alignItems: "center",
  },
  switchPillActive: {
    backgroundColor: colors.surfaceInverse,
  },
  errorText: {
    color: colors.accent,
    paddingLeft: 4,
  },
  noticeText: {
    color: colors.onSurface,
    paddingLeft: 4,
  },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    marginTop: spacing.xs,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
  },
  dividerText: {
    color: colors.onSurfaceVariant,
  },
  oauthRow: {
    flexDirection: "row",
    gap: spacing.md,
  },
  oauthBtn: {
    flex: 1,
  },
});
