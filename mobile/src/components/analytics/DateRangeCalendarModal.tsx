import React, { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ChevronLeft, ChevronRight, X } from "lucide-react-native";
import { colors, fonts, radius, spacing, typography } from "../../theme/tokens";
import {
  formatLocalYYYYMMDD,
  formatShortDate,
  parseYYYYMMDD,
  shiftYYYYMMDD,
} from "./analyticsHelpers";

interface DateRangeCalendarModalProps {
  visible: boolean;
  initialStart: string;
  initialEnd: string;
  maxDate?: string;
  onClose: () => void;
  onApply: (start: string, end: string) => void;
}

const WEEKDAYS = ["S", "M", "T", "W", "T", "F", "S"];

interface CalendarCell {
  dateStr: string | null;
  day: number | null;
}

function buildMonthGrid(year: number, monthIndex: number): CalendarCell[] {
  const firstDay = new Date(year, monthIndex, 1).getDay();
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const cells: CalendarCell[] = [];

  for (let i = 0; i < firstDay; i++) {
    cells.push({ dateStr: null, day: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dt = new Date(year, monthIndex, d);
    cells.push({ dateStr: formatLocalYYYYMMDD(dt), day: d });
  }
  while (cells.length % 7 !== 0) {
    cells.push({ dateStr: null, day: null });
  }
  return cells;
}

export function DateRangeCalendarModal({
  visible,
  initialStart,
  initialEnd,
  maxDate,
  onClose,
  onApply,
}: DateRangeCalendarModalProps) {
  const todayStr = useMemo(() => maxDate ?? formatLocalYYYYMMDD(new Date()), [maxDate]);
  const [draftStart, setDraftStart] = useState(initialStart);
  const [draftEnd, setDraftEnd] = useState(initialEnd);
  const [activeField, setActiveField] = useState<"start" | "end">("start");
  const [viewYear, setViewYear] = useState(() => parseYYYYMMDD(initialEnd).getFullYear());
  const [viewMonth, setViewMonth] = useState(() => parseYYYYMMDD(initialEnd).getMonth());

  useEffect(() => {
    if (visible) {
      setDraftStart(initialStart);
      setDraftEnd(initialEnd);
      setActiveField("start");
      const endDt = parseYYYYMMDD(initialEnd);
      setViewYear(endDt.getFullYear());
      setViewMonth(endDt.getMonth());
    }
  }, [visible, initialStart, initialEnd]);

  const maxDt = useMemo(() => parseYYYYMMDD(todayStr), [todayStr]);
  const canGoNextMonth =
    viewYear < maxDt.getFullYear() ||
    (viewYear === maxDt.getFullYear() && viewMonth < maxDt.getMonth());

  const cells = useMemo(() => buildMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);

  const monthLabel = useMemo(() => {
    return new Date(viewYear, viewMonth, 1).toLocaleDateString("en-US", {
      month: "long",
      year: "numeric",
    });
  }, [viewYear, viewMonth]);

  const handlePrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const handleNextMonth = () => {
    if (!canGoNextMonth) return;
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handleSelectDay = (dateStr: string) => {
    if (dateStr > todayStr) return;

    if (activeField === "start") {
      setDraftStart(dateStr);
      if (dateStr > draftEnd) {
        setDraftEnd(dateStr);
      }
      setActiveField("end");
    } else {
      if (dateStr < draftStart) {
        setDraftEnd(draftStart);
        setDraftStart(dateStr);
      } else {
        setDraftEnd(dateStr);
      }
      setActiveField("start");
    }
  };

  const applyPreset = (start: string, end: string) => {
    setDraftStart(start);
    setDraftEnd(end);
    const endDt = parseYYYYMMDD(end);
    setViewYear(endDt.getFullYear());
    setViewMonth(endDt.getMonth());
  };

  const thisMonthStart = useMemo(() => {
    const dt = parseYYYYMMDD(todayStr);
    return formatLocalYYYYMMDD(new Date(dt.getFullYear(), dt.getMonth(), 1));
  }, [todayStr]);

  const rangeDays = useMemo(() => {
    const s = parseYYYYMMDD(draftStart).getTime();
    const e = parseYYYYMMDD(draftEnd).getTime();
    return Math.max(1, Math.round((e - s) / 86400000) + 1);
  }, [draftStart, draftEnd]);

  const rangeError =
    rangeDays > 365 ? "Custom range cannot exceed 365 days." : null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {/* Header */}
          <View style={styles.header}>
            <View>
              <Text style={[typography.labelUppercase, styles.kicker]}>
                CUSTOM WINDOW
              </Text>
              <Text style={[typography.headlineMd, styles.ink]}>
                Select date range
              </Text>
            </View>
            <Pressable
              onPress={onClose}
              style={({ pressed }) => [styles.closeBtn, pressed && { opacity: 0.75 }]}
              accessibilityLabel="Close date picker"
            >
              <X size={18} strokeWidth={2} color={colors.onSurface} />
            </Pressable>
          </View>

          {/* Start / End Selector Pills */}
          <View style={styles.fieldRow}>
            <Pressable
              onPress={() => setActiveField("start")}
              style={[
                styles.fieldPill,
                activeField === "start" && styles.fieldPillActive,
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color:
                      activeField === "start"
                        ? colors.onInverse
                        : colors.onSurfaceVariant,
                  },
                ]}
              >
                START DATE
              </Text>
              <Text
                style={[
                  typography.headlineSm,
                  {
                    color:
                      activeField === "start"
                        ? colors.onInverse
                        : colors.onSurface,
                  },
                ]}
              >
                {formatShortDate(draftStart)}, {parseYYYYMMDD(draftStart).getFullYear()}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setActiveField("end")}
              style={[
                styles.fieldPill,
                activeField === "end" && styles.fieldPillActive,
              ]}
            >
              <Text
                style={[
                  typography.caption,
                  {
                    color:
                      activeField === "end"
                        ? colors.onInverse
                        : colors.onSurfaceVariant,
                  },
                ]}
              >
                END DATE
              </Text>
              <Text
                style={[
                  typography.headlineSm,
                  {
                    color:
                      activeField === "end"
                        ? colors.onInverse
                        : colors.onSurface,
                  },
                ]}
              >
                {formatShortDate(draftEnd)}, {parseYYYYMMDD(draftEnd).getFullYear()}
              </Text>
            </Pressable>
          </View>

          {/* Quick Presets */}
          <View style={styles.presetsRow}>
            {[
              { label: "Last 7d", start: shiftYYYYMMDD(todayStr, -6), end: todayStr },
              { label: "Last 14d", start: shiftYYYYMMDD(todayStr, -13), end: todayStr },
              { label: "Last 30d", start: shiftYYYYMMDD(todayStr, -29), end: todayStr },
              { label: "This Month", start: thisMonthStart, end: todayStr },
            ].map((p) => {
              const active = draftStart === p.start && draftEnd === p.end;
              return (
                <Pressable
                  key={p.label}
                  onPress={() => applyPreset(p.start, p.end)}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                >
                  <Text
                    style={[
                      typography.labelSm,
                      { color: active ? colors.onPrimary : colors.onSurface },
                    ]}
                  >
                    {p.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {/* Calendar Month Navigation */}
          <View style={styles.calendarBox}>
            <View style={styles.monthHeader}>
              <Pressable
                onPress={handlePrevMonth}
                style={({ pressed }) => [
                  styles.monthArrow,
                  pressed && { opacity: 0.7 },
                ]}
                accessibilityLabel="Previous month"
              >
                <ChevronLeft size={18} strokeWidth={2} color={colors.onSurface} />
              </Pressable>

              <Text style={[typography.headlineSm, styles.ink]}>{monthLabel}</Text>

              <Pressable
                onPress={handleNextMonth}
                disabled={!canGoNextMonth}
                style={({ pressed }) => [
                  styles.monthArrow,
                  !canGoNextMonth && { opacity: 0.3 },
                  pressed && canGoNextMonth && { opacity: 0.7 },
                ]}
                accessibilityLabel="Next month"
              >
                <ChevronRight size={18} strokeWidth={2} color={colors.onSurface} />
              </Pressable>
            </View>

            {/* Weekday Headers */}
            <View style={styles.weekRow}>
              {WEEKDAYS.map((wd, idx) => (
                <View key={`${wd}-${idx}`} style={styles.dayCellWrap}>
                  <Text style={[typography.caption, styles.kicker]}>{wd}</Text>
                </View>
              ))}
            </View>

            {/* Calendar Grid */}
            <View style={styles.gridWrap}>
              {cells.map((cell, idx) => {
                if (!cell.dateStr || !cell.day) {
                  return <View key={`empty-${idx}`} style={styles.dayCellWrap} />;
                }
                const ds = cell.dateStr;
                const isDisabled = ds > todayStr;
                const isStart = ds === draftStart;
                const isEnd = ds === draftEnd;
                const isSelected = isStart || isEnd;
                const inRange = ds > draftStart && ds < draftEnd;
                const isToday = ds === todayStr;

                return (
                  <Pressable
                    key={ds}
                    onPress={() => handleSelectDay(ds)}
                    disabled={isDisabled}
                    style={[
                      styles.dayCellWrap,
                      inRange && styles.dayInRange,
                      isStart && draftStart !== draftEnd && styles.dayRangeStart,
                      isEnd && draftStart !== draftEnd && styles.dayRangeEnd,
                    ]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isSelected, disabled: isDisabled }}
                  >
                    <View
                      style={[
                        styles.dayCircle,
                        isSelected && styles.dayCircleSelected,
                        isToday && !isSelected && styles.dayCircleToday,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayText,
                          isSelected && styles.dayTextSelected,
                          isDisabled && styles.dayTextDisabled,
                        ]}
                      >
                        {cell.day}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {rangeError ? (
            <Text style={[typography.bodySm, { color: colors.accent }]}>
              {rangeError}
            </Text>
          ) : (
            <Text style={[typography.labelSm, styles.kicker, { textAlign: "center" }]}>
              {rangeDays} day{rangeDays === 1 ? "" : "s"} selected
            </Text>
          )}

          {/* Apply Action */}
          <Pressable
            onPress={() => {
              if (!rangeError) {
                onApply(draftStart, draftEnd);
              }
            }}
            disabled={Boolean(rangeError)}
            style={({ pressed }) => [
              styles.applyBtn,
              rangeError && { opacity: 0.45 },
              pressed && !rangeError && { opacity: 0.9 },
            ]}
          >
            <Text style={[typography.headlineSm, { color: colors.onInverse }]}>
              Apply Range
            </Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(14, 15, 12, 0.55)",
    justifyContent: "center",
    paddingHorizontal: spacing.gutter,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.cardPadding,
    gap: spacing.md,
  },
  header: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
  },
  kicker: {
    color: colors.onSurfaceVariant,
  },
  ink: {
    color: colors.onSurface,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  fieldRow: {
    flexDirection: "row",
    gap: spacing.sm,
  },
  fieldPill: {
    flex: 1,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
    gap: 2,
  },
  fieldPillActive: {
    backgroundColor: colors.surfaceInverse,
  },
  presetsRow: {
    flexDirection: "row",
    gap: 6,
    flexWrap: "wrap",
  },
  presetChip: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.full,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  presetChipActive: {
    backgroundColor: colors.primary,
  },
  calendarBox: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.sm,
  },
  monthHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  monthArrow: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceAlt,
    alignItems: "center",
    justifyContent: "center",
  },
  weekRow: {
    flexDirection: "row",
  },
  gridWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
  },
  dayCellWrap: {
    width: "14.2857%",
    height: 38,
    alignItems: "center",
    justifyContent: "center",
  },
  dayInRange: {
    backgroundColor: "rgba(215, 254, 71, 0.35)",
  },
  dayRangeStart: {
    borderTopLeftRadius: radius.full,
    borderBottomLeftRadius: radius.full,
    backgroundColor: "rgba(215, 254, 71, 0.35)",
  },
  dayRangeEnd: {
    borderTopRightRadius: radius.full,
    borderBottomRightRadius: radius.full,
    backgroundColor: "rgba(215, 254, 71, 0.35)",
  },
  dayCircle: {
    width: 32,
    height: 32,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  dayCircleSelected: {
    backgroundColor: colors.surfaceInverse,
  },
  dayCircleToday: {
    borderWidth: 1.5,
    borderColor: colors.accent,
  },
  dayText: {
    fontFamily: fonts.displaySemiBold,
    fontSize: 13,
    color: colors.onSurface,
    fontVariant: ["tabular-nums"],
  },
  dayTextSelected: {
    color: colors.onInverse,
  },
  dayTextDisabled: {
    color: colors.neutralSoft,
  },
  applyBtn: {
    backgroundColor: colors.surfaceInverse,
    borderRadius: radius.full,
    paddingVertical: 14,
    alignItems: "center",
  },
});
