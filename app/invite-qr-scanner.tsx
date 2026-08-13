import { useState } from "react";
import { Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions, type BarcodeScanningResult } from "expo-camera";
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useTheme } from "@/theme/theme-context";
import { radius, space } from "@/theme/tokens";
import { useDialog } from "@/data/dialog-context";

export default function InviteQrScannerScreen() {
  const { colors } = useTheme();
  const { showDialog } = useDialog();
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const onScanned = (result: BarcodeScanningResult) => {
    if (scanned) return;
    const match = result.data.match(/[?&]token=([^&]+)/);
    if (!match) { setScanned(true); showDialog({ title: "QR không hợp lệ", message: "Hãy quét QR được tạo từ lời mời nhóm Mực.", tone: "warning", icon: "qr-code-outline", actions: [{ label: "Quét lại", variant: "primary", onPress: () => setScanned(false) }] }); return; }
    setScanned(true);
    router.replace({ pathname: "/invite", params: { token: decodeURIComponent(match[1]) } } as never);
  };
  if (!permission) return <View style={styles.loading} />;
  if (!permission.granted) return <SafeAreaView style={[styles.permission, { backgroundColor: colors.paper }]}><Pressable onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable><View style={[styles.icon, { backgroundColor: colors.tideSoft }]}><Ionicons name="qr-code-outline" size={31} color={colors.tide} /></View><Text style={[styles.title, { color: colors.ink }]}>Cho phép camera để quét QR</Text><Text style={[styles.body, { color: colors.inkMuted }]}>Mã QR chỉ chứa liên kết mời, không tự tham gia nhóm cho đến khi bạn xác nhận.</Text><Pressable onPress={() => permission.canAskAgain ? void requestPermission() : void Linking.openSettings()} style={[styles.button, { backgroundColor: colors.tide }]}><Text style={[styles.buttonText, { color: colors.white }]}>{permission.canAskAgain ? "Cho phép camera" : "Mở Cài đặt"}</Text></Pressable></SafeAreaView>;
  return <View style={styles.cameraPage}><CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ["qr"] }} onBarcodeScanned={scanned ? undefined : onScanned} /><SafeAreaView style={styles.overlay} edges={["top", "bottom"]}><View style={styles.header}><Pressable onPress={() => router.back()} style={styles.close}><Ionicons name="close" size={24} color={colors.white} /></Pressable><Text style={styles.cameraTitle}>Quét QR lời mời</Text><View style={styles.close} /></View><View style={styles.frame}><View style={styles.cornerTL} /><View style={styles.cornerTR} /><View style={styles.cornerBL} /><View style={styles.cornerBR} /></View><Text style={styles.hint}>Đưa mã QR vào khung để xem lời mời</Text></SafeAreaView></View>;
}

const styles = StyleSheet.create({ loading: { flex: 1, backgroundColor: "#07100F" }, permission: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl }, back: { position: "absolute", top: 52, left: space.lg, width: 44, height: 44, alignItems: "center", justifyContent: "center" }, icon: { width: 68, height: 68, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 21, textAlign: "center", marginTop: space.xl }, body: { fontFamily: "BeVietnamPro_400Regular", fontSize: 12, lineHeight: 19, maxWidth: 320, textAlign: "center", marginTop: space.sm }, button: { minHeight: 50, borderRadius: radius.pill, paddingHorizontal: space.xl, alignItems: "center", justifyContent: "center", marginTop: space.xl }, buttonText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 }, cameraPage: { flex: 1, backgroundColor: "#07100F" }, overlay: { flex: 1, backgroundColor: "rgba(2,8,7,0.25)" }, header: { height: 68, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, close: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: "rgba(7,16,15,0.56)" }, cameraTitle: { color: "#FFFFFF", fontFamily: "BeVietnamPro_600SemiBold", fontSize: 15 }, frame: { width: "78%", aspectRatio: 1, alignSelf: "center", marginTop: 110 }, cornerTL: { position: "absolute", left: 0, top: 0, width: 42, height: 42, borderLeftWidth: 4, borderTopWidth: 4, borderColor: "#FFFFFF", borderTopLeftRadius: radius.field }, cornerTR: { position: "absolute", right: 0, top: 0, width: 42, height: 42, borderRightWidth: 4, borderTopWidth: 4, borderColor: "#FFFFFF", borderTopRightRadius: radius.field }, cornerBL: { position: "absolute", left: 0, bottom: 0, width: 42, height: 42, borderLeftWidth: 4, borderBottomWidth: 4, borderColor: "#FFFFFF", borderBottomLeftRadius: radius.field }, cornerBR: { position: "absolute", right: 0, bottom: 0, width: 42, height: 42, borderRightWidth: 4, borderBottomWidth: 4, borderColor: "#FFFFFF", borderBottomRightRadius: radius.field }, hint: { color: "#FFFFFF", fontFamily: "BeVietnamPro_400Regular", fontSize: 11, textAlign: "center", marginTop: space.xl } });
