import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Animated,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import * as Haptics from "expo-haptics";
import { useFinance } from "@/data/finance-context";
import { formatMoney } from "@/domain/money";
import { IconButton, ScreenHeader, SectionTitle } from "@/components/ui";
import { FinanceCharts } from "@/components/finance-charts";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useTour } from "@/data/tour-context";
import { InfoButton } from "@/components/info-button";
import { useTheme } from "@/theme/theme-context";
import { playSound } from "@/lib/sound-effects";
import { ProfileButton } from "@/components/profile-button";
import { useAuth } from "@/data/auth-context";
import { NotificationButton } from "@/components/notification-center";
import { InsightCarousel } from "@/components/insight-carousel";
import { DashboardSkeleton } from "@/components/skeleton";
import { defaultDashboardPreferences, type DashboardSectionId } from "@/domain/dashboard-preferences";
import { loadDashboardPreferences } from "@/lib/dashboard-preferences";

const BALANCE_VISIBLE_KEY = "muc.balance.visible";

export default function DashboardScreen() {
  const { colors } = useTheme();
  const styles = useMemo(
    () => StyleSheet.create(createStyleSheet(colors) as any),
    [colors],
  );
  const { profile, session } = useAuth();
  const {
    transactions,
    categories,
    budgets,
    balance,
    monthIncome,
    monthExpense,
    refresh,
    loading,
  } = useFinance();
  const [refreshing, setRefreshing] = useState(false);
  const [balanceVisible, setBalanceVisible] = useState(true);
  const [flipped, setFlipped] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [dashboardPreferences, setDashboardPreferences] = useState(defaultDashboardPreferences);
  const flip = useRef(new Animated.Value(0)).current;
  const { startTour } = useTour();
  useEffect(() => {
    AsyncStorage.multiGet(["muc.tour.pending", BALANCE_VISIBLE_KEY])
      .then((entries) => {
        const pending = entries[0][1];
        const storedVisibility = entries[1][1];
        if (storedVisibility !== null)
          setBalanceVisible(storedVisibility === "true");
        if (pending === "true") {
          void AsyncStorage.removeItem("muc.tour.pending");
          startTour();
        }
      })
      .catch(() => undefined);
  }, [startTour]);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      void loadDashboardPreferences(session?.user.id).then((value) => {
        if (active) setDashboardPreferences(value);
      });
      return () => { active = false; };
    }, [session?.user.id]),
  );
  const toggleFlip = () => {
    const next = !flipped;
    setFlipped(next);
    Animated.spring(flip, {
      toValue: next ? 1 : 0,
      useNativeDriver: true,
      stiffness: 150,
      damping: 18,
    }).start();
    void Haptics.selectionAsync();
  };
  const toggleBalance = () => {
    setBalanceVisible((current) => {
      const next = !current;
      void AsyncStorage.setItem(BALANCE_VISIBLE_KEY, String(next));
      return next;
    });
  };
  const addTransaction = () => {
    void Haptics.selectionAsync();
    router.push("/add-transaction");
  };
  const onRefresh = async () => {
    playSound("refresh");
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };
  const masked = (value: number, sign = "") =>
    balanceVisible ? `${sign}${formatMoney(value)}` : "•••••••• đ";
  const netFlow = monthIncome - monthExpense;
  const savingsRate =
    monthIncome > 0 ? Math.round((netFlow / monthIncome) * 100) : 0;
  const dailySafe = Math.max(0, netFlow) / 30;
  const frontRotation = flip.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "180deg"],
  });
  const backRotation = flip.interpolate({
    inputRange: [0, 1],
    outputRange: ["180deg", "360deg"],
  });

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.tide}
          />
        }
      >
        <ScreenHeader
          title={`Chào ${profile?.displayName || "bạn"}`}
          subtitle="Tiền của bạn đang đi đâu hôm nay?"
          spacing="lg"
          right={
            <View style={styles.headerActions}>
              <IconButton
                name="search-outline"
                label="Tìm kiếm"
                onPress={() => router.push("/search")}
              />
              <NotificationButton />
              <ProfileButton />
            </View>
          }
        />

        {loading ? (
          <DashboardSkeleton />
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={
                flipped ? "Quay lại xem số dư" : "Lật thẻ xem phân tích"
              }
              onPress={toggleFlip}
              style={styles.flipContainer}
            >
              <Animated.View
                style={[
                  styles.balanceCard,
                  styles.cardFace,
                  {
                    transform: [
                      { perspective: 900 },
                      { rotateY: frontRotation },
                    ],
                  },
                ]}
              >
                <View style={styles.balanceTop}>
                  <Text style={styles.balanceLabel}>Số dư khả dụng</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      balanceVisible ? "Ẩn số tiền" : "Hiện số tiền"
                    }
                    hitSlop={12}
                    onPress={(event) => {
                      event.stopPropagation();
                      toggleBalance();
                    }}
                    style={styles.eyeButton}
                  >
                    <Ionicons
                      name={balanceVisible ? "eye-outline" : "eye-off-outline"}
                      size={20}
                      color={colors.tideSoft}
                    />
                  </Pressable>
                </View>
                <Text style={styles.balance}>{masked(balance)}</Text>
                <View style={styles.cashFlow}>
                  <View style={styles.flowBlock}>
                    <Text style={styles.flowLabel}>Thu tháng này</Text>
                    <Text style={styles.flowValue}>
                      {masked(monthIncome, "+")}
                    </Text>
                  </View>
                  <View style={styles.flowDivider} />
                  <View style={styles.flowBlock}>
                    <Text style={styles.flowLabel}>Chi tháng này</Text>
                    <Text style={styles.flowValue}>
                      {masked(monthExpense, "-")}
                    </Text>
                  </View>
                </View>
                <View style={styles.flipHint}>
                  <Ionicons
                    name="sync-outline"
                    size={13}
                    color={colors.heroMuted}
                  />
                  <Text style={styles.flipHintText}>
                    Chạm thẻ để xem phân tích
                  </Text>
                </View>
              </Animated.View>
              <Animated.View
                style={[
                  styles.balanceCard,
                  styles.cardFace,
                  styles.backFace,
                  {
                    transform: [
                      { perspective: 900 },
                      { rotateY: backRotation },
                    ],
                  },
                ]}
              >
                <View style={styles.balanceTop}>
                  <Text style={styles.balanceLabel}>Sức khỏe dòng tiền</Text>
                  <Ionicons
                    name="analytics-outline"
                    size={20}
                    color={colors.tideSoft}
                  />
                </View>
                <Text style={styles.backValue}>{savingsRate}%</Text>
                <Text style={styles.backLabel}>tỷ lệ tiết kiệm tháng này</Text>
                <View style={styles.backStats}>
                  <View>
                    <Text style={styles.flowLabel}>Dòng tiền ròng</Text>
                    <Text style={styles.flowValue}>
                      {masked(netFlow, netFlow >= 0 ? "+" : "-")}
                    </Text>
                  </View>
                  <View>
                    <Text style={styles.flowLabel}>Mức chi gợi ý mỗi ngày</Text>
                    <Text style={[styles.flowValue, styles.textRight]}>
                      {masked(dailySafe)}
                    </Text>
                  </View>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={(event) => {
                    event.stopPropagation();
                    setDetailsOpen(true);
                  }}
                  style={styles.detailButton}
                >
                  <Text style={styles.detailButtonText}>Xem chi tiết</Text>
                  <Ionicons
                    name="arrow-forward"
                    size={15}
                    color={colors.heroText}
                  />
                </Pressable>
              </Animated.View>
            </Pressable>

            {dashboardPreferences.showQuickActions ? <View style={styles.quickRow}>
              <QuickAction
                styles={styles}
                colors={colors}
                icon="add"
                label="Ghi khoản chi"
                primary
                onPress={addTransaction}
              />
              <QuickAction
                styles={styles}
                colors={colors}
                icon="swap-horizontal"
                label="Chuyển tiền"
                onPress={addTransaction}
              />
              <QuickAction
                styles={styles}
                colors={colors}
                icon="scan-outline"
                label="Quét hóa đơn"
                onPress={() => router.push("/scan-receipt")}
              />
            </View> : null}

            {dashboardPreferences.order.map((sectionId) =>
              dashboardPreferences.hidden.includes(sectionId) ? null : (
                <DashboardSection
                  key={sectionId}
                  id={sectionId}
                  transactions={transactions}
                  categories={categories}
                  budgets={budgets}
                  monthIncome={monthIncome}
                  monthExpense={monthExpense}
                  masked={masked}
                  colors={colors}
                  styles={styles}
                />
              ),
            )}
          </>
        )}
      </ScrollView>
      <BalanceDetailsSheet
        visible={detailsOpen}
        onClose={() => setDetailsOpen(false)}
        balance={balance}
        income={monthIncome}
        expense={monthExpense}
        savingsRate={savingsRate}
        dailySafe={dailySafe}
        colors={colors}
      />
    </SafeAreaView>
  );
}

