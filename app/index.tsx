import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect } from "expo-router";
import { Animated, Image, StyleSheet, Text, View } from "react-native";
import LottieView from "lottie-react-native";
import { colors, radius, space } from "@/theme/tokens";
import { useAuth } from "@/data/auth-context";

const ONBOARDING_KEY = "muc.onboarding.complete";

export default function EntryScreen() {
  const [completed, setCompleted] = useState<boolean | null>(null);
  const { session, loading } = useAuth();
  useEffect(() => { AsyncStorage.getItem(ONBOARDING_KEY).then((value) => setCompleted(value === "true")).catch(() => setCompleted(false)); }, []);
  if (completed === null || loading) return <BootSplash />;
  if (!completed) return <Redirect href="/onboarding" />;
  return <Redirect href={(session ? "/(tabs)" : "/auth") as never} />;
}

function BootSplash() {
  const opacity = useState(() => new Animated.Value(0))[0];
  const [animationFailed, setAnimationFailed] = useState(false);
  useEffect(() => { Animated.timing(opacity, { toValue: 1, duration: 450, useNativeDriver: true }).start(); }, [opacity]);
  return (
    <View style={styles.boot}>
      <Animated.View style={[styles.bootContent, { opacity }]}>
        <View style={styles.bootAnimationFrame}>
          {animationFailed ? (
            <Image
              accessibilityLabel="Logo Mực"
              source={require("../assets/images/splash.png")}
              resizeMode="contain"
              style={styles.bootImage}
            />
          ) : (
            <LottieView
              source={require("../assets/animations/wallet-splash.json")}
              autoPlay
              loop
              resizeMode="contain"
              onAnimationFailure={() => setAnimationFailed(true)}
              style={styles.bootAnimation}
            />
          )}
        </View>
        <Text style={styles.bootBrand}>Mực</Text>
        <Text style={styles.bootCaption}>Rõ ràng hơn với từng khoản chi</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  boot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: space.xl,
    backgroundColor: colors.paper,
  },
  bootContent: { alignItems: "center" },
  bootAnimationFrame: {
    width: 220,
    height: 220,
    borderRadius: radius.card,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.tideSoft,
    overflow: "hidden",
  },
  bootAnimation: { width: 210, height: 210 },
  bootImage: { width: 190, height: 190, borderRadius: radius.card },
  bootBrand: {
    color: colors.tide,
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 24,
    marginTop: space.md,
  },
  bootCaption: {
    color: colors.inkMuted,
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 11,
    marginTop: space.xs,
  },
});
