import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { FinanceListSkeleton } from "@/components/skeleton";
import { useToast } from "@/data/toast-context";
import { exportSharedReportPdf } from "@/lib/export-utils";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { toVietnameseErrorMessage } from "@/lib/user-facing-error";

type SharedReport = {
  id: string;
  title: string;
  permission: "view" | "download";
  period_start: string;
  period_end: string;
  expires_at: string;
  remaining_views: number;
  report: {
    current: { income: number; expense: number; count: number };
    categories: {
      id: string | null;
      name: string | null;
      amount_minor: number;
      transaction_count: number;
    }[];
  };
};

export default function SharedReportScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { showToast } = useToast();
  const { token } = useLocalSearchParams<{ token?: string }>();
  const [data, setData] = useState<SharedReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!token) {
      setError("Liên kết báo cáo thiếu token.");
      setLoading(false);
      return;
    }
    void (async () => {
      const { data: result, error: queryError } = await supabase.rpc(
        "view_shared_report",
        { p_token: token },
      );
      if (queryError) setError(toVietnameseErrorMessage(queryError, "Chưa thể tải báo cáo được chia sẻ."));
      else setData(result as SharedReport);
      setLoading(false);
    })();
  }, [token]);
  const download = async () => {
    if (!data || data.permission !== "download") return;
    try {
      await exportSharedReportPdf({
        title: data.title,
        start: data.period_start,
        end: data.period_end,
        report: data.report,
      });
    } catch (reason) {
      showToast(
        reason instanceof Error ? reason.message : "Chưa thể tải báo cáo.",
        "error",
      );
    }
  };
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.pageTitle}>Báo cáo được chia sẻ</Text>
          <Text style={styles.subtitle}>Snapshot có giới hạn truy cập</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        {loading ? (
          <FinanceListSkeleton rows={6} />
        ) : error || !data ? (
          <View style={styles.empty}>
            <Ionicons name="link-outline" size={30} color={colors.coral} />
            <Text style={styles.emptyTitle}>Không thể mở báo cáo</Text>
            <Text style={styles.emptyBody}>
              {error ?? "Liên kết không còn khả dụng."}
            </Text>
          </View>
        ) : (
          <>
            <View style={styles.hero}>
              <Text style={styles.heroLabel}>BÁO CÁO SNAPSHOT</Text>
              <Text numberOfLines={2} style={styles.heroTitle}>
                {data.title}
              </Text>
              <Text style={styles.heroMeta}>
                {data.period_start} đến {data.period_end}
              </Text>
            </View>
            <View style={styles.metrics}>
              <View style={styles.metric}>
                <Text style={styles.metricLabel}>Tổng thu</Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[styles.metricValue, { color: colors.tide }]}
                >
                  {Number(data.report.current.income).toLocaleString("vi-VN")} đ
                </Text>
              </View>
              <View style={styles.metric}>
                <Text style={styles.metricLabel}>Tổng chi</Text>
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={[styles.metricValue, { color: colors.coral }]}
                >
                  {Number(data.report.current.expense).toLocaleString("vi-VN")}{" "}
                  đ
                </Text>
              </View>
            </View>
            <View style={styles.summary}>
              <Text style={styles.summaryTitle}>
                {Number(data.report.current.count).toLocaleString("vi-VN")} giao
                dịch
              </Text>
              <Text style={styles.summaryMeta}>
                Còn {data.remaining_views} lượt mở · hết hạn{" "}
                {new Date(data.expires_at).toLocaleString("vi-VN")}
              </Text>
            </View>
            <Text style={styles.section}>Top danh mục</Text>
            <View style={styles.list}>
              {(data.report.categories ?? []).slice(0, 8).map((item, index) => (
                <View
                  key={item.id ?? index}
                  style={[styles.row, index > 0 && styles.divider]}
                >
                  <View style={styles.categoryIcon}>
                    <Ionicons
                      name="pricetag-outline"
                      size={18}
                      color={colors.tide}
                    />
                  </View>
                  <View style={styles.rowCopy}>
                    <Text numberOfLines={1} style={styles.rowTitle}>
                      {item.name ?? "Chưa phân loại"}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {item.transaction_count} giao dịch
                    </Text>
                  </View>
                  <Text style={styles.amount}>
                    {Number(item.amount_minor).toLocaleString("vi-VN")} đ
                  </Text>
                </View>
              ))}
            </View>
            {data.permission === "download" ? (
              <Pressable
                onPress={() => void download()}
                style={({ pressed }) => [
                  styles.primary,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name="download-outline"
                  size={18}
                  color={colors.white}
                />
                <Text style={styles.primaryText}>Tải snapshot PDF</Text>
              </Pressable>
            ) : (
              <View style={styles.viewOnly}>
                <Ionicons
                  name="eye-outline"
                  size={18}
                  color={colors.inkMuted}
                />
                <Text style={styles.viewOnlyText}>
                  Chủ báo cáo chỉ cấp quyền xem.
                </Text>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    header: {
      minHeight: 64,
      paddingHorizontal: space.lg,
      flexDirection: "row",
      alignItems: "center",
    },
    iconButton: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    headerCopy: { flex: 1, minWidth: 0, marginLeft: space.md },
    pageTitle: {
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
    content: { padding: space.lg, paddingBottom: 60 },
    hero: {
      backgroundColor: colors.hero,
      borderRadius: radius.card,
      padding: space.xl,
    },
    heroLabel: {
      color: colors.heroMuted,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 8,
      letterSpacing: 1,
    },
    heroTitle: {
      color: colors.heroText,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 21,
      lineHeight: 29,
      marginTop: space.sm,
    },
    heroMeta: {
      color: colors.heroMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      marginTop: space.md,
    },
    metrics: { flexDirection: "row", gap: space.sm, marginTop: space.lg },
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
      marginTop: 4,
    },
    summary: { paddingVertical: space.lg },
    summaryTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 12,
    },
    summaryMeta: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      marginTop: 3,
    },
    section: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 16,
      marginBottom: space.md,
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
    divider: { borderTopWidth: 1, borderTopColor: colors.mist },
    categoryIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    rowCopy: { flex: 1, minWidth: 0 },
    rowTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 10,
    },
    rowMeta: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 8,
      marginTop: 2,
    },
    amount: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 9,
    },
    primary: {
      minHeight: 50,
      marginTop: space.xl,
      borderRadius: radius.pill,
      backgroundColor: colors.tide,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: space.sm,
    },
    primaryText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 12,
    },
    viewOnly: {
      minHeight: 50,
      marginTop: space.xl,
      borderRadius: radius.field,
      borderWidth: 1,
      borderColor: colors.mist,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: space.sm,
    },
    viewOnlyText: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 10,
    },
    empty: { marginTop: 80, alignItems: "center", padding: space.xl },
    emptyTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 14,
      marginTop: space.md,
    },
    emptyBody: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      lineHeight: 16,
      textAlign: "center",
      marginTop: 4,
    },
    pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
  });
