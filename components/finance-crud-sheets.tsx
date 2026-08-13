import { useEffect, useState, type ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { DateRangePicker, formatDisplayDate } from "@/components/date-range-picker";
import { SelectField, type SelectOption } from "@/components/selection-sheet";
import { formatVndInput, numberToVietnameseWords, parseVndToMinor } from "@/domain/money";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";
import type { FinanceAccount, FinanceBudget, FinanceCategory } from "@/data/finance-context";
import { useDialog } from "@/data/dialog-context";

type SheetProps = { visible: boolean; onClose: () => void };

export function AccountSheet({ visible, account, onClose, onSaved }: SheetProps & { account?: FinanceAccount; onSaved: (params: { name: string; type: FinanceAccount["type"]; openingBalanceInput: string }) => Promise<void> }) {
  const { colors } = useTheme();
  const [name, setName] = useState("");
  const [type, setType] = useState<FinanceAccount["type"]>("wallet");
  const [balance, setBalance] = useState("");
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (visible) { setName(account?.name ?? ""); setType((account?.type as FinanceAccount["type"]) ?? "wallet"); setBalance(account ? formatVndInput(String(account.openingBalance)) : ""); } }, [account, visible]);
  return <CrudSheet visible={visible} title={account ? "Sửa tài khoản" : "Tài khoản mới"} saving={saving} onClose={onClose} onSave={async () => { if (!name.trim()) throw new Error("Nhập tên tài khoản trước khi lưu."); setSaving(true); try { await onSaved({ name: name.trim(), type, openingBalanceInput: balance || "0" }); } finally { setSaving(false); } }} colors={colors}>
    <Field label="Tên tài khoản" value={name} onChangeText={setName} placeholder="Ví hằng ngày" colors={colors} />
    <SelectField icon="wallet-outline" label="Loại tài khoản" value={type} options={accountTypeOptions} onChange={setType} />
    <Field label="Số dư ban đầu" value={balance} onChangeText={setBalance} placeholder="0" keyboardType="numeric" money colors={colors} />
  </CrudSheet>;
}

export function CategorySheet({ visible, category, onClose, onSaved }: SheetProps & { category?: FinanceCategory; onSaved: (params: { name: string; kind: FinanceCategory["kind"]; icon: string }) => Promise<void> }) {
  const { colors } = useTheme();
  const [name, setName] = useState(""); const [kind, setKind] = useState<FinanceCategory["kind"]>("expense"); const [icon, setIcon] = useState("receipt-outline"); const [saving, setSaving] = useState(false);
  useEffect(() => { if (visible) { setName(category?.name ?? ""); setKind(category?.kind ?? "expense"); setIcon(category?.icon ?? "receipt-outline"); } }, [category, visible]);
  const availableIconOptions = iconOptions.some((item) => item.value === icon) ? iconOptions : [{ value: icon as keyof typeof Ionicons.glyphMap }, ...iconOptions];
  return <CrudSheet visible={visible} title={category ? "Sửa danh mục" : "Danh mục mới"} saving={saving} onClose={onClose} onSave={async () => { if (!name.trim()) throw new Error("Nhập tên danh mục trước khi lưu."); setSaving(true); try { await onSaved({ name: name.trim(), kind, icon }); } finally { setSaving(false); } }} colors={colors}>
    <Field label="Tên danh mục" value={name} onChangeText={setName} placeholder="Ví dụ: Học tập" colors={colors} />
    <SelectField icon="options-outline" label="Loại giao dịch" value={kind} options={categoryKindOptions} onChange={setKind} />
    <Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>Biểu tượng</Text>
    <View style={styles.iconGrid}>{availableIconOptions.map((option) => <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: icon === option.value }} onPress={() => setIcon(option.value)} style={[styles.iconOption, { backgroundColor: icon === option.value ? colors.tideSoft : colors.paper, borderColor: icon === option.value ? colors.tide : colors.mist }]}><Ionicons name={option.value} size={20} color={icon === option.value ? colors.tide : colors.inkMuted} /></Pressable>)}</View>
  </CrudSheet>;
}

