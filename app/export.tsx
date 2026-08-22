import { useRef, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import * as MediaLibrary from "expo-media-library";
import { captureRef } from "react-native-view-shot";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useAuth } from "@/data/auth-context";
import { useFinance } from "@/data/finance-context";
import { useBlocking } from "@/data/blocking-context";
import { useToast } from "@/data/toast-context";
import { useTheme } from "@/theme/theme-context";
import { formatMoney } from "@/domain/money";
import type { BackupPreview } from "@/domain/backup";
import { createPreRestoreSnapshot, exportTransactionsCsv, exportTransactionsPdf, exportTransactionsXlsx, exportUserBackup, previewUserBackup, restoreUserBackup } from "@/lib/export-utils";
import { radius, space, type AppColors } from "@/theme/tokens";

export default function ExportScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const { balance, transactionCount, refresh } = useFinance();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const reportRef = useRef<View>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [restorePreview, setRestorePreview] = useState<BackupPreview | null>(null);
  const run = async (key: string, task: () => Promise<unknown>, success: string) => { setBusy(key); try { await runBlocking(task, "Đang chuẩn bị tệp"); showToast(success, "success"); } catch (error) { showToast(error instanceof Error ? error.message : "Chưa thể tạo tệp.", "error"); } finally { setBusy(null); } };
  const chooseRestoreFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: "application/json", copyToCacheDirectory: true });
      if (result.canceled || !result.assets[0]) return;
      const content = await FileSystem.readAsStringAsync(result.assets[0].uri);
      setRestorePreview(previewUserBackup(content));
    } catch (error) { showToast(error instanceof Error ? error.message : "Chưa đọc được bản sao lưu.", "error"); }
  };
  const confirmRestore = async () => {
    if (!restorePreview) return;
    setBusy("restore");
    try {
      await runBlocking(async () => {
        await createPreRestoreSnapshot();
        await restoreUserBackup(restorePreview.backup);
        await refresh();
      }, "Đang khôi phục an toàn");
      setRestorePreview(null);
      showToast("Đã khôi phục dữ liệu cá nhân. Snapshot trước khôi phục đã được lưu trong app.", "success", 5000);
    } catch (error) { showToast(error instanceof Error ? error.message : "Chưa thể khôi phục dữ liệu.", "error"); }
    finally { setBusy(null); }
  };
  const saveImage = async () => {
    if (!reportRef.current) return;
    const permission = await MediaLibrary.requestPermissionsAsync();
    if (!permission.granted) throw new Error("Cần quyền thư viện ảnh để lưu báo cáo");
    const uri = await captureRef(reportRef, { format: "png", quality: 0.95 });
    await MediaLibrary.saveToLibraryAsync(uri);
  };
  const userId = session?.user.id;
  return <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]} edges={["top"]}><ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}><View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => router.back()} hitSlop={12}><Ionicons name="arrow-back" size={23} color={colors.ink} /></Pressable><View style={styles.headerCopy}><Text style={[styles.title, { color: colors.ink }]}>Xuất & sao lưu</Text><Text style={[styles.subtitle, { color: colors.inkMuted }]}>Dữ liệu thuộc về bạn, luôn có thể mang đi</Text></View></View>
    <View ref={reportRef} collapsable={false} style={[styles.report, { backgroundColor: colors.hero }]}><View style={styles.reportTop}><View style={styles.reportCopy}><Text style={[styles.reportEyebrow, { color: colors.heroMuted }]}>MỰC · DỮ LIỆU CỦA BẠN</Text><Text style={[styles.reportTitle, { color: colors.heroText }]}>Toàn bộ lịch sử</Text></View><View style={[styles.reportBadge, { backgroundColor: colors.tideSoft }]}><Ionicons name="shield-checkmark-outline" size={20} color={colors.tide} /></View></View><Text adjustsFontSizeToFit numberOfLines={1} style={[styles.reportAmount, { color: colors.heroText }]}>{formatMoney(balance)}</Text><Text style={[styles.reportMeta, { color: colors.heroMuted }]}>{transactionCount.toLocaleString("vi-VN")} giao dịch · tổng hợp trực tiếp từ Supabase</Text></View>
    <Text style={[styles.section, { color: colors.ink }]}>Chia sẻ báo cáo</Text><Action icon="document-text-outline" title="Xuất PDF toàn bộ" body="Tải đầy đủ lịch sử từ Supabase, không phụ thuộc trang đang mở" loading={busy === "pdf"} onPress={userId ? () => void run("pdf", () => exportTransactionsPdf(userId), "Đã tạo PDF toàn bộ giao dịch") : undefined} colors={colors} /><Action icon="image-outline" title="Lưu ảnh vào máy" body="Lưu thẻ tổng quan hiện tại vào thư viện ảnh" loading={busy === "image"} onPress={() => void run("image", saveImage, "Đã lưu ảnh vào thư viện")} colors={colors} /><Action icon="grid-outline" title="Xuất XLSX toàn bộ" body="Hai sheet Tổng quan và Giao dịch, có cột số tiền đúng định dạng" loading={busy === "xlsx"} onPress={userId ? () => void run("xlsx", () => exportTransactionsXlsx(userId), "Đã tạo XLSX toàn bộ giao dịch") : undefined} colors={colors} /><Action icon="list-outline" title="Xuất CSV toàn bộ" body="Tải theo batch 1.000 dòng, phù hợp Excel và Google Sheets" loading={busy === "csv"} onPress={userId ? () => void run("csv", () => exportTransactionsCsv(userId), "Đã tạo CSV toàn bộ giao dịch") : undefined} colors={colors} />
    <Text style={[styles.section, { color: colors.ink }]}>Sao lưu dữ liệu</Text><Action icon="cloud-download-outline" title="Tạo bản sao lưu JSON v2" body="Dữ liệu cá nhân đầy đủ và bản sao chỉ đọc của các nhóm bạn tham gia" loading={busy === "backup"} onPress={userId ? () => void run("backup", exportUserBackup, "Đã tạo bản sao lưu JSON v2") : undefined} colors={colors} /><Action icon="cloud-upload-outline" title="Xem trước & khôi phục" body="Kiểm tra số lượng, tạo snapshot an toàn rồi mới ghi dữ liệu" loading={busy === "restore"} onPress={() => void chooseRestoreFile()} colors={colors} />
    <View style={[styles.safety, { backgroundColor: colors.tideSoft }]}><Ionicons name="information-circle-outline" size={19} color={colors.tide} /><Text style={[styles.safetyText, { color: colors.ink }]}>Dữ liệu nhóm được đưa vào file để lưu trữ và kiểm toán. Khôi phục chỉ ghi dữ liệu cá nhân để không tự ý thay đổi dữ liệu của thành viên khác.</Text></View>
  </ScrollView><RestorePreviewModal preview={restorePreview} busy={busy === "restore"} colors={colors} onClose={() => setRestorePreview(null)} onConfirm={() => void confirmRestore()} /></SafeAreaView>;
}

