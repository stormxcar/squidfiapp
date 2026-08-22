import { memo, useState } from "react";
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import LottieView from "lottie-react-native";
import { useReducedMotion } from "react-native-reanimated";
import { useTheme } from "@/theme/theme-context";
import { WalletBadge } from "@/components/wallet-loader-art";

const WALLET_LOADING = require("../assets/animations/wallet-loading.json");

export type WalletLoaderProps = {
  size?: number;
  loop?: boolean;
  speed?: number;
  style?: StyleProp<ViewStyle>;
  showLabel?: boolean;
  label?: string;
};

/**
 * Shared loading animation for data fetches, navigation and blocking actions.
 *
 * The animation is kept in one place so every overlay uses the same motion and
 * can be swapped without touching screens. The static badge is only a safety
 * fallback for devices where the native Lottie renderer cannot load the file.
 */
export const WalletLoader = memo(function WalletLoader({
  size = 72,
  loop = true,
  speed = 1,
  style,
  showLabel = false,
  label = "Đang xử lý…",
}: WalletLoaderProps) {
  const { colors, isDark } = useTheme();
  const reduceMotion = useReducedMotion();
  const [animationFailed, setAnimationFailed] = useState(false);
  const safeSpeed = Number.isFinite(speed) ? Math.max(speed, 0.1) : 1;

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={[styles.container, style]}
    >
      <View style={{ width: size, height: size }}>
        {animationFailed ? (
          <WalletBadge
            size={size}
            teal={colors.tide}
            tealDeep={isDark ? "#173E39" : "#0D5550"}
            dark={isDark ? "#0E1B20" : "#20333A"}
            light={colors.white}
            coral={colors.coral}
          />
        ) : (
          <LottieView
            source={WALLET_LOADING}
            autoPlay={!reduceMotion}
            loop={loop && !reduceMotion}
            speed={safeSpeed}
            resizeMode="contain"
            onAnimationFailure={() => setAnimationFailed(true)}
            style={styles.animation}
          />
        )}
      </View>
      {showLabel ? (
        <Text style={[styles.label, { color: colors.inkMuted }]}>{label}</Text>
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { alignItems: "center", justifyContent: "center" },
  animation: { width: "100%", height: "100%" },
  label: {
    marginTop: 10,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 12,
    lineHeight: 18,
  },
});
