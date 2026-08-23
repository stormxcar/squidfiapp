import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { FinanceListSkeleton } from "@/components/skeleton";
import { auditLabel } from "@/domain/p2-automation";
import { supabase } from "@/lib/supabase";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { toVietnameseErrorMessage } from "@/lib/user-facing-error";
import { playSound } from "@/lib/sound-effects";

type AuditRow = {
  id: number;
  action: "created" | "updated" | "deleted";
  entity_type: string;
  entity_id: string | null;
  metadata: { changed_fields?: string[] };
  created_at: string;
};
const PAGE_SIZE = 30;

export default function PersonalAuditScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [items, setItems] = useState<AuditRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const generation = useRef(0);
  const cursorRef = useRef<AuditRow | null>(null);
  const load = useCallback(async (reset: boolean) => {
    const token = reset ? ++generation.current : generation.current;
    const cursor = reset ? null : cursorRef.current;
    const { data, error: queryError } = await supabase.rpc(
      "get_personal_audit_logs_page",
      {
        p_cursor_created_at: cursor?.created_at ?? null,
        p_cursor_id: cursor?.id ?? null,
        p_limit: PAGE_SIZE,
        p_entity_type: null,
      },
    );
    if (queryError) throw queryError;
    if (token !== generation.current) return;
    const page = (data ?? []) as AuditRow[];
    cursorRef.current =
      page[page.length - 1] ?? (reset ? null : cursorRef.current);
    setItems((current) =>
      reset
        ? page
        : [
            ...current,
            ...page.filter((row) => !current.some((old) => old.id === row.id)),
          ],
    );
    setHasMore(page.length === PAGE_SIZE);
    setError(null);
  }, []);
  useEffect(() => {
    setLoading(true);
    void load(true)
      .catch((reason) =>
        setError(
          toVietnameseErrorMessage(reason, "Chưa thể tải lịch sử."),
        ),
      )
      .finally(() => setLoading(false));
  }, [load]);
  const refresh = async () => {
    playSound("refresh");
    setRefreshing(true);
    try {
      await load(true);
    } catch (reason) {
      setError(toVietnameseErrorMessage(reason, "Chưa thể làm mới."));
    } finally {
      setRefreshing(false);
    }
  };
  const more = async () => {
    if (!hasMore || loadingMore || loading || error) return;
    setLoadingMore(true);
    try {
      await load(false);
    } catch (reason) {
      setError(toVietnameseErrorMessage(reason, "Chưa thể tải thêm."));
    } finally {
      setLoadingMore(false);
    }
  };
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <View style={styles.header}>
        <Pressable onPress={() => router.back()} style={styles.iconButton}>
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.title}>Lịch sử thay đổi</Text>
          <Text style={styles.subtitle}>
            Dấu vết bảo mật cho dữ liệu cá nhân
          </Text>
        </View>
      </View>
      {loading ? (
        <View style={styles.loading}>
          <FinanceListSkeleton rows={7} />
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(item) => String(item.id)}
          contentContainerStyle={styles.content}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={refresh}
              tintColor={colors.tide}
            />
          }
          onEndReached={() => void more()}
          onEndReachedThreshold={0.35}
          ListHeaderComponent={
            <View style={styles.notice}>
              <Ionicons
                name="shield-checkmark-outline"
                size={21}
                color={colors.tide}
              />
              <Text style={styles.noticeText}>
                Lịch sử chỉ ghi loại thao tác và trường đã đổi, không sao chép
                số tiền, ghi chú hoặc dữ liệu nhạy cảm vào metadata.
              </Text>
            </View>
          }
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="time-outline" size={30} color={colors.tide} />
              <Text style={styles.emptyTitle}>
                {error ? "Chưa thể tải lịch sử" : "Chưa có thay đổi mới"}
              </Text>
              <Text style={styles.emptyBody}>
                {error ??
                  "Các thao tác sau khi bật audit sẽ xuất hiện tại đây."}
              </Text>
              {error ? (
                <Pressable onPress={() => void refresh()} style={styles.retry}>
                  <Text style={styles.retryText}>Thử lại</Text>
                </Pressable>
              ) : null}
            </View>
          }
          ListFooterComponent={
            loadingMore ? (
              <ActivityIndicator color={colors.tide} style={styles.footer} />
            ) : !hasMore && items.length ? (
              <Text style={styles.end}>Đã xem hết lịch sử</Text>
            ) : null
          }
          renderItem={({ item, index }) => {
            const fields = Array.isArray(item.metadata?.changed_fields)
              ? item.metadata.changed_fields
              : [];
            return (
              <View style={[styles.row, index > 0 && styles.divider]}>
                <View
                  style={[
                    styles.rowIcon,
                    {
                      backgroundColor:
                        item.action === "deleted"
                          ? colors.coralSoft
                          : colors.tideSoft,
                    },
                  ]}
                >
                  <Ionicons
                    name={
                      item.action === "created"
                        ? "add-outline"
                        : item.action === "deleted"
                          ? "trash-outline"
                          : "create-outline"
                    }
                    size={19}
                    color={
                      item.action === "deleted" ? colors.coral : colors.tide
                    }
                  />
                </View>
                <View style={styles.rowCopy}>
                  <Text style={styles.rowTitle}>
                    {auditLabel(item.entity_type, item.action)}
                  </Text>
                  <Text style={styles.rowMeta}>
                    {new Date(item.created_at).toLocaleString("vi-VN")}
                  </Text>
                  {fields.length ? (
                    <Text numberOfLines={2} style={styles.fields}>
                      Trường thay đổi: {fields.join(", ")}
                    </Text>
                  ) : null}
                </View>
              </View>
            );
          }}
        />
      )}
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    header: {
      minHeight: 64,
      paddingHorizontal: space.lg,
      flexDirection: "row",
      alignItems: "center",
    },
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
    loading: { padding: space.lg },
    content: { paddingHorizontal: space.lg, paddingBottom: 60 },
    notice: {
      marginVertical: space.md,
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
    row: {
      minHeight: 74,
      flexDirection: "row",
      alignItems: "center",
      paddingVertical: space.md,
    },
    divider: { borderTopWidth: 1, borderTopColor: colors.mist },
    rowIcon: {
      width: 40,
      height: 40,
      flexShrink: 0,
      borderRadius: 20,
      alignItems: "center",
      justifyContent: "center",
    },
    rowCopy: { flex: 1, minWidth: 0, marginLeft: space.md },
    rowTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 11,
    },
    rowMeta: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 8,
      marginTop: 2,
    },
    fields: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 8,
      lineHeight: 13,
      marginTop: 3,
    },
    empty: { marginTop: 80, padding: space.xl, alignItems: "center" },
    emptyTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 14,
      marginTop: space.md,
    },
    emptyBody: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      lineHeight: 16,
      textAlign: "center",
      marginTop: 4,
    },
    retry: {
      minHeight: 42,
      paddingHorizontal: space.lg,
      borderRadius: radius.pill,
      backgroundColor: colors.tide,
      justifyContent: "center",
      marginTop: space.lg,
    },
    retryText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 10,
    },
    footer: { padding: space.xl },
    end: {
      textAlign: "center",
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      padding: space.xl,
    },
  });
