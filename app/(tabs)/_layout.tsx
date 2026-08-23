import { useEffect, useRef } from "react";
import {
  Animated,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { router, Tabs } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import * as Haptics from "expo-haptics";
import Svg, { Path } from "react-native-svg";
import { useTheme } from "@/theme/theme-context";
import { radius } from "@/theme/tokens";

const routeMeta: Record<
  string,
  {
    label: string;
    icon: keyof typeof Ionicons.glyphMap;
    activeIcon: keyof typeof Ionicons.glyphMap;
  }
> = {
  index: { label: "Tổng quan", icon: "grid-outline", activeIcon: "grid" },
  budgets: {
    label: "Ngân sách",
    icon: "pie-chart-outline",
    activeIcon: "pie-chart",
  },
  transactions: {
    label: "Giao dịch",
    icon: "swap-vertical-outline",
    activeIcon: "swap-vertical",
  },
  groups: { label: "Nhóm", icon: "people-outline", activeIcon: "people" },
  settings: {
    label: "Cài đặt",
    icon: "settings-outline",
    activeIcon: "settings",
  },
};

const slots: { kind: "tab"; route: keyof typeof routeMeta }[] = [
  { kind: "tab", route: "index" },
  { kind: "tab", route: "budgets" },
  { kind: "tab", route: "transactions" },
  { kind: "tab", route: "groups" },
  { kind: "tab", route: "settings" },
];

export default function TabsLayout() {
  return (
    <Tabs
      tabBar={(props) => <AnimatedTabBar {...props} />}
      screenOptions={{ headerShown: false }}
    >
      {Object.entries(routeMeta).map(([name, meta]) => (
        <Tabs.Screen key={name} name={name} options={{ title: meta.label }} />
      ))}
    </Tabs>
  );
}

function AnimatedTabBar({ state, descriptors, navigation }: any) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const activeRoute = state.routes[state.index]?.name as
    keyof typeof routeMeta | undefined;
  const progress = useRef<Record<string, Animated.Value>>({}).current;
  Object.keys(routeMeta).forEach((route) => {
    progress[route] ??= new Animated.Value(route === activeRoute ? 1 : 0);
  });

  useEffect(() => {
    const tabAnimations = Object.entries(routeMeta).map(([route]) =>
      Animated.spring(progress[route]!, {
        toValue: route === activeRoute ? 1 : 0,
        useNativeDriver: true,
        stiffness: 260,
        damping: 23,
        mass: 0.7,
      }),
    );
    tabAnimations.forEach((animation) => animation.start());
    return () => {
      tabAnimations.forEach((animation) => animation.stop());
    };
  }, [activeRoute, progress]);

  const barWidth = Math.max(windowWidth - 16, 1);
  return (
    <View
      style={[
        styles.safe,
        {
          height: 98 + Math.max(insets.bottom, 8),
          paddingBottom: Math.max(insets.bottom, 8),
          backgroundColor: colors.paper,
        },
      ]}
    >
      <View style={styles.bar}>
        <NotchedBarShape
          width={barWidth}
          height={72}
          fill={colors.surface}
          stroke={colors.mist}
        />
        {slots.map((slot, index) => (
          <TabItem
            key={slot.route}
            route={slot.route}
            index={index}
            activeRoute={activeRoute}
            progress={progress[slot.route]!}
            colors={colors}
            descriptor={
              descriptors[
                state.routes.find((route: any) => route.name === slot.route)
                  ?.key
              ]
            }
            center={slot.route === "transactions"}
            onPress={() => {
              void Haptics.selectionAsync();
              const route = state.routes.find(
                (candidate: any) => candidate.name === slot.route,
              );
              if (!route) return;
              const event = navigation.emit({
                type: "tabPress",
                target: route.key,
                canPreventDefault: true,
              });
              if (activeRoute !== slot.route && !event.defaultPrevented)
                navigation.navigate(route.name, route.params);
            }}
            onLongPress={() => {
              if (slot.route === "transactions") {
                void Haptics.notificationAsync(
                  Haptics.NotificationFeedbackType.Success,
                );
                router.push({
                  pathname: "/voice-transaction",
                  params: { autoStart: "1" },
                } as never);
                return;
              }
              const route = state.routes.find(
                (candidate: any) => candidate.name === slot.route,
              );
              if (route)
                navigation.emit({ type: "tabLongPress", target: route.key });
            }}
          />
        ))}
      </View>
    </View>
  );
}

function NotchedBarShape({
  width,
  height,
  fill,
  stroke,
}: {
  width: number;
  height: number;
  fill: string;
  stroke: string;
}) {
  const center = width / 2;
  const notchHalf = 45;
  const depth = 31;
  const corner = 18;
  const path = [
    `M ${corner} 0`,
    `H ${center - notchHalf}`,
    `C ${center - 35} 0 ${center - 29} 4 ${center - 23} 12`,
    `C ${center - 16} 22 ${center - 10} ${depth} ${center} ${depth}`,
    `C ${center + 10} ${depth} ${center + 16} 22 ${center + 23} 12`,
    `C ${center + 29} 4 ${center + 35} 0 ${center + notchHalf} 0`,
    `H ${width - corner}`,
    `Q ${width} 0 ${width} ${corner}`,
    `V ${height - corner}`,
    `Q ${width} ${height} ${width - corner} ${height}`,
    `H ${corner}`,
    `Q 0 ${height} 0 ${height - corner}`,
    `V ${corner}`,
    `Q 0 0 ${corner} 0`,
    "Z",
  ].join(" ");
  return (
    <Svg
      pointerEvents="none"
      width="100%"
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      style={styles.shape}
    >
      <Path d={path} fill={fill} stroke={stroke} strokeWidth={1} />
    </Svg>
  );
}

