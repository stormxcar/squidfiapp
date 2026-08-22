import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useLock } from "@/data/lock-context";
import { useAuth } from "@/data/auth-context";
import { useTheme } from "@/theme/theme-context";
import { radius, space } from "@/theme/tokens";

type GateStep = "unlock" | "recover" | "reset";
const DIGITS = [
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
  "8",
  "9",
  "",
  "0",
  "backspace",
] as const;

export function AppLockGate() {
  const { colors } = useTheme();
  const {
    locked,
    loading,
    biometricEnabled,
    biometricAvailable,
    setupPin,
    disablePin,
    unlockWithPin,
    unlockWithBiometrics,
  } = useLock();
  const { session, signIn, signInWithGoogle, signOut } = useAuth();
  const [step, setStep] = useState<GateStep>("unlock");
  const [pin, setPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lockedUntil, setLockedUntil] = useState(0);
  const [now, setNow] = useState(Date.now());
  const submittingRef = useRef(false);
  const visible = locked && !loading;
  const lockedSeconds = Math.max(0, Math.ceil((lockedUntil - now) / 1000));
  const provider = String(session?.user.app_metadata?.provider ?? "");
  const providers = Array.isArray(session?.user.app_metadata?.providers)
    ? session.user.app_metadata.providers
    : [];
  const canUsePassword = Boolean(session?.user.email) && provider !== "google";
  const canUseGoogle = provider === "google" || providers.includes("google");

  useEffect(() => {
    if (!visible) {
      setStep("unlock");
      setPin("");
      setConfirmPin("");
      setPassword("");
      setError(null);
    }
  }, [visible]);
  useEffect(() => {
    if (!lockedSeconds) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [lockedSeconds]);

  const pinSlots = useMemo(
    () => Array.from({ length: 6 }, (_, index) => index < pin.length),
    [pin.length],
  );
  const goToUnlock = () => {
    setError(null);
    setPassword("");
    setPin("");
    setConfirmPin("");
    setStep("unlock");
  };

  const submitPin = async () => {
    if (submittingRef.current || pin.length < 4 || lockedSeconds > 0) return;
    submittingRef.current = true;
    setBusy(true);
    setError(null);
    try {
      const result = await unlockWithPin(pin);
      if (!result.success) {
        setPin("");
        if (result.lockedSeconds) {
          setLockedUntil(Date.now() + result.lockedSeconds * 1000);
          setNow(Date.now());
          setError(
            `Bạn đã nhập sai nhiều lần. Thử lại sau ${result.lockedSeconds} giây.`,
          );
        } else
          setError(
            `Mã chưa đúng. Bạn còn ${result.remainingAttempts} lần thử.`,
          );
      }
    } finally {
      submittingRef.current = false;
      setBusy(false);
    }
  };
  const pressDigit = (value: (typeof DIGITS)[number]) => {
    if (busy || lockedSeconds > 0 || value === "") return;
    setError(null);
    if (value === "backspace") setPin((current) => current.slice(0, -1));
    else
      setPin((current) =>
        current.length < 6 ? `${current}${value}` : current,
      );
  };
  const submitBiometric = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (!(await unlockWithBiometrics()))
        setError(
          "Chưa xác thực được Face ID / vân tay. Bạn có thể dùng mã bảo vệ.",
        );
    } catch {
      setError(
        "Thiết bị chưa thể mở sinh trắc học. Vui lòng thử lại hoặc dùng mã bảo vệ.",
      );
    } finally {
      setBusy(false);
    }
  };
  const verifyPassword = async () => {
    if (!session?.user.email || !password) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(session.user.email, password);
      setPassword("");
      setPin("");
      setStep("reset");
    } catch {
      setError("Mật khẩu chưa đúng hoặc phiên xác thực đã hết hạn.");
    } finally {
      setBusy(false);
    }
  };
  const verifyGoogle = async () => {
    setBusy(true);
    setError(null);
    try {
      if ((await signInWithGoogle()) === "success") {
        setPin("");
        setStep("reset");
      }
    } catch {
      setError(
        "Chưa xác thực được tài khoản Google. Hãy thử lại hoặc đăng xuất để đặt lại mã.",
      );
    } finally {
      setBusy(false);
    }
  };
  const saveNewPin = async () => {
    if (pin.length < 4 || pin !== confirmPin) return;
    setBusy(true);
    setError(null);
    try {
      await setupPin(pin, biometricEnabled && biometricAvailable);
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "Chưa thể lưu mã bảo vệ mới.",
      );
    } finally {
      setBusy(false);
    }
  };
  const exitToSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signOut();
      await disablePin();
    } catch {
      setError("Chưa thể đăng xuất. Vui lòng kiểm tra kết nối và thử lại.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="fade"
      statusBarTranslucent={false}
      onRequestClose={() => undefined}
    >
      <SafeAreaView
        style={[styles.safe, { backgroundColor: colors.paper }]}
        edges={["top", "bottom"]}
      >
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          {step === "unlock" ? (
            <View style={styles.unlockScreen}>
              <View style={styles.brandRow}>
                <View
                  style={[
                    styles.brandMark,
                    { backgroundColor: colors.tideSoft },
                  ]}
                >
                  <Ionicons
                    name="wallet-outline"
                    size={22}
                    color={colors.tide}
                  />
                </View>
                <Text style={[styles.brand, { color: colors.ink }]}>Mực</Text>
              </View>
              <View style={styles.unlockCopy}>
                <View
                  style={[
                    styles.lockIcon,
                    { backgroundColor: colors.tideSoft },
                  ]}
                >
                  <Ionicons name="lock-closed" size={28} color={colors.tide} />
                </View>
                <Text style={[styles.title, { color: colors.ink }]}>
                  Mở khóa ứng dụng
                </Text>
                <Text style={[styles.body, { color: colors.inkMuted }]}>
                  Nhập mã bảo vệ để tiếp tục xem dữ liệu tài chính.
                </Text>
                <View
                  accessibilityLabel={`${pin.length} trên 6 chữ số đã nhập`}
                  style={styles.pinSlots}
                >
                  {pinSlots.map((filled, index) => (
                    <View
                      key={index}
                      style={[
                        styles.pinSlot,
                        {
                          backgroundColor: filled ? colors.tide : "transparent",
                          borderColor: error
                            ? colors.coral
                            : filled
                              ? colors.tide
                              : colors.mist,
                        },
                      ]}
                    />
                  ))}
                </View>
                <View style={styles.messageArea}>
                  {error ? (
                    <Text style={[styles.error, { color: colors.coral }]}>
                      {error}
                    </Text>
                  ) : lockedSeconds ? (
                    <Text style={[styles.error, { color: colors.coral }]}>
                      Thử lại sau {lockedSeconds} giây.
                    </Text>
                  ) : null}
                </View>
              </View>
              <View style={styles.keypad}>
                {DIGITS.map((digit, index) => (
                  <Pressable
                    key={`${digit}-${index}`}
                    accessibilityRole={digit === "" ? undefined : "button"}
                    accessibilityLabel={
                      digit === "backspace"
                        ? "Xóa một chữ số"
                        : digit || undefined
                    }
                    disabled={digit === "" || busy || lockedSeconds > 0}
                    onPress={() => pressDigit(digit)}
                    style={({ pressed }) => [
                      styles.key,
                      digit !== "" && {
                        backgroundColor: colors.surface,
                        borderColor: colors.mist,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    {digit === "backspace" ? (
                      <Ionicons
                        name="backspace-outline"
                        size={24}
                        color={colors.ink}
                      />
                    ) : (
                      <Text style={[styles.keyText, { color: colors.ink }]}>
                        {digit}
                      </Text>
                    )}
                  </Pressable>
                ))}
              </View>
              <View style={styles.actions}>
                <Pressable
                  disabled={busy || pin.length < 4 || lockedSeconds > 0}
                  onPress={() => void submitPin()}
                  style={({ pressed }) => [
                    styles.primary,
                    {
                      backgroundColor: colors.tide,
                      opacity:
                        busy || pin.length < 4 || lockedSeconds > 0 ? 0.45 : 1,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  {busy ? (
                    <ActivityIndicator size="small" color={colors.white} />
                  ) : (
                    <Text style={[styles.primaryText, { color: colors.white }]}>
                      Mở khóa
                    </Text>
                  )}
                </Pressable>
                <View style={styles.secondaryActions}>
                  {biometricEnabled ? (
                    <Pressable
                      disabled={busy}
                      onPress={() => void submitBiometric()}
                      style={({ pressed }) => [
                        styles.textAction,
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="finger-print-outline"
                        size={19}
                        color={colors.tide}
                      />
                      <Text
                        style={[styles.textActionLabel, { color: colors.tide }]}
                      >
                        Sinh trắc học
                      </Text>
                    </Pressable>
                  ) : null}
                  <Pressable
                    disabled={busy}
                    onPress={() => {
                      setError(null);
                      setPin("");
                      setStep("recover");
                    }}
                    style={({ pressed }) => [
                      styles.textAction,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name="help-circle-outline"
                      size={18}
                      color={colors.inkMuted}
                    />
                    <Text
                      style={[
                        styles.textActionLabel,
                        { color: colors.inkMuted },
                      ]}
                    >
                      Quên mã?
                    </Text>
                  </Pressable>
                </View>
              </View>
            </View>
          ) : (
            <ScrollView
              contentContainerStyle={styles.recoveryContent}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Quay lại màn mở khóa"
                hitSlop={12}
                onPress={goToUnlock}
                style={styles.backButton}
              >
                <Ionicons name="arrow-back" size={23} color={colors.ink} />
              </Pressable>
              <View
                style={[
                  styles.recoveryIcon,
                  { backgroundColor: colors.tideSoft },
                ]}
              >
                <Ionicons
                  name={
                    step === "reset"
                      ? "key-outline"
                      : "shield-checkmark-outline"
                  }
                  size={28}
                  color={colors.tide}
                />
              </View>
              <Text style={[styles.recoveryTitle, { color: colors.ink }]}>
                {step === "reset"
                  ? "Tạo mã bảo vệ mới"
                  : "Xác minh bạn là chủ tài khoản"}
              </Text>
              <Text style={[styles.recoveryBody, { color: colors.inkMuted }]}>
                {step === "reset"
                  ? "Mã cũ không thể xem lại. Mã mới sẽ thay thế mã cũ trên thiết bị này."
                  : "Vì mã chỉ được lưu trên thiết bị, Mực cần xác thực tài khoản trước khi cho phép đặt lại."}
              </Text>
              {error ? (
                <View
                  style={[
                    styles.inlineAlert,
                    { backgroundColor: colors.coralSoft },
                  ]}
                >
                  <Ionicons
                    name="alert-circle-outline"
                    size={18}
                    color={colors.coral}
                  />
                  <Text
                    style={[styles.inlineAlertText, { color: colors.coral }]}
                  >
                    {error}
                  </Text>
                </View>
              ) : null}
              {step === "recover" ? (
                <View style={styles.form}>
                  {canUsePassword ? (
                    <>
                      <Text style={[styles.label, { color: colors.ink }]}>
                        Mật khẩu tài khoản
                      </Text>
                      <TextInput
                        value={password}
                        onChangeText={(value) => {
                          setPassword(value);
                          setError(null);
                        }}
                        editable={!busy}
                        autoCapitalize="none"
                        autoComplete="off"
                        textContentType="none"
                        secureTextEntry
                        contextMenuHidden
                        placeholder="Nhập mật khẩu đăng nhập"
                        placeholderTextColor={colors.inkMuted}
                        style={[
                          styles.input,
                          {
                            color: colors.ink,
                            borderColor: error ? colors.coral : colors.mist,
                            backgroundColor: colors.surface,
                          },
                        ]}
                        onSubmitEditing={() => void verifyPassword()}
                      />
                      <Pressable
                        disabled={busy || !password}
                        onPress={() => void verifyPassword()}
                        style={({ pressed }) => [
                          styles.primary,
                          styles.formAction,
                          {
                            backgroundColor: colors.tide,
                            opacity: busy || !password ? 0.45 : 1,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        {busy ? (
                          <ActivityIndicator
                            size="small"
                            color={colors.white}
                          />
                        ) : (
                          <Text
                            style={[
                              styles.primaryText,
                              { color: colors.white },
                            ]}
                          >
                            Xác minh và đặt lại mã
                          </Text>
                        )}
                      </Pressable>
                    </>
                  ) : null}
                  {canUseGoogle ? (
                    <Pressable
                      disabled={busy}
                      onPress={() => void verifyGoogle()}
                      style={({ pressed }) => [
                        styles.outlineButton,
                        {
                          borderColor: colors.mist,
                          backgroundColor: colors.surface,
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name="logo-google"
                        size={19}
                        color={colors.ink}
                      />
                      <Text style={[styles.outlineText, { color: colors.ink }]}>
                        Xác minh bằng Google
                      </Text>
                    </Pressable>
                  ) : null}
                  <View
                    style={[styles.divider, { backgroundColor: colors.mist }]}
                  />
                  <Text
                    style={[styles.fallbackText, { color: colors.inkMuted }]}
                  >
                    Không thể xác minh? Đăng xuất sẽ đưa bạn về màn đăng nhập.
                    Dữ liệu trên Supabase không bị xóa.
                  </Text>
                  <Pressable
                    disabled={busy}
                    onPress={() => void exitToSignIn()}
                    style={({ pressed }) => [
                      styles.signOutButton,
                      pressed && styles.pressed,
                    ]}
                  >
                    <Ionicons
                      name="log-out-outline"
                      size={18}
                      color={colors.coral}
                    />
                    <Text style={[styles.signOutText, { color: colors.coral }]}>
                      Đăng xuất khỏi thiết bị
                    </Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.form}>
                  <Text style={[styles.label, { color: colors.ink }]}>
                    Mã mới
                  </Text>
                  <TextInput
                    value={pin}
                    onChangeText={(value) => {
                      setPin(value.replace(/\D/g, "").slice(0, 6));
                      setError(null);
                    }}
                    keyboardType="number-pad"
                    secureTextEntry
                    contextMenuHidden
                    maxLength={6}
                    placeholder="4 đến 6 chữ số"
                    placeholderTextColor={colors.inkMuted}
                    style={[
                      styles.input,
                      {
                        color: colors.ink,
                        borderColor:
                          pin.length > 0 && pin.length < 4
                            ? colors.coral
                            : colors.mist,
                        backgroundColor: colors.surface,
                      },
                    ]}
                  />
                  {pin.length > 0 && pin.length < 4 ? (
                    <Text style={[styles.fieldError, { color: colors.coral }]}>
                      Mã cần có từ 4 đến 6 chữ số.
                    </Text>
                  ) : null}
                  <Text style={[styles.label, { color: colors.ink }]}>
                    Nhập lại mã mới
                  </Text>
                  <TextInput
                    value={confirmPin}
                    onChangeText={(value) => {
                      setConfirmPin(value.replace(/\D/g, "").slice(0, 6));
                      setError(null);
                    }}
                    keyboardType="number-pad"
                    secureTextEntry
                    contextMenuHidden
                    maxLength={6}
                    placeholder="Nhập lại mã mới"
                    placeholderTextColor={colors.inkMuted}
                    style={[
                      styles.input,
                      {
                        color: colors.ink,
                        borderColor:
                          confirmPin && confirmPin !== pin
                            ? colors.coral
                            : colors.mist,
                        backgroundColor: colors.surface,
                      },
                    ]}
                  />
                  {confirmPin && confirmPin !== pin ? (
                    <Text style={[styles.fieldError, { color: colors.coral }]}>
                      Hai mã chưa trùng khớp.
                    </Text>
                  ) : null}
                  <Pressable
                    disabled={busy || pin.length < 4 || pin !== confirmPin}
                    onPress={() => void saveNewPin()}
                    style={({ pressed }) => [
                      styles.primary,
                      styles.formAction,
                      {
                        backgroundColor: colors.tide,
                        opacity:
                          busy || pin.length < 4 || pin !== confirmPin
                            ? 0.45
                            : 1,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color={colors.white} />
                    ) : (
                      <Text
                        style={[styles.primaryText, { color: colors.white }]}
                      >
                        Lưu mã bảo vệ mới
                      </Text>
                    )}
                  </Pressable>
                </View>
              )}
            </ScrollView>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  flex: { flex: 1 },
  unlockScreen: {
    flex: 1,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.lg,
  },
  brandRow: { flexDirection: "row", alignItems: "center", gap: space.sm },
  brandMark: {
    width: 38,
    height: 38,
    borderRadius: radius.field,
    alignItems: "center",
    justifyContent: "center",
  },
  brand: { fontFamily: "BeVietnamPro_700Bold", fontSize: 18 },
  unlockCopy: {
    flex: 1,
    minHeight: 150,
    alignItems: "center",
    justifyContent: "center",
  },
  lockIcon: {
    width: 62,
    height: 62,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.lg,
  },
  title: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 22,
    textAlign: "center",
  },
  body: {
    maxWidth: 290,
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 12,
    lineHeight: 19,
    textAlign: "center",
    marginTop: space.sm,
  },
  pinSlots: {
    minHeight: 28,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 14,
    marginTop: space.xl,
  },
  pinSlot: { width: 14, height: 14, borderRadius: 7, borderWidth: 1.5 },
  messageArea: {
    minHeight: 42,
    justifyContent: "center",
    paddingTop: space.sm,
  },
  error: {
    maxWidth: 310,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 10,
    lineHeight: 16,
    textAlign: "center",
  },
  keypad: {
    width: "100%",
    maxWidth: 320,
    alignSelf: "center",
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    rowGap: space.sm,
  },
  key: {
    width: "30%",
    aspectRatio: 1.7,
    maxHeight: 56,
    borderWidth: 1,
    borderColor: "transparent",
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  keyText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 19 },
  actions: {
    width: "100%",
    maxWidth: 380,
    alignSelf: "center",
    marginTop: space.lg,
  },
  primary: {
    minHeight: 50,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: space.lg,
  },
  primaryText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  secondaryActions: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.lg,
    marginTop: space.sm,
  },
  textAction: {
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: space.sm,
  },
  textActionLabel: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 },
  recoveryContent: {
    flexGrow: 1,
    paddingHorizontal: space.xl,
    paddingTop: space.md,
    paddingBottom: space.xxl,
  },
  backButton: {
    width: 44,
    height: 44,
    justifyContent: "center",
    marginBottom: space.xl,
  },
  recoveryIcon: {
    width: 58,
    height: 58,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: space.lg,
  },
  recoveryTitle: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 22,
    lineHeight: 30,
  },
  recoveryBody: {
    maxWidth: 390,
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 12,
    lineHeight: 19,
    marginTop: space.sm,
  },
  inlineAlert: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    borderRadius: radius.field,
    padding: space.md,
    marginTop: space.lg,
  },
  inlineAlertText: {
    flex: 1,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 10,
    lineHeight: 16,
  },
  form: { width: "100%", maxWidth: 440, marginTop: space.xl },
  label: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 11,
    marginBottom: space.sm,
    marginTop: space.md,
  },
  input: {
    width: "100%",
    minHeight: 52,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: space.lg,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 13,
  },
  fieldError: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 15,
    marginTop: 5,
  },
  formAction: { marginTop: space.lg },
  outlineButton: {
    minHeight: 50,
    borderRadius: radius.pill,
    borderWidth: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    marginTop: space.md,
  },
  outlineText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  divider: { height: StyleSheet.hairlineWidth, marginVertical: space.xl },
  fallbackText: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 16,
  },
  signOutButton: {
    minHeight: 46,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    marginTop: space.md,
  },
  signOutText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
});
