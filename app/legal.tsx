import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { useTheme } from "@/theme/theme-context";
import { radius, space } from "@/theme/tokens";

const privacy = [
  ["Dữ liệu được lưu", "Mực lưu hồ sơ, tài khoản tài chính, giao dịch, ngân sách, mục tiêu, nợ, dữ liệu nhóm và thiết lập cần thiết để cung cấp dịch vụ."],
  ["Mục đích sử dụng", "Dữ liệu được dùng để đồng bộ, tổng hợp báo cáo, nhắc hạn và cung cấp tính năng cộng tác nhóm mà bạn chủ động sử dụng."],
  ["Nhà cung cấp", "Supabase xử lý xác thực và dữ liệu; Cloudinary lưu ảnh đại diện; Expo cung cấp hạ tầng push. Secret quản trị không được đưa vào app."],
  ["Quyền của bạn", "Bạn có thể xuất backup, đổi thông tin, đăng xuất thiết bị khác và yêu cầu xóa tài khoản ngay trong ứng dụng."],
  ["Lưu giữ và xóa", "Dữ liệu cá nhân liên kết trực tiếp bị xóa khi tài khoản bị xóa. Bút toán nhóm có thể giữ actor ẩn danh nếu cần bảo toàn số liệu của thành viên khác."],
] as const;
const terms = [
  ["Trách nhiệm số liệu", "Mực hỗ trợ ghi chép và phân tích, không phải dịch vụ ngân hàng, kế toán, đầu tư hay tư vấn tài chính."],
  ["Tài khoản", "Bạn chịu trách nhiệm bảo vệ thông tin đăng nhập, PIN thiết bị và chỉ mời người đáng tin cậy vào nhóm."],
  ["Dữ liệu nhóm", "Thành viên có quyền phù hợp có thể xem hoặc thay đổi dữ liệu nhóm. Hãy quyết toán trước khi rời hoặc xóa thành viên."],
  ["Sao lưu", "Bạn nên xuất backup định kỳ. Các thao tác xóa vĩnh viễn không thể hoàn tác sau khi hoàn thành."],
] as const;

export default function LegalScreen() { const { colors } = useTheme(); const { type } = useLocalSearchParams<{ type?: string }>(); const isTerms = type === "terms"; const sections = isTerms ? terms : privacy; return <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]} edges={["top", "bottom"]}><View style={styles.header}><Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable><Text style={[styles.headerTitle, { color: colors.ink }]}>{isTerms ? "Điều khoản sử dụng" : "Chính sách quyền riêng tư"}</Text><View style={styles.back} /></View><ScrollView contentContainerStyle={styles.content}><Text style={[styles.lead, { color: colors.ink }]}>Hiệu lực từ 13/08/2026</Text><Text style={[styles.intro, { color: colors.inkMuted }]}>{isTerms ? "Những nguyên tắc tối thiểu khi sử dụng Mực." : "Tóm tắt minh bạch cách Mực xử lý dữ liệu của bạn."}</Text><View style={[styles.list, { backgroundColor: colors.surface }]}>{sections.map(([title, body], index) => <View key={title} style={[styles.section, index > 0 && { borderTopColor: colors.mist, borderTopWidth: 1 }]}><Text style={[styles.title, { color: colors.ink }]}>{title}</Text><Text style={[styles.body, { color: colors.inkMuted }]}>{body}</Text></View>)}</View><Text style={[styles.note, { color: colors.inkMuted }]}>Đây là nội dung sản phẩm cơ sở; cần được rà soát pháp lý theo thị trường phát hành trước khi đưa lên store.</Text></ScrollView></SafeAreaView>; }
const styles = StyleSheet.create({ safe: { flex: 1 }, header: { height: 58, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, back: { width: 42, height: 42, alignItems: "center", justifyContent: "center" }, headerTitle: { flex: 1, textAlign: "center", fontFamily: "BeVietnamPro_600SemiBold", fontSize: 15 }, content: { padding: space.lg, paddingBottom: 48 }, lead: { fontFamily: "BeVietnamPro_700Bold", fontSize: 22 }, intro: { fontFamily: "BeVietnamPro_400Regular", fontSize: 12, lineHeight: 19, marginTop: space.xs }, list: { borderRadius: radius.card, overflow: "hidden", marginTop: space.xl }, section: { padding: space.lg }, title: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 }, body: { fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 18, marginTop: space.xs }, note: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 15, marginTop: space.lg } });