function TabItem({
  route,
  index,
  activeRoute,
  progress,
  colors,
  descriptor,
  center = false,
  onPress,
  onLongPress,
}: {
  route: keyof typeof routeMeta;
  index: number;
  activeRoute?: keyof typeof routeMeta;
  progress: Animated.Value;
  colors: ReturnType<typeof useTheme>["colors"];
  descriptor?: any;
  center?: boolean;
  onPress: () => void;
  onLongPress: () => void;
}) {
  const meta = routeMeta[route];
  const focused = activeRoute === route;
  const pressScale = useRef(new Animated.Value(1)).current;
  const longPressHandled = useRef(false);
  const translateY = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0, -4],
  });
  const scale = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 1.08],
  });
  const opacity = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [0.62, 1],
  });
  const springPress = (toValue: number) =>
    Animated.spring(pressScale, {
      toValue,
      useNativeDriver: true,
      stiffness: 420,
      damping: 20,
      mass: 0.55,
    }).start();
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: focused }}
      accessibilityLabel={
        descriptor?.options?.tabBarAccessibilityLabel ?? meta.label
      }
      accessibilityHint={
        center
          ? "Chạm để mở giao dịch, nhấn giữ để nhập bằng giọng nói"
          : undefined
      }
      delayLongPress={center ? 450 : 500}
      onPress={() => {
        if (longPressHandled.current) {
          longPressHandled.current = false;
          return;
        }
        onPress();
      }}
      onLongPress={() => {
        longPressHandled.current = true;
        onLongPress();
      }}
      onPressIn={() => {
        longPressHandled.current = false;
        springPress(0.92);
      }}
      onPressOut={() => springPress(1)}
      style={({ pressed }) => [
        styles.item,
        center && styles.centerItem,
        pressed && styles.pressed,
      ]}
    >
      <Animated.View
        style={[
          styles.iconSlot,
          center && styles.centerIconSlot,
          {
            transform: [
              { translateY },
              { scale: Animated.multiply(scale, pressScale) },
            ],
            opacity,
          },
        ]}
      >
        {center ? (
          <View style={[styles.centerFabFrame, { backgroundColor: colors.paper }]}>
            <View style={[styles.iconWrap, styles.centerIconWrap, { backgroundColor: colors.tide }]}>
              <Ionicons name={focused ? meta.activeIcon : meta.icon} size={25} color={colors.white} />
              <View style={[styles.voiceBadge, { backgroundColor: colors.coral, borderColor: colors.paper }]}>
                <Ionicons name="mic" size={9} color={colors.white} />
              </View>
            </View>
          </View>
        ) : (
          <View style={[styles.iconWrap, { backgroundColor: "transparent" }]}>
            <Ionicons
              name={focused ? meta.activeIcon : meta.icon}
              size={21}
              color={focused ? colors.tide : colors.inkMuted}
            />
          </View>
        )}
      </Animated.View>
      {center ? null : (
        <Animated.Text
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          style={[
            styles.label,
            { color: focused ? colors.tide : colors.inkMuted, opacity },
            focused && styles.labelActive,
          ]}
        >
          {meta.label}
        </Animated.Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: {
    width: "100%",
    alignSelf: "stretch",
    paddingHorizontal: 8,
    paddingTop: 24,
    overflow: "visible",
  },
  bar: {
    flex: 1,
    width: "100%",
    minWidth: 0,
    alignSelf: "stretch",
    flexDirection: "row",
    flexWrap: "nowrap",
    position: "relative",
    overflow: "visible",
    shadowOpacity: 0.1,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: -4 },
    elevation: 10,
  },
  shape: { position: "absolute", left: 0, right: 0, top: 0 },
  item: {
    flex: 1,
    minWidth: 0,
    minHeight: 52,
    flexBasis: 0,
    flexShrink: 1,
    alignItems: "center",
    justifyContent: "flex-start",
    paddingTop: 5,
    zIndex: 1,
  },
  iconSlot: {
    width: "100%",
    height: 34,
    minWidth: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  iconWrap: {
    width: 40,
    height: 32,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    width: "100%",
    paddingHorizontal: 1,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 8.5,
    lineHeight: 12,
    textAlign: "center",
    includeFontPadding: false,
  },
  labelActive: { fontFamily: "BeVietnamPro_600SemiBold" },
  centerItem: { zIndex: 4, paddingTop: 0 },
  // 8px transparent/paper frame around the 58px FAB creates the visible
  // breathing room on both sides and below the notch.
  centerIconSlot: { height: 74, marginTop: -43 },
  centerFabFrame: {
    width: 74,
    height: 74,
    borderRadius: 37,
    padding: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  centerIconWrap: {
    width: 58,
    height: 58,
    borderRadius: 29,
    shadowOpacity: 0.2,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 5 },
    shadowColor: "#0C3D38",
    elevation: 8,
  },
  voiceBadge: {
    position: "absolute",
    right: -2,
    bottom: -1,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 3,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: { opacity: 0.72, transform: [{ scale: 0.96 }] },
});