export function BudgetSheet({ visible, budget, categories, onClose, onSaved }: SheetProps & { budget?: FinanceBudget; categories: FinanceCategory[]; onSaved: (params: { categoryId: string; limitInput: string; periodStart: string; periodEnd: string; rolloverEnabled: boolean }) => Promise<void> }) {
  const { colors } = useTheme();
  const [categoryId, setCategoryId] = useState(""); const [limit, setLimit] = useState(""); const [start, setStart] = useState(isoDate()); const [end, setEnd] = useState(isoDate(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0))); const [rolloverEnabled, setRolloverEnabled] = useState(false); const [saving, setSaving] = useState(false); const [dateTarget, setDateTarget] = useState<"start" | "end" | null>(null);
  useEffect(() => { if (visible) { setCategoryId(budget ? categories.find((item) => item.name === budget.name)?.id ?? "" : categories.find((item) => item.kind === "expense")?.id ?? ""); setLimit(budget ? formatVndInput(String(budget.limit)) : ""); setStart(budget?.periodStart ?? isoDate()); setEnd(budget?.periodEnd ?? isoDate(new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0))); setRolloverEnabled(Boolean(budget?.rolloverEnabled)); } }, [budget, categories, visible]);
  const options: SelectOption<string>[] = categories.filter((item) => item.kind === "expense").map((item) => ({ value: item.id, label: item.name, icon: item.icon as keyof typeof Ionicons.glyphMap }));
  return <><CrudSheet visible={visible} title={budget ? "Sửa ngân sách" : "Ngân sách mới"} saving={saving} onClose={onClose} onSave={async () => { if (!categoryId || safeMinor(limit) <= 0 || end < start) return; setSaving(true); try { await onSaved({ categoryId, limitInput: limit, periodStart: start, periodEnd: end, rolloverEnabled }); } finally { setSaving(false); } }} colors={colors}>
    <SelectField icon="pie-chart-outline" label="Danh mục" value={categoryId} options={options} onChange={setCategoryId} />
    <Field label="Hạn mức" value={limit} onChangeText={setLimit} placeholder="2.000.000" keyboardType="numeric" money colors={colors} />
    <DateButton label="Ngày bắt đầu" value={start} colors={colors} onPress={() => setDateTarget("start")} />
    <DateButton label="Ngày kết thúc" value={end} colors={colors} onPress={() => setDateTarget("end")} />
    <View style={styles.switchRow}><View style={styles.switchCopy}><Text style={[styles.switchTitle, { color: colors.ink }]}>Mang phần dư sang kỳ sau</Text><Text style={[styles.switchBody, { color: colors.inkMuted }]}>Tiền chưa dùng sẽ cộng vào hạn mức kỳ tiếp theo.</Text></View><Switch value={rolloverEnabled} onValueChange={setRolloverEnabled} trackColor={{ false: colors.mist, true: colors.tideSoft }} thumbColor={rolloverEnabled ? colors.tide : colors.inkMuted} /></View>
  </CrudSheet><DateRangePicker visible={dateTarget !== null} mode="single" value={{ start: dateTarget === "start" ? start : end, end: dateTarget === "start" ? start : end }} onApply={(value) => { if (dateTarget === "start") setStart(value.start ?? start); else if (dateTarget === "end") setEnd(value.start ?? end); }} onClose={() => setDateTarget(null)} /></>;
}

function CrudSheet({ visible, title, saving, onClose, onSave, children, colors }: { visible: boolean; title: string; saving: boolean; onClose: () => void; onSave: () => Promise<void>; children: ReactNode; colors: ReturnType<typeof useTheme>["colors"] }) {
  const { showDialog } = useDialog();
  const handleSave = async () => { try { await onSave(); } catch (error) { showDialog({ title: "Chưa thể lưu", message: error instanceof Error ? error.message : "Vui lòng kiểm tra lại dữ liệu rồi thử lại.", tone: "danger", icon: "alert-circle-outline" }); } };
  return <Modal transparent visible={visible} animationType="slide" statusBarTranslucent onRequestClose={onClose}><SafeAreaView edges={["bottom"]} style={[styles.overlay, { backgroundColor: colors.overlay }]}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} /><KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={[styles.sheet, { backgroundColor: colors.surface }]}><View style={[styles.handle, { backgroundColor: colors.mist }]} /><View style={styles.header}><Text style={[styles.title, { color: colors.ink }]}>{title}</Text><Pressable accessibilityRole="button" onPress={onClose}><Ionicons name="close" size={22} color={colors.ink} /></Pressable></View><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>{children}<Pressable disabled={saving} onPress={() => void handleSave()} style={[styles.save, { backgroundColor: colors.tide }, saving && styles.disabled]}><Text style={styles.saveText}>{saving ? "Đang lưu…" : "Lưu thay đổi"}</Text></Pressable></ScrollView></KeyboardAvoidingView></SafeAreaView></Modal>;
}