function RestorePreviewModal({ preview, busy, colors, onClose, onConfirm }: { preview: BackupPreview | null; busy: boolean; colors: AppColors; onClose: () => void; onConfirm: () => void }) {
  if (!preview) return null;
  const rows = [
    ["Tài khoản", preview.personalCounts.accounts], ["Danh mục", preview.personalCounts.categories], ["Giao dịch", preview.personalCounts.transactions], ["Ngân sách", preview.personalCounts.budgets], ["Mục tiêu", preview.personalCounts.savings_goals], ["Khoản nợ", preview.personalCounts.personal_debts], ["Lần trả nợ", preview.personalCounts.personal_debt_payments], ["Giao dịch định kỳ", preview.personalCounts.recurring_transactions], ["Hóa đơn định kỳ", preview.personalCounts.recurring_bills],
  ] as const;
  return <Modal transparent visible animationType="slide" onRequestClose={onClose}><SafeAreaView style={[styles.modalOverlay, { backgroundColor: colors.overlay }]} edges={["bottom"]}><Pressable style={StyleSheet.absoluteFill} onPress={busy ? undefined : onClose} /><View style={[styles.modalSheet, { backgroundColor: colors.surface }]}><View style={[styles.handle, { backgroundColor: colors.mist }]} /><View style={styles.modalHeader}><View style={styles.modalHeaderCopy}><Text style={[styles.modalTitle, { color: colors.ink }]}>Kiểm tra trước khi khôi phục</Text><Text style={[styles.modalSubtitle, { color: colors.inkMuted }]}>Bản sao ngày {new Date(preview.exportedAt).toLocaleString("vi-VN")}</Text></View><Pressable disabled={busy} accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose} style={styles.close}><Ionicons name="close" size={21} color={colors.ink} /></Pressable></View><ScrollView style={styles.previewScroll} contentContainerStyle={styles.previewContent}>{rows.map(([label, count], index) => <View key={label} style={[styles.previewRow, index > 0 && { borderTopColor: colors.mist, borderTopWidth: 1 }]}><Text style={[styles.previewLabel, { color: colors.inkMuted }]}>{label}</Text><Text style={[styles.previewValue, { color: colors.ink }]}>{count.toLocaleString("vi-VN")}</Text></View>)}{preview.groupCount ? <View style={[styles.groupWarning, { backgroundColor: colors.tideSoft }]}><Ionicons name="people-outline" size={20} color={colors.tide} /><View style={styles.warningCopy}><Text style={[styles.warningTitle, { color: colors.ink }]}>{preview.groupCount} nhóm · {preview.groupExpenseCount} chi phí chung</Text><Text style={[styles.warningBody, { color: colors.inkMuted }]}>Có trong file để lưu trữ nhưng không ghi đè khi restore.</Text></View></View> : null}</ScrollView><View style={[styles.modalFooter, { borderTopColor: colors.mist }]}><Pressable disabled={busy} onPress={onClose} style={[styles.cancel, { borderColor: colors.mist }]}><Text style={[styles.cancelText, { color: colors.ink }]}>Hủy</Text></Pressable><Pressable disabled={busy} onPress={onConfirm} style={[styles.confirm, { backgroundColor: colors.tide, opacity: busy ? 0.6 : 1 }]}>{busy ? <ActivityIndicator color={colors.white} /> : <><Ionicons name="shield-checkmark-outline" size={18} color={colors.white} /><Text style={[styles.confirmText, { color: colors.white }]}>Tạo snapshot & khôi phục</Text></>}</Pressable></View></View></SafeAreaView></Modal>;
}

