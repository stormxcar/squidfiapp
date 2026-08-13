import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useAuth } from "@/data/auth-context";
import { useFinance } from "@/data/finance-context";
import { useBlocking } from "@/data/blocking-context";
import { useToast } from "@/data/toast-context";
import { useTheme } from "@/theme/theme-context";
import { supabase } from "@/lib/supabase";
import { inferCsvColumnMapping, normalizeCsvHeader, parseCsv, parseImportAmount, parseImportDate, parseImportKind, type CsvColumnMapping, type CsvTable } from "@/domain/csv";
import { SelectField } from "@/components/selection-sheet";
import { radius, space } from "@/theme/tokens";

type PreviewRow = { occurred_on: string; note: string; amount_minor: number; kind: "expense" | "income"; category_id: string | null; account_id: string };
export default function ImportCsvScreen() {
  const { colors } = useTheme(); const { session } = useAuth(); const { accounts, categories } = useFinance(); const { runBlocking } = useBlocking(); const { showToast } = useToast();
  const [table, setTable] = useState<CsvTable | null>(null); const [rows, setRows] = useState<PreviewRow[]>([]); const [busy, setBusy] = useState(false); const [sourceName, setSourceName] = useState("");
  const [mappingOverrides, setMappingOverrides] = useState<Partial<CsvColumnMapping>>({});
  const [defaultAccountId, setDefaultAccountId] = useState(""); const [defaultCategoryId, setDefaultCategoryId] = useState("");
  const autoMapping = useMemo(() => table ? inferCsvColumnMapping(table.headers) : null, [table]);
  const mapping = useMemo(() => autoMapping ? { ...autoMapping, ...mappingOverrides } : null, [autoMapping, mappingOverrides]);
  const columnOptions = useMemo(() => [{ value: "-1", label: "Không dùng" }, ...(table?.headers ?? []).map((header, index) => ({ value: String(index), label: header }))], [table]);
  const accountId = defaultAccountId || accounts[0]?.id || "";
  const expenseCategoryId = categories.find((item) => item.kind === "expense")?.id ?? "";
  const categoryId = defaultCategoryId || expenseCategoryId;
  const setColumn = (key: keyof CsvColumnMapping, value: string) => setMappingOverrides((current) => ({ ...current, [key]: value === "-1" ? undefined : Number(value) }));
  const displayColumn = (key: keyof CsvColumnMapping) => String(mapping?.[key] ?? "-1");
  const choose = async () => {
    const result = await DocumentPicker.getDocumentAsync({ type: ["text/csv", "text/comma-separated-values", "text/plain"], copyToCacheDirectory: true });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0]; const parsed = parseCsv(await FileSystem.readAsStringAsync(asset.uri));
    if (!parsed.headers.length) { showToast("CSV chưa có dòng tiêu đề.", "error"); return; }
    setTable(parsed); setSourceName(asset.name); setRows([]); setMappingOverrides({}); setDefaultAccountId(""); setDefaultCategoryId(""); showToast(`Đã đọc ${parsed.rows.length} dòng, hãy xem trước trước khi nhập.`, "success");
  };
  const buildPreview = () => {
    if (!table || mapping?.date === undefined || (mapping.amount === undefined && mapping.credit === undefined && mapping.debit === undefined) || !accountId) { showToast("Hãy chọn đủ cột ngày, số tiền hoặc cặp ghi có/ghi nợ cùng tài khoản mặc định.", "error"); return; }
    const accountByName = new Map(accounts.map((item) => [normalizeCsvHeader(item.name), item.id]));
    const categoryByName = new Map(categories.map((item) => [`${item.kind}:${normalizeCsvHeader(item.name)}`, item.id]));
    const preview = table.rows.slice(0, 5000).map((values) => {
      const amountValue = mapping.amount === undefined ? "" : values[mapping.amount];
      const creditValue = mapping.credit === undefined ? "" : values[mapping.credit];
      const debitValue = mapping.debit === undefined ? "" : values[mapping.debit];
      const rawAmount = mapping.amount !== undefined ? parseImportAmount(amountValue) : creditValue.trim() ? Math.abs(parseImportAmount(creditValue)) : -Math.abs(parseImportAmount(debitValue));
      const kind = mapping.kind !== undefined ? parseImportKind(values[mapping.kind], rawAmount) : mapping.credit !== undefined && creditValue.trim() ? "income" : "expense";
      const importedAccount = mapping.account === undefined ? "" : values[mapping.account];
      const importedCategory = mapping.category === undefined ? "" : values[mapping.category];
      return { occurred_on: parseImportDate(values[mapping.date!]) ?? "", note: mapping.note === undefined ? "Giao dịch ngân hàng" : values[mapping.note] || "Giao dịch ngân hàng", amount_minor: Math.abs(rawAmount), kind, category_id: categoryByName.get(`${kind}:${normalizeCsvHeader(importedCategory)}`) ?? (kind === "expense" ? categoryId || null : categories.find((item) => item.kind === "income")?.id ?? null), account_id: accountByName.get(normalizeCsvHeader(importedAccount)) ?? accountId };
    }).filter((row) => row.occurred_on && row.amount_minor > 0);
    setRows(preview); showToast(`Đã chuẩn hóa ${preview.length} dòng hợp lệ.`, "success");
  };
  const importRows = async () => {
    if (!session?.user.id || !rows.length) return; setBusy(true);
    try { const result = await runBlocking(async () => supabase.rpc("import_bank_transactions", { p_rows: rows, p_source: sourceName || "bank_csv" }), "Đang nhập giao dịch"); if (result.error) throw result.error; showToast(`Đã nhập ${result.data?.imported ?? 0} dòng, bỏ qua ${result.data?.skipped ?? 0} dòng trùng.`, "success"); setTable(null); setRows([]); }
    catch (error) { showToast(error instanceof Error ? error.message : "Chưa thể nhập CSV.", "error"); } finally { setBusy(false); }
  };
  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.paper }]} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} hitSlop={12}><Ionicons name="arrow-back" size={23} color={colors.ink} /></Pressable>
        <View style={styles.copy}><Text style={[styles.title, { color: colors.ink }]}>Nhập CSV ngân hàng</Text><Text style={[styles.subtitle, { color: colors.inkMuted }]}>Xem trước và chống trùng trước khi ghi sổ</Text></View>
      </View>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => void choose()} style={[styles.choose, { backgroundColor: colors.surface, borderColor: colors.mist }]}>
          <View style={[styles.icon, { backgroundColor: colors.tideSoft }]}><Ionicons name="document-attach-outline" size={22} color={colors.tide} /></View>
          <View style={styles.chooseCopy}><Text style={[styles.chooseTitle, { color: colors.ink }]}>{sourceName || "Chọn file CSV"}</Text><Text style={[styles.meta, { color: colors.inkMuted }]}>Hỗ trợ file tối đa 5.000 dòng</Text></View>
          <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
        </Pressable>
        {table ? <>
          <View style={[styles.mapping, { backgroundColor: colors.surface }]}>
            <Text style={[styles.section, { color: colors.ink }]}>Ánh xạ cột</Text>
            <Text style={[styles.meta, { color: colors.inkMuted }]}>Tự nhận diện theo tên cột, bạn có thể chỉnh lại theo mẫu ngân hàng.</Text>
            <SelectField icon="calendar-outline" label="Ngày giao dịch" value={displayColumn("date")} options={columnOptions} onChange={(value) => setColumn("date", value)} />
            <SelectField icon="cash-outline" label="Số tiền" value={displayColumn("amount")} options={columnOptions} onChange={(value) => setColumn("amount", value)} />
            <SelectField icon="arrow-down-circle-outline" label="Ghi có (tùy chọn)" value={displayColumn("credit")} options={columnOptions} onChange={(value) => setColumn("credit", value)} />
            <SelectField icon="arrow-up-circle-outline" label="Ghi nợ (tùy chọn)" value={displayColumn("debit")} options={columnOptions} onChange={(value) => setColumn("debit", value)} />
            <SelectField icon="reorder-four-outline" label="Nội dung" value={displayColumn("note")} options={columnOptions} onChange={(value) => setColumn("note", value)} />
            <SelectField icon="swap-vertical-outline" label="Loại thu/chi (tùy chọn)" value={displayColumn("kind")} options={columnOptions} onChange={(value) => setColumn("kind", value)} />
            <SelectField icon="wallet-outline" label="Tên tài khoản (tùy chọn)" value={displayColumn("account")} options={columnOptions} onChange={(value) => setColumn("account", value)} />
            <SelectField icon="pricetag-outline" label="Tên danh mục (tùy chọn)" value={displayColumn("category")} options={columnOptions} onChange={(value) => setColumn("category", value)} />
            <SelectField icon="wallet-outline" label="Tài khoản mặc định" value={accountId} options={accounts.map((item) => ({ value: item.id, label: item.name, description: item.type }))} onChange={setDefaultAccountId} />
            <SelectField icon="pricetag-outline" label="Danh mục chi mặc định" value={categoryId} options={categories.filter((item) => item.kind === "expense").map((item) => ({ value: item.id, label: item.name, icon: item.icon as keyof typeof Ionicons.glyphMap }))} onChange={setDefaultCategoryId} />
            <Pressable onPress={buildPreview} style={[styles.secondary, { borderColor: colors.tide }]}><Text style={[styles.secondaryText, { color: colors.tide }]}>Tạo bản xem trước</Text></Pressable>
          </View>
          {rows.length ? <View style={[styles.preview, { backgroundColor: colors.surface }]}>
            <View style={styles.previewHead}><Text style={[styles.section, { color: colors.ink }]}>Xem trước {rows.length} dòng</Text><Text style={[styles.meta, { color: colors.inkMuted }]}>Mẫu 20 dòng đầu</Text></View>
            {rows.slice(0, 20).map((row, index) => <View key={`${row.occurred_on}-${index}`} style={[styles.previewRow, index > 0 && { borderTopWidth: 1, borderTopColor: colors.mist }]}><View style={styles.rowCopy}><Text style={[styles.rowTitle, { color: colors.ink }]} numberOfLines={1}>{row.note}</Text><Text style={[styles.meta, { color: colors.inkMuted }]}>{row.occurred_on} · {row.kind === "income" ? "Khoản thu" : "Khoản chi"}</Text></View><Text style={[styles.rowAmount, { color: row.kind === "income" ? colors.tide : colors.ink }]}>{row.kind === "income" ? "+" : "-"}{Math.abs(row.amount_minor).toLocaleString("vi-VN")} đ</Text></View>)}
            <Pressable disabled={busy} onPress={() => void importRows()} style={[styles.primary, { backgroundColor: colors.tide, opacity: busy ? 0.6 : 1 }]}>{busy ? <ActivityIndicator color={colors.white} /> : <Text style={styles.primaryText}>Nhập {rows.length} dòng</Text>}</Pressable>
          </View> : null}
        </> : <View style={[styles.hint, { backgroundColor: colors.tideSoft }]}><Ionicons name="shield-checkmark-outline" size={20} color={colors.tide} /><Text style={[styles.hintText, { color: colors.ink }]}>Mực sẽ tạo fingerprint từ ngày, số tiền, nội dung, tài khoản và loại giao dịch. Dòng đã nhập lại sẽ tự động được bỏ qua.</Text></View>}
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({ safe: { flex: 1 }, header: { padding: space.lg, flexDirection: "row", alignItems: "center", gap: space.md }, copy: { flex: 1 }, title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 22 }, subtitle: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 2 }, content: { padding: space.lg, paddingTop: 0, paddingBottom: 42 }, choose: { minHeight: 76, borderRadius: radius.card, borderWidth: 1, padding: space.md, flexDirection: "row", alignItems: "center" }, icon: { width: 42, height: 42, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, chooseCopy: { flex: 1, marginLeft: space.md }, chooseTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, meta: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 15, marginTop: 3 }, mapping: { borderRadius: radius.card, padding: space.lg, marginTop: space.md }, section: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14 }, secondary: { minHeight: 42, borderWidth: 1, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginTop: space.md }, secondaryText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }, preview: { borderRadius: radius.card, padding: space.lg, marginTop: space.md }, previewHead: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: space.sm }, previewRow: { minHeight: 55, flexDirection: "row", alignItems: "center", paddingVertical: space.sm }, rowCopy: { flex: 1, paddingRight: space.md }, rowTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 }, rowAmount: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 }, primary: { minHeight: 48, borderRadius: radius.pill, alignItems: "center", justifyContent: "center", marginTop: space.lg }, primaryText: { color: "#fff", fontFamily: "BeVietnamPro_700Bold", fontSize: 12 }, hint: { marginTop: space.lg, borderRadius: radius.card, padding: space.lg, flexDirection: "row", gap: space.sm }, hintText: { flex: 1, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16 } });
