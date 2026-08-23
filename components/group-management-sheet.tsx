import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { useDialog } from "@/data/dialog-context";
import { useToast } from "@/data/toast-context";
import { supabase } from "@/lib/supabase";
import { radius, space, type AppColors } from "@/theme/tokens";
import { playSound } from "@/lib/sound-effects";

type Role = "owner" | "admin" | "member" | "viewer";
type Status = "active" | "suspended" | "invited";
type GroupMemberRow = {
  user_id: string;
  display_name: string;
  avatar_url: string | null;
  role: Role;
  status: Status;
  joined_at: string;
};

export function GroupManagementSheet({
  visible,
  groupId,
  groupName,
  workspaceType,
  currentUserId,
  closed,
  colors,
  onClose,
  onChanged,
}: {
  visible: boolean;
  groupId: string | null;
  groupName: string;
  workspaceType: "family" | "business";
  currentUserId: string;
  closed: boolean;
  colors: AppColors;
  onClose: () => void;
  onChanged: () => Promise<void>;
}) {
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  const { showDialog } = useDialog();
  const { showToast } = useToast();
  const [members, setMembers] = useState<GroupMemberRow[]>([]);
  const [loading, setLoading] = useState(false);
  const load = useCallback(async () => {
    if (!groupId) return;
    setLoading(true);
    const { data, error } = await supabase.rpc("list_group_members", {
      p_group_id: groupId,
    });
    setLoading(false);
    if (error) showToast(error.message, "error");
    else setMembers((data ?? []) as GroupMemberRow[]);
  }, [groupId, showToast]);
  useEffect(() => {
    if (visible) void load();
  }, [load, visible]);
  const me = members.find((item) => item.user_id === currentUserId);
  const canManage = me?.role === "owner" || me?.role === "admin";
  const run = async (
    task: () => PromiseLike<{ error: { message: string } | null }>,
    success: string,
  ) => {
    const { error } = await task();
    if (error) {
      showToast(error.message, "error");
      return false;
    }
    await Promise.all([load(), onChanged()]);
    showToast(success, "success");
    return true;
  };
  const changeRole = (member: GroupMemberRow) =>
    showDialog({
      title: `Vai trò của ${member.display_name}`,
      message:
        "Viewer chỉ xem; thành viên được thêm chi phí; quản trị viên quản lý thành viên và lời mời.",
      tone: "info",
      icon: "shield-outline",
      actions: (["admin", "member", "viewer"] as Role[]).map((role) => ({
        label: roleLabel(role),
        variant:
          role === member.role ? ("primary" as const) : ("secondary" as const),
        onPress: () =>
          void run(
            () =>
              supabase.rpc("manage_group_member", {
                p_group_id: groupId,
                p_user_id: member.user_id,
                p_action: "set_role",
                p_role: role,
              }),
            `Đã đổi vai trò thành ${roleLabel(role).toLowerCase()}.`,
          ),
      })),
    });
  const manage = (member: GroupMemberRow) => {
    if (!groupId) return;
    const suspended = member.status === "suspended";
    showDialog({
      title: member.display_name,
      message: `${roleLabel(member.role)} · ${statusLabel(member.status)}`,
      tone: "info",
      icon: "person-outline",
      actions: [
        ...(me?.role === "owner"
          ? [
              {
                label: "Đổi vai trò",
                variant: "secondary" as const,
                onPress: () => changeRole(member),
              },
            ]
          : []),
        {
          label: suspended ? "Mở khóa" : "Tạm khóa",
          variant: "secondary",
          onPress: () =>
            void run(
              () =>
                supabase.rpc("manage_group_member", {
                  p_group_id: groupId,
                  p_user_id: member.user_id,
                  p_action: suspended ? "activate" : "suspend",
                  p_role: null,
                }),
              suspended ? "Đã mở khóa thành viên." : "Đã tạm khóa thành viên.",
            ),
        },
        {
          label: "Xóa khỏi nhóm",
          variant: "danger",
          onPress: () =>
            void run(
              () =>
                supabase.rpc("manage_group_member", {
                  p_group_id: groupId,
                  p_user_id: member.user_id,
                  p_action: "remove",
                  p_role: null,
                }),
              "Đã xóa thành viên khỏi nhóm.",
            ),
        },
      ],
    });
  };
  const transfer = (member: GroupMemberRow) =>
    showDialog({
      title: "Chuyển quyền chủ nhóm?",
      message: `${member.display_name} sẽ trở thành chủ nhóm; bạn chuyển thành quản trị viên.`,
      tone: "warning",
      icon: "swap-horizontal-outline",
      actions: [
        { label: "Hủy", variant: "secondary" },
        {
          label: "Chuyển quyền",
          variant: "danger",
          onPress: () =>
            void run(
              () =>
                supabase.rpc("transfer_group_ownership", {
                  p_group_id: groupId,
                  p_new_owner_id: member.user_id,
                }),
              "Đã chuyển quyền chủ nhóm.",
            ),
        },
      ],
    });
  const configureWorkspace = async (next: "family" | "business") => {
    if (!groupId || next === workspaceType) return;
    await run(
      () =>
        supabase.rpc("configure_group_workspace", {
          p_group_id: groupId,
          p_workspace_type: next,
        }),
      next === "family"
        ? "Đã chuyển sang không gian gia đình."
        : "Đã chuyển sang không gian doanh nghiệp.",
    );
  };
  const leave = () =>
    showDialog({
      title: "Rời nhóm?",
      message: `Bạn sẽ mất quyền truy cập ${groupName}. Dữ liệu chung vẫn được giữ cho các thành viên còn lại.`,
      tone: "warning",
      icon: "exit-outline",
      actions: [
        { label: "Ở lại", variant: "secondary" },
        {
          label: "Rời nhóm",
          variant: "danger",
          onPress: async () => {
            if (
              await run(
                () => supabase.rpc("leave_group", { p_group_id: groupId }),
                "Bạn đã rời nhóm.",
              )
            )
              onClose();
          },
        },
      ],
    });
  const closeOrDelete = (permanent: boolean) =>
    showDialog({
      title: permanent ? "Xóa vĩnh viễn nhóm?" : "Đóng nhóm?",
      message: permanent
        ? "Toàn bộ chi phí, phần chia, quyết toán, lời mời và audit log sẽ bị xóa. Không thể hoàn tác."
        : "Nhóm chuyển sang chỉ đọc; lịch sử vẫn được giữ.",
      tone: "danger",
      icon: permanent ? "trash-outline" : "lock-closed-outline",
      actions: [
        { label: "Hủy", variant: "secondary" },
        {
          label: permanent ? "Xóa vĩnh viễn" : "Đóng nhóm",
          variant: "danger",
          onPress: async () => {
            if (
              await run(
                () =>
                  supabase.rpc("close_group", {
                    p_group_id: groupId,
                    p_delete_permanently: permanent,
                  }),
                permanent ? "Đã xóa nhóm." : "Đã đóng nhóm.",
              )
            )
              onClose();
          },
        },
      ],
    });

  const footer =
    me?.role !== "owner" ? (
      <View style={styles.footer}>
        <Pressable
          onPress={leave}
          style={[styles.secondary, { borderColor: colors.mist }]}
        >
          <Ionicons name="exit-outline" size={18} color={colors.coral} />
          <Text style={[styles.secondaryText, { color: colors.coral }]}>
            Rời nhóm
          </Text>
        </Pressable>
      </View>
    ) : (
      <View style={styles.footer}>
        <Pressable
          disabled={closed}
          onPress={() => closeOrDelete(false)}
          style={[
            styles.secondary,
            { borderColor: colors.mist },
            closed && styles.disabled,
          ]}
        >
          <Ionicons name="lock-closed-outline" size={18} color={colors.ink} />
          <Text style={[styles.secondaryText, { color: colors.ink }]}>
            Đóng nhóm
          </Text>
        </Pressable>
        <Pressable
          onPress={() => closeOrDelete(true)}
          style={[styles.danger, { backgroundColor: colors.coral }]}
        >
          <Ionicons name="trash-outline" size={18} color={colors.white} />
          <Text style={styles.dangerText}>Xóa vĩnh viễn</Text>
        </Pressable>
      </View>
    );

  const listHeader = (
    <>
      <Text style={[styles.eyebrow, { color: colors.inkMuted }]}>
        LOẠI KHÔNG GIAN
      </Text>
      <View style={[styles.workspace, { backgroundColor: colors.surface }]}>
        {(["family", "business"] as const).map((type) => {
          const active = workspaceType === type;
          return (
            <Pressable
              key={type}
              disabled={me?.role !== "owner" || closed}
              onPress={() => void configureWorkspace(type)}
              style={[
                styles.workspaceOption,
                active && { backgroundColor: colors.tide },
              ]}
            >
              <Ionicons
                name={type === "family" ? "home-outline" : "business-outline"}
                size={17}
                color={active ? colors.white : colors.inkMuted}
              />
              <Text
                style={[
                  styles.workspaceText,
                  { color: active ? colors.white : colors.inkMuted },
                ]}
              >
                {type === "family" ? "Gia đình" : "Doanh nghiệp"}
              </Text>
            </Pressable>
          );
        })}
      </View>
      <View
        style={[styles.permissionInfo, { backgroundColor: colors.tideSoft }]}
      >
        <Ionicons
          name="shield-checkmark-outline"
          size={18}
          color={colors.tide}
        />
        <Text style={[styles.permissionText, { color: colors.tide }]}>
          Chủ nhóm có toàn quyền. Quản trị viên quản lý thành viên và chi phí.
          Thành viên ghi chi phí. Người xem chỉ đọc.
        </Text>
      </View>
      <Text
        style={[
          styles.eyebrow,
          styles.memberEyebrow,
          { color: colors.inkMuted },
        ]}
      >
        THÀNH VIÊN
      </Text>
    </>
  );
  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <SafeAreaView
        edges={["bottom"]}
        style={[styles.overlay, { backgroundColor: colors.overlay }]}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.sheet, { backgroundColor: colors.paper }]}>
          <View style={[styles.handle, { backgroundColor: colors.mist }]} />
          <View style={styles.header}>
            <View style={styles.headerCopy}>
              <Text
                numberOfLines={1}
                style={[styles.title, { color: colors.ink }]}
              >
                Quản lý {groupName}
              </Text>
              <Text style={[styles.subtitle, { color: colors.inkMuted }]}>
                {closed
                  ? "Nhóm đã đóng · chỉ đọc"
                  : `${workspaceType === "family" ? "Gia đình" : "Doanh nghiệp"} · quyền được kiểm soát tại database`}
              </Text>
            </View>
            <Pressable onPress={onClose} style={styles.close}>
              <Ionicons name="close" size={22} color={colors.ink} />
            </Pressable>
          </View>
          {loading ? (
            <ActivityIndicator color={colors.tide} style={styles.loader} />
          ) : (
            <FlatList
              data={members}
              keyExtractor={(item) => item.user_id}
              contentContainerStyle={styles.list}
              ListHeaderComponent={listHeader}
              renderItem={({ item, index }) => (
                <View
                  style={[
                    styles.row,
                    index > 0 && {
                      borderTopWidth: 1,
                      borderTopColor: colors.mist,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.avatar,
                      {
                        backgroundColor:
                          item.status === "suspended"
                            ? colors.coralSoft
                            : colors.tideSoft,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.avatarText,
                        {
                          color:
                            item.status === "suspended"
                              ? colors.coral
                              : colors.tide,
                        },
                      ]}
                    >
                      {initials(item.display_name)}
                    </Text>
                  </View>
                  <View style={styles.copy}>
                    <Text
                      numberOfLines={1}
                      style={[styles.name, { color: colors.ink }]}
                    >
                      {item.display_name}
                      {item.user_id === currentUserId ? " · Bạn" : ""}
                    </Text>
                    <Text style={[styles.meta, { color: colors.inkMuted }]}>
                      {roleLabel(item.role)} · {statusLabel(item.status)}
                    </Text>
                  </View>
                  {item.user_id !== currentUserId &&
                  canManage &&
                  item.role !== "owner" ? (
                    <View style={styles.rowActions}>
                      {me?.role === "owner" && item.status === "active" ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Chuyển quyền chủ nhóm"
                          onPress={() => transfer(item)}
                          style={styles.mini}
                        >
                          <Ionicons
                            name="swap-horizontal-outline"
                            size={17}
                            color={colors.tide}
                          />
                        </Pressable>
                      ) : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityLabel="Quản lý thành viên"
                        onPress={() => manage(item)}
                        style={styles.mini}
                      >
                        <Ionicons
                          name="ellipsis-horizontal"
                          size={18}
                          color={colors.ink}
                        />
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              )}
              ListFooterComponent={footer}
            />
          )}
        </View>
      </SafeAreaView>
    </Modal>
  );
}

const roleLabel = (role: Role) =>
  role === "owner"
    ? "Chủ nhóm"
    : role === "admin"
      ? "Quản trị viên"
      : role === "viewer"
        ? "Chỉ xem"
        : "Thành viên";
const statusLabel = (status: Status) =>
  status === "active"
    ? "Đang hoạt động"
    : status === "suspended"
      ? "Đã khóa"
      : "Đang mời";
const initials = (name: string) =>
  name
    .split(/\s+/)
    .map((part) => part[0])
    .join("")
    .slice(-2)
    .toUpperCase();
const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    height: "88%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    overflow: "hidden",
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: radius.pill,
    alignSelf: "center",
    marginTop: space.sm,
  },
  header: {
    minHeight: 74,
    paddingHorizontal: space.lg,
    flexDirection: "row",
    alignItems: "center",
  },
  headerCopy: { flex: 1, minWidth: 0, paddingRight: space.md },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 18 },
  subtitle: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: 3,
  },
  close: {
    width: 42,
    height: 42,
    alignItems: "center",
    justifyContent: "center",
  },
  loader: { marginTop: space.xxl },
  list: { paddingHorizontal: space.lg, paddingBottom: space.xxl },
  eyebrow: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 8,
    letterSpacing: 1,
    marginBottom: space.sm,
  },
  memberEyebrow: { marginTop: space.xl },
  workspace: {
    width: "100%",
    flexDirection: "row",
    padding: 4,
    borderRadius: radius.pill,
    gap: 4,
  },
  workspaceOption: {
    flex: 1,
    minWidth: 0,
    minHeight: 42,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  workspaceText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 },
  permissionInfo: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.field,
    marginTop: space.md,
  },
  permissionText: {
    flex: 1,
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 9,
    lineHeight: 14,
  },
  row: {
    width: "100%",
    minHeight: 68,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
  },
  avatar: {
    width: 40,
    height: 40,
    flexShrink: 0,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
  },
  avatarText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 9 },
  copy: { flex: 1, minWidth: 0, marginLeft: space.md },
  name: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  meta: { fontFamily: "BeVietnamPro_400Regular", fontSize: 8, marginTop: 3 },
  rowActions: { flexShrink: 0, flexDirection: "row", gap: space.xs },
  mini: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  footer: { gap: space.sm, marginTop: space.xl },
  secondary: {
    width: "100%",
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  secondaryText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  danger: {
    width: "100%",
    minHeight: 48,
    borderRadius: radius.pill,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  dangerText: {
    color: "#fff",
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 11,
  },
  disabled: { opacity: 0.42 },
});
