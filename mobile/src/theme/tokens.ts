import type { TextStyle, ViewStyle } from "react-native";

/**
 * Paper & Lime Performance Mobile — strictly synced with ./style.md
 */
export const colors = {
  primary: "#D7FE47", // electric lime — accent only, never page surface
  primaryDeep: "#C8F02A", // pressed lime
  onPrimary: "#0E0F0C", // ink on lime
  accent: "#FF5A1F", // ember — hero metrics & alert dots only
  surface: "#F4F2EC", // warm paper — global page background
  surfaceAlt: "#EBE8E0", // paper-alt — secondary tiles & default cards
  surfaceRaised: "#FFFFFF", // pure white — list-row cards on paper
  surfaceInverse: "#0E0F0C", // ink — dark feature cards & floating nav
  onSurface: "#0E0F0C", // ink — primary text
  onSurfaceVariant: "#8A8A82", // mute — metadata, kickers, inactive states
  onInverse: "#F4F2EC", // paper text on ink
  border: "#E3E0D7", // hairline dividers / ring track
  borderStrong: "#DDDAD1", // progress track fill
  neutralSoft: "#C8C5BA", // de-emphasized bar fill
} as const;

export const radius = {
  sm: 8,
  md: 18,
  lg: 24,
  full: 9999,
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  gutter: 24,
  cardPadding: 20,
  tilePadding: 16,
  sectionGap: 24,
} as const;

export const fonts = {
  displaySemiBold: "SpaceGrotesk_600SemiBold",
  displayBold: "SpaceGrotesk_700Bold",
  bodyRegular: "Inter_400Regular",
  bodyMedium: "Inter_500Medium",
} as const;

export const typography: Record<string, TextStyle> = {
  displayXl: {
    fontFamily: fonts.displayBold,
    fontSize: 64, // scaled cleanly for compact mobile viewports while preserving hero hierarchy
    lineHeight: 62,
    letterSpacing: -2.56,
    fontVariant: ["tabular-nums"],
  },
  displayMd: {
    fontFamily: fonts.displayBold,
    fontSize: 34,
    lineHeight: 36,
    letterSpacing: -1.36,
    fontVariant: ["tabular-nums"],
  },
  numeralMd: {
    fontFamily: fonts.displayBold,
    fontSize: 26,
    lineHeight: 28,
    letterSpacing: -1.04,
    fontVariant: ["tabular-nums"],
  },
  numeralSm: {
    fontFamily: fonts.displayBold,
    fontSize: 22,
    lineHeight: 24,
    letterSpacing: -0.88,
    fontVariant: ["tabular-nums"],
  },
  headlineMd: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 17,
    lineHeight: 21,
    letterSpacing: -0.17,
  },
  headlineSm: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 15,
    lineHeight: 19,
    letterSpacing: -0.15,
  },
  cardTitle: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 16,
    lineHeight: 19,
    letterSpacing: -0.16,
  },
  bodyMd: {
    fontFamily: fonts.bodyRegular,
    fontSize: 13,
    lineHeight: 18,
    letterSpacing: 0,
  },
  bodySm: {
    fontFamily: fonts.bodyRegular,
    fontSize: 12,
    lineHeight: 16,
    letterSpacing: 0,
  },
  labelMd: {
    fontFamily: fonts.bodyMedium,
    fontSize: 12,
    lineHeight: 14,
    letterSpacing: -0.12,
  },
  labelSm: {
    fontFamily: fonts.bodyMedium,
    fontSize: 11,
    lineHeight: 13,
    letterSpacing: 0.11,
  },
  labelUppercase: {
    fontFamily: fonts.bodyMedium,
    fontSize: 10,
    lineHeight: 12,
    letterSpacing: 1.8,
    textTransform: "uppercase",
  },
  caption: {
    fontFamily: fonts.bodyMedium,
    fontSize: 9,
    lineHeight: 11,
    letterSpacing: 1.35,
    textTransform: "uppercase",
  },
};

/**
 * The ONLY shadow allowed in the Paper & Lime design system —
 * reserved exclusively for the floating bottom navigation capsule.
 */
export const floatingNavShadow: ViewStyle = {
  shadowColor: "#0E0F0C",
  shadowOffset: { width: 0, height: 10 },
  shadowOpacity: 0.35,
  shadowRadius: 18,
  elevation: 12,
};

export function formatCurrency(amount: number, currency = "INR"): string {
  const symbol =
    currency === "INR"
      ? "₹"
      : currency === "USD"
      ? "$"
      : currency === "EUR"
      ? "€"
      : currency === "GBP"
      ? "£"
      : `${currency} `;

  const rounded = Math.round(amount);
  const formatted =
    currency === "INR"
      ? rounded.toLocaleString("en-IN")
      : rounded.toLocaleString("en-US");

  return `${symbol}${formatted}`;
}
