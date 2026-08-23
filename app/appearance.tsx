import { useMemo, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  LayoutChangeEvent,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useColorScheme,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { LinearGradient } from "expo-linear-gradient";
import Ionicons from "@expo/vector-icons/Ionicons";
import {
  buildThemeColors,
  normalizeAccent,
  useTheme,
  type ThemeMode,
} from "@/theme/theme-context";
import { accentPresets, radius, space, type AppColors } from "@/theme/tokens";
import { hexToHsv, hsvToHex, rgbCss } from "@/domain/theme-color";
import { useToast } from "@/data/toast-context";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";

const modes: {
  key: ThemeMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { key: "light", label: "Sáng", icon: "sunny-outline" },
  { key: "dark", label: "Tối", icon: "moon-outline" },
  { key: "system", label: "Theo máy", icon: "phone-portrait-outline" },
];

export default function AppearanceScreen() {
  const theme = useTheme();
  const systemMode = useColorScheme();
  const { showToast } = useToast();
  const [draftMode, setDraftMode] = useState<ThemeMode>(theme.mode);
  const [draftAccent, setDraftAccent] = useState(theme.accent);
  const [colorInput, setColorInput] = useState(theme.accent);
  const normalizedInput = normalizeAccent(colorInput);
  const inputError = colorInput.trim() && !normalizedInput;
  const previewIsDark =
    draftMode === "dark" ||
    (draftMode === "system" && systemMode === "dark");
  const previewColors = useMemo(
    () => buildThemeColors(previewIsDark, draftAccent),
    [draftAccent, previewIsDark],
  );
  const styles = useMemo(() => createStyles(theme.colors), [theme.colors]);
  const dirty = draftMode !== theme.mode || draftAccent !== theme.accent;

  const chooseAccent = (value: string) => {
    const normalized = normalizeAccent(value);
    if (!normalized) return;
    setDraftAccent(normalized);
    setColorInput(normalized);
  };

  const applyInput = () => {
    if (normalizedInput) chooseAccent(normalizedInput);
  };

  const save = () => {
    theme.setMode(draftMode);
    theme.setAccent(draftAccent);
    showToast("Đã lưu giao diện mới cho Mực.", "success");
    return true;
  };
  const requestLeave = useUnsavedChangesGuard({ dirty, onSave: save });

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Quay lại"
            onPress={requestLeave}
            style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
          >
            <Ionicons name="arrow-back" size={22} color={theme.colors.ink} />
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={styles.headerTitle}>Giao diện & màu sắc</Text>
            <Text style={styles.headerSubtitle}>Thử trước, chỉ thay đổi khi bạn lưu</Text>
          </View>
          <View style={[styles.currentColor, { backgroundColor: theme.colors.tide }]} />
        </View>

        <ScrollView
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.content}
        >
          <Text style={styles.sectionTitle}>Chế độ hiển thị</Text>
          <View style={styles.modeRow}>
            {modes.map((item) => {
              const selected = draftMode === item.key;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => setDraftMode(item.key)}
                  style={({ pressed }) => [
                    styles.modeOption,
                    selected && styles.modeOptionSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={19}
                    color={selected ? theme.colors.tide : theme.colors.inkMuted}
                  />
                  <Text style={[styles.modeText, selected && styles.modeTextSelected]}>
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.sectionTitle}>Màu được tuyển chọn</Text>
          <Text style={styles.sectionDescription}>
            Các màu đã được cân chỉnh để nút, icon và trạng thái dễ đọc.
          </Text>
          <View style={styles.presetGrid}>
            {accentPresets.map((item) => {
              const selected = draftAccent === item.hex;
              return (
                <Pressable
                  key={item.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`Chọn ${item.label}`}
                  onPress={() => chooseAccent(item.hex)}
                  style={({ pressed }) => [
                    styles.preset,
                    selected && styles.presetSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={[styles.swatch, { backgroundColor: item.hex }]}>
                    {selected ? (
                      <Ionicons name="checkmark" size={17} color="#F7F9F8" />
                    ) : null}
                  </View>
                  <View style={styles.presetCopy}>
                    <Text numberOfLines={1} style={styles.presetName}>
                      {item.label}
                    </Text>
                    <Text style={styles.presetHex}>{item.hex}</Text>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <Text style={styles.sectionTitle}>Tự phối màu</Text>
          <Text style={styles.sectionDescription}>
            Kéo trên dải màu, sau đó chỉnh độ đậm và độ sáng.
          </Text>
          <ColorSpectrum value={draftAccent} onChange={chooseAccent} colors={theme.colors} />
          <View style={styles.inputBlock}>
            <Text style={styles.inputLabel}>Mã HEX hoặc RGB</Text>
            <View style={[styles.inputShell, inputError && styles.inputShellError]}>
              <View
                style={[
                  styles.inputSwatch,
                  { backgroundColor: normalizedInput ?? theme.colors.mist },
                ]}
              />
              <TextInput
                value={colorInput}
                onChangeText={setColorInput}
                onSubmitEditing={applyInput}
                autoCapitalize="none"
                autoCorrect={false}
                spellCheck={false}
                keyboardType="ascii-capable"
                returnKeyType="done"
                placeholder="#176B62 hoặc rgb(23, 107, 98)"
                placeholderTextColor={theme.colors.inkMuted}
                style={styles.input}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Áp dụng mã màu"
                disabled={!normalizedInput}
                onPress={applyInput}
                style={({ pressed }) => [
                  styles.inputAction,
                  !normalizedInput && styles.disabled,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name="arrow-forward" size={18} color={theme.colors.tide} />
              </Pressable>
            </View>
            <Text style={[styles.inputHelper, inputError && styles.errorText]}>
              {inputError
                ? "Màu chưa hợp lệ. Dùng #RRGGBB hoặc rgb(r, g, b)."
                : `${draftAccent}  |  ${rgbCss(draftAccent)}`}
            </Text>
          </View>

          <Text style={styles.sectionTitle}>Xem trước trong ứng dụng</Text>
          <ThemePreview colors={previewColors} />
        </ScrollView>

        <View style={styles.footer}>
          <View style={styles.footerCopy}>
            <Text style={styles.footerTitle}>{dirty ? "Có thay đổi chưa lưu" : "Đang dùng màu này"}</Text>
            <Text style={styles.footerValue}>{draftAccent}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={!dirty}
            onPress={save}
            style={({ pressed }) => [
              styles.save,
              !dirty && styles.disabled,
              pressed && dirty && styles.pressed,
            ]}
          >
            <Ionicons name="checkmark" size={18} color={theme.colors.white} />
            <Text style={styles.saveText}>Lưu giao diện</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ColorSpectrum({
  value,
  onChange,
  colors,
}: {
  value: string;
  onChange: (hex: string) => void;
  colors: AppColors;
}) {
  const hsv = hexToHsv(value);
  const hueWidth = useRef(1);
  const shadeSize = useRef({ width: 1, height: 1 });
  const hueColor = hsvToHex({ h: hsv.h, s: 1, v: 1 });

  const huePan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          const h = (event.nativeEvent.locationX / hueWidth.current) * 360;
          onChange(hsvToHex({ h, s: hsv.s, v: hsv.v }));
        },
        onPanResponderMove: (event) => {
          const h = (event.nativeEvent.locationX / hueWidth.current) * 360;
          onChange(hsvToHex({ h, s: hsv.s, v: hsv.v }));
        },
      }),
    [hsv.s, hsv.v, onChange],
  );
  const shadePan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (event) => {
          const s = event.nativeEvent.locationX / shadeSize.current.width;
          const v = 1 - event.nativeEvent.locationY / shadeSize.current.height;
          onChange(hsvToHex({ h: hsv.h, s, v }));
        },
        onPanResponderMove: (event) => {
          const s = event.nativeEvent.locationX / shadeSize.current.width;
          const v = 1 - event.nativeEvent.locationY / shadeSize.current.height;
          onChange(hsvToHex({ h: hsv.h, s, v }));
        },
      }),
    [hsv.h, onChange],
  );

  const measureHue = (event: LayoutChangeEvent) => {
    hueWidth.current = event.nativeEvent.layout.width;
  };
  const measureShade = (event: LayoutChangeEvent) => {
    shadeSize.current = event.nativeEvent.layout;
  };

  return (
    <View style={spectrumStyles.wrap}>
      <View
        onLayout={measureShade}
        {...shadePan.panHandlers}
        style={[spectrumStyles.shade, { backgroundColor: hueColor }]}
      >
        <LinearGradient
          pointerEvents="none"
          colors={["#FFFFFF", "rgba(255,255,255,0)"]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          pointerEvents="none"
          colors={["rgba(0,0,0,0)", "#000000"]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View
          pointerEvents="none"
          style={[
            spectrumStyles.shadeMarker,
            {
              left: `${hsv.s * 100}%`,
              top: `${(1 - hsv.v) * 100}%`,
              borderColor: colors.white,
            },
          ]}
        />
      </View>
      <View
        onLayout={measureHue}
        {...huePan.panHandlers}
        style={spectrumStyles.hueShell}
      >
        <LinearGradient
          pointerEvents="none"
          colors={[
            "#FF3B30",
            "#FFCC00",
            "#34C759",
            "#00C7BE",
            "#0A84FF",
            "#5E5CE6",
            "#AF52DE",
            "#FF3B30",
          ]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={spectrumStyles.hue}
        />
        <View
          pointerEvents="none"
          style={[
            spectrumStyles.hueMarker,
            {
              left: `${(hsv.h / 360) * 100}%`,
              backgroundColor: hueColor,
              borderColor: colors.surface,
            },
          ]}
        />
      </View>
    </View>
  );
}

function ThemePreview({ colors }: { colors: AppColors }) {
  return (
    <View style={[previewStyles.device, { backgroundColor: colors.paper, borderColor: colors.mist }]}>
      <View style={previewStyles.topRow}>
        <View>
          <Text style={[previewStyles.greeting, { color: colors.inkMuted }]}>Chào buổi sáng</Text>
          <Text style={[previewStyles.name, { color: colors.ink }]}>Tài chính của bạn</Text>
        </View>
        <View style={[previewStyles.avatar, { backgroundColor: colors.tideSoft }]}>
          <Text style={[previewStyles.avatarText, { color: colors.tide }]}>M</Text>
        </View>
      </View>
      <View style={[previewStyles.balance, { backgroundColor: colors.hero }]}>
        <Text style={[previewStyles.balanceLabel, { color: colors.heroMuted }]}>Số dư hiện tại</Text>
        <Text style={[previewStyles.balanceValue, { color: colors.heroText }]}>18.450.000 đ</Text>
        <View style={[previewStyles.balanceAction, { backgroundColor: colors.tide }]}>
          <Ionicons name="add" size={15} color={colors.white} />
          <Text style={[previewStyles.balanceActionText, { color: colors.white }]}>Thêm giao dịch</Text>
        </View>
      </View>
      <Text style={[previewStyles.listTitle, { color: colors.ink }]}>Gần đây</Text>
      {[
        ["cafe-outline", "Cà phê", "-45.000 đ"],
        ["cash-outline", "Lương tháng", "+12.000.000 đ"],
      ].map(([icon, title, amount], index) => (
        <View key={title} style={[previewStyles.row, index > 0 && { borderTopColor: colors.mist, borderTopWidth: 1 }]}>
          <View style={[previewStyles.rowIcon, { backgroundColor: colors.tideSoft }]}>
            <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={16} color={colors.tide} />
          </View>
          <Text style={[previewStyles.rowTitle, { color: colors.ink }]}>{title}</Text>
          <Text style={[previewStyles.rowAmount, { color: amount.startsWith("+") ? colors.tide : colors.ink }]}>{amount}</Text>
        </View>
      ))}
      <View style={[previewStyles.nav, { borderTopColor: colors.mist }]}>
        {["grid-outline", "pie-chart-outline", "swap-vertical", "people-outline", "settings-outline"].map((icon, index) => (
          <Ionicons key={icon} name={icon as keyof typeof Ionicons.glyphMap} size={index === 2 ? 21 : 18} color={index === 2 ? colors.tide : colors.inkMuted} />
        ))}
      </View>
    </View>
  );
}

const spectrumStyles = StyleSheet.create({
  wrap: { width: "100%", gap: space.md },
  shade: { width: "100%", height: 154, borderRadius: radius.card, overflow: "hidden" },
  shadeMarker: { position: "absolute", width: 22, height: 22, borderRadius: 11, borderWidth: 3, marginLeft: -11, marginTop: -11, shadowColor: "#172126", shadowOpacity: 0.24, shadowRadius: 4, elevation: 3 },
  hueShell: { width: "100%", height: 36, justifyContent: "center" },
  hue: { width: "100%", height: 14, borderRadius: 7 },
  hueMarker: { position: "absolute", width: 28, height: 28, borderRadius: 14, borderWidth: 4, marginLeft: -14, shadowColor: "#172126", shadowOpacity: 0.2, shadowRadius: 5, elevation: 3 },
});

const previewStyles = StyleSheet.create({
  device: { width: "100%", borderWidth: 1, borderRadius: 24, padding: space.lg, overflow: "hidden" },
  topRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  greeting: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9 },
  name: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14, marginTop: 2 },
  avatar: { width: 34, height: 34, borderRadius: 17, alignItems: "center", justifyContent: "center" },
  avatarText: { fontFamily: "BeVietnamPro_700Bold", fontSize: 10 },
  balance: { borderRadius: radius.card, padding: space.lg, marginTop: space.lg },
  balanceLabel: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9 },
  balanceValue: { fontFamily: "BeVietnamPro_700Bold", fontSize: 20, marginTop: space.xs },
  balanceAction: { alignSelf: "flex-start", minHeight: 30, borderRadius: radius.pill, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", gap: space.xs, marginTop: space.md },
  balanceActionText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 8 },
  listTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11, marginTop: space.lg, marginBottom: space.xs },
  row: { minHeight: 48, flexDirection: "row", alignItems: "center" },
  rowIcon: { width: 30, height: 30, borderRadius: 15, alignItems: "center", justifyContent: "center" },
  rowTitle: { flex: 1, minWidth: 0, fontFamily: "BeVietnamPro_500Medium", fontSize: 9, marginLeft: space.sm },
  rowAmount: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 9 },
  nav: { marginHorizontal: -space.lg, marginBottom: -space.lg, marginTop: space.sm, borderTopWidth: 1, minHeight: 48, paddingHorizontal: space.xl, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
});

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    flex: { flex: 1 },
    header: { minHeight: 66, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.mist },
    headerButton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
    headerCopy: { flex: 1, minWidth: 0, paddingHorizontal: space.sm },
    headerTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 16 },
    headerSubtitle: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 },
    currentColor: { width: 26, height: 26, borderRadius: 13, borderWidth: 3, borderColor: colors.surface },
    content: { padding: space.lg, paddingBottom: space.xxl },
    sectionTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 15, marginTop: space.xl, marginBottom: space.xs },
    sectionDescription: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 17, marginBottom: space.md },
    modeRow: { width: "100%", flexDirection: "row", gap: space.sm, marginTop: space.sm },
    modeOption: { flex: 1, minWidth: 0, minHeight: 48, borderWidth: 1, borderColor: colors.mist, borderRadius: radius.field, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs, backgroundColor: colors.surface },
    modeOptionSelected: { borderColor: colors.tide, backgroundColor: colors.tideSoft },
    modeText: { color: colors.inkMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 10 },
    modeTextSelected: { color: colors.tide, fontFamily: "BeVietnamPro_600SemiBold" },
    presetGrid: { width: "100%", flexDirection: "row", flexWrap: "wrap", gap: space.sm },
    preset: { width: "48%", minWidth: 0, minHeight: 62, borderRadius: radius.field, borderWidth: 1, borderColor: colors.mist, backgroundColor: colors.surface, paddingHorizontal: space.sm, flexDirection: "row", alignItems: "center" },
    presetSelected: { borderColor: colors.tide, backgroundColor: colors.tideSoft },
    swatch: { width: 34, height: 34, borderRadius: 17, flexShrink: 0, alignItems: "center", justifyContent: "center" },
    presetCopy: { flex: 1, minWidth: 0, marginLeft: space.sm },
    presetName: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 },
    presetHex: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 8, marginTop: 2 },
    inputBlock: { marginTop: space.lg },
    inputLabel: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10, marginBottom: space.sm },
    inputShell: { width: "100%", minHeight: 50, borderRadius: radius.field, borderWidth: 1, borderColor: colors.mist, backgroundColor: colors.surface, flexDirection: "row", alignItems: "center", paddingLeft: space.md },
    inputShellError: { borderColor: colors.coral },
    inputSwatch: { width: 26, height: 26, borderRadius: 13, flexShrink: 0 },
    input: { flex: 1, minWidth: 0, minHeight: 48, color: colors.ink, fontFamily: "BeVietnamPro_500Medium", fontSize: 11, paddingHorizontal: space.sm },
    inputAction: { width: 46, height: 46, alignItems: "center", justifyContent: "center" },
    inputHelper: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: space.xs },
    errorText: { color: colors.coral },
    footer: { minHeight: 76, borderTopWidth: 1, borderTopColor: colors.mist, backgroundColor: colors.surface, paddingHorizontal: space.lg, paddingVertical: space.md, flexDirection: "row", alignItems: "center" },
    footerCopy: { flex: 1, minWidth: 0, paddingRight: space.md },
    footerTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 },
    footerValue: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 },
    save: { minHeight: 44, borderRadius: radius.pill, backgroundColor: colors.tide, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs },
    saveText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
    disabled: { opacity: 0.42 },
    pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
  });
