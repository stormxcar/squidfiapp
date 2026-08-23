import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useAuth } from "@/data/auth-context";
import { useFinance } from "@/data/finance-context";
import { useBlocking } from "@/data/blocking-context";
import { useToast } from "@/data/toast-context";
import { useTheme } from "@/theme/theme-context";
import { supabase } from "@/lib/supabase";
import { formatMoney } from "@/domain/money";
import { FinanceListSkeleton } from "@/components/skeleton";
import { RecurringTransactionSheet } from "@/components/p1-sheets";
import { radius, space } from "@/theme/tokens";
import { playSound } from "@/lib/sound-effects";

const ActivityIndicator = (_props: { color?: string; style?: object }) => <FinanceListSkeleton rows={5} />;

type Recurring = { id: string; title: string; amount_minor: number; account_id: string; category_id: string | null; kind: "expense" | "income"; recurrence_rule: "daily" | "weekly" | "monthly" | "quarterly" | "yearly"; next_run_on: string; note: string; is_active: boolean };

export default function RecurringTransactionsScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const { accounts, categories } = useFinance();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const [items, setItems] = useState<Recurring[]>([]);
  const [sheet, setSheet] = useState<Recurring | null | false>(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => {
    if (!session?.user.id) return;
    const { data, error } = await supabase.from("recurring_transactions").select("id,title,amount_minor,account_id,category_id,kind,recurrence_rule,next_run_on,note,is_active").eq("owner_id", session.user.id).order("next_run_on");
    if (error) showToast(error.message, "error"); else setItems((data ?? []) as Recurring[]);
    setLoading(false);
  }, [session?.user.id, showToast]);
  useEffect(() => {
    void runBlocking(load, "Đang tải giao dịch định kỳ").catch(() => undefined);
  }, [load, runBlocking]);
  const save = async (payload: Record<string, unknown>) => {
    if (!session?.user.id) return;
    await runBlocking(async () => {
      const result = sheet ? await supabase.from("recurring_transactions").update(payload).eq("id", sheet.id) : await supabase.from("recurring_transactions").insert({ ...payload, owner_id: session.user.id });
      if (result.error) throw result.error;
      await load();
      setSheet(false);
    }, "Đang lưu giao dịch định kỳ").then(() => showToast("Đã lưu giao dịch định kỳ.", "success"));
  };
  const toggle = (item: Recurring) => void runBlocking(async () => { const { error } = await supabase.from("recurring_transactions").update({ is_active: !item.is_active }).eq("id", item.id); if (error) throw error; await load(); }, "Đang cập nhật").catch((error) => showToast(error instanceof Error ? error.message : "Chưa thể cập nhật.", "error"));
  const refresh = async () => { playSound("refresh"); setRefreshing(true); try { await runBlocking(load, "Đang làm mới giao dịch định kỳ"); } finally { setRefreshing(false); } };
  return <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]} edges={["top"]}><View style={styles.header}><Pressable onPress={() => router.back()} hitSlop={12}><Ionicons name="arrow-back" size={23} color={colors.ink} /></Pressable><View style={styles.copy}><Text style={[styles.title, { color: colors.ink }]}>Giao dịch định kỳ</Text><Text style={[styles.subtitle, { color: colors.inkMuted }]}>Tạo khoản lặp lại khi đến ngày</Text></View><Pressable onPress={() => setSheet(null)} style={[styles.add, { backgroundColor: colors.tide }]}><Ionicons name="add" size={23} color={colors.white} /></Pressable></View><ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.tide} />}>{loading ? <ActivityIndicator color={colors.tide} /> : items.length ? items.map((item) => <Pressable key={item.id} onPress={() => setSheet(item)} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.mist }]}><View style={[styles.icon, { backgroundColor: colors.tideSoft }]}><Ionicons name="repeat-outline" size={20} color={colors.tide} /></View><View style={styles.body}><Text style={[styles.name, { color: colors.ink }]}>{item.title}</Text><Text style={[styles.money, { color: item.kind === "income" ? colors.tide : colors.ink }]}>{item.kind === "income" ? "+" : "-"}{formatMoney(item.amount_minor)}</Text><Text style={[styles.meta, { color: colors.inkMuted }]}>Tiếp theo {item.next_run_on} · {item.recurrence_rule}</Text></View><Switch value={item.is_active} onValueChange={() => toggle(item)} trackColor={{ false: colors.mist, true: colors.tideSoft }} thumbColor={item.is_active ? colors.tide : colors.inkMuted} /></Pressable>) : <View style={[styles.empty, { backgroundColor: colors.surface }]}><Ionicons name="repeat-outline" size={28} color={colors.tide} /><Text style={[styles.emptyTitle, { color: colors.ink }]}>Chưa có giao dịch định kỳ</Text><Text style={[styles.meta, { color: colors.inkMuted }]}>Tự động tạo tiền thuê nhà, lương hoặc phí dịch vụ.</Text></View>}</ScrollView><RecurringTransactionSheet visible={sheet !== false} item={sheet || undefined} accounts={accounts} categories={categories} onClose={() => setSheet(false)} onSaved={save} /></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1 }, header: { padding: space.lg, flexDirection: "row", alignItems: "center", gap: space.md }, copy: { flex: 1 }, title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 22 }, subtitle: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 2 }, add: { width: 42, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, content: { padding: space.lg, paddingTop: 0, paddingBottom: 42 }, card: { borderWidth: 1, borderRadius: radius.card, padding: space.md, flexDirection: "row", alignItems: "center", marginBottom: space.sm }, icon: { width: 42, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, body: { flex: 1, marginLeft: space.md }, name: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, money: { fontFamily: "BeVietnamPro_700Bold", fontSize: 14, marginTop: 3 }, meta: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 15, marginTop: 3 }, empty: { borderRadius: radius.card, padding: space.xl, alignItems: "center" }, emptyTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14, marginTop: space.md } });
