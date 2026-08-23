import { useCallback, useRef, useState } from "react";
import {
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { CameraView, useCameraPermissions } from "expo-camera";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useFocusEffect } from "expo-router";
import * as Haptics from "expo-haptics";
import { useBlocking } from "@/data/blocking-context";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";
import { parseReceiptText } from "@/domain/receipt-ocr";
import { formatMoney } from "@/domain/money";
import Constants from "expo-constants";
import { useDialog } from "@/data/dialog-context";

type RecognizeText = (uri: string) => Promise<{ text: string }>;
let recognizeText: RecognizeText | null = null;
const isExpoGo = Constants.appOwnership === "expo" || Constants.executionEnvironment === "storeClient";
try {
  // ML Kit is a native module and is intentionally optional in Expo Go.
  // Guarding the require keeps this route loadable so the camera/manual flow
  // remains usable until a development build is installed.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  if (!isExpoGo) recognizeText = (require("@infinitered/react-native-mlkit-text-recognition") as { recognizeText?: RecognizeText }).recognizeText ?? null;
} catch {
  recognizeText = null;
}

export default function ScanReceiptScreen() {
  const { colors } = useTheme();
  const { runBlocking } = useBlocking();
  const { showDialog } = useDialog();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [isFocused, setIsFocused] = useState(true);
  const cameraRef = useRef<CameraView>(null);

  useFocusEffect(
    useCallback(() => {
      setIsFocused(true);
      return () => setIsFocused(false);
    }, []),
  );

  const askPermission = async () => {
    const result = await requestPermission();
    if (!result.granted && !result.canAskAgain)
      showDialog({ title: "Cần quyền camera", message: "Mở Cài đặt của thiết bị và cho phép Mực dùng camera.", tone: "warning", icon: "camera-outline", actions: [{ label: "Đóng", variant: "secondary" }, { label: "Mở Cài đặt", variant: "primary", onPress: () => void Linking.openSettings() }] });
  };

  const capture = async () => {
    if (!cameraRef.current) return;
    try {
      const photo = await runBlocking(() => cameraRef.current!.takePictureAsync({ quality: 0.82, skipProcessing: false }), "Đang chụp ảnh hóa đơn");
      if (!photo) return;
      if (!recognizeText) {
        showDialog({ title: "OCR cần development build", message: "Expo Go không có ML Kit. Camera vẫn hoạt động; bạn có thể nhập giao dịch thủ công hoặc dùng OCR sau khi cài development build.", tone: "warning", icon: "scan-outline", actions: [{ label: "Đóng", variant: "secondary" }, { label: "Nhập thủ công", variant: "primary", onPress: () => router.replace("/add-transaction") }] });
        return;
      }
      const recognized = await runBlocking(() => recognizeText!(photo.uri), "Đang đọc nội dung hóa đơn");
      const draft = parseReceiptText(recognized.text);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showDialog({ title: "Kiểm tra bản nháp OCR", message: `${draft.merchantName ? `Nơi mua: ${draft.merchantName}\n` : ""}${draft.amountMinor ? `Số tiền đề xuất: ${formatMoney(draft.amountMinor)}` : "Chưa nhận diện chắc chắn số tiền"}${draft.occurredOn ? `\nNgày: ${draft.occurredOn}` : ""}\nĐộ tin cậy: ${Math.round(draft.confidence * 100)}%${draft.warnings.length ? `\n${draft.warnings.join(" ")}` : ""}\n\nMực đọc tổng thanh toán của cả hóa đơn và chỉ điền bản nháp; bạn vẫn cần xác nhận trước khi lưu.`, tone: draft.amountMinor ? "success" : "warning", icon: "sparkles-outline", actions: [{ label: "Chụp lại", variant: "secondary" }, { label: "Xem & xác nhận", variant: "primary", onPress: () => router.replace({ pathname: "/add-transaction", params: { amount: draft.amountMinor?.toString() ?? "", note: draft.note, occurredOn: draft.occurredOn ?? "", source: "ocr", confidence: String(draft.confidence), warnings: JSON.stringify(draft.warnings) } } as never) }] });
    } catch {
      showDialog({ title: "Chưa đọc được hóa đơn", message: "Ảnh đã chụp nhưng OCR chưa đọc được nội dung. Hãy thử ánh sáng tốt hơn hoặc nhập giao dịch thủ công.", tone: "warning", actions: [{ label: "Chụp lại", variant: "secondary" }, { label: "Nhập thủ công", variant: "primary", onPress: () => router.replace("/add-transaction") }] });
    }
  };

  if (!permission)
    return (
      <SafeAreaView
        style={[styles.permissionPage, { backgroundColor: colors.paper }]}
      />
    );
  if (!permission.granted) {
    return (
      <SafeAreaView
        style={[styles.permissionPage, { backgroundColor: colors.paper }]}
        edges={["top", "bottom"]}
      >
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() => router.back()}
          style={styles.back}
        >
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View
          style={[styles.permissionIcon, { backgroundColor: colors.tideSoft }]}
        >
          <Ionicons name="camera-outline" size={32} color={colors.tide} />
        </View>
        <Text style={[styles.permissionTitle, { color: colors.ink }]}>
          Cho phép camera để quét
        </Text>
        <Text style={[styles.permissionBody, { color: colors.inkMuted }]}>
          Mực cần camera để lấy nét hóa đơn ngay trên thiết bị. Ảnh chỉ được giữ
          tạm cho bước nhập giao dịch.
        </Text>
        <Pressable
          accessibilityRole="button"
          onPress={() => permission.canAskAgain ? void askPermission() : void Linking.openSettings()}
          style={[styles.permissionButton, { backgroundColor: colors.tide }]}
        >
          <Text style={[styles.permissionButtonText, { color: colors.white }]}>
            {permission.canAskAgain ? "Cho phép camera" : "Mở Cài đặt"}
          </Text>
        </Pressable>
      </SafeAreaView>
    );
  }

  return (
    <View style={styles.cameraPage}>
      {isFocused ? (
        <CameraView
          ref={cameraRef}
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torch}
          mode="picture"
        />
      ) : null}
      <SafeAreaView style={styles.cameraUi} edges={["top", "bottom"]}>
        <View style={styles.cameraHeader}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng máy ảnh"
            onPress={() => router.back()}
            style={styles.cameraControl}
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </Pressable>
          <Text style={styles.cameraTitle}>Quét hóa đơn</Text>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={torch ? "Tắt đèn" : "Bật đèn"}
            onPress={() => setTorch((current) => !current)}
            style={[
              styles.cameraControl,
              torch && { backgroundColor: colors.tide },
            ]}
          >
            <Ionicons
              name={torch ? "flash" : "flash-off"}
              size={22}
              color="#FFFFFF"
            />
          </Pressable>
        </View>
        <View style={styles.guideWrap}>
          <Text style={styles.guideText}>
            Đặt toàn bộ hóa đơn trong khung và giữ máy ổn định
          </Text>
          <View style={styles.guide}>
            <Corner style={styles.topLeft} />
            <Corner style={styles.topRight} />
            <Corner style={styles.bottomLeft} />
            <Corner style={styles.bottomRight} />
          </View>
        </View>
        <View style={styles.cameraFooter}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Chụp hóa đơn"
            onPress={() => void capture()}
            style={styles.shutterOuter}
          >
            <View
              style={[styles.shutterInner, { backgroundColor: colors.white }]}
            />
          </Pressable>
          <Text style={styles.hint}>Chạm để chụp</Text>
        </View>
      </SafeAreaView>
    </View>
  );
}

