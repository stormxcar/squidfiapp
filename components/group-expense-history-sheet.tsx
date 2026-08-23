import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, RefreshControl, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { DateRangePicker, formatDisplayDate, type DateRangeValue } from "@/components/date-range-picker";
import { GroupExpenseSheet, type GroupExpenseInitialValue, type GroupExpenseMember, type GroupExpensePayload } from "@/components/group-expense-sheet";
import { FinanceListSkeleton } from "@/components/skeleton";
import { useDialog } from "@/data/dialog-context";
import { useToast } from "@/data/toast-context";
import { formatMoney, formatVndInput, parseVndToMinor, vndInputError } from "@/domain/money";
import { mergeCursorPage } from "@/domain/group-expense-history";
import { supabase } from "@/lib/supabase";
import { radius, space, type AppColors } from "@/theme/tokens";
import { toVietnameseErrorMessage } from "@/lib/user-facing-error";
import { playSound } from "@/lib/sound-effects";

type ExpenseRow = { id: string; title: string; total_minor: number; paid_by: string; created_by: string | null; occurred_on: string; split_method: GroupExpensePayload["splitMethod"]; updated_at: string; split_count: number };
type ExpenseDetail = { expense: ExpenseRow; splits: { id: string; member_id: string; owed_minor: number }[] };
const PAGE_SIZE = 20;

