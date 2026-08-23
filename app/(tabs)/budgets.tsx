import { useState } from "react";
import {
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
  Pressable,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { formatMoney } from "@/domain/money";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useFinance } from "@/data/finance-context";
import { InfoButton } from "@/components/info-button";
import { useTheme } from "@/theme/theme-context";
import { playSound } from "@/lib/sound-effects";
import { BudgetSheet } from "@/components/finance-crud-sheets";
import { useBlocking } from "@/data/blocking-context";
import { ScreenHeader } from "@/components/ui";
import { BudgetSkeleton } from "@/components/skeleton";
import { useDialog } from "@/data/dialog-context";
import { useToast } from "@/data/toast-context";

export default function BudgetsScreen() {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const { refresh, budgets, monthExpense, categories, createBudget, updateBudget, deleteBudget, copyPreviousMonthBudgets, loading } = useFinance();
  const { runBlocking } = useBlocking();
  const { showDialog } = useDialog();
  const { showToast } = useToast();
  const confirmDelete = (id: string) => showDialog({ title: "Xóa ngân sách?", message: "Hạn mức và lịch sử giao dịch sẽ không bị xóa.", tone: "danger", icon: "trash-outline", actions: [{ label: "Hủy", variant: "secondary" }, { label: "Xóa", variant: "danger", onPress: () => void runBlocking(() => deleteBudget(id), "Đang xóa ngân sách") }] });
  const [sheet, setSheet] = useState<typeof budgets[number] | null | false>(false);
  const [refreshing, setRefreshing] = useState(false);
  const today = localIsoDate();
  const currentBudgets = budgets.filter((item) => item.periodStart <= today && item.periodEnd >= today);
  const totalBudget = currentBudgets.find((item) => item.scope === "total");
  const summaryBudgets = totalBudget ? [totalBudget] : currentBudgets.filter((item) => item.scope === "category");
  const totalSpent = summaryBudgets.reduce((sum, item) => sum + item.spent, 0);
  const totalLimit = summaryBudgets.reduce((sum, item) => sum + item.limit + item.rollover, 0);
  const copyPreviousMonth = () => showDialog({ title: "Sao chép ngân sách tháng trước?", message: "Mực chỉ tạo các hạn mức chưa tồn tại trong tháng này và giữ nguyên thiết lập tự gia hạn.", icon: "copy-outline", actions: [{ label: "Hủy", variant: "secondary" }, { label: "Sao chép", variant: "primary", onPress: () => void runBlocking(() => copyPreviousMonthBudgets(), "Đang sao chép ngân sách").then((count) => showToast(count ? `Đã sao chép ${count} ngân sách.` : "Không có ngân sách tháng trước cần sao chép.", count ? "success" : "info")).catch((error) => showDialog({ title: "Chưa thể sao chép", message: error instanceof Error ? error.message : "Vui lòng thử lại.", tone: "danger", icon: "copy-outline" })) }] });
  const onRefresh = async () => {
    playSound("refresh");
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.tide}
          />
        }
      >
        <ScreenHeader title="Ngân sách" subtitle={currentBudgets.length ? `${currentBudgets.length} hạn mức trong kỳ hiện tại.` : "Tạo hạn mức để chủ động trước khi chi quá tay."} right={<Pressable accessibilityRole="button" onPress={() => setSheet(null)} style={[styles.add, { backgroundColor: colors.tide }]}><Ionicons name="add" size={18} color={colors.white} /><Text style={styles.addText}>Thêm</Text></Pressable>} />
        {loading ? <BudgetSkeleton /> : <>
          <View style={styles.hero}>
            <View style={styles.ring}>
            <Text style={styles.percent}>{totalLimit ? `${Math.round(totalSpent / totalLimit * 100)}%` : "0%"}</Text>
            <Text style={styles.used}>đã dùng</Text>
            </View>
          <View style={styles.heroCopy}>
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.heroLabel}>Còn lại trong ngân sách</Text>
            <Text numberOfLines={1} ellipsizeMode="tail" style={styles.heroValue}>{formatMoney(Math.max(0, totalLimit - totalSpent))}</Text>
            <Text numberOfLines={2} ellipsizeMode="tail" style={styles.heroMeta}>Tổng chi tháng {formatMoney(monthExpense)} · dự báo {formatMoney(summaryBudgets.reduce((sum, item) => sum + item.projectedOverrun, 0))} vượt</Text>
          </View>
        </View>
        <Pressable accessibilityRole="button" onPress={copyPreviousMonth} style={[styles.copyButton, { borderColor: colors.mist, backgroundColor: colors.surface }]}><Ionicons name="copy-outline" size={18} color={colors.tide} /><View style={styles.copyText}><Text style={[styles.copyTitle, { color: colors.ink }]}>Sao chép tháng trước</Text><Text style={[styles.copyBody, { color: colors.inkMuted }]}>Tạo nhanh các hạn mức tháng còn thiếu</Text></View><Ionicons name="chevron-forward" size={18} color={colors.inkMuted} /></Pressable>
        <View style={styles.sectionHeading}>
          <Text style={styles.section}>Theo danh mục</Text>
          <InfoButton
            title="Mốc cảnh báo"
            body="Mực báo chú ý ở 80%, vượt hạn mức ở 100% và cảnh báo nghiêm trọng ở 120%. Dự báo vượt cũng được gửi qua trung tâm thông báo."
          />
        </View>
        {budgets.length ? budgets.map((item) => {
          const effectiveLimit = item.limit + item.rollover;
          const ratio = item.spent / Math.max(1, effectiveLimit);
          const warning = ratio >= 0.8;
          return (
            <View key={item.id} style={styles.card}>
              <View
                style={[styles.categoryIcon, warning && styles.warningIcon]}
              >
                <Ionicons
                  name={
                    item.name === "Ăn uống"
                      ? "restaurant-outline"
                      : item.name === "Di chuyển"
                        ? "car-outline"
                      : item.icon as keyof typeof Ionicons.glyphMap
                  }
                  size={21}
                  color={warning ? colors.coral : colors.tide}
                />
              </View>
              <View style={styles.cardBody}>
                <View style={styles.cardTop}>
                  <Text numberOfLines={1} ellipsizeMode="tail" style={styles.name}>{item.name}</Text>
                  <Text numberOfLines={1} style={[styles.ratio, warning && styles.warning]}>
                    {Math.round(ratio * 100)}%
                  </Text>
                </View>
                <Text numberOfLines={1} ellipsizeMode="tail" style={styles.money}>
                  {formatMoney(item.spent)} trong {formatMoney(effectiveLimit)}{item.rollover ? ` · dư kỳ trước ${formatMoney(item.rollover)}` : ""}
                </Text>
                <Text numberOfLines={1} style={styles.period}>{budgetPeriodLabel(item.periodType)} · {displayShortDate(item.periodStart)}–{displayShortDate(item.periodEnd)}{item.autoRenew ? " · tự gia hạn" : ""}</Text>
                {item.projectedOverrun > 0 ? <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.forecast, { color: colors.coral }]}>Dự báo vượt {formatMoney(item.projectedOverrun)}</Text> : <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.forecast, { color: colors.inkMuted }]}>Dự báo kỳ này {formatMoney(item.projected)}</Text>}
                {item.daysRemaining > 0 ? <Text numberOfLines={1} style={[styles.daily, { color: colors.tide }]}>Có thể chi {formatMoney(item.remainingPerDay)}/ngày trong {item.daysRemaining} ngày còn lại</Text> : null}
                <View style={styles.track}>
                  <View
                    style={[
                      styles.fill,
                      { width: `${Math.min(ratio, 1) * 100}%` },
                      warning && styles.warningFill,
                    ]}
                  />
                </View>
              </View>
              <View style={styles.actions}><Pressable onPress={() => setSheet(item)}><Ionicons name="create-outline" size={19} color={colors.tide} /></Pressable><Pressable onPress={() => confirmDelete(item.id)}><Ionicons name="trash-outline" size={19} color={colors.coral} /></Pressable></View>
            </View>
          );
        }) : <View style={styles.empty}><Ionicons name="pie-chart-outline" size={24} color={colors.tide} /><Text style={styles.emptyTitle}>Chưa có ngân sách</Text><Text style={styles.emptyBody}>Dữ liệu mẫu đã được gỡ. Ngân sách mới sẽ được lưu riêng trong Supabase của bạn.</Text></View>}
        </>}
      </ScrollView><BudgetSheet visible={sheet !== false} budget={sheet || undefined} categories={categories} onClose={() => setSheet(false)} onSaved={async (params) => { if (sheet) await updateBudget(sheet.id, params); else await createBudget(params); setSheet(false); }} />
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    content: { padding: space.lg, paddingBottom: 40 },
    add: { minHeight: 38, borderRadius: radius.pill, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", gap: 4 }, addText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
    copyButton: { width: "100%", minHeight: 64, marginTop: space.md, borderWidth: 1, borderRadius: radius.card, paddingHorizontal: space.md, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", gap: space.md },
    copyText: { flex: 1, minWidth: 0 }, copyTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }, copyBody: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 },
    hero: {
      marginTop: space.xl,
      borderRadius: radius.card,
      padding: space.xl,
      backgroundColor: colors.hero,
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: space.lg,
    },
    ring: {
      width: 88,
      height: 88,
      borderRadius: 44,
      borderWidth: 7,
      borderColor: colors.tide,
      alignItems: "center",
      justifyContent: "center",
    },
    percent: {
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 20,
      color: colors.heroText,
    },
    used: {
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      color: colors.heroMuted,
    },
    heroLabel: {
      fontFamily: "BeVietnamPro_400Regular",
      color: colors.heroMuted,
      fontSize: 11,
    },
    heroValue: {
      fontFamily: "BeVietnamPro_700Bold",
      color: colors.heroText,
      fontSize: 20,
      marginTop: 4,
    },
    heroMeta: {
      fontFamily: "BeVietnamPro_400Regular",
      color: colors.tideSoft,
      fontSize: 10,
      marginTop: 5,
    },
    sectionHeading: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: space.xxl,
      marginBottom: space.md,
    },
    section: {
      fontFamily: "BeVietnamPro_600SemiBold",
      color: colors.ink,
      fontSize: 18,
    },
    card: {
      width: "100%",
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: space.lg,
      marginBottom: space.md,
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
      justifyContent: "flex-start",
    },
    categoryIcon: {
      width: 42,
      height: 42,
      flexShrink: 0,
      borderRadius: radius.field,
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    warningIcon: { backgroundColor: colors.coralSoft },
    heroCopy: { flex: 1, minWidth: 0 },
    cardBody: { flex: 1, minWidth: 0, marginLeft: space.md }, actions: { flexShrink: 0, width: 48, marginLeft: space.sm, gap: space.md, alignItems: "center" },
    cardTop: { width: "100%", flexDirection: "row", alignItems: "center", justifyContent: "space-between", minWidth: 0 },
    name: {
      fontFamily: "BeVietnamPro_600SemiBold",
      color: colors.ink,
      flex: 1,
      minWidth: 0,
      marginRight: space.sm,
      fontSize: 14,
    },
    ratio: {
      fontFamily: "BeVietnamPro_600SemiBold",
      color: colors.tide,
      flexShrink: 0,
      fontSize: 13,
    },
    warning: { color: colors.coral },
    money: {
      fontFamily: "BeVietnamPro_400Regular",
      color: colors.inkMuted,
      fontSize: 10,
      marginTop: 3,
    },
    forecast: { fontFamily: "BeVietnamPro_500Medium", fontSize: 9, marginTop: 4 },
    period: { fontFamily: "BeVietnamPro_400Regular", fontSize: 8, color: colors.inkMuted, marginTop: 3 },
    daily: { fontFamily: "BeVietnamPro_500Medium", fontSize: 9, marginTop: 4 },
    track: {
      height: 6,
      backgroundColor: colors.mist,
      borderRadius: radius.pill,
      overflow: "hidden",
      marginTop: space.md,
    },
    fill: {
      height: "100%",
      backgroundColor: colors.tide,
      borderRadius: radius.pill,
    },
    warningFill: { backgroundColor: colors.coral },
    empty: { backgroundColor: colors.surface, borderRadius: radius.card, padding: space.xl, alignItems: "center" },
    emptyTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14, marginTop: space.md },
    emptyBody: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 18, textAlign: "center", marginTop: space.xs },
  });

const localIsoDate = () => { const value = new Date(); return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`; };
const displayShortDate = (value: string) => { const [year, month, day] = value.split("-"); return `${day}/${month}/${year.slice(2)}`; };
const budgetPeriodLabel = (value: "daily" | "weekly" | "monthly" | "custom") => value === "daily" ? "Ngày" : value === "weekly" ? "Tuần" : value === "monthly" ? "Tháng" : "Tùy chỉnh";
