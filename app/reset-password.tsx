import { useRef, useState, type RefObject } from "react";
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
import { router } from "expo-router";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useAuth } from "@/data/auth-context";
import { useBlocking } from "@/data/blocking-context";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useDialog } from "@/data/dialog-context";
import { useToast } from "@/data/toast-context";

export default function ResetPasswordScreen() {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const { updatePassword } = useAuth();
  const { runBlocking } = useBlocking();
  const { showDialog } = useDialog();
  const { showToast } = useToast();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const scrollRef = useRef<ScrollView>(null);
  const passwordRef = useRef<TextInput>(null);
  const confirmRef = useRef<TextInput>(null);
  const fieldOffsets = useRef({ password: 0, confirm: 0 });

  const focusField = (field: "password" | "confirm") => {
    const ref = field === "password" ? passwordRef : confirmRef;
    requestAnimationFrame(() => {
      ref.current?.focus();
      scrollRef.current?.scrollTo({
        y: Math.max(0, fieldOffsets.current[field] - 118),
        animated: true,
      });
    });
  };

  const scrollToField = (field: "password" | "confirm") => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollTo({
        y: Math.max(0, fieldOffsets.current[field] - 118),
        animated: true,
      });
    });
  };

  const submit = async () => {
    if (password.length < 6) {
      focusField("password");
      return;
    }
    if (password !== confirm) {
      focusField("confirm");
      showDialog({
        title: "Mật khẩu chưa hợp lệ",
        message: "Mật khẩu mới cần ít nhất 6 ký tự và phải trùng nhau.",
        tone: "warning",
        icon: "lock-closed-outline",
      });
      return;
    }
    try {
      await runBlocking(
        () => updatePassword(password),
        "Đang cập nhật mật khẩu",
      );
      showDialog({
        title: "Đã đổi mật khẩu",
        message: "Bạn có thể đăng nhập bằng mật khẩu mới.",
        tone: "success",
        icon: "checkmark-circle-outline",
        actions: [
          {
            label: "Đăng nhập",
            variant: "primary",
            onPress: () => router.replace("/auth"),
          },
        ],
      });
    } catch (error) {
      showDialog({
        title: "Chưa thể cập nhật",
        message:
          error instanceof Error
            ? error.message
            : "Liên kết có thể đã hết hạn.",
        tone: "danger",
        icon: "alert-circle-outline",
      });
    }
  };
  const canSubmit = password.length >= 6 && password === confirm;
  const passwordError =
    password.length > 0 && password.length < 6
      ? "Mật khẩu cần ít nhất 6 ký tự"
      : null;
  const confirmError =
    confirm.length > 0 && confirm !== password
      ? "Hai mật khẩu chưa trùng nhau"
      : null;
  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại đăng nhập"
          onPress={() => router.replace("/auth")}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
      </View>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={Platform.OS === "ios" ? 12 : 0}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.icon}>
            <Ionicons name="key-outline" size={28} color={colors.tide} />
          </View>
          <Text style={styles.title}>Đặt mật khẩu mới</Text>
          <Text style={styles.subtitle}>
            Chọn mật khẩu mới để bảo vệ dữ liệu chi tiêu của bạn.
          </Text>
          <View style={styles.card}>
            <Field
              label="Mật khẩu mới"
              value={password}
              onChangeText={setPassword}
              inputRef={passwordRef}
              onFocus={() => scrollToField("password")}
              onLayout={(event: { nativeEvent: { layout: { y: number } } }) => {
                fieldOffsets.current.password = event.nativeEvent.layout.y;
              }}
              secureTextEntry={!visible}
              error={passwordError}
              helper="Không thể dán mật khẩu. Hãy nhập thủ công để bảo vệ tài khoản."
              blockPaste
              onPasteBlocked={() => showToast("Vì bảo mật, bạn cần nhập mật khẩu thủ công.", "info")}
              colors={colors}
              returnKeyType="next"
              blurOnSubmit={false}
              onSubmitEditing={() => focusField("confirm")}
            />
            <Field
              label="Nhập lại mật khẩu"
              value={confirm}
              onChangeText={setConfirm}
              inputRef={confirmRef}
              onFocus={() => scrollToField("confirm")}
              onLayout={(event: { nativeEvent: { layout: { y: number } } }) => {
                fieldOffsets.current.confirm = event.nativeEvent.layout.y;
              }}
              secureTextEntry={!visible}
              error={confirmError}
              helper="Không thể dán mật khẩu. Hãy nhập thủ công để bảo vệ tài khoản."
              blockPaste
              onPasteBlocked={() => showToast("Vì bảo mật, bạn cần nhập mật khẩu thủ công.", "info")}
              colors={colors}
              returnKeyType="done"
              onSubmitEditing={() => void submit()}
            />
          </View>
          <Pressable
            onPress={() => setVisible((value) => !value)}
            style={styles.toggle}
          >
            <Ionicons
              name={visible ? "eye-off-outline" : "eye-outline"}
              size={18}
              color={colors.tide}
            />
            <Text style={styles.toggleText}>
              {visible ? "Ẩn mật khẩu" : "Hiện mật khẩu"}
            </Text>
          </Pressable>
          <Pressable
            disabled={!canSubmit}
            onPress={() => void submit()}
            style={[
              styles.button,
              !canSubmit && { backgroundColor: colors.mist },
            ]}
          >
            <Text
              style={[
                styles.buttonText,
                !canSubmit && { color: colors.inkMuted },
              ]}
            >
              Lưu mật khẩu mới
            </Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
