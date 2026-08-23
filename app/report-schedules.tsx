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
import { useToast } from "@/data/toast-context";
import { nextReportRun, type ReportFrequency } from "@/domain/p2-automation";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";
import { playSound } from "@/lib/sound-effects";

type Schedule = {
  id: string;
  name: string;
  frequency: ReportFrequency;
  report_range: "week" | "month" | "quarter" | "year";
  format: "pdf" | "csv" | "xlsx";
  next_run_at: string;
  last_run_at: string | null;
  enabled: boolean;
};

export default function ReportSchedulesScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { session } = useAuth();
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const [items, setItems] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [name, setName] = useState("Báo cáo chi tiêu");
  const [frequency, setFrequency] = useState<ReportFrequency>("monthly");
  const [range, setRange] = useState<Schedule["report_range"]>("month");
  const [format, setFormat] = useState<Schedule["format"]>("pdf");
  const [hour, setHour] = useState("8");
  const load = useCallback(async () => {
    if (!session?.user.id) return;
    const { data, error } = await supabase
      .from("report_schedules")
      .select(
        "id,name,frequency,report_range,format,next_run_at,last_run_at,enabled",
      )
      .eq("user_id", session.user.id)
      .order("next_run_at");
    if (error) throw error;
    setItems((data ?? []) as Schedule[]);
  }, [session?.user.id]);
  useEffect(() => {
    setLoading(true);
    void load()
      .catch((error) => showToast(error.message, "error"))
      .finally(() => setLoading(false));
  }, [load, showToast]);
  const save = async () => {
    const clean = name.trim();
    const sendHour = Number(hour);
    if (clean.length < 2 || !/^([0-9]|1[0-9]|2[0-3])$/.test(hour)) return false;
    setSaving(true);
    try {
      const { error } = await supabase
        .from("report_schedules")
        .insert({
          user_id: session!.user.id,
          name: clean,
          frequency,
          report_range: range,
          format,
          next_run_at: nextReportRun(frequency, sendHour),
        });
      if (error) throw error;
      await load();
      showToast("Đã tạo lịch gửi báo cáo.", "success");
      setName("Báo cáo chi tiêu");
      setFrequency("monthly");
      setRange("month");
      setFormat("pdf");
      setHour("8");
      return true;
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Chưa thể tạo lịch.",
        "error",
      );
      return false;
    } finally {
      setSaving(false);
    }
  };
  const toggle = async (item: Schedule) => {
    const { error } = await supabase
      .from("report_schedules")
      .update({ enabled: !item.enabled })
      .eq("id", item.id);
    if (error) showToast(error.message, "error");
    else await load();
  };
  const remove = (item: Schedule) =>
    showDialog({
      title: "Xóa lịch báo cáo?",
      message: `Mực sẽ ngừng gửi “${item.name}”. Các báo cáo cũ không bị ảnh hưởng.`,
      tone: "warning",
      icon: "calendar-outline",
      actions: [
        { label: "Giữ lại", variant: "secondary" },
        {
          label: "Xóa lịch",
          variant: "danger",
          onPress: async () => {
            const { error } = await supabase
              .from("report_schedules")
              .delete()
              .eq("id", item.id);
            if (error) showToast(error.message, "error");
            else {
              await load();
              showToast("Đã xóa lịch báo cáo.", "success");
            }
          },
        },
      ],
    });
  const refresh = async () => {
    playSound("refresh");
    setRefreshing(true);
    try {
      await load();
    } finally {
      setRefreshing(false);
    }
  };
  const valid = name.trim().length >= 2 && /^([0-9]|1[0-9]|2[0-3])$/.test(hour);
  const dirty =
    name !== "Báo cáo chi tiêu" ||
    frequency !== "monthly" ||
    range !== "month" ||
    format !== "pdf" ||
    hour !== "8";
  const requestLeave = useUnsavedChangesGuard({
    dirty,
    onSave: save,
    onDiscard: () => {
      setName("Báo cáo chi tiêu");
      setFrequency("monthly");
      setRange("month");
      setFormat("pdf");
      setHour("8");
    },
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
              onRefresh={refresh}
              tintColor={colors.tide}
            />
          }
        >
          <View style={styles.header}>
            <Pressable onPress={requestLeave} style={styles.iconButton}>
              <Ionicons name="arrow-back" size={22} color={colors.ink} />
            </Pressable>
            <View style={styles.headerCopy}>
              <Text style={styles.title}>Lịch gửi báo cáo</Text>
              <Text style={styles.subtitle}>
                Nhận thông báo và mở báo cáo đúng kỳ
              </Text>
            </View>
          </View>
          <View style={styles.notice}>
            <Ionicons
              name="notifications-outline"
              size={21}
              color={colors.tide}
            />
            <Text style={styles.noticeText}>
              Lịch chạy trên máy chủ kể cả khi app đang đóng. Push cần bản
              development build hoặc APK và quyền thông báo.
            </Text>
          </View>
          <Text style={styles.section}>Tạo lịch mới</Text>
          <View style={styles.form}>
            <Text style={styles.label}>Tên lịch</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              maxLength={80}
              placeholder="Ví dụ: Tổng kết gia đình"
              placeholderTextColor={colors.inkMuted}
              style={styles.input}
            />
            <SelectField
              icon="repeat-outline"
              label="Tần suất"
              value={frequency}
              options={[
                {
                  value: "weekly",
                  label: "Hằng tuần",
                  description: "Gửi vào thứ Hai",
                },
                {
                  value: "monthly",
                  label: "Hằng tháng",
                  description: "Gửi vào ngày đầu tháng",
                },
              ]}
              onChange={setFrequency}
            />
            <SelectField
              icon="calendar-outline"
              label="Phạm vi số liệu"
              value={range}
              options={[
                { value: "week", label: "7 ngày gần nhất" },
                { value: "month", label: "Tháng gần nhất" },
                { value: "quarter", label: "Quý gần nhất" },
                { value: "year", label: "Năm gần nhất" },
              ]}
              onChange={setRange}
            />
            <SelectField
              icon="document-outline"
              label="Định dạng ưu tiên"
              value={format}
              options={[
                { value: "pdf", label: "PDF" },
                { value: "csv", label: "CSV" },
                { value: "xlsx", label: "XLSX" },
              ]}
              onChange={setFormat}
            />
            <Text style={styles.label}>
              Giờ gửi theo thiết bị
            </Text>
            <TextInput
              value={hour}
              onChangeText={(value) =>
                setHour(value.replace(/\D/g, "").slice(0, 2))
              }
              keyboardType="number-pad"
              maxLength={2}
              placeholder="8"
              placeholderTextColor={colors.inkMuted}
              style={[
                styles.input,
                !valid && hour.length ? styles.inputError : null,
              ]}
            />
            {!valid && hour.length ? (
              <Text style={styles.error}>Nhập giờ từ 0 đến 23.</Text>
            ) : null}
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
                {saving ? "Đang lưu..." : "Tạo lịch gửi"}
              </Text>
            </Pressable>
          </View>
          <Text style={styles.section}>Lịch đang có</Text>
          {loading ? (
            <FinanceListSkeleton rows={3} />
          ) : items.length ? (
            <View style={styles.list}>
              {items.map((item, index) => (
                <Pressable
                  key={item.id}
                  onLongPress={() => remove(item)}
                  style={[styles.row, index > 0 && styles.divider]}
                >
                  <View
                    style={[
                      styles.rowIcon,
                      {
                        backgroundColor: item.enabled
                          ? colors.tideSoft
                          : colors.mist,
                      },
                    ]}
                  >
                    <Ionicons
                      name={
                        item.frequency === "weekly"
                          ? "calendar-outline"
                          : "calendar-number-outline"
                      }
                      size={20}
                      color={item.enabled ? colors.tide : colors.inkMuted}
                    />
                  </View>
                  <View style={styles.rowCopy}>
                    <Text numberOfLines={1} style={styles.rowTitle}>
                      {item.name}
                    </Text>
                    <Text style={styles.rowMeta}>
                      {item.frequency === "weekly" ? "Hằng tuần" : "Hằng tháng"}{" "}
                      · {item.format.toUpperCase()}
                    </Text>
                    <Text style={styles.rowMeta}>
                      Kế tiếp{" "}
                      {new Date(item.next_run_at).toLocaleString("vi-VN")}
                    </Text>
                  </View>
                  <Switch
                    value={item.enabled}
                    onValueChange={() => void toggle(item)}
                    trackColor={{ false: colors.mist, true: colors.tideSoft }}
                    thumbColor={item.enabled ? colors.tide : colors.inkMuted}
                  />
                </Pressable>
              ))}
            </View>
          ) : (
            <View style={styles.empty}>
              <Ionicons
                name="calendar-clear-outline"
                size={28}
                color={colors.tide}
              />
              <Text style={styles.emptyTitle}>Chưa có lịch gửi</Text>
              <Text style={styles.emptyBody}>
                Tạo lịch đầu tiên để không bỏ lỡ kỳ tổng kết.
              </Text>
            </View>
          )}
          <Text style={styles.hint}>Nhấn giữ một lịch để xóa.</Text>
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
    section: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 16,
      marginTop: space.xl,
      marginBottom: space.md,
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
    inputError: { borderColor: colors.coral },
    error: {
      color: colors.coral,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      marginTop: 4,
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
      borderRadius: radius.card,
      backgroundColor: colors.surface,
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
