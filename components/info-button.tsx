import { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/theme/theme-context";
import { radius, space } from "@/theme/tokens";

export function InfoButton({ title, body }: { title: string; body: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  return <><Pressable accessibilityRole="button" accessibilityLabel={`Giải thích ${title}`} onPress={() => setOpen(true)} style={({ pressed }) => [styles.trigger, { borderColor: colors.mist, backgroundColor: colors.surface }, pressed && styles.pressed]}><Ionicons name="help" size={13} color={colors.inkMuted} /></Pressable><Modal transparent visible={open} animationType="fade" onRequestClose={() => setOpen(false)}><View style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} /><View style={[styles.card, { backgroundColor: colors.surface }]}><View style={[styles.icon, { backgroundColor: colors.tideSoft }]}><Ionicons name="help-circle-outline" size={23} color={colors.tide} /></View><Text style={[styles.title, { color: colors.ink }]}>{title}</Text><Text style={[styles.body, { color: colors.inkMuted }]}>{body}</Text><Pressable accessibilityRole="button" onPress={() => setOpen(false)} style={[styles.close, { backgroundColor: colors.tide }]}><Text style={[styles.closeText, { color: colors.white }]}>Đã hiểu</Text></Pressable></View></View></Modal></>;
}

const styles = StyleSheet.create({
  trigger: { width: 24, height: 24, borderRadius: 12, borderWidth: 1, alignItems: "center", justifyContent: "center" }, pressed: { opacity: 0.72, transform: [{ scale: 0.96 }] },
  overlay: { flex: 1, justifyContent: "center", padding: space.xl, backgroundColor: "rgba(7, 15, 14, 0.62)" }, card: { borderRadius: radius.card, padding: space.xl }, icon: { width: 45, height: 45, borderRadius: 23, alignItems: "center", justifyContent: "center", marginBottom: space.md }, title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 19 }, body: { fontFamily: "BeVietnamPro_400Regular", fontSize: 14, lineHeight: 22, marginTop: space.sm }, close: { minHeight: 46, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginTop: space.xl }, closeText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 },
});