function DashboardSection({ id, transactions, categories, budgets, monthIncome, monthExpense, masked, colors, styles }: { id: DashboardSectionId; transactions: any[]; categories: any[]; budgets: any[]; monthIncome: number; monthExpense: number; masked: (value: number, sign?: string) => string; colors: AppColors; styles: any }) {
  if (id === "insights") return <InsightCarousel transactions={transactions} budgets={budgets} income={monthIncome} expense={monthExpense} />;
  if (id === "budgets") return <View style={styles.section}>
    <View style={styles.sectionHeading}><SectionTitle action="Xem chi tiết" onPress={() => router.push("/(tabs)/budgets")}>Ngân sách đang theo dõi</SectionTitle><InfoButton title="Ngân sách" body="Mức đã dùng được tính từ các khoản chi thật trong kỳ ngân sách." /></View>
    <View style={styles.budgetCard}>{budgets.length ? budgets.slice(0, 3).map((budget) => { const ratio = budget.limit > 0 ? Math.min(budget.spent / budget.limit, 1) : 0; const warning = ratio >= 0.8; return <View key={budget.id} style={styles.budgetItem}><View style={styles.budgetHeading}><Text numberOfLines={1} style={styles.budgetName}>{budget.name}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[styles.budgetAmount, warning && styles.warning]}>{formatMoney(budget.spent)} / {formatMoney(budget.limit)}</Text></View><View style={styles.track}><View style={[styles.fill, { width: `${ratio * 100}%` }, warning && styles.fillWarning]} /></View></View>; }) : <EmptyText styles={styles} text="Chưa có ngân sách. Tạo ngân sách để nhận cảnh báo chi tiêu." />}</View>
  </View>;
  if (id === "charts") return <View style={styles.section}><SectionTitle action="Báo cáo" onPress={() => router.push("/reports" as never)}>Phân tích tài chính</SectionTitle><FinanceCharts transactions={transactions} categories={categories} /></View>;
  return <View style={styles.section}>
    <SectionTitle action="Xem tất cả" onPress={() => router.push("/(tabs)/transactions")}>Giao dịch gần đây</SectionTitle>
    <View style={styles.transactionList}>{transactions.length ? transactions.slice(0, 3).map((item, index) => <View key={item.id} style={[styles.transaction, index > 0 && styles.transactionBorder]}><View style={styles.transactionIcon}><Ionicons name={item.icon as keyof typeof Ionicons.glyphMap} size={20} color={colors.tide} /></View><View style={styles.transactionBody}><Text numberOfLines={1} style={styles.transactionTitle}>{item.title}</Text><Text numberOfLines={1} style={styles.meta}>{item.category} | {item.date}</Text></View><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.78} style={[styles.transactionAmount, item.amount > 0 && styles.income]}>{item.amount > 0 ? "+" : "-"}{masked(item.amount)}</Text></View>) : <EmptyText styles={styles} text="Chưa có giao dịch. Bắt đầu bằng khoản thu hoặc chi đầu tiên." />}</View>
  </View>;
}

