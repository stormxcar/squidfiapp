import { useEffect, useState } from "react";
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
import { ProfileButton } from "@/components/profile-button";
import { useTheme } from "@/theme/theme-context";
import { playSound } from "@/lib/sound-effects";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useAuth } from "@/data/auth-context";
import { useBlocking } from "@/data/blocking-context";
import { Image as ExpoImage } from "expo-image";
import { useToast } from "@/data/toast-context";
import { ScreenHeader } from "@/components/ui";
import { NotificationButton } from "@/components/notification-center";
import { useDialog } from "@/data/dialog-context";
import { SettingsSkeleton } from "@/components/skeleton";

const supportItems = [
  {
    icon: "compass-outline",
    label: "Hướng dẫn sử dụng",
    description: "Tour và tài liệu cho người mới",
    action: "help",
  },
  {
    icon: "help-circle-outline",
    label: "Câu hỏi thường gặp",
    description: "Giải đáp cách dùng và nghiệp vụ chi tiêu",
    action: "faq",
  },
  {
    icon: "information-circle-outline",
    label: "Giới thiệu Mực",
    description: "Mục tiêu và cách ứng dụng vận hành",
    action: "about",
  },
  {
    icon: "shield-checkmark-outline",
    label: "Quyền riêng tư",
    description: "Dữ liệu được bảo vệ theo từng tài khoản",
    action: "privacy",
  },
  {
    icon: "document-text-outline",
    label: "Điều khoản sử dụng",
    description: "Quyền, trách nhiệm và giới hạn dịch vụ",
    action: "terms",
  },
  {
    icon: "build-outline",
    label: "Thông số ứng dụng",
    description: "Phiên bản và nền tảng đang sử dụng",
    action: "version",
  },
] as const;

