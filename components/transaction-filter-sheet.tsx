import { useEffect, useState } from "react";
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
import {
  formatDisplayDate,
  type DateRangeValue,
} from "@/components/date-range-picker";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";

export type TransactionTypeFilter = "all" | "expense" | "income" | "transfer";
export type AmountFilter = "all" | "under200" | "between200And1m" | "over1m";
export type TransactionFilters = {
  type: TransactionTypeFilter;
  category: string;
  account: string;
  amount: AmountFilter;
  dateRange: DateRangeValue;
};
export const emptyTransactionFilters: TransactionFilters = {
  type: "all",
  category: "all",
  account: "all",
  amount: "all",
  dateRange: { start: null, end: null },
};

const typeOptions: { value: TransactionTypeFilter; label: string }[] = [
  { value: "all", label: "Tất cả" },
  { value: "expense", label: "Khoản chi" },
  { value: "income", label: "Khoản thu" },
  { value: "transfer", label: "Chuyển tiền" },
];
const amountOptions: { value: AmountFilter; label: string }[] = [
  { value: "all", label: "Mọi số tiền" },
  { value: "under200", label: "Dưới 200.000 đ" },
  { value: "between200And1m", label: "200.000 - 1 triệu" },
  { value: "over1m", label: "Trên 1 triệu" },
];

export function countActiveFilters(filters: TransactionFilters) {
  return (
    Number(filters.type !== "all") +
    Number(filters.category !== "all") +
    Number(filters.account !== "all") +
    Number(filters.amount !== "all") +
    Number(Boolean(filters.dateRange.start))
  );
}

export function TransactionFilterSheet({
  visible,
  value,
  categories,
  accounts,
  onApply,
  onOpenDate,
  onClose,
}: {
  visible: boolean;
  value: TransactionFilters;
  categories: string[];
  accounts: string[];
  onApply: (value: TransactionFilters) => void;
  onOpenDate: (draft: TransactionFilters) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const [draft, setDraft] = useState(value);
  useEffect(() => {
    if (visible) setDraft(value);
  }, [value, visible]);
  const update = <Key extends keyof TransactionFilters>(
    key: Key,
    next: TransactionFilters[Key],
  ) => setDraft((current) => ({ ...current, [key]: next }));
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
          accessibilityLabel="Đóng bộ lọc"
        />
        <View
          style={[styles.sheet, { backgroundColor: colors.surface }]}
          accessibilityViewIsModal
        >
          <View style={[styles.handle, { backgroundColor: colors.mist }]} />
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text style={[styles.title, { color: colors.ink }]}>
                Lọc giao dịch
              </Text>
              <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
                {countActiveFilters(draft)} điều kiện đang chọn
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
          <ScrollView
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
          >
            <FilterSection
              title="Loại giao dịch"
              options={typeOptions}
              value={draft.type}
              onChange={(next) => update("type", next as TransactionTypeFilter)}
              colors={colors}
            />
            <FilterSection
              title="Danh mục"
              options={[
                { value: "all", label: "Tất cả" },
                ...categories.map((item) => ({ value: item, label: item })),
              ]}
              value={draft.category}
              onChange={(next) => update("category", next)}
              colors={colors}
            />
            <FilterSection
              title="Tài khoản"
              options={[
                { value: "all", label: "Tất cả" },
                ...accounts.map((item) => ({ value: item, label: item })),
              ]}
              value={draft.account}
              onChange={(next) => update("account", next)}
              colors={colors}
            />
            <FilterSection
              title="Khoảng tiền"
              options={amountOptions}
              value={draft.amount}
              onChange={(next) => update("amount", next as AmountFilter)}
              colors={colors}
            />
            <Text style={[styles.sectionTitle, { color: colors.ink }]}>
              Thời gian
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => onOpenDate(draft)}
              style={[
                styles.dateField,
                {
                  backgroundColor: colors.paper,
                  borderColor: draft.dateRange.start
                    ? colors.tide
                    : colors.mist,
                },
              ]}
            >
              <View
                style={[styles.dateIcon, { backgroundColor: colors.tideSoft }]}
              >
                <Ionicons
                  name="calendar-outline"
                  size={19}
                  color={colors.tide}
                />
              </View>
              <View style={styles.dateBody}>
                <Text style={[styles.dateLabel, { color: colors.inkMuted }]}>
                  Khoảng ngày
                </Text>
                <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.dateValue, { color: colors.ink }]}>
                  {draft.dateRange.start
                    ? `${formatDisplayDate(draft.dateRange.start)} - ${formatDisplayDate(draft.dateRange.end)}`
                    : "Chọn ngày bắt đầu và kết thúc"}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
          </ScrollView>
          <View style={[styles.footer, { borderTopColor: colors.mist }]}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setDraft(emptyTransactionFilters)}
              style={styles.reset}
            >
              <Text style={[styles.resetText, { color: colors.inkMuted }]}>
                Đặt lại
              </Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => {
                onApply(draft);
                onClose();
              }}
              style={[styles.apply, { backgroundColor: colors.tide }]}
            >
              <Text style={[styles.applyText, { color: colors.white }]}>
                Xem kết quả
              </Text>
            </Pressable>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

function FilterSection({
  title,
  options,
  value,
  onChange,
  colors,
}: {
  title: string;
  options: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  colors: ReturnType<typeof useTheme>["colors"];
}) {
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.ink }]}>{title}</Text>
      <View style={styles.optionWrap}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(option.value)}
              style={[
                styles.option,
                {
                  backgroundColor: selected ? colors.tideSoft : colors.paper,
                  borderColor: selected ? colors.tide : colors.mist,
                },
              ]}
            >
              <Text
                numberOfLines={1}
                ellipsizeMode="tail"
                style={[
                  styles.optionText,
                  { color: selected ? colors.tide : colors.inkMuted },
                ]}
              >
                {option.label}
              </Text>
              {selected ? (
                <Ionicons name="checkmark" size={14} color={colors.tide} />
              ) : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    alignSelf: "stretch",
    height: "90%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: space.sm,
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: radius.pill,
    alignSelf: "center",
  },
  header: {
    width: "100%",
    minHeight: 66,
    paddingHorizontal: space.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "nowrap",
  },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 19 },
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
  content: { width: "100%", padding: space.lg, paddingTop: space.sm, paddingBottom: space.xl },
  section: { marginBottom: space.xl },
  sectionTitle: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 13,
    marginBottom: space.md,
  },
  optionWrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  option: {
    maxWidth: "100%",
    minHeight: 38,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: space.md,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  optionText: { fontFamily: "BeVietnamPro_500Medium", fontSize: 11, flexShrink: 1 },
  dateField: {
    width: "100%",
    minHeight: 62,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space.md,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
  },
  dateIcon: {
    flexShrink: 0,
    width: 38,
    height: 38,
    borderRadius: radius.field,
    alignItems: "center",
    justifyContent: "center",
  },
  dateBody: { flex: 1, minWidth: 0, marginLeft: space.md, marginRight: space.sm },
  dateLabel: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9 },
  dateValue: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 11,
    marginTop: 3,
  },
  footer: {
    borderTopWidth: 1,
    padding: space.lg,
    flexDirection: "row",
    gap: space.md,
  },
  reset: {
    minHeight: 48,
    paddingHorizontal: space.md,
    justifyContent: "center",
  },
  resetText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  apply: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  applyText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 },
});
