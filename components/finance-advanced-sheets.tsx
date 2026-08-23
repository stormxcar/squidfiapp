import { useEffect, useMemo, useState, type ReactNode } from "react";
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
import type { FinanceAccount, FinanceCategory } from "@/data/finance-context";
import {
  formatVndInput,
  numberToVietnameseWords,
  parseVndToMinor,
  vndInputError,
} from "@/domain/money";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { playSound } from "@/lib/sound-effects";

const todayIso = () => {
  const date = new Date();
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
};

export function ReconcileAccountSheet({
  visible,
  account,
  categories,
  onClose,
  onSave,
}: {
  visible: boolean;
  account: FinanceAccount | null;
  categories: FinanceCategory[];
  onClose: () => void;
  onSave: (payload: {
    actual: string;
    categoryId: string;
    occurredOn: string;
    note: string;
  }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [actual, setActual] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [occurredOn, setOccurredOn] = useState(todayIso());
  const [note, setNote] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (visible && account) {
      setActual(
        formatVndInput(
          String(
            account.type === "credit_card"
              ? Math.abs(Math.min(0, account.currentBalance))
              : Math.max(0, account.currentBalance),
          ),
        ),
      );
      setOccurredOn(todayIso());
      setNote("");
      setCategoryId("");
    }
  }, [account, visible]);
  if (!account) return null;
  const amountError = vndInputError(actual);
  let parsed = 0;
  try {
    parsed = parseVndToMinor(actual || "0");
  } catch {}
  const targetBalance = account.type === "credit_card" ? -parsed : parsed;
  const difference = targetBalance - account.currentBalance;
  const neededKind = difference >= 0 ? "income" : "expense";
  const options = categories
    .filter((item) => item.kind === neededKind)
    .map((item) => ({
      value: item.id,
      label: item.name,
      icon: item.icon as keyof typeof Ionicons.glyphMap,
    }));
  const effectiveCategory = options.some((item) => item.value === categoryId)
    ? categoryId
    : (options[0]?.value ?? "");
  const canSave =
    !amountError && difference !== 0 && Boolean(effectiveCategory);
  return (
    <>
      <Sheet
        visible={visible}
        title="Đối soát số dư"
        onClose={onClose}
        disabled={!canSave || saving}
        onSave={async () => {
          setSaving(true);
          try {
            await onSave({
              actual,
              categoryId: effectiveCategory,
              occurredOn,
              note,
            });
            onClose();
          } finally {
            setSaving(false);
          }
        }}
        colors={colors}
      >
        <View style={styles.summary}>
          <Text style={styles.summaryLabel}>
            {account.type === "credit_card"
              ? "Dư nợ trên ứng dụng"
              : "Số dư trên ứng dụng"}
          </Text>
          <Text style={styles.summaryValue}>
            {(account.type === "credit_card"
              ? Math.abs(Math.min(0, account.currentBalance))
              : account.currentBalance
            ).toLocaleString("vi-VN")}{" "}
            đ
          </Text>
        </View>
        <Field
          label={
            account.type === "credit_card" ? "Dư nợ thực tế" : "Số dư thực tế"
          }
          value={actual}
          onChangeText={(value) => setActual(formatVndInput(value))}
          error={amountError}
          colors={colors}
        />
        <Text
          style={[
            styles.helper,
            {
              color:
                difference === 0
                  ? colors.inkMuted
                  : difference > 0
                    ? colors.tide
                    : colors.coral,
            },
          ]}
        >
          {difference === 0
            ? "Số dư đã khớp."
            : `${difference > 0 ? "Tăng" : "Giảm"} ${Math.abs(difference).toLocaleString("vi-VN")} đ (${numberToVietnameseWords(Math.abs(difference))})`}
        </Text>
        <SelectField
          icon="pricetag-outline"
          label={`Danh mục điều chỉnh ${neededKind === "income" ? "thu" : "chi"}`}
          value={effectiveCategory}
          options={options}
          onChange={setCategoryId}
        />
        <Pressable onPress={() => setDateOpen(true)} style={styles.date}>
          <View>
            <Text style={styles.label}>Ngày đối soát</Text>
            <Text style={styles.dateValue}>
              {formatDisplayDate(occurredOn)}
            </Text>
          </View>
          <Ionicons name="calendar-outline" size={19} color={colors.tide} />
        </Pressable>
        <Field
          label="Ghi chú"
          value={note}
          onChangeText={setNote}
          placeholder="Ví dụ: Kiểm tra sao kê cuối tháng"
          colors={colors}
        />
      </Sheet>
      <DateRangePicker
        visible={dateOpen}
        mode="single"
        value={{ start: occurredOn, end: occurredOn }}
        onApply={(value) => value.start && setOccurredOn(value.start)}
        onClose={() => setDateOpen(false)}
      />
    </>
  );
}

