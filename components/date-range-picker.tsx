import { useEffect, useMemo, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";
import { playSound } from "@/lib/sound-effects";

export type DateRangeValue = { start: string | null; end: string | null };
const weekdays = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const monthLabels = Array.from(
  { length: 12 },
  (_, index) => `Thg ${index + 1}`,
);

const toIso = (date: Date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const fromIso = (value: string) => {
  const [year, month, day] = value.split("-").map(Number);
  return new Date(year, month - 1, day);
};
export const formatDisplayDate = (value: string | null) =>
  value ? fromIso(value).toLocaleDateString("vi-VN") : "Chưa chọn";
export const rangeDayCount = (value: DateRangeValue) =>
  value.start && value.end
    ? Math.round(
        (fromIso(value.end).getTime() - fromIso(value.start).getTime()) /
          86400000,
      ) + 1
    : 0;

export function DateRangePicker({
  visible,
  mode = "range",
  value,
  onApply,
  onClose,
}: {
  visible: boolean;
  mode?: "single" | "range";
  value: DateRangeValue;
  onApply: (value: DateRangeValue) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const initial = value.start ? fromIso(value.start) : new Date();
  const [cursor, setCursor] = useState(
    new Date(initial.getFullYear(), initial.getMonth(), 1),
  );
  const [draft, setDraft] = useState<DateRangeValue>(value);
  useEffect(() => {
    if (!visible) return;
    playSound("transition");
    const base = value.start ? fromIso(value.start) : new Date();
    setCursor(new Date(base.getFullYear(), base.getMonth(), 1));
    setDraft(value);
  }, [visible, value]);
  const years = useMemo(
    () =>
      Array.from({ length: 7 }, (_, index) => cursor.getFullYear() - 3 + index),
    [cursor],
  );
  const days = useMemo(() => {
    const count = new Date(
      cursor.getFullYear(),
      cursor.getMonth() + 1,
      0,
    ).getDate();
    const offset =
      (new Date(cursor.getFullYear(), cursor.getMonth(), 1).getDay() + 6) % 7;
    return [
      ...Array.from({ length: offset }, () => null),
      ...Array.from(
        { length: count },
        (_, index) =>
          new Date(cursor.getFullYear(), cursor.getMonth(), index + 1),
      ),
    ];
  }, [cursor]);
  const selectDay = (day: Date) => {
    const iso = toIso(day);
    if (mode === "single") {
      setDraft({ start: iso, end: iso });
      return;
    }
    if (!draft.start || draft.end) {
      setDraft({ start: iso, end: null });
      return;
    }
    if (iso < draft.start) setDraft({ start: iso, end: draft.start });
    else setDraft({ start: draft.start, end: iso });
  };
  const changeMonth = (delta: number) =>
    setCursor(
      (current) =>
        new Date(current.getFullYear(), current.getMonth() + delta, 1),
    );
  const count = rangeDayCount(draft);
  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[styles.overlay, { backgroundColor: colors.overlay }]}
        edges={["bottom"]}
      >
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={onClose}
          accessibilityLabel="Đóng lịch"
        />
        <View
          style={[styles.sheet, { backgroundColor: colors.surface }]}
          accessibilityViewIsModal
        >
          <View style={[styles.handle, { backgroundColor: colors.mist }]} />
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={[styles.title, { color: colors.ink }]}>
                {mode === "single"
                  ? "Chọn ngày giao dịch"
                  : "Chọn khoảng thời gian"}
              </Text>
              <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
                Chọn nhanh tháng và năm, sau đó chạm ngày
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={onClose}
              style={styles.close}
            >
              <Ionicons name="close" size={21} color={colors.ink} />
            </Pressable>
          </View>
          <View
            style={[styles.rangeCard, { backgroundColor: colors.tideSoft }]}
          >
            <View style={styles.rangePoint}>
              <Text style={[styles.rangeLabel, { color: colors.inkMuted }]}>
                {mode === "single" ? "Ngày đã chọn" : "Từ ngày"}
              </Text>
              <Text style={[styles.rangeValue, { color: colors.ink }]}>
                {formatDisplayDate(draft.start)}
              </Text>
            </View>
            {mode === "range" ? (
              <>
                <View
                  style={[styles.rangeLine, { backgroundColor: colors.tide }]}
                >
                  <Ionicons
                    name="arrow-forward"
                    size={14}
                    color={colors.white}
                  />
                </View>
                <View style={[styles.rangePoint, styles.rangePointEnd]}>
                  <Text style={[styles.rangeLabel, { color: colors.inkMuted }]}>
                    Đến ngày
                  </Text>
                  <Text style={[styles.rangeValue, { color: colors.ink }]}>
                    {formatDisplayDate(draft.end)}
                  </Text>
                </View>
              </>
            ) : null}
            {count > 0 && mode === "range" ? (
              <Text style={[styles.duration, { color: colors.tide }]}>
                {count} ngày
              </Text>
            ) : null}
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chips}
          >
            {years.map((year) => (
              <Pressable
                key={year}
                onPress={() => setCursor(new Date(year, cursor.getMonth(), 1))}
                style={[
                  styles.chip,
                  {
                    backgroundColor:
                      year === cursor.getFullYear()
                        ? colors.tide
                        : colors.paper,
                    borderColor:
                      year === cursor.getFullYear() ? colors.tide : colors.mist,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    {
                      color:
                        year === cursor.getFullYear()
                          ? colors.white
                          : colors.ink,
                    },
                  ]}
                >
                  {year}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.months}
          >
            {monthLabels.map((label, month) => (
              <Pressable
                key={label}
                onPress={() =>
                  setCursor(new Date(cursor.getFullYear(), month, 1))
                }
                style={[
                  styles.monthChip,
                  {
                    backgroundColor:
                      month === cursor.getMonth()
                        ? colors.tideSoft
                        : "transparent",
                  },
                ]}
              >
                <Text
                  style={[
                    styles.monthText,
                    {
                      color:
                        month === cursor.getMonth()
                          ? colors.tide
                          : colors.inkMuted,
                    },
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
          <View style={styles.monthHeader}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tháng trước"
              onPress={() => changeMonth(-1)}
              style={styles.arrow}
            >
              <Ionicons name="chevron-back" size={20} color={colors.ink} />
            </Pressable>
            <Text style={[styles.monthTitle, { color: colors.ink }]}>
              Tháng {cursor.getMonth() + 1}, {cursor.getFullYear()}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tháng sau"
              onPress={() => changeMonth(1)}
              style={styles.arrow}
            >
              <Ionicons name="chevron-forward" size={20} color={colors.ink} />
            </Pressable>
          </View>
          <View style={styles.weekRow}>
            {weekdays.map((day) => (
              <Text
                key={day}
                style={[styles.weekday, { color: colors.inkMuted }]}
              >
                {day}
              </Text>
            ))}
          </View>
          <View style={styles.calendar}>
            {days.map((day, index) => {
              if (!day)
                return <View key={`blank-${index}`} style={styles.dayCell} />;
              const iso = toIso(day);
              const endpoint = iso === draft.start || iso === draft.end;
              const inRange = Boolean(
                draft.start &&
                draft.end &&
                iso > draft.start &&
                iso < draft.end,
              );
              const today = iso === toIso(new Date());
              return (
                <Pressable
                  key={iso}
                  accessibilityRole="button"
                  accessibilityState={{ selected: endpoint || inRange }}
                  onPress={() => selectDay(day)}
                  style={[
                    styles.dayCell,
                    inRange && { backgroundColor: colors.tideSoft },
                  ]}
                >
                  <View
                    style={[
                      styles.dayCircle,
                      endpoint && { backgroundColor: colors.tide },
                      today &&
                        !endpoint && {
                          borderColor: colors.tide,
                          borderWidth: 1,
                        },
                    ]}
                  >
                    <Text
                      style={[
                        styles.dayText,
                        { color: endpoint ? colors.white : colors.ink },
                      ]}
                    >
                      {day.getDate()}
                    </Text>
                  </View>
                </Pressable>
              );
            })}
          </View>
          <View style={[styles.footer, { borderTopColor: colors.mist }]}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setDraft({ start: null, end: null })}
              style={styles.reset}
            >
              <Text style={[styles.resetText, { color: colors.inkMuted }]}>
                Xóa chọn
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              disabled={!draft.start}
              onPress={() => {
                const finalValue = {
                  start: draft.start,
                  end: draft.end ?? draft.start,
                };
                onApply(finalValue);
                onClose();
              }}
              style={[
                styles.apply,
                { backgroundColor: draft.start ? colors.tide : colors.mist },
              ]}
            >
              <Text
                style={[
                  styles.applyText,
                  { color: draft.start ? colors.white : colors.inkMuted },
                ]}
              >
                Áp dụng
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    alignSelf: "stretch",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: space.sm,
    maxHeight: "94%",
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: radius.pill,
    alignSelf: "center",
  },
  header: {
    width: "100%",
    paddingHorizontal: space.lg,
    minHeight: 68,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "nowrap",
  },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 18 },
  headerCopy: { flex: 1, minWidth: 0, paddingRight: space.md },
  subtitle: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: 2,
  },
  close: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  rangeCard: {
    width: "100%",
    marginHorizontal: space.lg,
    borderRadius: radius.card,
    padding: space.md,
    flexDirection: "row",
    alignItems: "center",
  },
  rangePoint: { flex: 1, minWidth: 0 },
  rangePointEnd: { alignItems: "flex-end" },
  rangeLabel: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9 },
  rangeValue: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 12,
    marginTop: 2,
  },
  rangeLine: {
    width: 28,
    height: 28,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  duration: {
    position: "absolute",
    alignSelf: "center",
    bottom: -19,
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 9,
  },
  chips: { paddingHorizontal: space.lg, gap: space.sm, paddingTop: space.xl },
  chip: {
    minWidth: 58,
    height: 34,
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  months: { paddingHorizontal: space.lg, gap: space.xs, paddingTop: space.sm },
  monthChip: {
    minWidth: 54,
    height: 34,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  monthText: { fontFamily: "BeVietnamPro_500Medium", fontSize: 11 },
  monthHeader: {
    paddingHorizontal: space.lg,
    marginTop: space.sm,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  arrow: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  monthTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 },
  weekRow: { flexDirection: "row", paddingHorizontal: space.lg },
  weekday: {
    width: "14.2857%",
    textAlign: "center",
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 9,
    paddingVertical: space.sm,
  },
  calendar: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: space.lg,
  },
  dayCell: {
    width: "14.2857%",
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  dayText: { fontFamily: "BeVietnamPro_500Medium", fontSize: 11 },
  footer: {
    width: "100%",
    borderTopWidth: 1,
    padding: space.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    flexWrap: "nowrap",
  },
  reset: { height: 48, paddingHorizontal: space.md, justifyContent: "center" },
  resetText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  apply: {
    flex: 1,
    height: 48,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  applyText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 },
});
