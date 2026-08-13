import { useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";

const slides = [
  { icon: "wallet-outline", title: "Biết tiền đi đâu", body: "Ghi lại khoản thu chi trong vài chạm, theo đúng cách bạn sử dụng tiền mỗi ngày." },
  { icon: "pie-chart-outline", title: "Giữ nhịp ngân sách", body: "Theo dõi từng danh mục để chủ động điều chỉnh trước khi chi quá tay." },
  { icon: "people-outline", title: "Rõ ràng khi chi chung", body: "Theo dõi khoản chung và quyết toán từng người trong cùng một nơi." },
] as const;
const ONBOARDING_KEY = "muc.onboarding.complete";
const TOUR_PENDING_KEY = "muc.tour.pending";

export default function OnboardingScreen() {
  const { colors } = useTheme(); const styles = StyleSheet.create(createStyles(colors) as any);
  const [index, setIndex] = useState(0);
  const slide = slides[index];
  const finish = async () => { await AsyncStorage.multiSet([[ONBOARDING_KEY, "true"], [TOUR_PENDING_KEY, "true"]]); router.replace("/auth" as never); };
  const next = () => { if (index === slides.length - 1) { void finish(); return; } setIndex((current) => current + 1); };
  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.top}><Text style={styles.brand}>Mực</Text><Pressable accessibilityRole="button" onPress={() => void finish()} hitSlop={10}><Text style={styles.skip}>Bỏ qua</Text></Pressable></View>
      <View style={styles.visual}><Image source={require("../assets/images/splash.png")} resizeMode="contain" style={styles.image} /></View>
      <View style={styles.panel}>
        <View style={styles.icon}><Ionicons name={slide.icon} size={24} color={colors.tide} /></View>
        <Text style={styles.count}>{index + 1}/{slides.length}</Text>
        <Text style={styles.title}>{slide.title}</Text>
        <Text style={styles.body}>{slide.body}</Text>
        <Pressable accessibilityRole="button" onPress={next} style={({ pressed }) => [styles.primary, pressed && styles.pressed]}><Text style={styles.primaryText}>{index === slides.length - 1 ? "Bắt đầu dùng Mực" : "Tiếp tục"}</Text><Ionicons name="arrow-forward" size={19} color={colors.white} /></Pressable>
      </View>
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) => ({
  safe: { flex: 1, backgroundColor: colors.paper, padding: space.lg },
  top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  brand: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 20, letterSpacing: -0.4 },
  skip: { color: colors.inkMuted, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 },
  visual: { flex: 1, justifyContent: "center", alignItems: "center" },
  image: { width: "100%", height: "76%" },
  panel: { backgroundColor: colors.surface, borderRadius: radius.card, padding: space.xl },
  icon: { width: 48, height: 48, borderRadius: radius.pill, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center", marginBottom: space.lg },
  count: { color: colors.inkMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 12 },
  title: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 27, letterSpacing: -0.8, marginTop: space.xs },
  body: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 14, lineHeight: 22, marginTop: space.sm },
  primary: { minHeight: 52, borderRadius: radius.pill, backgroundColor: colors.tide, marginTop: space.xl, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
  primaryText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 15 },
  pressed: { opacity: 0.76, transform: [{ scale: 0.98 }] },
});