function EmptyText({ styles, text }: { styles: any; text: string }) {
  return (
    <View style={styles.empty}>
      <Ionicons name="sparkles-outline" size={19} style={styles.emptyIcon} />
      <Text style={styles.emptyText}>{text}</Text>
    </View>
  );
}
function QuickAction({
  icon,
  label,
  primary,
  onPress,
  styles,
  colors,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  primary?: boolean;
  onPress?: () => void;
  styles: any;
  colors: AppColors;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.quickAction,
        primary && styles.quickPrimary,
        pressed && styles.pressed,
      ]}
    >
      <View style={[styles.quickIcon, primary && styles.quickIconPrimary]}>
        <Ionicons
          name={icon}
          size={21}
          color={primary ? colors.white : colors.tide}
        />
      </View>
      <Text
        numberOfLines={2}
        style={[styles.quickLabel, primary && styles.quickLabelPrimary]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function BalanceDetailsSheet({
  visible,
  onClose,
  balance,
  income,
  expense,
  savingsRate,
  dailySafe,
  colors,
}: {
  visible: boolean;
  onClose: () => void;
  balance: number;
  income: number;
  expense: number;
  savingsRate: number;
  dailySafe: number;
  colors: AppColors;
}) {
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  const rows = [
    {
      icon: "wallet-outline",
      label: "Tổng số dư",
      value: formatMoney(balance),
    },
    {
      icon: "trending-up-outline",
      label: "Thu tháng này",
      value: formatMoney(income),
    },
    {
      icon: "trending-down-outline",
      label: "Chi tháng này",
      value: formatMoney(expense),
    },
    {
      icon: "leaf-outline",
      label: `Tiết kiệm ${savingsRate}%`,
      value: `${formatMoney(dailySafe)}/ngày`,
    },
  ] as const;
  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[sheetStyles.overlay, { backgroundColor: colors.overlay }]}
        edges={["bottom"]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[sheetStyles.sheet, { backgroundColor: colors.surface }]}>
          <View
            style={[sheetStyles.handle, { backgroundColor: colors.mist }]}
          />
          <View style={sheetStyles.header}>
            <View>
              <Text style={[sheetStyles.title, { color: colors.ink }]}>
                Chi tiết tài chính
              </Text>
              <Text style={[sheetStyles.subtitle, { color: colors.inkMuted }]}>
                Tính từ dữ liệu đã đồng bộ
              </Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={onClose}
              style={sheetStyles.close}
            >
              <Ionicons name="close" size={21} color={colors.ink} />
            </Pressable>
          </View>
          {rows.map((row, index) => (
            <View
              key={row.label}
              style={[
                sheetStyles.row,
                index > 0 && { borderTopWidth: 1, borderTopColor: colors.mist },
              ]}
            >
              <View
                style={[
                  sheetStyles.rowIcon,
                  { backgroundColor: colors.tideSoft },
                ]}
              >
                <Ionicons name={row.icon} size={19} color={colors.tide} />
              </View>
              <Text style={[sheetStyles.rowLabel, { color: colors.ink }]}>
                {row.label}
              </Text>
              <Text style={[sheetStyles.rowValue, { color: colors.ink }]}>
                {row.value}
              </Text>
            </View>
          ))}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const sheetStyles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: space.lg,
    paddingTop: space.sm,
  },
  handle: { width: 42, height: 4, borderRadius: 3, alignSelf: "center" },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: space.lg,
  },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 19 },
  subtitle: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: 3,
  },
  close: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  row: { minHeight: 62, flexDirection: "row", alignItems: "center" },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  rowLabel: {
    flex: 1,
    marginLeft: space.md,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 12,
  },
  rowValue: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 12,
    fontVariant: ["tabular-nums"],
  },
});

