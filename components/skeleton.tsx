import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View, type ViewStyle } from "react-native";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";

export function Skeleton({ width = "100%", height = 16, radius: cornerRadius = radius.field, style }: { width?: number | `${number}%`; height?: number; radius?: number; style?: ViewStyle }) {
  const { colors } = useTheme();
  const opacity = useRef(new Animated.Value(0.48)).current;
  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.timing(opacity, { toValue: 0.92, duration: 720, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 0.48, duration: 720, useNativeDriver: true }),
    ]));
    animation.start();
    return () => animation.stop();
  }, [opacity]);
  return <Animated.View style={[styles.base, { width, height, borderRadius: cornerRadius, backgroundColor: colors.mist, opacity }, style]} />;
}

export function DashboardSkeleton() {
  const { colors } = useTheme();
  return <View style={styles.dashboard}><Skeleton height={220} radius={radius.card} style={{ backgroundColor: colors.hero }} /><View style={styles.quick}><Skeleton height={86} radius={radius.card} /><Skeleton height={86} radius={radius.card} /><Skeleton height={86} radius={radius.card} /></View><Skeleton height={132} radius={radius.card} /><View style={styles.section}><Skeleton width={150} height={20} /><Skeleton height={112} radius={radius.card} /></View><View style={styles.section}><Skeleton width={170} height={20} /><Skeleton height={84} radius={radius.card} /><Skeleton height={84} radius={radius.card} /></View></View>;
}

export function FinanceListSkeleton({ rows = 4 }: { rows?: number }) {
  return <View style={styles.list}>{Array.from({ length: rows }, (_, index) => <View key={index} style={styles.listRow}><Skeleton width={42} height={42} radius={21} /><View style={styles.listCopy}><Skeleton width="62%" height={13} /><Skeleton width="42%" height={10} /></View><Skeleton width={58} height={13} /></View>)}</View>;
}

export function BudgetSkeleton() {
  const { colors } = useTheme();
  return <View style={styles.dashboard}><View style={styles.budgetHero}><Skeleton width={88} height={88} radius={44} style={{ backgroundColor: colors.heroDivider }} /><View style={styles.listCopy}><Skeleton width="70%" height={13} /><Skeleton width="55%" height={24} /><Skeleton width="90%" height={10} /></View></View><Skeleton width={150} height={20} /><FinanceListSkeleton rows={4} /></View>;
}

export function SettingsSkeleton() {
  return <View style={styles.dashboard}><Skeleton height={50} radius={radius.field} /><Skeleton height={76} radius={radius.card} /><Skeleton width={120} height={18} /><Skeleton height={92} radius={radius.card} /><FinanceListSkeleton rows={5} /></View>;
}

const styles = StyleSheet.create({
  base: { overflow: "hidden" },
  dashboard: { width: "100%", gap: space.md },
  quick: { width: "100%", flexDirection: "row", flexWrap: "nowrap", gap: space.sm },
  section: { width: "100%", gap: space.md, marginTop: space.md },
  list: { width: "100%", borderRadius: radius.card, overflow: "hidden" },
  listRow: { width: "100%", minHeight: 72, paddingHorizontal: space.md, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", gap: space.md, backgroundColor: "transparent" },
  listCopy: { flex: 1, minWidth: 0, gap: 7 },
  budgetHero: { width: "100%", minHeight: 126, borderRadius: radius.card, padding: space.lg, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", gap: space.lg },
});
