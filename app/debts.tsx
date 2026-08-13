import { useCallback, useEffect, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useAuth } from "@/data/auth-context";
import { useBlocking } from "@/data/blocking-context";
import { useToast } from "@/data/toast-context";
import { useDialog } from "@/data/dialog-context";
import { useTheme } from "@/theme/theme-context";
import { supabase } from "@/lib/supabase";
import { formatMoney } from "@/domain/money";
import { DebtSheet } from "@/components/p1-sheets";
import { FinanceListSkeleton } from "@/components/skeleton";
import { radius, space } from "@/theme/tokens";

type Debt = { id: string; direction: "owed_to_me" | "i_owe"; counterparty_name: string; amount_minor: number; due_on: string | null; note: string; status: "open" | "settled" };

export default function DebtsScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const [debts, setDebts] = useState<Debt[]>([]);
  const [sheet, setSheet] = useState<Debt | null | false>(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => { if (!session?.user.id) return; const { data, error } = await supabase.from("personal_debts").select("id,direction,counterparty_name,amount_minor,due_on,note,status").eq("owner_id", session.user.id).eq("status", "open").order("due_on", { ascending: true, nullsFirst: false }); if (error) showToast(error.message, "error"); else setDebts((data ?? []) as Debt[]); setLoading(false); }, [session?.user.id, showToast]);
  useEffect(() => { void load(); }, [load]);
  const save = async (payload: { direction: Debt["direction"]; counterpartyName: string; amountMinor: number; dueOn: string | null; note: string }) => { if (!session?.user.id) return; await runBlocking(async () => { const result = sheet ? await supabase.from("personal_debts").update({ direction: payload.direction, counterparty_name: payload.counterpartyName, amount_minor: payload.amountMinor, due_on: payload.dueOn, note: payload.note }).eq("id", sheet.id) : await supabase.from("personal_debts").insert({ owner_id: session.user.id, direction: payload.direction, counterparty_name: payload.counterpartyName, amount_minor: payload.amountMinor, due_on: payload.dueOn, note: payload.note }); if (result.error) throw result.error; await load(); setSheet(false); }, "Đang lưu khoản nợ").then(() => showToast("Đã lưu khoản nợ.", "success")); };
  const settle = (debt: Debt) => showDialog({ title: "Đánh dấu đã tất toán?", message: `${debt.counterparty_name} · ${formatMoney(debt.amount_minor)}`, tone: "warning", icon: "checkmark-circle-outline", actions: [{ label: "Hủy", variant: "secondary" }, { label: "Đã tất toán", variant: "primary", onPress: () => void runBlocking(async () => { const { error } = await supabase.from("personal_debts").update({ status: "settled", settled_at: new Date().toISOString() }).eq("id", debt.id); if (error) throw error; await load(); }, "Đang cập nhật").then(() => showToast("Đã tất toán khoản nợ.", "success")).catch((error) => showToast(error instanceof Error ? error.message : "Chưa thể cập nhật.", "error")) }] });
  const refresh = async () => { setRefreshing(true); try { await load(); } finally { setRefreshing(false); } };
  return <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]} edges={["top"]}><View style={styles.header}><Pressable onPress={() => router.back()} hitSlop={12}><Ionicons name="arrow-back" size={23} color={colors.ink} /></Pressable><View style={styles.copy}><Text style={[styles.title, { color: colors.ink }]}>Nợ cá nhân</Text><Text style={[styles.subtitle, { color: colors.inkMuted }]}>Biết rõ ai đang nợ ai, đến hạn khi nào</Text></View><Pressable onPress={() => setSheet(null)} style={[styles.add, { backgroundColor: colors.tide }]}><Ionicons name="add" size={23} color={colors.white} /></Pressable></View><ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.tide} />}>{loading ? <FinanceListSkeleton rows={5} /> : debts.length ? debts.map((debt) => <View key={debt.id} style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.mist }]}><View style={[styles.icon, { backgroundColor: debt.direction === "owed_to_me" ? colors.tideSoft : colors.coralSoft }]}><Ionicons name={debt.direction === "owed_to_me" ? "arrow-down-outline" : "arrow-up-outline"} size={21} color={debt.direction === "owed_to_me" ? colors.tide : colors.coral} /></View><Pressable style={styles.body} onPress={() => setSheet(debt)}><Text style={[styles.name, { color: colors.ink }]}>{debt.counterparty_name}</Text><Text style={[styles.direction, { color: debt.direction === "owed_to_me" ? colors.tide : colors.coral }]}>{debt.direction === "owed_to_me" ? "Họ nợ tôi" : "Tôi đang nợ"}</Text><Text style={[styles.money, { color: colors.ink }]}>{formatMoney(debt.amount_minor)}</Text><Text style={[styles.meta, { color: colors.inkMuted }]}>{debt.due_on ? `Hạn ${debt.due_on}` : "Chưa đặt hạn trả"}{debt.note ? ` · ${debt.note}` : ""}</Text></Pressable><Pressable onPress={() => settle(debt)} hitSlop={8}><Ionicons name="checkmark-circle-outline" size={24} color={colors.tide} /></Pressable></View>) : <View style={[styles.empty, { backgroundColor: colors.surface }]}><Ionicons name="swap-vertical-outline" size={28} color={colors.tide} /><Text style={[styles.emptyTitle, { color: colors.ink }]}>Không có khoản nợ mở</Text><Text style={[styles.meta, { color: colors.inkMuted }]}>Thêm khoản bạn cho mượn hoặc đang cần trả.</Text></View>}</ScrollView><DebtSheet visible={sheet !== false} debt={sheet || undefined} onClose={() => setSheet(false)} onSaved={save} /></SafeAreaView>;
}

const styles = StyleSheet.create({ safe: { flex: 1 }, header: { padding: space.lg, flexDirection: "row", alignItems: "center", gap: space.md }, copy: { flex: 1 }, title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 22 }, subtitle: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 2 }, add: { width: 42, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, content: { padding: space.lg, paddingTop: 0, paddingBottom: 42 }, card: { borderWidth: 1, borderRadius: radius.card, padding: space.md, flexDirection: "row", alignItems: "center", marginBottom: space.sm }, icon: { width: 42, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, body: { flex: 1, marginLeft: space.md }, name: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 }, direction: { fontFamily: "BeVietnamPro_500Medium", fontSize: 9, marginTop: 3 }, money: { fontFamily: "BeVietnamPro_700Bold", fontSize: 14, marginTop: 3 }, meta: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 15, marginTop: 3 }, empty: { borderRadius: radius.card, padding: space.xl, alignItems: "center" }, emptyTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14, marginTop: space.md } });
