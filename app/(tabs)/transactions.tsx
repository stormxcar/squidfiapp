import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { formatMoney } from "@/domain/money";
import { useFinance } from "@/data/finance-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { SwipeToDelete } from "@/components/swipe-to-delete";
import { InfoButton } from "@/components/info-button";
import {
  DateRangePicker,
  type DateRangeValue,
} from "@/components/date-range-picker";
import {
  SelectionSheet,
  type SelectOption,
} from "@/components/selection-sheet";
import {
  TransactionFilterSheet,
  countActiveFilters,
  emptyTransactionFilters,
  type TransactionFilters,
} from "@/components/transaction-filter-sheet";
import { useTheme } from "@/theme/theme-context";
import { useBlocking } from "@/data/blocking-context";
import { useToast } from "@/data/toast-context";
import { ScreenHeader } from "@/components/ui";
import { FinanceListSkeleton } from "@/components/skeleton";
import { useDialog } from "@/data/dialog-context";

type SortValue = "newest" | "oldest" | "amountDesc" | "amountAsc" | "name";
const sortOptions: SelectOption<SortValue>[] = [
  {
    value: "newest",
    label: "Mới nhất trước",
    description: "Ưu tiên giao dịch gần đây",
    icon: "arrow-down-outline",
  },
  {
    value: "oldest",
    label: "Cũ nhất trước",
    description: "Xem lịch sử theo thứ tự thời gian",
    icon: "arrow-up-outline",
  },
  {
    value: "amountDesc",
    label: "Số tiền cao đến thấp",
    description: "So sánh theo giá trị tuyệt đối",
    icon: "trending-down-outline",
  },
  {
    value: "amountAsc",
    label: "Số tiền thấp đến cao",
    description: "Đưa các khoản nhỏ lên trước",
    icon: "trending-up-outline",
  },
  {
    value: "name",
    label: "Tên A đến Z",
    description: "Sắp theo nội dung giao dịch",
    icon: "text-outline",
  },
];

