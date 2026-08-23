import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ComponentProps,
} from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput as NativeTextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import {
  DateRangePicker,
  formatDisplayDate,
} from "@/components/date-range-picker";
import { useAuth } from "@/data/auth-context";
import { useFinance } from "@/data/finance-context";
import { useBlocking } from "@/data/blocking-context";
import { useToast } from "@/data/toast-context";
import { useDialog } from "@/data/dialog-context";
import { useTheme } from "@/theme/theme-context";
import { useSupabaseRealtime } from "@/hooks/use-supabase-realtime";
import { supabase } from "@/lib/supabase";
import { cancelBillReminder, scheduleBillReminder } from "@/lib/reminders";
import {
  formatMoney,
  formatVndInput,
  numberToVietnameseWords,
  parseVndToMinor,
  vndInputError,
} from "@/domain/money";
import { radius, space } from "@/theme/tokens";
import { FinanceListSkeleton } from "@/components/skeleton";
import { playSound } from "@/lib/sound-effects";

const ActivityIndicator = (_props: { color?: string; style?: object }) => (
  <FinanceListSkeleton rows={5} />
);

function TextInput({
  error,
  errorColor,
  ...props
}: ComponentProps<typeof NativeTextInput> & {
  error?: string | null;
  errorColor?: string;
}) {
  const amountWords =
    props.keyboardType === "number-pad" && props.value
      ? (() => {
          try {
            return numberToVietnameseWords(
              parseVndToMinor(String(props.value)),
            );
          } catch {
            return "";
          }
        })()
      : "";
  return (
    <>
      <NativeTextInput {...props} />
      {error ? (
        <Text
          style={{
            color: errorColor,
            fontFamily: "BeVietnamPro_400Regular",
            fontSize: 10,
            lineHeight: 15,
            marginTop: 3,
          }}
        >
          {error}
        </Text>
      ) : amountWords ? (
        <Text
          style={{
            color: props.placeholderTextColor,
            fontFamily: "BeVietnamPro_400Regular",
            fontSize: 10,
            lineHeight: 15,
            marginTop: 3,
          }}
        >
          {amountWords}
        </Text>
      ) : null}
    </>
  );
}

type Bill = {
  id: string;
  name: string;
  amount_minor: number;
  account_id: string;
  category_id: string | null;
  recurrence_rule: "weekly" | "monthly" | "quarterly" | "yearly";
  next_due_on: string;
  note: string;
  is_active: boolean;
};
const recurrence: Bill["recurrence_rule"][] = [
  "weekly",
  "monthly",
  "quarterly",
  "yearly",
];
const recurrenceLabel: Record<Bill["recurrence_rule"], string> = {
  weekly: "Hàng tuần",
  monthly: "Hàng tháng",
  quarterly: "Hàng quý",
  yearly: "Hàng năm",
};
const today = () => new Date().toISOString().slice(0, 10);

