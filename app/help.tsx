import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useTheme } from "@/theme/theme-context";
import { useTour } from "@/data/tour-context";
import { radius, space } from "@/theme/tokens";

const guides = [
  { icon: "add-circle-outline", title: "Ghi giao dịch", body: "Mở Tổng quan hoặc Giao dịch, chạm nút thêm, chọn Chi, Thu hoặc Chuyển rồi nhập số tiền." },
  { icon: "refresh-outline", title: "Làm mới dữ liệu", body: "Kéo nội dung từ đầu màn hình xuống và thả ra để tải lại dữ liệu của trang." },
  { icon: "search-outline", title: "Tìm nhanh", body: "Chạm biểu tượng tìm kiếm để tìm giao dịch và chức năng. Mực lưu tối đa sáu từ khóa gần đây trên thiết bị." },
  { icon: "trash-outline", title: "Xóa an toàn", body: "Vuốt giao dịch sang trái, chạm biểu tượng thùng rác và xác nhận trước khi xóa." },
  { icon: "people-outline", title: "Chi tiêu nhóm", body: "Màn Nhóm hiển thị số dư từng người và đề xuất các lượt chuyển để quyết toán." },
] as const;

export default function HelpScreen() { const { colors } = useTheme(); const { startTour } = useTour(); return <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]} edges={["top", "bottom"]}><View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable><Text style={[styles.headerTitle, { color: colors.ink }]}>Hướng dẫn sử dụng</Text><View style={styles.back} /></View><ScrollView contentContainerStyle={styles.content}>{guides.map((guide) => <View key={guide.title} style={[styles.guide, { backgroundColor: colors.surface }]}><View style={[styles.icon, { backgroundColor: colors.tideSoft }]}><Ionicons name={guide.icon} size={21} color={colors.tide} /></View><View style={styles.body}><Text style={[styles.title, { color: colors.ink }]}>{guide.title}</Text><Text style={[styles.text, { color: colors.inkMuted }]}>{guide.body}</Text></View></View>)}<Pressable accessibilityRole="button" onPress={() => { router.replace("/(tabs)"); setTimeout(startTour, 300); }} style={[styles.primary, { backgroundColor: colors.tide }]}><Ionicons name="compass-outline" size={20} color={colors.white} /><Text style={[styles.primaryText, { color: colors.white }]}>Mở tour hướng dẫn</Text></Pressable></ScrollView></SafeAreaView>; }

const styles = StyleSheet.create({ safe: { flex: 1 }, header: { height: 58, flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: space.lg }, back: { width: 42, height: 42, alignItems: "center", justifyContent: "center" }, headerTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 16 }, content: { padding: space.lg, paddingBottom: space.xxl }, guide: { borderRadius: radius.card, padding: space.lg, flexDirection: "row", marginBottom: space.md }, icon: { width: 42, height: 42, borderRadius: radius.field, alignItems: "center", justifyContent: "center" }, body: { flex: 1, marginLeft: space.md }, title: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 }, text: { fontFamily: "BeVietnamPro_400Regular", fontSize: 12, lineHeight: 19, marginTop: space.xs }, primary: { minHeight: 50, borderRadius: radius.pill, flexDirection: "row", gap: space.sm, alignItems: "center", justifyContent: "center", marginTop: space.md }, primaryText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 } });
