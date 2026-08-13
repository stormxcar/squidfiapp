import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTour } from "@/data/tour-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";

const steps = [
  { icon: "wallet-outline", title: "Xem số dư trước", body: "Số dư khả dụng cho biết bạn còn bao nhiêu tiền để chi. Chạm biểu tượng con mắt khi cần ẩn số liệu.", position: "top" },
  { icon: "add-circle-outline", title: "Ghi khoản chi ngay", body: "Dùng nút Ghi khoản chi để thêm giao dịch. Số tiền, danh mục và ngày là các thông tin quan trọng nhất.", position: "middle" },
  { icon: "pie-chart-outline", title: "Theo dõi ngân sách", body: "Mỗi danh mục có mức đã dùng để bạn biết khoản nào cần chậm lại trước cuối tháng.", position: "middle" },
  { icon: "people-outline", title: "Chốt chi tiêu nhóm", body: "Trong Gia đình, xem ai cần trả và xác nhận sau khi mọi người đã thanh toán.", position: "bottom" },
] as const;

export function CoachMark() {
  const { colors } = useTheme(); const styles = StyleSheet.create(createStyles(colors) as any);
  const { isOpen, stepIndex, nextStep, previousStep, closeTour } = useTour();
  const step = steps[stepIndex];
  if (!step) return null;

  return (
    <Modal transparent visible={isOpen} animationType="fade" statusBarTranslucent onRequestClose={closeTour}>
      <SafeAreaView style={styles.overlay} edges={["top", "bottom"]}>
        <Pressable style={styles.scrim} onPress={closeTour} accessibilityLabel="Đóng hướng dẫn" />
        <View style={[styles.card, step.position === "top" && styles.cardTop, step.position === "bottom" && styles.cardBottom]}>
          <View style={styles.icon}><Ionicons name={step.icon} size={25} color={colors.tide} /></View>
          <Text style={styles.counter}>Hướng dẫn {stepIndex + 1}/{steps.length}</Text>
          <View style={styles.progress} accessibilityLabel={`Bước ${stepIndex + 1} trên ${steps.length}`}>
            {steps.map((item, index) => <View key={item.title} style={[styles.progressDot, { backgroundColor: index <= stepIndex ? colors.tide : colors.mist }]} />)}
          </View>
          <Text style={styles.title}>{step.title}</Text>
          <Text style={styles.body}>{step.body}</Text>
          <View style={styles.actions}>
            <Pressable accessibilityRole="button" onPress={stepIndex === 0 ? closeTour : previousStep} style={styles.skip}><Text style={styles.skipText}>{stepIndex === 0 ? "Bỏ qua" : "Quay lại"}</Text></Pressable>
            <Pressable accessibilityRole="button" onPress={nextStep} style={({ pressed }) => [styles.next, pressed && styles.pressed]}><Text style={styles.nextText}>{stepIndex === steps.length - 1 ? "Hoàn tất" : "Tiếp tục"}</Text><Ionicons name="arrow-forward" size={18} color={colors.white} /></Pressable>
          </View>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const createStyles = (colors: AppColors) => ({
  overlay: { flex: 1, backgroundColor: colors.overlay, padding: space.lg, justifyContent: "center" },
  scrim: { ...StyleSheet.absoluteFillObject, zIndex: 0 },
  card: { backgroundColor: colors.surface, borderRadius: radius.card, padding: space.xl, zIndex: 1 },
  cardTop: { marginBottom: "auto", marginTop: space.xxl },
  cardBottom: { marginTop: "auto", marginBottom: space.xxl },
  icon: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center", marginBottom: space.lg },
  counter: { color: colors.inkMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 12 },
  progress: { flexDirection: "row", gap: 5, marginTop: space.sm },
  progressDot: { height: 4, flex: 1, borderRadius: radius.pill },
  title: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 23, letterSpacing: -0.5, marginTop: space.xs },
  body: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 14, lineHeight: 22, marginTop: space.sm },
  actions: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: space.xl },
  skip: { minHeight: 46, justifyContent: "center", paddingHorizontal: space.md },
  skipText: { color: colors.inkMuted, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 },
  next: { minHeight: 46, borderRadius: radius.pill, backgroundColor: colors.tide, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", gap: space.sm },
  nextText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 },
  pressed: { opacity: 0.76, transform: [{ scale: 0.98 }] },
});
