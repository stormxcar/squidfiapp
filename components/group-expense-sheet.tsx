import { useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  DateRangePicker,
  formatDisplayDate,
} from "@/components/date-range-picker";
import { SelectField } from "@/components/selection-sheet";
import {
  formatMoney,
  formatVndInput,
  numberToVietnameseWords,
  parseVndToMinor,
  vndInputError,
} from "@/domain/money";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useDialog } from "@/data/dialog-context";
import { playSound } from "@/lib/sound-effects";

export type GroupExpenseMember = { id: string; name: string };
export type GroupExpensePayload = {
  title: string;
  totalMinor: number;
  paidBy: string;
  occurredOn: string;
  splitMethod: "equal" | "percentage" | "custom";
  splits: { memberId: string; owedMinor: number }[];
};
export type GroupExpenseInitialValue = GroupExpensePayload;

export function GroupExpenseSheet({
  visible,
  members,
  initialValue,
  onClose,
  onSubmit,
  colors,
}: {
  visible: boolean;
  members: GroupExpenseMember[];
  initialValue?: GroupExpenseInitialValue | null;
  onClose: () => void;
  onSubmit: (payload: GroupExpensePayload) => Promise<void>;
  colors: AppColors;
}) {
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  const { showDialog } = useDialog();
  const [title, setTitle] = useState("");
  const [total, setTotal] = useState("");
  const [paidBy, setPaidBy] = useState("");
  const [method, setMethod] =
    useState<GroupExpensePayload["splitMethod"]>("equal");
  const [date, setDate] = useState(today());
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  useEffect(() => {
    if (visible) {
      const source = initialValue;
      setTitle(source?.title ?? "");
      setTotal(source ? formatVndInput(String(source.totalMinor)) : "");
      setPaidBy(source?.paidBy ?? members[0]?.id ?? "");
      setMethod(source?.splitMethod ?? "equal");
      setDate(source?.occurredOn ?? today());
      setValues(
        Object.fromEntries(
          members.map((member) => {
            const owed =
              source?.splits.find((item) => item.memberId === member.id)
                ?.owedMinor ?? 0;
            const value =
              source?.splitMethod === "percentage" && source.totalMinor
                ? String(Math.round((owed / source.totalMinor) * 10000) / 100)
                : source?.splitMethod === "custom"
                  ? formatVndInput(String(owed))
                  : "";
            return [member.id, value];
          }),
        ),
      );
    }
  }, [initialValue, members, visible]);
  const totalMinor = safeMinor(total);
  const titleError =
    title.length > 0 && title.trim().length < 2
      ? "Nội dung cần ít nhất 2 ký tự."
      : null;
  const totalError = vndInputError(total);
  const splitError = useMemo(() => {
    if (method === "equal") return null;
    if (method === "percentage") {
      const sum = members.reduce(
        (result, member) => result + Number(values[member.id] || 0),
        0,
      );
      return Math.abs(sum - 100) > 0.01
        ? `Tổng tỷ lệ hiện tại là ${sum || 0}%, cần đúng 100%.`
        : null;
    }
    const sum = members.reduce(
      (result, member) => result + safeMinor(values[member.id] || ""),
      0,
    );
    return sum !== totalMinor
      ? `Tổng chia hiện tại là ${formatMoney(sum)}, cần bằng ${formatMoney(totalMinor)}.`
      : null;
  }, [members, method, totalMinor, values]);
  const canSubmit =
    title.trim().length >= 2 &&
    totalMinor > 0 &&
    !totalError &&
    Boolean(paidBy) &&
    !splitError;
  const memberOptions = useMemo(
    () =>
      members.map((member) => ({
        value: member.id,
        label: member.name,
        icon: "person-outline" as keyof typeof Ionicons.glyphMap,
      })),
    [members],
  );
  const splitValues = () => {
    if (!members.length || totalMinor <= 0) return [];
    if (method === "equal") {
      const each = Math.floor(totalMinor / members.length);
      let remainder = totalMinor - each * members.length;
      return members.map((member) => ({
        memberId: member.id,
        owedMinor: each + (remainder-- > 0 ? 1 : 0),
      }));
    }
    if (method === "percentage") {
      const percentages = members.map((member) =>
        Number(values[member.id] || 0),
      );
      if (
        Math.abs(percentages.reduce((sum, value) => sum + value, 0) - 100) >
        0.01
      )
        throw new Error("Tổng phần trăm phải bằng 100%");
      const raw = percentages.map((percentage) =>
        Math.floor((totalMinor * percentage) / 100),
      );
      let remainder = totalMinor - raw.reduce((sum, value) => sum + value, 0);
      return members.map((member, index) => ({
        memberId: member.id,
        owedMinor: raw[index] + (remainder-- > 0 ? 1 : 0),
      }));
    }
    const custom = members.map((member) => ({
      memberId: member.id,
      owedMinor: safeMinor(values[member.id] || ""),
    }));
    if (custom.reduce((sum, item) => sum + item.owedMinor, 0) !== totalMinor)
      throw new Error("Tổng số tiền tùy chỉnh phải bằng tổng chi");
    return custom;
  };
  const submit = async () => {
    if (!canSubmit) {
      showDialog({
        title: "Kiểm tra lại biểu mẫu",
        message:
          titleError ??
          totalError ??
          splitError ??
          "Chọn người thanh toán trước khi lưu.",
        tone: "warning",
        icon: "alert-circle-outline",
      });
      return;
    }
    try {
      const splits = splitValues();
      setSaving(true);
      await onSubmit({
        title: title.trim(),
        totalMinor,
        paidBy,
        occurredOn: date,
        splitMethod: method,
        splits,
      });
      setSaving(false);
      onClose();
    } catch (error) {
      setSaving(false);
      showDialog({
        title: "Chưa thể lưu khoản chi",
        message:
          error instanceof Error
            ? error.message
            : "Kiểm tra lại dữ liệu chia tiền.",
        tone: "danger",
        icon: "alert-circle-outline",
      });
    }
  };
  return (
    <>
      <Modal
        transparent
        visible={visible}
        animationType="slide"
        onRequestClose={onClose}
      >
        <SafeAreaView
          edges={["bottom"]}
          style={[styles.overlay, { backgroundColor: colors.overlay }]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : "height"}
            style={[styles.sheet, { backgroundColor: colors.surface }]}
          >
            <View style={[styles.handle, { backgroundColor: colors.mist }]} />
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={[styles.title, { color: colors.ink }]}>
                  {initialValue ? "Sửa chi phí nhóm" : "Thêm chi phí nhóm"}
                </Text>
                <Text style={[styles.caption, { color: colors.inkMuted }]}>
                  Chia đều, theo phần trăm hoặc tùy chỉnh
                </Text>
              </View>
              <Pressable onPress={onClose}>
                <Ionicons name="close" size={22} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView
              contentContainerStyle={styles.body}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
            >
              <Field
                label="Nội dung"
                value={title}
                onChangeText={setTitle}
                placeholder="Ví dụ: Hóa đơn ăn tối"
                error={titleError}
                colors={colors}
              />
              <Field
                label="Tổng chi"
                value={total}
                onChangeText={setTotal}
                placeholder="600.000"
                keyboardType="numeric"
                money
                error={totalError}
                colors={colors}
              />
              <SelectField
                icon="person-outline"
                label="Người thanh toán"
                value={paidBy}
                options={memberOptions}
                onChange={setPaidBy}
              />
              <DateButton
                label="Ngày chi"
                value={date}
                colors={colors}
                onPress={() => setDateOpen(true)}
              />
              <SelectField
                icon="git-branch-outline"
                label="Cách chia"
                value={method}
                options={methodOptions}
                onChange={setMethod}
              />
              {method !== "equal" ? (
                <View style={styles.splitCard}>
                  {members.map((member) => (
                    <View key={member.id} style={styles.splitRow}>
                      <Text
                        numberOfLines={1}
                        style={[styles.member, { color: colors.ink }]}
                      >
                        {member.name}
                      </Text>
                      <TextInput
                        value={values[member.id] ?? ""}
                        onChangeText={(value) =>
                          setValues((current) => ({
                            ...current,
                            [member.id]:
                              method === "custom"
                                ? formatVndInput(value)
                                : value.replace(/[^0-9.,]/g, "").slice(0, 6),
                          }))
                        }
                        keyboardType="numeric"
                        placeholder={method === "percentage" ? "0%" : "0"}
                        placeholderTextColor={colors.inkMuted}
                        style={[
                          styles.splitInput,
                          {
                            color: colors.ink,
                            borderColor: splitError
                              ? colors.coral
                              : colors.mist,
                          },
                        ]}
                      />
                      <Text style={[styles.unit, { color: colors.inkMuted }]}>
                        {method === "percentage" ? "%" : "đ"}
                      </Text>
                    </View>
                  ))}
                  {splitError ? (
                    <Text style={[styles.hint, { color: colors.coral }]}>
                      {splitError}
                    </Text>
                  ) : null}
                </View>
              ) : (
                <View
                  style={[
                    styles.equalHint,
                    { backgroundColor: colors.tideSoft },
                  ]}
                >
                  <Ionicons
                    name="information-circle-outline"
                    size={17}
                    color={colors.tide}
                  />
                  <Text style={[styles.hint, { color: colors.inkMuted }]}>
                    Mỗi người chịu khoảng{" "}
                    {formatMoney(
                      members.length
                        ? Math.floor(totalMinor / members.length)
                        : 0,
                    )}
                    .
                  </Text>
                </View>
              )}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: saving || !canSubmit }}
                disabled={saving || !canSubmit}
                onPress={() => void submit()}
                style={[
                  styles.save,
                  { backgroundColor: colors.tide },
                  (saving || !canSubmit) && styles.disabled,
                ]}
              >
                <Text style={styles.saveText}>
                  {saving
                    ? "Đang lưu…"
                    : initialValue
                      ? "Lưu thay đổi"
                      : "Lưu chi phí"}
                </Text>
              </Pressable>
            </ScrollView>
          </KeyboardAvoidingView>
        </SafeAreaView>
      </Modal>
      <DateRangePicker
        visible={dateOpen}
        mode="single"
        value={{ start: date, end: date }}
        onApply={(value) => setDate(value.start ?? date)}
        onClose={() => setDateOpen(false)}
      />
    </>
  );
}

