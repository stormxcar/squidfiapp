import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTheme } from "@/theme/theme-context";
import { radius, space } from "@/theme/tokens";
import { toVietnameseErrorMessage } from "@/lib/user-facing-error";
import { playSound } from "@/lib/sound-effects";

export type DialogTone = "info" | "success" | "warning" | "danger";
export type DialogAction = {
  label: string;
  onPress?: () => void | Promise<void>;
  variant?: "primary" | "secondary" | "danger";
};
export type DialogOptions = {
  title: string;
  message: string;
  tone?: DialogTone;
  icon?: keyof typeof Ionicons.glyphMap;
  actions?: DialogAction[];
  dismissible?: boolean;
};

type DialogContextValue = {
  showDialog: (options: DialogOptions) => void;
  closeDialog: () => void;
};

const DialogContext = createContext<DialogContextValue | null>(null);

const toneIcon: Record<DialogTone, keyof typeof Ionicons.glyphMap> = {
  info: "information-circle-outline",
  success: "checkmark-circle-outline",
  warning: "alert-circle-outline",
  danger: "trash-outline",
};

export function DialogProvider({ children }: { children: ReactNode }) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [dialog, setDialog] = useState<DialogOptions | null>(null);
  const scale = useRef(new Animated.Value(0.94)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  const closeDialog = useCallback(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 0, duration: 140, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 0.96, duration: 140, useNativeDriver: true }),
    ]).start(() => setDialog(null));
  }, [opacity, scale]);

  const showDialog = useCallback((options: DialogOptions) => {
    scale.setValue(0.94);
    opacity.setValue(0);
    const hasDestructiveAction = options.actions?.some((action) => action.variant === "danger");
    const validationError = options.tone === "warning" && options.icon === "alert-circle-outline" && !options.actions?.length;
    if ((options.tone === "danger" && !hasDestructiveAction) || validationError) playSound("error");
    setDialog({ ...options, message: toVietnameseErrorMessage(options.message) });
  }, [opacity, scale]);

  useEffect(() => {
    if (!dialog) return;
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, stiffness: 260, damping: 22, mass: 0.8, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [dialog, opacity, scale]);

  const value = useMemo(() => ({ showDialog, closeDialog }), [closeDialog, showDialog]);
  const tone = dialog?.tone ?? "info";
  const accent = tone === "danger" ? colors.coral : colors.tide;
  const soft = tone === "danger" ? colors.coralSoft : colors.tideSoft;
  const actions = dialog?.actions?.length ? dialog.actions : [{ label: "Đã hiểu", variant: "primary" as const }];

 return <DialogContext.Provider value={value}>{children}<Modal transparent visible={Boolean(dialog)} animationType="none" statusBarTranslucent onRequestClose={() => { if (dialog?.dismissible !== false) closeDialog(); }}><Animated.View style={[styles.overlay, { backgroundColor: colors.overlay, opacity, paddingBottom: Math.max(insets.bottom, space.lg) }]}><Pressable accessibilityLabel="Đóng hộp thoại" style={StyleSheet.absoluteFill} onPress={() => { if (dialog?.dismissible !== false) closeDialog(); }} /><Animated.View accessibilityViewIsModal style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.mist, shadowColor: colors.ink, transform: [{ scale }] }]}><View style={[styles.icon, { backgroundColor: soft }]}><Ionicons name={dialog?.icon ?? toneIcon[tone]} size={25} color={accent} /></View><Text style={[styles.title, { color: colors.ink }]}>{dialog?.title}</Text><Text style={[styles.message, { color: colors.inkMuted }]}>{dialog?.message}</Text><View style={[styles.actions, actions.length > 2 && styles.actionsStack]}>{actions.map((action) => { const danger = action.variant === "danger"; const primary = action.variant === "primary" || danger; return <Pressable key={action.label} accessibilityRole="button" onPress={() => { closeDialog(); if (danger) playSound("remove"); if (action.onPress) setTimeout(() => void action.onPress?.(), 170); }} style={({ pressed }) => [styles.action, actions.length <= 2 && styles.actionFlex, { backgroundColor: primary ? (danger ? colors.coral : colors.tide) : colors.paper, borderColor: primary ? (danger ? colors.coral : colors.tide) : colors.mist }, pressed && styles.pressed]}><Text numberOfLines={1} style={[styles.actionText, { color: primary ? colors.white : colors.ink }]}>{action.label}</Text></Pressable>; })}</View></Animated.View></Animated.View></Modal></DialogContext.Provider>;
}

export function useDialog() {
  const value = useContext(DialogContext);
  if (!value) throw new Error("useDialog phải được dùng bên trong DialogProvider");
  return value;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", paddingHorizontal: space.xl, paddingTop: space.xl },
  card: { width: "100%", maxWidth: 390, borderWidth: 1, borderRadius: 24, padding: space.xl, shadowOpacity: 0.2, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 12 },
  icon: { width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center", marginBottom: space.lg },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 20, letterSpacing: -0.35 },
  message: { fontFamily: "BeVietnamPro_400Regular", fontSize: 12, lineHeight: 19, marginTop: space.sm },
  actions: { width: "100%", flexDirection: "row", flexWrap: "nowrap", gap: space.sm, marginTop: space.xl },
  actionsStack: { flexDirection: "column" },
  action: { minHeight: 48, borderWidth: 1, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", paddingHorizontal: space.lg },
  actionFlex: { flex: 1, minWidth: 0 },
  actionText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
});
