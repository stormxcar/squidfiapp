import { useEffect, useRef, useState } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useTheme } from "@/theme/theme-context";
import { radius, space } from "@/theme/tokens";

type OtpCodeInputProps = {
  value: string;
  onChangeText: (value: string) => void;
  onComplete?: (value: string) => void;
  error?: string | null;
  autoFocus?: boolean;
  disabled?: boolean;
  label?: string;
};

const OTP_LENGTH = 6;

export function OtpCodeInput({
  value,
  onChangeText,
  onComplete,
  error,
  autoFocus = false,
  disabled = false,
  label = "Mã xác thực 6 số",
}: OtpCodeInputProps) {
  const { colors } = useTheme();
  const refs = useRef<(TextInput | null)[]>([]);
  const [focusedIndex, setFocusedIndex] = useState(0);
  const digits = value.replace(/\D/g, "").slice(0, OTP_LENGTH).split("");

  useEffect(() => {
    if (autoFocus && !disabled) {
      const timer = setTimeout(() => refs.current[0]?.focus(), 180);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [autoFocus, disabled]);

  const setValueAt = (index: number, input: string) => {
    if (disabled) return;
    const clean = input.replace(/\D/g, "");
    const next = value.replace(/\D/g, "").slice(0, OTP_LENGTH).split("");
    while (next.length < OTP_LENGTH) next.push("");

    if (clean.length > 1) {
      clean
        .slice(0, OTP_LENGTH - index)
        .split("")
        .forEach((digit, offset) => {
          next[index + offset] = digit;
        });
    } else {
      next[index] = clean;
    }

    const normalized = next.join("").slice(0, OTP_LENGTH);
    onChangeText(normalized);
    if (normalized.length === OTP_LENGTH) {
      onComplete?.(normalized);
      refs.current[OTP_LENGTH - 1]?.blur();
      return;
    }

    const nextIndex = Math.min(
      OTP_LENGTH - 1,
      index + Math.max(clean.length, 1),
    );
    requestAnimationFrame(() => refs.current[nextIndex]?.focus());
  };

  const handleKeyPress = (index: number, key: string) => {
    if (disabled || key !== "Backspace" || digits[index]) return;
    if (index === 0) return;
    const next = digits;
    next[index - 1] = "";
    onChangeText(next.join(""));
    requestAnimationFrame(() => refs.current[index - 1]?.focus());
  };

  return (
    <View style={styles.root}>
      <Text style={[styles.label, { color: colors.ink }]}>{label}</Text>
      <Pressable
        accessibilityRole="none"
        accessibilityLabel="Nhập mã xác thực gồm 6 chữ số"
        onPress={() => refs.current[Math.min(digits.length, OTP_LENGTH - 1)]?.focus()}
        style={styles.row}
      >
        {Array.from({ length: OTP_LENGTH }, (_, index) => {
          const hasValue = Boolean(digits[index]);
          const isFocused = focusedIndex === index;
          return (
            <TextInput
              key={index}
              ref={(ref) => {
                refs.current[index] = ref;
              }}
              value={digits[index] ?? ""}
              onChangeText={(input) => setValueAt(index, input)}
              onFocus={() => setFocusedIndex(index)}
              onBlur={() => setFocusedIndex(-1)}
              onKeyPress={({ nativeEvent }) =>
                handleKeyPress(index, nativeEvent.key)
              }
              onSubmitEditing={() => {
                if (index < OTP_LENGTH - 1) refs.current[index + 1]?.focus();
                else if (value.length === OTP_LENGTH) onComplete?.(value);
              }}
              accessibilityLabel={`${label}, ô ${index + 1}`}
              keyboardType="number-pad"
              returnKeyType={index === OTP_LENGTH - 1 ? "done" : "next"}
              maxLength={OTP_LENGTH}
              selectTextOnFocus={false}
              contextMenuHidden={false}
              editable={!disabled}
              textContentType={index === 0 ? "oneTimeCode" : "none"}
              selectionColor={colors.tide}
              style={[
                styles.cell,
                {
                  color: colors.ink,
                  backgroundColor: hasValue ? colors.tideSoft : colors.surface,
                  borderColor: error
                    ? colors.coral
                    : isFocused
                      ? colors.tide
                      : colors.mist,
                  transform: [{ scale: isFocused ? 1.04 : 1 }],
                },
              ]}
            />
          );
        })}
      </Pressable>
      <Text style={[styles.helper, { color: error ? colors.coral : colors.inkMuted }]}>
        {error ?? "Mã chỉ dùng một lần và có thời hạn ngắn."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { width: "100%", marginTop: space.xl },
  label: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 11,
    marginBottom: space.sm,
  },
  row: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "center",
    gap: space.xs,
  },
  cell: {
    flex: 1,
    minWidth: 38,
    maxWidth: 56,
    height: 58,
    borderWidth: 1.5,
    borderRadius: radius.field,
    paddingHorizontal: 0,
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 24,
    textAlign: "center",
  },
  helper: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 15,
    marginTop: space.sm,
  },
});
