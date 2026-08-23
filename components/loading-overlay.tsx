import { Modal, StyleSheet, Text, View } from "react-native";
import { useTheme } from "@/theme/theme-context";
import { radius, space } from "@/theme/tokens";
import { WalletLoader } from "@/components/wallet-loader";

type LoadingOverlayProps = {
  visible: boolean;
  message: string;
  detail?: string;
};

/** Shared blocking surface for navigation, data loading and mutations. */
export function LoadingOverlay({ visible, message, detail = "Vui lòng chờ trong giây lát." }: LoadingOverlayProps) {
  const { colors } = useTheme();
  // Do not keep the native Lottie view mounted while the overlay is hidden.
  // This avoids an invisible animation retaining decoded layers or consuming
  // animation frames in the background.
  if (!visible) return null;

  return (
    <Modal transparent visible={visible} animationType="fade" statusBarTranslucent onRequestClose={() => undefined}>
      <View style={[styles.overlay, { backgroundColor: colors.overlay }]} accessibilityViewIsModal accessibilityLiveRegion="polite">
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.mist }]}>
          <WalletLoader size={76} loop />
          <View style={styles.copy}>
            <Text style={[styles.title, { color: colors.ink }]}>{message}</Text>
            <Text style={[styles.body, { color: colors.inkMuted }]}>{detail}</Text>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl },
  card: { width: "100%", maxWidth: 350, borderRadius: radius.card, borderWidth: 1, padding: space.lg, flexDirection: "row", alignItems: "center", gap: space.lg },
  copy: { flex: 1, minWidth: 0 },
  title: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 },
  body: { fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 17, marginTop: 3 },
});