function DateButton({
  label,
  value,
  colors,
  onPress,
}: {
  label: string;
  value: string;
  colors: AppColors;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.dateField,
        { backgroundColor: colors.paper, borderColor: colors.tide },
      ]}
    >
      <View style={[styles.dateIcon, { backgroundColor: colors.tideSoft }]}>
        <Ionicons name="calendar-outline" size={18} color={colors.tide} />
      </View>
      <View style={styles.dateCopy}>
        <Text style={[styles.label, { color: colors.inkMuted }]}>{label}</Text>
        <Text style={[styles.dateValue, { color: colors.ink }]}>
          {formatDisplayDate(value)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
    </Pressable>
  );
}
function Field({
  label,
  value,
  onChangeText,
  placeholder,
  keyboardType,
  money = false,
  error: externalError,
  colors,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: "numeric" | "default";
  money?: boolean;
  error?: string | null;
  colors: AppColors;
}) {
  const amountWords =
    money && value
      ? (() => {
          try {
            return numberToVietnameseWords(parseVndToMinor(value));
          } catch {
            return "";
          }
        })()
      : "";
  const error = externalError ?? (money ? vndInputError(value) : null);
  return (
    <View style={styles.field}>
      <Text
        style={[
          styles.label,
          { color: error ? colors.coral : colors.inkMuted },
        ]}
      >
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={(input) =>
          onChangeText(money ? formatVndInput(input) : input)
        }
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        keyboardType={keyboardType}
        style={[
          styles.input,
          {
            color: colors.ink,
            borderColor: error ? colors.coral : colors.mist,
          },
        ]}
      />
      {error ? (
        <Text style={[styles.hint, { color: colors.coral }]}>{error}</Text>
      ) : amountWords ? (
        <Text style={[styles.hint, { color: colors.inkMuted }]}>
          {amountWords}
        </Text>
      ) : null}
    </View>
  );
}
const methodOptions = [
  {
    value: "equal" as const,
    label: "Chia đều",
    description: "Mỗi thành viên chịu một phần bằng nhau",
    icon: "git-branch-outline" as keyof typeof Ionicons.glyphMap,
  },
  {
    value: "percentage" as const,
    label: "Theo phần trăm",
    description: "Nhập tỷ lệ cho từng thành viên",
    icon: "pie-chart-outline" as keyof typeof Ionicons.glyphMap,
  },
  {
    value: "custom" as const,
    label: "Tùy chỉnh",
    description: "Nhập số tiền cụ thể",
    icon: "calculator-outline" as keyof typeof Ionicons.glyphMap,
  },
];
const today = () =>
  String(new Date().getFullYear()) +
  "-" +
  String(new Date().getMonth() + 1).padStart(2, "0") +
  "-" +
  String(new Date().getDate()).padStart(2, "0");
