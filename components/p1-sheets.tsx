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
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import {
  formatVndInput,
  numberToVietnameseWords,
  parseVndToMinor,
  vndInputError,
} from "@/domain/money";
import type { FinanceAccount, FinanceCategory } from "@/data/finance-context";
import { useDialog } from "@/data/dialog-context";
import { debtPaymentError } from "@/domain/personal-debt";
import { playSound } from "@/lib/sound-effects";

type SheetProps = { visible: boolean; onClose: () => void };
type Goal = {
  id: string;
  name: string;
  target_minor: number;
  current_minor: number;
  target_date: string | null;
};
type Debt = {
  id: string;
  direction: "owed_to_me" | "i_owe";
  counterparty_name: string;
  amount_minor: number;
  due_on: string | null;
  note: string;
  status: "open" | "partial" | "settled";
  reminder_enabled: boolean;
};
type Recurring = {
  id: string;
  title: string;
  amount_minor: number;
  account_id: string;
  category_id: string | null;
  kind: "expense" | "income";
  recurrence_rule: "daily" | "weekly" | "monthly" | "quarterly" | "yearly";
  next_run_on: string;
  note: string;
  is_active: boolean;
};

function Sheet({
  visible,
  title,
  onClose,
  children,
  onSave,
  saveLabel = "Lưu",
  disabled = false,
}: SheetProps & {
  title: string;
  children: ReactNode;
  onSave: () => Promise<void>;
  saveLabel?: string;
  disabled?: boolean;
}) {
  const { colors } = useTheme();
  const { showDialog } = useDialog();
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  const submit = async () => {
    setSaving(true);
    try {
      await onSave();
    } catch (error) {
      showDialog({
        title: "Chưa thể lưu",
        message: error instanceof Error ? error.message : "Vui lòng thử lại.",
        tone: "danger",
        icon: "alert-circle-outline",
      });
    } finally {
      setSaving(false);
    }
  };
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
          style={[styles.sheet, { backgroundColor: colors.surface }]}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={styles.head}>
            <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.inkMuted} />
            </Pressable>
          </View>
          <ScrollView
            contentContainerStyle={styles.body}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
          >
            {children}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: saving || disabled }}
              disabled={saving || disabled}
              onPress={() => void submit()}
              style={[
                styles.primary,
                {
                  backgroundColor: colors.tide,
                  opacity: saving || disabled ? 0.5 : 1,
                },
              ]}
            >
              <Text style={styles.primaryText}>
                {saving ? "Đang lưu…" : saveLabel}
              </Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