export function GroupExpenseHistorySheet({ visible, groupId, members, currentUserId, currentRole, colors, onClose, onChanged }: { visible: boolean; groupId: string | null; members: GroupExpenseMember[]; currentUserId: string; currentRole: "owner" | "admin" | "member" | "viewer" | null; colors: AppColors; onClose: () => void; onChanged: () => Promise<void> }) {
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  const { showDialog } = useDialog();
  const { showToast } = useToast();
  const [rows, setRows] = useState<ExpenseRow[]>([]);
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [paidBy, setPaidBy] = useState<string | null>(null);
  const [range, setRange] = useState<DateRangeValue>({ start: null, end: null });
  const [minAmount, setMinAmount] = useState("");
  const [maxAmount, setMaxAmount] = useState("");
  const [appliedMinAmount, setAppliedMinAmount] = useState("");
  const [appliedMaxAmount, setAppliedMaxAmount] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<ExpenseDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editing, setEditing] = useState<ExpenseDetail | null>(null);
  const requestId = useRef(0);
  const rowsRef = useRef<ExpenseRow[]>([]);

  useEffect(() => { const timer = setTimeout(() => setDebouncedSearch(search.trim()), 320); return () => clearTimeout(timer); }, [search]);
  const minError = minAmount ? vndInputError(minAmount) : null;
  const maxError = maxAmount ? vndInputError(maxAmount) : null;
  const invalidRange = !minError && !maxError && minAmount && maxAmount && safeMinor(minAmount) > safeMinor(maxAmount) ? "Số tiền tối thiểu phải nhỏ hơn tối đa." : null;
  const activeFilterCount = Number(Boolean(paidBy)) + Number(Boolean(range.start || range.end)) + Number(Boolean(minAmount || maxAmount));

  const load = useCallback(async (reset: boolean) => {
    if (!groupId || minError || maxError || invalidRange) return;
    const currentRequest = ++requestId.current;
    if (reset) setLoading(true); else setLoadingMore(true);
    setError(null);
    const cursor = reset ? null : rowsRef.current.at(-1) ?? null;
    const { data, error: rpcError } = await supabase.rpc("list_group_expenses", {
      p_group_id: groupId,
      p_search: debouncedSearch || null,
      p_paid_by: paidBy,
      p_date_start: range.start,
      p_date_end: range.end,
      p_amount_min: appliedMinAmount ? safeMinor(appliedMinAmount) : null,
      p_amount_max: appliedMaxAmount ? safeMinor(appliedMaxAmount) : null,
      p_cursor_occurred_on: cursor?.occurred_on ?? null,
      p_cursor_id: cursor?.id ?? null,
      p_limit: PAGE_SIZE,
    });
    if (currentRequest !== requestId.current) return;
    if (rpcError) setError(toVietnameseErrorMessage(rpcError, "Chưa thể tải lịch sử chi phí nhóm."));
    else {
      const page = ((data ?? []) as ExpenseRow[]).map((item) => ({ ...item, total_minor: Number(item.total_minor), split_count: Number(item.split_count) }));
      setRows((current) => {
        const next = mergeCursorPage(current, page, reset);
        rowsRef.current = next;
        return next;
      });
      setHasMore(page.length === PAGE_SIZE);
    }
    setLoading(false); setLoadingMore(false); setRefreshing(false);
  }, [appliedMaxAmount, appliedMinAmount, debouncedSearch, groupId, invalidRange, maxError, minError, paidBy, range.end, range.start]);

  useEffect(() => { if (visible && groupId) void load(true); }, [groupId, load, visible]); // Amount filters apply after editing finishes.
  const applyAmountFilters = () => { if (!minError && !maxError && !invalidRange) { setAppliedMinAmount(minAmount); setAppliedMaxAmount(maxAmount); } };
  const resetFilters = () => { setPaidBy(null); setRange({ start: null, end: null }); setMinAmount(""); setMaxAmount(""); setAppliedMinAmount(""); setAppliedMaxAmount(""); };
  const openDetail = async (row: ExpenseRow) => {
    setDetailLoading(true); setDetail({ expense: row, splits: [] });
    const { data, error: rpcError } = await supabase.rpc("get_group_expense_details", { p_expense_id: row.id });
    setDetailLoading(false);
    if (rpcError) { setDetail(null); showToast(rpcError.message, "error"); return; }
    setDetail(data as ExpenseDetail);
  };
  const saveEdit = async (payload: GroupExpensePayload) => {
    if (!editing) return;
    const { error: rpcError } = await supabase.rpc("update_group_expense_with_splits", {
      p_expense_id: editing.expense.id,
      p_expected_updated_at: editing.expense.updated_at,
      p_title: payload.title,
      p_total_minor: payload.totalMinor,
      p_paid_by: payload.paidBy,
      p_occurred_on: payload.occurredOn,
      p_split_method: payload.splitMethod,
      p_splits: payload.splits.map((item) => ({ member_id: item.memberId, owed_minor: item.owedMinor })),
    });
    if (rpcError) throw rpcError;
    setEditing(null); setDetail(null); await Promise.all([load(true), onChanged()]);
    showToast("Đã cập nhật chi phí nhóm.", "success");
  };
  const deleteExpense = (expense: ExpenseRow) => showDialog({
    title: "Xóa chi phí nhóm?", message: `${expense.title} · ${formatMoney(expense.total_minor)}. Bạn có thể hoàn tác ngay sau khi xóa.`, tone: "danger", icon: "trash-outline",
    actions: [{ label: "Giữ lại", variant: "secondary" }, { label: "Xóa chi phí", variant: "danger", onPress: async () => {
      const { data: snapshot, error: rpcError } = await supabase.rpc("delete_group_expense", { p_expense_id: expense.id, p_expected_updated_at: expense.updated_at });
      if (rpcError) { showToast(rpcError.message, "error"); return; }
      setDetail(null); setRows((current) => { const next = current.filter((item) => item.id !== expense.id); rowsRef.current = next; return next; }); await onChanged();
      showToast("Đã xóa chi phí nhóm.", "success", 6000, { label: "Hoàn tác", onPress: () => { void supabase.rpc("restore_group_expense", { p_snapshot: snapshot }).then(async ({ error: restoreError }) => { if (restoreError) showToast(restoreError.message, "error"); else { await Promise.all([load(true), onChanged()]); showToast("Đã khôi phục chi phí.", "success"); } }); } });
    } }],
  });
  const editInitial = editing ? toInitialValue(editing) : null;

  return <>
    <Modal transparent visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView edges={["bottom"]} style={[styles.overlay, { backgroundColor: colors.overlay }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={[styles.sheet, { backgroundColor: colors.paper }]}>
          <View style={[styles.handle, { backgroundColor: colors.mist }]} />
          <View style={styles.header}><View style={styles.headerCopy}><Text style={[styles.title, { color: colors.ink }]}>Lịch sử chi phí</Text><Text style={[styles.subtitle, { color: colors.inkMuted }]}>Tải từng 20 khoản · chạm để xem phần chia</Text></View><Pressable accessibilityRole="button" onPress={onClose} style={styles.iconButton}><Ionicons name="close" size={22} color={colors.ink} /></Pressable></View>
          <View style={styles.toolbar}><View style={[styles.search, { backgroundColor: colors.surface, borderColor: colors.mist }]}><Ionicons name="search-outline" size={18} color={colors.inkMuted} /><TextInput value={search} onChangeText={setSearch} placeholder="Tìm nội dung chi phí" placeholderTextColor={colors.inkMuted} style={[styles.searchInput, { color: colors.ink }]} />{search ? <Pressable onPress={() => setSearch("")}><Ionicons name="close-circle" size={18} color={colors.inkMuted} /></Pressable> : null}</View><Pressable accessibilityRole="button" onPress={() => setFiltersOpen((value) => !value)} style={[styles.filterButton, { backgroundColor: activeFilterCount ? colors.tide : colors.surface, borderColor: activeFilterCount ? colors.tide : colors.mist }]}><Ionicons name="options-outline" size={19} color={activeFilterCount ? colors.white : colors.ink} />{activeFilterCount ? <View style={styles.badge}><Text style={[styles.badgeText, { color: colors.tide }]}>{activeFilterCount}</Text></View> : null}</Pressable></View>
          {filtersOpen ? <View style={[styles.filters, { borderColor: colors.mist }]}><FlatList horizontal data={[{ id: null, name: "Tất cả" }, ...members]} keyExtractor={(item) => item.id ?? "all"} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips} renderItem={({ item }) => <Pressable onPress={() => setPaidBy(item.id)} style={[styles.chip, { borderColor: paidBy === item.id ? colors.tide : colors.mist, backgroundColor: paidBy === item.id ? colors.tideSoft : colors.surface }]}><Text numberOfLines={1} style={[styles.chipText, { color: paidBy === item.id ? colors.tide : colors.inkMuted }]}>{item.name}</Text></Pressable>} /><Pressable onPress={() => setDateOpen(true)} style={[styles.dateButton, { backgroundColor: colors.surface, borderColor: colors.mist }]}><Ionicons name="calendar-outline" size={17} color={colors.tide} /><Text numberOfLines={1} style={[styles.dateText, { color: colors.ink }]}>{range.start ? `${formatDisplayDate(range.start)} — ${formatDisplayDate(range.end ?? range.start)}` : "Chọn khoảng ngày"}</Text><Ionicons name="chevron-forward" size={17} color={colors.inkMuted} /></Pressable><View style={styles.amountRow}><AmountFilter label="Từ" value={minAmount} onChange={setMinAmount} onEnd={applyAmountFilters} colors={colors} error={minError} /><AmountFilter label="Đến" value={maxAmount} onChange={setMaxAmount} onEnd={applyAmountFilters} colors={colors} error={maxError} /></View>{invalidRange ? <Text style={[styles.inlineError, { color: colors.coral }]}>{invalidRange}</Text> : null}<View style={styles.filterFooter}><Pressable onPress={resetFilters}><Text style={[styles.resetText, { color: colors.inkMuted }]}>Đặt lại</Text></Pressable><Pressable disabled={Boolean(minError || maxError || invalidRange)} onPress={applyAmountFilters} style={[styles.applyButton, { backgroundColor: colors.tide }, (minError || maxError || invalidRange) && styles.disabled]}><Text style={styles.applyText}>Áp dụng</Text></Pressable></View></View> : null}
          {loading ? <View style={styles.loading}><FinanceListSkeleton rows={6} /></View> : error ? <View style={styles.state}><Ionicons name="cloud-offline-outline" size={28} color={colors.coral} /><Text style={[styles.stateTitle, { color: colors.ink }]}>Chưa tải được lịch sử</Text><Text style={[styles.stateBody, { color: colors.inkMuted }]}>{error}</Text><Pressable onPress={() => void load(true)} style={[styles.retry, { backgroundColor: colors.tide }]}><Text style={styles.retryText}>Thử lại</Text></Pressable></View> : <FlatList data={rows} keyExtractor={(item) => item.id} style={styles.list} contentContainerStyle={[styles.listContent, !rows.length && styles.emptyContent]} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { playSound("refresh"); setRefreshing(true); void load(true); }} tintColor={colors.tide} />} onEndReachedThreshold={0.35} onEndReached={() => { if (hasMore && !loadingMore) void load(false); }} ListEmptyComponent={<View style={styles.state}><Ionicons name="receipt-outline" size={28} color={colors.tide} /><Text style={[styles.stateTitle, { color: colors.ink }]}>Chưa có khoản phù hợp</Text><Text style={[styles.stateBody, { color: colors.inkMuted }]}>Thử bỏ bộ lọc hoặc thêm chi phí nhóm mới.</Text></View>} ListFooterComponent={loadingMore ? <ActivityIndicator style={styles.footerLoader} color={colors.tide} /> : rows.length ? <Text style={[styles.endText, { color: colors.inkMuted }]}>{hasMore ? "Kéo tiếp để tải thêm" : "Đã tải hết lịch sử"}</Text> : null} renderItem={({ item }) => <ExpenseItem item={item} payer={memberName(members, item.paid_by)} colors={colors} onPress={() => void openDetail(item)} />} />}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </Modal>
    <ExpenseDetailModal detail={detail} loading={detailLoading} canManage={Boolean(detail && (currentRole === "owner" || currentRole === "admin" || detail.expense.created_by === currentUserId))} members={members} colors={colors} onClose={() => setDetail(null)} onEdit={() => { if (detail) { setEditing(detail); setDetail(null); } }} onDelete={() => detail && deleteExpense(detail.expense)} />
    <GroupExpenseSheet visible={Boolean(editing)} initialValue={editInitial} members={members} colors={colors} onClose={() => setEditing(null)} onSubmit={saveEdit} />
    <DateRangePicker visible={dateOpen} value={range} onApply={setRange} onClose={() => setDateOpen(false)} />
  </>;
}

