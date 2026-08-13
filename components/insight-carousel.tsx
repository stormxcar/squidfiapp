import { useMemo, useRef, useState } from "react";
import { Animated, StyleSheet, Text, View, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { formatMoney } from "@/domain/money";
import type { FinanceBudget, FinanceTransaction } from "@/data/finance-context";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";

type Props = {
  transactions: FinanceTransaction[];
  budgets: FinanceBudget[];
  income: number;
  expense: number;
};

export function InsightCarousel({ transactions, budgets, income, expense }: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  const scrollX = useRef(new Animated.Value(0)).current;
  const net = income - expense;
  const budgetWarnings = budgets.filter((item) => item.limit > 0 && item.spent / item.limit >= 0.8).length;
  const expenseCount = transactions.filter((item) => item.kind === "expense").length;
  const cards = [
    { icon: "pulse-outline" as const, eyebrow: "NHỊP CHI TIÊU", value: `${expenseCount} giao dịch chi`, body: expense ? `Tổng chi tháng này ${formatMoney(expense)}.` : "Ghi giao dịch đầu tiên để Mực bắt đầu phân tích.", accent: colors.tide },
    { icon: net >= 0 ? "trending-up-outline" as const : "trending-down-outline" as const, eyebrow: "DÒNG TIỀN THÁNG", value: `${net >= 0 ? "+" : "−"}${formatMoney(Math.abs(net))}`, body: net >= 0 ? "Thu đang cao hơn chi. Hãy dành một phần cho mục tiêu tiết kiệm." : "Chi đang cao hơn thu. Kiểm tra lại các khoản lớn trong tháng.", accent: net >= 0 ? colors.tide : colors.coral },
    { icon: "shield-checkmark-outline" as const, eyebrow: "SỨC KHỎE NGÂN SÁCH", value: budgetWarnings ? `${budgetWarnings} mục cần chú ý` : "Đang trong vùng an toàn", body: budgets.length ? "Mực theo dõi ngưỡng 80% để bạn phản ứng trước khi vượt hạn mức." : "Tạo ngân sách để nhận cảnh báo chủ động.", accent: budgetWarnings ? colors.coral : colors.tide },
  ];
  const onLayout = (event: LayoutChangeEvent) => setWidth(Math.round(event.nativeEvent.layout.width));
  const onMomentumEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (width) setPage(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  return <View style={styles.section} onLayout={onLayout}>
    <View style={styles.heading}><View><Text style={styles.title}>Góc nhìn nhanh</Text><Text style={styles.subtitle}>Vuốt ngang để xem thêm</Text></View><View style={styles.live}><View style={styles.liveDot} /><Text style={styles.liveText}>LIVE</Text></View></View>
    {width ? <Animated.ScrollView horizontal pagingEnabled decelerationRate="fast" snapToInterval={width} snapToAlignment="start" disableIntervalMomentum showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onMomentumEnd} onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })} scrollEventThrottle={16}>
      {cards.map((card, index) => {
        const scale = scrollX.interpolate({ inputRange: [(index - 1) * width, index * width, (index + 1) * width], outputRange: [0.96, 1, 0.96], extrapolate: "clamp" });
        const opacity = scrollX.interpolate({ inputRange: [(index - 1) * width, index * width, (index + 1) * width], outputRange: [0.72, 1, 0.72], extrapolate: "clamp" });
        return <View key={card.eyebrow} style={{ width }}><Animated.View style={[styles.card, { transform: [{ scale }], opacity }]}><View style={[styles.icon, { backgroundColor: `${card.accent}1A` }]}><Ionicons name={card.icon} size={21} color={card.accent} /></View><View style={styles.copy}><Text style={[styles.eyebrow, { color: card.accent }]}>{card.eyebrow}</Text><Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={styles.value}>{card.value}</Text><Text style={styles.body}>{card.body}</Text></View><Ionicons name="arrow-forward" size={17} color={colors.inkMuted} /></Animated.View></View>;
      })}
    </Animated.ScrollView> : <View style={styles.placeholder} />}
    <View style={styles.dots}>{cards.map((card, index) => <View key={card.eyebrow} style={[styles.dot, index === page && styles.dotActive]} />)}</View>
  </View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  section: { width: "100%", marginTop: space.xxl, overflow: "hidden" },
  heading: { width: "100%", flexDirection: "row", flexWrap: "nowrap", alignItems: "center", justifyContent: "space-between", marginBottom: space.md },
  title: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 18, letterSpacing: -0.3 },
  subtitle: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 },
  live: { flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 5, borderRadius: radius.pill, backgroundColor: colors.tideSoft, paddingHorizontal: 9, paddingVertical: 6 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.tide },
  liveText: { color: colors.tide, fontFamily: "BeVietnamPro_700Bold", fontSize: 8, letterSpacing: 0.8 },
  card: { width: "100%", minHeight: 132, borderRadius: radius.card, borderWidth: 1, borderColor: colors.mist, backgroundColor: colors.surface, padding: space.lg, flexDirection: "row", flexWrap: "nowrap", alignItems: "flex-start" },
  icon: { width: 44, height: 44, flexShrink: 0, borderRadius: 22, alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, minWidth: 0, marginHorizontal: space.md },
  eyebrow: { fontFamily: "BeVietnamPro_700Bold", fontSize: 8, letterSpacing: 0.8 },
  value: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontVariant: ["tabular-nums"], fontSize: 18, marginTop: space.xs },
  body: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16, marginTop: space.xs },
  dots: { height: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.mist },
  dotActive: { width: 20, backgroundColor: colors.tide },
  placeholder: { minHeight: 132, borderRadius: radius.card, backgroundColor: colors.surface },
});
