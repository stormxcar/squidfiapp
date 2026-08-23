import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system/legacy";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useAuth } from "@/data/auth-context";
import { useFinance } from "@/data/finance-context";
import { useBlocking } from "@/data/blocking-context";
import { useToast } from "@/data/toast-context";
import { useDialog } from "@/data/dialog-context";
import { useTheme } from "@/theme/theme-context";
import { supabase } from "@/lib/supabase";
import {
  inferCsvColumnMapping,
  normalizeCsvHeader,
  parseCsv,
  parseImportAmount,
  parseImportDate,
  parseImportKind,
  type CsvColumnMapping,
  type CsvTable,
} from "@/domain/csv";
import {
  chunkRows,
  detectBankTemplate,
  detectImportNote,
  detectInternalTransferPairs,
  importRowErrors,
  type ImportDraftRow,
} from "@/domain/bank-import";
import { SelectField } from "@/components/selection-sheet";
import { ImportRowEditSheet } from "@/components/import-row-edit-sheet";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";

type PreviewRow = ImportDraftRow & {
  id: string;
  selected: boolean;
  errors: string[];
  transferPairId: string | null;
};
type ImportBatch = {
  id: string;
  file_name: string;
  bank_code: string;
  status: "completed" | "undone";
  imported_count: number;
  skipped_count: number;
  created_at: string;
};