function ExpenseItem({ item, payer, colors, onPress }: { item: ExpenseRow; payer: string; colors: AppColors; onPress: () => void }) { return <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [styles.row, { borderBottomColor: colors.mist }, pressed && styles.pressed]}><View style={[styles.rowIcon, { backgroundColor: colors.tideSoft }]}><Ionicons name="receipt-outline" size={19} color={colors.tide} /></View><View style={styles.rowCopy}><Text numberOfLines={1} style={[styles.rowTitle, { color: colors.ink }]}>{item.title}</Text><Text numberOfLines={1} style={[styles.rowMeta, { color: colors.inkMuted }]}>{payer} · {formatDisplayDate(item.occurred_on)} · {splitLabel(item.split_method)}</Text></View><View style={styles.rowEnd}><Text numberOfLines={1} adjustsFontSizeToFit style={[styles.rowAmount, { color: colors.ink }]}>{formatMoney(item.total_minor)}</Text><Text style={[styles.rowSplits, { color: colors.inkMuted }]}>{item.split_count} phần chia</Text></View></Pressable>; }

function ExpenseDetailModal({ detail, loading, canManage, members, colors, onClose, onEdit, onDelete }: { detail: ExpenseDetail | null; loading: boolean; canManage: boolean; members: GroupExpenseMember[]; colors: AppColors; onClose: () => void; onEdit: () => void; onDelete: () => void }) { return <Modal transparent visible={Boolean(detail)} animationType="fade" onRequestClose={onClose}><SafeAreaView style={[styles.detailOverlay, { backgroundColor: colors.overlay }]}><Pressable style={StyleSheet.absoluteFill} onPress={onClose} /><View style={[styles.detailCard, { backgroundColor: colors.surface, borderColor: colors.mist }]}>{loading || !detail ? <FinanceListSkeleton rows={4} /> : <><View style={styles.detailHeader}><View style={styles.headerCopy}><Text style={[styles.detailTitle, { color: colors.ink }]}>{detail.expense.title}</Text><Text style={[styles.subtitle, { color: colors.inkMuted }]}>{memberName(members, detail.expense.paid_by)} đã trả · {formatDisplayDate(detail.expense.occurred_on)}</Text></View><Pressable onPress={onClose} style={styles.iconButton}><Ionicons name="close" size={21} color={colors.ink} /></Pressable></View><Text style={[styles.detailAmount, { color: colors.tide }]}>{formatMoney(detail.expense.total_minor)}</Text><View style={styles.detailSection}><Text style={[styles.detailLabel, { color: colors.inkMuted }]}>PHÂN BỔ · {splitLabel(detail.expense.split_method).toUpperCase()}</Text>{detail.splits.map((split, index) => <View key={split.id} style={[styles.splitRow, index > 0 && { borderTopColor: colors.mist, borderTopWidth: 1 }]}><Text numberOfLines={1} style={[styles.splitName, { color: colors.ink }]}>{memberName(members, split.member_id)}</Text><Text style={[styles.splitAmount, { color: colors.ink }]}>{formatMoney(split.owed_minor)}</Text></View>)}</View>{canManage ? <View style={styles.detailActions}><Pressable onPress={onDelete} style={[styles.secondaryAction, { borderColor: colors.coralSoft }]}><Ionicons name="trash-outline" size={18} color={colors.coral} /><Text style={[styles.secondaryText, { color: colors.coral }]}>Xóa</Text></Pressable><Pressable onPress={onEdit} style={[styles.primaryAction, { backgroundColor: colors.tide }]}><Ionicons name="create-outline" size={18} color={colors.white} /><Text style={styles.primaryText}>Sửa chi phí</Text></Pressable></View> : <Text style={[styles.readonly, { color: colors.inkMuted }]}>Bạn có quyền xem khoản chi này.</Text>}</>}</View></SafeAreaView></Modal>; }

