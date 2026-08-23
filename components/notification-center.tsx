import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import * as Haptics from "expo-haptics";
import { useAuth } from "@/data/auth-context";
import { useDialog } from "@/data/dialog-context";
import { useToast } from "@/data/toast-context";
import { supabase } from "@/lib/supabase";
import { registerPushDevice } from "@/lib/reminders";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";
import { toVietnameseErrorMessage } from "@/lib/user-facing-error";
import { playSound } from "@/lib/sound-effects";
import {
  mergeNotificationPage,
  nextNotificationCursor,
} from "@/domain/notifications";

type NoticeType =
  | "group_invite"
  | "group_expense"
  | "settlement"
  | "budget_alert"
  | "bill_due"
  | "debt_due"
  | "recurring_generated"
  | "system";
type Notice = {
  id: string;
  type: NoticeType;
  title: string;
  body: string;
  payload: Record<string, unknown>;
  read_at: string | null;
  created_at: string;
};
const PAGE_SIZE = 20;

export function NotificationButton() {
  const { colors } = useTheme();
  const { session } = useAuth();
  const { showDialog } = useDialog();
  const { showToast } = useToast();
  const [open, setOpen] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bell = useRef(new Animated.Value(0)).current;
  const cursorRef = useRef<Notice | null>(null);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    cursorRef.current = null;
    setNotices([]);
    setUnread(0);
    setHasMore(false);
    setError(null);
  }, [userId]);

  const loadUnread = useCallback(async () => {
    if (!userId) {
      setUnread(0);
      return;
    }
    const { data, error: rpcError } = await supabase.rpc(
      "get_unread_notification_count",
    );
    if (!rpcError) setUnread(Number(data ?? 0));
  }, [userId]);
  const load = useCallback(
    async (reset: boolean) => {
      if (!userId) return;
      if (reset) setLoading(true);
      else setLoadingMore(true);
      setError(null);
      let query = supabase
        .from("notifications")
        .select("id,type,title,body,payload,read_at,created_at")
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(PAGE_SIZE);
      const cursor = reset ? null : cursorRef.current;
      if (cursor)
        query = query.or(
          `created_at.lt.${cursor.created_at},and(created_at.eq.${cursor.created_at},id.lt.${cursor.id})`,
        );
      const { data, error: queryError } = await query;
      if (queryError) setError(toVietnameseErrorMessage(queryError, "Chưa thể tải thông báo."));
      else {
        const page = (data ?? []) as Notice[];
        setNotices((current) => mergeNotificationPage(current, page, reset));
        cursorRef.current = nextNotificationCursor(
          page,
          cursorRef.current,
          reset,
        );
        setHasMore(page.length === PAGE_SIZE);
      }
      setLoading(false);
      setLoadingMore(false);
      setRefreshing(false);
    },
    [userId],
  );

  useEffect(() => {
    void loadUnread();
  }, [loadUnread]);
  useEffect(() => {
    if (!userId) return;
    const channel = supabase
      .channel(`notifications-${userId}-${Date.now()}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (event) => {
          const next = event.new as Notice;
          setNotices((current) =>
            current.some((item) => item.id === next.id)
              ? current
              : [next, ...current],
          );
          setUnread((value) => value + 1);
          playSound("notification");
        },
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "notifications",
          filter: `user_id=eq.${userId}`,
        },
        (event) => {
          const next = event.new as Notice;
          setNotices((current) =>
            current.map((item) => (item.id === next.id ? next : item)),
          );
          void loadUnread();
        },
      );
    void channel.subscribe();
    return () => {
      void supabase.removeChannel(channel);
    };
  }, [loadUnread, userId]);

  const reveal = () => {
    void Haptics.selectionAsync();
    playSound("transition");
    bell.setValue(0);
    Animated.sequence([
      Animated.timing(bell, {
        toValue: 1,
        duration: 90,
        useNativeDriver: true,
      }),
      Animated.spring(bell, {
        toValue: 0,
        stiffness: 280,
        damping: 12,
        useNativeDriver: true,
      }),
    ]).start();
    setOpen(true);
    void load(true);
  };
  const markAllRead = async () => {
    const { error: rpcError } = await supabase.rpc("mark_notifications_read", {
      p_ids: null,
    });
    if (rpcError) showToast(rpcError.message, "error");
    else {
      const now = new Date().toISOString();
      setNotices((current) =>
        current.map((item) => ({ ...item, read_at: item.read_at ?? now })),
      );
      setUnread(0);
    }
  };
  const markRead = async (notice: Notice) => {
    if (notice.read_at) return;
    const { error: rpcError } = await supabase.rpc("mark_notifications_read", {
      p_ids: [notice.id],
    });
    if (rpcError) {
      showToast(rpcError.message, "error");
      return;
    }
    setNotices((current) =>
      current.map((item) =>
        item.id === notice.id
          ? { ...item, read_at: new Date().toISOString() }
          : item,
      ),
    );
    setUnread((value) => Math.max(0, value - 1));
  };
  const openNotice = async (notice: Notice) => {
    await markRead(notice);
    const route =
      typeof notice.payload?.route === "string" ? notice.payload.route : null;
    if (route) {
      setOpen(false);
      router.push(route as never);
    }
  };
  const enablePush = async () => {
    const result = await registerPushDevice(userId);
    showDialog(
      result.status === "registered"
        ? {
            title: "Đã đăng ký thiết bị",
            message:
              "Mực đã lưu push token của thiết bị. Nhắc hạn và hoạt động nhóm có thể được gửi khi backend push được bật.",
            tone: "success",
          }
        : result.status === "expo-go"
          ? {
              title: "Cần development build",
              message:
                "Expo Go không cấp push token Android đầy đủ. Inbox realtime vẫn hoạt động; hãy kiểm tra push bằng development build.",
              tone: "warning",
            }
          : {
              title: "Chưa bật được thông báo",
              message: result.message,
              tone: "warning",
            },
    );
  };
  const rotation = bell.interpolate({
    inputRange: [0, 1],
    outputRange: ["0deg", "-18deg"],
  });
  const empty = useMemo(
    () => !loading && !error && notices.length === 0,
    [error, loading, notices.length],
  );

  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Thông báo${unread ? `, ${unread} chưa đọc` : ""}`}
        onPress={reveal}
        style={({ pressed }) => [
          styles.trigger,
          { backgroundColor: colors.surface, borderColor: colors.mist },
          pressed && styles.pressed,
        ]}
      >
        <Animated.View style={{ transform: [{ rotate: rotation }] }}>
          <Ionicons
            name={unread ? "notifications" : "notifications-outline"}
            size={21}
            color={unread ? colors.tide : colors.ink}
          />
        </Animated.View>
        {unread ? (
          <View
            style={[
              styles.badge,
              { backgroundColor: colors.coral, borderColor: colors.paper },
            ]}
          >
            <Text style={styles.badgeText}>{unread > 99 ? "99+" : unread}</Text>
          </View>
        ) : null}
      </Pressable>
      <Modal
        transparent
        visible={open}
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setOpen(false)}
      >
        <SafeAreaView
          style={[styles.overlay, { backgroundColor: colors.overlay }]}
          edges={["bottom"]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setOpen(false)}
          />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.handle, { backgroundColor: colors.mist }]} />
            <View style={styles.header}>
              <View style={styles.headerCopy}>
                <Text style={[styles.title, { color: colors.ink }]}>
                  Trung tâm thông báo
                </Text>
                <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
                  {unread
                    ? `${unread} thông báo chưa đọc`
                    : "Nhắc hạn, ngân sách và hoạt động nhóm"}
                </Text>
              </View>
              {unread ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => void markAllRead()}
                  style={styles.readAll}
                >
                  <Text style={[styles.readAllText, { color: colors.tide }]}>
                    Đọc hết
                  </Text>
                </Pressable>
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng thông báo"
                onPress={() => setOpen(false)}
                style={styles.close}
              >
                <Ionicons name="close" size={21} color={colors.ink} />
              </Pressable>
            </View>
            {loading ? (
              <LoadingRows colors={colors} />
            ) : error ? (
              <State
                icon="cloud-offline-outline"
                title="Chưa tải được thông báo"
                body={error}
                action="Thử lại"
                onPress={() => void load(true)}
                colors={colors}
              />
            ) : (
              <FlatList
                data={notices}
                keyExtractor={(item) => item.id}
                contentContainerStyle={[
                  styles.content,
                  empty && styles.emptyContent,
                ]}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={() => {
                      playSound("refresh");
                      setRefreshing(true);
                      void load(true);
                    }}
                    tintColor={colors.tide}
                  />
                }
                onEndReachedThreshold={0.35}
                onEndReached={() => {
                  if (hasMore && !loadingMore) void load(false);
                }}
                ListEmptyComponent={
                  <State
                    icon="notifications-off-outline"
                    title="Bạn đã xem hết thông báo"
                    body="Nhắc hạn và hoạt động mới sẽ xuất hiện tại đây."
                    colors={colors}
                  />
                }
                ListFooterComponent={
                  <>
                    {loadingMore ? (
                      <ActivityIndicator
                        color={colors.tide}
                        style={styles.footerLoader}
                      />
                    ) : null}
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => void enablePush()}
                      style={[styles.push, { backgroundColor: colors.tide }]}
                    >
                      <Ionicons
                        name="phone-portrait-outline"
                        size={19}
                        color={colors.white}
                      />
                      <View style={styles.pushCopy}>
                        <Text
                          style={[styles.pushTitle, { color: colors.white }]}
                        >
                          Bật push trên thiết bị
                        </Text>
                        <Text
                          style={[styles.pushBody, { color: colors.tideSoft }]}
                        >
                          Development build Android hoặc iOS
                        </Text>
                      </View>
                      <Ionicons
                        name="chevron-forward"
                        size={18}
                        color={colors.white}
                      />
                    </Pressable>
                  </>
                }
                renderItem={({ item }) => (
                  <NoticeRow
                    notice={item}
                    colors={colors}
                    onPress={() => void openNotice(item)}
                  />
                )}
              />
            )}
          </View>
        </SafeAreaView>
      </Modal>
    </>
  );
}

