import { useCallback, useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { SelectField } from "@/components/selection-sheet";
import { FinanceListSkeleton } from "@/components/skeleton";
import { useAuth } from "@/data/auth-context";
import { useDialog } from "@/data/dialog-context";
import { useFinance } from "@/data/finance-context";
import { useToast } from "@/data/toast-context";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";
import { playSound } from "@/lib/sound-effects";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";

type Rule = {
  id: string;
  name: string;
  priority: number;
  transaction_kind: "expense" | "income";
  match_field: "note" | "merchant" | "account" | "any";
  match_type: "contains" | "starts_with" | "exact";
  pattern: string;
  category_id: string;
  enabled: boolean;
  categories: { name: string } | { name: string }[] | null;
};

export default function CategorizationRulesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { session } = useAuth();
  const { categories } = useFinance();
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const [items, setItems] = useState<Rule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [pattern, setPattern] = useState("");
  const [kind, setKind] = useState<"expense" | "income">("expense");
  const [field, setField] = useState<Rule["match_field"]>("note");
  const [matchType, setMatchType] = useState<Rule["match_type"]>("contains");
  const [categoryId, setCategoryId] = useState("");
  const [priority, setPriority] = useState("100");
  const matchingCategories = categories.filter(
    (item) => item.kind === kind && !item.archived,
  );
  useEffect(() => {
    if (!matchingCategories.some((item) => item.id === categoryId))
      setCategoryId(matchingCategories[0]?.id ?? "");
  }, [categoryId, matchingCategories]);
  const load = useCallback(async () => {
    if (!session?.user.id) return;
    const { data, error } = await supabase
      .from("transaction_category_rules")
      .select(
        "id,name,priority,transaction_kind,match_field,match_type,pattern,category_id,enabled,categories(name)",
      )
      .eq("owner_id", session.user.id)
      .order("priority")
      .order("created_at");
    if (error) throw error;
    setItems((data ?? []) as unknown as Rule[]);
  }, [session?.user.id]);
  useEffect(() => {
    setLoading(true);
    void load()
      .catch((error) => showToast(error.message, "error"))
      .finally(() => setLoading(false));
  }, [load, showToast]);
  const clear = () => {
    setEditingId(null);
    setName("");
    setPattern("");
    setKind("expense");
    setField("note");
    setMatchType("contains");
    setCategoryId(matchingCategories[0]?.id ?? "");
    setPriority("100");
  };
  const edit = (item: Rule) => {
    setEditingId(item.id);
    setName(item.name);
    setPattern(item.pattern);
    setPriority(String(item.priority));
    setKind(item.transaction_kind);
    setField(item.match_field);
    setMatchType(item.match_type);
    setCategoryId(item.category_id);
  };
  const save = async () => {
    const cleanName = name.trim();
    const cleanPattern = pattern.trim();
    const rank = Number(priority);
    if (
      cleanName.length < 2 ||
      cleanPattern.length < 2 ||
      !categoryId ||
      !Number.isInteger(rank) ||
      rank < 1 ||
      rank > 9999
    )
      return false;
    const wasEditing = Boolean(editingId);
    setSaving(true);
    try {
      const payload = {
        owner_id: session!.user.id,
        name: cleanName,
        pattern: cleanPattern,
        priority: rank,
        transaction_kind: kind,
        match_field: field,
        match_type: matchType,
        category_id: categoryId,
      };
      const query = editingId
        ? supabase
            .from("transaction_category_rules")
            .update(payload)
            .eq("id", editingId)
        : supabase.from("transaction_category_rules").insert(payload);
      const { error } = await query;
      if (error) throw error;
      await load();
      clear();
      showToast(
        wasEditing ? "Đã cập nhật quy tắc." : "Đã tạo quy tắc phân loại.",
        "success",
      );
      return true;
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Chưa thể lưu quy tắc.",
        "error",
      );
      return false;
    } finally {
      setSaving(false);
    }
  };
  const toggle = async (item: Rule) => {
    const { error } = await supabase
      .from("transaction_category_rules")
      .update({ enabled: !item.enabled })
      .eq("id", item.id);
    if (error) showToast(error.message, "error");
    else await load();
  };
  const remove = (item: Rule) =>
    showDialog({
      title: "Xóa quy tắc?",
      message: `“${item.name}” sẽ không còn tự gợi ý danh mục. Giao dịch cũ không thay đổi.`,
      tone: "warning",
      icon: "flash-outline",
      actions: [
        { label: "Giữ lại", variant: "secondary" },
        {
          label: "Xóa",
          variant: "danger",
          onPress: async () => {
            const { error } = await supabase
              .from("transaction_category_rules")
              .delete()
              .eq("id", item.id);
            if (error) showToast(error.message, "error");
            else {
              if (editingId === item.id) clear();
              await load();
            }
          },
        },
      ],
    });
  const valid =
    name.trim().length >= 2 &&
    pattern.trim().length >= 2 &&
    Boolean(categoryId) &&
    Number(priority) >= 1 &&
    Number(priority) <= 9999;
  const formDirty =
    Boolean(editingId) ||
    name.trim().length > 0 ||
    pattern.trim().length > 0 ||
    priority !== "100" ||
    kind !== "expense" ||
    field !== "note" ||
    matchType !== "contains" ||
    categoryId !== (matchingCategories[0]?.id ?? "");
  const requestLeave = useUnsavedChangesGuard({
    dirty: formDirty,
    onSave: save,
    onDiscard: clear,
  });
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={async () => {
                playSound("refresh");
                setRefreshing(true);
                try {
                  await load();
                } finally {
                  setRefreshing(false);
                }
              }}
              tintColor={colors.tide}
            />
          }
        >
          <View style={styles.header}>
            <Pressable onPress={requestLeave} style={styles.iconButton}>
              <Ionicons name="arrow-back" size={22} color={colors.ink} />
            </Pressable>
            <View style={styles.headerCopy}>
              <Text style={styles.title}>Tự động phân loại</Text>
              <Text style={styles.subtitle}>
                Rule nhỏ, dữ liệu sạch hơn sau mỗi giao dịch
              </Text>
            </View>
          </View>
          <View style={styles.notice}>
            <Ionicons name="sparkles-outline" size={20} color={colors.tide} />
            <Text style={styles.noticeText}>
              Quy tắc có số ưu tiên thấp hơn sẽ chạy trước. App chỉ tự áp dụng
              khi bạn chưa chủ động chọn danh mục.
            </Text>
          </View>
          <View style={styles.formHeader}>
            <Text style={styles.section}>
              {editingId ? "Sửa quy tắc" : "Quy tắc mới"}
            </Text>
            {editingId ? (
              <Pressable onPress={clear}>
                <Text style={styles.cancel}>Hủy sửa</Text>
              </Pressable>
            ) : null}
          </View>
          <View style={styles.form}>
            <Text style={styles.label}>Tên quy tắc</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              maxLength={80}
              placeholder="Ví dụ: Ăn trưa văn phòng"
              placeholderTextColor={colors.inkMuted}
              style={styles.input}
            />
            <Text style={styles.label}>Từ khóa đối chiếu</Text>
            <TextInput
              value={pattern}
              onChangeText={setPattern}
              maxLength={120}
              autoCapitalize="none"
              placeholder="Ví dụ: cơm, grabfood"
              placeholderTextColor={colors.inkMuted}
              style={styles.input}
            />
            <SelectField
              icon="swap-vertical-outline"
              label="Loại giao dịch"
              value={kind}
              options={[
                { value: "expense", label: "Khoản chi" },
                { value: "income", label: "Khoản thu" },
              ]}
              onChange={setKind}
            />
            <SelectField
              icon="scan-outline"
              label="Đối chiếu trong"
              value={field}
              options={[
                { value: "note", label: "Nội dung giao dịch" },
                { value: "merchant", label: "Merchant / người nhận" },
                { value: "account", label: "Tên tài khoản" },
                { value: "any", label: "Bất kỳ trường nào" },
              ]}
              onChange={setField}
            />
            <SelectField
              icon="options-outline"
              label="Cách khớp"
              value={matchType}
              options={[
                { value: "contains", label: "Có chứa từ khóa" },
                { value: "starts_with", label: "Bắt đầu bằng" },
                { value: "exact", label: "Khớp chính xác" },
              ]}
              onChange={setMatchType}
            />
            <SelectField
              icon="pricetag-outline"
              label="Danh mục áp dụng"
              value={categoryId}
              options={matchingCategories.map((item) => ({
                value: item.id,
                label: item.name,
                icon: item.icon as keyof typeof Ionicons.glyphMap,
              }))}
              onChange={setCategoryId}
            />
            <Text style={styles.label}>Ưu tiên (1 chạy trước)</Text>
            <TextInput
              value={priority}
              onChangeText={(value) =>
                setPriority(value.replace(/\D/g, "").slice(0, 4))
              }
              keyboardType="number-pad"
              placeholder="100"
              placeholderTextColor={colors.inkMuted}
              style={styles.input}
            />
            <Pressable
              disabled={!valid || saving}
              onPress={() => void save()}
              style={({ pressed }) => [
                styles.primary,
                (!valid || saving) && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.primaryText}>
                {saving
                  ? "Đang lưu..."
                  : editingId
                    ? "Lưu thay đổi"
                    : "Tạo quy tắc"}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.section}>Đang áp dụng</Text>
          {loading ? (
            <FinanceListSkeleton rows={4} />
          ) : items.length ? (
            <View style={styles.list}>
              {items.map((item, index) => {
                const relation = Array.isArray(item.categories)
                  ? item.categories[0]
                  : item.categories;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => edit(item)}
                    onLongPress={() => remove(item)}
                    style={[styles.row, index > 0 && styles.divider]}
                  >
                    <View
                      style={[
                        styles.rank,
                        {
                          backgroundColor: item.enabled
                            ? colors.tideSoft
                            : colors.mist,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.rankText,
                          {
                            color: item.enabled ? colors.tide : colors.inkMuted,
                          },
                        ]}
                      >
                        {item.priority}
                      </Text>
                    </View>
                    <View style={styles.rowCopy}>
                      <Text numberOfLines={1} style={styles.rowTitle}>
                        {item.name}
                      </Text>
                      <Text numberOfLines={2} style={styles.rowMeta}>
                        “{item.pattern}” → {relation?.name ?? "Danh mục"}
                      </Text>
                    </View>
                    <Switch
                      value={item.enabled}
                      onValueChange={() => void toggle(item)}
                      trackColor={{ false: colors.mist, true: colors.tideSoft }}
                      thumbColor={item.enabled ? colors.tide : colors.inkMuted}
                    />
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="flash-outline" size={28} color={colors.tide} />
              <Text style={styles.emptyTitle}>Chưa có quy tắc</Text>
              <Text style={styles.emptyBody}>
                Bắt đầu bằng merchant hoặc nội dung bạn gặp thường xuyên.
              </Text>
            </View>
          )}
          <Text style={styles.hint}>Chạm để sửa, nhấn giữ để xóa.</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    flex: { flex: 1 },
    content: { padding: space.lg, paddingBottom: 60 },
    header: { minHeight: 60, flexDirection: "row", alignItems: "center" },
    iconButton: {
      width: 42,
      height: 42,
      borderRadius: 21,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
    },
    headerCopy: { flex: 1, minWidth: 0, marginLeft: space.md },
    title: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 20,
    },
    subtitle: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      marginTop: 2,
    },
    notice: {
      marginTop: space.lg,
      padding: space.md,
      borderRadius: radius.card,
      backgroundColor: colors.tideSoft,
      flexDirection: "row",
      alignItems: "flex-start",
      gap: space.sm,
    },
    noticeText: {
      flex: 1,
      color: colors.tide,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      lineHeight: 16,
    },
    formHeader: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: space.xl,
      marginBottom: space.md,
    },
    section: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 16,
      marginTop: space.xl,
      marginBottom: space.md,
    },
    cancel: {
      color: colors.coral,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 10,
    },
    form: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      paddingHorizontal: space.lg,
      paddingBottom: space.lg,
    },
    label: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 10,
      marginTop: space.lg,
      marginBottom: space.sm,
    },
    input: {
      minHeight: 50,
      borderWidth: 1,
      borderColor: colors.mist,
      borderRadius: radius.field,
      paddingHorizontal: space.md,
      color: colors.ink,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 12,
    },
    primary: {
      minHeight: 50,
      borderRadius: radius.pill,
      backgroundColor: colors.tide,
      alignItems: "center",
      justifyContent: "center",
      marginTop: space.lg,
    },
    primaryText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 12,
    },
    disabled: { opacity: 0.45 },
    pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
    list: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      overflow: "hidden",
    },
    row: {
      minHeight: 70,
      paddingHorizontal: space.md,
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
    },
    divider: { borderTopWidth: 1, borderTopColor: colors.mist },
    rank: {
      width: 42,
      height: 42,
      flexShrink: 0,
      borderRadius: 21,
      alignItems: "center",
      justifyContent: "center",
    },
    rankText: { fontFamily: "BeVietnamPro_700Bold", fontSize: 10 },
    rowCopy: { flex: 1, minWidth: 0 },
    rowTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 11,
    },
    rowMeta: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      lineHeight: 14,
      marginTop: 2,
    },
    empty: {
      alignItems: "center",
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: space.xl,
    },
    emptyTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 13,
      marginTop: space.sm,
    },
    emptyBody: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      textAlign: "center",
      marginTop: 4,
    },
    hint: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      textAlign: "center",
      marginTop: space.md,
    },
  });
