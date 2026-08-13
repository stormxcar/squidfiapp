import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import { useTheme } from "@/theme/theme-context";
import { radius } from "@/theme/tokens";

const routeMeta: Record<string, { label: string; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap }> = {
  index: { label: "Tổng quan", icon: "grid-outline", activeIcon: "grid" },
  budgets: { label: "Ngân sách", icon: "pie-chart-outline", activeIcon: "pie-chart" },
  transactions: { label: "Giao dịch", icon: "swap-vertical-outline", activeIcon: "swap-vertical" },
  groups: { label: "Nhóm", icon: "people-outline", activeIcon: "people" },
  settings: { label: "Cài đặt", icon: "settings-outline", activeIcon: "settings" },
};

const slots: { kind: "tab"; route: keyof typeof routeMeta }[] = [
  { kind: "tab", route: "index" },
  { kind: "tab", route: "budgets" },
  { kind: "tab", route: "transactions" },
  { kind: "tab", route: "groups" },
  { kind: "tab", route: "settings" },
];

export default function TabsLayout() {
  return <Tabs tabBar={(props) => <AnimatedTabBar {...props} />} screenOptions={{ headerShown: false }}>{Object.entries(routeMeta).map(([name, meta]) => <Tabs.Screen key={name} name={name} options={{ title: meta.label }} />)}</Tabs>;
}

function AnimatedTabBar({ state, descriptors, navigation }: any) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const activeRoute = state.routes[state.index]?.name as keyof typeof routeMeta | undefined;
  const progress = useRef<Record<string, Animated.Value>>({}).current;
  Object.keys(routeMeta).forEach((route) => { progress[route] ??= new Animated.Value(route === activeRoute ? 1 : 0); });

  useEffect(() => {
    const tabAnimations = Object.entries(routeMeta).map(([route]) => Animated.spring(progress[route]!, { toValue: route === activeRoute ? 1 : 0, useNativeDriver: true, stiffness: 260, damping: 23, mass: 0.7 }));
    tabAnimations.forEach((animation) => animation.start());
    return () => { tabAnimations.forEach((animation) => animation.stop()); };
  }, [activeRoute, progress]);

  return <View style={[styles.safe, { height: 74 + Math.max(insets.bottom, 8), paddingBottom: Math.max(insets.bottom, 8), backgroundColor: colors.surface, borderTopColor: colors.mist, shadowColor: colors.ink }]}><View style={styles.bar}>{slots.map((slot, index) => <TabItem key={slot.route} route={slot.route} index={index} activeRoute={activeRoute} progress={progress[slot.route]!} colors={colors} descriptor={descriptors[state.routes.find((route: any) => route.name === slot.route)?.key]} center={slot.route === "transactions"} onPress={() => { void Haptics.selectionAsync(); const route = state.routes.find((candidate: any) => candidate.name === slot.route); if (!route) return; const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true }); if (activeRoute !== slot.route && !event.defaultPrevented) navigation.navigate(route.name, route.params); }} onLongPress={() => { const route = state.routes.find((candidate: any) => candidate.name === slot.route); if (route) navigation.emit({ type: "tabLongPress", target: route.key }); }} />)}</View></View>;
}

function TabItem({ route, index, activeRoute, progress, colors, descriptor, center = false, onPress, onLongPress }: { route: keyof typeof routeMeta; index: number; activeRoute?: keyof typeof routeMeta; progress: Animated.Value; colors: ReturnType<typeof useTheme>["colors"]; descriptor?: any; center?: boolean; onPress: () => void; onLongPress: () => void }) {
  const meta = routeMeta[route];
  const focused = activeRoute === route;
  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [0, -4] });
  const scale = progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const opacity = progress.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1] });
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected: focused }} accessibilityLabel={descriptor?.options?.tabBarAccessibilityLabel ?? meta.label} onPress={onPress} onLongPress={onLongPress} style={({ pressed }) => [styles.item, center && styles.centerItem, pressed && styles.pressed]}><Animated.View style={[styles.iconSlot, center && styles.centerIconSlot, { transform: [{ translateY }, { scale }], opacity }]}><View style={[styles.iconWrap, center && styles.centerIconWrap, { backgroundColor: center ? colors.tide : "transparent" }]}><Ionicons name={focused ? meta.activeIcon : meta.icon} size={center ? 25 : 21} color={center ? colors.white : focused ? colors.tide : colors.inkMuted} /></View></Animated.View>{center ? null : <Animated.Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.72} style={[styles.label, { color: focused ? colors.tide : colors.inkMuted, opacity }, focused && styles.labelActive]}>{meta.label}</Animated.Text>}</Pressable>;
}

const styles = StyleSheet.create({
  safe: { width: "100%", alignSelf: "stretch", borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: 6, paddingTop: 5, overflow: "visible", shadowOpacity: 0.08, shadowRadius: 12, shadowOffset: { width: 0, height: -4 }, elevation: 10 },
  bar: { flex: 1, width: "100%", minWidth: 0, alignSelf: "stretch", flexDirection: "row", flexWrap: "nowrap", position: "relative", overflow: "visible" },
  item: { flex: 1, minWidth: 0, minHeight: 52, flexBasis: 0, flexShrink: 1, alignItems: "center", justifyContent: "flex-start", paddingTop: 5, zIndex: 1 },
  iconSlot: { width: "100%", height: 34, minWidth: 0, alignItems: "center", justifyContent: "center" },
  iconWrap: { width: 40, height: 32, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  label: { width: "100%", paddingHorizontal: 1, fontFamily: "BeVietnamPro_500Medium", fontSize: 8.5, lineHeight: 12, textAlign: "center", includeFontPadding: false },
  labelActive: { fontFamily: "BeVietnamPro_600SemiBold" },
  centerItem: { zIndex: 4, paddingTop: 0 },
  centerIconSlot: { height: 42, marginTop: -20 },
  centerIconWrap: { width: 58, height: 58, borderRadius: 29, shadowOpacity: 0.2, shadowRadius: 10, shadowOffset: { width: 0, height: 5 }, shadowColor: "#0C3D38", elevation: 8 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.96 }] },
});