function Corner({ style }: { style: object }) {
  return <View style={[styles.corner, style]} />;
}

const styles = StyleSheet.create({
  permissionPage: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: space.xl,
  },
  back: {
    position: "absolute",
    top: 52,
    left: space.lg,
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  permissionIcon: {
    width: 68,
    height: 68,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  permissionTitle: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 22,
    marginTop: space.xl,
    textAlign: "center",
  },
  permissionBody: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 13,
    lineHeight: 21,
    textAlign: "center",
    marginTop: space.sm,
    maxWidth: 330,
  },
  permissionButton: {
    minHeight: 50,
    borderRadius: radius.pill,
    justifyContent: "center",
    paddingHorizontal: space.xl,
    marginTop: space.xl,
  },
  permissionButtonText: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 14,
  },
  cameraPage: { flex: 1, backgroundColor: "#07100F" },
  cameraUi: { flex: 1, backgroundColor: "rgba(2,8,7,0.20)" },
  cameraHeader: {
    height: 64,
    paddingHorizontal: space.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  cameraControl: {
    width: 44,
    height: 44,
    borderRadius: radius.pill,
    backgroundColor: "rgba(7,16,15,0.56)",
    alignItems: "center",
    justifyContent: "center",
  },
  cameraTitle: {
    color: "#FFFFFF",
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 15,
  },
  guideWrap: { flex: 1, paddingHorizontal: space.xl, justifyContent: "center" },
  guideText: {
    color: "#FFFFFF",
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 12,
    lineHeight: 18,
    textAlign: "center",
    marginBottom: space.lg,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowRadius: 4,
  },
  guide: {
    width: "100%",
    aspectRatio: 0.72,
    maxHeight: 490,
    alignSelf: "center",
  },
  corner: {
    position: "absolute",
    width: 46,
    height: 46,
    borderColor: "#FFFFFF",
  },
  topLeft: {
    left: 0,
    top: 0,
    borderLeftWidth: 4,
    borderTopWidth: 4,
    borderTopLeftRadius: radius.field,
  },
  topRight: {
    right: 0,
    top: 0,
    borderRightWidth: 4,
    borderTopWidth: 4,
    borderTopRightRadius: radius.field,
  },
  bottomLeft: {
    left: 0,
    bottom: 0,
    borderLeftWidth: 4,
    borderBottomWidth: 4,
    borderBottomLeftRadius: radius.field,
  },
  bottomRight: {
    right: 0,
    bottom: 0,
    borderRightWidth: 4,
    borderBottomWidth: 4,
    borderBottomRightRadius: radius.field,
  },
  cameraFooter: {
    minHeight: 126,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "rgba(2,8,7,0.44)",
  },
  shutterOuter: {
    width: 72,
    height: 72,
    borderRadius: radius.pill,
    borderWidth: 3,
    borderColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center",
  },
  shutterInner: { width: 58, height: 58, borderRadius: radius.pill },
  hint: {
    color: "#FFFFFF",
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: space.sm,
  },
});
