import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { Animated, Easing, Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";
import { toVietnameseErrorMessage } from "@/lib/user-facing-error";
import { playSound } from "@/lib/sound-effects";

export type ToastKind = "success" | "error" | "info";
type ToastState = { message: string; kind: ToastKind; action?: { label: string; onPress: () => void } } | null;
type ToastContextValue = { showToast: (message: string, kind?: ToastKind, duration?: number, action?: { label: string; onPress: () => void }) => void };
const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState>(null);
  const timeout = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = useCallback((message: string, kind: ToastKind = "info", duration = 2600, action?: { label: string; onPress: () => void }) => { if (timeout.current) clearTimeout(timeout.current); const safeMessage = kind === "error" ? toVietnameseErrorMessage(message) : message; if (kind === "error") playSound("error"); setToast({ message: safeMessage, kind, action }); timeout.current = setTimeout(() => setToast(null), duration); }, []);
  useEffect(() => () => { if (timeout.current) clearTimeout(timeout.current); }, []);
  return <ToastContext.Provider value={{ showToast }}>{children}<ToastBanner toast={toast} /></ToastContext.Provider>;
}

function ToastBanner({ toast }: { toast: ToastState }) {
  const { colors } = useTheme(); const insets = useSafeAreaInsets(); const translateY = useRef(new Animated.Value(-16)).current;
  useEffect(() => { Animated.timing(translateY, { toValue: toast ? 0 : -16, duration: 180, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(); }, [toast, translateY]);
  if (!toast) return null;
  const tone = toast.kind === "success" ? colors.tide : toast.kind === "error" ? colors.coral : colors.ink;
  const icon = toast.kind === "success" ? "checkmark-circle" : toast.kind === "error" ? "alert-circle" : "information-circle";
  return <Animated.View pointerEvents="box-none" accessibilityLiveRegion="polite" style={[styles.host, { top: insets.top + 8, transform: [{ translateY }] }]}><View style={[styles.banner, { backgroundColor: colors.surface, borderColor: tone, shadowColor: colors.ink }]}><Ionicons name={icon} size={20} color={tone} /><Text numberOfLines={2} style={[styles.message, { color: colors.ink }]}>{toast.message}</Text>{toast.action ? <Pressable accessibilityRole="button" onPress={toast.action.onPress} style={styles.action}><Text style={[styles.actionText, { color: tone }]}>{toast.action.label}</Text></Pressable> : null}</View></Animated.View>;
}

export function useToast() { const context = useContext(ToastContext); if (!context) throw new Error("useToast phải được dùng bên trong ToastProvider"); return context; }
const styles = StyleSheet.create({ host: { position: "absolute", left: space.lg, right: space.lg, zIndex: 1000, alignItems: "center" }, banner: { width: "100%", maxWidth: 480, minHeight: 50, borderWidth: 1, borderRadius: radius.field, paddingHorizontal: space.md, paddingVertical: space.sm, flexDirection: "row", alignItems: "center", gap: space.sm, shadowOpacity: 0.14, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 7 }, message: { flex: 1, fontFamily: "BeVietnamPro_500Medium", fontSize: 11, lineHeight: 16 }, action: { paddingHorizontal: space.xs, paddingVertical: space.xs }, actionText: { fontFamily: "BeVietnamPro_700Bold", fontSize: 10 } });
