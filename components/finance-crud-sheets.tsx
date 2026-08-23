import { useEffect, useState, type ReactNode } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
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
import { SelectField, type SelectOption } from "@/components/selection-sheet";
import {
  formatVndInput,
  numberToVietnameseWords,
  parseVndToMinor,
  vndInputError,
} from "@/domain/money";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";
import type {
  FinanceAccount,
  FinanceBudget,
  FinanceCategory,
  BudgetPeriodType,
  BudgetScope,
} from "@/data/finance-context";
import { useDialog } from "@/data/dialog-context";
import { playSound } from "@/lib/sound-effects";

type SheetProps = { visible: boolean; onClose: () => void };

export function AccountSheet({
  visible,
  account,
  onClose,
  onSaved,
}: SheetProps & {
  account?: FinanceAccount;
  onSaved: (params: {
    name: string;
    type: FinanceAccount["type"];
    openingBalanceInput: string;
    creditLimitInput: string;
  }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState("");
  const [type, setType] = useState<FinanceAccount["type"]>("wallet");
  const [balance, setBalance] = useState("");
  const [creditLimit, setCreditLimit] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (visible) {
      setName(account?.name ?? "");
      setType((account?.type as FinanceAccount["type"]) ?? "wallet");
      setBalance(account ? formatVndInput(String(account.openingBalance)) : "");
      setCreditLimit(
        account ? formatVndInput(String(account.creditLimit)) : "",
      );
    }
  }, [account, visible]);
  const nameError =
    name.length > 0 && name.trim().length < 2
      ? "Tên tài khoản cần ít nhất 2 ký tự."
      : null;
  const balanceError = nonNegativeMoneyError(balance);
  const creditLimitError =
    type === "credit_card" ? nonNegativeMoneyError(creditLimit) : null;
  const canSave = name.trim().length >= 2 && !balanceError && !creditLimitError;
  return (
    <CrudSheet
      visible={visible}
      title={account ? "Sửa tài khoản" : "Tài khoản mới"}
      saving={saving}
      disabled={!canSave}
      onClose={onClose}
      onSave={async () => {
        if (!canSave)
          throw new Error(
            nameError ?? balanceError ?? "Nhập đầy đủ thông tin tài khoản.",
          );
        setSaving(true);
        try {
          await onSaved({
            name: name.trim(),
            type,
            openingBalanceInput: balance || "0",
            creditLimitInput: type === "credit_card" ? creditLimit || "0" : "0",
          });
        } finally {
          setSaving(false);
        }
      }}
      colors={colors}
    >
      <Field
        label="Tên tài khoản"
        value={name}
        onChangeText={setName}
        placeholder="Ví hằng ngày"
        error={nameError}
        colors={colors}
      />
      {type === "credit_card" ? (
        <Field
          label="Hạn mức thẻ"
          value={creditLimit}
          onChangeText={setCreditLimit}
          placeholder="20.000.000"
          keyboardType="numeric"
          money
          allowZero
          error={creditLimitError}
          colors={colors}
        />
      ) : null}
      <SelectField
        icon="wallet-outline"
        label="Loại tài khoản"
        value={type}
        options={accountTypeOptions}
        onChange={setType}
      />
      <Field
        label="Số dư ban đầu"
        value={balance}
        onChangeText={setBalance}
        placeholder="0"
        keyboardType="numeric"
        money
        allowZero
        error={balanceError}
        colors={colors}
      />
    </CrudSheet>
  );
}

