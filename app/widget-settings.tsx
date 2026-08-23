import { useEffect, useMemo, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { defaultWidgetPreferences, getWidgetPreferences, saveWidgetPreferences } from "@/lib/balance-widget";
import { useToast } from "@/data/toast-context";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";

export default function WidgetSettingsScreen() {
  const { colors } = useTheme();
  const { showToast } = useToast();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [saved, setSaved] = useState(defaultWidgetPreferences);
  const [draft, setDraft] = useState(defaultWidgetPreferences);
  const [loading, setLoading] = useState(true);
  useEffect(() => { void getWidgetPreferences().then((value) => { setSaved(value); setDraft(value); }).finally(() => setLoading(false)); }, []);
  const dirty = draft.hideAmounts !== saved.hideAmounts || draft.showCashFlow !== saved.showCashFlow;
  const save = async () => {
    try { await saveWidgetPreferences(draft); setSaved(draft); showToast("Đã cập nhật widget Mực.", "success"); return true; }
    catch (error) { showToast(error instanceof Error ? error.message : "Chưa thể cập nhật widget.", "error"); return false; }
  };
  const requestLeave = useUnsavedChangesGuard({ dirty, onSave: save });
  return <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={requestLeave} style={styles.iconButton}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable><View style={styles.headerCopy}><Text style={styles.title}>Widget màn hình chính</Text><Text style={styles.subtitle}>Xem nhanh mà vẫn bảo vệ riêng tư</Text></View></View>
    <ScrollView contentContainerStyle={styles.content}>
      {Platform.OS !== "android" ? <View style={styles.notice}><Ionicons name="information-circle-outline" size={20} color={colors.tide} /><Text style={styles.noticeText}>Widget hiện hỗ trợ Android. Cấu hình vẫn được lưu để dùng khi đăng nhập trên thiết bị Android.</Text></View> : null}
      <Text style={styles.sectionTitle}>Xem trước</Text>
      <View style={styles.preview}><Text style={styles.previewLabel}>MỰC | TỔNG QUAN</Text><Text style={styles.previewBalance}>{draft.hideAmounts ? "•••••• đ" : "18.450.000 đ"}</Text>{draft.showCashFlow ? <View style={styles.previewRow}><Text style={styles.previewIncome}>Thu {draft.hideAmounts ? "•••• đ" : "12.000.000 đ"}</Text><Text style={styles.previewExpense}>Chi {draft.hideAmounts ? "•••• đ" : "6.750.000 đ"}</Text></View> : <Text style={styles.previewMeta}>Số dư khả dụng</Text>}<Text style={styles.previewUpdated}>Cập nhật khi dữ liệu thay đổi</Text></View>
      <Text style={styles.sectionTitle}>Nội dung hiển thị</Text>
      <SettingSwitch icon="eye-off-outline" title="Ẩn số tiền" body="Che số dư, thu và chi trên màn hình chính" value={draft.hideAmounts} onValueChange={(value) => setDraft((current) => ({ ...current, hideAmounts: value }))} colors={colors} styles={styles} />
      <SettingSwitch icon="swap-vertical-outline" title="Hiện thu và chi tháng" body="Hiển thị thêm dòng tiền ngay dưới số dư" value={draft.showCashFlow} onValueChange={(value) => setDraft((current) => ({ ...current, showCashFlow: value }))} colors={colors} styles={styles} />
      <Text style={styles.helper}>{loading ? "Đang đọc cấu hình..." : "Widget chỉ chứa bản tóm tắt gần nhất đã lưu trên thiết bị."}</Text>
    </ScrollView>
    <View style={styles.footer}><Pressable accessibilityRole="button" disabled={!dirty || loading} onPress={() => void save()} style={({ pressed }) => [styles.save, (!dirty || loading) && styles.disabled, pressed && styles.pressed]}><Ionicons name="checkmark" size={18} color={colors.white} /><Text style={styles.saveText}>Lưu widget</Text></Pressable></View>
  </SafeAreaView>;
}

function SettingSwitch({ icon, title, body, value, onValueChange, colors, styles }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string; value: boolean; onValueChange: (value: boolean) => void; colors: AppColors; styles: ReturnType<typeof createStyles> }) {
  return <View style={styles.row}><View style={styles.rowIcon}><Ionicons name={icon} size={20} color={colors.tide} /></View><View style={styles.rowCopy}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.rowBody}>{body}</Text></View><Switch value={value} onValueChange={onValueChange} trackColor={{ false: colors.mist, true: colors.tideSoft }} thumbColor={value ? colors.tide : colors.inkMuted} /></View>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.paper }, header: { minHeight: 66, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.mist }, iconButton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" }, headerCopy: { flex: 1, minWidth: 0, paddingHorizontal: space.sm }, title: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 16 }, subtitle: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 }, content: { padding: space.lg, paddingBottom: space.xxl }, notice: { flexDirection: "row", gap: space.sm, padding: space.md, borderRadius: radius.field, backgroundColor: colors.tideSoft }, noticeText: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16 }, sectionTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 15, marginTop: space.xl, marginBottom: space.md }, preview: { minHeight: 164, borderRadius: 24, padding: space.lg, backgroundColor: "#102A2A", justifyContent: "space-between" }, previewLabel: { color: "#8FC9BD", fontFamily: "BeVietnamPro_700Bold", fontSize: 9 }, previewBalance: { color: "#F7F9F8", fontFamily: "BeVietnamPro_700Bold", fontSize: 25, marginTop: space.md }, previewRow: { flexDirection: "row", justifyContent: "space-between", marginTop: space.md }, previewIncome: { color: "#B9DDD5", fontFamily: "BeVietnamPro_500Medium", fontSize: 9 }, previewExpense: { color: "#FFD1CE", fontFamily: "BeVietnamPro_500Medium", fontSize: 9 }, previewMeta: { color: "#D7E8E4", fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: space.md }, previewUpdated: { color: "#819B97", fontFamily: "BeVietnamPro_400Regular", fontSize: 8, marginTop: space.md }, row: { width: "100%", minHeight: 72, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.mist }, rowIcon: { width: 38, height: 38, borderRadius: 19, flexShrink: 0, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" }, rowCopy: { flex: 1, minWidth: 0, marginHorizontal: space.md }, rowTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }, rowBody: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: 2 }, helper: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 15, marginTop: space.md }, footer: { padding: space.lg, borderTopWidth: 1, borderTopColor: colors.mist, backgroundColor: colors.surface }, save: { minHeight: 50, borderRadius: radius.pill, backgroundColor: colors.tide, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm }, saveText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, disabled: { opacity: 0.42 }, pressed: { opacity: 0.76, transform: [{ scale: 0.985 }] } });
