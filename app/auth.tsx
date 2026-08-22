import { useEffect, useMemo, useRef, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  KeyboardAvoidingView,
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
import { router } from "expo-router";
import { useAuth } from "@/data/auth-context";
import { useBlocking } from "@/data/blocking-context";
import { useToast } from "@/data/toast-context";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { OtpCodeInput } from "@/components/otp-code-input";
import { toVietnameseErrorMessage } from "@/lib/user-facing-error";

type Mode = "login" | "register";
type AuthField = "name" | "email" | "password" | "confirm";

export default function AuthScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    signIn,
    signInWithGoogle,
    signUp,
    resetPassword,
    verifyEmailOtp,
    verifyPasswordResetOtp,
    resendSignupOtp,
  } =
    useAuth();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [verificationEmail, setVerificationEmail] = useState<string | null>(
    null,
  );
  const [otp, setOtp] = useState("");
  const [verificationOtpError, setVerificationOtpError] = useState<string | null>(null);
  const [resetOtp, setResetOtp] = useState("");
  const [resetOtpError, setResetOtpError] = useState<string | null>(null);
  const [rememberLogin, setRememberLogin] = useState(true);
  const [forgotSent, setForgotSent] = useState(false);
  const mainScrollRef = useRef<ScrollView>(null);
  const verifyScrollRef = useRef<ScrollView>(null);
  const fieldOffsets = useRef<Partial<Record<AuthField, number>>>({});
  const nameRef = useRef<TextInput>(null);
  const emailRef = useRef<TextInput>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);

  useEffect(() => {
    void AsyncStorage.getItem("muc.auth.remember")
      .then((value) => {
        if (value === "false") setRememberLogin(false);
      })
      .catch(() => undefined);
  }, []);

  const changeMode = (next: Mode) => {
    setMode(next);
    setErrors({});
  };

  const validEmail = /^\S+@\S+\.\S+$/.test(email.trim());
  const validPassword = password.length >= 6;
  const validRegistration = name.trim().length >= 2 && confirm === password;
  const canSubmit =
    validEmail && validPassword && (mode === "login" || validRegistration);
  const updateField = (
    key: AuthField,
    value: string,
  ) => {
    if (key === "name") setName(value);
    if (key === "email") setEmail(value);
    if (key === "password") setPassword(value);
    if (key === "confirm") setConfirm(value);
    setErrors((current) => {
      const next = { ...current };
      if (key === "name")
        next.name =
          value.trim().length && value.trim().length < 2
            ? "Biệt danh cần có ít nhất 2 ký tự"
            : "";
      if (key === "email")
        next.email =
          value.trim() && !/^\S+@\S+\.\S+$/.test(value.trim())
            ? "Email chưa đúng định dạng"
            : "";
      if (key === "password") {
        next.password =
          value.length && value.length < 6
            ? "Mật khẩu cần có ít nhất 6 ký tự"
            : "";
        if (confirm)
          next.confirm =
            confirm !== value ? "Hai mật khẩu chưa trùng nhau" : "";
      }
      if (key === "confirm")
        next.confirm =
          value && value !== password ? "Hai mật khẩu chưa trùng nhau" : "";
      return next;
    });
  };

  const focusField = (field: AuthField) => {
    const ref =
      field === "name"
        ? nameRef
        : field === "email"
          ? emailRef
          : field === "password"
            ? passwordRef
            : confirmRef;
    requestAnimationFrame(() => {
      ref.current?.focus();
      const offset = fieldOffsets.current[field] ?? 0;
      mainScrollRef.current?.scrollTo({
        y: Math.max(0, offset - 118),
        animated: true,
      });
    });
  };

  const scrollToAuthField = (field: AuthField) => {
    requestAnimationFrame(() => {
      const offset = fieldOffsets.current[field] ?? 0;
      mainScrollRef.current?.scrollTo({
        y: Math.max(0, offset - 118),
        animated: true,
      });
    });
  };

  const firstInvalidField = (nextErrors: Record<string, string>) => {
    const fields: AuthField[] =
      mode === "register"
        ? ["name", "email", "password", "confirm"]
        : ["email", "password"];
    return fields.find((field) => Boolean(nextErrors[field])) ?? null;
  };

  const handleFieldSubmit = (field: AuthField) => {
    const fields: AuthField[] =
      mode === "register"
        ? ["name", "email", "password", "confirm"]
        : ["email", "password"];
    const next = fields[fields.indexOf(field) + 1];
    if (next) {
      focusField(next);
      return;
    }
    void submit();
  };

  const submit = async () => {
    const nextErrors: Record<string, string> = {};
    if (!/^\S+@\S+\.\S+$/.test(email.trim()))
      nextErrors.email = "Nhập đúng định dạng email, ví dụ ban@email.com";
    if (password.length < 6)
      nextErrors.password = "Mật khẩu cần có ít nhất 6 ký tự";
    if (mode === "register" && name.trim().length < 2)
      nextErrors.name = "Biệt danh cần có ít nhất 2 ký tự";
    if (mode === "register" && password !== confirm)
      nextErrors.confirm = "Hai mật khẩu chưa trùng nhau";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      const firstInvalid = firstInvalidField(nextErrors);
      if (firstInvalid) focusField(firstInvalid);
      return;
    }
    try {
      if (mode === "login") {
        await AsyncStorage.setItem(
          "muc.auth.remember",
          rememberLogin ? "true" : "false",
        );
        await runBlocking(() => signIn(email, password), "Đang đăng nhập");
        router.replace("/(tabs)");
      } else {
        const result = await runBlocking(
          () => signUp(name, email, password),
          "Đang tạo tài khoản",
        );
        if (result.needsVerification) {
          setVerificationEmail(result.email);
          setOtp("");
          setVerificationOtpError(null);
        } else router.replace("/(tabs)");
      }
    } catch (error) {
      const message = toVietnameseErrorMessage(error, "Vui lòng thử lại sau.");
      showToast(
        mode === "login"
          ? `Đăng nhập thất bại: ${message}`
          : `Đăng ký thất bại: ${message}`,
        "error",
      );
    }
  };

  const continueWithGoogle = async () => {
    try {
      await AsyncStorage.setItem(
        "muc.auth.remember",
        rememberLogin ? "true" : "false",
      );
      const result = await runBlocking(
        signInWithGoogle,
        "Đang kết nối Google",
      );
      if (result === "success") router.replace("/(tabs)");
    } catch (error) {
      const raw = error instanceof Error ? error.message : "";
      const message = /provider.*not enabled|unsupported provider/i.test(raw)
        ? "Google chưa được bật trong Supabase Auth. Hãy cấu hình Client ID và Client Secret trước."
        : toVietnameseErrorMessage(error, "Vui lòng thử lại sau.");
      showToast(`Chưa thể đăng nhập Google: ${message}`, "error");
    }
  };

  const verify = async (code = otp) => {
    if (!verificationEmail || !/^\d{6}$/.test(code)) {
      setVerificationOtpError("Nhập đủ 6 chữ số trong email.");
      return;
    }
    try {
      await runBlocking(
        () => verifyEmailOtp(verificationEmail, code),
        "Đang xác thực email",
      );
      showToast("Email đã được xác thực.", "success");
      router.replace("/(tabs)");
    } catch (error) {
      setVerificationOtpError("Mã không đúng hoặc đã hết hạn. Hãy gửi mã mới.");
      showToast(
        toVietnameseErrorMessage(error, "Mã xác thực không hợp lệ."),
        "error",
      );
    }
  };
  const resend = async () => {
    if (!verificationEmail) return;
    try {
      await runBlocking(
        () => resendSignupOtp(verificationEmail),
        "Đang gửi lại mã",
      );
      setOtp("");
      setVerificationOtpError(null);
      showToast("Đã gửi mã mới, hãy kiểm tra hộp thư.", "success");
    } catch (error) {
      showToast(
        toVietnameseErrorMessage(error, "Chưa thể gửi lại mã."),
        "error",
      );
    }
  };

  const forgot = async () => {
    if (!/^\S+@\S+\.\S+$/.test(email.trim())) {
      showToast("Nhập email để nhận hướng dẫn đặt lại mật khẩu.", "error");
      return;
    }
    try {
      await runBlocking(() => resetPassword(email), "Đang gửi hướng dẫn");
      setResetOtp("");
      setResetOtpError(null);
      setForgotSent(true);
      showToast("Đã gửi mã 6 số đặt lại mật khẩu.", "success");
    } catch (error) {
      showToast(
        toVietnameseErrorMessage(error, "Chưa thể gửi hướng dẫn."),
        "error",
      );
    }
  };

  const verifyReset = async (code = resetOtp) => {
    const resetEmail = email.trim();
    if (!/^\d{6}$/.test(code)) {
      setResetOtpError("Nhập đủ 6 chữ số trong email.");
      return;
    }
    try {
      await runBlocking(
        () => verifyPasswordResetOtp(resetEmail, code),
        "Đang xác thực mã",
      );
      setResetOtpError(null);
      router.replace("/reset-password");
    } catch (error) {
      setResetOtpError("Mã không đúng hoặc đã hết hạn. Hãy gửi mã mới.");
      showToast(
        toVietnameseErrorMessage(error, "Mã xác thực không hợp lệ."),
        "error",
      );
    }
  };

  if (forgotSent)
    return (
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
        >
          <ScrollView
            contentContainerStyle={styles.verifyContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quay lại đăng nhập"
              onPress={() => setForgotSent(false)}
              style={styles.backButton}
            >
              <Ionicons name="arrow-back" size={22} color={colors.ink} />
            </Pressable>
            <View
              style={[styles.brandMark, { backgroundColor: colors.tideSoft }]}
            >
              <Ionicons
                name="mail-open-outline"
                size={28}
                color={colors.tide}
              />
            </View>
            <Text style={styles.title}>Kiểm tra email</Text>
            <Text style={styles.subtitle}>
              Mã 6 số đã được gửi đến {email.trim()}.
            </Text>
            <OtpCodeInput
              value={resetOtp}
              onChangeText={(value) => {
                setResetOtp(value);
                if (resetOtpError) setResetOtpError(null);
              }}
              onComplete={(code) => void verifyReset(code)}
              error={resetOtpError}
              autoFocus
            />
            <Pressable
              disabled={!/^\d{6}$/.test(resetOtp)}
              onPress={() => void verifyReset()}
              style={({ pressed }) => [
                styles.primary,
                {
                  marginTop: space.lg,
                  backgroundColor: /^\d{6}$/.test(resetOtp)
                    ? colors.tide
                    : colors.mist,
                },
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.primaryText,
                  {
                    color: /^\d{6}$/.test(resetOtp)
                      ? colors.white
                      : colors.inkMuted,
                  },
                ]}
              >
                Xác thực mã
              </Text>
              <Ionicons
                name="arrow-forward"
                size={19}
                color={/^\d{6}$/.test(resetOtp) ? colors.white : colors.inkMuted}
              />
            </Pressable>
            <Pressable onPress={() => void forgot()} style={styles.forgot}>
              <Text style={styles.link}>Gửi lại mã</Text>
            </Pressable>
            <Pressable
              onPress={() => setForgotSent(false)}
              style={styles.secondary}
            >
              <Text style={styles.secondaryText}>Đổi email</Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );

  if (verificationEmail)
    return (
      <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
        <KeyboardAvoidingView
          style={styles.flex}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
        >
          <ScrollView
            ref={verifyScrollRef}
            contentContainerStyle={styles.verifyContent}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
          >
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Quay lại biểu mẫu đăng ký"
              onPress={() => setVerificationEmail(null)}
              style={styles.backButton}
            >
              <Ionicons name="arrow-back" size={22} color={colors.ink} />
            </Pressable>
            <View style={styles.brandMark}>
              <Ionicons
                name="mail-open-outline"
                size={27}
                color={colors.white}
              />
            </View>
            <Text style={styles.brand}>Xác thực email</Text>
            <Text style={styles.title}>Nhập mã 6 số</Text>
            <Text style={styles.subtitle}>
              Mã xác thực đã được gửi đến {verificationEmail}.
            </Text>
            <OtpCodeInput
              value={otp}
              onChangeText={(value) => {
                setOtp(value);
                if (verificationOtpError) setVerificationOtpError(null);
              }}
              onComplete={(code) => void verify(code)}
              error={verificationOtpError}
              autoFocus
            />
            <Pressable
              disabled={!/^\d{6}$/.test(otp)}
              onPress={() => void verify()}
              style={[
                styles.primary,
                {
                  backgroundColor: /^\d{6}$/.test(otp)
                    ? colors.tide
                    : colors.mist,
                },
              ]}
            >
              <Text
                style={[
                  styles.primaryText,
                  {
                    color: /^\d{6}$/.test(otp) ? colors.white : colors.inkMuted,
                  },
                ]}
              >
                Xác nhận email
              </Text>
              <Ionicons
                name="checkmark"
                size={19}
                color={/^\d{6}$/.test(otp) ? colors.white : colors.inkMuted}
              />
            </Pressable>
            <Pressable onPress={() => void resend()} style={styles.forgot}>
              <Text style={styles.link}>Gửi lại mã</Text>
            </Pressable>
            <Pressable
              onPress={() => setVerificationEmail(null)}
              style={styles.backLink}
            >
              <Text style={[styles.link, { color: colors.inkMuted }]}>
                Đổi email đăng ký
              </Text>
            </Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
      >
        <ScrollView
          ref={mainScrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brandMark}>
            <Ionicons name="wallet" size={27} color={colors.white} />
          </View>
          <Text style={styles.brand}>Mực</Text>
          <Text style={styles.title}>
            {mode === "login" ? "Chào bạn quay lại" : "Bắt đầu quản lý tiền"}
          </Text>
          <Text style={styles.subtitle}>
            {mode === "login"
              ? "Đăng nhập để đồng bộ dữ liệu tài chính an toàn."
              : "Dữ liệu của bạn được tách riêng bằng chính sách bảo mật Supabase."}
          </Text>

          <View style={styles.modeTabs} accessibilityRole="tablist">
            {(["login", "register"] as const).map((item) => {
              const active = mode === item;
              return (
                <Pressable
                  key={item}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: active }}
                  onPress={() => changeMode(item)}
                  style={[styles.modeTab, active && styles.modeTabActive]}
                >
                  <Text
                    style={[styles.modeText, active && styles.modeTextActive]}
                  >
                    {item === "login" ? "Đăng nhập" : "Đăng ký"}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Tiếp tục với Google"
            onPress={() => void continueWithGoogle()}
            style={({ pressed }) => [styles.googleButton, pressed && styles.pressed]}
          >
            <Ionicons name="logo-google" size={20} color={colors.ink} />
            <Text style={styles.googleText}>Tiếp tục với Google</Text>
          </Pressable>
          <View style={styles.dividerRow} accessibilityElementsHidden>
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>hoặc dùng email</Text>
            <View style={styles.dividerLine} />
          </View>

          <View style={styles.form}>
            {mode === "register" ? (
              <Field
                icon="person-outline"
                label="Biệt danh"
                value={name}
                onChangeText={(value: string) => updateField("name", value)}
                inputRef={nameRef}
                onFocus={() => scrollToAuthField("name")}
                onLayout={(event: { nativeEvent: { layout: { y: number } } }) => {
                  fieldOffsets.current.name = event.nativeEvent.layout.y;
                }}
                colors={colors}
                error={errors.name}
                placeholder="Tên mọi người sẽ nhìn thấy"
                textContentType="name"
                returnKeyType="next"
                blurOnSubmit={false}
                onSubmitEditing={() => handleFieldSubmit("name")}
              />
            ) : null}
            <Field
              icon="mail-outline"
              label="Email"
              value={email}
              onChangeText={(value: string) => updateField("email", value)}
              inputRef={emailRef}
              onFocus={() => scrollToAuthField("email")}
              onLayout={(event: { nativeEvent: { layout: { y: number } } }) => {
                fieldOffsets.current.email = event.nativeEvent.layout.y;
              }}
              colors={colors}
              error={errors.email}
              placeholder="ban@email.com"
              keyboardType="email-address"
              autoCapitalize="none"
              autoComplete="email"
              textContentType="emailAddress"
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => handleFieldSubmit("email")}
            />
            <Field
              icon="lock-closed-outline"
              label="Mật khẩu"
              value={password}
              onChangeText={(value: string) => updateField("password", value)}
              inputRef={passwordRef}
              onFocus={() => scrollToAuthField("password")}
              onLayout={(event: { nativeEvent: { layout: { y: number } } }) => {
                fieldOffsets.current.password = event.nativeEvent.layout.y;
              }}
              colors={colors}
              error={errors.password}
              placeholder="Tối thiểu 6 ký tự"
              secureTextEntry={!passwordVisible}
              contextMenuHidden
              blockPaste
              helper="Không thể dán mật khẩu. Hãy nhập thủ công để bảo vệ tài khoản."
              onPasteBlocked={() => showToast("Vì bảo mật, bạn cần nhập mật khẩu thủ công.", "info")}
              autoComplete="off"
              textContentType="none"
              returnKeyType={mode === "register" ? "next" : "done"}
              blurOnSubmit={mode === "register" ? false : undefined}
              onSubmitEditing={() => handleFieldSubmit("password")}
              right={
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    passwordVisible ? "Ẩn mật khẩu" : "Hiện mật khẩu"
                  }
                  onPress={() => setPasswordVisible((value) => !value)}
                >
                  <Ionicons
                    name={passwordVisible ? "eye-off-outline" : "eye-outline"}
                    size={20}
                    color={colors.inkMuted}
                  />
                </Pressable>
              }
            />
            {mode === "register" ? (
              <Field
                icon="shield-checkmark-outline"
                label="Nhập lại mật khẩu"
                value={confirm}
                onChangeText={(value: string) => updateField("confirm", value)}
                inputRef={confirmRef}
                onFocus={() => scrollToAuthField("confirm")}
                onLayout={(event: { nativeEvent: { layout: { y: number } } }) => {
                  fieldOffsets.current.confirm = event.nativeEvent.layout.y;
                }}
                colors={colors}
                error={errors.confirm}
                placeholder="Nhập lại mật khẩu"
                secureTextEntry={!passwordVisible}
                contextMenuHidden
                blockPaste
                helper="Không thể dán mật khẩu. Hãy nhập thủ công để bảo vệ tài khoản."
                onPasteBlocked={() => showToast("Vì bảo mật, bạn cần nhập mật khẩu thủ công.", "info")}
                autoComplete="off"
                textContentType="none"
                returnKeyType="done"
                onSubmitEditing={() => handleFieldSubmit("confirm")}
              />
            ) : null}
          </View>

          {mode === "login" ? (
            <View style={styles.loginActions}>
              <Pressable
                accessibilityRole="checkbox"
                accessibilityState={{ checked: rememberLogin }}
                onPress={() => setRememberLogin((value) => !value)}
                style={styles.rememberRow}
              >
                <Ionicons
                  name={rememberLogin ? "checkbox" : "square-outline"}
                  size={20}
                  color={rememberLogin ? colors.tide : colors.inkMuted}
                />
                <Text style={[styles.rememberText, { color: colors.inkMuted }]}>
                  Ghi nhớ đăng nhập
                </Text>
              </Pressable>
              <Pressable onPress={() => void forgot()} style={styles.forgot}>
                <Text style={styles.link}>Quên mật khẩu?</Text>
              </Pressable>
            </View>
          ) : null}
          <Pressable
            disabled={!canSubmit}
            accessibilityRole="button"
            onPress={() => void submit()}
            style={({ pressed }) => [
              styles.primary,
              { backgroundColor: canSubmit ? colors.tide : colors.mist },
              !canSubmit && styles.disabled,
              pressed && styles.pressed,
            ]}
          >
            <Text
              style={[
                styles.primaryText,
                { color: canSubmit ? colors.white : colors.inkMuted },
              ]}
            >
              {mode === "login" ? "Đăng nhập" : "Tạo tài khoản"}
            </Text>
            <Ionicons
              name="arrow-forward"
              size={19}
              color={canSubmit ? colors.white : colors.inkMuted}
            />
          </Pressable>
          <Text style={styles.securityNote}>
            Dữ liệu tài chính được bảo vệ theo tài khoản của bạn.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ icon, label, right, colors, error, helper, blockPaste, onPasteBlocked, inputRef, onLayout, value, onChangeText, ...props }: any) {
  return (
    <View onLayout={onLayout}>
      <View
        style={[
          fieldStyles.wrap,
          {
            borderColor: error ? colors.coral : colors.mist,
            backgroundColor: colors.paper,
          },
        ]}
      >
        <Ionicons
          name={icon}
          size={19}
          color={error ? colors.coral : colors.tide}
        />
        <View style={fieldStyles.body}>
          <Text
            style={[
              fieldStyles.label,
              { color: error ? colors.coral : colors.inkMuted },
            ]}
          >
            {label}
          </Text>
          <TextInput
            {...props}
            ref={inputRef}
            value={value}
            onChangeText={(nextValue: string) => {
              if (blockPaste && nextValue.length > String(value ?? "").length + 1) {
                onPasteBlocked?.();
                return;
              }
              onChangeText?.(nextValue);
            }}
            placeholderTextColor={colors.inkMuted}
            style={[fieldStyles.input, { color: colors.ink }]}
          />
        </View>
        {right}
      </View>
      {error ? (
        <Text style={[fieldStyles.error, { color: colors.coral }]}>
          {error}
        </Text>
      ) : null}
      {helper ? <Text style={[fieldStyles.helper, { color: colors.inkMuted }]}>{helper}</Text> : null}
    </View>
  );
}