export default function SettingsScreen() {
  const { colors, mode, accent } = useTheme();
  const {
    profile,
    session,
    refreshProfile,
    signOut,
    loading: authLoading,
  } = useAuth();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const styles = createStyles(colors);
  const [refreshing, setRefreshing] = useState(false);
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => setAvatarFailed(false), [profile?.avatarUrl]);
  const refresh = async () => {
    playSound("refresh");
    setRefreshing(true);
    try {
      await refreshProfile();
    } finally {
      setRefreshing(false);
    }
  };
  const openSupport = (action: (typeof supportItems)[number]["action"]) => {
    if (action === "help") {
      router.push("/help");
      return;
    }
    if (action === "faq") {
      router.push({ pathname: "/help", params: { tab: "faq" } } as never);
      return;
    }
    if (action === "about")
      showDialog({
        title: "Mực",
        message:
          "Ứng dụng quản lý chi tiêu cá nhân và nhóm, đồng bộ an toàn với tài khoản của bạn.",
        icon: "sparkles-outline",
      });
    if (action === "privacy") {
      router.push({ pathname: "/legal", params: { type: "privacy" } } as never);
      return;
    }
    if (action === "terms") {
      router.push({ pathname: "/legal", params: { type: "terms" } } as never);
      return;
    }
    if (action === "version")
      showDialog({
        title: "Thông số ứng dụng",
        message: "Mực 1.0.0\nExpo SDK 54\nReact Native 0.81.5\nSupabase Cloud",
        icon: "build-outline",
      });
  };
  const logOut = () =>
    showDialog({
      title: "Đăng xuất?",
      message: "Dữ liệu đã đồng bộ vẫn an toàn trên Supabase.",
      tone: "warning",
      icon: "log-out-outline",
      actions: [
        { label: "Ở lại", variant: "secondary" },
        {
          label: "Đăng xuất",
          variant: "danger",
          onPress: () =>
            runBlocking(signOut, "Đang đăng xuất")
              .then(() => router.replace("/auth" as never))
              .catch((error) =>
                showToast(
                  error instanceof Error
                    ? error.message
                    : "Chưa thể đăng xuất.",
                  "error",
                ),
              ),
        },
      ],
    });
  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={refresh}
            tintColor={colors.tide}
          />
        }
      >
        <ScreenHeader
          title="Cài đặt"
          subtitle="Tùy chỉnh trải nghiệm Mực"
          right={
            <View style={styles.headerActions}>
              <NotificationButton />
              <ProfileButton />
            </View>
          }
        />
        {authLoading ? (
          <SettingsSkeleton />
        ) : (
          <>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/search")}
              style={({ pressed }) => [
                styles.searchRow,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="search-outline" size={19} color={colors.tide} />
              <Text style={styles.searchText}>Tìm chức năng trong Mực</Text>
              <Ionicons
                name="chevron-forward"
                size={17}
                color={colors.inkMuted}
              />
            </Pressable>

            <Text style={styles.section}>Tài khoản</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/profile")}
              style={({ pressed }) => [
                styles.accountCard,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.accountAvatar}>
                {profile?.avatarUrl && !avatarFailed ? (
                  <ExpoImage
                    source={profile.avatarUrl}
                    contentFit="cover"
                    transition={150}
                    onError={() => setAvatarFailed(true)}
                    style={styles.accountAvatarImage}
                  />
                ) : (
                  <Text style={styles.accountInitials}>
                    {getInitials(
                      profile?.displayName || session?.user.email || "M",
                    )}
                  </Text>
                )}
              </View>
              <View style={styles.accountBody}>
                <Text numberOfLines={1} style={styles.accountName}>
                  {profile?.displayName || "Hoàn thiện hồ sơ"}
                </Text>
                <Text numberOfLines={1} style={styles.accountEmail}>
                  {session?.user.email}
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>

            <Text style={styles.section}>Giao diện</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/appearance" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons
                  name="color-palette-outline"
                  size={20}
                  color={colors.tide}
                />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Giao diện & màu sắc</Text>
                <Text style={styles.rowDescription}>
                  {mode === "light"
                    ? "Sáng"
                    : mode === "dark"
                      ? "Tối"
                      : "Theo máy"}{" "}
                  | {accent}
                </Text>
              </View>
              <View
                style={[styles.themeSwatch, { backgroundColor: colors.tide }]}
              />
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/dashboard-settings" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons
                  name="options-outline"
                  size={20}
                  color={colors.tide}
                />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Tùy chỉnh Tổng quan</Text>
                <Text style={styles.rowDescription}>
                  Sắp xếp và ẩn các section không cần thiết
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/widget-settings" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons
                  name="phone-portrait-outline"
                  size={20}
                  color={colors.tide}
                />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Widget màn hình chính</Text>
                <Text style={styles.rowDescription}>
                  Số dư, thu chi và quyền riêng tư trên Android
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>

            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/security" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                { width: "100%", flexDirection: "row", alignItems: "center" },
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons
                  name="shield-checkmark-outline"
                  size={20}
                  color={colors.tide}
                />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Bảo mật ứng dụng</Text>
                <Text style={styles.rowDescription}>
                  PIN và Face ID / vân tay trên thiết bị
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/account-security" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons name="key-outline" size={20} color={colors.tide} />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Tài khoản & phiên đăng nhập</Text>
                <Text style={styles.rowDescription}>
                  Đổi email, thu hồi thiết bị và xóa tài khoản
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/export" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons name="share-outline" size={20} color={colors.tide} />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Xuất & sao lưu dữ liệu</Text>
                <Text style={styles.rowDescription}>
                  PDF, ảnh, CSV và JSON backup/restore
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/bills" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons name="repeat-outline" size={20} color={colors.tide} />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Hóa đơn định kỳ</Text>
                <Text style={styles.rowDescription}>
                  Theo dõi kỳ thanh toán và nhắc hạn
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/goals" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons name="flag-outline" size={20} color={colors.tide} />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Mục tiêu tiết kiệm</Text>
                <Text style={styles.rowDescription}>
                  Theo dõi quỹ dự phòng và kế hoạch lớn
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/debts" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons
                  name="swap-vertical-outline"
                  size={20}
                  color={colors.tide}
                />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Nợ cá nhân</Text>
                <Text style={styles.rowDescription}>
                  Theo dõi khoản cho mượn và cần trả
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/recurring-transactions" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons name="repeat-outline" size={20} color={colors.tide} />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Giao dịch định kỳ</Text>
                <Text style={styles.rowDescription}>
                  Tự tạo khoản lặp lại khi đến ngày
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/import-csv" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons
                  name="cloud-upload-outline"
                  size={20}
                  color={colors.tide}
                />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Nhập CSV ngân hàng</Text>
                <Text style={styles.rowDescription}>
                  Xem trước và bỏ qua giao dịch trùng
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>

            <Text style={styles.section}>Tự động hóa và quản trị</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/report-schedules" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons
                  name="calendar-outline"
                  size={20}
                  color={colors.tide}
                />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Lịch gửi báo cáo</Text>
                <Text style={styles.rowDescription}>
                  Tự nhắc báo cáo tuần hoặc tháng bằng push
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/report-sharing" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons name="link-outline" size={20} color={colors.tide} />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Chia sẻ báo cáo an toàn</Text>
                <Text style={styles.rowDescription}>
                  Giới hạn email, quyền tải, thời hạn và lượt xem
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/categorization-rules" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons name="flash-outline" size={20} color={colors.tide} />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Tự động phân loại</Text>
                <Text style={styles.rowDescription}>
                  Áp danh mục theo nội dung, merchant hoặc tài khoản
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/personal-audit" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons name="time-outline" size={20} color={colors.tide} />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Lịch sử thay đổi cá nhân</Text>
                <Text style={styles.rowDescription}>
                  Theo dõi thao tác dữ liệu mà không lưu nội dung nhạy cảm
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>

            <Text style={styles.section}>Hỗ trợ và thông tin</Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.push("/manage-finance" as never)}
              style={({ pressed }) => [
                styles.manageRow,
                pressed && styles.pressed,
              ]}
            >
              <View style={styles.icon}>
                <Ionicons
                  name="construct-outline"
                  size={20}
                  color={colors.tide}
                />
              </View>
              <View style={styles.supportCopy}>
                <Text style={styles.rowText}>Tài khoản & danh mục</Text>
                <Text style={styles.rowDescription}>
                  Thêm, sửa hoặc ẩn dữ liệu tài chính
                </Text>
              </View>
              <Ionicons
                name="chevron-forward"
                size={18}
                color={colors.inkMuted}
              />
            </Pressable>
            <View style={styles.card}>
              {supportItems.map((item, index) => (
                <Pressable
                  key={item.action}
                  accessibilityRole="button"
                  onPress={() => openSupport(item.action)}
                  style={({ pressed }) => [
                    styles.supportRow,
                    index > 0 && styles.divider,
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.icon}>
                    <Ionicons name={item.icon} size={20} color={colors.tide} />
                  </View>
                  <View style={styles.supportCopy}>
                    <Text style={styles.rowText}>{item.label}</Text>
                    <Text style={styles.rowDescription}>
                      {item.description}
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={colors.inkMuted}
                  />
                </Pressable>
              ))}
            </View>

            <Pressable
              accessibilityRole="button"
              onPress={logOut}
              style={({ pressed }) => [
                styles.logout,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="log-out-outline" size={19} color={colors.coral} />
              <Text style={styles.logoutText}>Đăng xuất</Text>
            </Pressable>
            <Text style={styles.version}>Mực 1.0.0</Text>
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function getInitials(value: string) {
  return value
    .trim()
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(-2)
    .toLocaleUpperCase("vi");
}
const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    content: { width: "100%", padding: space.lg, paddingBottom: 42 },
    headerActions: {
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
      gap: space.sm,
    },
    searchRow: {
      minHeight: 50,
      borderRadius: radius.field,
      borderWidth: 1,
      borderColor: colors.mist,
      backgroundColor: colors.surface,
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: space.lg,
      gap: space.sm,
      marginTop: space.xl,
    },
    searchText: {
      flex: 1,
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 12,
    },
    section: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 16,
      marginTop: space.xxl,
      marginBottom: space.md,
    },
    accountCard: {
      minHeight: 76,
      borderRadius: radius.card,
      backgroundColor: colors.hero,
      padding: space.md,
      flexDirection: "row",
      alignItems: "center",
    },
    accountAvatar: {
      width: 46,
      height: 46,
      borderRadius: 23,
      overflow: "hidden",
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    accountAvatarImage: { width: "100%", height: "100%" },
    accountInitials: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 12,
    },
    accountBody: { flex: 1, marginLeft: space.md },
    accountName: {
      color: colors.heroText,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 13,
    },
    accountEmail: {
      color: colors.heroMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      marginTop: 3,
    },
    card: {
      width: "100%",
      alignSelf: "stretch",
      borderRadius: radius.card,
      overflow: "hidden",
      backgroundColor: colors.surface,
    },
    manageRow: {
      width: "100%",
      alignSelf: "stretch",
      minHeight: 64,
      paddingHorizontal: space.lg,
      alignItems: "center",
      justifyContent: "flex-start",
      flexDirection: "row",
      flexWrap: "nowrap",
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      marginBottom: space.sm,
    },
    row: {
      width: "100%",
      alignSelf: "stretch",
      minHeight: 62,
      paddingHorizontal: space.lg,
      alignItems: "center",
      justifyContent: "flex-start",
      flexDirection: "row",
      flexWrap: "nowrap",
    },
    supportRow: {
      width: "100%",
      alignSelf: "stretch",
      minHeight: 64,
      paddingHorizontal: space.lg,
      alignItems: "center",
      justifyContent: "flex-start",
      flexDirection: "row",
      flexWrap: "nowrap",
    },
    divider: { borderTopColor: colors.mist, borderTopWidth: 1 },
    icon: {
      width: 38,
      height: 38,
      flexShrink: 0,
      borderRadius: 19,
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    rowText: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 12,
    },
    rowDescription: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 9,
      lineHeight: 13,
      marginTop: 1,
    },
    supportCopy: {
      flex: 1,
      minWidth: 0,
      marginLeft: space.md,
      paddingRight: space.sm,
      justifyContent: "center",
    },
    themeSwatch: {
      width: 24,
      height: 24,
      borderRadius: 12,
      flexShrink: 0,
      marginRight: space.sm,
      borderWidth: 3,
      borderColor: colors.paper,
    },
    logout: {
      minHeight: 50,
      borderRadius: radius.field,
      borderWidth: 1,
      borderColor: colors.coralSoft,
      backgroundColor: colors.surface,
      marginTop: space.xxl,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: space.sm,
    },
    logoutText: {
      color: colors.coral,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 12,
    },
    version: {
      textAlign: "center",
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
      marginTop: space.xl,
    },
    pressed: { opacity: 0.72 },
  });