export function CategorySheet({
  visible,
  category,
  categories = [],
  onClose,
  onSaved,
}: SheetProps & {
  category?: FinanceCategory;
  categories?: FinanceCategory[];
  onSaved: (params: {
    name: string;
    kind: FinanceCategory["kind"];
    icon: string;
    color: string;
    parentId: string | null;
  }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState("");
  const [kind, setKind] = useState<FinanceCategory["kind"]>("expense");
  const [icon, setIcon] = useState("receipt-outline");
  const [color, setColor] = useState("tide");
  const [parentId, setParentId] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (visible) {
      setName(category?.name ?? "");
      setKind(category?.kind ?? "expense");
      setIcon(category?.icon ?? "receipt-outline");
      setColor(category?.color ?? "tide");
      setParentId(category?.parentId ?? "");
    }
  }, [category, visible]);
  const availableIconOptions = iconOptions.some((item) => item.value === icon)
    ? iconOptions
    : [{ value: icon as keyof typeof Ionicons.glyphMap }, ...iconOptions];
  const nameError =
    name.length > 0 && name.trim().length < 2
      ? "Tên danh mục cần ít nhất 2 ký tự."
      : null;
  const canSave = name.trim().length >= 2;
  return (
    <CrudSheet
      visible={visible}
      title={category ? "Sửa danh mục" : "Danh mục mới"}
      saving={saving}
      disabled={!canSave}
      onClose={onClose}
      onSave={async () => {
        if (!canSave)
          throw new Error(nameError ?? "Nhập tên danh mục trước khi lưu.");
        setSaving(true);
        try {
          await onSaved({
            name: name.trim(),
            kind,
            icon,
            color,
            parentId: parentId || null,
          });
        } finally {
          setSaving(false);
        }
      }}
      colors={colors}
    >
      <Field
        label="Tên danh mục"
        value={name}
        onChangeText={setName}
        placeholder="Ví dụ: Học tập"
        error={nameError}
        colors={colors}
      />
      <SelectField
        icon="options-outline"
        label="Loại giao dịch"
        value={kind}
        options={categoryKindOptions}
        onChange={setKind}
      />
      <SelectField
        icon="git-branch-outline"
        label="Danh mục cha (tùy chọn)"
        value={parentId || "none"}
        options={[
          { value: "none", label: "Không có danh mục cha" },
          ...categories
            .filter(
              (item) =>
                item.id !== category?.id &&
                item.kind === kind &&
                !item.parentId,
            )
            .map((item) => ({
              value: item.id,
              label: item.name,
              icon: item.icon as keyof typeof Ionicons.glyphMap,
            })),
        ]}
        onChange={(value) => setParentId(value === "none" ? "" : value)}
      />
      <Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>
        Màu danh mục
      </Text>
      <View style={styles.colorGrid}>
        {categoryColorOptions.map((option) => (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityLabel={option.label}
            accessibilityState={{ checked: color === option.value }}
            onPress={() => setColor(option.value)}
            style={[
              styles.colorOption,
              {
                backgroundColor: option.hex,
                borderColor:
                  color === option.value ? colors.ink : "transparent",
              },
            ]}
          >
            {color === option.value ? (
              <Ionicons name="checkmark" size={17} color="#FFFFFF" />
            ) : null}
          </Pressable>
        ))}
      </View>
      <Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>
        Biểu tượng
      </Text>
      <View style={styles.iconGrid}>
        {availableIconOptions.map((option) => (
          <Pressable
            key={option.value}
            accessibilityRole="radio"
            accessibilityState={{ checked: icon === option.value }}
            onPress={() => setIcon(option.value)}
            style={[
              styles.iconOption,
              {
                backgroundColor:
                  icon === option.value ? colors.tideSoft : colors.paper,
                borderColor: icon === option.value ? colors.tide : colors.mist,
              },
            ]}
          >
            <Ionicons
              name={option.value}
              size={20}
              color={icon === option.value ? colors.tide : colors.inkMuted}
            />
          </Pressable>
        ))}
      </View>
    </CrudSheet>
  );
}

