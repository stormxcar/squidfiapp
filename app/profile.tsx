import { useEffect, useMemo, useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";
import { useAuth } from "@/data/auth-context";
import { useFinance } from "@/data/finance-context";
import { useBlocking } from "@/data/blocking-context";
import { useToast } from "@/data/toast-context";
import * as ImagePicker from "expo-image-picker";
import { Image as ExpoImage } from "expo-image";
import { uploadAvatar } from "@/lib/cloudinary";
import { useDialog } from "@/data/dialog-context";
import { NotificationButton } from "@/components/notification-center";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";

export default function ProfileScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { profile, session, loading: authLoading, updateProfile, updateAvatar } = useAuth();
  const { transactions, budgets, accounts } = useFinance();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(profile?.displayName ?? "");
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => setName(profile?.displayName ?? ""), [profile?.displayName]);
  useEffect(() => setAvatarFailed(false), [profile?.avatarUrl]);
  const initials = (profile?.displayName || session?.user.email || "M").trim().split(/\s+/).map((part) => part[0]).join("").slice(-2).toUpperCase();
  const save = async () => {
    try { await runBlocking(() => updateProfile(name), "Đang cập nhật hồ sơ"); setEditing(false); showToast("Tên hiển thị đã được đồng bộ.", "success"); return true; }
    catch (error) { showToast(error instanceof Error ? error.message : "Chưa thể cập nhật hồ sơ.", "error"); return false; }
  };
  const dirty = editing && name.trim() !== (profile?.displayName ?? "").trim();
  const requestLeave = useUnsavedChangesGuard({
    dirty,
    onSave: save,
    onDiscard: () => { setName(profile?.displayName ?? ""); setEditing(false); },
  });
  const chooseAvatar = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        showDialog({ title: "Cần quyền truy cập ảnh", message: "Mực chỉ mở thư viện khi bạn chủ động đổi ảnh đại diện.", tone: "warning", icon: "images-outline", actions: [{ label: "Để sau", variant: "secondary" }, { label: "Mở Cài đặt", variant: "primary", onPress: () => void Linking.openSettings() }] });
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], allowsEditing: true, aspect: [1, 1], quality: 0.82 });
      if (result.canceled || !result.assets[0]) return;
      await runBlocking(async () => {
        const avatarUrl = await uploadAvatar(result.assets[0]);
        await updateAvatar(avatarUrl);
      }, "Đang tải ảnh đại diện");
      showToast("Ảnh đại diện đã được lưu.", "success");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Chưa thể tải ảnh đại diện.", "error");
    }
  };
  const stats = [{ label: "Giao dịch", value: transactions.length }, { label: "Ngân sách", value: budgets.length }, { label: "Tài khoản", value: accounts.length }];
  if (authLoading) return <SafeAreaView style={styles.safe} edges={["top", "bottom"]}><View style={styles.loadingState}><ActivityIndicator size="small" color={colors.tide} /><Text style={styles.loadingText}>Đang tải hồ sơ…</Text></View></SafeAreaView>;
  return <SafeAreaView style={styles.safe} edges={["top", "bottom"]}><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 18}>
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={requestLeave} style={styles.headerButton}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable><Text numberOfLines={1} style={styles.headerTitle}>Hồ sơ cá nhân</Text><View style={styles.headerActions}><NotificationButton /><Pressable accessibilityRole="button" accessibilityLabel={editing ? "Lưu hồ sơ" : "Chỉnh sửa hồ sơ"} onPress={() => editing ? void save() : setEditing(true)} style={styles.headerButton}><Ionicons name={editing ? "checkmark" : "create-outline"} size={22} color={colors.tide} /></Pressable></View></View>
    <ScrollView style={styles.scroll} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" automaticallyAdjustKeyboardInsets={Platform.OS === "ios"} showsVerticalScrollIndicator={false}>
      <View style={styles.profileCard}><Pressable accessibilityRole="button" accessibilityLabel="Đổi ảnh đại diện" onPress={() => void chooseAvatar()} style={({ pressed }) => [styles.avatar, pressed && styles.avatarPressed]}><View style={styles.avatarClip}>{profile?.avatarUrl && !avatarFailed ? <ExpoImage source={profile.avatarUrl} contentFit="cover" cachePolicy="memory-disk" transition={180} onError={() => setAvatarFailed(true)} style={styles.avatarImage} /> : <Text style={styles.avatarText}>{initials}</Text>}</View><View style={styles.cameraBadge}><Ionicons name="camera" size={14} color={colors.white} /></View></Pressable>{editing ? <TextInput autoFocus value={name} onChangeText={setName} placeholder="Biệt danh của bạn" placeholderTextColor={colors.heroMuted} style={styles.nameInput} returnKeyType="done" onSubmitEditing={() => void save()} /> : <Text numberOfLines={1} style={styles.name}>{profile?.displayName || "Chưa đặt biệt danh"}</Text>}<Text numberOfLines={1} style={styles.email}>{session?.user.email}</Text><View style={styles.stats}>{stats.map((item) => <View key={item.label} style={styles.stat}><Text style={styles.statValue}>{item.value}</Text><Text style={styles.statLabel}>{item.label}</Text></View>)}</View></View>
      <View style={styles.note}><Ionicons name="shield-checkmark-outline" size={20} color={colors.tide} /><Text style={styles.noteText}>Hồ sơ và dữ liệu tài chính được đồng bộ với Supabase, bảo vệ bằng chính sách truy cập theo người dùng.</Text></View>
      <View style={styles.card}><ProfileRow icon="camera-outline" label="Ảnh đại diện" description="Chọn ảnh từ thư viện điện thoại" colors={colors} onPress={() => void chooseAvatar()} /><ProfileRow icon="person-outline" label="Biệt danh của bạn" description={editing ? "Đang chỉnh sửa biệt danh" : "Tên mọi người nhìn thấy trong nhóm"} colors={colors} onPress={() => setEditing(true)} /><ProfileRow icon="mail-outline" label="Email đăng nhập" description={session?.user.email ?? ""} colors={colors} onPress={() => router.push("/account-security" as never)} /><ProfileRow icon="lock-closed-outline" label="Tài khoản & phiên đăng nhập" description="Đổi email, thu hồi phiên hoặc xóa tài khoản" colors={colors} onPress={() => router.push("/account-security" as never)} /></View>
    </ScrollView>
  </KeyboardAvoidingView></SafeAreaView>;
}

