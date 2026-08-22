import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { formatMoney } from "@/domain/money";
import { useFinance, type FinanceTransactionDetails } from "@/data/finance-context";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useBlocking } from "@/data/blocking-context";
import { useDialog } from "@/data/dialog-context";
import { useToast } from "@/data/toast-context";
import { toVietnameseErrorMessage } from "@/lib/user-facing-error";

export default function TransactionDetailsScreen() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { getTransactionDetails, deleteTransaction } = useFinance();
  const { runBlocking } = useBlocking();
  const { showDialog } = useDialog();
  const { showToast } = useToast();
  const [details, setDetails] = useState<FinanceTransactionDetails | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    if (!id) return;
    setError("");
    try { setDetails(await getTransactionDetails(id)); }
    catch (reason) { setError(toVietnameseErrorMessage(reason, "Chưa thể tải giao dịch.")); }
  }, [getTransactionDetails, id]);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  if (!details && !error) return <SafeAreaView style={styles.safe}><View style={styles.loading}><ActivityIndicator color={colors.tide} /><Text style={styles.muted}>Đang tải chi tiết…</Text></View></SafeAreaView>;
  const item = details?.transaction;
  const kindLabel = item?.kind === "income" ? "Khoản thu" : item?.kind === "transfer" ? "Chuyển khoản" : "Khoản chi";
  const confirmDelete = () => item && showDialog({
    title: item.transferPairId ? "Xóa cặp chuyển khoản?" : "Xóa giao dịch?",
    message: item.transferPairId ? "Cả bút toán gửi và nhận sẽ được xóa để số dư không bị lệch." : "Giao dịch sẽ bị xóa khỏi lịch sử.",
    tone: "danger",
    icon: "trash-outline",
    actions: [{ label: "Hủy", variant: "secondary" }, { label: "Xóa", variant: "danger", onPress: () => void runBlocking(() => deleteTransaction(item.id), "Đang xóa giao dịch").then(() => { showToast("Đã xóa giao dịch.", "success"); router.back(); }).catch((reason) => showToast(reason instanceof Error ? reason.message : "Chưa thể xóa giao dịch.", "error")) }],
  });

  return <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => router.back()} style={styles.iconButton}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable><Text numberOfLines={1} style={styles.headerTitle}>Chi tiết giao dịch</Text><Pressable accessibilityRole="button" accessibilityLabel="Sửa giao dịch" disabled={!item} onPress={() => router.push({ pathname: "/add-transaction", params: { transactionId: item?.id } })} style={styles.iconButton}><Ionicons name="create-outline" size={21} color={colors.tide} /></Pressable></View>
    {error ? <View style={styles.errorState}><View style={styles.stateIcon}><Ionicons name="cloud-offline-outline" size={24} color={colors.tide} /></View><Text style={styles.stateTitle}>Chưa tải được giao dịch</Text><Text style={styles.muted}>{error}</Text><Pressable onPress={() => void load()} style={styles.retry}><Text style={styles.retryText}>Thử lại</Text></Pressable></View> : item ? <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <View style={styles.hero}><View style={styles.heroTop}><View style={styles.heroIcon}><Ionicons name={item.icon as keyof typeof Ionicons.glyphMap} size={23} color={colors.tide} /></View><View style={styles.kindPill}><Text style={styles.kindText}>{kindLabel}</Text></View></View><Text numberOfLines={2} style={styles.title}>{item.title}</Text><Text adjustsFontSizeToFit numberOfLines={1} style={[styles.amount, item.kind === "income" && styles.income]}>{item.kind === "income" ? "+" : item.transferDirection === "in" ? "+" : "-"}{formatMoney(item.amount)}</Text></View>
      <View style={styles.card}><DetailRow icon="calendar-outline" label="Ngày giao dịch" value={item.date} colors={colors} /><DetailRow icon="pricetag-outline" label="Danh mục" value={item.category} colors={colors} /><DetailRow icon="wallet-outline" label={item.kind === "transfer" ? "Tài khoản đang xem" : "Tài khoản"} value={item.account} colors={colors} /><DetailRow icon="finger-print-outline" label="Mã giao dịch" value={item.id.slice(0, 8).toUpperCase()} colors={colors} last /></View>
      {item.kind === "transfer" ? <View style={styles.note}><Ionicons name="swap-horizontal-outline" size={19} color={colors.tide} /><Text style={styles.noteText}>Khi sửa hoặc xóa, Mực cập nhật đồng thời cả bút toán gửi và nhận để số dư hai tài khoản luôn khớp.</Text></View> : null}
      <View style={styles.actions}><Pressable onPress={() => router.push({ pathname: "/add-transaction", params: { transactionId: item.id } })} style={styles.primary}><Ionicons name="create-outline" size={18} color={colors.white} /><Text style={styles.primaryText}>Sửa giao dịch</Text></Pressable><Pressable onPress={confirmDelete} style={styles.danger}><Ionicons name="trash-outline" size={18} color={colors.coral} /><Text style={styles.dangerText}>Xóa</Text></Pressable></View>
    </ScrollView> : null}
  </SafeAreaView>;
}