export default function BillsScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const { accounts, categories } = useFinance();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const [bills, setBills] = useState<Bill[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [editing, setEditing] = useState<Bill | null>(null);
  const [name, setName] = useState("");
  const [amount, setRawAmount] = useState("");
  const setAmount = (value: string) => setRawAmount(formatVndInput(value));
  const [rule, setRule] = useState<Bill["recurrence_rule"]>("monthly");
  const [dueOn, setDueOn] = useState(today());
  const [accountId, setAccountId] = useState("");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [active, setActive] = useState(true);
  const [dateOpen, setDateOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const nameError =
    name.length > 0 && name.trim().length < 2
      ? "Tên hóa đơn cần ít nhất 2 ký tự."
      : null;
  const amountError = vndInputError(amount);
  const canSave = Boolean(
    session?.user.id &&
    name.trim().length >= 2 &&
    !amountError &&
    amount &&
    accountId &&
    dueOn,
  );
  const load = useCallback(async () => {
    if (!session?.user.id) {
      setBills([]);
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from("recurring_bills")
      .select(
        "id,name,amount_minor,account_id,category_id,recurrence_rule,next_due_on,note,is_active",
      )
      .eq("owner_id", session.user.id)
      .order("next_due_on");
    if (error) showToast(error.message, "error");
    else {
      setBills((data ?? []) as Bill[]);
      await Promise.all(
        (data ?? [])
          .filter((item: any) => item.is_active)
          .map((item: any) =>
            scheduleBillReminder({
              id: item.id,
              name: item.name,
              amountMinor: Number(item.amount_minor),
              nextDueOn: item.next_due_on,
            }),
          ),
      );
    }
    setLoading(false);
  }, [session?.user.id, showToast]);
  useEffect(() => {
    void runBlocking(load, "Đang tải hóa đơn định kỳ").catch(() => undefined);
  }, [load, runBlocking]);
  useSupabaseRealtime(
    session?.user.id ? `bills-${session.user.id}` : null,
    [
      {
        table: "recurring_bills",
        filter: session?.user.id ? `owner_id=eq.${session.user.id}` : undefined,
      },
    ],
    load,
  );
  const openNew = () => {
    setEditing(null);
    setName("");
    setAmount("");
    setRule("monthly");
    setDueOn(today());
    setAccountId(accounts[0]?.id ?? "");
    setCategoryId(
      categories.find((item) => item.kind === "expense")?.id ?? null,
    );
    setActive(true);
    setSheetOpen(true);
  };
  const openEdit = (bill: Bill) => {
    setEditing(bill);
    setName(bill.name);
    setAmount(String(bill.amount_minor));
    setRule(bill.recurrence_rule);
    setDueOn(bill.next_due_on);
    setAccountId(bill.account_id);
    setCategoryId(bill.category_id);
    setActive(bill.is_active);
    setSheetOpen(true);
  };
  const save = async () => {
    if (!canSave || !session?.user.id || saving) return;
    setSaving(true);
    try {
      const amountMinor = parseVndToMinor(amount);
      await runBlocking(async () => {
        const payload = {
          owner_id: session.user.id,
          name: name.trim(),
          amount_minor: amountMinor,
          account_id: accountId,
          category_id: categoryId,
          recurrence_rule: rule,
          next_due_on: dueOn,
          is_active: active,
        };
        const result = editing
          ? await supabase
              .from("recurring_bills")
              .update(payload)
              .eq("id", editing.id)
          : await supabase
              .from("recurring_bills")
              .insert(payload)
              .select("id")
              .single();
        if (result.error) throw result.error;
        const savedId =
          editing?.id ?? (result.data as { id: string } | null)?.id;
        if (savedId) await cancelBillReminder(savedId);
        if (active && savedId)
          await scheduleBillReminder({
            id: savedId,
            name: name.trim(),
            amountMinor,
            nextDueOn: dueOn,
          });
        await load();
        setSheetOpen(false);
      }, "Đang lưu hóa đơn");
      showToast("Đã lưu hóa đơn định kỳ.", "success");
    } catch (error) {
      showDialog({
        title: "Chưa thể lưu hóa đơn",
        message: error instanceof Error ? error.message : "Vui lòng thử lại.",
        tone: "danger",
        icon: "alert-circle-outline",
      });
    } finally {
      setSaving(false);
    }
  };
  const removeNow = (bill: Bill) =>
    void runBlocking(async () => {
      const { error } = await supabase
        .from("recurring_bills")
        .delete()
        .eq("id", bill.id);
      if (error) throw error;
      await cancelBillReminder(bill.id);
      await load();
    }, "Đang xóa hóa đơn")
      .then(() => showToast("Đã xóa hóa đơn.", "success"))
      .catch((error) =>
        showDialog({
          title: "Chưa thể xóa hóa đơn",
          message: error instanceof Error ? error.message : "Vui lòng thử lại.",
          tone: "danger",
          icon: "alert-circle-outline",
        }),
      );
  const remove = (bill: Bill) =>
    showDialog({
      title: "Xóa hóa đơn này?",
      message: `“${bill.name}” và lịch nhắc liên quan sẽ bị xóa.`,
      tone: "danger",
      icon: "trash-outline",
      actions: [
        { label: "Giữ lại", variant: "secondary" },
        {
          label: "Xóa hóa đơn",
          variant: "danger",
          onPress: () => removeNow(bill),
        },
      ],
    });
  const toggleActive = async (bill: Bill, nextActive: boolean) => {
    try {
      await runBlocking(
        async () => {
          const { error } = await supabase
            .from("recurring_bills")
            .update({ is_active: nextActive })
            .eq("id", bill.id);
          if (error) throw error;
          await cancelBillReminder(bill.id);
          if (nextActive)
            await scheduleBillReminder({
              id: bill.id,
              name: bill.name,
              amountMinor: bill.amount_minor,
              nextDueOn: bill.next_due_on,
            });
          await load();
        },
        nextActive ? "Đang bật lịch nhắc" : "Đang tắt lịch nhắc",
      );
    } catch (error) {
      showDialog({
        title: "Chưa thể cập nhật",
        message: error instanceof Error ? error.message : "Vui lòng thử lại.",
        tone: "danger",
        icon: "alert-circle-outline",
      });
    }
  };
  const dueText = useMemo(
    () => (date: string) => {
      const diff = Math.ceil(
        (new Date(`${date}T00:00:00`).getTime() -
          new Date(`${today()}T00:00:00`).getTime()) /
          86400000,
      );
      return diff < 0
        ? `Quá hạn ${Math.abs(diff)} ngày`
        : diff === 0
          ? "Đến hạn hôm nay"
          : `Còn ${diff} ngày`;
    },
    [],
  );
  const refresh = async () => {
    playSound("refresh");
    setRefreshing(true);
    try {
      await runBlocking(load, "Đang làm mới hóa đơn định kỳ");
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.paper }]}
      edges={["top"]}
    >
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}>
          <Ionicons name="arrow-back" size={23} color={colors.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={[styles.title, { color: colors.ink }]}>
            Hóa đơn định kỳ
          </Text>
          <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
            Nhắc hạn ngay cả khi app ở nền
          </Text>
        </View>
        <Pressable
          onPress={openNew}
          style={[styles.add, { backgroundColor: colors.tide }]}
        >
          <Ionicons name="add" size={24} color={colors.white} />
        </Pressable>
      </View>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.tide}
          />
        }
      >
        {loading ? (
          <ActivityIndicator color={colors.tide} style={styles.loader} />
        ) : bills.length === 0 ? (
          <View style={[styles.empty, { backgroundColor: colors.surface }]}>
            <Ionicons name="calendar-outline" size={28} color={colors.tide} />
            <Text style={[styles.emptyTitle, { color: colors.ink }]}>
              Chưa có hóa đơn định kỳ
            </Text>
            <Text style={[styles.emptyBody, { color: colors.inkMuted }]}>
              Thêm tiền thuê nhà, internet hoặc dịch vụ để Mực nhắc đúng hạn.
            </Text>
          </View>
        ) : (
          bills.map((bill) => (
            <Pressable
              key={bill.id}
              onPress={() => openEdit(bill)}
              style={[
                styles.bill,
                { backgroundColor: colors.surface, borderColor: colors.mist },
              ]}
            >
              <View
                style={[styles.billIcon, { backgroundColor: colors.tideSoft }]}
              >
                <Ionicons name="repeat-outline" size={20} color={colors.tide} />
              </View>
              <View style={styles.billCopy}>
                <Text
                  numberOfLines={1}
                  style={[styles.billName, { color: colors.ink }]}
                >
                  {bill.name}
                </Text>
                <Text style={[styles.billMeta, { color: colors.inkMuted }]}>
                  {formatMoney(Number(bill.amount_minor))} ·{" "}
                  {recurrenceLabel[bill.recurrence_rule]}
                </Text>
                <Text
                  style={[
                    styles.due,
                    {
                      color:
                        bill.next_due_on < today() ? colors.coral : colors.tide,
                    },
                  ]}
                >
                  {bill.next_due_on} · {dueText(bill.next_due_on)}
                </Text>
              </View>
              <Switch
                value={bill.is_active}
                onValueChange={(value) => void toggleActive(bill, value)}
                trackColor={{ false: colors.mist, true: colors.tideSoft }}
                thumbColor={bill.is_active ? colors.tide : colors.inkMuted}
              />
            </Pressable>
          ))
        )}
      </ScrollView>
      <Modal
        visible={sheetOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setSheetOpen(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalOverlay}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
        >
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={styles.sheetHead}>
              <Text style={[styles.sheetTitle, { color: colors.ink }]}>
                {editing ? "Sửa hóa đơn" : "Hóa đơn mới"}
              </Text>
              <Pressable onPress={() => setSheetOpen(false)}>
                <Ionicons name="close" size={22} color={colors.inkMuted} />
              </Pressable>
            </View>
            <ScrollView
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="interactive"
            >
              <Label text="Tên hóa đơn" colors={colors} error={nameError} />
              <TextInput
                value={name}
                onChangeText={setName}
                placeholder="Ví dụ: Internet"
                placeholderTextColor={colors.inkMuted}
                error={nameError}
                errorColor={colors.coral}
                style={[
                  styles.input,
                  {
                    color: colors.ink,
                    borderColor: nameError ? colors.coral : colors.mist,
                  },
                ]}
              />
              <Label text="Số tiền" colors={colors} error={amountError} />
              <TextInput
                value={amount}
                onChangeText={setAmount}
                keyboardType="number-pad"
                placeholder="0"
                placeholderTextColor={colors.inkMuted}
                error={amountError}
                errorColor={colors.coral}
                style={[
                  styles.input,
                  {
                    color: colors.ink,
                    borderColor: amountError ? colors.coral : colors.mist,
                  },
                ]}
              />
              <Label text="Chu kỳ" colors={colors} />
              <View style={styles.chips}>
                {recurrence.map((item) => (
                  <Pressable
                    key={item}
                    onPress={() => setRule(item)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor:
                          rule === item ? colors.tideSoft : colors.paper,
                        borderColor: rule === item ? colors.tide : colors.mist,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color: rule === item ? colors.tide : colors.inkMuted,
                        },
                      ]}
                    >
                      {recurrenceLabel[item]}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <DateButton
                label="Ngày đến hạn"
                value={dueOn}
                colors={colors}
                onPress={() => setDateOpen(true)}
              />
              <Label text="Tài khoản" colors={colors} />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                {accounts.map((item) => (
                  <Pressable
                    key={item.id}
                    onPress={() => setAccountId(item.id)}
                    style={[
                      styles.chip,
                      {
                        backgroundColor:
                          accountId === item.id
                            ? colors.tideSoft
                            : colors.paper,
                        borderColor:
                          accountId === item.id ? colors.tide : colors.mist,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        {
                          color:
                            accountId === item.id
                              ? colors.tide
                              : colors.inkMuted,
                        },
                      ]}
                    >
                      {item.name}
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
              {editing ? (
                <Pressable
                  onPress={() => {
                    setSheetOpen(false);
                    remove(editing);
                  }}
                  style={styles.delete}
                >
                  <Ionicons
                    name="trash-outline"
                    size={18}
                    color={colors.coral}
                  />
                  <Text style={[styles.deleteText, { color: colors.coral }]}>
                    Xóa hóa đơn
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !canSave || saving }}
                disabled={!canSave || saving}
                onPress={() => void save()}
                style={[
                  styles.primary,
                  { backgroundColor: colors.tide },
                  (!canSave || saving) && styles.disabled,
                ]}
              >
                <Text style={[styles.primaryText, { color: colors.white }]}>
                  {saving ? "Đang lưu…" : "Lưu hóa đơn"}
                </Text>
              </Pressable>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <DateRangePicker
        visible={dateOpen}
        mode="single"
        value={{ start: dueOn, end: dueOn }}
        onApply={(value) => setDueOn(value.start ?? dueOn)}
        onClose={() => setDateOpen(false)}
      />
    </SafeAreaView>
  );
}

function Label({
  text,
  colors,
  error,
}: {
  text: string;
  colors: ReturnType<typeof useTheme>["colors"];
  error?: string | null;
}) {
  return (
    <Text style={[styles.label, { color: error ? colors.coral : colors.ink }]}>
      {text}
    </Text>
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
        <Text style={[styles.label, { color: colors.inkMuted }]}>{label}</Text>
        <Text style={[styles.dateValue, { color: colors.ink }]}>
          {formatDisplayDate(value)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  header: {
    width: "100%",
    padding: space.lg,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    gap: space.md,
  },
  headerCopy: { flex: 1, minWidth: 0 },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 22 },
  subtitle: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: 2,
  },
  add: {
    width: 42,
    height: 42,
    flexShrink: 0,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  content: {
    width: "100%",
    padding: space.lg,
    paddingTop: 0,
    paddingBottom: 42,
  },
  loader: { marginTop: space.xxl },
  empty: {
    width: "100%",
    borderRadius: radius.card,
    padding: space.xl,
    alignItems: "center",
    marginTop: space.xl,
  },
  emptyTitle: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 13,
    marginTop: space.md,
  },
  emptyBody: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 16,
    textAlign: "center",
    marginTop: space.xs,
  },
  bill: {
    width: "100%",
    borderWidth: 1,
    borderRadius: radius.card,
    padding: space.md,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    marginBottom: space.sm,
  },
  billIcon: {
    width: 42,
    height: 42,
    flexShrink: 0,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  billCopy: {
    flex: 1,
    minWidth: 0,
    marginLeft: space.md,
    paddingRight: space.sm,
  },
  billName: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  billMeta: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 9,
    marginTop: 3,
  },
  due: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 9, marginTop: 3 },
  modalOverlay: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0,0,0,0.34)",
  },
  sheet: {
    width: "100%",
    maxHeight: "92%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: space.lg,
  },
  sheetHead: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "nowrap",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: space.md,
  },
  sheetTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 18,
  },
  label: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 11,
    marginTop: space.md,
    marginBottom: space.xs,
  },
  input: {
    width: "100%",
    height: 46,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: space.md,
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 12,
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    minHeight: 36,
    borderRadius: radius.pill,
    borderWidth: 1,
    justifyContent: "center",
    paddingHorizontal: space.md,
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
    width: "100%",
    marginTop: space.lg,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    justifyContent: "space-between",
  },
  switchTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  primary: {
    width: "100%",
    minHeight: 48,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginTop: space.lg,
  },
  primaryText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  disabled: { opacity: 0.5 },
  delete: {
    minHeight: 44,
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: "#F8D7D1",
    marginTop: space.md,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: space.sm,
  },
  deleteText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
});
