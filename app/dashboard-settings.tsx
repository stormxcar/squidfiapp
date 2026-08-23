import { useEffect, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import {
  defaultDashboardPreferences,
  moveDashboardSection,
  type DashboardSectionId,
} from "@/domain/dashboard-preferences";
import {
  loadDashboardPreferences,
  saveDashboardPreferences,
} from "@/lib/dashboard-preferences";
import { useAuth } from "@/data/auth-context";
import { useToast } from "@/data/toast-context";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";

const metadata: Record<
  DashboardSectionId,
  { title: string; body: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  insights: {
    title: "Gợi ý tài chính",
    body: "Nhận xét nhanh dựa trên thu, chi và ngân sách",
    icon: "sparkles-outline",
  },
  budgets: {
    title: "Ngân sách",
    body: "Ba ngân sách cần theo dõi gần nhất",
    icon: "pie-chart-outline",
  },
  charts: {
    title: "Biểu đồ phân tích",
    body: "Cơ cấu chi và xu hướng dòng tiền",
    icon: "analytics-outline",
  },
  recent: {
    title: "Giao dịch gần đây",
    body: "Ba giao dịch mới nhất",
    icon: "receipt-outline",
  },
};

const quickActions = [
  ["add", "Ghi khoản chi"],
  ["swap-horizontal", "Chuyển tiền"],
  ["scan-outline", "Quét hóa đơn"],
] as const;

export default function DashboardSettingsScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const { showToast } = useToast();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [saved, setSaved] = useState(defaultDashboardPreferences);
  const [draft, setDraft] = useState(defaultDashboardPreferences);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    void loadDashboardPreferences(session?.user.id)
      .then((value) => {
        setSaved(value);
        setDraft(value);
      })
      .finally(() => setLoading(false));
  }, [session?.user.id]);

  const dirty = JSON.stringify(saved) !== JSON.stringify(draft);
  const visibleSections = draft.order.filter((id) => !draft.hidden.includes(id));

  const toggleSection = (id: DashboardSectionId) =>
    setDraft((current) => ({
      ...current,
      hidden: current.hidden.includes(id)
        ? current.hidden.filter((item) => item !== id)
        : [...current.hidden, id],
    }));

  const move = (id: DashboardSectionId, direction: -1 | 1) =>
    setDraft((current) => ({
      ...current,
      order: moveDashboardSection(current.order, id, direction),
    }));

  const save = async () => {
    try {
      const next = await saveDashboardPreferences(session?.user.id, draft);
      setSaved(next);
      setDraft(next);
      showToast("Đã lưu bố cục Tổng quan.", "success");
      return true;
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Chưa thể lưu bố cục.", "error");
      return false;
    }
  };
  const requestLeave = useUnsavedChangesGuard({ dirty, onSave: save });

  const renderPreviewSection = (id: DashboardSectionId, index: number) => {
    const item = metadata[id];
    return (
      <View key={id} style={[styles.previewSection, index > 0 && styles.previewSectionGap]}>
        <View style={styles.previewSectionHeader}>
          <View style={styles.previewSectionIcon}>
            <Ionicons name={item.icon} size={14} color={colors.tide} />
          </View>
          <Text numberOfLines={1} style={styles.previewSectionTitle}>
            {item.title}
          </Text>
          <Ionicons name="ellipsis-horizontal" size={15} color={colors.inkMuted} />
        </View>

        {id === "insights" ? (
          <View style={styles.previewInsight}>
            <View style={[styles.previewLine, styles.previewLineWide]} />
            <View style={[styles.previewLine, styles.previewLineShort]} />
            <View style={styles.previewPill} />
          </View>
        ) : null}

        {id === "budgets" ? (
          <View style={styles.previewBudgetList}>
            {["68%", "42%"].map((width, itemIndex) => (
              <View key={width} style={styles.previewBudgetRow}>
                <View style={[styles.previewLine, itemIndex === 0 ? styles.previewLineWide : styles.previewLineMedium]} />
                <View style={styles.previewTrack}>
                  <View style={[styles.previewTrackFill, { width: width as `${number}%` }]} />
                </View>
              </View>
            ))}
          </View>
        ) : null}

        {id === "charts" ? (
          <View style={styles.previewChart}>
            {[0.46, 0.72, 0.56, 0.86, 0.64].map((height, barIndex) => (
              <View key={barIndex} style={styles.previewBarTrack}>
                <View style={[styles.previewBarFill, { height: `${height * 100}%` }]} />
              </View>
            ))}
          </View>
        ) : null}

        {id === "recent" ? (
          <View style={styles.previewRecentList}>
            {["70%", "52%"].map((width, rowIndex) => (
              <View key={width} style={styles.previewRecentRow}>
                <View style={styles.previewRecentIcon} />
                <View style={styles.previewRecentCopy}>
                  <View style={[styles.previewLine, rowIndex === 0 ? styles.previewLineMedium : styles.previewLineShort]} />
                  <View style={[styles.previewLine, styles.previewLineTiny]} />
                </View>
                <View style={[styles.previewLine, { width: width as `${number}%` }]} />
              </View>
            ))}
          </View>
        ) : null}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={requestLeave}
          style={styles.iconButton}
        >
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Tùy chỉnh Tổng quan</Text>
          <Text style={styles.subtitle}>Ưu tiên đúng thông tin bạn thường xem</Text>
        </View>
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.sectionTitle}>Thao tác nhanh</Text>
        <View style={styles.quickRow}>
          <View style={styles.rowIcon}>
            <Ionicons name="flash-outline" size={20} color={colors.tide} />
          </View>
          <View style={styles.rowCopy}>
            <Text style={styles.rowTitle}>Hiện ba nút thao tác nhanh</Text>
            <Text style={styles.rowBody}>Ghi khoản chi, chuyển tiền và quét hóa đơn</Text>
          </View>
          <Switch
            value={draft.showQuickActions}
            onValueChange={(value) => setDraft((current) => ({ ...current, showQuickActions: value }))}
            trackColor={{ false: colors.mist, true: colors.tideSoft }}
            thumbColor={draft.showQuickActions ? colors.tide : colors.inkMuted}
          />
        </View>

        <Text style={styles.sectionTitle}>Xem trước bố cục</Text>
        <Text style={styles.previewHelper}>
          Thay đổi sẽ hiển thị ngay tại đây. Bản xem trước dùng dữ liệu minh họa và không thay đổi dữ liệu thật.
        </Text>
        <View style={styles.previewShell}>
          <View style={styles.previewTop}>
            <View>
              <Text style={styles.previewEyebrow}>TỔNG QUAN</Text>
              <Text style={styles.previewHeading}>Bức tranh tài chính</Text>
            </View>
            <Ionicons name="eye-outline" size={18} color={colors.heroMuted} />
          </View>
          <View style={styles.previewHero}>
            <Text style={styles.previewHeroLabel}>SỐ DƯ HIỆN TẠI</Text>
            <Text style={styles.previewBalance}>•••••• ₫</Text>
            <View style={styles.previewHeroMeta}>
              <Text style={styles.previewHeroMetaText}>Thu vào  •••</Text>
              <Text style={styles.previewHeroMetaText}>Chi ra  •••</Text>
            </View>
          </View>
          {draft.showQuickActions ? (
            <View style={styles.previewQuickRow}>
              {quickActions.map(([icon, label], index) => (
                <View key={label} style={[styles.previewQuickAction, index === 0 && styles.previewQuickPrimary]}>
                  <Ionicons name={icon} size={14} color={index === 0 ? colors.white : colors.tide} />
                  <Text numberOfLines={1} style={[styles.previewQuickText, index === 0 && styles.previewQuickTextPrimary]}>
                    {label}
                  </Text>
                </View>
              ))}
            </View>
          ) : null}
          {visibleSections.length ? (
            visibleSections.map(renderPreviewSection)
          ) : (
            <View style={styles.previewEmpty}>
              <Ionicons name="eye-off-outline" size={18} color={colors.heroMuted} />
              <Text style={styles.previewEmptyText}>Các section đang được ẩn</Text>
            </View>
          )}
        </View>

        <Text style={styles.sectionTitle}>Thứ tự nội dung</Text>
        <Text style={styles.helper}>
          Dùng mũi tên để đổi vị trí. Tắt công tắc để ẩn một mục mà không xóa dữ liệu.
        </Text>
        <View style={styles.list}>
          {draft.order.map((id, index) => {
            const item = metadata[id];
            const visible = !draft.hidden.includes(id);
            return (
              <View key={id} style={[styles.item, index > 0 && styles.itemBorder]}>
                <View style={styles.rowIcon}>
                  <Ionicons name={item.icon} size={20} color={colors.tide} />
                </View>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle}>{item.title}</Text>
                  <Text style={styles.rowBody}>{item.body}</Text>
                </View>
                <View style={styles.orderActions}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Đưa ${item.title} lên`}
                    disabled={index === 0}
                    onPress={() => move(id, -1)}
                    style={[styles.mini, index === 0 && styles.disabled]}
                  >
                    <Ionicons name="chevron-up" size={18} color={colors.inkMuted} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Đưa ${item.title} xuống`}
                    disabled={index === draft.order.length - 1}
                    onPress={() => move(id, 1)}
                    style={[styles.mini, index === draft.order.length - 1 && styles.disabled]}
                  >
                    <Ionicons name="chevron-down" size={18} color={colors.inkMuted} />
                  </Pressable>
                </View>
                <Switch
                  value={visible}
                  onValueChange={() => toggleSection(id)}
                  trackColor={{ false: colors.mist, true: colors.tideSoft }}
                  thumbColor={visible ? colors.tide : colors.inkMuted}
                />
              </View>
            );
          })}
        </View>

        {!visibleSections.length ? (
          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={20} color={colors.tide} />
            <Text style={styles.noticeText}>
              Bạn đang ẩn mọi section. Thẻ số dư vẫn luôn được giữ để Tổng quan không trở thành màn hình trống.
            </Text>
          </View>
        ) : null}
        <Pressable
          accessibilityRole="button"
          onPress={() => setDraft(defaultDashboardPreferences)}
          style={({ pressed }) => [styles.reset, pressed && styles.pressed]}
        >
          <Ionicons name="refresh-outline" size={18} color={colors.tide} />
          <Text style={styles.resetText}>Khôi phục bố cục mặc định</Text>
        </Pressable>
      </ScrollView>

      <View style={styles.footer}>
        <Pressable
          accessibilityRole="button"
          disabled={!dirty || loading}
          onPress={() => void save()}
          style={({ pressed }) => [styles.save, (!dirty || loading) && styles.disabled, pressed && styles.pressed]}
        >
          <Ionicons name="checkmark" size={18} color={colors.white} />
          <Text style={styles.saveText}>Lưu bố cục</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    header: { minHeight: 66, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.mist },
    iconButton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
    headerCopy: { flex: 1, minWidth: 0, paddingHorizontal: space.sm },
    title: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 16 },
    subtitle: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 },
    content: { padding: space.lg, paddingBottom: space.xxl },
    sectionTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 15, marginTop: space.xl, marginBottom: space.md },
    helper: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16, marginTop: -space.sm, marginBottom: space.md },
    quickRow: { minHeight: 72, flexDirection: "row", alignItems: "center", backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: space.md },
    list: { backgroundColor: colors.surface, borderRadius: radius.card, overflow: "hidden", paddingHorizontal: space.md },
    item: { minHeight: 76, flexDirection: "row", alignItems: "center" },
    itemBorder: { borderTopWidth: 1, borderTopColor: colors.mist },
    rowIcon: { width: 38, height: 38, borderRadius: 19, flexShrink: 0, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" },
    rowCopy: { flex: 1, minWidth: 0, marginHorizontal: space.md },
    rowTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
    rowBody: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: 2 },
    orderActions: { flexDirection: "column", marginRight: space.xs },
    mini: { width: 30, height: 30, alignItems: "center", justifyContent: "center" },
    previewHelper: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16, marginTop: -space.sm, marginBottom: space.md },
    previewShell: { backgroundColor: colors.surface, borderRadius: radius.card, borderWidth: 1, borderColor: colors.mist, padding: space.md, overflow: "hidden" },
    previewTop: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.xs, marginBottom: space.sm },
    previewEyebrow: { color: colors.inkMuted, fontFamily: "BeVietnamPro_700Bold", fontSize: 8, letterSpacing: 1.1 },
    previewHeading: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12, marginTop: 3 },
    previewHero: { borderRadius: radius.card, padding: space.md, backgroundColor: colors.hero },
    previewHeroLabel: { color: colors.heroMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 8 },
    previewBalance: { color: colors.heroText, fontFamily: "BeVietnamPro_700Bold", fontSize: 22, marginTop: space.xs },
    previewHeroMeta: { flexDirection: "row", justifyContent: "space-between", marginTop: space.sm },
    previewHeroMetaText: { color: colors.heroMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 8 },
    previewQuickRow: { flexDirection: "row", gap: space.xs, marginTop: space.sm },
    previewQuickAction: { flex: 1, minWidth: 0, minHeight: 38, borderRadius: radius.field, borderWidth: 1, borderColor: colors.mist, paddingHorizontal: space.xs, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
    previewQuickPrimary: { backgroundColor: colors.tide, borderColor: colors.tide },
    previewQuickText: { flexShrink: 1, color: colors.inkMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 7 },
    previewQuickTextPrimary: { color: colors.white },
    previewSection: { marginTop: space.lg },
    previewSectionGap: { borderTopWidth: 1, borderTopColor: colors.mist, paddingTop: space.md },
    previewSectionHeader: { flexDirection: "row", alignItems: "center", gap: space.xs },
    previewSectionIcon: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" },
    previewSectionTitle: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 },
    previewInsight: { marginTop: space.sm, borderRadius: radius.field, padding: space.sm, backgroundColor: colors.tideSoft },
    previewLine: { height: 5, borderRadius: radius.pill, backgroundColor: colors.mist },
    previewLineWide: { width: "72%", backgroundColor: colors.tide, opacity: 0.72 },
    previewLineMedium: { width: "55%" },
    previewLineShort: { width: "42%", marginTop: 6 },
    previewLineTiny: { width: "32%", height: 4, marginTop: 5 },
    previewPill: { width: 74, height: 18, borderRadius: radius.pill, backgroundColor: colors.surface, marginTop: space.sm },
    previewBudgetList: { gap: space.sm, marginTop: space.sm },
    previewBudgetRow: { gap: 5 },
    previewTrack: { height: 5, borderRadius: radius.pill, backgroundColor: colors.mist, overflow: "hidden" },
    previewTrackFill: { height: "100%", borderRadius: radius.pill, backgroundColor: colors.tide },
    previewChart: { height: 72, marginTop: space.sm, paddingHorizontal: space.sm, flexDirection: "row", alignItems: "flex-end", justifyContent: "space-around", backgroundColor: colors.tideSoft, borderRadius: radius.field },
    previewBarTrack: { width: 13, height: 56, borderRadius: radius.pill, justifyContent: "flex-end", backgroundColor: colors.mist, overflow: "hidden" },
    previewBarFill: { width: "100%", borderRadius: radius.pill, backgroundColor: colors.tide },
    previewRecentList: { gap: space.sm, marginTop: space.sm },
    previewRecentRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
    previewRecentIcon: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.tideSoft },
    previewRecentCopy: { flex: 1, minWidth: 0 },
    previewEmpty: { minHeight: 54, borderRadius: radius.field, marginTop: space.md, alignItems: "center", justifyContent: "center", gap: space.xs, backgroundColor: colors.hero },
    previewEmptyText: { color: colors.heroMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 9 },
    notice: { flexDirection: "row", gap: space.sm, padding: space.md, borderRadius: radius.field, backgroundColor: colors.tideSoft, marginTop: space.md },
    noticeText: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 15 },
    reset: { minHeight: 48, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.mist, marginTop: space.xl, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
    resetText: { color: colors.tide, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
    footer: { padding: space.lg, borderTopWidth: 1, borderTopColor: colors.mist, backgroundColor: colors.surface },
    save: { minHeight: 50, borderRadius: radius.pill, backgroundColor: colors.tide, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
    saveText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
    disabled: { opacity: 0.42 },
    pressed: { opacity: 0.76, transform: [{ scale: 0.985 }] },
  });
