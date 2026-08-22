import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import type {
  FinanceCategory,
  FinanceTransaction,
} from "@/data/finance-context";
import { formatMoney } from "@/domain/money";
import { useTheme } from "@/theme/theme-context";
import { radius, space } from "@/theme/tokens";

const monthLabel = new Intl.DateTimeFormat("vi-VN", { month: "short" });

export function FinanceCharts({
  transactions,
  categories,
}: {
  transactions: FinanceTransaction[];
  categories: FinanceCategory[];
}) {
  const { colors } = useTheme();
  const monthData = useMemo(() => {
    const now = new Date();
    return Array.from({ length: 6 }, (_, offset) => {
      const date = new Date(now.getFullYear(), now.getMonth() - 5 + offset, 1);
      const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
      const items = transactions.filter((item) =>
        item.occurredOn.startsWith(key),
      );
      return {
        key,
        label: monthLabel.format(date).replace("thg ", "T"),
        income: items
          .filter((item) => item.kind === "income")
          .reduce((sum, item) => sum + item.amount, 0),
        expense: items
          .filter((item) => item.kind === "expense")
          .reduce((sum, item) => sum + Math.abs(item.amount), 0),
      };
    });
  }, [transactions]);
  const maxValue = Math.max(
    1,
    ...monthData.flatMap((item) => [item.income, item.expense]),
  );
  const expenseByCategory = useMemo(() => {
    const now = new Date();
    const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
    const sums = new Map<
      string,
      { name: string; value: number; color: string }
    >();
    transactions
      .filter(
        (item) => item.kind === "expense" && item.occurredOn.startsWith(month),
      )
      .forEach((item) => {
        const key = item.categoryId ?? "uncategorized";
        const previous = sums.get(key);
        sums.set(key, {
          name: item.category,
          value: (previous?.value ?? 0) + Math.abs(item.amount),
          color:
            categories.find((category) => category.id === item.categoryId)
              ?.color ?? "slate",
        });
      });
    const sorted = [...sums.values()].sort((a, b) => b.value - a.value);
    const top = sorted.slice(0, 4);
    const remainder = sorted
      .slice(4)
      .reduce((sum, item) => sum + item.value, 0);
    return remainder > 0
      ? [...top, { name: "Còn lại", value: remainder, color: "remainder" }]
      : top;
  }, [categories, transactions]);
  const totalExpense = expenseByCategory.reduce(
    (sum, item) => sum + item.value,
    0,
  );
  const colorFor = (token: string) =>
    ({
      tide: colors.tide,
      coral: colors.coral,
      amber: "#B7791F",
      blue: "#3267B1",
      violet: "#7356A8",
      slate: "#52606D",
      remainder: colors.heroDivider,
    })[token] ?? colors.inkMuted;
  const circumference = 2 * Math.PI * 43;
  let accumulated = 0;

  return (
    <View style={styles.wrap}>
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={styles.heading}>
          <View style={styles.headingCopy}>
            <Text style={[styles.title, { color: colors.ink }]}>
              Dòng tiền 6 tháng
            </Text>
            <Text style={[styles.caption, { color: colors.inkMuted }]}>
              So sánh thu và chi theo tháng
            </Text>
          </View>
          <View style={styles.legend}>
            <Dot color={colors.tide} label="Thu" colors={colors} />
            <Dot color={colors.coral} label="Chi" colors={colors} />
          </View>
        </View>
        <View style={styles.bars}>
          {monthData.map((item) => (
            <View key={item.key} style={styles.month}>
              <View style={styles.barPair}>
                <View
                  style={[
                    styles.bar,
                    {
                      height: Math.max(3, (76 * item.income) / maxValue),
                      backgroundColor: colors.tide,
                    },
                  ]}
                />
                <View
                  style={[
                    styles.bar,
                    {
                      height: Math.max(3, (76 * item.expense) / maxValue),
                      backgroundColor: colors.coral,
                    },
                  ]}
                />
              </View>
              <Text style={[styles.monthLabel, { color: colors.inkMuted }]}>
                {item.label}
              </Text>
            </View>
          ))}
        </View>
      </View>

      <View
        style={[
          styles.card,
          styles.categoryCard,
          { backgroundColor: colors.surface },
        ]}
      >
        <View>
          <Text style={[styles.title, { color: colors.ink }]}>
            Cơ cấu chi tháng này
          </Text>
          <Text style={[styles.caption, { color: colors.inkMuted }]}>
            {totalExpense
              ? `${formatMoney(totalExpense)} đã ghi nhận`
              : "Chưa có khoản chi"}
          </Text>
        </View>
        <View style={styles.categoryBody}>
          <View style={styles.donut}>
            <Svg width={108} height={108} viewBox="0 0 108 108">
              <Circle
                cx="54"
                cy="54"
                r="43"
                stroke={colors.mist}
                strokeWidth="12"
                fill="none"
              />
              {expenseByCategory.map((item, index) => {
                const length = totalExpense
                  ? (circumference * item.value) / totalExpense
                  : 0;
                const offset = -accumulated;
                accumulated += length;
                return (
                  <Circle
                    key={item.name}
                    cx="54"
                    cy="54"
                    r="43"
                    stroke={colorFor(item.color)}
                    strokeWidth="12"
                    fill="none"
                    strokeDasharray={`${length} ${circumference - length}`}
                    strokeDashoffset={offset}
                    strokeLinecap="butt"
                    rotation="-90"
                    origin="54,54"
                  />
                );
              })}
            </Svg>
            <View style={styles.donutCenter}>
              <Text style={[styles.donutValue, { color: colors.ink }]}>
                {expenseByCategory.length}
              </Text>
              <Text style={[styles.donutLabel, { color: colors.inkMuted }]}>
                danh mục
              </Text>
            </View>
          </View>
          <View style={styles.categoryLegend}>
            {expenseByCategory.length ? (
              expenseByCategory.map((item, index) => (
                <View key={item.name} style={styles.categoryRow}>
                  <View
                    style={[
                      styles.categoryDot,
                      { backgroundColor: colorFor(item.color) },
                    ]}
                  />
                  <Text
                    numberOfLines={1}
                    style={[styles.categoryName, { color: colors.ink }]}
                  >
                    {item.name}
                  </Text>
                  <Text
                    style={[styles.categoryPercent, { color: colors.inkMuted }]}
                  >
                    {Math.round((item.value / totalExpense) * 100)}%
                  </Text>
                </View>
              ))
            ) : (
              <Text style={[styles.empty, { color: colors.inkMuted }]}>
                Thêm giao dịch để biểu đồ tự cập nhật.
              </Text>
            )}
          </View>
        </View>
      </View>
    </View>
  );
}