const safeMinor = (value: string) => {
  try {
    return value.trim() ? parseVndToMinor(value) : 0;
  } catch {
    return 0;
  }
};
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    alignSelf: "stretch",
    maxHeight: "94%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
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
    minHeight: 65,
    paddingHorizontal: space.lg,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    justifyContent: "space-between",
  },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 18 },
  caption: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: 3,
  },
  body: {
    width: "100%",
    padding: space.lg,
    gap: space.md,
    paddingBottom: space.xxl,
  },
  field: { width: "100%", gap: 6 },
  label: { fontFamily: "BeVietnamPro_500Medium", fontSize: 10 },
  input: {
    width: "100%",
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: space.md,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 13,
  },
  dateField: {
    width: "100%",
    minHeight: 62,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.md,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
  },
  dateIcon: {
    width: 38,
    height: 38,
    flexShrink: 0,
    borderRadius: radius.field,
    alignItems: "center",
    justifyContent: "center",
  },
  dateCopy: {
    flex: 1,
    minWidth: 0,
    marginLeft: space.md,
    marginRight: space.sm,
  },
  dateValue: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 12,
    marginTop: 2,
  },
  splitCard: { width: "100%", gap: space.sm },
  splitRow: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    minHeight: 44,
  },
  member: {
    flex: 1,
    minWidth: 0,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 11,
  },
  splitInput: {
    width: 100,
    flexShrink: 0,
    minHeight: 42,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: space.sm,
    textAlign: "right",
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 12,
  },
  unit: {
    width: 22,
    flexShrink: 0,
    marginLeft: 5,
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
  },
  equalHint: {
    width: "100%",
    minHeight: 42,
    borderRadius: radius.field,
    paddingHorizontal: space.md,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    gap: space.sm,
  },
  hint: {
    flex: 1,
    minWidth: 0,
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
  },
  save: {
    width: "100%",
    minHeight: 50,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginTop: space.sm,
  },
  saveText: { color: "#fff", fontFamily: "BeVietnamPro_700Bold", fontSize: 13 },
  disabled: { opacity: 0.6 },
});
