import { StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useNetwork } from "@/data/network-context";
import { useTheme } from "@/theme/theme-context";

export function OfflineBanner() {
  const { isOnline, initialized, pendingCount } = useNetwork();
  const { colors } = useTheme();
  if (!initialized || (isOnline && !pendingCount)) return null;

  return (
    <View
      pointerEvents="none"
      style={[
        styles.banner,
        { backgroundColor: isOnline ? colors.tide : colors.coral },
      ]}
    >
      <Ionicons
        name={isOnline ? "cloud-upload-outline" : "cloud-offline-outline"}
        size={14}
        color={colors.white}
      />
      <Text numberOfLines={1} style={[styles.text, { color: colors.white }]}>
        {isOnline
          ? `Đang đồng bộ ${pendingCount} giao dịch`
          : `Đang offline${pendingCount ? ` · ${pendingCount} giao dịch chờ đồng bộ` : ""}`}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    zIndex: 40,
    minHeight: 28,
    paddingHorizontal: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
  },
  text: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 9 },
});