function Field({
  label,
  value,
  onChangeText,
  secureTextEntry,
  error,
  colors,
  inputRef,
  onFocus,
  onLayout,
  returnKeyType,
  blurOnSubmit,
  onSubmitEditing,
  helper,
  blockPaste,
  onPasteBlocked,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  secureTextEntry: boolean;
  error: string | null;
  colors: AppColors;
  inputRef: RefObject<TextInput | null>;
  onFocus: () => void;
  onLayout: (event: { nativeEvent: { layout: { y: number } } }) => void;
  returnKeyType: "next" | "done";
  blurOnSubmit?: boolean;
  onSubmitEditing: () => void;
  helper?: string;
  blockPaste?: boolean;
  onPasteBlocked?: () => void;
}) {
  return (
    <View style={stylesField.wrap} onLayout={onLayout}>
      <Text
        style={[
          stylesField.label,
          { color: error ? colors.coral : colors.inkMuted },
        ]}
      >
        {label}
      </Text>
      <TextInput
        ref={inputRef}
        value={value}
        onChangeText={(nextValue) => {
          if (blockPaste && nextValue.length > value.length + 1) {
            onPasteBlocked?.();
            return;
          }
          onChangeText(nextValue);
        }}
        onFocus={onFocus}
        returnKeyType={returnKeyType}
        blurOnSubmit={blurOnSubmit}
        onSubmitEditing={onSubmitEditing}
        secureTextEntry={secureTextEntry}
        contextMenuHidden
        autoComplete="off"
        textContentType="none"
        placeholder="Tối thiểu 6 ký tự"
        placeholderTextColor={colors.inkMuted}
        style={[
          stylesField.input,
          {
            color: colors.ink,
            borderColor: error ? colors.coral : colors.mist,
          },
        ]}
      />
      {error ? (
        <Text style={[stylesField.error, { color: colors.coral }]}>
          {error}
        </Text>
      ) : null}
      {helper ? <Text style={[stylesField.helper, { color: colors.inkMuted }]}>{helper}</Text> : null}
    </View>
  );
}
const stylesField = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontFamily: "BeVietnamPro_500Medium", fontSize: 10 },
  input: {
    minHeight: 50,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: space.md,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 13,
  },
  error: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9 },
  helper: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14 },
});
const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    flex: { flex: 1 },
    header: { minHeight: 54, paddingHorizontal: space.lg, justifyContent: "center" },
    backButton: { width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center" },
    content: { flexGrow: 1, padding: space.xl, paddingTop: 36, paddingBottom: 180 },
    icon: {
      width: 60,
      height: 60,
      borderRadius: 30,
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    title: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 26,
      marginTop: space.lg,
    },
    subtitle: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 13,
      lineHeight: 20,
      marginTop: space.sm,
    },
    card: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: space.md,
      gap: space.md,
      marginTop: space.xl,
    },
    toggle: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      alignSelf: "flex-end",
      padding: space.sm,
    },
    toggleText: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 11,
    },
    button: {
      minHeight: 52,
      borderRadius: radius.pill,
      backgroundColor: colors.tide,
      alignItems: "center",
      justifyContent: "center",
      marginTop: space.lg,
    },
    buttonText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 13,
    },
  });
