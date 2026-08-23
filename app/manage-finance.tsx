import { useState } from "react";
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import {
  useFinance,
  type FinanceAccount,
  type FinanceCategory,
} from "@/data/finance-context";
import { AccountSheet, CategorySheet } from "@/components/finance-crud-sheets";
import {
  MerchantSheet,
  MergeCategorySheet,
  ReconcileAccountSheet,
} from "@/components/finance-advanced-sheets";
import { useBlocking } from "@/data/blocking-context";
import { useTheme } from "@/theme/theme-context";
import { playSound } from "@/lib/sound-effects";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useDialog } from "@/data/dialog-context";
import { useToast } from "@/data/toast-context";
import { FinanceListSkeleton } from "@/components/skeleton";

const categoryColor = (token: string, colors: AppColors) =>
  ({
    tide: { solid: colors.tide, soft: colors.tideSoft },
    coral: { solid: colors.coral, soft: colors.coralSoft },
    amber: { solid: "#B7791F", soft: "#FFF4D6" },
    blue: { solid: "#3267B1", soft: "#E8F1FF" },
    violet: { solid: "#7356A8", soft: "#F0EAFE" },
    slate: { solid: "#52606D", soft: "#E9EEF2" },
  })[token] ?? { solid: colors.tide, soft: colors.tideSoft };