export function MergeCategorySheet({
  visible,
  source,
  categories,
  onClose,
  onSave,
}: {
  visible: boolean;
  source: FinanceCategory | null;
  categories: FinanceCategory[];
  onClose: () => void;
  onSave: (targetId: string) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [target, setTarget] = useState("");
  const [saving, setSaving] = useState(false);
  const options = useMemo(
    () =>
      categories
        .filter(
          (item) =>
            source &&
            item.id !== source.id &&
            item.kind === source.kind &&
            !item.archived,
        )
        .map((item) => ({
          value: item.id,
          label: item.name,
          icon: item.icon as keyof typeof Ionicons.glyphMap,
        })),
    [categories, source],
  );
  useEffect(() => {
    if (visible) setTarget(options[0]?.value ?? "");
  }, [options, visible]);
  if (!source) return null;
  return (
    <Sheet
      visible={visible}
      title="Gộp danh mục"
      onClose={onClose}
      disabled={!target || saving}
      onSave={async () => {
        setSaving(true);
        try {
          await onSave(target);
          onClose();
        } finally {
          setSaving(false);
        }
      }}
      colors={colors}
    >
      <Text
        style={{
          color: colors.inkMuted,
          fontFamily: "BeVietnamPro_400Regular",
          fontSize: 10,
          lineHeight: 16,
        }}
      >
        Giao dịch, ngân sách và lịch định kỳ của “{source.name}” sẽ chuyển sang
        danh mục đích. Danh mục nguồn được lưu trữ.
      </Text>
      <SelectField
        icon="git-merge-outline"
        label="Danh mục đích"
        value={target}
        options={options}
        onChange={setTarget}
      />
    </Sheet>
  );
}

export function MerchantSheet({
  visible,
  categories,
  onClose,
  onSave,
}: {
  visible: boolean;
  categories: FinanceCategory[];
  onClose: () => void;
  onSave: (name: string, categoryId: string | null) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (visible) {
      setName("");
      setCategoryId("");
    }
  }, [visible]);
  const error =
    name.length > 0 && name.trim().length < 2
      ? "Tên cần ít nhất 2 ký tự."
      : null;
  return (
    <Sheet
      visible={visible}
      title="Merchant mới"
      onClose={onClose}
      disabled={name.trim().length < 2 || saving}
      onSave={async () => {
        setSaving(true);
        try {
          await onSave(name.trim(), categoryId || null);
          onClose();
        } finally {
          setSaving(false);
        }
      }}
      colors={colors}
    >
      <Field
        label="Tên cửa hàng hoặc người nhận"
        value={name}
        onChangeText={setName}
        placeholder="Ví dụ: Highlands Coffee"
        error={error}
        colors={colors}
      />
      <SelectField
        icon="pricetag-outline"
        label="Danh mục mặc định (tùy chọn)"
        value={categoryId || "none"}
        options={[
          { value: "none", label: "Chưa chọn" },
          ...categories
            .filter((item) => item.kind === "expense")
            .map((item) => ({
              value: item.id,
              label: item.name,
              icon: item.icon as keyof typeof Ionicons.glyphMap,
            })),
        ]}
        onChange={(value) => setCategoryId(value === "none" ? "" : value)}
      />
    </Sheet>
  );
}

function Sheet({
  visible,
  title,
  onClose,
  onSave,
  disabled,
  colors,
  children,
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  onSave: () => Promise<void>;
  disabled: boolean;
  colors: AppColors;
  children: ReactNode;
}) {
  const styles = useMemo(() => createStyles(colors), [colors]);
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView
        edges={["bottom"]}
        style={[styles.overlay, { backgroundColor: colors.overlay }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.sheet}
        >
          <View style={styles.handle} />
          <View style={styles.head}>
            <Text style={styles.title}>{title}</Text>
            <Pressable onPress={onClose} style={styles.close}>
              <Ionicons name="close" size={21} color={colors.ink} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
          >
            {children}
            <Pressable
              disabled={disabled}
              onPress={() => void onSave()}
              style={[styles.save, disabled && styles.disabled]}
            >
              <Text style={styles.saveText}>Xác nhận</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}
function Field({
  label,
  value,
  onChangeText,
  placeholder,
  error,
  colors,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  error?: string | null;
  colors: AppColors;
}) {
  const styles = useMemo(() => createStyles(colors), [colors]);
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        keyboardType={/Số dư|Dư nợ/.test(label) ? "numeric" : "default"}
        style={[styles.input, error && { borderColor: colors.coral }]}
      />
      {error ? (
        <Text style={[styles.helper, { color: colors.coral }]}>{error}</Text>
      ) : null}
    </View>
  );
}
const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    overlay: { flex: 1, justifyContent: "flex-end" },
    sheet: {
      maxHeight: "90%",
      backgroundColor: colors.surface,
      borderTopLeftRadius: 26,
      borderTopRightRadius: 26,
    },
    handle: {
      width: 40,
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.mist,
      alignSelf: "center",
      marginTop: 10,
    },
    head: {
      minHeight: 62,
      paddingHorizontal: space.lg,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    title: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 18,
    },
    close: {
      width: 40,
      height: 40,
      alignItems: "center",
      justifyContent: "center",
    },
    body: {
      padding: space.lg,
      paddingTop: 0,
      paddingBottom: space.xxl,
      gap: space.md,
    },
    field: { gap: 6 },
    label: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 10,
    },
    input: {
      minHeight: 48,
      borderWidth: 1,
      borderColor: colors.mist,
      borderRadius: radius.field,
      paddingHorizontal: space.md,
      color: colors.ink,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 12,
    },
    helper: {
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      lineHeight: 14,
    },
    summary: {
      paddingVertical: space.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.mist,
    },
    summaryLabel: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
    },
    summaryValue: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 20,
      marginTop: 4,
    },
    date: {
      minHeight: 58,
      paddingHorizontal: space.md,
      borderWidth: 1,
      borderColor: colors.mist,
      borderRadius: radius.field,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    dateValue: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 12,
      marginTop: 3,
    },
    save: {
      minHeight: 49,
      borderRadius: radius.pill,
      backgroundColor: colors.tide,
      alignItems: "center",
      justifyContent: "center",
      marginTop: space.sm,
    },
    saveText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 12,
    },
    disabled: { opacity: 0.45 },
  });