const fieldStyles = StyleSheet.create({
  wrap: {
    width: "100%",
    minHeight: 64,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: space.md,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    gap: space.md,
  },
  body: { flex: 1, minWidth: 0 },
  label: { fontFamily: "BeVietnamPro_500Medium", fontSize: 9 },
  input: {
    minWidth: 0,
    paddingVertical: 3,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 13,
  },
  error: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 9,
    lineHeight: 14,
    marginTop: 4,
    marginLeft: 4,
  },
  helper: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 9,
    lineHeight: 14,
    marginTop: 4,
    marginLeft: 4,
  },
});
const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, width: "100%", backgroundColor: colors.paper },
    flex: { flex: 1, minWidth: 0 },
    content: {
      width: "100%",
      flexGrow: 1,
      padding: space.xl,
      paddingTop: 44,
      paddingBottom: 180,
    },
    verifyContent: {
      width: "100%",
      flexGrow: 1,
      padding: space.xl,
      paddingTop: 80,
      paddingBottom: 180,
    },
    backButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: space.md,
    },
    brandMark: {
      width: 56,
      height: 56,
      borderRadius: 28,
      backgroundColor: colors.tide,
      alignItems: "center",
      justifyContent: "center",
    },
    brand: {
      marginTop: space.md,
      color: colors.tide,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 16,
    },
    title: {
      marginTop: space.sm,
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 28,
      letterSpacing: -0.8,
    },
    subtitle: {
      marginTop: space.sm,
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 13,
      lineHeight: 21,
    },
    modeTabs: {
      flexDirection: "row",
      backgroundColor: colors.mist,
      padding: 4,
      borderRadius: radius.pill,
      marginTop: space.xl,
    },
    modeTab: {
      flex: 1,
      minHeight: 42,
      borderRadius: radius.pill,
      alignItems: "center",
      justifyContent: "center",
    },
    modeTabActive: { backgroundColor: colors.surface },
    modeText: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 12,
    },
    modeTextActive: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_600SemiBold",
    },
    form: {
      width: "100%",
      marginTop: 0,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: space.md,
      gap: space.sm,
    },
    googleButton: {
      width: "100%",
      minHeight: 52,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.mist,
      backgroundColor: colors.surface,
      marginTop: space.lg,
      paddingHorizontal: space.lg,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: space.sm,
    },
    googleText: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 13,
    },
    dividerRow: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      marginVertical: space.md,
    },
    dividerLine: { flex: 1, height: 1, backgroundColor: colors.mist },
    dividerText: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
    },
    loginActions: {
      width: "100%",
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: space.xs,
    },
    rememberRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.xs,
      paddingVertical: space.md,
      minWidth: 0,
    },
    rememberText: {
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      flexShrink: 1,
    },
    forgot: { alignSelf: "flex-end", paddingVertical: space.md },
    link: { color: colors.tide, fontFamily: "BeVietnamPro_600SemiBold" },
    forgotState: { flex: 1, padding: space.xl, paddingTop: 92 },
    forgotHint: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 11,
      lineHeight: 17,
      marginTop: space.lg,
    },
    secondary: {
      minHeight: 48,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.mist,
      alignItems: "center",
      justifyContent: "center",
      marginTop: space.xl,
    },
    secondaryText: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 13,
    },
    primary: {
      width: "100%",
      minHeight: 52,
      borderRadius: radius.pill,
      backgroundColor: colors.tide,
      alignItems: "center",
      justifyContent: "center",
      flexDirection: "row",
      gap: space.sm,
    },
    primaryText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 14,
    },
    disabled: { opacity: 0.72 },
    securityNote: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      lineHeight: 16,
      textAlign: "center",
      marginTop: space.lg,
    },
    otpInput: {
      minHeight: 64,
      borderWidth: 1.5,
      borderRadius: radius.field,
      marginTop: space.xl,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 28,
      letterSpacing: 9,
      textAlign: "center",
    },
    backLink: { alignItems: "center", padding: space.md },
    pressed: { opacity: 0.76, transform: [{ scale: 0.985 }] },
  });
