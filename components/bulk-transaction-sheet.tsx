import { useEffect, useMemo, useState } from "react";
import {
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
import type { FinanceAccount, FinanceCategory } from "@/data/finance-context";
import { summarizeBulkKinds, transactionLabelError, type BulkTransactionKind } from "@/domain/bulk-transactions";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { playSound } from "@/lib/sound-effects";

type Mode = "actions" | "account" | "category" | "label";

type Props = {
  visible: boolean;
  count: number;
  kinds: BulkTransactionKind[];
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  onClose: () => void;
  onChangeAccount: (accountId: string) => void;
  onChangeCategory: (categoryId: string) => void;
  onAddLabel: (label: string) => void;
  onExport: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
};

export function BulkTransactionSheet({
  visible,
  count,
  kinds,
  accounts,
  categories,
  onClose,
  onChangeAccount,
  onChangeCategory,
  onAddLabel,
  onExport,
  onDuplicate,
  onDelete,
}: Props) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [mode, setMode] = useState<Mode>("actions");
  const [label, setLabel] = useState("");
  const [labelTouched, setLabelTouched] = useState(false);
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  const summary = useMemo(() => summarizeBulkKinds(kinds), [kinds]);
  const normalCount = kinds.filter((kind) => kind !== "transfer").length;
  const categoryOptions = summary.editableKind
    ? categories.filter((item) => item.kind === summary.editableKind)
    : [];
  const labelError = labelTouched || label.length ? transactionLabelError(label) : null;

  useEffect(() => {
    if (!visible) {
      setMode("actions");
      setLabel("");
      setLabelTouched(false);
    }
  }, [visible]);

  const title = mode === "actions" ? "Xử lý giao dịch" : mode === "account" ? "Đổi tài khoản" : mode === "category" ? "Đổi danh mục" : "Thêm nhãn";

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.overlay} behavior={Platform.OS === "ios" ? "padding" : "height"}>
        <Pressable accessibilityRole="button" accessibilityLabel="Đóng bảng xử lý" style={StyleSheet.absoluteFill} onPress={onClose} />
        <SafeAreaView edges={["bottom"]} style={styles.sheet}>
          <View style={styles.handle} />
          <View style={styles.header}>
            {mode !== "actions" ? (
              <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => setMode("actions")} style={styles.headerButton}>
                <Ionicons name="arrow-back" size={20} color={colors.ink} />
              </Pressable>
            ) : <View style={styles.headerButton} />}
            <View style={styles.headerCopy}>
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.subtitle}>{count.toLocaleString("vi-VN")} giao dịch đã chọn</Text>
            </View>
            <Pressable accessibilityRole="button" accessibilityLabel="Đóng" onPress={onClose} style={styles.headerButton}>
              <Ionicons name="close" size={21} color={colors.ink} />
            </Pressable>
          </View>

          {summary.hasTransfer ? (
            <View style={styles.notice}>
              <Ionicons name="shield-checkmark-outline" size={18} color={colors.tide} />
              <Text style={styles.noticeText}>Giao dịch chuyển khoản được giữ nguyên khi đổi thông tin hoặc nhân bản để bảo vệ cặp bút toán.</Text>
            </View>
          ) : null}

          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
            {mode === "actions" ? (
              <>
                <ActionRow icon="folder-open-outline" title="Đổi danh mục" description={summary.hasMixedEditableKinds ? "Không thể trộn giao dịch Thu và Chi" : normalCount ? "Áp dụng cho các giao dịch phù hợp" : "Không áp dụng cho chuyển khoản"} disabled={!normalCount || summary.hasMixedEditableKinds} onPress={() => setMode("category")} styles={styles} colors={colors} />
                <ActionRow icon="wallet-outline" title="Đổi tài khoản" description={normalCount ? "Chọn một tài khoản đang hoạt động" : "Không áp dụng cho chuyển khoản"} disabled={!normalCount} onPress={() => setMode("account")} styles={styles} colors={colors} />
                <ActionRow icon="pricetag-outline" title="Thêm nhãn" description="Giữ nguyên các nhãn đang có" disabled={!normalCount} onPress={() => setMode("label")} styles={styles} colors={colors} />
                <ActionRow icon="download-outline" title="Xuất CSV phần đã chọn" description="Tạo file an toàn cho Excel và ứng dụng bảng tính" onPress={onExport} styles={styles} colors={colors} />
                <ActionRow icon="copy-outline" title="Nhân bản" description={normalCount ? `Tạo tối đa ${normalCount.toLocaleString("vi-VN")} bản sao` : "Không áp dụng cho chuyển khoản"} disabled={!normalCount} onPress={onDuplicate} styles={styles} colors={colors} />
                <ActionRow icon="trash-outline" title="Xóa giao dịch" description="Có thể hoàn tác ngay sau khi xóa" danger onPress={onDelete} styles={styles} colors={colors} />
              </>
            ) : null}

            {mode === "account" ? accounts.map((item) => (
              <OptionRow key={item.id} icon="wallet-outline" title={item.name} description={item.type} onPress={() => onChangeAccount(item.id)} styles={styles} colors={colors} />
            )) : null}

            {mode === "category" ? categoryOptions.map((item) => (
              <OptionRow key={item.id} icon={item.icon} title={item.name} description={item.kind === "income" ? "Thu nhập" : "Chi tiêu"} onPress={() => onChangeCategory(item.id)} styles={styles} colors={colors} />
            )) : null}

            {mode === "label" ? (
              <View style={styles.form}>
                <Text style={styles.fieldLabel}>Tên nhãn</Text>
                <View style={[styles.inputWrap, labelError && styles.inputError]}>
                  <Ionicons name="pricetag-outline" size={18} color={labelError ? colors.coral : colors.inkMuted} />
                  <TextInput
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={32}
                    value={label}
                    onChangeText={setLabel}
                    onBlur={() => setLabelTouched(true)}
                    placeholder="Ví dụ: công tác"
                    placeholderTextColor={colors.inkMuted}
                    style={styles.input}
                    returnKeyType="done"
                    onSubmitEditing={() => { setLabelTouched(true); if (!transactionLabelError(label)) onAddLabel(label); }}
                  />
                </View>
                {labelError ? <Text style={styles.errorText}>{labelError}</Text> : <Text style={styles.helper}>Tối đa 24 ký tự và 10 nhãn cho mỗi giao dịch.</Text>}
                <Pressable
                  accessibilityRole="button"
                  disabled={Boolean(transactionLabelError(label))}
                  onPress={() => { setLabelTouched(true); if (!transactionLabelError(label)) onAddLabel(label); }}
                  style={[styles.primary, transactionLabelError(label) && styles.disabled]}
                >
                  <Text style={styles.primaryText}>Thêm nhãn</Text>
                </Pressable>
              </View>
            ) : null}
          </ScrollView>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function ActionRow({ icon, title, description, disabled, danger, onPress, styles, colors }: any) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled: Boolean(disabled) }} disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.row, disabled && styles.disabled, pressed && !disabled && styles.pressed]}>
      <View style={[styles.icon, danger && styles.dangerIcon]}><Ionicons name={icon} size={20} color={danger ? colors.coral : colors.tide} /></View>
      <View style={styles.rowCopy}><Text style={[styles.rowTitle, danger && styles.dangerText]}>{title}</Text><Text style={styles.rowDescription}>{description}</Text></View>
      <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
    </Pressable>
  );
}

