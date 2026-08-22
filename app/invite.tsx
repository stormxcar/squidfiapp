import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useLocalSearchParams, router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { supabase } from "@/lib/supabase";
import { useAuth } from "@/data/auth-context";
import { useBlocking } from "@/data/blocking-context";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useDialog } from "@/data/dialog-context";
import { toVietnameseErrorMessage } from "@/lib/user-facing-error";

type InvitePreview = { valid: boolean; status: "active" | "invalid" | "closed" | "revoked" | "expired" | "exhausted"; group_name?: string; expires_at?: string; remaining_uses?: number };

export default function InviteScreen() {
  const { colors } = useTheme(); const styles = createStyles(colors); const { session } = useAuth(); const { runBlocking } = useBlocking(); const { showDialog } = useDialog(); const params = useLocalSearchParams<{ token?: string }>(); const [status, setStatus] = useState<string | null>(null); const [preview, setPreview] = useState<InvitePreview | null>(null); const [loading, setLoading] = useState(true); const token = typeof params.token === "string" ? params.token : "";
  useEffect(() => {
    if (!token) { setStatus("Liên kết mời không có mã token."); setLoading(false); return; }
    void runBlocking(async () => {
      const { data, error } = await supabase.rpc("preview_group_invite", { p_token: token });
      if (error) { setStatus(toVietnameseErrorMessage(error, "Lời mời không hợp lệ hoặc đã hết hạn.")); return; }
      const next = data as InvitePreview;
      setPreview(next);
      if (!next.valid) setStatus(inviteStatusMessage(next.status));
    }, "Đang kiểm tra lời mời")
      .catch((error) => setStatus(toVietnameseErrorMessage(error, "Chưa thể kiểm tra lời mời.")))
      .finally(() => setLoading(false));
  }, [runBlocking, token]);
  const accept = async () => { if (!session) { router.replace({ pathname: "/auth", params: { redirect: `/invite?token=${token}` } } as never); return; } try { await runBlocking(async () => { const { data, error } = await supabase.rpc("accept_group_invite", { p_token: token }); if (error) throw error; router.replace("/(tabs)/groups" as never); showDialog({ title: "Đã tham gia nhóm", message: "Bạn có thể bắt đầu chia sẻ chi phí với các thành viên.", tone: "success", icon: "people-outline" }); return data; }, "Đang xác nhận lời mời"); } catch (error) { const message = toVietnameseErrorMessage(error, "Lời mời không hợp lệ hoặc đã hết hạn."); setStatus(message); showDialog({ title: "Lời mời chưa được chấp nhận", message, tone: "danger", icon: "link-outline" }); } };
  return <SafeAreaView style={styles.safe}><View style={styles.card}><View style={[styles.icon, { backgroundColor: preview?.valid ? colors.tideSoft : colors.coralSoft }]}><Ionicons name={preview?.valid ? "people-outline" : "link-outline"} size={30} color={preview?.valid ? colors.tide : colors.coral} /></View><Text style={styles.title}>{loading ? "Đang kiểm tra lời mời…" : preview?.group_name ?? "Lời mời tham gia nhóm"}</Text><Text style={styles.body}>{status ?? (preview?.valid ? `Lời mời còn ${preview.remaining_uses ?? 0} lượt dùng · hết hạn ${new Date(preview.expires_at ?? "").toLocaleString("vi-VN")}.` : "Bạn được mời vào một nhóm chi tiêu trên Mực.")}</Text>{token && preview?.valid ? <Pressable onPress={() => void accept()} style={styles.button}><Text style={styles.buttonText}>{session ? "Tham gia nhóm" : "Đăng nhập để tham gia"}</Text></Pressable> : null}<Pressable onPress={() => router.back()} style={styles.cancel}><Text style={styles.cancelText}>Để sau</Text></Pressable></View></SafeAreaView>;
}
function inviteStatusMessage(status: InvitePreview["status"]) { return status === "closed" ? "Nhóm này đã đóng và không nhận thêm thành viên." : status === "revoked" ? "Chủ nhóm đã thu hồi lời mời." : status === "expired" ? "Lời mời đã hết hạn." : status === "exhausted" ? "Lời mời đã hết số lượt sử dụng." : "Liên kết mời không hợp lệ."; }
const createStyles = (colors: AppColors) => StyleSheet.create({ safe: { flex: 1, backgroundColor: colors.paper, justifyContent: "center", padding: space.lg }, card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: space.xl, alignItems: "center" }, icon: { width: 66, height: 66, borderRadius: 33, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" }, title: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 20, textAlign: "center", marginTop: space.lg }, body: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 12, lineHeight: 19, textAlign: "center", marginTop: space.sm }, button: { minHeight: 50, alignSelf: "stretch", backgroundColor: colors.tide, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginTop: space.xl }, buttonText: { color: colors.white, fontFamily: "BeVietnamPro_700Bold", fontSize: 13 }, cancel: { padding: space.md, marginTop: space.sm }, cancelText: { color: colors.inkMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 12 } });
