import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";

export function ScreenHeader({ title, subtitle, right, inset = false, spacing = "none" }: { title: string; subtitle?: string; right?: ReactNode; inset?: boolean; spacing?: "none" | "sm" | "md" | "lg" }) {
  const { colors } = useTheme();
  const marginBottom = spacing === "lg" ? space.xl : spacing === "md" ? space.md : spacing === "sm" ? space.sm : 0;
  return (
    <View style={[headerStyles.row, { marginBottom }, inset && headerStyles.inset]}>
      <View style={headerStyles.copy}>
        <Text numberOfLines={1} ellipsizeMode="tail" style={[headerStyles.title, { color: colors.ink }]}>{title}</Text>
        {subtitle ? <Text numberOfLines={2} ellipsizeMode="tail" style={[headerStyles.subtitle, { color: colors.inkMuted }]}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={headerStyles.right}>{right}</View> : null}
    </View>
  );
}

export function SectionTitle({ children, action, onPress }: { children: ReactNode; action?: string; onPress?: () => void }) {
  const { colors } = useTheme(); const styles = StyleSheet.create(createStyles(colors) as any);
  return (
    <View style={styles.sectionTitle}>
      <Text style={styles.title}>{children}</Text>
      {action ? <Pressable accessibilityRole="button" onPress={onPress}><Text style={styles.action}>{action}</Text></Pressable> : null}
    </View>
  );
}

export function IconButton({ name, label, onPress }: { name: keyof typeof Ionicons.glyphMap; label: string; onPress?: () => void }) {
  const { colors } = useTheme(); const styles = StyleSheet.create(createStyles(colors) as any);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}>
      <Ionicons name={name} size={21} color={colors.ink} />
    </Pressable>
  );
}

export function EmptyState({ title, body, action, onPress }: { title: string; body: string; action: string; onPress: () => void }) {
  const { colors } = useTheme(); const styles = StyleSheet.create(createStyles(colors) as any);
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}><Ionicons name="receipt-outline" size={25} color={colors.tide} /></View>
      <Text style={styles.emptyTitle}>{title}</Text>
      <Text style={styles.emptyBody}>{body}</Text>
      <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}>
        <Text style={styles.primaryText}>{action}</Text>
      </Pressable>
    </View>
  );
}

const createStyles = (colors: AppColors) => ({
  sectionTitle: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space.md },
  title: { fontFamily: "BeVietnamPro_600SemiBold", color: colors.ink, fontSize: 18, letterSpacing: -0.3 },
  action: { fontFamily: "BeVietnamPro_500Medium", color: colors.tide, fontSize: 13 },
  iconButton: { width: 44, height: 44, borderRadius: radius.pill, backgroundColor: colors.surface, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: colors.mist },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
  empty: { padding: space.xl, borderRadius: radius.card, backgroundColor: colors.surface, alignItems: "center" },
  emptyIcon: { width: 48, height: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.tideSoft, marginBottom: space.md },
  emptyTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 16, color: colors.ink },
  emptyBody: { fontFamily: "BeVietnamPro_400Regular", color: colors.inkMuted, fontSize: 13, lineHeight: 20, textAlign: "center", marginTop: space.sm, marginBottom: space.lg },
  primaryButton: { backgroundColor: colors.tide, minHeight: 46, paddingHorizontal: space.xl, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
  primaryText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 },
});

const headerStyles = StyleSheet.create({
  row: { width: "100%", minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  copy: { flex: 1, minWidth: 0, paddingRight: space.md },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 27, letterSpacing: -0.8 },
  subtitle: { fontFamily: "BeVietnamPro_400Regular", fontSize: 12, lineHeight: 17, marginTop: 3 },
  right: { flexShrink: 0, minWidth: 0, flexDirection: "row", alignItems: "center", justifyContent: "flex-end" },
  inset: { paddingHorizontal: space.lg },
});
