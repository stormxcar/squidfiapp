import { useCallback, useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import {
  DateRangePicker,
  formatDisplayDate,
} from "@/components/date-range-picker";
import { FinanceListSkeleton } from "@/components/skeleton";
import { useAuth } from "@/data/auth-context";
import { useFinance } from "@/data/finance-context";
import { useToast } from "@/data/toast-context";
import {
  comparisonPercent,
  reportPresetRange,
  reportSeriesMax,
  type ReportPreset,
} from "@/domain/reporting";
import { exportTransactionsCsvByRange } from "@/lib/export-utils";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/theme/theme-context";
import { playSound } from "@/lib/sound-effects";
import { toVietnameseErrorMessage } from "@/lib/user-facing-error";
import { radius, space, type AppColors } from "@/theme/tokens";

const FILTER_KEY = "muc.report.filter.v1";
type Total = { income: number; expense: number; count: number };
type Report = {
  current: Total;
  previous: Total;
  series: { period: string; income: number; expense: number }[];
  categories: {
    id: string | null;
    name: string | null;
    icon_key: string | null;
    color_token: string | null;
    amount_minor: number;
    transaction_count: number;
  }[];
  merchants: {
    id: string;
    name: string;
    amount_minor: number;
    transaction_count: number;
  }[];
  accounts: {
    id: string;
    name: string;
    type: string;
    income_minor: number;
    expense_minor: number;
  }[];
  calendar: {
    day: string;
    income_minor: number;
    expense_minor: number;
    transaction_count: number;
  }[];
};
const emptyReport: Report = {
  current: { income: 0, expense: 0, count: 0 },
  previous: { income: 0, expense: 0, count: 0 },
  series: [],
  categories: [],
  merchants: [],
  accounts: [],
  calendar: [],
};

export default function ReportsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { session } = useAuth();
  const { setTransactionQuery } = useFinance();
  const { showToast } = useToast();
  const [preset, setPreset] = useState<ReportPreset>("month");
  const initial = reportPresetRange("month");
  const [range, setRange] = useState(initial);
  const [picker, setPicker] = useState(false);
  const [report, setReport] = useState<Report>(emptyReport);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    void AsyncStorage.getItem(FILTER_KEY)
      .then((value) => {
        if (!value) return;
        const parsed = JSON.parse(value);
        if (parsed?.preset && parsed?.start && parsed?.end) {
          setPreset(parsed.preset);
          setRange({ start: parsed.start, end: parsed.end });
        }
      })
      .catch(() => undefined);
  }, []);
  const load = useCallback(async () => {
    if (!session?.user.id) return;
    setError(null);
    const { data, error: queryError } = await supabase.rpc(
      "get_finance_report",
      {
        p_owner_id: session.user.id,
        p_start: range.start,
        p_end: range.end,
        p_granularity: preset,
      },
    );
    if (queryError) throw queryError;
    setReport((data ?? emptyReport) as Report);
    await AsyncStorage.setItem(
      FILTER_KEY,
      JSON.stringify({ preset, ...range }),
    );
  }, [preset, range, session?.user.id]);
  useEffect(() => {
    setLoading(true);
    void load()
      .catch((reason) =>
        setError(
          toVietnameseErrorMessage(reason, "Chưa thể tải báo cáo."),
        ),
      )
      .finally(() => setLoading(false));
  }, [load]);
  const choosePreset = (next: ReportPreset) => {
    setPreset(next);
    setRange(reportPresetRange(next));
  };
  const drill = (query: {
    categoryId?: string;
    accountId?: string;
    dateStart?: string;
    dateEnd?: string;
  }) => {
    setTransactionQuery({
      dateStart: query.dateStart ?? range.start,
      dateEnd: query.dateEnd ?? range.end,
      categoryId: query.categoryId,
      accountId: query.accountId,
    });
    router.push("/(tabs)/transactions");
  };
  const refresh = async () => {
    playSound("refresh");
    setRefreshing(true);
    try {
      await load();
    } catch (reason) {
      showToast(
        reason instanceof Error ? reason.message : "Chưa thể làm mới báo cáo.",
        "error",
      );
    } finally {
      setRefreshing(false);
    }
  };
  const expenseChange = comparisonPercent(
    Number(report.current.expense),
    Number(report.previous.expense),
  );
  const max = reportSeriesMax(
    report.series.map((item) => ({
      income: Number(item.income),
      expense: Number(item.expense),
    })),
  );
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={21} color={colors.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Báo cáo tài chính</Text>
          <Text style={styles.subtitle}>
            Số liệu tổng hợp trực tiếp từ Supabase
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            accessibilityLabel="Chia sẻ báo cáo có quyền hạn"
            onPress={() => router.push("/report-sharing" as never)}
            style={styles.iconButton}
          >
            <Ionicons
              name="share-social-outline"
              size={20}
              color={colors.tide}
            />
          </Pressable>
          <Pressable
            accessibilityLabel="Xuất báo cáo CSV"
            onPress={() =>
              session?.user.id &&
              void exportTransactionsCsvByRange(
                session.user.id,
                range.start,
                range.end,
              ).catch((reason) =>
                showToast(
                  reason instanceof Error
                    ? reason.message
                    : "Chưa thể xuất báo cáo.",
                  "error",
                ),
              )
            }
            style={styles.iconButton}
          >
            <Ionicons name="download-outline" size={20} color={colors.tide} />
          </Pressable>
        </View>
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
        <View style={styles.segment}>
          {(["day", "week", "month", "year"] as ReportPreset[]).map((item) => (
            <Pressable
              key={item}
              onPress={() => choosePreset(item)}
              style={[
                styles.segmentItem,
                preset === item && styles.segmentActive,
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  preset === item && styles.segmentTextActive,
                ]}
              >
                {
                  (
                    {
                      day: "Ngày",
                      week: "Tuần",
                      month: "Tháng",
                      year: "Năm",
                    } as const
                  )[item]
                }
              </Text>
            </Pressable>
          ))}
        </View>
        <Pressable onPress={() => setPicker(true)} style={styles.range}>
          <View>
            <Text style={styles.rangeLabel}>Khoảng báo cáo</Text>
            <Text style={styles.rangeValue}>
              {formatDisplayDate(range.start)} - {formatDisplayDate(range.end)}
            </Text>
          </View>
          <Ionicons name="calendar-outline" size={20} color={colors.tide} />
        </Pressable>
        {loading ? (
          <FinanceListSkeleton rows={6} />
        ) : error ? (
          <View style={styles.error}>
            <Ionicons
              name="cloud-offline-outline"
              size={26}
              color={colors.coral}
            />
            <Text style={styles.errorTitle}>Chưa thể tải báo cáo</Text>
            <Text style={styles.meta}>{error}</Text>
            <Pressable onPress={() => void refresh()} style={styles.retry}>
              <Text style={styles.retryText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.metrics}>
              <Metric
                label="Thu nhập"
                value={Number(report.current.income)}
                color={colors.tide}
                styles={styles}
              />
              <Metric
                label="Chi tiêu"
                value={Number(report.current.expense)}
                color={colors.coral}
                styles={styles}
              />
            </View>
            <View style={styles.comparison}>
              <View>
                <Text style={styles.sectionTitle}>So với kỳ trước</Text>
                <Text style={styles.meta}>
                  {report.current.count.toLocaleString("vi-VN")} giao dịch trong
                  kỳ
                </Text>
              </View>
              <Text
                style={[
                  styles.change,
                  {
                    color:
                      expenseChange === null
                        ? colors.inkMuted
                        : expenseChange > 0
                          ? colors.coral
                          : colors.tide,
                  },
                ]}
              >
                {expenseChange === null
                  ? "Chưa đủ dữ liệu"
                  : `${expenseChange > 0 ? "+" : ""}${expenseChange}% chi tiêu`}
              </Text>
            </View>
            <SectionTitle title="Dòng tiền theo kỳ" styles={styles} />
            <View style={styles.chart}>
              {report.series.length ? (
                report.series.map((item) => (
                  <View key={item.period} style={styles.barColumn}>
                    <View style={styles.barArea}>
                      <View
                        style={[
                          styles.bar,
                          {
                            height: Math.max(
                              3,
                              (76 * Number(item.income)) / max,
                            ),
                            backgroundColor: colors.tide,
                          },
                        ]}
                      />
                      <View
                        style={[
                          styles.bar,
                          {
                            height: Math.max(
                              3,
                              (76 * Number(item.expense)) / max,
                            ),
                            backgroundColor: colors.coral,
                          },
                        ]}
                      />
                    </View>
                    <Text numberOfLines={1} style={styles.barLabel}>
                      {shortDate(item.period, preset)}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={styles.empty}>Chưa có dữ liệu trong kỳ.</Text>
              )}
            </View>
            <SectionTitle title="Top danh mục" styles={styles} />
            <View style={styles.list}>
              {report.categories.length ? (
                report.categories.slice(0, 6).map((item, index) => (
                  <Pressable
                    key={item.id ?? `none-${index}`}
                    onPress={() => drill({ categoryId: item.id ?? undefined })}
                    style={[styles.row, index > 0 && styles.divider]}
                  >
                    <View
                      style={[
                        styles.categoryIcon,
                        {
                          backgroundColor: categoryColor(
                            item.color_token,
                            colors,
                          ).soft,
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          (item.icon_key ??
                            "receipt-outline") as keyof typeof Ionicons.glyphMap
                        }
                        size={18}
                        color={categoryColor(item.color_token, colors).solid}
                      />
                    </View>
                    <View style={styles.rowCopy}>
                      <Text numberOfLines={1} style={styles.rowTitle}>
                        {item.name ?? "Chưa phân loại"}
                      </Text>
                      <Text style={styles.meta}>
                        {item.transaction_count} giao dịch
                      </Text>
                    </View>
                    <Text style={styles.rowAmount}>
                      {Number(item.amount_minor).toLocaleString("vi-VN")} đ
                    </Text>
                    <Ionicons
                      name="chevron-forward"
                      size={16}
                      color={colors.inkMuted}
                    />
                  </Pressable>
                ))
              ) : (
                <Text style={styles.empty}>Chưa có khoản chi để xếp hạng.</Text>
              )}
            </View>
            <SectionTitle title="Merchant / người nhận" styles={styles} />
            <View style={styles.list}>
              {report.merchants.length ? (
                report.merchants.slice(0, 5).map((item, index) => (
                  <View
                    key={item.id}
                    style={[styles.row, index > 0 && styles.divider]}
                  >
                    <View style={styles.categoryIcon}>
                      <Ionicons
                        name="storefront-outline"
                        size={18}
                        color={colors.tide}
                      />
                    </View>
                    <View style={styles.rowCopy}>
                      <Text numberOfLines={1} style={styles.rowTitle}>
                        {item.name}
                      </Text>
                      <Text style={styles.meta}>
                        {item.transaction_count} giao dịch
                      </Text>
                    </View>
                    <Text style={styles.rowAmount}>
                      {Number(item.amount_minor).toLocaleString("vi-VN")} đ
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={styles.empty}>
                  Gắn merchant vào giao dịch để xem thống kê.
                </Text>
              )}
            </View>
            <SectionTitle title="Dòng tiền theo tài khoản" styles={styles} />
            <View style={styles.list}>
              {report.accounts.map((item, index) => (
                <Pressable
                  key={item.id}
                  onPress={() => drill({ accountId: item.id })}
                  style={[styles.accountRow, index > 0 && styles.divider]}
                >
                  <View style={styles.rowCopy}>
                    <Text style={styles.rowTitle}>{item.name}</Text>
                    <Text style={styles.meta}>
                      Thu {Number(item.income_minor).toLocaleString("vi-VN")} đ
                    </Text>
                  </View>
                  <Text style={[styles.rowAmount, { color: colors.coral }]}>
                    Chi {Number(item.expense_minor).toLocaleString("vi-VN")} đ
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={colors.inkMuted}
                  />
                </Pressable>
              ))}
            </View>
            <SectionTitle title="Lịch giao dịch" styles={styles} />
            <View style={styles.calendar}>
              {report.calendar.length ? (
                report.calendar.map((item) => (
                  <Pressable
                    key={item.day}
                    onPress={() =>
                      drill({ dateStart: item.day, dateEnd: item.day })
                    }
                    style={[
                      styles.day,
                      item.expense_minor > 0 && {
                        backgroundColor: colors.coralSoft,
                      },
                    ]}
                  >
                    <Text style={styles.dayNumber}>
                      {Number(item.day.slice(-2))}
                    </Text>
                    <Text style={styles.dayCount}>
                      {item.transaction_count}
                    </Text>
                  </Pressable>
                ))
              ) : (
                <Text style={styles.empty}>
                  Chưa có ngày phát sinh giao dịch.
                </Text>
              )}
            </View>
          </>
        )}
      </ScrollView>
      <DateRangePicker
        visible={picker}
        mode="range"
        value={range}
        onApply={(value) => {
          if (value.start && value.end) {
            setRange({ start: value.start, end: value.end });
            const days =
              Math.round(
                (new Date(`${value.end}T12:00:00`).getTime() -
                  new Date(`${value.start}T12:00:00`).getTime()) /
                  86400000,
              ) + 1;
            setPreset(
              days > 730
                ? "year"
                : days > 90
                  ? "month"
                  : days > 31
                    ? "week"
                    : "day",
            );
          }
        }}
        onClose={() => setPicker(false)}
      />
    </SafeAreaView>
  );
}
function Metric({
  label,
  value,
  color,
  styles,
}: {
  label: string;
  value: number;
  color: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return (
    <View style={styles.metric}>
      <Text style={styles.metricLabel}>{label}</Text>
      <Text style={[styles.metricValue, { color }]}>
        {value.toLocaleString("vi-VN")} đ
      </Text>
    </View>
  );
}
function SectionTitle({
  title,
  styles,
}: {
  title: string;
  styles: ReturnType<typeof createStyles>;
}) {
  return <Text style={styles.sectionTitle}>{title}</Text>;
}
const shortDate = (value: string, preset: ReportPreset) =>
  preset === "year"
    ? value.slice(0, 4)
    : preset === "month"
      ? `T${Number(value.slice(5, 7))}`
      : `${value.slice(8, 10)}/${value.slice(5, 7)}`;
const categoryColor = (token: string | null, colors: AppColors) =>
  ({
    tide: { solid: colors.tide, soft: colors.tideSoft },
    coral: { solid: colors.coral, soft: colors.coralSoft },
    amber: { solid: "#B7791F", soft: "#FFF4D6" },
    blue: { solid: "#3267B1", soft: "#E8F1FF" },
    violet: { solid: "#7356A8", soft: "#F0EAFE" },
    slate: { solid: "#52606D", soft: "#E9EEF2" },
  })[token ?? "tide"] ?? { solid: colors.tide, soft: colors.tideSoft };
const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    header: {
      minHeight: 64,
      paddingHorizontal: space.lg,
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
    },
    iconButton: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    headerCopy: { flex: 1, minWidth: 0 },
    headerActions: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.xs,
    },
    title: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 20,
    },
    subtitle: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      marginTop: 2,
    },
    content: {
      padding: space.lg,
      paddingTop: space.sm,
      paddingBottom: 60,
      gap: space.md,
    },
    segment: {
      height: 44,
      padding: 4,
      borderRadius: radius.pill,
      backgroundColor: colors.surface,
      flexDirection: "row",
    },
    segmentItem: {
      flex: 1,
      borderRadius: radius.pill,
      alignItems: "center",
      justifyContent: "center",
    },
    segmentActive: { backgroundColor: colors.tide },
    segmentText: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 10,
    },
    segmentTextActive: {
      color: colors.white,
      fontFamily: "BeVietnamPro_700Bold",
    },
    range: {
      minHeight: 62,
      paddingHorizontal: space.md,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    rangeLabel: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
    },
    rangeValue: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 11,
      marginTop: 3,
    },
    metrics: { flexDirection: "row", gap: space.sm },
    metric: {
      flex: 1,
      minWidth: 0,
      paddingVertical: space.lg,
      borderBottomWidth: 1,
      borderBottomColor: colors.mist,
    },
    metricLabel: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
    },
    metricValue: {
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 16,
      marginTop: 5,
    },
    comparison: {
      minHeight: 62,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      gap: space.md,
    },
    change: {
      flexShrink: 0,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 10,
    },
    sectionTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 15,
      marginTop: space.md,
    },
    meta: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      lineHeight: 14,
      marginTop: 2,
    },
    chart: {
      minHeight: 118,
      flexDirection: "row",
      alignItems: "flex-end",
      paddingVertical: space.md,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      paddingHorizontal: space.sm,
    },
    barColumn: { flex: 1, minWidth: 28, alignItems: "center" },
    barArea: {
      height: 80,
      flexDirection: "row",
      alignItems: "flex-end",
      gap: 3,
    },
    bar: { width: 7, borderTopLeftRadius: 4, borderTopRightRadius: 4 },
    barLabel: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 7,
      marginTop: 5,
    },
    list: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      overflow: "hidden",
    },
    row: {
      minHeight: 62,
      paddingHorizontal: space.md,
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
    },
    accountRow: {
      minHeight: 58,
      paddingHorizontal: space.md,
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
    },
    divider: { borderTopWidth: 1, borderTopColor: colors.mist },
    categoryIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
      flexShrink: 0,
    },
    rowCopy: { flex: 1, minWidth: 0 },
    rowTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 10,
    },
    rowAmount: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 9,
      fontVariant: ["tabular-nums"],
      flexShrink: 0,
    },
    calendar: { flexDirection: "row", flexWrap: "wrap", gap: 7 },
    day: {
      width: "12.5%",
      aspectRatio: 1,
      borderRadius: radius.field,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    dayNumber: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 10,
    },
    dayCount: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 7,
      marginTop: 2,
    },
    empty: {
      padding: space.lg,
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      lineHeight: 16,
    },
    error: {
      alignItems: "center",
      padding: space.xl,
      gap: space.sm,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
    },
    errorTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 13,
    },
    retry: {
      minHeight: 40,
      paddingHorizontal: space.lg,
      borderRadius: radius.pill,
      backgroundColor: colors.tide,
      alignItems: "center",
      justifyContent: "center",
    },
    retryText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 10,
    },
  });
