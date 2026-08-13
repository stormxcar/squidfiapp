import { useState } from "react";
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useLock } from "@/data/lock-context";
import { useTheme } from "@/theme/theme-context";
import { radius, space } from "@/theme/tokens";
import { useToast } from "@/data/toast-context";

export function AppLockGate() {
  const { colors } = useTheme();
  const { locked, loading, biometricEnabled, unlockWithPin, unlockWithBiometrics } = useLock();
  const { showToast } = useToast();
  const [pin, setPin] = useState("");
  const [busy, setBusy] = useState(false);
  const visible = locked && !loading;
  const submitPin = async () => {
    setBusy(true);
    try {
      if (!(await unlockWithPin(pin))) {
        setPin("");
        showToast("PIN chưa đúng. Thử lại hoặc dùng sinh trắc học.", "error");
      }
    } finally { setBusy(false); }
  };
  const submitBiometric = async () => {
    setBusy(true);
    try { await unlockWithBiometrics(); } finally { setBusy(false); }
  };
  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={() => undefined}>
      <KeyboardAvoidingView style={[styles.overlay, { backgroundColor: colors.overlay }]} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={[styles.icon, { backgroundColor: colors.tideSoft }]}><Ionicons name="lock-closed-outline" size={25} color={colors.tide} /></View>
          <Text style={[styles.title, { color: colors.ink }]}>Mực đang bị khóa</Text>
          <Text style={[styles.body, { color: colors.inkMuted }]}>Nhập PIN để tiếp tục quản lý tài chính của bạn.</Text>
          <TextInput value={pin} onChangeText={(value) => setPin(value.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" secureTextEntry contextMenuHidden autoComplete="off" textContentType="none" maxLength={6} placeholder="PIN 4–6 số" placeholderTextColor={colors.inkMuted} style={[styles.input, { color: colors.ink, borderColor: colors.mist }]} autoFocus />
          <Pressable disabled={busy || pin.length < 4} onPress={() => void submitPin()} style={[styles.primary, { backgroundColor: colors.tide, opacity: busy || pin.length < 4 ? 0.5 : 1 }]}>
            {busy ? <ActivityIndicator size="small" color={colors.white} /> : <Text style={[styles.primaryText, { color: colors.white }]}>Mở khóa</Text>}
          </Pressable>
          {biometricEnabled ? <Pressable disabled={busy} onPress={() => void submitBiometric()} style={styles.biometric}><Ionicons name="finger-print-outline" size={20} color={colors.tide} /><Text style={[styles.biometricText, { color: colors.tide }]}>Dùng Face ID / vân tay</Text></Pressable> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "center", alignItems: "center", padding: space.xl },
  card: { width: "100%", maxWidth: 360, borderRadius: radius.card, padding: space.xl, alignItems: "center" },
  icon: { width: 56, height: 56, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginBottom: space.lg },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 19 },
  body: { fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 17, textAlign: "center", marginTop: space.xs, marginBottom: space.lg },
  input: { width: "100%", height: 50, borderWidth: 1, borderRadius: radius.field, paddingHorizontal: space.lg, textAlign: "center", letterSpacing: 6, fontSize: 18, fontFamily: "BeVietnamPro_600SemiBold" },
  primary: { width: "100%", minHeight: 46, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginTop: space.md },
  primaryText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  biometric: { flexDirection: "row", gap: space.sm, alignItems: "center", padding: space.md, marginTop: space.sm },
  biometricText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
});
