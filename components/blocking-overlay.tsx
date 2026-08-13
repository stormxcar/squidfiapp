import { ActivityIndicator, Modal, StyleSheet, Text, View } from "react-native";
import { useBlocking } from "@/data/blocking-context";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";

export function BlockingOverlay() {
  const { isBlocking, message } = useBlocking();
  const { colors } = useTheme();
  return (
    <Modal transparent visible={isBlocking} animationType="fade" statusBarTranslucent onRequestClose={() => undefined}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]} accessibilityViewIsModal accessibilityLiveRegion="polite">
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <ActivityIndicator size="small" color={colors.tide} />
          <View style={styles.copy}>
            <Text style={[styles.title, { color: colors.ink }]}>{message}</Text>
            <Text style={[styles.body, { color: colors.inkMuted }]}>Vui lòng chờ, Mực đang hoàn tất thao tác.</Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  card: { width: "100%", maxWidth: 340, borderRadius: radius.card, padding: space.xl, flexDirection: "row", alignItems: "center", gap: space.lg },
  copy: { flex: 1 },
  title: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 },
  body: { fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 17, marginTop: 3 },
});
