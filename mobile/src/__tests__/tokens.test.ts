import { describe, expect, it } from "@jest/globals";
import { colors, formatCurrency, radius, spacing } from "../theme/tokens";

describe("formatCurrency", () => {
  it("formats INR using Indian grouping and rupee symbol", () => {
    expect(formatCurrency(85000, "INR")).toBe("₹85,000");
    expect(formatCurrency(150000, "INR")).toBe("₹1,50,000");
    expect(formatCurrency(0, "INR")).toBe("₹0");
  });

  it("formats USD, EUR, and GBP with standard symbols", () => {
    expect(formatCurrency(1250.4, "USD")).toBe("$1,250");
    expect(formatCurrency(999.6, "EUR")).toBe("€1,000");
    expect(formatCurrency(420, "GBP")).toBe("£420");
  });

  it("prefixes unknown currencies with code", () => {
    expect(formatCurrency(500, "AED")).toBe("AED 500");
  });
});

describe("Paper & Lime design tokens", () => {
  it("keeps core brand colors synced with style.md", () => {
    expect(colors.primary).toBe("#D7FE47");
    expect(colors.accent).toBe("#FF5A1F");
    expect(colors.surface).toBe("#F4F2EC");
    expect(colors.surfaceInverse).toBe("#0E0F0C");
  });

  it("keeps canonical radius and spacing scales", () => {
    expect(radius.lg).toBe(24);
    expect(radius.full).toBe(9999);
    expect(spacing.gutter).toBe(24);
  });
});
