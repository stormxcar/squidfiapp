import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useLock } from "@/data/lock-context";
import { useToast } from "@/data/toast-context";
import { useTheme } from "@/theme/theme-context";
import { radius, space } from "@/theme/tokens";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";

export default function SecurityScreen() {
  const { colors } = useTheme();
  const {
    configured,
    biometricEnabled,
    biometricAvailable,
    setupPin,
    disablePin,
  } = useLock();
  const { showToast } = useToast();
  const [pin, setPin] = useState("");
  const [confirm, setConfirm] = useState("");
  const [useBiometric, setUseBiometric] = useState(biometricEnabled);
  const [busy, setBusy] = useState(false);
  const pinError =
    pin.length > 0 && pin.length < 4 ? "PIN cần từ 4 đến 6 chữ số." : null;
  const confirmError =
    confirm.length > 0 && confirm !== pin
      ? "PIN xác nhận chưa trùng khớp."
      : null;
  const canSave =
    pin.length >= 4 && confirm.length >= 4 && !pinError && !confirmError;
  const save = async () => {
    if (!canSave) return false;
    setBusy(true);
    try {
      await setupPin(pin, useBiometric && biometricAvailable);
      setPin("");
      setConfirm("");
      showToast("Đã bật khóa ứng dụng.", "success");
      return true;
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Chưa thể lưu PIN.",
        "error",
      );
      return false;
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await disablePin();
      showToast("Đã tắt khóa ứng dụng.", "success");
    } catch {
      showToast("Chưa thể tắt khóa.", "error");
    } finally {
      setBusy(false);
    }
  };
  const dirty =
    !configured &&
    (pin.length > 0 || confirm.length > 0 || useBiometric !== biometricEnabled);
  const requestLeave = useUnsavedChangesGuard({
    dirty,
    onSave: save,
    onDiscard: () => {
      setPin("");
      setConfirm("");
      setUseBiometric(biometricEnabled);
    },
  });
  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: colors.paper }]}
      edges={["top"]}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.header}>
            <Pressable onPress={requestLeave} hitSlop={12}>
              <Ionicons name="arrow-back" size={23} color={colors.ink} />
            </Pressable>
            <View style={styles.headerCopy}>
              <Text style={[styles.title, { color: colors.ink }]}>
                Bảo mật ứng dụng
              </Text>
              <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
                PIN được mã hóa và lưu trên thiết bị
              </Text>
            </View>
          </View>
          <View style={[styles.hero, { backgroundColor: colors.hero }]}>
            <View
              style={[styles.heroIcon, { backgroundColor: colors.tideSoft }]}
            >
              <Ionicons
                name="shield-checkmark-outline"
                size={26}
                color={colors.tide}
              />
            </View>
            <View style={styles.heroCopy}>
              <Text style={[styles.heroTitle, { color: colors.heroText }]}>
                {configured
                  ? "Khóa ứng dụng đang bật"
                  : "Bảo vệ dữ liệu tài chính"}
              </Text>
              <Text style={[styles.heroBody, { color: colors.heroMuted }]}>
                Mực sẽ yêu cầu xác thực khi bạn mở lại app sau nền.
              </Text>
            </View>
          </View>
          {!configured ? (
            <View style={[styles.card, { backgroundColor: colors.surface }]}>
              <Text
                style={[
                  styles.label,
                  { color: pinError ? colors.coral : colors.ink },
                ]}
              >
                Tạo PIN
              </Text>
              <TextInput
                value={pin}
                onChangeText={(value) =>
                  setPin(value.replace(/\D/g, "").slice(0, 6))
                }
                keyboardType="number-pad"
                secureTextEntry
                contextMenuHidden
                placeholder="4–6 chữ số"
                placeholderTextColor={colors.inkMuted}
                style={[
                  styles.input,
                  {
                    color: colors.ink,
                    borderColor: pinError ? colors.coral : colors.mist,
                  },
                ]}
              />
              {pinError ? (
                <Text style={[styles.error, { color: colors.coral }]}>
                  {pinError}
                </Text>
              ) : null}
              <Text
                style={[
                  styles.label,
                  { color: confirmError ? colors.coral : colors.ink },
                ]}
              >
                Nhập lại PIN
              </Text>
              <TextInput
                value={confirm}
                onChangeText={(value) =>
                  setConfirm(value.replace(/\D/g, "").slice(0, 6))
                }
                keyboardType="number-pad"
                secureTextEntry
                contextMenuHidden
                placeholder="Nhập lại PIN"
                placeholderTextColor={colors.inkMuted}
                style={[
                  styles.input,
                  {
                    color: colors.ink,
                    borderColor: confirmError ? colors.coral : colors.mist,
                  },
                ]}
              />
              {confirmError ? (
                <Text style={[styles.error, { color: colors.coral }]}>
                  {confirmError}
                </Text>
              ) : null}
              {biometricAvailable ? (
                <View style={styles.switchRow}>
                  <View style={styles.switchCopy}>
                    <Text style={[styles.switchTitle, { color: colors.ink }]}>
                      Dùng sinh trắc học
                    </Text>
                    <Text
                      style={[styles.switchBody, { color: colors.inkMuted }]}
                    >
                      Mở khóa nhanh bằng Face ID / vân tay
                    </Text>
                  </View>
                  <Switch
                    value={useBiometric}
                    onValueChange={setUseBiometric}
                    trackColor={{ false: colors.mist, true: colors.tideSoft }}
                    thumbColor={useBiometric ? colors.tide : colors.inkMuted}
                  />
                </View>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: busy || !canSave }}
                disabled={busy || !canSave}
                onPress={() => void save()}
                style={[
                  styles.primary,
                  {
                    backgroundColor: colors.tide,
                    opacity: busy || !canSave ? 0.5 : 1,
                  },
                ]}
              >
                <Text style={[styles.primaryText, { color: colors.white }]}>
                  {busy ? "Đang lưu…" : "Bật khóa ứng dụng"}
                </Text>
              </Pressable>
            </View>
          ) : (
            <Pressable
              disabled={busy}
              onPress={() => void remove()}
              style={[
                styles.danger,
                {
                  borderColor: colors.coralSoft,
                  backgroundColor: colors.surface,
                },
              ]}
            >
              <Ionicons
                name="lock-open-outline"
                size={19}
                color={colors.coral}
              />
              <Text style={[styles.dangerText, { color: colors.coral }]}>
                Tắt khóa ứng dụng
              </Text>
            </Pressable>
          )}
          <Text style={[styles.note, { color: colors.inkMuted }]}>
            Mực không gửi PIN lên máy chủ và không thể xem lại mã cũ. Nếu quên
            mã, hãy chọn “Quên mã?” trên màn khóa, xác thực lại tài khoản rồi
            tạo mã mới.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  safe: { flex: 1 },
  content: { padding: space.lg, paddingBottom: 42 },
  header: { flexDirection: "row", alignItems: "center", gap: space.md },
  headerCopy: { flex: 1 },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 22 },
  subtitle: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: 2,
  },
  hero: {
    marginTop: space.xl,
    padding: space.lg,
    borderRadius: radius.card,
    flexDirection: "row",
    alignItems: "center",
  },
  heroIcon: {
    width: 50,
    height: 50,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  heroCopy: { flex: 1, marginLeft: space.md },
  heroTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 },
  heroBody: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 15,
    marginTop: 3,
  },
  card: { marginTop: space.lg, padding: space.lg, borderRadius: radius.card },
  label: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 11,
    marginTop: space.sm,
    marginBottom: space.xs,
  },
  input: {
    height: 48,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: space.md,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 14,
    letterSpacing: 4,
  },
  error: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 15,
    marginTop: 4,
  },
  switchRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: space.lg,
  },
  switchCopy: { flex: 1 },
  switchTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  switchBody: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 9,
    marginTop: 2,
  },
  primary: {
    minHeight: 46,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginTop: space.lg,
  },
  primaryText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  danger: {
    minHeight: 50,
    borderRadius: radius.field,
    borderWidth: 1,
    marginTop: space.lg,
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: space.sm,
  },
  dangerText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  note: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 16,
    marginTop: space.lg,
    textAlign: "center",
  },
});