export default function ImportCsvScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { session } = useAuth();
  const { accounts, categories, refresh } = useFinance();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const [table, setTable] = useState<CsvTable | null>(null);
  const [rows, setRows] = useState<PreviewRow[]>([]);
  const [sourceName, setSourceName] = useState("");
  const [bank, setBank] = useState(() => detectBankTemplate([]));
  const [mappingOverrides, setMappingOverrides] = useState<
    Partial<CsvColumnMapping>
  >({});
  const [defaultAccountId, setDefaultAccountId] = useState("");
  const [defaultCategoryId, setDefaultCategoryId] = useState("");
  const [editing, setEditing] = useState<PreviewRow | null>(null);
  const [progress, setProgress] = useState(0);
  const [batches, setBatches] = useState<ImportBatch[]>([]);

  const autoMapping = useMemo(
    () => (table ? inferCsvColumnMapping(table.headers) : null),
    [table],
  );
  const mapping = useMemo(
    () => (autoMapping ? { ...autoMapping, ...mappingOverrides } : null),
    [autoMapping, mappingOverrides],
  );
  const columnOptions = useMemo(
    () => [
      { value: "-1", label: "Không dùng" },
      ...(table?.headers ?? []).map((header, index) => ({
        value: String(index),
        label: header,
      })),
    ],
    [table],
  );
  const accountId = defaultAccountId || accounts[0]?.id || "";
  const expenseCategoryId =
    categories.find((item) => item.kind === "expense")?.id ?? "";
  const categoryId = defaultCategoryId || expenseCategoryId;
  const today = localIsoDate();
  const selectedRows = rows.filter((row) => row.selected);
  const invalidCount = rows.filter((row) => row.errors.length > 0).length;
  const selectedInvalidCount = selectedRows.filter(
    (row) => row.errors.length > 0,
  ).length;

  const loadBatches = useCallback(async () => {
    if (!session?.user.id) return;
    const { data, error } = await supabase
      .from("transaction_import_batches")
      .select(
        "id,file_name,bank_code,status,imported_count,skipped_count,created_at",
      )
      .eq("owner_id", session.user.id)
      .in("status", ["completed", "undone"])
      .order("created_at", { ascending: false })
      .limit(8);
    if (error) throw error;
    setBatches((data ?? []) as ImportBatch[]);
  }, [session?.user.id]);
  useEffect(() => {
    void loadBatches().catch(() => undefined);
  }, [loadBatches]);

  const setColumn = (key: keyof CsvColumnMapping, value: string) =>
    setMappingOverrides((current) => ({
      ...current,
      [key]: value === "-1" ? undefined : Number(value),
    }));
  const displayColumn = (key: keyof CsvColumnMapping) =>
    String(mapping?.[key] ?? "-1");

  const choose = async () => {
    const result = await DocumentPicker.getDocumentAsync({
      type: ["text/csv", "text/comma-separated-values", "text/plain"],
      copyToCacheDirectory: true,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    if (typeof asset.size === "number" && asset.size > 12 * 1024 * 1024) {
      showToast("File CSV tối đa 12 MB.", "error");
      return;
    }
    const parsed = parseCsv(await FileSystem.readAsStringAsync(asset.uri));
    if (!parsed.headers.length) {
      showToast("CSV chưa có dòng tiêu đề.", "error");
      return;
    }
    if (parsed.rows.length > 50000) {
      showToast("File hỗ trợ tối đa 50.000 dòng mỗi lần.", "error");
      return;
    }
    const detected = detectBankTemplate(parsed.headers, asset.name);
    setTable(parsed);
    setSourceName(asset.name);
    setBank(detected);
    setRows([]);
    setMappingOverrides({});
    setDefaultAccountId("");
    setDefaultCategoryId("");
    setProgress(0);
    showToast(
      `Đã đọc ${parsed.rows.length.toLocaleString("vi-VN")} dòng · ${detected.name}.`,
      "success",
    );
  };

  const analyzeRows = useCallback(
    (drafts: (ImportDraftRow & { id?: string; selected?: boolean })[]) => {
      const previousByRowIndex = new Map(
        drafts.map((item) => [item.rowIndex, item]),
      );
      const base = drafts.map((row) =>
        row.detection === "internal_transfer"
          ? {
              ...row,
              kind:
                row.transferDirection === "in"
                  ? ("income" as const)
                  : ("expense" as const),
              categoryId:
                categories.find(
                  (item) =>
                    item.kind ===
                    (row.transferDirection === "in" ? "income" : "expense"),
                )?.id ?? null,
              transferPairKey: null,
              transferDirection: null,
              detection: "transfer" as const,
            }
          : row,
      );
      const analyzed = detectInternalTransferPairs(base);
      const pairIds = new Map<string, string>();
      const accountIds = new Set(accounts.map((item) => item.id));
      const categoryKinds = new Map(
        categories.map((item) => [item.id, item.kind] as const),
      );
      return analyzed.map((row) => {
        const previous = previousByRowIndex.get(row.rowIndex);
        const transferPairId = row.transferPairKey
          ? (pairIds.get(row.transferPairKey) ??
            (() => {
              const id = Crypto.randomUUID();
              pairIds.set(row.transferPairKey!, id);
              return id;
            })())
          : null;
        const errors = importRowErrors(row, {
          accountIds,
          categoryKinds,
          today,
        });
        return {
          ...row,
          id: previous?.id ?? `csv-${row.rowIndex}`,
          selected: errors.length ? false : (previous?.selected ?? true),
          errors,
          transferPairId,
        } satisfies PreviewRow;
      });
    },
    [accounts, categories, today],
  );

  const buildPreview = () => {
    if (
      !table ||
      mapping?.date === undefined ||
      (mapping.amount === undefined &&
        mapping.credit === undefined &&
        mapping.debit === undefined) ||
      !accountId
    ) {
      showToast("Chọn đủ cột ngày, số tiền và tài khoản mặc định.", "error");
      return;
    }
    const accountByName = new Map(
      accounts.map((item) => [normalizeCsvHeader(item.name), item.id]),
    );
    const categoryByName = new Map(
      categories.map((item) => [
        `${item.kind}:${normalizeCsvHeader(item.name)}`,
        item.id,
      ]),
    );
    const incomeCategoryId =
      categories.find((item) => item.kind === "income")?.id ?? null;
    const feeCategoryId =
      categories.find(
        (item) =>
          item.kind === "expense" &&
          /phi|ngan hang/.test(normalizeCsvHeader(item.name)),
      )?.id ??
      (categoryId || null);
    const drafts: ImportDraftRow[] = table.rows.map((values, rowIndex) => {
      const amountValue =
        mapping.amount === undefined ? "" : (values[mapping.amount] ?? "");
      const creditValue =
        mapping.credit === undefined ? "" : (values[mapping.credit] ?? "");
      const debitValue =
        mapping.debit === undefined ? "" : (values[mapping.debit] ?? "");
      const rawAmount =
        mapping.amount !== undefined
          ? parseImportAmount(amountValue)
          : creditValue.trim()
            ? Math.abs(parseImportAmount(creditValue))
            : -Math.abs(parseImportAmount(debitValue));
      const kind =
        mapping.kind !== undefined
          ? parseImportKind(values[mapping.kind] ?? "", rawAmount)
          : mapping.credit !== undefined && creditValue.trim()
            ? "income"
            : rawAmount >= 0
              ? "income"
              : "expense";
      const note =
        mapping.note === undefined
          ? "Giao dịch ngân hàng"
          : (values[mapping.note] ?? "").trim() || "Giao dịch ngân hàng";
      const detection = detectImportNote(note);
      const importedAccount =
        mapping.account === undefined ? "" : (values[mapping.account] ?? "");
      const importedCategory =
        mapping.category === undefined ? "" : (values[mapping.category] ?? "");
      return {
        rowIndex,
        occurredOn: parseImportDate(values[mapping.date!] ?? "") ?? "",
        note,
        amountMinor: Math.abs(rawAmount),
        kind,
        categoryId:
          categoryByName.get(
            `${kind}:${normalizeCsvHeader(importedCategory)}`,
          ) ??
          (kind === "expense"
            ? detection === "fee"
              ? feeCategoryId
              : categoryId || null
            : incomeCategoryId),
        accountId:
          accountByName.get(normalizeCsvHeader(importedAccount)) ?? accountId,
        detection,
      };
    });
    const preview = analyzeRows(drafts);
    setRows(preview);
    showToast(
      `${preview.length - preview.filter((row) => row.errors.length).length} dòng sẵn sàng, ${preview.filter((row) => row.errors.length).length} dòng cần sửa.`,
      "success",
    );
  };

  const updateRow = (updated: ImportDraftRow) =>
    setRows((current) =>
      analyzeRows(
        current.map((row) =>
          row.rowIndex === updated.rowIndex
            ? { ...updated, id: row.id, selected: row.selected }
            : row,
        ),
      ),
    );
  const toggleRow = (target: PreviewRow) =>
    setRows((current) =>
      current.map((row) =>
        row.id === target.id ||
        (target.transferPairId && row.transferPairId === target.transferPairId)
          ? {
              ...row,
              selected: target.errors.length ? false : !target.selected,
            }
          : row,
      ),
    );
  const selectAllValid = () =>
    setRows((current) => {
      const valid = current.filter((row) => !row.errors.length);
      const all = valid.length > 0 && valid.every((row) => row.selected);
      return current.map((row) => ({
        ...row,
        selected: row.errors.length ? false : !all,
      }));
    });

  const importRows = async () => {
    if (!session?.user.id || !selectedRows.length || selectedInvalidCount)
      return false;
    let batchId: string | null = null;
    try {
      await runBlocking(async () => {
        const begin = await supabase.rpc("begin_bank_import", {
          p_source: `bank_csv:${bank.code}`,
          p_file_name: sourceName,
          p_bank_code: bank.code,
          p_source_row_count: rows.length,
          p_selected_row_count: selectedRows.length,
        });
        if (begin.error || !begin.data)
          throw begin.error ?? new Error("Không tạo được batch import");
        batchId = begin.data as string;
        const chunks = chunkRows(selectedRows, 400);
        for (let index = 0; index < chunks.length; index += 1) {
          const staged = chunks[index].map((row) => ({
            row_index: row.rowIndex,
            payload: {
              occurred_on: row.occurredOn,
              note: row.note,
              amount_minor: row.amountMinor,
              kind: row.kind,
              category_id: row.kind === "transfer" ? null : row.categoryId,
              account_id: row.accountId,
              detection: row.detection,
              transfer_pair_id: row.transferPairId,
              transfer_direction: row.transferDirection ?? null,
            },
          }));
          const result = await supabase.rpc("stage_bank_import_rows", {
            p_batch_id: batchId,
            p_rows: staged,
          });
          if (result.error) throw result.error;
          setProgress(Math.round(((index + 1) / (chunks.length + 1)) * 100));
        }
        const finalized = await supabase.rpc("finalize_bank_import", {
          p_batch_id: batchId,
        });
        if (finalized.error) throw finalized.error;
        setProgress(100);
        await Promise.all([refresh(), loadBatches()]);
        const imported = Number(finalized.data?.imported ?? 0);
        const skipped = Number(finalized.data?.skipped ?? 0);
        const finishedBatch = batchId;
        showToast(
          `Đã nhập ${imported} dòng${skipped ? `, bỏ qua ${skipped} dòng trùng` : ""}.`,
          "success",
          7000,
          {
            label: "Hoàn tác",
            onPress: () =>
              finishedBatch && confirmUndo(finishedBatch, imported),
          },
        );
        setTable(null);
        setRows([]);
        setSourceName("");
      }, "Đang nhập sao kê");
      return true;
    } catch (error) {
      if (batchId) {
        try {
          await supabase.rpc("cancel_bank_import", { p_batch_id: batchId });
        } catch {
          /* best-effort cleanup */
        }
      }
      showDialog({
        title: "Chưa thể nhập sao kê",
        message:
          error instanceof Error
            ? error.message
            : "Dữ liệu chưa được ghi. Vui lòng thử lại.",
        tone: "danger",
        icon: "cloud-offline-outline",
      });
      return false;
    } finally {
      setProgress(0);
    }
  };

  const confirmUndo = (id: string, count: number) =>
    showDialog({
      title: "Hoàn tác lần nhập?",
      message: `${count.toLocaleString("vi-VN")} giao dịch thuộc batch này sẽ bị xóa. Các giao dịch bạn tạo thủ công không bị ảnh hưởng.`,
      tone: "warning",
      icon: "arrow-undo-outline",
      actions: [
        { label: "Giữ lại", variant: "secondary" },
        {
          label: "Hoàn tác",
          variant: "danger",
          onPress: () =>
            void runBlocking(async () => {
              const result = await supabase.rpc("undo_bank_import", {
                p_batch_id: id,
              });
              if (result.error) throw result.error;
              await Promise.all([refresh(), loadBatches()]);
              return Number(result.data ?? 0);
            }, "Đang hoàn tác import")
              .then((deleted) =>
                showToast(`Đã xóa ${deleted} giao dịch từ batch.`, "success"),
              )
              .catch((error) =>
                showDialog({
                  title: "Chưa thể hoàn tác",
                  message:
                    error instanceof Error
                      ? error.message
                      : "Vui lòng thử lại.",
                  tone: "danger",
                  icon: "arrow-undo-outline",
                }),
              ),
        },
      ],
    });

  const dirty = Boolean(
    table ||
      rows.length ||
      sourceName ||
      Object.keys(mappingOverrides).length ||
      defaultAccountId ||
      defaultCategoryId,
  );
  const requestLeave = useUnsavedChangesGuard({
    dirty,
    onSave: importRows,
    onDiscard: () => {
      setTable(null);
      setRows([]);
      setSourceName("");
      setMappingOverrides({});
      setDefaultAccountId("");
      setDefaultCategoryId("");
      setProgress(0);
    },
  });

  const header = (
    <>
      <Pressable
        accessibilityRole="button"
        onPress={() => void choose()}
        style={styles.choose}
      >
        <View style={styles.fileIcon}>
          <Ionicons
            name="document-attach-outline"
            size={22}
            color={colors.tide}
          />
        </View>
        <View style={styles.chooseCopy}>
          <Text numberOfLines={1} style={styles.chooseTitle}>
            {sourceName || "Chọn file CSV"}
          </Text>
          <Text style={styles.meta}>
            {sourceName
              ? `${table?.rows.length.toLocaleString("vi-VN")} dòng · nhận diện ${bank.name}`
              : "CSV tối đa 12 MB hoặc 50.000 dòng"}
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.inkMuted} />
      </Pressable>
      {table && !rows.length ? (
        <View style={styles.mapping}>
          <View style={styles.sectionHead}>
            <View>
              <Text style={styles.section}>Ánh xạ dữ liệu</Text>
              <Text style={styles.meta}>
                Mẫu {bank.name} · có thể chỉnh từng cột
              </Text>
            </View>
            <View style={styles.bankBadge}>
              <Ionicons name="business-outline" size={14} color={colors.tide} />
              <Text style={styles.bankText}>
                {bank.confidence === "high" ? "Tin cậy cao" : "Cần kiểm tra"}
              </Text>
            </View>
          </View>
          <SelectField
            icon="calendar-outline"
            label="Ngày giao dịch"
            value={displayColumn("date")}
            options={columnOptions}
            onChange={(value) => setColumn("date", value)}
          />
          <SelectField
            icon="cash-outline"
            label="Số tiền"
            value={displayColumn("amount")}
            options={columnOptions}
            onChange={(value) => setColumn("amount", value)}
          />
          <SelectField
            icon="arrow-down-circle-outline"
            label="Ghi có (tùy chọn)"
            value={displayColumn("credit")}
            options={columnOptions}
            onChange={(value) => setColumn("credit", value)}
          />
          <SelectField
            icon="arrow-up-circle-outline"
            label="Ghi nợ (tùy chọn)"
            value={displayColumn("debit")}
            options={columnOptions}
            onChange={(value) => setColumn("debit", value)}
          />
          <SelectField
            icon="reorder-four-outline"
            label="Nội dung"
            value={displayColumn("note")}
            options={columnOptions}
            onChange={(value) => setColumn("note", value)}
          />
          <SelectField
            icon="swap-vertical-outline"
            label="Loại thu/chi"
            value={displayColumn("kind")}
            options={columnOptions}
            onChange={(value) => setColumn("kind", value)}
          />
          <SelectField
            icon="wallet-outline"
            label="Tên tài khoản"
            value={displayColumn("account")}
            options={columnOptions}
            onChange={(value) => setColumn("account", value)}
          />
          <SelectField
            icon="pricetag-outline"
            label="Tên danh mục"
            value={displayColumn("category")}
            options={columnOptions}
            onChange={(value) => setColumn("category", value)}
          />
          <SelectField
            icon="wallet-outline"
            label="Tài khoản mặc định"
            value={accountId}
            options={accounts.map((item) => ({
              value: item.id,
              label: item.name,
              description: item.type,
            }))}
            onChange={setDefaultAccountId}
          />
          <SelectField
            icon="pricetag-outline"
            label="Danh mục chi mặc định"
            value={categoryId}
            options={categories
              .filter((item) => item.kind === "expense")
              .map((item) => ({
                value: item.id,
                label: item.name,
                icon: item.icon as keyof typeof Ionicons.glyphMap,
              }))}
            onChange={setDefaultCategoryId}
          />
          <Pressable
            accessibilityRole="button"
            onPress={buildPreview}
            style={styles.secondary}
          >
            <Text style={styles.secondaryText}>Tạo bản xem trước</Text>
          </Pressable>
        </View>
      ) : null}
      {rows.length ? (
        <View style={styles.previewSummary}>
          <View style={styles.summaryTop}>
            <View>
              <Text style={styles.section}>Kiểm tra trước khi nhập</Text>
              <Text style={styles.meta}>
                {selectedRows.length.toLocaleString("vi-VN")}/
                {rows.length.toLocaleString("vi-VN")} dòng được chọn
                {invalidCount ? ` · ${invalidCount} cần sửa` : ""}
              </Text>
            </View>
            <Pressable accessibilityRole="button" onPress={selectAllValid}>
              <Text style={styles.selectAll}>Chọn/bỏ hợp lệ</Text>
            </Pressable>
          </View>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress}%` }]} />
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={!selectedRows.length || Boolean(selectedInvalidCount)}
            onPress={() => void importRows()}
            style={[
              styles.primary,
              (!selectedRows.length || selectedInvalidCount > 0) &&
                styles.disabled,
            ]}
          >
            {progress ? (
              <ActivityIndicator color={colors.white} />
            ) : (
              <Ionicons
                name="cloud-upload-outline"
                size={18}
                color={colors.white}
              />
            )}
            <Text style={styles.primaryText}>
              {progress
                ? `Đang tải ${progress}%`
                : `Nhập ${selectedRows.length.toLocaleString("vi-VN")} dòng`}
            </Text>
          </Pressable>
        </View>
      ) : null}
    </>
  );

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          onPress={requestLeave}
          hitSlop={12}
        >
          <Ionicons name="arrow-back" size={23} color={colors.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Nhập sao kê</Text>
          <Text style={styles.subtitle}>
            Preview, chống trùng và hoàn tác theo batch
          </Text>
        </View>
      </View>
      <FlatList
        data={rows}
        keyExtractor={(item) => item.id}
        ListHeaderComponent={header}
        contentContainerStyle={styles.content}
        initialNumToRender={14}
        maxToRenderPerBatch={12}
        windowSize={7}
        updateCellsBatchingPeriod={50}
        keyboardShouldPersistTaps="handled"
        renderItem={({ item }) => (
          <Pressable
            accessibilityRole="button"
            onPress={() => setEditing(item)}
            style={[styles.row, Boolean(item.errors.length) && styles.rowError]}
          >
            <Pressable
              accessibilityRole="checkbox"
              accessibilityState={{
                checked: item.selected,
                disabled: item.errors.length > 0,
              }}
              onPress={(event) => {
                event.stopPropagation();
                toggleRow(item);
              }}
              style={styles.checkbox}
            >
              <Ionicons
                name={item.selected ? "checkmark-circle" : "ellipse-outline"}
                size={22}
                color={
                  item.errors.length
                    ? colors.coral
                    : item.selected
                      ? colors.tide
                      : colors.inkMuted
                }
              />
            </Pressable>
            <View style={styles.rowCopy}>
              <View style={styles.rowTop}>
                <Text numberOfLines={1} style={styles.rowTitle}>
                  {item.note}
                </Text>
                {item.detection ? (
                  <View
                    style={[
                      styles.tag,
                      item.detection === "fee" && styles.feeTag,
                    ]}
                  >
                    <Text
                      style={[
                        styles.tagText,
                        item.detection === "fee" && styles.feeText,
                      ]}
                    >
                      {item.detection === "fee"
                        ? "Phí"
                        : item.detection === "internal_transfer"
                          ? "Nội bộ"
                          : "Chuyển khoản"}
                    </Text>
                  </View>
                ) : null}
              </View>
              <Text style={styles.meta}>
                {item.occurredOn || "Chưa có ngày"} · dòng {item.rowIndex + 1}
              </Text>
              {item.errors.map((error) => (
                <Text key={error} style={styles.inlineError}>
                  {error}
                </Text>
              ))}
            </View>
            <View style={styles.amountCopy}>
              <Text
                style={[
                  styles.rowAmount,
                  item.kind === "income" && styles.income,
                ]}
              >
                {item.kind === "income" || item.transferDirection === "in"
                  ? "+"
                  : "-"}
                {item.amountMinor.toLocaleString("vi-VN")} đ
              </Text>
              <Ionicons
                name="create-outline"
                size={15}
                color={colors.inkMuted}
              />
            </View>
          </Pressable>
        )}
        ListFooterComponent={
          <>
            {!rows.length && batches.length ? (
              <View style={styles.history}>
                <Text style={styles.section}>Các lần nhập gần đây</Text>
                {batches.map((batch) => (
                  <View key={batch.id} style={styles.batchRow}>
                    <View style={styles.fileIcon}>
                      <Ionicons
                        name={
                          batch.status === "undone"
                            ? "arrow-undo-outline"
                            : "checkmark-outline"
                        }
                        size={18}
                        color={
                          batch.status === "undone"
                            ? colors.inkMuted
                            : colors.tide
                        }
                      />
                    </View>
                    <View style={styles.batchCopy}>
                      <Text numberOfLines={1} style={styles.rowTitle}>
                        {batch.file_name || batch.bank_code}
                      </Text>
                      <Text style={styles.meta}>
                        {new Date(batch.created_at).toLocaleString("vi-VN")} ·{" "}
                        {batch.imported_count} nhập, {batch.skipped_count} trùng
                      </Text>
                    </View>
                    {batch.status === "completed" ? (
                      <Pressable
                        accessibilityRole="button"
                        onPress={() =>
                          confirmUndo(batch.id, batch.imported_count)
                        }
                        style={styles.undo}
                      >
                        <Text style={styles.undoText}>Hoàn tác</Text>
                      </Pressable>
                    ) : (
                      <Text style={styles.undone}>Đã hoàn tác</Text>
                    )}
                  </View>
                ))}
              </View>
            ) : null}
            <View style={styles.hint}>
              <Ionicons
                name="shield-checkmark-outline"
                size={20}
                color={colors.tide}
              />
              <Text style={styles.hintText}>
                Mực không đăng nhập ngân hàng. File được kiểm tra trên thiết bị,
                gửi theo chunk và chỉ ghi sổ khi toàn bộ batch hợp lệ.
              </Text>
            </View>
          </>
        }
      />
      <ImportRowEditSheet
        visible={Boolean(editing)}
        row={editing}
        errors={editing?.errors ?? []}
        accounts={accounts}
        categories={categories}
        onClose={() => setEditing(null)}
        onSave={updateRow}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    header: {
      padding: space.lg,
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
    },
    headerCopy: { flex: 1, minWidth: 0 },
    title: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 22,
    },
    subtitle: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      marginTop: 2,
    },
    content: { padding: space.lg, paddingTop: 0, paddingBottom: 42 },
    choose: {
      minHeight: 72,
      borderRadius: radius.card,
      borderWidth: 1,
      borderColor: colors.mist,
      backgroundColor: colors.surface,
      padding: space.md,
      flexDirection: "row",
      alignItems: "center",
    },
    fileIcon: {
      width: 40,
      height: 40,
      flexShrink: 0,
      borderRadius: radius.pill,
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    chooseCopy: { flex: 1, minWidth: 0, marginLeft: space.md },
    chooseTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 12,
    },
    meta: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      lineHeight: 14,
      marginTop: 2,
    },
    mapping: {
      marginTop: space.lg,
      paddingHorizontal: space.md,
      paddingBottom: space.lg,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
    },
    sectionHead: {
      minHeight: 66,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    section: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 14,
    },
    bankBadge: {
      minHeight: 30,
      paddingHorizontal: 10,
      borderRadius: radius.pill,
      flexDirection: "row",
      alignItems: "center",
      gap: 5,
      backgroundColor: colors.tideSoft,
    },
    bankText: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 8,
    },
    secondary: {
      minHeight: 44,
      borderWidth: 1,
      borderColor: colors.tide,
      borderRadius: radius.pill,
      alignItems: "center",
      justifyContent: "center",
      marginTop: space.md,
    },
    secondaryText: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 11,
    },
    previewSummary: {
      marginTop: space.md,
      marginBottom: space.sm,
      padding: space.md,
      borderRadius: radius.card,
      backgroundColor: colors.hero,
    },
    summaryTop: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    selectAll: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 9,
    },
    progressTrack: {
      height: 4,
      marginTop: space.md,
      overflow: "hidden",
      borderRadius: radius.pill,
      backgroundColor: colors.heroMuted,
    },
    progressFill: {
      height: "100%",
      borderRadius: radius.pill,
      backgroundColor: colors.coral,
    },
    primary: {
      minHeight: 46,
      marginTop: space.md,
      borderRadius: radius.pill,
      backgroundColor: colors.tide,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 7,
    },
    primaryText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 11,
    },
    disabled: { opacity: 0.45 },
    row: {
      minHeight: 72,
      paddingVertical: space.md,
      paddingHorizontal: space.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.mist,
      backgroundColor: colors.surface,
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
    },
    rowError: { backgroundColor: colors.coralSoft },
    checkbox: { width: 34, flexShrink: 0, alignItems: "flex-start" },
    rowCopy: { flex: 1, minWidth: 0 },
    rowTop: { flexDirection: "row", alignItems: "center", gap: 6 },
    rowTitle: {
      flex: 1,
      minWidth: 0,
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 10,
    },
    tag: {
      flexShrink: 0,
      borderRadius: radius.pill,
      paddingHorizontal: 7,
      paddingVertical: 2,
      backgroundColor: colors.tideSoft,
    },
    tagText: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 7,
    },
    feeTag: { backgroundColor: colors.coralSoft },
    feeText: { color: colors.coral },
    inlineError: {
      color: colors.coral,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 8,
      lineHeight: 12,
      marginTop: 2,
    },
    amountCopy: {
      maxWidth: "34%",
      flexShrink: 0,
      marginLeft: space.sm,
      alignItems: "flex-end",
      gap: 5,
    },
    rowAmount: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 9,
      fontVariant: ["tabular-nums"],
    },
    income: { color: colors.tide },
    history: { marginTop: space.xl },
    batchRow: {
      minHeight: 64,
      paddingVertical: space.sm,
      borderBottomWidth: 1,
      borderBottomColor: colors.mist,
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
    },
    batchCopy: { flex: 1, minWidth: 0 },
    undo: {
      minHeight: 34,
      paddingHorizontal: space.md,
      borderRadius: radius.pill,
      backgroundColor: colors.coralSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    undoText: {
      color: colors.coral,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 9,
    },
    undone: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 9,
    },
    hint: {
      marginTop: space.xl,
      padding: space.lg,
      borderRadius: radius.card,
      backgroundColor: colors.tideSoft,
      flexDirection: "row",
      gap: space.sm,
    },
    hintText: {
      flex: 1,
      minWidth: 0,
      color: colors.ink,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      lineHeight: 15,
    },
  });

const localIsoDate = () => {
  const value = new Date();
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, "0")}-${String(value.getDate()).padStart(2, "0")}`;
};
