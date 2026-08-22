import { memo, useEffect } from "react";
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";
import Animated, {
  cancelAnimation,
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { useTheme } from "@/theme/theme-context";
import {
  WalletBadge,
  WalletBadgeArc,
  WalletBadgeShadow,
} from "@/components/wallet-loader-art";

const LOOP_DURATION_MS = 2000;

export type WalletLoaderProps = {
  size?: number;
  loop?: boolean;
  speed?: number;
  style?: StyleProp<ViewStyle>;
  showLabel?: boolean;
  label?: string;
};

/**
 * Branded circular wallet badge loader.
 *
 * The arc starts quickly and eases out into a slower finish. All continuous
 * motion is driven by Reanimated so the component does not re-render per frame.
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
  const progress = useSharedValue(0);
  const safeSpeed = Number.isFinite(speed) ? Math.max(speed, 0.1) : 1;
  const duration = Math.max(900, LOOP_DURATION_MS / safeSpeed);

  useEffect(() => {
    cancelAnimation(progress);
    progress.value = 0;

    if (reduceMotion) {
      const pulse = withSequence(
        withTiming(1, { duration: duration * 0.48, easing: Easing.inOut(Easing.cubic) }),
        withTiming(0, { duration: duration * 0.52, easing: Easing.inOut(Easing.cubic) }),
      );
      progress.value = loop ? withRepeat(pulse, -1, false) : pulse;
      return () => cancelAnimation(progress);
    }

    // Short idle, fast launch, then a pronounced ease-out into a calm finish.
    const cycle = withSequence(
      // Explicitly reset the shared value so withRepeat can start a real next cycle.
      // The badge's first and last visual frames are identical, so this is invisible.
      withTiming(0, { duration: 1 }),
      withDelay(duration * 0.06, withTiming(1, {
        duration: duration * 0.86,
        easing: Easing.out(Easing.cubic),
      })),
      withDelay(duration * 0.08, withTiming(1, { duration: 1 })),
    );
    progress.value = loop ? withRepeat(cycle, -1, false) : cycle;
    return () => cancelAnimation(progress);
  }, [duration, loop, progress, reduceMotion]);

  const badgeStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? interpolate(progress.value, [0, 1], [0.84, 1], Extrapolation.CLAMP)
      : interpolate(progress.value, [0, 0.18, 0.46, 0.72, 1], [0.9, 1, 0.96, 1, 0.9], Extrapolation.CLAMP),
    transform: [
      {
        scale: reduceMotion
          ? interpolate(progress.value, [0, 1], [0.98, 1], Extrapolation.CLAMP)
          : interpolate(progress.value, [0, 0.2, 0.48, 0.72, 1], [0.93, 1.07, 0.98, 1.03, 0.93], Extrapolation.CLAMP),
      },
      {
        rotateZ: reduceMotion
          ? "0deg"
          : `${interpolate(progress.value, [0, 0.22, 0.5, 0.78, 1], [0, 5, -3, 2, 0], Extrapolation.CLAMP)}deg`,
      },
      {
        translateY: reduceMotion
          ? 0
          : interpolate(progress.value, [0, 0.22, 0.5, 0.78, 1], [2, -3, 1, -1, 2], Extrapolation.CLAMP),
      },
    ],
  }));

  const arcStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 0.58 : 0.98,
    transform: [
      { rotateZ: `${interpolate(progress.value, [0, 1], [0, 360], Extrapolation.CLAMP)}deg` },
      {
        scale: reduceMotion
          ? 1
          : interpolate(progress.value, [0, 0.35, 0.72, 1], [0.98, 1.04, 1.01, 0.98], Extrapolation.CLAMP),
      },
    ],
  }));

  const shadowStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion
      ? 0.58
      : interpolate(progress.value, [0, 0.25, 0.6, 1], [0.55, 0.9, 0.72, 0.55], Extrapolation.CLAMP),
    transform: [{ scaleX: interpolate(progress.value, [0, 0.45, 1], [0.9, 1.04, 0.9], Extrapolation.CLAMP) }],
  }));

  const palette = {
    teal: colors.tide,
    tealDeep: isDark ? "#173E39" : "#0D5550",
    dark: isDark ? "#0E1B20" : "#20333A",
    light: colors.white,
    coral: colors.coral,
  };

  return (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label} style={[styles.container, style]}>
      <View style={{ width: size, height: size }}>
        <Animated.View style={[StyleSheet.absoluteFillObject, shadowStyle]}>
          <WalletBadgeShadow size={size} dark={palette.dark} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFillObject, arcStyle]}>
          <WalletBadgeArc size={size} dark={palette.dark} light={palette.light} coral={palette.coral} />
        </Animated.View>
        <Animated.View style={[StyleSheet.absoluteFillObject, badgeStyle]}>
          <WalletBadge size={size} teal={palette.teal} tealDeep={palette.tealDeep} dark={palette.dark} light={palette.light} coral={palette.coral} />
        </Animated.View>
      </View>
      {showLabel ? <Text style={[styles.label, { color: colors.inkMuted }]}>{label}</Text> : null}
    </View>
  );
});

const styles = StyleSheet.create({
  container: { alignItems: "center", justifyContent: "center" },
  label: { marginTop: 10, fontFamily: "BeVietnamPro_500Medium", fontSize: 12, lineHeight: 18 },
});
