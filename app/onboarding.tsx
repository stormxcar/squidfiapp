import { useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import LottieView from "lottie-react-native";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";

const slides = [
  {
    icon: "wallet-outline",
    title: "Rõ tiền từ ngày đầu",
    body: "Ghi lại thu chi trong vài chạm, biết dòng tiền đang đi đâu và bắt đầu một thói quen nhẹ nhàng.",
    insight: "Bắt đầu bằng một khoản chi nhỏ mỗi ngày.",
    animation: require("../assets/animations/onboarding-finance.json"),
  },
  {
    icon: "trending-up-outline",
    title: "Để kế hoạch lớn dần",
    body: "Theo dõi ngân sách và biểu đồ để điều chỉnh sớm, trước khi một khoản nhỏ thành áp lực lớn.",
    insight: "Mỗi thay đổi nhỏ đều làm kế hoạch tiến lên.",
    animation: require("../assets/animations/onboarding-chart.json"),
  },
  {
    icon: "save-outline",
    title: "Gom góp cho điều quan trọng",
    body: "Đặt mục tiêu tiết kiệm, chia nhỏ từng bước và nhìn thấy tiến độ rõ ràng mỗi ngày.",
    insight: "Tiết kiệm có mục tiêu sẽ dễ duy trì hơn.",
    animation: require("../assets/animations/onboarding-piggy-bank.json"),
  },
] as const;

const ONBOARDING_KEY = "muc.onboarding.complete";
const TOUR_PENDING_KEY = "muc.tour.pending";

export default function OnboardingScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [index, setIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [animationFailed, setAnimationFailed] = useState(false);
  const slide = slides[index];
  const transition = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduceMotion);
    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion,
    );
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    setAnimationFailed(false);
    transition.setValue(0);
    const animation = Animated.spring(transition, {
      toValue: 1,
      useNativeDriver: true,
      stiffness: 240,
      damping: 22,
      mass: 0.7,
    });
    animation.start();
    return () => animation.stop();
  }, [index, transition]);

  const finish = async () => {
    await AsyncStorage.multiSet([
      [ONBOARDING_KEY, "true"],
      [TOUR_PENDING_KEY, "true"],
    ]);
    router.replace("/auth" as never);
  };

  const next = () => {
    if (index === slides.length - 1) {
      void finish();
      return;
    }
    setIndex((current) => current + 1);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.top}>
        <Text style={styles.brand}>Mực</Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => void finish()}
          hitSlop={10}
          style={({ pressed }) => pressed && styles.pressed}
        >
          <Text style={styles.skip}>Bỏ qua</Text>
        </Pressable>
      </View>

      <Animated.View
        style={[
          styles.visual,
          {
            opacity: transition,
            transform: [
              {
                translateX: transition.interpolate({
                  inputRange: [0, 1],
                  outputRange: [28, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View style={styles.animationFrame}>
          {animationFailed ? (
            <View style={styles.fallback}>
              <Ionicons name={slide.icon} size={72} color={colors.tide} />
            </View>
          ) : (
            <LottieView
              key={slide.title}
              source={slide.animation}
              autoPlay={!reduceMotion}
              loop={!reduceMotion}
              progress={reduceMotion ? 0.55 : undefined}
              resizeMode="contain"
              onAnimationFailure={() => setAnimationFailed(true)}
              style={styles.animation}
            />
          )}
          <View style={styles.motionLabel}>
            <Ionicons name={slide.icon} size={15} color={colors.tide} />
            <Text style={styles.motionText}>
              {reduceMotion ? "Chuyển động đã được giảm" : "Minh họa tương tác"}
            </Text>
          </View>
        </View>
      </Animated.View>

      <Animated.View
        style={[
          styles.panel,
          {
            opacity: transition,
            transform: [
              {
                translateY: transition.interpolate({
                  inputRange: [0, 1],
                  outputRange: [18, 0],
                }),
              },
            ],
          },
        ]}
      >
        <View style={styles.progressRow}>
          <Text style={styles.count}>
            {index + 1}/{slides.length}
          </Text>
          <View style={styles.dots}>
            {slides.map((item, dotIndex) => (
              <View
                key={item.title}
                style={[
                  styles.dot,
                  {
                    backgroundColor:
                      dotIndex === index ? colors.tide : colors.mist,
                  },
                  dotIndex === index && styles.dotActive,
                ]}
              />
            ))}
          </View>
        </View>
        <Text style={styles.title}>{slide.title}</Text>
        <Text style={styles.body}>{slide.body}</Text>
        <View style={styles.insight}>
          <Ionicons name="sparkles-outline" size={16} color={colors.tide} />
          <Text style={styles.insightText}>{slide.insight}</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          onPress={next}
          style={({ pressed }) => [styles.primary, pressed && styles.pressed]}
        >
          <Text style={styles.primaryText}>
            {index === slides.length - 1 ? "Bắt đầu dùng Mực" : "Tiếp tục"}
          </Text>
          <Ionicons name="arrow-forward" size={19} color={colors.white} />
        </Pressable>
      </Animated.View>
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper, padding: space.lg },
    top: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    brand: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 20, letterSpacing: -0.4 },
    skip: { color: colors.inkMuted, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 },
    visual: { flex: 1, justifyContent: "center", alignItems: "center", minHeight: 250 },
    animationFrame: { width: "100%", maxWidth: 330, aspectRatio: 1.08, borderRadius: 28, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center", overflow: "hidden" },
    animation: { width: "100%", height: "100%" },
    fallback: { width: "100%", height: "100%", alignItems: "center", justifyContent: "center" },
    motionLabel: { position: "absolute", left: space.lg, bottom: space.lg, minHeight: 34, borderRadius: radius.pill, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", gap: space.xs, backgroundColor: colors.surface, shadowColor: colors.ink, shadowOpacity: 0.1, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, elevation: 3 },
    motionText: { color: colors.ink, fontFamily: "BeVietnamPro_500Medium", fontSize: 9 },
    panel: { backgroundColor: colors.surface, borderRadius: radius.card, padding: space.xl },
    progressRow: { minHeight: 22, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
    count: { color: colors.inkMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 11 },
    dots: { flexDirection: "row", gap: space.xs },
    dot: { width: 6, height: 6, borderRadius: 3 },
    dotActive: { width: 22, borderRadius: radius.pill },
    title: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 27, letterSpacing: -0.8, marginTop: space.md },
    body: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 13, lineHeight: 21, marginTop: space.sm },
    insight: { alignSelf: "flex-start", marginTop: space.lg, minHeight: 34, borderRadius: radius.pill, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", gap: space.xs, backgroundColor: colors.tideSoft },
    insightText: { color: colors.tide, fontFamily: "BeVietnamPro_500Medium", fontSize: 11, lineHeight: 16 },
    primary: { minHeight: 52, borderRadius: radius.pill, backgroundColor: colors.tide, marginTop: space.xl, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm },
    primaryText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 },
    pressed: { opacity: 0.76, transform: [{ scale: 0.98 }] },
  });
