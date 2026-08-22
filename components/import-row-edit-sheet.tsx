import { useEffect, useMemo, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { DateRangePicker, formatDisplayDate } from "@/components/date-range-picker";
import { SelectField } from "@/components/selection-sheet";
import type { FinanceAccount, FinanceCategory } from "@/data/finance-context";
import type { ImportDraftRow } from "@/domain/bank-import";
import { formatVndInput, parseVndToMinor, vndInputError } from "@/domain/money";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";

export function ImportRowEditSheet({ visible, row, errors, accounts, categories, onClose, onSave }: {
  visible: boolean;
  row: ImportDraftRow | null;
  errors: string[];
  accounts: FinanceAccount[];
  categories: FinanceCategory[];
  onClose: () => void;
  onSave: (row: ImportDraftRow) => void;
}) {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [draft, setDraft] = useState<ImportDraftRow | null>(null);
  const [amount, setAmount] = useState("");
  const [dateOpen, setDateOpen] = useState(false);
  useEffect(() => { if (visible && row) { setDraft({ ...row }); setAmount(formatVndInput(String(row.amountMinor || ""))); } }, [row, visible]);
  if (!draft) return null;
  const editableKind = draft.kind === "transfer" ? (draft.transferDirection === "in" ? "income" : "expense") : draft.kind;
  const amountError = amount ? vndInputError(amount) : "Nhập số tiền.";
  const categoryOptions = categories.filter((item) => item.kind === editableKind).map((item) => ({ value: item.id, label: item.name, icon: item.icon as keyof typeof Ionicons.glyphMap }));
  const canSave = !amountError && draft.note.trim().length > 0 && Boolean(draft.accountId && draft.categoryId && draft.occurredOn);
  return <>
    <Modal visible={visible} transparent animationType="slide" statusBarTranslucent onRequestClose={onClose}>
      <SafeAreaView edges={["bottom"]} style={styles.overlay}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.sheet}>
          <View style={styles.handle} /><View style={styles.header}><View><Text style={styles.title}>Sửa dòng {draft.rowIndex + 1}</Text><Text style={styles.subtitle}>Thay đổi chỉ áp dụng cho bản xem trước</Text></View><Pressable accessibilityRole="button" onPress={onClose} style={styles.close}><Ionicons name="close" size={21} color={colors.ink} /></Pressable></View>
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {errors.length ? <View style={styles.errorBox}><Ionicons name="alert-circle-outline" size={18} color={colors.coral} /><View style={styles.errorCopy}>{errors.map((error) => <Text key={error} style={styles.errorText}>{error}</Text>)}</View></View> : null}
            <View style={styles.field}><Text style={styles.label}>Nội dung</Text><TextInput value={draft.note} onChangeText={(note) => setDraft({ ...draft, note })} placeholder="Nội dung giao dịch" placeholderTextColor={colors.inkMuted} style={styles.input} /></View>
            <View style={styles.field}><Text style={styles.label}>Số tiền</Text><TextInput value={amount} onChangeText={(value) => setAmount(formatVndInput(value))} keyboardType="numeric" placeholder="100.000" placeholderTextColor={colors.inkMuted} style={[styles.input, amountError && styles.inputError]} />{amountError ? <Text style={styles.errorText}>{amountError}</Text> : null}</View>
            <Pressable onPress={() => setDateOpen(true)} style={styles.date}><View><Text style={styles.label}>Ngày giao dịch</Text><Text style={styles.dateValue}>{formatDisplayDate(draft.occurredOn)}</Text></View><Ionicons name="calendar-outline" size={19} color={colors.tide} /></Pressable>
            <SelectField icon="swap-vertical-outline" label="Loại giao dịch" value={editableKind} options={[{ value: "expense", label: "Khoản chi", icon: "arrow-up-outline" }, { value: "income", label: "Khoản thu", icon: "arrow-down-outline" }]} onChange={(kind) => setDraft({ ...draft, kind, categoryId: categories.find((item) => item.kind === kind)?.id ?? null, transferPairKey: null, transferDirection: null, detection: draft.detection === "internal_transfer" ? "transfer" : draft.detection })} />
            <SelectField icon="wallet-outline" label="Tài khoản" value={draft.accountId} options={accounts.map((item) => ({ value: item.id, label: item.name, description: item.type }))} onChange={(accountId) => setDraft({ ...draft, accountId })} />
            <SelectField icon="pricetag-outline" label="Danh mục" value={draft.categoryId ?? ""} options={categoryOptions} onChange={(categoryId) => setDraft({ ...draft, categoryId })} />
            <Pressable accessibilityRole="button" disabled={!canSave} onPress={() => { let amountMinor=0; try { amountMinor=parseVndToMinor(amount); } catch { return; } onSave({ ...draft, amountMinor, kind: editableKind }); onClose(); }} style={[styles.save, !canSave && styles.disabled]}><Text style={styles.saveText}>Cập nhật dòng</Text></Pressable>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
    <DateRangePicker visible={dateOpen} mode="single" value={{ start: draft.occurredOn || null, end: draft.occurredOn || null }} onApply={(value) => setDraft({ ...draft, occurredOn: value.start ?? draft.occurredOn })} onClose={() => setDateOpen(false)} />
  </>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end", backgroundColor: colors.overlay }, sheet: { maxHeight: "90%", backgroundColor: colors.surface, borderTopLeftRadius: 26, borderTopRightRadius: 26 }, handle: { width: 40, height: 4, borderRadius: 2, backgroundColor: colors.mist, alignSelf: "center", marginTop: 10 }, header: { minHeight: 66, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, title: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 17 }, subtitle: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 }, close: { width: 40, height: 40, alignItems: "center", justifyContent: "center" }, content: { padding: space.lg, paddingTop: 0, paddingBottom: space.xxl, gap: space.md }, field: { gap: 6 }, label: { color: colors.inkMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 10 }, input: { minHeight: 48, borderWidth: 1, borderColor: colors.mist, borderRadius: radius.field, paddingHorizontal: space.md, color: colors.ink, fontFamily: "BeVietnamPro_500Medium", fontSize: 12 }, inputError: { borderColor: colors.coral }, date: { minHeight: 58, paddingHorizontal: space.md, borderWidth: 1, borderColor: colors.mist, borderRadius: radius.field, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, dateValue: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12, marginTop: 3 }, errorBox: { padding: space.md, borderRadius: radius.field, backgroundColor: colors.coralSoft, flexDirection: "row", alignItems: "flex-start", gap: space.sm }, errorCopy: { flex: 1, minWidth: 0 }, errorText: { color: colors.coral, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14 }, save: { minHeight: 49, borderRadius: radius.pill, backgroundColor: colors.tide, alignItems: "center", justifyContent: "center", marginTop: space.sm }, saveText: { color: colors.white, fontFamily: "BeVietnamPro_700Bold", fontSize: 12 }, disabled: { opacity: 0.45 },
});
