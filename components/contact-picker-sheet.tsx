import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Linking, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Contacts from "expo-contacts";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useDialog } from "@/data/dialog-context";
import { playSound } from "@/lib/sound-effects";

const PAGE_SIZE = 40;

export function ContactPickerSheet({ visible, colors, onClose, onSelect }: { visible: boolean; colors: AppColors; onClose: () => void; onSelect: (contact: Contacts.ExistingContact) => void }) {
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  const [contacts, setContacts] = useState<Contacts.ExistingContact[]>([]);
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(0);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const loadingRef = useRef(false);
  const [permission, setPermission] = useState<Contacts.PermissionStatus | null>(null);
  const { showDialog } = useDialog();

  const loadContacts = useCallback(async (nextPage: number, name: string) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    setLoading(true);
    try {
      const current = await Contacts.getPermissionsAsync();
      let status = current.status;
      if (status !== Contacts.PermissionStatus.GRANTED) status = (await Contacts.requestPermissionsAsync()).status;
      setPermission(status);
      if (status !== Contacts.PermissionStatus.GRANTED) return;
      const response = await Contacts.getContactsAsync({ pageSize: PAGE_SIZE, pageOffset: nextPage * PAGE_SIZE, name: name.trim() || undefined, sort: Contacts.SortTypes.FirstName, fields: [Contacts.Fields.Name, Contacts.Fields.PhoneNumbers, Contacts.Fields.Emails] });
      setContacts((existing) => nextPage === 0 ? response.data : [...existing, ...response.data]);
      setHasNext(response.hasNextPage);
      setPage(nextPage);
    } catch (error) {
      showDialog({ title: "Không thể đọc danh bạ", message: error instanceof Error ? error.message : "Vui lòng thử lại.", tone: "danger", icon: "people-outline" });
    } finally { loadingRef.current = false; setLoading(false); }
  }, [loadingRef, showDialog]);

  useEffect(() => { if (visible) { setQuery(""); setPage(0); setContacts([]); void loadContacts(0, ""); } }, [loadContacts, visible]);
  useEffect(() => { if (!visible) return; const timer = setTimeout(() => { setPage(0); setContacts([]); void loadContacts(0, query); }, 260); return () => clearTimeout(timer); }, [loadContacts, query, visible]);

  const requestSettings = () => { showDialog({ title: "Cần quyền danh bạ", message: "Mực chỉ dùng tên và số điện thoại để bạn chọn người nhận lời mời.", tone: "warning", icon: "people-outline", actions: [{ label: "Để sau", variant: "secondary" }, { label: "Mở Cài đặt", variant: "primary", onPress: () => void Linking.openSettings() }] }); };
  return <Modal transparent visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}><SafeAreaView edges={["bottom"]} style={[styles.overlay, { backgroundColor: colors.overlay }]}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} /><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={[styles.sheet, { backgroundColor: colors.surface }]}><View style={[styles.handle, { backgroundColor: colors.mist }]} /><View style={styles.header}><View style={styles.headerCopy}><Text style={[styles.title, { color: colors.ink }]}>Mời từ danh bạ</Text><Text style={[styles.subtitle, { color: colors.inkMuted }]}>Chọn một người để gửi liên kết nhóm</Text></View><Pressable onPress={onClose}><Ionicons name="close" size={22} color={colors.ink} /></Pressable></View>{permission !== Contacts.PermissionStatus.GRANTED ? <View style={styles.permission}><View style={[styles.permissionIcon, { backgroundColor: colors.tideSoft }]}><Ionicons name="people-outline" size={24} color={colors.tide} /></View><Text style={[styles.permissionTitle, { color: colors.ink }]}>Cho phép truy cập danh bạ</Text><Text style={[styles.permissionBody, { color: colors.inkMuted }]}>Bạn chủ động chọn liên hệ, Mực không tự gửi tin nhắn hay tải toàn bộ danh bạ lên máy chủ.</Text><Pressable onPress={() => void loadContacts(0, query)} style={[styles.primary, { backgroundColor: colors.tide }]}><Text style={styles.primaryText}>Cho phép danh bạ</Text></Pressable>{permission === Contacts.PermissionStatus.DENIED ? <Pressable onPress={requestSettings} style={styles.settingsButton}><Text style={[styles.settingsText, { color: colors.tide }]}>Mở cài đặt quyền</Text></Pressable> : null}</View> : <><View style={[styles.search, { backgroundColor: colors.paper, borderColor: colors.mist }]}><Ionicons name="search-outline" size={18} color={colors.inkMuted} /><TextInput value={query} onChangeText={setQuery} placeholder="Tìm tên liên hệ" placeholderTextColor={colors.inkMuted} style={[styles.searchInput, { color: colors.ink }]} /></View><FlatList data={contacts} keyExtractor={(item) => item.id} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" initialNumToRender={12} windowSize={7} onEndReached={() => { if (hasNext && !loading) void loadContacts(page + 1, query); }} onEndReachedThreshold={0.4} renderItem={({ item }) => <Pressable onPress={() => onSelect(item)} style={({ pressed }) => [styles.contactRow, pressed && styles.pressed]}><View style={[styles.avatar, { backgroundColor: colors.tideSoft }]}><Text style={[styles.avatarText, { color: colors.tide }]}>{initials(item.name)}</Text></View><View style={styles.contactCopy}><Text numberOfLines={1} style={[styles.contactName, { color: colors.ink }]}>{item.name || "Không có tên"}</Text><Text numberOfLines={1} style={[styles.contactMeta, { color: colors.inkMuted }]}>{item.phoneNumbers?.[0]?.number ?? item.emails?.[0]?.email ?? "Chưa có số điện thoại"}</Text></View><Ionicons name="share-social-outline" size={20} color={colors.tide} /></Pressable>} ListEmptyComponent={loading ? <ActivityIndicator color={colors.tide} style={styles.loading} /> : <Text style={[styles.empty, { color: colors.inkMuted }]}>Không tìm thấy liên hệ phù hợp.</Text>} ListFooterComponent={loading && contacts.length ? <ActivityIndicator color={colors.tide} style={styles.loading} /> : null} /></>}</KeyboardAvoidingView></SafeAreaView></Modal>;
}