function AmountFilter({ label, value, onChange, onEnd, colors, error }: { label: string; value: string; onChange: (value: string) => void; onEnd: () => void; colors: AppColors; error: string | null }) { return <View style={styles.amountField}><Text style={[styles.amountLabel, { color: colors.inkMuted }]}>{label}</Text><TextInput value={value} onChangeText={(input) => onChange(formatVndInput(input))} onEndEditing={onEnd} keyboardType="numeric" placeholder="0" placeholderTextColor={colors.inkMuted} style={[styles.amountInput, { color: colors.ink, backgroundColor: colors.surface, borderColor: error ? colors.coral : colors.mist }]} />{error ? <Text numberOfLines={2} style={[styles.amountError, { color: colors.coral }]}>{error}</Text> : null}</View>; }
function memberName(members: GroupExpenseMember[], id: string) { return members.find((member) => member.id === id)?.name ?? "Thành viên"; }
function splitLabel(method: ExpenseRow["split_method"]) { return method === "equal" ? "Chia đều" : method === "percentage" ? "Theo phần trăm" : "Tùy chỉnh"; }
function safeMinor(value: string) { try { return value ? parseVndToMinor(value) : 0; } catch { return 0; } }
function toInitialValue(detail: ExpenseDetail): GroupExpenseInitialValue { return { title: detail.expense.title, totalMinor: detail.expense.total_minor, paidBy: detail.expense.paid_by, occurredOn: detail.expense.occurred_on, splitMethod: detail.expense.split_method, splits: detail.splits.map((split) => ({ memberId: split.member_id, owedMinor: split.owed_minor })) }; }

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" }, sheet: { width: "100%", height: "94%", borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: "hidden" }, handle: { width: 42, height: 4, borderRadius: radius.pill, alignSelf: "center", marginTop: space.sm }, header: { minHeight: 70, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center" }, headerCopy: { flex: 1, minWidth: 0, paddingRight: space.md }, title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 19 }, subtitle: { fontFamily: "BeVietnamPro_400Regular", fontSize: 10, marginTop: 3 }, iconButton: { width: 42, height: 42, flexShrink: 0, borderRadius: 21, alignItems: "center", justifyContent: "center" }, toolbar: { paddingHorizontal: space.lg, paddingBottom: space.md, flexDirection: "row", alignItems: "center", gap: space.sm }, search: { flex: 1, minWidth: 0, minHeight: 48, borderWidth: 1, borderRadius: radius.field, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", gap: space.sm }, searchInput: { flex: 1, minWidth: 0, fontFamily: "BeVietnamPro_400Regular", fontSize: 11 }, filterButton: { width: 48, height: 48, borderWidth: 1, flexShrink: 0, borderRadius: radius.field, alignItems: "center", justifyContent: "center" }, badge: { position: "absolute", right: 4, top: 4, minWidth: 16, height: 16, paddingHorizontal: 3, borderRadius: 8, backgroundColor: "#fff", alignItems: "center", justifyContent: "center" }, badgeText: { fontFamily: "BeVietnamPro_700Bold", fontSize: 8 }, filters: { borderTopWidth: 1, borderBottomWidth: 1, paddingVertical: space.md, gap: space.md }, chips: { paddingHorizontal: space.lg, gap: space.sm }, chip: { maxWidth: 150, height: 36, borderWidth: 1, borderRadius: radius.pill, paddingHorizontal: space.md, justifyContent: "center" }, chipText: { fontFamily: "BeVietnamPro_500Medium", fontSize: 10 }, dateButton: { marginHorizontal: space.lg, minHeight: 48, borderWidth: 1, borderRadius: radius.field, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center", gap: space.sm }, dateText: { flex: 1, minWidth: 0, fontFamily: "BeVietnamPro_500Medium", fontSize: 10 }, amountRow: { paddingHorizontal: space.lg, flexDirection: "row", alignItems: "flex-start", gap: space.sm }, amountField: { flex: 1, minWidth: 0 }, amountLabel: { fontFamily: "BeVietnamPro_500Medium", fontSize: 9, marginBottom: 5 }, amountInput: { width: "100%", height: 44, borderWidth: 1, borderRadius: radius.field, paddingHorizontal: space.md, fontFamily: "BeVietnamPro_500Medium", fontSize: 11 }, amountError: { fontFamily: "BeVietnamPro_400Regular", fontSize: 8, lineHeight: 12, marginTop: 4 }, inlineError: { paddingHorizontal: space.lg, fontFamily: "BeVietnamPro_400Regular", fontSize: 9 }, filterFooter: { paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", justifyContent: "space-between" }, resetText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 }, applyButton: { minWidth: 100, height: 40, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" }, applyText: { color: "#fff", fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 }, disabled: { opacity: 0.45 }, loading: { paddingHorizontal: space.lg, paddingTop: space.md }, list: { flex: 1 }, listContent: { paddingHorizontal: space.lg, paddingBottom: space.xxl }, emptyContent: { flexGrow: 1, justifyContent: "center" }, row: { width: "100%", minHeight: 76, borderBottomWidth: 1, flexDirection: "row", flexWrap: "nowrap", alignItems: "center" }, rowIcon: { width: 42, height: 42, flexShrink: 0, borderRadius: 21, alignItems: "center", justifyContent: "center" }, rowCopy: { flex: 1, minWidth: 0, marginLeft: space.md, paddingRight: space.sm }, rowTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }, rowMeta: { fontFamily: "BeVietnamPro_400Regular", fontSize: 8, marginTop: 4 }, rowEnd: { width: 96, flexShrink: 0, alignItems: "flex-end" }, rowAmount: { width: "100%", fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10, textAlign: "right", fontVariant: ["tabular-nums"] }, rowSplits: { fontFamily: "BeVietnamPro_400Regular", fontSize: 8, marginTop: 4 }, pressed: { opacity: 0.7 }, state: { flex: 1, minHeight: 240, alignItems: "center", justifyContent: "center", padding: space.xl }, stateTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14, marginTop: space.md }, stateBody: { maxWidth: 280, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: space.xs }, retry: { minHeight: 42, borderRadius: radius.pill, paddingHorizontal: space.xl, alignItems: "center", justifyContent: "center", marginTop: space.lg }, retryText: { color: "#fff", fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 }, footerLoader: { padding: space.lg }, endText: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, textAlign: "center", padding: space.lg }, detailOverlay: { flex: 1, alignItems: "center", justifyContent: "center", padding: space.lg }, detailCard: { width: "100%", maxWidth: 390, maxHeight: "82%", borderWidth: 1, borderRadius: 24, padding: space.lg }, detailHeader: { flexDirection: "row", alignItems: "center" }, detailTitle: { fontFamily: "BeVietnamPro_700Bold", fontSize: 18 }, detailAmount: { fontFamily: "BeVietnamPro_700Bold", fontSize: 27, marginTop: space.xl, fontVariant: ["tabular-nums"] }, detailSection: { marginTop: space.xl }, detailLabel: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 8, letterSpacing: 1 }, splitRow: { minHeight: 46, flexDirection: "row", alignItems: "center" }, splitName: { flex: 1, minWidth: 0, fontFamily: "BeVietnamPro_500Medium", fontSize: 10 }, splitAmount: { flexShrink: 0, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 }, detailActions: { flexDirection: "row", gap: space.sm, marginTop: space.xl }, secondaryAction: { minWidth: 92, height: 48, borderWidth: 1, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs }, secondaryText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 }, primaryAction: { flex: 1, minWidth: 0, height: 48, borderRadius: radius.pill, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.sm }, primaryText: { color: "#fff", fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }, readonly: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, textAlign: "center", marginTop: space.xl },
});
