import React from "react";
import {
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { colors, radius, spacing, typography } from "../theme/tokens";

interface InputProps extends TextInputProps {
  label: string;
  suffix?: string;
  containerStyle?: ViewStyle;
}

export function Input({
  label,
  suffix,
  containerStyle,
  style,
  ...rest
}: InputProps) {
  return (
    <View style={[styles.container, containerStyle]}>
      <Text style={[typography.labelUppercase, styles.label]}>{label}</Text>
      <View style={styles.fieldRow}>
        <TextInput
          placeholderTextColor={colors.onSurfaceVariant}
          style={[styles.input, style]}
          {...rest}
        />
        {suffix ? <Text style={[typography.labelSm, styles.suffix]}>{suffix}</Text> : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 6,
  },
  label: {
    color: colors.onSurfaceVariant,
    paddingLeft: 4,
  },
  fieldRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    height: 48,
  },
  input: {
    flex: 1,
    ...typography.bodyMd,
    fontSize: 15,
    color: colors.onSurface,
    paddingVertical: 0,
  },
  suffix: {
    color: colors.onSurfaceVariant,
    marginLeft: spacing.sm,
  },
});
