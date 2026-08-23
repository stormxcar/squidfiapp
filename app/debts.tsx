import { useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useAuth } from "@/data/auth-context";
import { useBlocking } from "@/data/blocking-context";
import { useToast } from "@/data/toast-context";
import { useTheme } from "@/theme/theme-context";
import { supabase } from "@/lib/supabase";
import { formatMoney } from "@/domain/money";
import { debtRemaining, isDebtOverdue, type PersonalDebtStatus } from "@/domain/personal-debt";
import { DebtPaymentSheet, DebtSheet } from "@/components/p1-sheets";
import { FinanceListSkeleton } from "@/components/skeleton";
import { useFinance } from "@/data/finance-context";
import { radius, space } from "@/theme/tokens";
import { playSound } from "@/lib/sound-effects";

type DebtPayment = { id: string; amount_minor: number; paid_on: string; note: string; transaction_id: string | null };
type Debt = { id: string; direction: "owed_to_me" | "i_owe"; counterparty_name: string; amount_minor: number; due_on: string | null; note: string; status: PersonalDebtStatus; reminder_enabled: boolean; personal_debt_payments: DebtPayment[] };

export default function DebtsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { session } = useAuth();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const { accounts, categories, refresh: refreshFinance } = useFinance();
  const [debts, setDebts] = useState<Debt[]>([]);
  const [sheet, setSheet] = useState<Debt | null | false>(false);
  const [paymentDebt, setPaymentDebt] = useState<Debt | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [showSettled, setShowSettled] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const today = localIsoDate();

  const load = useCallback(async () => {
    if (!session?.user.id) return;
    const { error: reminderError } = await supabase.rpc("generate_debt_due_notifications", { p_owner_id: session.user.id });
    if (reminderError) throw reminderError;
    const { data, error } = await supabase.from("personal_debts")
      .select("id,direction,counterparty_name,amount_minor,due_on,note,status,reminder_enabled,personal_debt_payments(id,amount_minor,paid_on,note,transaction_id)")
      .eq("owner_id", session.user.id).order("due_on", { ascending: true, nullsFirst: false });
    if (error) throw error;
    setDebts(((data ?? []) as Debt[]).map((item) => ({ ...item, personal_debt_payments: [...(item.personal_debt_payments ?? [])].sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.id.localeCompare(a.id)) })));
    setLoading(false);
  }, [session?.user.id]);

  useEffect(() => { void runBlocking(load, "Đang tải khoản nợ").catch((error) => showToast(error instanceof Error ? error.message : "Chưa thể tải khoản nợ.", "error")); }, [load, runBlocking, showToast]);

  const save = async (payload: { direction: Debt["direction"]; counterpartyName: string; amountMinor: number; dueOn: string | null; note: string; reminderEnabled: boolean }) => {
    if (!session?.user.id) return;
    await runBlocking(async () => {
      const values = { direction: payload.direction, counterparty_name: payload.counterpartyName, amount_minor: payload.amountMinor, due_on: payload.dueOn, note: payload.note, reminder_enabled: payload.reminderEnabled };
      const result = sheet ? await supabase.from("personal_debts").update(values).eq("id", sheet.id).eq("owner_id", session.user.id) : await supabase.from("personal_debts").insert({ ...values, owner_id: session.user.id });
      if (result.error) throw result.error;
      await load(); setSheet(false);
    }, "Đang lưu khoản nợ");
    showToast("Đã lưu khoản nợ.", "success");
  };

  const recordPayment = async (payload: { amountMinor: number; paidOn: string; note: string; createTransaction: boolean; accountId: string | null; categoryId: string | null }) => {
    if (!paymentDebt) return;
    await runBlocking(async () => {
      const { error } = await supabase.rpc("record_personal_debt_payment", { p_debt_id: paymentDebt.id, p_amount_minor: payload.amountMinor, p_paid_on: payload.paidOn, p_note: payload.note, p_account_id: payload.accountId, p_category_id: payload.categoryId, p_create_transaction: payload.createTransaction });
      if (error) throw error;
      await Promise.all([load(), payload.createTransaction ? refreshFinance() : Promise.resolve()]);
      setPaymentDebt(null);
    }, "Đang ghi nhận thanh toán");
    showToast("Đã cập nhật dư nợ và lịch sử thanh toán.", "success");
  };

  const refresh = async () => { playSound("refresh"); setRefreshing(true); try { await load(); } catch (error) { showToast(error instanceof Error ? error.message : "Chưa thể làm mới.", "error"); } finally { setRefreshing(false); } };
  const visibleDebts = debts.filter((item) => showSettled ? item.status === "settled" : item.status !== "settled");

  return <SafeAreaView style={styles.safe} edges={["top"]}>
    <View style={styles.header}><Pressable accessibilityRole="button" onPress={() => router.back()} hitSlop={12}><Ionicons name="arrow-back" size={23} color={colors.ink} /></Pressable><View style={styles.copy}><Text style={styles.title}>Nợ cá nhân</Text><Text style={styles.subtitle}>Thanh toán từng phần, nhắc hạn và liên kết giao dịch</Text></View><Pressable accessibilityRole="button" onPress={() => setSheet(null)} style={styles.add}><Ionicons name="add" size={23} color={colors.white} /></Pressable></View>
    <View style={styles.tabs}><Pressable onPress={() => setShowSettled(false)} style={[styles.tab, !showSettled && styles.activeTab]}><Text style={[styles.tabText, !showSettled && styles.activeTabText]}>Đang theo dõi</Text></Pressable><Pressable onPress={() => setShowSettled(true)} style={[styles.tab, showSettled && styles.activeTab]}><Text style={[styles.tabText, showSettled && styles.activeTabText]}>Đã tất toán</Text></Pressable></View>
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.tide} />}>
      {loading ? <FinanceListSkeleton rows={5} /> : visibleDebts.length ? visibleDebts.map((debt) => {
        const paid = debt.personal_debt_payments.reduce((sum, item) => sum + Number(item.amount_minor), 0);
        const remaining = debtRemaining(debt.amount_minor, paid);
        const overdue = isDebtOverdue(debt.due_on, debt.status, today);
        const expanded = expandedId === debt.id;
        return <View key={debt.id} style={styles.card}>
          <View style={styles.cardTop}><View style={[styles.icon, { backgroundColor: debt.direction === "owed_to_me" ? colors.tideSoft : colors.coralSoft }]}><Ionicons name={debt.direction === "owed_to_me" ? "arrow-down-outline" : "arrow-up-outline"} size={21} color={debt.direction === "owed_to_me" ? colors.tide : colors.coral} /></View><Pressable style={styles.body} onPress={() => setSheet(debt)}><Text style={styles.name}>{debt.counterparty_name}</Text><Text style={[styles.direction, { color: debt.direction === "owed_to_me" ? colors.tide : colors.coral }]}>{debt.direction === "owed_to_me" ? "Người vay · họ nợ tôi" : "Người cho vay · tôi đang nợ"}</Text><Text style={styles.money}>Còn {formatMoney(remaining)} / {formatMoney(debt.amount_minor)}</Text><Text style={[styles.meta, overdue && styles.overdue]}>{overdue ? "Đã quá hạn" : debt.due_on ? `Hạn ${formatDate(debt.due_on)}` : "Chưa đặt hạn trả"}{debt.reminder_enabled && debt.due_on ? " · có nhắc hạn" : ""}</Text></Pressable>{debt.status !== "settled" ? <Pressable accessibilityRole="button" accessibilityLabel="Ghi nhận thanh toán" onPress={() => setPaymentDebt(debt)} style={styles.pay}><Ionicons name="cash-outline" size={20} color={colors.white} /></Pressable> : null}</View>
          <Pressable accessibilityRole="button" onPress={() => setExpandedId(expanded ? null : debt.id)} style={styles.historyToggle}><Text style={styles.historyToggleText}>{debt.personal_debt_payments.length ? `${debt.personal_debt_payments.length} lần thanh toán · ${formatMoney(paid)}` : "Chưa có lần thanh toán"}</Text><Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={17} color={colors.inkMuted} /></Pressable>
          {expanded ? <View style={styles.history}>{debt.personal_debt_payments.length ? debt.personal_debt_payments.map((payment) => <View key={payment.id} style={styles.historyRow}><View style={styles.historyIcon}><Ionicons name={payment.transaction_id ? "link-outline" : "cash-outline"} size={15} color={colors.tide} /></View><View style={styles.historyCopy}><Text style={styles.historyAmount}>{formatMoney(payment.amount_minor)}</Text><Text style={styles.meta}>{formatDate(payment.paid_on)}{payment.note ? ` · ${payment.note}` : ""}{payment.transaction_id ? " · đã liên kết giao dịch" : ""}</Text></View></View>) : <Text style={styles.meta}>Ghi nhận lần thanh toán đầu tiên để theo dõi tiến độ.</Text>}</View> : null}
        </View>;
      }) : <View style={styles.empty}><Ionicons name="swap-vertical-outline" size={28} color={colors.tide} /><Text style={styles.emptyTitle}>{showSettled ? "Chưa có lịch sử tất toán" : "Không có khoản nợ mở"}</Text><Text style={styles.meta}>Thêm khoản bạn cho mượn hoặc đang cần trả.</Text></View>}
    </ScrollView>
    <DebtSheet visible={sheet !== false} debt={sheet || undefined} onClose={() => setSheet(false)} onSaved={save} />
    <DebtPaymentSheet visible={Boolean(paymentDebt)} debtName={paymentDebt?.counterparty_name ?? ""} direction={paymentDebt?.direction ?? "i_owe"} remainingMinor={paymentDebt ? debtRemaining(paymentDebt.amount_minor, paymentDebt.personal_debt_payments.reduce((sum, item) => sum + Number(item.amount_minor), 0)) : 0} accounts={accounts} categories={categories} onClose={() => setPaymentDebt(null)} onSaved={recordPayment} />
  </SafeAreaView>;
}