export default function ManageFinanceScreen() {
  const { colors } = useTheme();
  const styles = createStyles(colors);
  const {
    accounts,
    categories,
    archivedCategories,
    merchants,
    createAccount,
    updateAccount,
    deleteAccount,
    createCategory,
    updateCategory,
    deleteCategory,
    restoreCategory,
    mergeCategories,
    reconcileAccount,
    createMerchant,
    archiveMerchant,
    loading,
    error,
    refresh,
  } = useFinance();
  const { runBlocking } = useBlocking();
  const { showDialog } = useDialog();
  const { showToast } = useToast();
  const [accountSheet, setAccountSheet] = useState<
    FinanceAccount | null | false
  >(false);
  const [categorySheet, setCategorySheet] = useState<
    FinanceCategory | null | false
  >(false);
  const [reconcileSheet, setReconcileSheet] = useState<FinanceAccount | null>(
    null,
  );
  const [mergeSheet, setMergeSheet] = useState<FinanceCategory | null>(null);
  const [merchantSheet, setMerchantSheet] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const saveAccount = async (params: {
    name: string;
    type: FinanceAccount["type"];
    openingBalanceInput: string;
    creditLimitInput: string;
  }) => {
    await (accountSheet
      ? updateAccount(accountSheet.id, params)
      : createAccount(params));
    setAccountSheet(false);
    showToast(
      accountSheet ? "Đã cập nhật tài khoản." : "Đã thêm tài khoản.",
      "success",
    );
  };
  const saveCategory = async (params: {
    name: string;
    kind: FinanceCategory["kind"];
    icon: string;
    color: string;
    parentId: string | null;
  }) => {
    await (categorySheet
      ? updateCategory(categorySheet.id, params)
      : createCategory(params));
    setCategorySheet(false);
    showToast(
      categorySheet ? "Đã cập nhật danh mục." : "Đã thêm danh mục.",
      "success",
    );
  };
  const confirmArchiveAccount = (item: FinanceAccount) =>
    showDialog({
      title: "Ẩn tài khoản?",
      message:
        "Tài khoản sẽ được lưu trữ và không còn xuất hiện khi thêm giao dịch.",
      tone: "warning",
      actions: [
        { label: "Hủy", variant: "secondary" },
        {
          label: "Ẩn tài khoản",
          variant: "danger",
          onPress: () =>
            void runBlocking(() => deleteAccount(item.id), "Đang ẩn tài khoản")
              .then(() => showToast("Đã ẩn tài khoản.", "success"))
              .catch((reason) =>
                showToast(
                  reason instanceof Error
                    ? reason.message
                    : "Chưa thể ẩn tài khoản.",
                  "error",
                ),
              ),
        },
      ],
    });
  const confirmDeleteCategory = (item: FinanceCategory) =>
    showDialog({
      title: "Lưu trữ danh mục?",
      message:
        "Danh mục sẽ ẩn khỏi form mới nhưng dữ liệu cũ vẫn được giữ nguyên.",
      tone: "warning",
      actions: [
        { label: "Hủy", variant: "secondary" },
        {
          label: "Lưu trữ",
          variant: "danger",
          onPress: () =>
            void runBlocking(
              () => deleteCategory(item.id),
              "Đang lưu trữ danh mục",
            )
              .then(() => showToast("Đã lưu trữ danh mục.", "success"))
              .catch((reason) =>
                showToast(
                  reason instanceof Error
                    ? reason.message
                    : "Chưa thể xóa danh mục.",
                  "error",
                ),
              ),
        },
      ],
    });
  const onRefresh = async () => {
    playSound("refresh");
    setRefreshing(true);
    try {
      await refresh();
    } catch (reason) {
      showToast(
        reason instanceof Error ? reason.message : "Chưa thể tải dữ liệu.",
        "error",
      );
    } finally {
      setRefreshing(false);
    }
  };
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.tide}
          />
        }
      >
        <View style={styles.header}>
          <Pressable onPress={() => router.back()} style={styles.back}>
            <Ionicons name="arrow-back" size={21} color={colors.ink} />
          </Pressable>
          <View style={styles.headerCopy}>
            <Text style={styles.title}>Tài khoản & danh mục</Text>
            <Text style={styles.subtitle}>
              Cấu hình dữ liệu cho các giao dịch
            </Text>
          </View>
        </View>
        {loading && !accounts.length && !categories.length ? (
          <View style={styles.state}>
            <FinanceListSkeleton rows={4} />
          </View>
        ) : error ? (
          <View style={styles.errorState}>
            <Ionicons
              name="cloud-offline-outline"
              size={28}
              color={colors.coral}
            />
            <Text style={styles.stateTitle}>Chưa thể tải dữ liệu</Text>
            <Text style={styles.stateText}>{error}</Text>
            <Pressable onPress={() => void onRefresh()} style={styles.retry}>
              <Text style={styles.retryText}>Thử lại</Text>
            </Pressable>
          </View>
        ) : null}
        <View style={styles.sectionTop}>
          <Text style={styles.section}>Tài khoản</Text>
          <Pressable onPress={() => setAccountSheet(null)} style={styles.add}>
            <Ionicons name="add" size={18} color={colors.white} />
            <Text style={styles.addText}>Thêm</Text>
          </Pressable>
        </View>
        <View style={styles.card}>
          {accounts.length ? (
            accounts.map((item, index) => (
              <View
                key={item.id}
                style={[styles.row, index > 0 && styles.divider]}
              >
                <View style={styles.icon}>
                  <Ionicons
                    name={
                      item.type === "bank"
                        ? "business-outline"
                        : item.type === "cash"
                          ? "cash-outline"
                          : item.type === "credit_card"
                            ? "card-outline"
                            : "wallet-outline"
                    }
                    size={19}
                    color={colors.tide}
                  />
                </View>
                <View style={styles.copy}>
                  <Text numberOfLines={1} style={styles.name}>
                    {item.name}
                  </Text>
                  <Text numberOfLines={1} style={styles.meta}>
                    {item.currentBalance.toLocaleString("vi-VN")} đ
                    {item.type === "credit_card"
                      ? ` | Còn ${item.availableCredit.toLocaleString("vi-VN")} đ`
                      : ""}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Đối soát ${item.name}`}
                  onPress={() => setReconcileSheet(item)}
                  style={styles.iconAction}
                >
                  <Ionicons
                    name="checkmark-done-outline"
                    size={19}
                    color={colors.tide}
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Sửa ${item.name}`}
                  onPress={() => setAccountSheet(item)}
                  style={styles.iconAction}
                >
                  <Ionicons
                    name="create-outline"
                    size={19}
                    color={colors.tide}
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Ẩn ${item.name}`}
                  onPress={() => confirmArchiveAccount(item)}
                  style={styles.action}
                >
                  <Ionicons
                    name="trash-outline"
                    size={19}
                    color={colors.coral}
                  />
                </Pressable>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>
              Chưa có tài khoản. Nhấn “Thêm” để tạo tài khoản đầu tiên.
            </Text>
          )}
        </View>
        <View style={styles.sectionTop}>
          <Text style={styles.section}>Danh mục</Text>
          <Pressable onPress={() => setCategorySheet(null)} style={styles.add}>
            <Ionicons name="add" size={18} color={colors.white} />
            <Text style={styles.addText}>Thêm</Text>
          </Pressable>
        </View>
        <View style={styles.card}>
          {categories.length ? (
            categories.map((item, index) => (
              <View
                key={item.id}
                style={[styles.row, index > 0 && styles.divider]}
              >
                <View
                  style={[
                    styles.icon,
                    { backgroundColor: categoryColor(item.color, colors).soft },
                  ]}
                >
                  <Ionicons
                    name={item.icon as keyof typeof Ionicons.glyphMap}
                    size={19}
                    color={categoryColor(item.color, colors).solid}
                  />
                </View>
                <View style={styles.copy}>
                  <Text numberOfLines={1} style={styles.name}>
                    {item.name}
                  </Text>
                  <Text numberOfLines={1} style={styles.meta}>
                    {item.kind === "expense"
                      ? "Khoản chi"
                      : item.kind === "income"
                        ? "Khoản thu"
                        : "Chuyển khoản"}
                    {item.parentId
                      ? ` | Con của ${categories.find((parent) => parent.id === item.parentId)?.name ?? "danh mục khác"}`
                      : ""}
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Sửa ${item.name}`}
                  onPress={() => setCategorySheet(item)}
                  style={styles.iconAction}
                >
                  <Ionicons
                    name="create-outline"
                    size={19}
                    color={colors.tide}
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Gộp ${item.name}`}
                  onPress={() => setMergeSheet(item)}
                  style={styles.iconAction}
                >
                  <Ionicons
                    name="git-merge-outline"
                    size={19}
                    color={colors.tide}
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Xóa ${item.name}`}
                  onPress={() => confirmDeleteCategory(item)}
                  style={styles.action}
                >
                  <Ionicons
                    name="trash-outline"
                    size={19}
                    color={colors.coral}
                  />
                </Pressable>
              </View>
            ))
          ) : (
            <Text style={styles.emptyText}>
              Chưa có danh mục. Nhấn “Thêm” để tạo danh mục đầu tiên.
            </Text>
          )}
        </View>
        {archivedCategories.length ? (
          <>
            <View style={styles.sectionTop}>
              <Text style={styles.section}>Đã lưu trữ</Text>
              <Text style={styles.count}>{archivedCategories.length}</Text>
            </View>
            <View style={styles.card}>
              {archivedCategories.map((item, index) => (
                <View
                  key={item.id}
                  style={[styles.row, index > 0 && styles.divider]}
                >
                  <View style={styles.icon}>
                    <Ionicons
                      name="archive-outline"
                      size={19}
                      color={colors.inkMuted}
                    />
                  </View>
                  <View style={styles.copy}>
                    <Text numberOfLines={1} style={styles.name}>
                      {item.name}
                    </Text>
                    <Text style={styles.meta}>
                      Dữ liệu cũ vẫn được bảo toàn
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Khôi phục ${item.name}`}
                    onPress={() =>
                      void runBlocking(
                        () => restoreCategory(item.id),
                        "Đang khôi phục danh mục",
                      )
                        .then(() =>
                          showToast("Đã khôi phục danh mục.", "success"),
                        )
                        .catch((reason) =>
                          showToast(
                            reason instanceof Error
                              ? reason.message
                              : "Chưa thể khôi phục.",
                            "error",
                          ),
                        )
                    }
                    style={styles.restore}
                  >
                    <Text style={styles.restoreText}>Khôi phục</Text>
                  </Pressable>
                </View>
              ))}
            </View>
          </>
        ) : null}
        <View style={styles.sectionTop}>
          <Text style={styles.section}>Merchant / người nhận</Text>
          <Pressable onPress={() => setMerchantSheet(true)} style={styles.add}>
            <Ionicons name="add" size={18} color={colors.white} />
            <Text style={styles.addText}>Thêm</Text>
          </Pressable>
        </View>
        <View style={styles.card}>
          {merchants.filter((item) => !item.archived).length ? (
            merchants
              .filter((item) => !item.archived)
              .map((item, index) => (
                <View
                  key={item.id}
                  style={[styles.row, index > 0 && styles.divider]}
                >
                  <View style={styles.icon}>
                    <Ionicons
                      name="storefront-outline"
                      size={19}
                      color={colors.tide}
                    />
                  </View>
                  <View style={styles.copy}>
                    <Text numberOfLines={1} style={styles.name}>
                      {item.name}
                    </Text>
                    <Text numberOfLines={1} style={styles.meta}>
                      {categories.find(
                        (category) => category.id === item.defaultCategoryId,
                      )?.name ?? "Chưa có danh mục mặc định"}
                    </Text>
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Lưu trữ ${item.name}`}
                    onPress={() =>
                      void runBlocking(
                        () => archiveMerchant(item.id),
                        "Đang lưu trữ merchant",
                      )
                        .then(() =>
                          showToast("Đã lưu trữ merchant.", "success"),
                        )
                        .catch((reason) =>
                          showToast(
                            reason instanceof Error
                              ? reason.message
                              : "Chưa thể lưu trữ.",
                            "error",
                          ),
                        )
                    }
                    style={styles.action}
                  >
                    <Ionicons
                      name="archive-outline"
                      size={19}
                      color={colors.coral}
                    />
                  </Pressable>
                </View>
              ))
          ) : (
            <Text style={styles.emptyText}>
              Thêm cửa hàng hoặc người nhận để thống kê chi tiêu chính xác hơn.
            </Text>
          )}
        </View>
      </ScrollView>
      <AccountSheet
        visible={accountSheet !== false}
        account={accountSheet || undefined}
        onClose={() => setAccountSheet(false)}
        onSaved={saveAccount}
      />
      <CategorySheet
        visible={categorySheet !== false}
        category={categorySheet || undefined}
        categories={categories}
        onClose={() => setCategorySheet(false)}
        onSaved={saveCategory}
      />
      <ReconcileAccountSheet
        visible={Boolean(reconcileSheet)}
        account={reconcileSheet}
        categories={categories}
        onClose={() => setReconcileSheet(null)}
        onSave={async (payload) => {
          if (!reconcileSheet) return;
          await reconcileAccount(
            reconcileSheet.id,
            payload.actual,
            payload.categoryId,
            payload.occurredOn,
            payload.note,
          );
          showToast("Đã tạo bút toán đối soát.", "success");
        }}
      />
      <MergeCategorySheet
        visible={Boolean(mergeSheet)}
        source={mergeSheet}
        categories={categories}
        onClose={() => setMergeSheet(null)}
        onSave={async (targetId) => {
          if (!mergeSheet) return;
          const moved = await mergeCategories(mergeSheet.id, targetId);
          showToast(
            `Đã chuyển ${moved} giao dịch và lưu trữ danh mục nguồn.`,
            "success",
          );
        }}
      />
      <MerchantSheet
        visible={merchantSheet}
        categories={categories}
        onClose={() => setMerchantSheet(false)}
        onSave={async (name, categoryId) => {
          await createMerchant(name, categoryId);
          showToast("Đã thêm merchant.", "success");
        }}
      />
    </SafeAreaView>
  );
}
const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    content: { width: "100%", padding: space.lg, paddingBottom: 48 },
    header: {
      width: "100%",
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
    },
    back: {
      width: 42,
      height: 42,
      flexShrink: 0,
      borderRadius: radius.pill,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.surface,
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
      fontSize: 11,
      marginTop: 3,
    },
    sectionTop: {
      marginTop: space.xxl,
      marginBottom: space.md,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
    },
    section: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 17,
    },
    count: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 10,
    },
    add: {
      flexShrink: 0,
      backgroundColor: colors.tide,
      minHeight: 38,
      borderRadius: radius.pill,
      paddingHorizontal: space.md,
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    addText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 11,
    },
    card: {
      width: "100%",
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      overflow: "hidden",
    },
    row: {
      width: "100%",
      minHeight: 66,
      paddingHorizontal: space.md,
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
    },
    divider: { borderTopWidth: 1, borderTopColor: colors.mist },
    icon: {
      width: 38,
      height: 38,
      flexShrink: 0,
      borderRadius: 19,
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    copy: { flex: 1, marginLeft: space.md, minWidth: 0 },
    name: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 12,
    },
    meta: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      marginTop: 3,
    },
    iconAction: {
      width: 36,
      height: 42,
      flexShrink: 0,
      alignItems: "center",
      justifyContent: "center",
    },
    action: {
      width: 36,
      height: 42,
      flexShrink: 0,
      marginLeft: space.xs,
      alignItems: "center",
      justifyContent: "center",
    },
    restore: {
      minHeight: 36,
      flexShrink: 0,
      paddingHorizontal: space.md,
      borderRadius: radius.pill,
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    restoreText: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 9,
    },
    emptyText: {
      padding: space.xl,
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 11,
      lineHeight: 17,
    },
    state: {
      minHeight: 150,
      alignItems: "center",
      justifyContent: "center",
      gap: space.sm,
    },
    errorState: {
      width: "100%",
      alignItems: "center",
      padding: space.xl,
      marginTop: space.xl,
      borderRadius: radius.card,
      backgroundColor: colors.surface,
    },
    stateTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 14,
    },
    stateText: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 11,
      lineHeight: 17,
      textAlign: "center",
    },
    retry: {
      minHeight: 42,
      paddingHorizontal: space.xl,
      borderRadius: radius.pill,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.tide,
      marginTop: space.sm,
    },
    retryText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 11,
    },
  });
