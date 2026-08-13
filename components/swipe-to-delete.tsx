import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { Animated, PanResponder, Pressable, StyleSheet, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/theme/theme-context";
import { useDialog } from "@/data/dialog-context";

export function SwipeToDelete({ children, onDelete, label }: { children: ReactNode; onDelete: () => void; label: string }) {
  const { colors } = useTheme();
  const { showDialog } = useDialog();
  const translateX = useRef(new Animated.Value(0)).current;
  const [open, setOpen] = useState(false);
  const close = useCallback(() => { setOpen(false); Animated.spring(translateX, { toValue: 0, useNativeDriver: true }).start(); }, [translateX]);
  const reveal = useCallback(() => { setOpen(true); Animated.spring(translateX, { toValue: -76, useNativeDriver: true }).start(); }, [translateX]);
  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) > 12 && Math.abs(gesture.dx) > Math.abs(gesture.dy),
    onPanResponderMove: (_, gesture) => translateX.setValue(Math.max(-76, Math.min(0, gesture.dx))),
    onPanResponderRelease: (_, gesture) => { if (gesture.dx < -36) reveal(); else close(); },
    onPanResponderTerminate: close,
  }), [close, reveal, translateX]);
  const confirmDelete = () => showDialog({ title: "Xóa giao dịch?", message: `Bạn có chắc muốn xóa ${label}? Bạn vẫn có thể hoàn tác ngay trên thông báo sau đó.`, tone: "danger", actions: [{ label: "Giữ lại", variant: "secondary", onPress: close }, { label: "Xóa", variant: "danger", onPress: () => { close(); onDelete(); } }] });
  return <View style={styles.wrap}><View style={[styles.action, { backgroundColor: colors.coral }]}><Pressable accessibilityRole="button" accessibilityLabel={`Xóa ${label}`} onPress={confirmDelete} style={styles.actionButton}><Ionicons name="trash-outline" size={22} color={colors.white} /></Pressable></View><Animated.View {...panResponder.panHandlers} style={{ transform: [{ translateX }], backgroundColor: colors.surface }}>{children}</Animated.View>{open ? null : null}</View>;
}

const styles = StyleSheet.create({ wrap: { overflow: "hidden" }, action: { position: "absolute", right: 0, top: 0, bottom: 0, width: 76, alignItems: "center", justifyContent: "center" }, actionButton: { width: 76, height: "100%", alignItems: "center", justifyContent: "center" } });