function initials(name: string) { return name.trim().split(/\s+/).map((part) => part[0]).join("").slice(-2).toLocaleUpperCase("vi") || "?"; }
const styles = StyleSheet.create({ overlay: { flex: 1, justifyContent: "flex-end" }, sheet: { width: "100%", alignSelf: "stretch", maxHeight: "90%", borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: space.sm }, handle: { width: 42, height: 4, borderRadius: radius.pill, alignSelf: "center" }, header: { width: "100%", minHeight: 66, paddingHorizontal: space.lg, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", justifyContent: "space-between" }, headerCopy: { flex: 1, minWidth: 0, paddingRight: space.sm }, title: { flexShrink: 1, fontFamily: "BeVietnamPro_700Bold", fontSize: 18 }, subtitle: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 3 }, search: { alignSelf: "stretch", minHeight: 48, marginHorizontal: space.lg, borderWidth: 1, borderRadius: radius.field, paddingHorizontal: space.md, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", gap: space.sm }, searchInput: { flex: 1, minWidth: 0, fontFamily: "BeVietnamPro_500Medium", fontSize: 12 }, list: { width: "100%", padding: space.lg, gap: space.xs, paddingBottom: space.xxl }, contactRow: { width: "100%", alignSelf: "stretch", minHeight: 64, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", paddingHorizontal: space.md, borderRadius: radius.field }, avatar: { width: 42, height: 42, flexShrink: 0, borderRadius: 21, alignItems: "center", justifyContent: "center" }, avatarText: { fontFamily: "BeVietnamPro_700Bold", fontSize: 12 }, contactCopy: { flex: 1, minWidth: 0, marginLeft: space.md, marginRight: space.sm }, contactName: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, contactMeta: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 3 }, pressed: { opacity: 0.7, backgroundColor: "rgba(23,107,98,0.06)" }, loading: { padding: space.lg }, empty: { textAlign: "center", padding: space.xl, fontFamily: "BeVietnamPro_400Regular", fontSize: 11 }, permission: { alignItems: "center", padding: space.xl, paddingBottom: space.xxl }, permissionIcon: { width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center" }, permissionTitle: { fontFamily: "BeVietnamPro_700Bold", fontSize: 16, marginTop: space.lg }, permissionBody: { fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 18, textAlign: "center", marginTop: space.sm, maxWidth: 300 }, primary: { minHeight: 48, borderRadius: radius.pill, paddingHorizontal: space.xl, alignItems: "center", justifyContent: "center", marginTop: space.xl }, primaryText: { color: "#fff", fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, settingsButton: { padding: space.md, marginTop: space.sm }, settingsText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 } });