function ProfileRow({ icon, label, description, colors, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; description: string; colors: AppColors; onPress: () => void }) { return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [stylesBase.row, pressed && stylesBase.pressed]}><View style={[stylesBase.rowIcon, { backgroundColor: colors.tideSoft }]}><Ionicons name={icon} size={19} color={colors.tide} /></View><View style={stylesBase.rowCopy}><Text style={[stylesBase.rowText, { color: colors.ink }]}>{label}</Text><Text numberOfLines={1} style={[stylesBase.rowDescription, { color: colors.inkMuted }]}>{description}</Text></View><Ionicons name="chevron-forward" size={18} color={colors.inkMuted} /></Pressable>; }
const stylesBase = StyleSheet.create({ row: { width: "100%", alignSelf: "stretch", minHeight: 68, paddingVertical: space.sm, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", justifyContent: "flex-start", borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: "rgba(127,127,127,0.22)" }, rowIcon: { width: 38, height: 38, flexShrink: 0, borderRadius: 19, alignItems: "center", justifyContent: "center" }, rowCopy: { flex: 1, minWidth: 0, marginLeft: space.md, paddingRight: space.sm }, rowText: { flexShrink: 1, fontFamily: "BeVietnamPro_500Medium", fontSize: 12 }, rowDescription: { flexShrink: 1, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 }, pressed: { opacity: 0.72 } });
const createStyles = (colors: AppColors) => StyleSheet.create({
  safe: { flex: 1, width: "100%", backgroundColor: colors.paper }, flex: { flex: 1, minWidth: 0 }, scroll: { flex: 1, width: "100%" }, header: { width: "100%", height: 58, paddingHorizontal: space.lg, flexDirection: "row", flexWrap: "nowrap", alignItems: "center" }, headerButton: { width: 42, height: 42, flexShrink: 0, alignItems: "center", justifyContent: "center" }, headerTitle: { flex: 1, minWidth: 0, marginLeft: space.xs, color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 16 }, headerActions: { flexShrink: 0, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", gap: space.xs }, content: { width: "100%", padding: space.lg, paddingBottom: 40 }, loadingState: { flex: 1, alignItems: "center", justifyContent: "center", gap: space.sm }, loadingText: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 11 },
  profileCard: { width: "100%", overflow: "visible", borderRadius: radius.card, alignItems: "center", padding: space.xl, backgroundColor: colors.hero }, avatar: { width: 82, height: 82, flexShrink: 0, alignItems: "center", justifyContent: "center", overflow: "visible" }, avatarClip: { width: 82, height: 82, borderRadius: 41, overflow: "hidden", backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" }, avatarImage: { width: 82, height: 82 }, avatarText: { color: colors.tide, fontFamily: "BeVietnamPro_700Bold", fontSize: 22 }, avatarPressed: { opacity: 0.76, transform: [{ scale: 0.97 }] }, cameraBadge: { position: "absolute", zIndex: 2, elevation: 2, right: -2, bottom: -2, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.tide, borderWidth: 3, borderColor: colors.hero, alignItems: "center", justifyContent: "center" }, name: { maxWidth: "100%", color: colors.heroText, fontFamily: "BeVietnamPro_700Bold", fontSize: 21, marginTop: space.md }, nameInput: { minWidth: 180, maxWidth: "100%", color: colors.heroText, borderBottomWidth: 1, borderBottomColor: colors.tide, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 18, textAlign: "center", marginTop: space.md, paddingVertical: 4 }, email: { maxWidth: "100%", color: colors.heroMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 11, marginTop: 3 }, stats: { width: "100%", flexDirection: "row", flexWrap: "nowrap", borderTopWidth: 1, borderTopColor: colors.heroDivider, marginTop: space.xl, paddingTop: space.lg }, stat: { flex: 1, minWidth: 0, alignItems: "center" }, statValue: { color: colors.heroText, fontFamily: "BeVietnamPro_700Bold", fontSize: 18 }, statLabel: { color: colors.heroMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 },
  note: { width: "100%", borderRadius: radius.card, padding: space.lg, flexDirection: "row", flexWrap: "nowrap", alignItems: "flex-start", gap: space.md, marginTop: space.md, backgroundColor: colors.tideSoft }, noteText: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 18 }, card: { width: "100%", borderRadius: radius.card, paddingHorizontal: space.lg, marginTop: space.xl, backgroundColor: colors.surface },
});