const createStyleSheet = (colors: AppColors) => ({
  safe: { flex: 1, backgroundColor: colors.paper },
  content: { padding: space.lg, paddingBottom: 36 },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    flexShrink: 0,
  },
  flipContainer: { height: 220 },
  balanceCard: {
    backgroundColor: colors.hero,
    borderRadius: radius.card,
    padding: space.xl,
  },
  cardFace: {
    position: "absolute",
    width: "100%",
    height: 220,
    backfaceVisibility: "hidden",
  },
  backFace: { top: 0 },
  balanceTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  balanceLabel: {
    fontFamily: "BeVietnamPro_400Regular",
    color: colors.tideSoft,
    fontSize: 13,
  },
  eyeButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
    marginTop: -9,
    marginRight: -9,
  },
  balance: {
    fontFamily: "BeVietnamPro_700Bold",
    fontVariant: ["tabular-nums"],
    color: colors.heroText,
    fontSize: 30,
    letterSpacing: -1,
    marginTop: space.sm,
  },
  cashFlow: { flexDirection: "row", alignItems: "center", marginTop: space.xl },
  flowBlock: { flex: 1 },
  flowLabel: {
    color: colors.heroMuted,
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
  },
  flowValue: {
    color: colors.heroText,
    fontFamily: "BeVietnamPro_600SemiBold",
    fontVariant: ["tabular-nums"],
    fontSize: 12,
    marginTop: 3,
  },
  flowDivider: {
    width: 1,
    height: 32,
    backgroundColor: colors.heroDivider,
    marginHorizontal: space.lg,
  },
  flipHint: {
    marginTop: space.lg,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  flipHintText: {
    color: colors.heroMuted,
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 9,
  },
  backValue: {
    color: colors.heroText,
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 31,
    marginTop: space.sm,
  },
  backLabel: {
    color: colors.heroMuted,
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
  },
  backStats: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: space.lg,
  },
  textRight: { textAlign: "right" },
  detailButton: {
    marginTop: space.md,
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    alignSelf: "flex-end",
  },
  detailButtonText: {
    color: colors.heroText,
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 10,
  },
  quickRow: {
    width: "100%",
    flexDirection: "row",
    gap: space.sm,
    marginTop: space.md,
  },
  quickAction: {
    flex: 1,
    minWidth: 0,
    minHeight: 90,
    borderRadius: radius.card,
    backgroundColor: colors.surface,
    padding: space.md,
    justifyContent: "space-between",
    borderWidth: 1,
    borderColor: colors.mist,
  },
  quickPrimary: { backgroundColor: colors.tide, borderColor: colors.tide },
  quickIcon: {
    width: 33,
    height: 33,
    borderRadius: radius.pill,
    backgroundColor: colors.tideSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  quickIconPrimary: { backgroundColor: "rgba(255,255,255,0.14)" },
  quickLabel: {
    flexShrink: 1,
    fontFamily: "BeVietnamPro_600SemiBold",
    color: colors.ink,
    fontSize: 10,
    lineHeight: 14,
  },
  quickLabelPrimary: { color: colors.white },
  pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  section: { marginTop: space.xxl },
  sectionHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  budgetCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    padding: space.lg,
  },
  budgetItem: { marginBottom: space.lg },
  budgetHeading: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: space.sm,
    marginBottom: 10,
  },
  budgetName: {
    fontFamily: "BeVietnamPro_500Medium",
    color: colors.ink,
    fontSize: 12,
  },
  budgetAmount: {
    fontFamily: "BeVietnamPro_500Medium",
    fontVariant: ["tabular-nums"],
    color: colors.inkMuted,
    fontSize: 10,
  },
  warning: { color: colors.coral },
  track: {
    height: 6,
    borderRadius: radius.pill,
    backgroundColor: colors.mist,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: radius.pill,
    backgroundColor: colors.tide,
  },
  fillWarning: { backgroundColor: colors.coral },
  transactionList: {
    width: "100%",
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    paddingHorizontal: space.lg,
  },
  transaction: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: space.lg,
  },
  transactionBorder: { borderTopWidth: 1, borderTopColor: colors.mist },
  transactionIcon: {
    width: 42,
    height: 42,
    flexShrink: 0,
    borderRadius: radius.field,
    backgroundColor: colors.tideSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  transactionBody: { flex: 1, minWidth: 0, marginLeft: space.md },
  transactionTitle: {
    fontFamily: "BeVietnamPro_600SemiBold",
    color: colors.ink,
    fontSize: 12,
  },
  meta: {
    fontFamily: "BeVietnamPro_400Regular",
    color: colors.inkMuted,
    fontSize: 9,
    marginTop: 3,
  },
  transactionAmount: {
    flexShrink: 0,
    maxWidth: "40%",
    fontFamily: "BeVietnamPro_600SemiBold",
    fontVariant: ["tabular-nums"],
    color: colors.ink,
    fontSize: 11,
  },
  income: { color: colors.tide },
  empty: {
    paddingVertical: space.xl,
    alignItems: "center",
    flexDirection: "row",
    justifyContent: "center",
    gap: space.sm,
  },
  emptyIcon: { color: colors.tide },
  emptyText: {
    flex: 1,
    fontFamily: "BeVietnamPro_400Regular",
    color: colors.inkMuted,
    fontSize: 11,
    lineHeight: 17,
  },
});