export function BudgetSheet({
  visible,
  budget,
  categories,
  onClose,
  onSaved,
}: SheetProps & {
  budget?: FinanceBudget;
  categories: FinanceCategory[];
  onSaved: (params: {
    categoryId: string | null;
    scope: BudgetScope;
    periodType: BudgetPeriodType;
    limitInput: string;
    periodStart: string;
    periodEnd: string;
    rolloverEnabled: boolean;
    autoRenew: boolean;
  }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [categoryId, setCategoryId] = useState("");
  const [scope, setScope] = useState<BudgetScope>("category");
  const [periodType, setPeriodType] = useState<BudgetPeriodType>("monthly");
  const [limit, setLimit] = useState("");
  const [start, setStart] = useState(isoDate());
  const [end, setEnd] = useState(
    isoDate(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0)),
  );
  const [rolloverEnabled, setRolloverEnabled] = useState(false);
  const [autoRenew, setAutoRenew] = useState(false);
  const [saving, setSaving] = useState(false);
  const [dateTarget, setDateTarget] = useState<"start" | "end" | null>(null);
  useEffect(() => {
    if (visible) {
      setCategoryId(
        budget?.categoryId ??
          categories.find((item) => item.kind === "expense")?.id ??
          "",
      );
      setScope(budget?.scope ?? "category");
      setPeriodType(budget?.periodType ?? "monthly");
      setLimit(budget ? formatVndInput(String(budget.limit)) : "");
      const defaultRange = budgetPresetRange("monthly");
      setStart(budget?.periodStart ?? defaultRange.start);
      setEnd(budget?.periodEnd ?? defaultRange.end);
      setRolloverEnabled(Boolean(budget?.rolloverEnabled));
      setAutoRenew(Boolean(budget?.autoRenew));
    }
  }, [budget, categories, visible]);
  const options: SelectOption<string>[] = categories
    .filter((item) => item.kind === "expense")
    .map((item) => ({
      value: item.id,
      label: item.name,
      icon: item.icon as keyof typeof Ionicons.glyphMap,
    }));
  const limitError = vndInputError(limit);
  const dateError =
    end < start ? "Ngày kết thúc phải từ ngày bắt đầu trở đi." : null;
  const canSave =
    (scope === "total" || Boolean(categoryId)) &&
    safeMinor(limit) > 0 &&
    !limitError &&
    !dateError;
  const changePeriodType = (next: BudgetPeriodType) => {
    setPeriodType(next);
    if (next === "custom") return;
    const range = budgetPresetRange(next);
    setStart(range.start);
    setEnd(range.end);
  };
  return (
    <>
      <CrudSheet
        visible={visible}
        title={budget ? "Sửa ngân sách" : "Ngân sách mới"}
        saving={saving}
        disabled={!canSave}
        onClose={onClose}
        onSave={async () => {
          if (!canSave)
            throw new Error(
              limitError ?? dateError ?? "Chọn phạm vi và nhập hạn mức hợp lệ.",
            );
          setSaving(true);
          try {
            await onSaved({
              categoryId: scope === "total" ? null : categoryId,
              scope,
              periodType,
              limitInput: limit,
              periodStart: start,
              periodEnd: end,
              rolloverEnabled,
              autoRenew,
            });
          } finally {
            setSaving(false);
          }
        }}
        colors={colors}
      >
        <SelectField
          icon="layers-outline"
          label="Phạm vi"
          value={scope}
          options={budgetScopeOptions}
          onChange={setScope}
        />
        {scope === "category" ? (
          <SelectField
            icon="pie-chart-outline"
            label="Danh mục"
            value={categoryId}
            options={options}
            onChange={setCategoryId}
          />
        ) : (
          <View
            style={[styles.scopeNotice, { backgroundColor: colors.tideSoft }]}
          >
            <Ionicons name="wallet-outline" size={19} color={colors.tide} />
            <View style={styles.switchCopy}>
              <Text style={[styles.switchTitle, { color: colors.ink }]}>
                Tổng chi tiêu
              </Text>
              <Text style={[styles.switchBody, { color: colors.inkMuted }]}>
                Tính mọi khoản chi trong kỳ, không phụ thuộc danh mục.
              </Text>
            </View>
          </View>
        )}
        <SelectField
          icon="calendar-number-outline"
          label="Loại kỳ"
          value={periodType}
          options={budgetPeriodOptions}
          onChange={changePeriodType}
        />
        <Field
          label="Hạn mức"
          value={limit}
          onChangeText={setLimit}
          placeholder="2.000.000"
          keyboardType="numeric"
          money
          error={limitError}
          colors={colors}
        />
        <DateButton
          label="Ngày bắt đầu"
          value={start}
          colors={colors}
          onPress={() => setDateTarget("start")}
        />
        <DateButton
          label="Ngày kết thúc"
          value={end}
          colors={colors}
          onPress={() => setDateTarget("end")}
        />
        {dateError ? (
          <Text style={[styles.amountWords, { color: colors.coral }]}>
            {dateError}
          </Text>
        ) : null}
        <View style={styles.switchRow}>
          <View style={styles.switchCopy}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Mang phần dư sang kỳ sau
            </Text>
            <Text style={[styles.switchBody, { color: colors.inkMuted }]}>
              Tiền chưa dùng sẽ cộng vào hạn mức kỳ tiếp theo.
            </Text>
          </View>
          <Switch
            value={rolloverEnabled}
            onValueChange={setRolloverEnabled}
            trackColor={{ false: colors.mist, true: colors.tideSoft }}
            thumbColor={rolloverEnabled ? colors.tide : colors.inkMuted}
          />
        </View>
        <View style={styles.switchRow}>
          <View style={styles.switchCopy}>
            <Text style={[styles.switchTitle, { color: colors.ink }]}>
              Tự tạo kỳ tiếp theo
            </Text>
            <Text style={[styles.switchBody, { color: colors.inkMuted }]}>
              Worker nền sao chép hạn mức khi kỳ hiện tại kết thúc.
            </Text>
          </View>
          <Switch
            value={autoRenew}
            onValueChange={setAutoRenew}
            trackColor={{ false: colors.mist, true: colors.tideSoft }}
            thumbColor={autoRenew ? colors.tide : colors.inkMuted}
          />
        </View>
      </CrudSheet>
      <DateRangePicker
        visible={dateTarget !== null}
        mode="single"
        value={{
          start: dateTarget === "start" ? start : end,
          end: dateTarget === "start" ? start : end,
        }}
        onApply={(value) => {
          if (dateTarget === "start") setStart(value.start ?? start);
          else if (dateTarget === "end") setEnd(value.start ?? end);
          setPeriodType("custom");
        }}
        onClose={() => setDateTarget(null)}
      />
    </>
  );
}

function CrudSheet({
  visible,
  title,
  saving,
  disabled = false,
  onClose,
  onSave,
  children,
  colors,
}: {
  visible: boolean;
  title: string;
  saving: boolean;
  disabled?: boolean;
  onClose: () => void;
  onSave: () => Promise<void>;
  children: ReactNode;
  colors: ReturnType<typeof useTheme>["colors"];
}) {
  const { showDialog } = useDialog();
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  const handleSave = async () => {
    try {
      await onSave();
    } catch (error) {
      showDialog({
        title: "Chưa thể lưu",
        message:
          error instanceof Error
            ? error.message
            : "Vui lòng kiểm tra lại dữ liệu rồi thử lại.",
        tone: "danger",
        icon: "alert-circle-outline",
      });
    }
  };
  return (
    <Modal
      transparent
      visible={visible}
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
          style={[styles.sheet, { backgroundColor: colors.surface }]}
        >
          <View style={[styles.handle, { backgroundColor: colors.mist }]} />
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
            <Pressable accessibilityRole="button" onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.ink} />
            </Pressable>
          </View>
          <ScrollView
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
            contentContainerStyle={styles.body}
          >
            {children}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: saving || disabled }}
              disabled={saving || disabled}
              onPress={() => void handleSave()}
              style={[
                styles.save,
                { backgroundColor: colors.tide },
                (saving || disabled) && styles.disabled,
              ]}
            >
              <Text style={styles.saveText}>
                {saving ? "Đang lưu…" : "Lưu thay đổi"}
              </Text>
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
  keyboardType,
  money = false,
  allowZero = false,
  error: externalError,
  colors,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  keyboardType?: "numeric" | "default";
  money?: boolean;
  allowZero?: boolean;
  error?: string | null;
  colors: ReturnType<typeof useTheme>["colors"];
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
  const error =
    externalError ??
    (money
      ? allowZero
        ? nonNegativeMoneyError(value)
        : vndInputError(value)
      : null);
  return (
    <View style={styles.field}>
      <Text
        style={[
          styles.fieldLabel,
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
        <Text style={[styles.amountWords, { color: colors.coral }]}>
          {error}
        </Text>
      ) : amountWords ? (
        <Text style={[styles.amountWords, { color: colors.inkMuted }]}>
          {amountWords}
        </Text>
      ) : null}
    </View>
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
  colors: ReturnType<typeof useTheme>["colors"];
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
        <Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>
          {label}
        </Text>
        <Text style={[styles.dateValue, { color: colors.ink }]}>
          {formatDisplayDate(value)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
    </Pressable>
  );
}
const accountTypeOptions: SelectOption<FinanceAccount["type"]>[] = [
  { value: "wallet", label: "Ví điện tử", icon: "wallet-outline" },
  { value: "bank", label: "Ngân hàng", icon: "business-outline" },
  { value: "cash", label: "Tiền mặt", icon: "cash-outline" },
  { value: "credit_card", label: "Thẻ tín dụng", icon: "card-outline" },
];
const categoryColorOptions = [
  { value: "tide", label: "Xanh ngọc", hex: "#0F766E" },
  { value: "coral", label: "San hô", hex: "#EF5B5B" },
  { value: "amber", label: "Hổ phách", hex: "#B7791F" },
  { value: "blue", label: "Xanh dương", hex: "#3267B1" },
  { value: "violet", label: "Tím", hex: "#7356A8" },
  { value: "slate", label: "Xám xanh", hex: "#52606D" },
] as const;
const categoryKindOptions: SelectOption<FinanceCategory["kind"]>[] = [
  { value: "expense", label: "Khoản chi", icon: "arrow-down-outline" },
  { value: "income", label: "Khoản thu", icon: "arrow-up-outline" },
  { value: "transfer", label: "Chuyển khoản", icon: "swap-horizontal-outline" },
];
const budgetScopeOptions: SelectOption<BudgetScope>[] = [
  { value: "category", label: "Theo danh mục", icon: "pie-chart-outline" },
  { value: "total", label: "Tổng chi tiêu", icon: "wallet-outline" },
];
const budgetPeriodOptions: SelectOption<BudgetPeriodType>[] = [
  { value: "daily", label: "Hằng ngày", icon: "today-outline" },
  { value: "weekly", label: "Hằng tuần", icon: "calendar-outline" },
  { value: "monthly", label: "Hằng tháng", icon: "calendar-number-outline" },
  { value: "custom", label: "Tùy chỉnh", icon: "options-outline" },
];
const iconOptions: { value: keyof typeof Ionicons.glyphMap }[] = (
  [
    "restaurant-outline",
    "car-outline",
    "home-outline",
    "bag-handle-outline",
    "medkit-outline",
    "briefcase-outline",
    "school-outline",
    "game-controller-outline",
    "receipt-outline",
    "gift-outline",
  ] as const
).map((value) => ({ value }));
const isoDate = (date = new Date()) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const budgetPresetRange = (type: Exclude<BudgetPeriodType, "custom">) => {
  const now = new Date();
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const end = new Date(start);
  if (type === "weekly") {
    const mondayOffset = (start.getDay() + 6) % 7;
    start.setDate(start.getDate() - mondayOffset);
    end.setTime(start.getTime());
    end.setDate(end.getDate() + 6);
  } else if (type === "monthly") {
    start.setDate(1);
    end.setFullYear(start.getFullYear(), start.getMonth() + 1, 0);
  }
  return { start: isoDate(start), end: isoDate(end) };
};
const safeMinor = (value: string) => {
  try {
    return parseVndToMinor(value);
  } catch {
    return 0;
  }
};
const nonNegativeMoneyError = (value: string) => {
  if (!value.trim()) return null;
  const digits = value.replace(/\D/g, "");
  if (!digits) return "Chỉ nhập chữ số cho số tiền.";
  return Number.isSafeInteger(Number(digits))
    ? null
    : "Số tiền vượt quá giới hạn cho phép.";
};
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    alignSelf: "stretch",
    maxHeight: "88%",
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
    minHeight: 58,
    paddingHorizontal: space.lg,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    justifyContent: "space-between",
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 18,
  },
  body: {
    width: "100%",
    padding: space.lg,
    gap: space.sm,
    paddingBottom: space.xxl,
  },
  field: { width: "100%", gap: 6 },
  fieldLabel: { fontFamily: "BeVietnamPro_500Medium", fontSize: 10 },
  input: {
    width: "100%",
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: space.md,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 13,
  },
  amountWords: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 15,
    marginTop: -2,
  },
  iconGrid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.sm,
    paddingVertical: space.xs,
  },
  colorGrid: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    gap: space.md,
    paddingVertical: space.xs,
  },
  colorOption: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  iconOption: {
    width: 44,
    height: 44,
    borderRadius: radius.field,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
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
  switchRow: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: space.sm,
  },
  scopeNotice: {
    width: "100%",
    minHeight: 62,
    borderRadius: radius.card,
    padding: space.md,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    gap: space.md,
  },
  switchCopy: { flex: 1, minWidth: 0, paddingRight: space.md },
  switchTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  switchBody: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 9,
    lineHeight: 14,
    marginTop: 2,
  },
  save: {
    width: "100%",
    minHeight: 50,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginTop: space.md,
  },
  saveText: { color: "#fff", fontFamily: "BeVietnamPro_700Bold", fontSize: 13 },
  disabled: { opacity: 0.6 },
});
