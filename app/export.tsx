import { useRef, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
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
import { exportTransactionsCsv, exportTransactionsPdf, exportUserBackup, restoreUserBackup } from "@/lib/export-utils";
import { radius, space } from "@/theme/tokens";

export default function ExportScreen() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const { transactions } = useFinance();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const reportRef = useRef<View>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, task: () => Promise<unknown>, success: string) => { setBusy(key); try { await runBlocking(task, "Đang chuẩn bị tệp"); showToast(success, "success"); } catch (error) { showToast(error instanceof Error ? error.message : "Chưa thể tạo tệp.", "error"); } finally { setBusy(null); } };
  const restore = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: "application/json", copyToCacheDirectory: true });
    if (result.canceled || !result.assets[0]) return;
    await run("restore", async () => { const content = await FileSystem.readAsStringAsync(result.assets[0].uri); await restoreUserBackup(content); }, "Đã khôi phục dữ liệu");
  };
  const saveImage = async () => {
    if (!reportRef.current) return;
    const permission = await MediaLibrary.requestPermissionsAsync();
    if (!permission.granted) throw new Error("Cần quyền thư viện ảnh để lưu báo cáo");
    const uri = await captureRef(reportRef, { format: "png", quality: 0.95 });
    await MediaLibrary.saveToLibraryAsync(uri);
  };
  const total = transactions.reduce((sum, item) => sum + item.amount, 0);
  return <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]} edges={["top"]}><ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}><View style={styles.header}><Pressable onPress={() => router.back()} hitSlop={12}><Ionicons name="arrow-back" size={23} color={colors.ink} /></Pressable><View style={styles.headerCopy}><Text style={[styles.title, { color: colors.ink }]}>Xuất & sao lưu</Text><Text style={[styles.subtitle, { color: colors.inkMuted }]}>Dữ liệu thuộc về bạn, luôn có thể mang đi</Text></View></View>
    <View ref={reportRef} collapsable={false} style={[styles.report, { backgroundColor: colors.hero }]}><View style={styles.reportTop}><View><Text style={[styles.reportEyebrow, { color: colors.heroMuted }]}>MỰC · BÁO CÁO NHANH</Text><Text style={[styles.reportTitle, { color: colors.heroText }]}>Lịch sử giao dịch</Text></View><View style={[styles.reportBadge, { backgroundColor: colors.tideSoft }]}><Ionicons name="wallet-outline" size={20} color={colors.tide} /></View></View><Text style={[styles.reportAmount, { color: colors.heroText }]}>{formatMoney(total)}</Text><Text style={[styles.reportMeta, { color: colors.heroMuted }]}>{transactions.length}{transactions.length >= 50 ? "+" : ""} giao dịch đã tải</Text></View>
    <Text style={[styles.section, { color: colors.ink }]}>Chia sẻ báo cáo</Text><Action icon="document-text-outline" title="Xuất PDF" body="Báo cáo trình bày đẹp, phù hợp gửi hoặc in" loading={busy === "pdf"} onPress={() => void run("pdf", () => exportTransactionsPdf(transactions), "Đã tạo PDF báo cáo")} colors={colors} /><Action icon="image-outline" title="Lưu ảnh vào máy" body="Lưu thẻ tổng quan hiện tại vào thư viện ảnh" loading={busy === "image"} onPress={() => void run("image", saveImage, "Đã lưu ảnh vào thư viện")} colors={colors} /><Action icon="grid-outline" title="Xuất CSV" body="Mở bằng Excel hoặc Google Sheets" loading={busy === "csv"} onPress={() => void run("csv", () => exportTransactionsCsv(transactions), "Đã tạo CSV giao dịch")} colors={colors} />
    <Text style={[styles.section, { color: colors.ink }]}>Sao lưu dữ liệu</Text><Action icon="cloud-download-outline" title="Tạo bản sao lưu JSON" body="Bao gồm tài khoản, danh mục, giao dịch và ngân sách" loading={busy === "backup"} onPress={() => session ? void run("backup", () => exportUserBackup(session.user.id), "Đã tạo bản sao lưu JSON") : undefined} colors={colors} /><Action icon="cloud-upload-outline" title="Khôi phục từ JSON" body="Dữ liệu trùng ID sẽ được cập nhật an toàn" loading={busy === "restore"} onPress={() => void restore()} colors={colors} />
  </ScrollView></SafeAreaView>;
}

function Action({ icon, title, body, loading, onPress, colors }: { icon: keyof typeof Ionicons.glyphMap; title: string; body: string; loading: boolean; onPress?: () => void; colors: ReturnType<typeof useTheme>["colors"] }) { return <Pressable disabled={loading || !onPress} onPress={onPress} style={({ pressed }) => [styles.action, { backgroundColor: colors.surface, borderColor: colors.mist, opacity: !onPress ? 0.5 : pressed ? 0.72 : 1 }]}><View style={[styles.actionIcon, { backgroundColor: colors.tideSoft }]}><Ionicons name={icon} size={20} color={colors.tide} /></View><View style={styles.actionCopy}><Text style={[styles.actionTitle, { color: colors.ink }]}>{title}</Text><Text style={[styles.actionBody, { color: colors.inkMuted }]}>{body}</Text></View>{loading ? <ActivityIndicator size="small" color={colors.tide} /> : <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />}</Pressable>; }
const styles = StyleSheet.create({ safe: { flex: 1 }, content: { padding: space.lg, paddingBottom: 42 }, header: { flexDirection: "row", alignItems: "center", gap: space.md }, headerCopy: { flex: 1 }, title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 22 }, subtitle: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 2 }, report: { marginTop: space.xl, padding: space.lg, borderRadius: radius.card }, reportTop: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" }, reportEyebrow: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 8, letterSpacing: 1 }, reportTitle: { fontFamily: "BeVietnamPro_700Bold", fontSize: 18, marginTop: 5 }, reportBadge: { width: 42, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, reportAmount: { fontFamily: "BeVietnamPro_700Bold", fontSize: 27, marginTop: space.xl, fontVariant: ["tabular-nums"] }, reportMeta: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 3 }, section: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 15, marginTop: space.xxl, marginBottom: space.sm }, action: { minHeight: 72, borderRadius: radius.card, borderWidth: 1, padding: space.md, flexDirection: "row", alignItems: "center", marginBottom: space.sm }, actionIcon: { width: 40, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, actionCopy: { flex: 1, marginLeft: space.md, paddingRight: space.sm }, actionTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, actionBody: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: 3 } });