function Dot({
  color,
  label,
  colors,
}: {
  color: string;
  label: string;
  colors: ReturnType<typeof useTheme>["colors"];
}) {
  return (
    <View style={styles.dotItem}>
      <View style={[styles.dot, { backgroundColor: color }]} />
      <Text style={[styles.legendText, { color: colors.inkMuted }]}>
        {label}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: space.md },
  card: { borderRadius: radius.card, padding: space.lg },
  heading: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
  },
  title: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 },
  caption: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: 3,
  },
  legend: { flexDirection: "row", gap: space.sm, flexShrink: 0 },
  dotItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  dot: { width: 7, height: 7, borderRadius: 4 },
  legendText: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9 },
  bars: {
    height: 110,
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    marginTop: space.lg,
  },
  month: { flex: 1, alignItems: "center", minWidth: 0 },
  barPair: { height: 80, flexDirection: "row", alignItems: "flex-end", gap: 3 },
  bar: { width: 7, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
  monthLabel: {
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 8,
    marginTop: 6,
  },
  headingCopy: { flex: 1, minWidth: 0 },
  categoryCard: { marginTop: 0 },
  categoryBody: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: space.md,
  },
  donut: {
    width: 108,
    height: 108,
    alignItems: "center",
    justifyContent: "center",
  },
  donutCenter: { position: "absolute", alignItems: "center" },
  donutValue: { fontFamily: "BeVietnamPro_700Bold", fontSize: 19 },
  donutLabel: { fontFamily: "BeVietnamPro_400Regular", fontSize: 8 },
  categoryLegend: { flex: 1, marginLeft: space.lg, gap: space.sm },
  categoryRow: { flexDirection: "row", alignItems: "center" },
  categoryDot: { width: 8, height: 8, borderRadius: 4 },
  categoryName: {
    flex: 1,
    marginLeft: space.sm,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 10,
  },
  categoryPercent: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 },
  empty: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 11,
    lineHeight: 17,
  },
});
