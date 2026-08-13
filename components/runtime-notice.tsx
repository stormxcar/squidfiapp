import { useState } from "react";
import Constants from "expo-constants";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/theme/theme-context";
import { radius, space } from "@/theme/tokens";

const isExpoGo = Constants.appOwnership === "expo" || Constants.executionEnvironment === "storeClient";

export function RuntimeNotice() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const [visible, setVisible] = useState(isExpoGo);
  if (!visible) return null;
  return (
    <View pointerEvents="box-none" style={[styles.host, { top: insets.top + 8 }]}>
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.tide, shadowColor: colors.ink }]}>
        <View style={[styles.icon, { backgroundColor: colors.tideSoft }]}><Ionicons name="information-circle-outline" size={20} color={colors.tide} /></View>
        <View style={styles.copy}>
          <Text style={[styles.title, { color: colors.ink }]}>Bạn đang dùng Expo Go</Text>
          <Text style={[styles.body, { color: colors.inkMuted }]}>Camera và luồng nhập liệu vẫn dùng được. OCR hóa đơn, thông báo, thư viện ảnh đầy đủ cần development build.</Text>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng cảnh báo Expo Go" hitSlop={10} onPress={() => setVisible(false)} style={styles.close}>
          <Ionicons name="close" size={19} color={colors.inkMuted} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: "absolute", left: space.md, right: space.md, zIndex: 2000, alignItems: "center" },
  card: { width: "100%", maxWidth: 520, minHeight: 66, borderWidth: 1, borderRadius: radius.card, padding: space.md, flexDirection: "row", alignItems: "center", gap: space.sm, shadowOpacity: 0.16, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  icon: { width: 34, height: 34, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  copy: { flex: 1, minWidth: 0 },
  title: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  body: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: 2 },
  close: { width: 30, height: 30, alignItems: "center", justifyContent: "center", flexShrink: 0 },
});
