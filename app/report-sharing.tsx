import { useCallback, useEffect, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import * as Linking from "expo-linking";
import {
  DateRangePicker,
  formatDisplayDate,
} from "@/components/date-range-picker";
import { SelectField } from "@/components/selection-sheet";
import { FinanceListSkeleton } from "@/components/skeleton";
import { useDialog } from "@/data/dialog-context";
import { useToast } from "@/data/toast-context";
import { reportShareStatus } from "@/domain/p2-automation";
import { reportPresetRange } from "@/domain/reporting";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { playSound } from "@/lib/sound-effects";

type ShareRow = {
  id: string;
  title: string;
  permission: "view" | "download";
  recipient_email: string | null;
  period_start: string;
  period_end: string;
  expires_at: string;
  max_views: number;
  view_count: number;
  revoked_at: string | null;
  created_at: string;
};

export default function ReportSharingScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const initial = reportPresetRange("month");
  const [range, setRange] = useState(initial);
  const [picker, setPicker] = useState(false);
  const [title, setTitle] = useState("Báo cáo tài chính");
  const [permission, setPermission] = useState<"view" | "download">("view");
  const [recipient, setRecipient] = useState("");
  const [expiry, setExpiry] = useState<"24" | "72" | "168" | "720">("72");
  const [maxViews, setMaxViews] = useState("10");
  const [items, setItems] = useState<ShareRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from("report_shares")
      .select(
        "id,title,permission,recipient_email,period_start,period_end,expires_at,max_views,view_count,revoked_at,created_at",
      )
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw error;
    setItems((data ?? []) as ShareRow[]);
  }, []);
  useEffect(() => {
    setLoading(true);
    void load()
      .catch((error) => showToast(error.message, "error"))
      .finally(() => setLoading(false));
  }, [load, showToast]);
  const emailError =
    recipient.trim() && !/^\S+@\S+\.\S+$/.test(recipient.trim())
      ? "Email người nhận chưa đúng định dạng."
      : null;
  const views = Number(maxViews);
  const valid =
    title.trim().length >= 2 &&
    !emailError &&
    Number.isInteger(views) &&
    views >= 1 &&
    views <= 1000;
  const create = async () => {
    if (!valid) return;
    setSaving(true);
    try {
      const { data, error } = await supabase.rpc("create_report_share", {
        p_title: title.trim(),
        p_start: range.start,
        p_end: range.end,
        p_granularity: "month",
        p_permission: permission,
        p_recipient_email: recipient.trim() || null,
        p_expires_hours: Number(expiry),
        p_max_views: views,
      });
      if (error) throw error;
      const result = data as { token: string; expires_at: string };
      const url = Linking.createURL("shared-report", {
        queryParams: { token: result.token },
      });
      await Share.share({
        title: title.trim(),
        message: `${title.trim()}\n${url}\nLiên kết hết hạn: ${new Date(result.expires_at).toLocaleString("vi-VN")}`,
      });
      await load();
      showToast("Đã tạo liên kết có giới hạn.", "success");
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Chưa thể tạo liên kết.",
        "error",
      );
    } finally {
      setSaving(false);
    }
  };
  const revoke = (item: ShareRow) =>
    showDialog({
      title: "Thu hồi liên kết?",
      message: "Người nhận sẽ không thể mở lại báo cáo bằng liên kết này.",
      tone: "warning",
      icon: "link-outline",
      actions: [
        { label: "Giữ liên kết", variant: "secondary" },
        {
          label: "Thu hồi",
          variant: "danger",
          onPress: async () => {
            const { error } = await supabase.rpc("revoke_report_share", {
              p_share_id: item.id,
            });
            if (error) showToast(error.message, "error");
            else {
              await load();
              showToast("Đã thu hồi liên kết.", "success");
            }
          },
        },
      ],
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
            <Pressable onPress={() => router.back()} style={styles.iconButton}>
              <Ionicons name="arrow-back" size={22} color={colors.ink} />
            </Pressable>
            <View style={styles.headerCopy}>
              <Text style={styles.pageTitle}>Chia sẻ báo cáo</Text>
              <Text style={styles.subtitle}>
                Quyền, thời hạn và lượt xem do bạn kiểm soát
              </Text>
            </View>
          </View>
          <View style={styles.form}>
            <Text style={styles.label}>Tên báo cáo</Text>
            <TextInput
              value={title}
              onChangeText={setTitle}
              maxLength={100}
              placeholder="Tên để người nhận nhận biết"
              placeholderTextColor={colors.inkMuted}
              style={styles.input}
            />
            <Pressable onPress={() => setPicker(true)} style={styles.range}>
              <View>
                <Text style={styles.fieldLabel}>Khoảng báo cáo</Text>
                <Text style={styles.fieldValue}>
                  {formatDisplayDate(range.start)} -{" "}
                  {formatDisplayDate(range.end)}
                </Text>
              </View>
              <Ionicons name="calendar-outline" size={20} color={colors.tide} />
            </Pressable>
            <SelectField
              icon="shield-outline"
              label="Quyền người nhận"
              value={permission}
              options={[
                {
                  value: "view",
                  label: "Chỉ xem",
                  description: "Không có nút tải PDF",
                },
                {
                  value: "download",
                  label: "Xem và tải",
                  description: "Cho phép xuất snapshot PDF",
                },
              ]}
              onChange={setPermission}
            />
            <Text style={styles.label}>Chỉ email này được mở (tùy chọn)</Text>
            <TextInput
              value={recipient}
              onChangeText={setRecipient}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="ban@example.com"
              placeholderTextColor={colors.inkMuted}
              style={[styles.input, emailError ? styles.inputError : null]}
            />
            {emailError ? <Text style={styles.error}>{emailError}</Text> : null}
            <SelectField
              icon="timer-outline"
              label="Thời hạn"
              value={expiry}
              options={[
                { value: "24", label: "24 giờ" },
                { value: "72", label: "3 ngày" },
                { value: "168", label: "7 ngày" },
                { value: "720", label: "30 ngày" },
              ]}
              onChange={setExpiry}
            />
            <Text style={styles.label}>Số lượt xem tối đa</Text>
            <TextInput
              value={maxViews}
              onChangeText={(value) =>
                setMaxViews(value.replace(/\D/g, "").slice(0, 4))
              }
              keyboardType="number-pad"
              placeholder="10"
              placeholderTextColor={colors.inkMuted}
              style={styles.input}
            />
            <Pressable
              disabled={!valid || saving}
              onPress={() => void create()}
              style={({ pressed }) => [
                styles.primary,
                (!valid || saving) && styles.disabled,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name="share-social-outline"
                size={18}
                color={colors.white}
              />
              <Text style={styles.primaryText}>
                {saving ? "Đang tạo..." : "Tạo và chia sẻ liên kết"}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.section}>Liên kết đã tạo</Text>
          {loading ? (
            <FinanceListSkeleton rows={3} />
          ) : items.length ? (
            <View style={styles.list}>
              {items.map((item, index) => {
                const status = reportShareStatus({
                  revokedAt: item.revoked_at,
                  expiresAt: item.expires_at,
                  viewCount: item.view_count,
                  maxViews: item.max_views,
                });
                return (
                  <Pressable
                    key={item.id}
                    disabled={status !== "active"}
                    onLongPress={() => revoke(item)}
                    style={[styles.row, index > 0 && styles.divider]}
                  >
                    <View
                      style={[
                        styles.rowIcon,
                        {
                          backgroundColor:
                            status === "active" ? colors.tideSoft : colors.mist,
                        },
                      ]}
                    >
                      <Ionicons
                        name={
                          status === "active"
                            ? "link-outline"
                            : "unlink-outline"
                        }
                        size={20}
                        color={
                          status === "active" ? colors.tide : colors.inkMuted
                        }
                      />
                    </View>
                    <View style={styles.rowCopy}>
                      <Text numberOfLines={1} style={styles.rowTitle}>
                        {item.title}
                      </Text>
                      <Text style={styles.rowMeta}>
                        {item.permission === "download"
                          ? "Xem và tải"
                          : "Chỉ xem"}{" "}
                        · {item.view_count}/{item.max_views} lượt
                      </Text>
                      <Text style={styles.rowMeta}>
                        {status === "active"
                          ? `Hết hạn ${new Date(item.expires_at).toLocaleString("vi-VN")}`
                          : status === "revoked"
                            ? "Đã thu hồi"
                            : status === "expired"
                              ? "Đã hết hạn"
                              : "Đã hết lượt xem"}
                      </Text>
                    </View>
                    {status === "active" ? (
                      <Pressable onPress={() => revoke(item)} hitSlop={8}>
                        <Ionicons
                          name="close-circle-outline"
                          size={21}
                          color={colors.coral}
                        />
                      </Pressable>
                    ) : null}
                  </Pressable>
                );
              })}
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons name="link-outline" size={28} color={colors.tide} />
              <Text style={styles.emptyTitle}>Chưa có liên kết</Text>
              <Text style={styles.emptyBody}>
                Snapshot bảo đảm số liệu được chia sẻ không tự thay đổi về sau.
              </Text>
            </View>
          )}
          <Text style={styles.hint}>
            Liên kết không chứa token trong database dạng rõ. Nhấn giữ hoặc nút
            đóng để thu hồi.
          </Text>
        </ScrollView>
        <DateRangePicker
          visible={picker}
          mode="range"
          value={range}
          onApply={(value) => {
            if (value.start && value.end)
              setRange({ start: value.start, end: value.end });
          }}
          onClose={() => setPicker(false)}
        />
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
    pageTitle: {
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
    form: {
      marginTop: space.lg,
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
    inputError: { borderColor: colors.coral },
    error: {
      color: colors.coral,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      marginTop: 4,
    },
    range: {
      minHeight: 64,
      marginTop: space.md,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      borderBottomWidth: 1,
      borderBottomColor: colors.mist,
    },
    fieldLabel: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
    },
    fieldValue: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 11,
      marginTop: 3,
    },
    primary: {
      minHeight: 50,
      borderRadius: radius.pill,
      backgroundColor: colors.tide,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: space.sm,
      marginTop: space.lg,
    },
    primaryText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 12,
    },
    disabled: { opacity: 0.45 },
    pressed: { opacity: 0.75, transform: [{ scale: 0.98 }] },
    section: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 16,
      marginTop: space.xl,
      marginBottom: space.md,
    },
    list: {
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      overflow: "hidden",
    },
    row: {
      minHeight: 76,
      paddingHorizontal: space.md,
      flexDirection: "row",
      alignItems: "center",
      gap: space.md,
    },
    divider: { borderTopWidth: 1, borderTopColor: colors.mist },
    rowIcon: {
      width: 42,
      height: 42,
      flexShrink: 0,
      borderRadius: 21,
      alignItems: "center",
      justifyContent: "center",
    },
    rowCopy: { flex: 1, minWidth: 0 },
    rowTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 11,
    },
    rowMeta: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 8,
      lineHeight: 13,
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
      lineHeight: 16,
      textAlign: "center",
      marginTop: 4,
    },
    hint: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      lineHeight: 14,
      textAlign: "center",
      marginTop: space.md,
    },
  });