function Action({ icon, title, body, loading, onPress, colors }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string; loading: boolean; onPress?: () => void; colors: AppColors }) { return <Pressable accessibilityRole="button" disabled={loading || !onPress} onPress={onPress} style={({ pressed }) => [styles.action, { backgroundColor: colors.surface, borderColor: colors.mist, opacity: !onPress ? 0.5 : pressed ? 0.72 : 1 }]}><View style={[styles.actionIcon, { backgroundColor: colors.tideSoft }]}><Ionicons name={icon} size={20} color={colors.tide} /></View><View style={styles.actionCopy}><Text numberOfLines={1} style={[styles.actionTitle, { color: colors.ink }]}>{title}</Text><Text numberOfLines={2} style={[styles.actionBody, { color: colors.inkMuted }]}>{body}</Text></View>{loading ? <ActivityIndicator size="small" color={colors.tide} /> : <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />}</Pressable>; }
const styles = StyleSheet.create({ safe: { flex: 1 }, content: { padding: space.lg, paddingBottom: 42 }, header: { flexDirection: "row", alignItems: "center", gap: space.md }, headerCopy: { flex: 1, minWidth: 0 }, title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 22 }, subtitle: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 2 }, report: { marginTop: space.xl, padding: space.lg, borderRadius: radius.card }, reportTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, reportCopy: { flex: 1, minWidth: 0, paddingRight: space.md }, reportEyebrow: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 8, letterSpacing: 1 }, reportTitle: { fontFamily: "BeVietnamPro_700Bold", fontSize: 18, marginTop: 5 }, reportBadge: { width: 42, height: 42, flexShrink: 0, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, reportAmount: { fontFamily: "BeVietnamPro_700Bold", fontSize: 27, marginTop: space.xl, fontVariant: ["tabular-nums"] }, reportMeta: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 3 }, section: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 15, marginTop: space.xxl, marginBottom: space.sm }, action: { width: "100%", minHeight: 76, borderRadius: radius.card, borderWidth: 1, padding: space.md, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", marginBottom: space.sm }, actionIcon: { width: 40, height: 40, flexShrink: 0, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, actionCopy: { flex: 1, minWidth: 0, marginLeft: space.md, paddingRight: space.sm }, actionTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, actionBody: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: 3 }, safety: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, borderRadius: radius.card, padding: space.lg, marginTop: space.md }, safetyText: { flex: 1, minWidth: 0, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 17 }, modalOverlay: { flex: 1, justifyContent: "flex-end" }, modalSheet: { width: "100%", maxHeight: "90%", borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: space.sm }, handle: { width: 42, height: 4, borderRadius: radius.pill, alignSelf: "center" }, modalHeader: { minHeight: 72, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center" }, modalHeaderCopy: { flex: 1, minWidth: 0, paddingRight: space.md }, modalTitle: { fontFamily: "BeVietnamPro_700Bold", fontSize: 18 }, modalSubtitle: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 3 }, close: { width: 42, height: 42, alignItems: "center", justifyContent: "center" }, previewScroll: { flexGrow: 0 }, previewContent: { paddingHorizontal: space.lg, paddingBottom: space.md }, previewRow: { minHeight: 47, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, previewLabel: { fontFamily: "BeVietnamPro_400Regular", fontSize: 11 }, previewValue: { fontFamily: "BeVietnamPro_700Bold", fontSize: 12, fontVariant: ["tabular-nums"] }, groupWarning: { flexDirection: "row", alignItems: "flex-start", gap: space.sm, borderRadius: radius.card, padding: space.md, marginTop: space.md }, warningCopy: { flex: 1, minWidth: 0 }, warningTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }, warningBody: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: 2 }, modalFooter: { borderTopWidth: 1, padding: space.lg, flexDirection: "row", gap: space.sm }, cancel: { minWidth: 86, height: 50, borderWidth: 1, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, cancelText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, confirm: { flex: 1, minWidth: 0, height: 50, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm, paddingHorizontal: space.md }, confirmText: { flexShrink: 1, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 } });