function Field({ label, value, onChangeText, placeholder, keyboardType, money = false, colors }: { label: string; value: string; onChangeText: (value: string) => void; placeholder: string; keyboardType?: "numeric" | "default"; money?: boolean; colors: ReturnType<typeof useTheme>["colors"] }) {
  const amountWords = money && value ? (() => { try { return numberToVietnameseWords(parseVndToMinor(value)); } catch { return ""; } })() : "";
  return <View style={styles.field}><Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>{label}</Text><TextInput value={value} onChangeText={(input) => onChangeText(money ? formatVndInput(input) : input)} placeholder={placeholder} placeholderTextColor={colors.inkMuted} keyboardType={keyboardType} style={[styles.input, { color: colors.ink, borderColor: colors.mist }]} />{amountWords ? <Text style={[styles.amountWords, { color: colors.inkMuted }]}>{amountWords}</Text> : null}</View>;
}
function DateButton({ label, value, colors, onPress }: { label: string; value: string; colors: ReturnType<typeof useTheme>["colors"]; onPress: () => void }) { return <Pressable accessibilityRole="button" onPress={onPress} style={[styles.dateField, { backgroundColor: colors.paper, borderColor: colors.tide }]}><View style={[styles.dateIcon, { backgroundColor: colors.tideSoft }]}><Ionicons name="calendar-outline" size={18} color={colors.tide} /></View><View style={styles.dateCopy}><Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>{label}</Text><Text style={[styles.dateValue, { color: colors.ink }]}>{formatDisplayDate(value)}</Text></View><Ionicons name="chevron-forward" size={18} color={colors.inkMuted} /></Pressable>; }
const accountTypeOptions: SelectOption<FinanceAccount["type"]>[] = [{ value: "wallet", label: "Ví điện tử", icon: "wallet-outline" }, { value: "bank", label: "Ngân hàng", icon: "business-outline" }, { value: "cash", label: "Tiền mặt", icon: "cash-outline" }];
const categoryKindOptions: SelectOption<FinanceCategory["kind"]>[] = [{ value: "expense", label: "Khoản chi", icon: "arrow-down-outline" }, { value: "income", label: "Khoản thu", icon: "arrow-up-outline" }, { value: "transfer", label: "Chuyển khoản", icon: "swap-horizontal-outline" }];
const iconOptions: { value: keyof typeof Ionicons.glyphMap }[] = (["restaurant-outline", "car-outline", "home-outline", "bag-handle-outline", "medkit-outline", "briefcase-outline", "school-outline", "game-controller-outline", "receipt-outline", "gift-outline"] as const).map((value) => ({ value }));
const isoDate = (date = new Date()) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const safeMinor = (value: string) => { try { return parseVndToMinor(value); } catch { return 0; } };
const styles = StyleSheet.create({ overlay: { flex: 1, justifyContent: "flex-end" }, sheet: { width: "100%", alignSelf: "stretch", maxHeight: "88%", borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: space.sm }, handle: { width: 42, height: 4, borderRadius: radius.pill, alignSelf: "center" }, header: { width: "100%", minHeight: 58, paddingHorizontal: space.lg, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", justifyContent: "space-between" }, title: { flex: 1, minWidth: 0, fontFamily: "BeVietnamPro_700Bold", fontSize: 18 }, body: { width: "100%", padding: space.lg, gap: space.sm, paddingBottom: space.xxl }, field: { width: "100%", gap: 6 }, fieldLabel: { fontFamily: "BeVietnamPro_500Medium", fontSize: 10 }, input: { width: "100%", minHeight: 48, borderWidth: 1, borderRadius: radius.field, paddingHorizontal: space.md, fontFamily: "BeVietnamPro_500Medium", fontSize: 13 }, amountWords: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 15, marginTop: -2 }, iconGrid: { width: "100%", flexDirection: "row", flexWrap: "wrap", gap: space.sm, paddingVertical: space.xs }, iconOption: { width: 44, height: 44, borderRadius: radius.field, borderWidth: 1, alignItems: "center", justifyContent: "center" }, dateField: { width: "100%", minHeight: 62, borderWidth: 1, borderRadius: radius.card, padding: space.md, flexDirection: "row", flexWrap: "nowrap", alignItems: "center" }, dateIcon: { width: 38, height: 38, flexShrink: 0, borderRadius: radius.field, alignItems: "center", justifyContent: "center" }, dateCopy: { flex: 1, minWidth: 0, marginLeft: space.md, marginRight: space.sm }, dateValue: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12, marginTop: 2 }, switchRow: { width: "100%", flexDirection: "row", flexWrap: "nowrap", alignItems: "center", justifyContent: "space-between", paddingVertical: space.sm }, switchCopy: { flex: 1, minWidth: 0, paddingRight: space.md }, switchTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }, switchBody: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: 2 }, save: { width: "100%", minHeight: 50, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginTop: space.md }, saveText: { color: "#fff", fontFamily: "BeVietnamPro_700Bold", fontSize: 13 }, disabled: { opacity: 0.6 } });