export function GoalSheet({
  visible,
  goal,
  onClose,
  onSaved,
}: SheetProps & {
  goal?: Goal;
  onSaved: (payload: {
    name: string;
    targetMinor: number;
    targetDate: string | null;
    currentMinor?: number;
  }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [name, setName] = useState("");
  const [target, setTarget] = useState("");
  const [current, setCurrent] = useState("");
  const [date, setDate] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  useEffect(() => {
    if (visible) {
      setName(goal?.name ?? "");
      setTarget(goal ? formatVndInput(String(goal.target_minor)) : "");
      setCurrent(goal ? formatVndInput(String(goal.current_minor)) : "");
      setDate(goal?.target_date ?? "");
    }
  }, [goal, visible]);
  const nameError =
    name.length > 0 && name.trim().length < 2
      ? "Tên mục tiêu cần ít nhất 2 ký tự."
      : null;
  const targetError = vndInputError(target);
  const currentError = optionalMoneyError(current);
  const canSave =
    name.trim().length >= 2 && Boolean(target) && !targetError && !currentError;
  return (
    <>
      <Sheet
        visible={visible}
        title={goal ? "Sửa mục tiêu" : "Mục tiêu tiết kiệm mới"}
        onClose={onClose}
        disabled={!canSave}
        onSave={async () => {
          const targetMinor = parseVndToMinor(target);
          if (name.trim().length < 2 || targetMinor <= 0)
            throw new Error("Nhập tên và số tiền mục tiêu hợp lệ");
          await onSaved({
            name: name.trim(),
            targetMinor,
            targetDate: date || null,
            currentMinor: parseOptionalMoney(current),
          });
          onClose();
        }}
      >
        <Field
          label="Tên mục tiêu"
          value={name}
          onChangeText={setName}
          placeholder="Ví dụ: Quỹ dự phòng"
          error={nameError}
          colors={colors}
        />
        <Field
          label="Số tiền cần đạt"
          value={target}
          onChangeText={setTarget}
          placeholder="20.000.000"
          keyboardType="numeric"
          error={targetError}
          colors={colors}
        />
        <Field
          label="Đã có sẵn"
          value={current}
          onChangeText={setCurrent}
          placeholder="0"
          keyboardType="numeric"
          error={currentError}
          colors={colors}
        />
        <DateButton
          label="Ngày đích"
          value={date || null}
          colors={colors}
          onPress={() => setDateOpen(true)}
        />
      </Sheet>
      <DateRangePicker
        visible={dateOpen}
        mode="single"
        value={{ start: date || null, end: date || null }}
        onApply={(value) => setDate(value.start ?? "")}
        onClose={() => setDateOpen(false)}
      />
    </>
  );
}

export function GoalContributionSheet({
  visible,
  goal,
  onClose,
  onSaved,
}: SheetProps & {
  goal?: Goal;
  onSaved: (amountMinor: number, note: string) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  useEffect(() => {
    if (visible) {
      setAmount("");
      setNote("");
    }
  }, [visible]);
  const amountError = vndInputError(amount);
  return (
    <Sheet
      visible={visible}
      title={`Thêm vào ${goal?.name ?? "mục tiêu"}`}
      onClose={onClose}
      disabled={!amount || Boolean(amountError)}
      onSave={async () => {
        const amountMinor = parseVndToMinor(amount);
        if (amountMinor <= 0) throw new Error("Khoản đóng góp phải lớn hơn 0");
        await onSaved(amountMinor, note.trim());
        onClose();
      }}
    >
      <Field
        label="Số tiền đóng góp"
        value={amount}
        onChangeText={setAmount}
        placeholder="500.000"
        keyboardType="numeric"
        error={amountError}
        colors={colors}
      />
      <Field
        label="Ghi chú"
        value={note}
        onChangeText={setNote}
        placeholder="Tiết kiệm từ lương"
        colors={colors}
      />
    </Sheet>
  );
}

export function DebtSheet({
  visible,
  debt,
  onClose,
  onSaved,
}: SheetProps & {
  debt?: Debt;
  onSaved: (payload: {
    direction: Debt["direction"];
    counterpartyName: string;
    amountMinor: number;
    dueOn: string | null;
    note: string;
    reminderEnabled: boolean;
  }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [direction, setDirection] = useState<Debt["direction"]>("owed_to_me");
  const [person, setPerson] = useState("");
  const [amount, setAmount] = useState("");
  const [due, setDue] = useState("");
  const [note, setNote] = useState("");
  const [reminderEnabled, setReminderEnabled] = useState(true);
  const [dateOpen, setDateOpen] = useState(false);
  useEffect(() => {
    if (visible) {
      setDirection(debt?.direction ?? "owed_to_me");
      setPerson(debt?.counterparty_name ?? "");
      setAmount(debt ? formatVndInput(String(debt.amount_minor)) : "");
      setDue(debt?.due_on ?? "");
      setNote(debt?.note ?? "");
      setReminderEnabled(debt?.reminder_enabled ?? true);
    }
  }, [debt, visible]);
  const personError =
    person.length > 0 && person.trim().length < 2
      ? "Tên người liên quan cần ít nhất 2 ký tự."
      : null;
  const amountError = vndInputError(amount);
  const canSave = person.trim().length >= 2 && Boolean(amount) && !amountError;
  return (
    <>
      <Sheet
        visible={visible}
        title={debt ? "Sửa khoản nợ" : "Khoản nợ mới"}
        onClose={onClose}
        disabled={!canSave}
        onSave={async () => {
          const amountMinor = parseVndToMinor(amount);
          if (person.trim().length < 2 || amountMinor <= 0)
            throw new Error("Nhập người liên quan và số tiền hợp lệ");
          await onSaved({
            direction,
            counterpartyName: person.trim(),
            amountMinor,
            dueOn: due || null,
            note: note.trim(),
            reminderEnabled,
          });
          onClose();
        }}
      >
        <Text style={[styles.label, { color: colors.inkMuted }]}>
          Chiều khoản nợ
        </Text>
        <View style={styles.chips}>
          {(
            [
              { value: "owed_to_me", label: "Họ nợ tôi" },
              { value: "i_owe", label: "Tôi đang nợ" },
            ] as const
          ).map((item) => (
            <Pressable
              key={item.value}
              onPress={() => setDirection(item.value)}
              style={[
                styles.chip,
                {
                  borderColor:
                    direction === item.value ? colors.tide : colors.mist,
                  backgroundColor:
                    direction === item.value ? colors.tideSoft : colors.paper,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color:
                      direction === item.value ? colors.tide : colors.inkMuted,
                  },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Field
          label="Tên người liên quan"
          value={person}
          onChangeText={setPerson}
          placeholder="Nguyễn Minh"
          error={personError}
          colors={colors}
        />
        <Field
          label="Số tiền"
          value={amount}
          onChangeText={setAmount}
          placeholder="500.000"
          keyboardType="numeric"
          error={amountError}
          colors={colors}
        />
        <DateButton
          label="Hạn trả"
          value={due || null}
          colors={colors}
          onPress={() => setDateOpen(true)}
        />
        <Field
          label="Ghi chú"
          value={note}
          onChangeText={setNote}
          placeholder="Tiền ăn trưa"
          colors={colors}
        />
        <View style={styles.switchRow}><View style={styles.switchCopy}><Text style={[styles.switchTitle, { color: colors.ink }]}>Nhắc khi sắp đến hạn</Text><Text style={[styles.switchBody, { color: colors.inkMuted }]}>Hiện trong trung tâm thông báo và push khi thiết bị đã đăng ký.</Text></View><Switch value={reminderEnabled} onValueChange={setReminderEnabled} trackColor={{ false: colors.mist, true: colors.tideSoft }} thumbColor={reminderEnabled ? colors.tide : colors.inkMuted} /></View>
      </Sheet>
      <DateRangePicker
        visible={dateOpen}
        mode="single"
        value={{ start: due || null, end: due || null }}
        onApply={(value) => setDue(value.start ?? "")}
        onClose={() => setDateOpen(false)}
      />
    </>
  );
}

export function DebtPaymentSheet({ visible, debtName, direction, remainingMinor, accounts, categories, onClose, onSaved }: SheetProps & {
  debtName: string;
  direction: "owed_to_me" | "i_owe";
  remainingMinor: number;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  onSaved: (payload: { amountMinor: number; paidOn: string; note: string; createTransaction: boolean; accountId: string | null; categoryId: string | null }) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [amount, setAmount] = useState("");
  const [paidOn, setPaidOn] = useState(new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [createTransaction, setCreateTransaction] = useState(true);
  const [accountId, setAccountId] = useState("");
  const expectedKind = direction === "i_owe" ? "expense" : "income";
  const availableCategories = categories.filter((item) => item.kind === expectedKind);
  const [categoryId, setCategoryId] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  useEffect(() => {
    if (!visible) return;
    setAmount(""); setNote(""); setPaidOn(new Date().toISOString().slice(0, 10)); setCreateTransaction(true);
    setAccountId(accounts[0]?.id ?? ""); setCategoryId(categories.find((item) => item.kind === expectedKind)?.id ?? "");
  }, [accounts, categories, direction, expectedKind, visible]);
  const amountMinor = (() => { try { return parseVndToMinor(amount); } catch { return 0; } })();
  const amountError = amount ? debtPaymentError(amountMinor, remainingMinor) : null;
  const canSave = amountMinor > 0 && !amountError && (!createTransaction || Boolean(accountId && categoryId));
  return <>
    <Sheet visible={visible} title={`Ghi nhận thanh toán · ${debtName}`} onClose={onClose} saveLabel="Ghi nhận" disabled={!canSave} onSave={async () => {
      const error = debtPaymentError(amountMinor, remainingMinor); if (error) throw new Error(error);
      await onSaved({ amountMinor, paidOn, note: note.trim(), createTransaction, accountId: createTransaction ? accountId : null, categoryId: createTransaction ? categoryId : null }); onClose();
    }}>
      <View style={[styles.summaryBox, { backgroundColor: colors.tideSoft }]}><Text style={[styles.label, { color: colors.inkMuted }]}>Dư nợ còn lại</Text><Text style={[styles.summaryMoney, { color: colors.tide }]}>{formatVndInput(String(remainingMinor))} đ</Text></View>
      <Field label="Số tiền thanh toán" value={amount} onChangeText={setAmount} placeholder="500.000" keyboardType="numeric" error={amountError} colors={colors} />
      <DateButton label="Ngày thanh toán" value={paidOn} colors={colors} onPress={() => setDateOpen(true)} />
      <Field label="Ghi chú" value={note} onChangeText={setNote} placeholder="Chuyển khoản lần 1" colors={colors} />
      <View style={styles.switchRow}><View style={styles.switchCopy}><Text style={[styles.switchTitle, { color: colors.ink }]}>Tạo giao dịch tài chính</Text><Text style={[styles.switchBody, { color: colors.inkMuted }]}>{direction === "i_owe" ? "Ghi một khoản chi vào tài khoản." : "Ghi một khoản thu vào tài khoản."}</Text></View><Switch value={createTransaction} onValueChange={setCreateTransaction} trackColor={{ false: colors.mist, true: colors.tideSoft }} thumbColor={createTransaction ? colors.tide : colors.inkMuted} /></View>
      {createTransaction ? <><Text style={[styles.label, { color: colors.inkMuted }]}>Tài khoản</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>{accounts.map((item) => <ChoiceChip key={item.id} selected={accountId === item.id} label={item.name} onPress={() => setAccountId(item.id)} colors={colors} />)}</ScrollView><Text style={[styles.label, { color: colors.inkMuted }]}>Danh mục {expectedKind === "expense" ? "chi" : "thu"}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>{availableCategories.map((item) => <ChoiceChip key={item.id} selected={categoryId === item.id} label={item.name} onPress={() => setCategoryId(item.id)} colors={colors} />)}</ScrollView></> : null}
    </Sheet>
    <DateRangePicker visible={dateOpen} mode="single" value={{ start: paidOn, end: paidOn }} onApply={(value) => setPaidOn(value.start ?? paidOn)} onClose={() => setDateOpen(false)} />
  </>;
}

function ChoiceChip({ selected, label, onPress, colors }: { selected: boolean; label: string; onPress: () => void; colors: AppColors }) {
  return <Pressable accessibilityRole="radio" accessibilityState={{ checked: selected }} onPress={onPress} style={[styles.chip, { borderColor: selected ? colors.tide : colors.mist, backgroundColor: selected ? colors.tideSoft : colors.paper }]}><Text style={[styles.chipText, { color: selected ? colors.tide : colors.inkMuted }]}>{label}</Text></Pressable>;
}

export function RecurringTransactionSheet({
  visible,
  item,
  accounts,
  categories,
  onClose,
  onSaved,
}: SheetProps & {
  item?: Recurring;
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  onSaved: (payload: Record<string, unknown>) => Promise<void>;
}) {
  const { colors } = useTheme();
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [kind, setKind] = useState<Recurring["kind"]>("expense");
  const [rule, setRule] = useState<Recurring["recurrence_rule"]>("monthly");
  const [next, setNext] = useState("");
  const [active, setActive] = useState(true);
  const [dateOpen, setDateOpen] = useState(false);
  useEffect(() => {
    if (visible) {
      setTitle(item?.title ?? "");
      setAmount(item ? formatVndInput(String(item.amount_minor)) : "");
      setAccountId(item?.account_id ?? accounts[0]?.id ?? "");
      setCategoryId(
        item?.category_id ??
          categories.find((category) => category.kind === "expense")?.id ??
          null,
      );
      setKind(item?.kind ?? "expense");
      setRule(item?.recurrence_rule ?? "monthly");
      setNext(item?.next_run_on ?? new Date().toISOString().slice(0, 10));
      setActive(item?.is_active ?? true);
    }
  }, [accounts, categories, item, visible]);
  const titleError =
    title.length > 0 && title.trim().length < 2
      ? "Nội dung cần ít nhất 2 ký tự."
      : null;
  const amountError = vndInputError(amount);
  const canSave =
    title.trim().length >= 2 &&
    Boolean(amount) &&
    !amountError &&
    Boolean(accountId && next);
  return (
    <>
      <Sheet
        visible={visible}
        title={item ? "Sửa giao dịch định kỳ" : "Giao dịch định kỳ mới"}
        onClose={onClose}
        disabled={!canSave}
        onSave={async () => {
          const amountMinor = parseVndToMinor(amount);
          if (title.trim().length < 2 || !accountId || amountMinor <= 0)
            throw new Error("Nhập đủ nội dung, tài khoản và số tiền");
          await onSaved({
            title: title.trim(),
            amount_minor: amountMinor,
            account_id: accountId,
            category_id: categoryId,
            kind,
            recurrence_rule: rule,
            next_run_on: next,
            is_active: active,
            owner_id: undefined,
          });
          onClose();
        }}
      >
        <Field
          label="Nội dung"
          value={title}
          onChangeText={setTitle}
          placeholder="Tiền thuê nhà"
          error={titleError}
          colors={colors}
        />
        <Field
          label="Số tiền"
          value={amount}
          onChangeText={setAmount}
          placeholder="5.000.000"
          keyboardType="numeric"
          error={amountError}
          colors={colors}
        />
        <Text style={[styles.label, { color: colors.inkMuted }]}>Loại</Text>
        <View style={styles.chips}>
          {(
            [
              { value: "expense", label: "Khoản chi" },
              { value: "income", label: "Khoản thu" },
            ] as const
          ).map((option) => (
            <Pressable
              key={option.value}
              onPress={() => setKind(option.value)}
              style={[
                styles.chip,
                {
                  borderColor:
                    kind === option.value ? colors.tide : colors.mist,
                  backgroundColor:
                    kind === option.value ? colors.tideSoft : colors.paper,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color:
                      kind === option.value ? colors.tide : colors.inkMuted,
                  },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          ))}
        </View>
        <Text style={[styles.label, { color: colors.inkMuted }]}>Chu kỳ</Text>
        <View style={styles.chips}>
          {(["daily", "weekly", "monthly", "quarterly", "yearly"] as const).map(
            (option) => (
              <Pressable
                key={option}
                onPress={() => setRule(option)}
                style={[
                  styles.chip,
                  {
                    borderColor: rule === option ? colors.tide : colors.mist,
                    backgroundColor:
                      rule === option ? colors.tideSoft : colors.paper,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: rule === option ? colors.tide : colors.inkMuted },
                  ]}
                >
                  {option === "daily"
                    ? "Mỗi ngày"
                    : option === "weekly"
                      ? "Hàng tuần"
                      : option === "monthly"
                        ? "Hàng tháng"
                        : option === "quarterly"
                          ? "Hàng quý"
                          : "Hàng năm"}
                </Text>
              </Pressable>
            ),
          )}
        </View>
        <DateButton
          label="Ngày chạy tiếp theo"
          value={next || null}
          colors={colors}
          onPress={() => setDateOpen(true)}
        />
        <Text style={[styles.label, { color: colors.inkMuted }]}>
          Tài khoản
        </Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {accounts.map((account) => (
            <Pressable
              key={account.id}
              onPress={() => setAccountId(account.id)}
              style={[
                styles.chip,
                {
                  borderColor:
                    accountId === account.id ? colors.tide : colors.mist,
                  backgroundColor:
                    accountId === account.id ? colors.tideSoft : colors.paper,
                },
              ]}
            >
              <Text
                style={[
                  styles.chipText,
                  {
                    color:
                      accountId === account.id ? colors.tide : colors.inkMuted,
                  },
                ]}
              >
                {account.name}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={styles.switchRow}>
          <Text style={[styles.switchTitle, { color: colors.ink }]}>
            Đang hoạt động
          </Text>
          <Switch
            value={active}
            onValueChange={setActive}
            trackColor={{ false: colors.mist, true: colors.tideSoft }}
            thumbColor={active ? colors.tide : colors.inkMuted}
          />
        </View>
      </Sheet>
      <DateRangePicker
        visible={dateOpen}
        mode="single"
        value={{ start: next || null, end: next || null }}
        onApply={(value) => setNext(value.start ?? "")}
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
  value: string | null;
  colors: AppColors;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.dateField,
        {
          backgroundColor: colors.paper,
          borderColor: value ? colors.tide : colors.mist,
        },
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
  colors,
  keyboardType,
  error: externalError,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  placeholder: string;
  colors: AppColors;
  keyboardType?: "numeric" | "default";
  error?: string | null;
}) {
  const amountWords =
    keyboardType === "numeric" && value
      ? (() => {
          try {
            return numberToVietnameseWords(parseVndToMinor(value));
          } catch {
            return "";
          }
        })()
      : "";
  const error =
    externalError ?? (keyboardType === "numeric" ? vndInputError(value) : null);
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
          onChangeText(
            keyboardType === "numeric" ? formatVndInput(input) : input,
          )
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

function optionalMoneyError(value: string) {
  if (!value.trim()) return null;
  const normalized = value.replace(/[.\s,₫đ]/gi, "").trim();
  if (!/^\d+$/.test(normalized)) return "Chỉ nhập chữ số cho số tiền.";
  return Number.isSafeInteger(Number(normalized))
    ? null
    : "Số tiền vượt quá giới hạn cho phép.";
}
function parseOptionalMoney(value: string) {
  const normalized = value.replace(/[.\s,₫đ]/gi, "").trim();
  if (!normalized || normalized === "0") return 0;
  return parseVndToMinor(value);
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    alignSelf: "stretch",
    maxHeight: "92%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingTop: space.sm,
  },
  head: {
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
  field: { width: "100%", gap: 5 },
  label: {
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 10,
    marginTop: space.sm,
  },
  input: {
    width: "100%",
    minHeight: 47,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: space.md,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 12,
  },
  amountWords: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 15,
    marginTop: -2,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    minHeight: 36,
    borderWidth: 1,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    alignItems: "center",
    justifyContent: "center",
  },
  chipText: { fontFamily: "BeVietnamPro_500Medium", fontSize: 10 },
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
    minHeight: 48,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: space.sm,
  },
  switchCopy: { flex: 1, minWidth: 0, paddingRight: space.md },
  switchTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  switchBody: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: 2 },
  summaryBox: { width: "100%", borderRadius: radius.card, padding: space.md },
  summaryMoney: { fontFamily: "BeVietnamPro_700Bold", fontSize: 18, marginTop: 4 },
  primary: {
    minHeight: 50,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginTop: space.md,
  },
  primaryText: {
    color: "#fff",
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 12,
  },
});
