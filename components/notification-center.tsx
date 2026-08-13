import { useMemo, useRef, useState } from "react";
import {
  Animated,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { useFinance } from "@/data/finance-context";
import { useDialog } from "@/data/dialog-context";
import { useTheme } from "@/theme/theme-context";
import { requestReminderPermission } from "@/lib/reminders";
import { radius, space } from "@/theme/tokens";

type Notice = {
  id: string;
  title: string;
  body: string;
  icon: keyof typeof Ionicons.glyphMap;
  tone: "warning" | "info";
};

export function NotificationButton() {
  const { colors } = useTheme();
  const { budgets } = useFinance();
  const { showDialog } = useDialog();
  const [open, setOpen] = useState(false);
  const [read, setRead] = useState(false);
  const bell = useRef(new Animated.Value(0)).current;
  const notices = useMemo<Notice[]>(() => budgets.filter((budget) => budget.limit > 0 && budget.spent / budget.limit >= 0.8).map((budget) => ({ id: `budget-${budget.id}`, title: budget.spent >= budget.limit ? `${budget.name} đã vượt hạn mức` : `${budget.name} sắp chạm hạn mức`, body: `Bạn đã dùng ${Math.round(budget.spent / budget.limit * 100)}% ngân sách kỳ này.`, icon: "pie-chart-outline", tone: "warning" })), [budgets]);
  const unread = read ? 0 : notices.length;

  const reveal = () => {
    void Haptics.selectionAsync();
    bell.setValue(0);
    Animated.sequence([
      Animated.timing(bell, { toValue: 1, duration: 90, useNativeDriver: true }),
      Animated.spring(bell, { toValue: 0, stiffness: 280, damping: 12, useNativeDriver: true }),
    ]).start();
    setOpen(true);
  };

  const enablePush = async () => {
    const granted = await requestReminderPermission();
    showDialog(granted ? { title: "Đã bật nhắc hạn", message: "Mực có thể gửi nhắc hóa đơn trên thiết bị này. Thông báo nhóm realtime sẽ dùng chung trung tâm này.", tone: "success" } : { title: "Cần development build", message: "Expo Go không hỗ trợ đầy đủ push notification trên Android. Giao diện trung tâm thông báo vẫn dùng được; hãy kiểm tra quyền push bằng development build.", tone: "warning" });
  };

  const rotation = bell.interpolate({ inputRange: [0, 1], outputRange: ["0deg", "-18deg"] });
  return <><Pressable accessibilityRole="button" accessibilityLabel={`Thông báo${unread ? `, ${unread} chưa đọc` : ""}`} onPress={reveal} style={({ pressed }) => [styles.trigger, { backgroundColor: colors.surface, borderColor: colors.mist }, pressed && styles.pressed]}><Animated.View style={{ transform: [{ rotate: rotation }] }}><Ionicons name={unread ? "notifications" : "notifications-outline"} size={21} color={unread ? colors.tide : colors.ink} /></Animated.View>{unread ? <View style={[styles.badge, { backgroundColor: colors.coral, borderColor: colors.paper }]}><Text style={styles.badgeText}>{Math.min(unread, 9)}</Text></View> : null}</Pressable><Modal transparent visible={open} animationType="slide" statusBarTranslucent onRequestClose={() => setOpen(false)}><SafeAreaView style={[styles.overlay, { backgroundColor: colors.overlay }]} edges={["bottom"]}><Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} /><View style={[styles.sheet, { backgroundColor: colors.surface }]}><View style={[styles.handle, { backgroundColor: colors.mist }]} /><View style={styles.header}><View style={styles.headerCopy}><Text style={[styles.title, { color: colors.ink }]}>Trung tâm thông báo</Text><Text style={[styles.subtitle, { color: colors.inkMuted }]}>Nhắc hạn, ngân sách và hoạt động nhóm</Text></View><Pressable accessibilityRole="button" accessibilityLabel="Đóng thông báo" onPress={() => setOpen(false)} style={styles.close}><Ionicons name="close" size={21} color={colors.ink} /></Pressable></View><ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>{notices.length ? notices.map((notice) => <View key={notice.id} style={[styles.notice, { backgroundColor: colors.paper, borderColor: colors.mist }]}><View style={[styles.noticeIcon, { backgroundColor: notice.tone === "warning" ? colors.coralSoft : colors.tideSoft }]}><Ionicons name={notice.icon} size={20} color={notice.tone === "warning" ? colors.coral : colors.tide} /></View><View style={styles.noticeCopy}><Text style={[styles.noticeTitle, { color: colors.ink }]}>{notice.title}</Text><Text style={[styles.noticeBody, { color: colors.inkMuted }]}>{notice.body}</Text></View></View>) : <View style={styles.empty}><View style={[styles.emptyIcon, { backgroundColor: colors.tideSoft }]}><Ionicons name="notifications-off-outline" size={26} color={colors.tide} /></View><Text style={[styles.emptyTitle, { color: colors.ink }]}>Bạn đã xem hết thông báo</Text><Text style={[styles.emptyBody, { color: colors.inkMuted }]}>Cảnh báo ngân sách và nhắc hạn mới sẽ xuất hiện tại đây.</Text></View>}<Pressable accessibilityRole="button" onPress={() => void enablePush()} style={[styles.push, { backgroundColor: colors.tide }]}><Ionicons name="phone-portrait-outline" size={19} color={colors.white} /><View style={styles.pushCopy}><Text style={[styles.pushTitle, { color: colors.white }]}>Bật nhắc hạn trên thiết bị</Text><Text style={[styles.pushBody, { color: colors.tideSoft }]}>Hóa đơn định kỳ và push notification</Text></View><Ionicons name="chevron-forward" size={18} color={colors.white} /></Pressable>{notices.length ? <Pressable accessibilityRole="button" onPress={() => setRead(true)} style={styles.markRead}><Text style={[styles.markReadText, { color: colors.tide }]}>Đánh dấu tất cả đã đọc</Text></Pressable> : null}</ScrollView></View></SafeAreaView></Modal></>;
}

