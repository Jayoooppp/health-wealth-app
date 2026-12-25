import React from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  useFonts,
  SpaceGrotesk_600SemiBold,
  SpaceGrotesk_700Bold,
} from "@expo-google-fonts/space-grotesk";
import { Inter_400Regular, Inter_500Medium } from "@expo-google-fonts/inter";
import { Button } from "./src/components/Button";
import { AuthProvider, useAuth } from "./src/context/AuthContext";
import { LogsProvider } from "./src/context/LogsContext";
import { ModeProvider } from "./src/context/ModeContext";
import { AuthScreen } from "./src/screens/AuthScreen";
import { MainShellScreen } from "./src/screens/MainShellScreen";
import { OnboardingScreen } from "./src/screens/OnboardingScreen";
import { colors, radius, spacing, typography } from "./src/theme/tokens";

function RootGate() {
  const { session, me, initializing, loadingMe, meError, refreshMe, signOut } =
    useAuth();

  if (initializing || (session && !me && loadingMe)) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="small" color={colors.onSurface} />
        <Text style={[typography.labelUppercase, styles.loadingLabel]}>
          LOADING PROFILE
        </Text>
      </View>
    );
  }

  // Unauthenticated -> Auth screens
  if (!session) {
    return <AuthScreen />;
  }

  // Authenticated, but Go API failed to load /api/me
  if (!me && meError) {
    return (
      <View style={styles.center}>
        <View style={styles.errorCard}>
          <Text style={[typography.labelUppercase, { color: colors.accent }]}>
            CONNECTION ERROR
          </Text>
          <Text style={[typography.headlineMd, { color: colors.onSurface }]}>
            Could not reach your backend
          </Text>
          <Text style={[typography.bodySm, { color: colors.onSurfaceVariant }]}>
            {meError}
          </Text>
          <View style={styles.errorActions}>
            <Button
              label="Retry"
              onPress={() => {
                void refreshMe();
              }}
              style={{ flex: 1 }}
            />
            <Button
              label="Sign Out"
              variant="secondary"
              onPress={() => {
                void signOut();
              }}
              style={{ flex: 1 }}
            />
          </View>
        </View>
      </View>
    );
  }

  if (!me) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="small" color={colors.onSurface} />
      </View>
    );
  }

  // Authenticated + onboarding incomplete -> 3-step wizard
  if (!me.onboarding_completed) {
    return <OnboardingScreen />;
  }

  // Authenticated + onboarded -> Mirrored 4-tab shell
  return <MainShellScreen me={me} />;
}

export default function App() {
  const [fontsLoaded] = useFonts({
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    Inter_400Regular,
    Inter_500Medium,
  });

  if (!fontsLoaded) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="small" color={colors.onSurface} />
      </View>
    );
  }

  return (
    <SafeAreaProvider>
      <AuthProvider>
        <LogsProvider>
          <ModeProvider>
            <StatusBar style="dark" />
            <RootGate />
          </ModeProvider>
        </LogsProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: colors.surface,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: spacing.gutter,
    gap: spacing.md,
  },
  loadingLabel: {
    color: colors.onSurfaceVariant,
  },
  errorCard: {
    width: "100%",
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.md,
  },
  errorActions: {
    flexDirection: "row",
    gap: spacing.md,
    marginTop: spacing.xs,
  },
});