export default function TransactionsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const {
    transactions,
    categories: financeCategories,
    accounts: financeAccounts,
    deleteTransaction,
    deleteTransactions,
    refresh,
    loadMore,
    hasMore,
    loadingMore,
    loading,
    setTransactionQuery,
    duplicateTransaction,
    restoreDeletedTransaction,
  } = useFinance();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [sort, setSort] = useState<SortValue>("newest");
  const [sortOpen, setSortOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const [dateOpen, setDateOpen] = useState(false);
  const [filters, setFilters] = useState<TransactionFilters>(
    emptyTransactionFilters,
  );
  const [pendingDateFilters, setPendingDateFilters] =
    useState<TransactionFilters>(emptyTransactionFilters);
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    const timeout = setTimeout(() => {
      setQuery(input);
    }, 300);
    return () => clearTimeout(timeout);
  }, [input]);
  const categories = useMemo(
    () => [...new Set(financeCategories.filter((item) => item.kind === "expense").map((item) => item.name))],
    [financeCategories],
  );
  const accounts = useMemo(
    () => [...new Set(financeAccounts.map((item) => item.name))],
    [financeAccounts],
  );
  useEffect(() => {
    setTransactionQuery((current) => ({ ...current, search: query.trim() || undefined }));
  }, [query, setTransactionQuery]);
  useEffect(() => () => setTransactionQuery({}), [setTransactionQuery]);
  const filtered = useMemo(() => {
    return [...transactions].sort((left, right) => {
      if (sort === "oldest")
        return left.occurredOn.localeCompare(right.occurredOn);
      if (sort === "amountDesc")
        return Math.abs(right.amount) - Math.abs(left.amount);
      if (sort === "amountAsc")
        return Math.abs(left.amount) - Math.abs(right.amount);
      if (sort === "name") return left.title.localeCompare(right.title, "vi");
      return right.occurredOn.localeCompare(left.occurredOn);
    });
  }, [sort, transactions]);
  const visible = filtered;
  const filterCount = countActiveFilters(filters);
  const totalExpense = filtered.reduce(
    (total, item) => total + (item.amount < 0 ? Math.abs(item.amount) : 0),
    0,
  );
  const onRefresh = async () => {
    setRefreshing(true);
    try {
      await refresh();
    } finally {
      setRefreshing(false);
    }
  };
  const clearFilters = () => {
    setFilters(emptyTransactionFilters);
    setTransactionQuery((current) => ({ search: current.search }));
  };
  const openDate = (draft: TransactionFilters) => {
    setPendingDateFilters(draft);
    setFilterOpen(false);
    setDateOpen(true);
  };
  const applyDate = (dateRange: DateRangeValue) => {
    setPendingDateFilters((current) => {
      const next = { ...current, dateRange };
      setFilters(next);
      return next;
    });
  };
  const toggleSelected = (id: string) => setSelectedIds((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const selectAllVisible = () => setSelectedIds((current) => current.size === visible.length ? new Set() : new Set(visible.map((item) => item.id)));
  const clearSelection = () => { setSelectedIds(new Set()); setSelectionMode(false); };
  const confirmBulkDelete = () => {
    const count = selectedIds.size;
    if (!count) return;
    showDialog({
      title: `Xóa ${count} giao dịch?`,
      message: "Các giao dịch được chọn sẽ bị xóa. Thao tác này có thể bao gồm cả cặp chuyển khoản.",
      tone: "danger",
      icon: "trash-outline",
      actions: [
        { label: "Hủy", variant: "secondary" },
        { label: "Xóa tất cả", variant: "danger", onPress: () => void runBlocking(() => deleteTransactions([...selectedIds]), "Đang xóa giao dịch").then(() => { showToast(`Đã xóa ${count} giao dịch.`, "success"); clearSelection(); }).catch((error) => showDialog({ title: "Chưa thể xóa", message: error instanceof Error ? error.message : "Vui lòng thử lại.", tone: "danger", icon: "trash-outline" })) },
      ],
    });
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScreenHeader inset spacing="sm" title="Giao dịch" subtitle={`${filtered.length} kết quả trong lịch sử`} right={<Pressable
          accessibilityRole="button"
          accessibilityLabel="Thêm giao dịch"
          onPress={() => router.push("/add-transaction")}
          style={styles.add}
        >
          <Ionicons name="add" size={25} color={colors.white} />
        </Pressable>} />
      <View style={styles.search}>
        <Ionicons name="search-outline" size={19} color={colors.inkMuted} />
        <TextInput
          value={input}
          onChangeText={setInput}
          placeholder="Tìm nội dung, danh mục, tài khoản"
          placeholderTextColor={colors.inkMuted}
          style={styles.input}
          accessibilityLabel="Tìm giao dịch"
        />
        {input ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Xóa từ khóa"
            onPress={() => setInput("")}
          >
            <Ionicons name="close-circle" size={20} color={colors.inkMuted} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.tools}>
        <Pressable accessibilityRole="button" accessibilityLabel="Chọn nhiều giao dịch" onPress={() => setSelectionMode((current) => !current)} style={[styles.iconTool, { backgroundColor: selectionMode ? colors.tideSoft : colors.surface, borderColor: selectionMode ? colors.tide : colors.mist }]}><Ionicons name={selectionMode ? "checkmark-circle" : "checkmark-circle-outline"} size={18} color={selectionMode ? colors.tide : colors.ink} /></Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setFilterOpen(true)}
          style={[
            styles.toolButton,
            {
              backgroundColor: filterCount ? colors.tideSoft : colors.surface,
              borderColor: filterCount ? colors.tide : colors.mist,
            },
          ]}
        >
          <Ionicons
            name="options-outline"
            size={18}
            color={filterCount ? colors.tide : colors.ink}
          />
          <Text
            style={[
              styles.toolText,
              { color: filterCount ? colors.tide : colors.ink },
            ]}
          >
            Bộ lọc
          </Text>
          {filterCount ? (
            <View style={[styles.badge, { backgroundColor: colors.tide }]}>
              <Text style={[styles.badgeText, { color: colors.white }]}>
                {filterCount}
              </Text>
            </View>
          ) : null}
        </Pressable>
        <Pressable
          accessibilityRole="button"
          onPress={() => setSortOpen(true)}
          style={[
            styles.toolButton,
            { backgroundColor: colors.surface, borderColor: colors.mist },
          ]}
        >
          <Ionicons name="swap-vertical-outline" size={18} color={colors.ink} />
          <Text style={[styles.toolText, { color: colors.ink }]}>Sắp xếp</Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Làm mới giao dịch"
          disabled={refreshing}
          onPress={() => void onRefresh()}
          style={[
            styles.refreshButton,
            { backgroundColor: colors.surface, borderColor: colors.mist },
          ]}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color={colors.tide} />
          ) : (
            <Ionicons name="refresh" size={20} color={colors.tide} />
          )}
        </Pressable>
      </View>
      {selectionMode ? <View style={[styles.bulkBar, { backgroundColor: colors.tideSoft }]}><View style={styles.bulkCopy}><Text style={[styles.bulkTitle, { color: colors.tide }]}>{selectedIds.size ? `Đã chọn ${selectedIds.size}` : "Chọn giao dịch"}</Text><Text style={[styles.bulkHint, { color: colors.inkMuted }]}>Có thể xử lý nhiều giao dịch cùng lúc</Text></View><Pressable accessibilityRole="button" onPress={selectAllVisible}><Text style={[styles.bulkAction, { color: colors.tide }]}>{selectedIds.size === visible.length && visible.length ? "Bỏ chọn" : "Chọn tất cả"}</Text></Pressable>{selectedIds.size ? <Pressable accessibilityRole="button" onPress={confirmBulkDelete} style={[styles.bulkDelete, { backgroundColor: colors.coral }]}><Ionicons name="trash-outline" size={17} color={colors.white} /></Pressable> : null}</View> : null}
      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.content}
        initialNumToRender={12}
        maxToRenderPerBatch={10}
        updateCellsBatchingPeriod={50}
        windowSize={7}
        removeClippedSubviews
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.tide}
          />
        }
        onEndReached={() => {
          if (hasMore && !loadingMore) void loadMore();
        }}
        onEndReachedThreshold={0.35}
        ListHeaderComponent={
          <>
            {filterCount ? (
              <View
                style={[
                  styles.activeFilter,
                  { backgroundColor: colors.tideSoft },
                ]}
              >
                <View>
                  <Text
                    style={[styles.activeFilterTitle, { color: colors.tide }]}
                  >
                    {filterCount} bộ lọc đang áp dụng
                  </Text>
                  <Text
                    style={[
                      styles.activeFilterBody,
                      { color: colors.inkMuted },
                    ]}
                  >
                    Kết quả và tổng chi đã được tính lại
                  </Text>
                </View>
                <Pressable accessibilityRole="button" onPress={clearFilters}>
                  <Text style={[styles.clearText, { color: colors.tide }]}>
                    Xóa lọc
                  </Text>
                </Pressable>
              </View>
            ) : null}
            <View style={styles.summary}>
              <View>
                <Text style={styles.summaryLabel}>Tổng chi theo kết quả</Text>
                <Text style={styles.summaryValue}>
                  {formatMoney(totalExpense)}
                </Text>
              </View>
              <View style={styles.summaryRight}>
                <Text style={styles.summaryLabel}>Đang sắp xếp</Text>
                <Text style={styles.sortValue}>
                  {sortOptions.find((item) => item.value === sort)?.label}
                </Text>
              </View>
            </View>
            <View style={styles.dateRow}>
              <Text style={styles.date}>DANH SÁCH</Text>
              <InfoButton
                title="Quản lý giao dịch"
                body="Dùng bộ lọc cho loại, danh mục, tài khoản, số tiền và khoảng ngày. Vuốt trái một dòng để xóa."
              />
            </View>
          </>
        }
        renderItem={({ item, index }) => (
          <SwipeToDelete
            label={item.title}
            onDelete={() => void runBlocking(() => deleteTransaction(item.id), "Đang xóa giao dịch").then(() => showToast(item.transferPairId ? "Đã xóa cặp chuyển khoản." : "Đã xóa giao dịch.", "success", item.transferPairId ? 2600 : 5000, item.transferPairId ? undefined : { label: "Hoàn tác", onPress: () => void runBlocking(() => restoreDeletedTransaction(item), "Đang hoàn tác").then(() => showToast("Đã khôi phục giao dịch.", "success")).catch((error) => showToast(error instanceof Error ? error.message : "Chưa thể hoàn tác.", "error")) })).catch((error) => showDialog({ title: "Chưa thể xóa", message: error instanceof Error ? error.message : "Vui lòng thử lại.", tone: "danger", icon: "trash-outline" }))}
          >
            <View style={[styles.row, styles.list, index > 0 && styles.border]}>
              {selectionMode ? <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: selectedIds.has(item.id) }} onPress={() => toggleSelected(item.id)} style={styles.selectBox}><Ionicons name={selectedIds.has(item.id) ? "checkmark-circle" : "ellipse-outline"} size={22} color={selectedIds.has(item.id) ? colors.tide : colors.inkMuted} /></Pressable> : null}
              <View style={styles.icon}>
                <Ionicons
                  name={item.icon as keyof typeof Ionicons.glyphMap}
                  size={20}
                  color={colors.tide}
                />
              </View>
              <View style={styles.body}>
                <Text style={styles.name}>{item.title}</Text>
                <Text style={styles.meta}>
                  {item.category} · {item.account}
                </Text>
                <Text style={styles.dateMeta}>{item.date}</Text>
              </View>
              <Text style={[styles.amount, item.amount > 0 && styles.income]}>
                {item.amount > 0 ? "+" : "-"}
                {formatMoney(item.amount)}
              </Text>
              <Pressable accessibilityRole="button" accessibilityLabel="Nhân bản giao dịch" onPress={() => { if (item.kind === "transfer") { showToast("Không nhân bản trực tiếp giao dịch chuyển khoản.", "info"); return; } void runBlocking(() => duplicateTransaction(item.id), "Đang nhân bản giao dịch").then(() => showToast("Đã tạo bản sao giao dịch.", "success")).catch((error) => showToast(error instanceof Error ? error.message : "Chưa thể nhân bản.", "error")); }} hitSlop={8} style={styles.duplicate}><Ionicons name="copy-outline" size={16} color={colors.tide} /></Pressable>
            </View>
          </SwipeToDelete>
        )}
        ListFooterComponent={
          hasMore ? (
            <View style={styles.footer}>
              {loadingMore ? <ActivityIndicator size="small" color={colors.tide} /> : null}
              <Text style={styles.loadingMore}>{loadingMore ? "Đang tải thêm giao dịch" : "Cuộn để tải thêm"}</Text>
            </View>
          ) : null
        }
        ListEmptyComponent={loading ? <FinanceListSkeleton rows={6} /> :
          <View style={styles.noResult}>
            <View
              style={[styles.emptyIcon, { backgroundColor: colors.tideSoft }]}
            >
              <Ionicons name="filter-outline" size={23} color={colors.tide} />
            </View>
            <Text style={styles.name}>Không tìm thấy giao dịch</Text>
            <Text style={styles.emptyBody}>
              Đổi từ khóa hoặc đặt lại bộ lọc để xem thêm kết quả.
            </Text>
            {filterCount ? (
              <Pressable
                accessibilityRole="button"
                onPress={clearFilters}
                style={[styles.emptyButton, { backgroundColor: colors.tide }]}
              >
                <Text style={[styles.emptyButtonText, { color: colors.white }]}>
                  Đặt lại bộ lọc
                </Text>
              </Pressable>
            ) : null}
          </View>
        }
      />
      <SelectionSheet
        visible={sortOpen}
        title="Sắp xếp giao dịch"
        value={sort}
        options={sortOptions}
        onSelect={(value) => {
          setSort(value);
        }}
        onClose={() => setSortOpen(false)}
      />
      <TransactionFilterSheet
        visible={filterOpen}
        value={filters}
        categories={categories}
        accounts={accounts}
        onApply={(value) => {
          setFilters(value);
          const categoryId = value.category === "all" ? undefined : financeCategories.find((item) => item.name === value.category)?.id;
          const accountId = value.account === "all" ? undefined : financeAccounts.find((item) => item.name === value.account)?.id;
          setTransactionQuery((current) => ({
            ...current,
            search: query.trim() || undefined,
            kind: value.type === "all" ? undefined : value.type,
            categoryId,
            accountId,
            amountMin: value.amount === "between200And1m" ? 200000 : value.amount === "over1m" ? 1000000 : undefined,
            amountMax: value.amount === "under200" ? 199999 : value.amount === "between200And1m" ? 1000000 : undefined,
            dateStart: value.dateRange.start || undefined,
            dateEnd: value.dateRange.end || undefined,
          }));
        }}
        onOpenDate={openDate}
        onClose={() => setFilterOpen(false)}
      />
      <DateRangePicker
        visible={dateOpen}
        value={pendingDateFilters.dateRange}
        onApply={applyDate}
        onClose={() => {
          setDateOpen(false);
          setFilterOpen(true);
        }}
      />
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    header: {
      paddingHorizontal: space.lg,
      paddingTop: space.md,
      paddingBottom: space.md,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    title: {
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 27,
      letterSpacing: -0.8,
      color: colors.ink,
    },
    subtitle: {
      fontFamily: "BeVietnamPro_400Regular",
      color: colors.inkMuted,
      fontSize: 11,
      marginTop: 2,
    },
    add: {
      width: 46,
      height: 46,
      borderRadius: radius.pill,
      backgroundColor: colors.tide,
      alignItems: "center",
      justifyContent: "center",
    },
    search: {
      marginHorizontal: space.lg,
      height: 48,
      borderRadius: radius.field,
      backgroundColor: colors.surface,
      borderWidth: 1,
      borderColor: colors.mist,
      paddingHorizontal: space.md,
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
    },
    input: {
      flex: 1,
      fontFamily: "BeVietnamPro_400Regular",
      color: colors.ink,
      fontSize: 12,
    },
    tools: {
      width: "100%",
      flexDirection: "row",
      flexWrap: "nowrap",
      gap: space.sm,
      paddingHorizontal: space.lg,
      marginTop: space.sm,
    },
    iconTool: { width: 42, height: 42, flexShrink: 0, borderRadius: radius.pill, borderWidth: 1, alignItems: "center", justifyContent: "center" },
    toolButton: {
      flex: 1,
      minWidth: 0,
      height: 42,
      borderRadius: radius.pill,
      borderWidth: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
    },
    toolText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 },
    badge: {
      minWidth: 19,
      height: 19,
      borderRadius: radius.pill,
      paddingHorizontal: 5,
      alignItems: "center",
      justifyContent: "center",
    },
    badgeText: { fontFamily: "BeVietnamPro_700Bold", fontSize: 9 },
    refreshButton: {
      width: 42,
      flexShrink: 0,
      height: 42,
      borderRadius: radius.pill,
      borderWidth: 1,
      alignItems: "center",
      justifyContent: "center",
    },
    bulkBar: { marginHorizontal: space.lg, alignSelf: "stretch", marginTop: space.sm, minHeight: 58, borderRadius: radius.card, paddingHorizontal: space.md, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", gap: space.sm },
    bulkCopy: { flex: 1, minWidth: 0 },
    bulkTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
    bulkHint: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 },
    bulkAction: { flexShrink: 0, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 },
    bulkDelete: { width: 34, height: 34, flexShrink: 0, borderRadius: radius.pill, alignItems: "center", justifyContent: "center" },
    content: { padding: space.lg },
    activeFilter: {
      width: "100%",
      borderRadius: radius.card,
      padding: space.md,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      flexWrap: "nowrap",
      marginBottom: space.sm,
    },
    activeFilterTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
    activeFilterBody: {
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      marginTop: 2,
    },
    clearText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
    summary: {
      width: "100%",
      backgroundColor: colors.hero,
      borderRadius: radius.card,
      padding: space.lg,
      flexDirection: "row",
      justifyContent: "space-between",
      flexWrap: "nowrap",
    },
    summaryRight: { maxWidth: "46%", alignItems: "flex-end" },
    summaryLabel: {
      fontFamily: "BeVietnamPro_400Regular",
      color: colors.heroMuted,
      fontSize: 10,
    },
    summaryValue: {
      fontFamily: "BeVietnamPro_700Bold",
      color: colors.heroText,
      fontSize: 19,
      marginTop: 4,
      fontVariant: ["tabular-nums"],
    },
    sortValue: {
      fontFamily: "BeVietnamPro_600SemiBold",
      color: colors.tide,
      fontSize: 10,
      marginTop: 6,
      textAlign: "right",
    },
    dateRow: {
      width: "100%",
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      flexWrap: "nowrap",
      marginTop: space.xl,
      marginBottom: space.sm,
    },
    date: {
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 9,
      letterSpacing: 1.2,
      color: colors.inkMuted,
    },
    list: { width: "100%", backgroundColor: colors.surface, paddingHorizontal: space.lg },
    row: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: space.md,
    },
    border: { borderTopWidth: 1, borderTopColor: colors.mist },
    icon: {
      width: 42,
      height: 42,
      flexShrink: 0,
      borderRadius: radius.field,
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    selectBox: { width: 28, flexShrink: 0, alignItems: "flex-start", justifyContent: "center" },
    body: { flex: 1, minWidth: 0, marginLeft: space.md },
    name: {
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 12,
      color: colors.ink,
    },
    meta: {
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      color: colors.inkMuted,
      marginTop: 3,
    },
    dateMeta: {
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      color: colors.inkMuted,
      marginTop: 1,
    },
    amount: {
      flexShrink: 0,
      maxWidth: "40%",
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 11,
      color: colors.ink,
      fontVariant: ["tabular-nums"],
    },
    income: { color: colors.tide },
    duplicate: { marginLeft: space.sm, padding: 4 },
    noResult: {
      paddingVertical: 36,
      paddingHorizontal: space.xl,
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: radius.card,
    },
    emptyIcon: {
      width: 48,
      height: 48,
      borderRadius: radius.pill,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: space.md,
    },
    emptyBody: {
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 11,
      lineHeight: 17,
      color: colors.inkMuted,
      textAlign: "center",
      marginTop: space.xs,
    },
    emptyButton: {
      minHeight: 42,
      borderRadius: radius.pill,
      justifyContent: "center",
      paddingHorizontal: space.lg,
      marginTop: space.lg,
    },
    emptyButtonText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
    loadingMore: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 11,
      textAlign: "center",
      padding: space.lg,
    },
    footer: { alignItems: "center", justifyContent: "center", flexDirection: "row" },
  });