function DetailRow({ icon, label, value, colors, last }: { icon: keyof typeof Ionicons.glyphMap; label: string; value: string; colors: AppColors; last?: boolean }) { return <View style={[rowStyles.row, !last && { borderBottomColor: colors.mist, borderBottomWidth: 1 }]}><View style={[rowStyles.icon, { backgroundColor: colors.tideSoft }]}><Ionicons name={icon} size={18} color={colors.tide} /></View><View style={rowStyles.copy}><Text style={[rowStyles.label, { color: colors.inkMuted }]}>{label}</Text><Text numberOfLines={2} style={[rowStyles.value, { color: colors.ink }]}>{value}</Text></View></View>; }
const rowStyles = StyleSheet.create({ row: { minHeight: 68, flexDirection: "row", alignItems: "center" }, icon: { width: 38, height: 38, flexShrink: 0, borderRadius: 19, alignItems: "center", justifyContent: "center" }, copy: { flex: 1, minWidth: 0, marginLeft: space.md }, label: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9 }, value: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12, marginTop: 2 } });
const createStyles = (colors: AppColors) => StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.paper }, header: { height: 58, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center" }, iconButton: { width: 42, height: 42, alignItems: "center", justifyContent: "center" }, headerTitle: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 16, textAlign: "center" }, content: { padding: space.lg, paddingBottom: 40 }, loading: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.sm }, hero: { backgroundColor: colors.hero, borderRadius: radius.card, padding: space.xl }, heroTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, heroIcon: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" }, kindPill: { borderRadius: radius.pill, backgroundColor: colors.tideSoft, paddingHorizontal: space.md, paddingVertical: space.sm }, kindText: { color: colors.tide, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 9 }, title: { color: colors.heroMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 12, marginTop: space.xl }, amount: { color: colors.heroText, fontFamily: "BeVietnamPro_700Bold", fontSize: 30, marginTop: 4, fontVariant: ["tabular-nums"] }, income: { color: colors.tideSoft }, card: { backgroundColor: colors.surface, borderRadius: radius.card, marginTop: space.md, paddingHorizontal: space.lg }, note: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, backgroundColor: colors.tideSoft, borderRadius: radius.card, padding: space.lg, marginTop: space.md }, noteText: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 17 }, actions: { flexDirection: "row", gap: space.sm, marginTop: space.xl }, primary: { flex: 1, height: 50, borderRadius: radius.pill, backgroundColor: colors.tide, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm }, primaryText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, danger: { minWidth: 96, height: 50, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.coral, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs }, dangerText: { color: colors.coral, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, errorState: { flex: 1, padding: space.xl, alignItems: "center", justifyContent: "center" }, stateIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" }, stateTitle: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 16, marginTop: space.md }, muted: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 4 }, retry: { height: 44, borderRadius: radius.pill, backgroundColor: colors.tide, paddingHorizontal: space.xl, alignItems: "center", justifyContent: "center", marginTop: space.lg }, retryText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 } });