const styles = StyleSheet.create({
  trigger: { width: 44, height: 44, flexShrink: 0, borderRadius: 22, borderWidth: 1, alignItems: "center", justifyContent: "center" },
  badge: { position: "absolute", top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 2, alignItems: "center", justifyContent: "center", paddingHorizontal: 3 },
  badgeText: { color: "#FFFFFF", fontFamily: "BeVietnamPro_700Bold", fontSize: 8 },
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: { width: "100%", alignSelf: "stretch", maxHeight: "84%", borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: space.sm },
  handle: { width: 42, height: 4, borderRadius: 2, alignSelf: "center" },
  header: { width: "100%", minHeight: 70, paddingHorizontal: space.lg, flexDirection: "row", flexWrap: "nowrap", alignItems: "center" },
  headerCopy: { flex: 1, minWidth: 0, paddingRight: space.sm },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 20, letterSpacing: -0.4 },
  subtitle: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 2 },
  close: { width: 42, height: 42, flexShrink: 0, alignItems: "center", justifyContent: "center" },
  content: { width: "100%", padding: space.lg, paddingTop: space.sm, paddingBottom: space.xxl },
  notice: { width: "100%", minHeight: 72, borderWidth: 1, borderRadius: radius.card, padding: space.md, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", marginBottom: space.sm },
  noticeIcon: { width: 42, height: 42, flexShrink: 0, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  noticeCopy: { flex: 1, minWidth: 0, marginLeft: space.md },
  noticeTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  noticeBody: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16, marginTop: 3 },
  empty: { alignItems: "center", paddingVertical: space.xxl },
  emptyIcon: { width: 58, height: 58, borderRadius: 29, alignItems: "center", justifyContent: "center" },
  emptyTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14, marginTop: space.lg },
  emptyBody: { maxWidth: 280, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: space.xs },
  push: { width: "100%", minHeight: 64, borderRadius: radius.card, paddingHorizontal: space.md, flexDirection: "row", flexWrap: "nowrap", alignItems: "center" },
  pushCopy: { flex: 1, minWidth: 0, marginLeft: space.md, marginRight: space.sm },
  pushTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  pushBody: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 },
  markRead: { minHeight: 46, alignItems: "center", justifyContent: "center", marginTop: space.sm },
  markReadText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.96 }] },
});
