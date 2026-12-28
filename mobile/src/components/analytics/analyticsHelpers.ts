import type { AnalyticsHorizon } from "../../types/api";

export function formatLocalYYYYMMDD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseYYYYMMDD(value: string): Date {
  const parts = value.split("-").map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

export function shiftYYYYMMDD(value: string, days: number): string {
  const dt = parseYYYYMMDD(value);
  dt.setDate(dt.getDate() + days);
  return formatLocalYYYYMMDD(dt);
}

export function horizonStepDays(horizon: AnalyticsHorizon): number {
  switch (horizon) {
    case "day":
      return 1;
    case "week":
      return 7;
    case "month":
      return 30;
    case "quarter":
      return 90;
    default:
      return 7;
  }
}

export function formatShortDate(value: string): string {
  const dt = parseYYYYMMDD(value);
  return dt.toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

export function formatRangeLabel(
  horizon: AnalyticsHorizon,
  startDate?: string,
  endDate?: string,
): string {
  if (!startDate || !endDate) {
    switch (horizon) {
      case "day":
        return "Today";
      case "week":
        return "Last 7 Days";
      case "month":
        return "Last 30 Days";
      case "quarter":
        return "Last 90 Days";
      default:
        return "Custom Range";
    }
  }
  if (startDate === endDate) {
    const dt = parseYYYYMMDD(startDate);
    return dt.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  }
  return `${formatShortDate(startDate)} – ${formatShortDate(endDate)}`;
}

export function isValidYYYYMMDD(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const dt = parseYYYYMMDD(value);
  return formatLocalYYYYMMDD(dt) === value;
}

export function formatDeltaPill(delta: number | null | undefined): string | null {
  if (delta === null || delta === undefined || Number.isNaN(delta)) return null;
  const sign = delta > 0 ? "+" : "";
  return `${sign}${delta.toFixed(1)}%`;
}