const createStyles = (colors: ReturnType<typeof useTheme>["colors"]) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper }, header: { padding: space.lg, flexDirection: "row", alignItems: "center", gap: space.md }, copy: { flex: 1, minWidth: 0 }, title: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 22 }, subtitle: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 2 }, add: { width: 42, height: 42, flexShrink: 0, borderRadius: radius.pill, backgroundColor: colors.tide, alignItems: "center", justifyContent: "center" },
  tabs: { marginHorizontal: space.lg, marginBottom: space.md, padding: 4, borderRadius: radius.pill, backgroundColor: colors.surface, flexDirection: "row" }, tab: { flex: 1, minHeight: 38, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, activeTab: { backgroundColor: colors.tideSoft }, tabText: { color: colors.inkMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 10 }, activeTabText: { color: colors.tide, fontFamily: "BeVietnamPro_600SemiBold" },
  content: { padding: space.lg, paddingTop: 0, paddingBottom: 42 }, card: { width: "100%", borderWidth: 1, borderColor: colors.mist, borderRadius: radius.card, padding: space.md, backgroundColor: colors.surface, marginBottom: space.sm }, cardTop: { flexDirection: "row", flexWrap: "nowrap", alignItems: "center" }, icon: { width: 42, height: 42, flexShrink: 0, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, body: { flex: 1, minWidth: 0, marginLeft: space.md }, name: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 }, direction: { fontFamily: "BeVietnamPro_500Medium", fontSize: 9, marginTop: 3 }, money: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 13, marginTop: 3 }, meta: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 15, marginTop: 3 }, overdue: { color: colors.coral, fontFamily: "BeVietnamPro_600SemiBold" }, pay: { width: 40, height: 40, flexShrink: 0, borderRadius: radius.pill, backgroundColor: colors.tide, alignItems: "center", justifyContent: "center", marginLeft: space.sm },
  historyToggle: { minHeight: 38, marginTop: space.sm, paddingTop: space.sm, borderTopWidth: 1, borderTopColor: colors.mist, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, historyToggleText: { color: colors.inkMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 9 }, history: { gap: 8, paddingTop: space.sm }, historyRow: { flexDirection: "row", alignItems: "center", gap: space.sm }, historyIcon: { width: 30, height: 30, borderRadius: radius.pill, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" }, historyCopy: { flex: 1, minWidth: 0 }, historyAmount: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 },
  empty: { backgroundColor: colors.surface, borderRadius: radius.card, padding: space.xl, alignItems: "center" }, emptyTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14, marginTop: space.md },
});

const localIsoDate = () => { const value = new Date(); return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`; };
const formatDate = (value: string) => { const [year, month, day] = value.split("-"); return `${day}/${month}/${year}`; };