function OptionRow({ icon, title, description, onPress, styles, colors }: any) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      <View style={styles.icon}><Ionicons name={icon} size={20} color={colors.tide} /></View>
      <View style={styles.rowCopy}><Text style={styles.rowTitle}>{title}</Text><Text style={styles.rowDescription}>{description}</Text></View>
      <Ionicons name="checkmark-circle-outline" size={19} color={colors.inkMuted} />
    </Pressable>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(8, 24, 26, 0.42)" },
  sheet: { maxHeight: "86%", backgroundColor: colors.paper, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: "hidden" },
  handle: { alignSelf: "center", width: 38, height: 4, borderRadius: 2, backgroundColor: colors.mist, marginTop: 10 },
  header: { minHeight: 68, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center" },
  headerButton: { width: 40, height: 40, flexShrink: 0, alignItems: "center", justifyContent: "center" },
  headerCopy: { flex: 1, minWidth: 0, alignItems: "center" },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 17, color: colors.ink },
  subtitle: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, color: colors.inkMuted, marginTop: 2 },
  notice: { marginHorizontal: space.lg, marginBottom: space.sm, padding: space.md, borderRadius: radius.field, flexDirection: "row", alignItems: "flex-start", gap: space.sm, backgroundColor: colors.tideSoft },
  noticeText: { flex: 1, minWidth: 0, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16, color: colors.ink },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xl, gap: 8 },
  row: { minHeight: 66, paddingHorizontal: space.md, paddingVertical: 10, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", gap: space.md, borderRadius: radius.field, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.mist },
  pressed: { transform: [{ scale: 0.99 }], opacity: 0.82 },
  disabled: { opacity: 0.42 },
  icon: { width: 40, height: 40, flexShrink: 0, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.tideSoft },
  dangerIcon: { backgroundColor: `${colors.coral}18` },
  rowCopy: { flex: 1, minWidth: 0 },
  rowTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12, color: colors.ink },
  rowDescription: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, color: colors.inkMuted, marginTop: 2 },
  dangerText: { color: colors.coral },
  form: { paddingTop: space.sm },
  fieldLabel: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11, color: colors.ink, marginBottom: 7 },
  inputWrap: { minHeight: 50, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", gap: space.sm, borderRadius: radius.field, borderWidth: 1, borderColor: colors.mist, backgroundColor: colors.surface },
  inputError: { borderColor: colors.coral },
  input: { flex: 1, minWidth: 0, fontFamily: "BeVietnamPro_400Regular", fontSize: 12, color: colors.ink },
  helper: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, color: colors.inkMuted, marginTop: 6 },
  errorText: { fontFamily: "BeVietnamPro_500Medium", fontSize: 9, color: colors.coral, marginTop: 6 },
  primary: { minHeight: 48, marginTop: space.lg, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", backgroundColor: colors.tide },
  primaryText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12, color: colors.white },
});