function NoticeRow({
  notice,
  colors,
  onPress,
}: {
  notice: Notice;
  colors: ReturnType<typeof useTheme>["colors"];
  onPress: () => void;
}) {
  const warning =
    notice.type === "budget_alert" ||
    notice.type === "bill_due" ||
    notice.type === "debt_due";
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.notice,
        {
          backgroundColor: notice.read_at ? colors.surface : colors.paper,
          borderBottomColor: colors.mist,
        },
        pressed && styles.pressed,
      ]}
    >
      <View
        style={[
          styles.noticeIcon,
          { backgroundColor: warning ? colors.coralSoft : colors.tideSoft },
        ]}
      >
        <Ionicons
          name={noticeIcon(notice.type)}
          size={20}
          color={warning ? colors.coral : colors.tide}
        />
      </View>
      <View style={styles.noticeCopy}>
        <View style={styles.noticeTop}>
          <Text
            numberOfLines={1}
            style={[styles.noticeTitle, { color: colors.ink }]}
          >
            {notice.title}
          </Text>
          {!notice.read_at ? (
            <View
              style={[styles.unreadDot, { backgroundColor: colors.coral }]}
            />
          ) : null}
        </View>
        <Text
          numberOfLines={2}
          style={[styles.noticeBody, { color: colors.inkMuted }]}
        >
          {notice.body}
        </Text>
        <Text style={[styles.noticeTime, { color: colors.inkMuted }]}>
          {formatRelativeTime(notice.created_at)}
        </Text>
      </View>
    </Pressable>
  );
}
function LoadingRows({
  colors,
}: {
  colors: ReturnType<typeof useTheme>["colors"];
}) {
  return (
    <View style={styles.loading}>
      {[0, 1, 2, 3].map((item) => (
        <View key={item} style={styles.loadingRow}>
          <View
            style={[styles.loadingCircle, { backgroundColor: colors.mist }]}
          />
          <View style={styles.loadingCopy}>
            <View
              style={[styles.loadingLine, { backgroundColor: colors.mist }]}
            />
            <View
              style={[styles.loadingShort, { backgroundColor: colors.mist }]}
            />
          </View>
        </View>
      ))}
    </View>
  );
}
function State({
  icon,
  title,
  body,
  action,
  onPress,
  colors,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  body: string;
  action?: string;
  onPress?: () => void;
  colors: ReturnType<typeof useTheme>["colors"];
}) {
  return (
    <View style={styles.empty}>
      <View style={[styles.emptyIcon, { backgroundColor: colors.tideSoft }]}>
        <Ionicons name={icon} size={26} color={colors.tide} />
      </View>
      <Text style={[styles.emptyTitle, { color: colors.ink }]}>{title}</Text>
      <Text style={[styles.emptyBody, { color: colors.inkMuted }]}>{body}</Text>
      {action && onPress ? (
        <Pressable
          onPress={onPress}
          style={[styles.retry, { backgroundColor: colors.tide }]}
        >
          <Text style={styles.retryText}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
function noticeIcon(type: NoticeType): keyof typeof Ionicons.glyphMap {
  return type === "group_expense"
    ? "receipt-outline"
    : type === "settlement"
      ? "swap-horizontal-outline"
      : type === "group_invite"
        ? "people-outline"
        : type === "budget_alert"
          ? "pie-chart-outline"
          : type === "bill_due"
            ? "calendar-outline"
            : type === "debt_due"
              ? "cash-outline"
              : type === "recurring_generated"
                ? "repeat-outline"
                : "information-circle-outline";
}
function formatRelativeTime(value: string) {
  const delta = Date.now() - new Date(value).getTime();
  if (delta < 60000) return "Vừa xong";
  if (delta < 3600000) return `${Math.floor(delta / 60000)} phút trước`;
  if (delta < 86400000) return `${Math.floor(delta / 3600000)} giờ trước`;
  return new Date(value).toLocaleDateString("vi-VN");
}

const styles = StyleSheet.create({
  trigger: {
    width: 44,
    height: 44,
    flexShrink: 0,
    borderRadius: 22,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    top: -3,
    right: -5,
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
  },
  badgeText: { color: "#fff", fontFamily: "BeVietnamPro_700Bold", fontSize: 7 },
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    height: "88%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingTop: space.sm,
    overflow: "hidden",
  },
  handle: { width: 42, height: 4, borderRadius: 2, alignSelf: "center" },
  header: {
    minHeight: 72,
    paddingHorizontal: space.lg,
    flexDirection: "row",
    alignItems: "center",
  },
  headerCopy: { flex: 1, minWidth: 0, paddingRight: space.sm },
  title: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 20,
    letterSpacing: -0.4,
  },
  subtitle: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: 2,
  },
  readAll: {
    minHeight: 38,
    paddingHorizontal: space.sm,
    justifyContent: "center",
  },
  readAllText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 9 },
  close: {
    width: 42,
    height: 42,
    flexShrink: 0,
    alignItems: "center",
    justifyContent: "center",
  },
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl },
  emptyContent: { flexGrow: 1 },
  notice: {
    width: "100%",
    minHeight: 82,
    borderBottomWidth: 1,
    paddingVertical: space.md,
    flexDirection: "row",
    alignItems: "center",
  },
  noticeIcon: {
    width: 42,
    height: 42,
    flexShrink: 0,
    borderRadius: 21,
    alignItems: "center",
    justifyContent: "center",
  },
  noticeCopy: { flex: 1, minWidth: 0, marginLeft: space.md },
  noticeTop: { flexDirection: "row", alignItems: "center" },
  noticeTitle: {
    flex: 1,
    minWidth: 0,
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 11,
  },
  unreadDot: {
    width: 7,
    height: 7,
    flexShrink: 0,
    borderRadius: 4,
    marginLeft: space.sm,
  },
  noticeBody: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 9,
    lineHeight: 14,
    marginTop: 3,
  },
  noticeTime: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 7,
    marginTop: 4,
  },
  empty: {
    flex: 1,
    minHeight: 260,
    alignItems: "center",
    justifyContent: "center",
    padding: space.xl,
  },
  emptyIcon: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: "center",
    justifyContent: "center",
  },
  emptyTitle: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 14,
    marginTop: space.lg,
  },
  emptyBody: {
    maxWidth: 280,
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 16,
    textAlign: "center",
    marginTop: space.xs,
  },
  retry: {
    minHeight: 42,
    borderRadius: radius.pill,
    paddingHorizontal: space.xl,
    alignItems: "center",
    justifyContent: "center",
    marginTop: space.lg,
  },
  retryText: {
    color: "#fff",
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 10,
  },
  push: {
    width: "100%",
    minHeight: 64,
    borderRadius: radius.card,
    paddingHorizontal: space.md,
    flexDirection: "row",
    alignItems: "center",
    marginTop: space.xl,
  },
  pushCopy: {
    flex: 1,
    minWidth: 0,
    marginLeft: space.md,
    marginRight: space.sm,
  },
  pushTitle: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  pushBody: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 9,
    marginTop: 2,
  },
  footerLoader: { padding: space.lg },
  loading: { padding: space.lg, gap: space.lg },
  loadingRow: { flexDirection: "row", alignItems: "center", gap: space.md },
  loadingCircle: { width: 42, height: 42, borderRadius: 21 },
  loadingCopy: { flex: 1, gap: 7 },
  loadingLine: { width: "66%", height: 11, borderRadius: 6 },
  loadingShort: { width: "88%", height: 9, borderRadius: 5 },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
});
