import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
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

export default function ResetPasswordScreen() {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const { updatePassword } = useAuth();
  const { runBlocking } = useBlocking();
  const { showDialog } = useDialog();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [visible, setVisible] = useState(false);
  const submit = async () => {
    if (password.length < 6 || password !== confirm) {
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
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.content}>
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
              secureTextEntry={!visible}
              error={passwordError}
              colors={colors}
            />
            <Field
              label="Nhập lại mật khẩu"
              value={confirm}
              onChangeText={setConfirm}
              secureTextEntry={!visible}
              error={confirmError}
              colors={colors}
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
        </View>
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
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
  secureTextEntry: boolean;
  error: string | null;
  colors: AppColors;
}) {
  return (
    <View style={stylesField.wrap}>
      <Text
        style={[
          stylesField.label,
          { color: error ? colors.coral : colors.inkMuted },
        ]}
      >
        {label}
      </Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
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
});
const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    flex: { flex: 1 },
    content: { flex: 1, padding: space.xl, paddingTop: 100 },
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
