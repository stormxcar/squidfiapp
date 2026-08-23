import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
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
import { radius, space, type AppColors } from "@/theme/tokens";
import { InfoButton } from "@/components/info-button";
import { useTheme } from "@/theme/theme-context";
import { playSound } from "@/lib/sound-effects";
import { useAuth } from "@/data/auth-context";
import { useBlocking } from "@/data/blocking-context";
import { supabase } from "@/lib/supabase";
import { formatMoney } from "@/domain/money";
import { optimizeSettlements } from "@/domain/settlement";
import { Image as ExpoImage } from "expo-image";
import {
  GroupExpenseSheet,
  type GroupExpensePayload,
} from "@/components/group-expense-sheet";
import { GroupExpenseHistorySheet } from "@/components/group-expense-history-sheet";
import { GroupSettlementList } from "@/components/group-settlement-list";
import { GroupManagementSheet } from "@/components/group-management-sheet";
import { ContactPickerSheet } from "@/components/contact-picker-sheet";
import type { ExistingContact } from "expo-contacts";
import { useToast } from "@/data/toast-context";
import { useSupabaseRealtime } from "@/hooks/use-supabase-realtime";
import QRCode from "react-native-qrcode-svg";
import { captureRef } from "react-native-view-shot";
import { exportGroupReportPdf, shareCapturedImage } from "@/lib/export-utils";
import { FinanceListSkeleton } from "@/components/skeleton";
import { useDialog } from "@/data/dialog-context";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";

type Group = {
  id: string;
  name: string;
  closed_at: string | null;
  workspace_type: "family" | "business";
};
type Member = {
  id: string;
  name: string;
  realName: string;
  initials: string;
  avatarUrl: string | null;
  balance: number;
};
type Invite = {
  id: string;
  token_hash: string;
  expires_at: string;
  max_uses: number;
  used_count: number;
  revoked_at: string | null;
};
type AuditLog = {
  id: string;
  action: string;
  entity_type: string;
  created_at: string;
};
type GroupRole = "owner" | "admin" | "member" | "viewer";

const INVITE_TOKEN_STORAGE_PREFIX = "muc.group-invite-token.v1";

const inviteTokenStorageKey = (tokenHash: string) =>
  `${INVITE_TOKEN_STORAGE_PREFIX}.${tokenHash}`;

const hashInviteToken = (token: string) =>
  Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, token);

const saveInviteToken = async (tokenHash: string, token: string) => {
  try {
    await SecureStore.setItemAsync(inviteTokenStorageKey(tokenHash), token);
  } catch {
    // SecureStore may be unavailable in a restricted Expo Go environment.
  }
};

const deleteInviteToken = async (tokenHash: string) => {
  try {
    await SecureStore.deleteItemAsync(inviteTokenStorageKey(tokenHash));
  } catch {
    // A missing local token should not block revoking the server invitation.
  }
};

const inviteStatus = (invite: Invite) => {
  if (invite.revoked_at) return "Đã thu hồi";
  if (Date.parse(invite.expires_at) <= Date.now()) return "Đã hết hạn";
  if (invite.used_count >= invite.max_uses) return "Đã hết lượt";
  return "Đang hoạt động";
};

const isInviteActive = (invite: Invite) =>
  inviteStatus(invite) === "Đang hoạt động";

export default function GroupsScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { session } = useAuth();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const { showDialog } = useDialog();
  const [groups, setGroups] = useState<Group[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [expenseTotal, setExpenseTotal] = useState(0);
  const [expenseCount, setExpenseCount] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [aliasTarget, setAliasTarget] = useState<Member | null>(null);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [invites, setInvites] = useState<Invite[]>([]);
  const [inviteTokens, setInviteTokens] = useState<Record<string, string>>({});
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [auditCursor, setAuditCursor] = useState<{
    createdAt: string;
    id: string;
  } | null>(null);
  const [auditHasMore, setAuditHasMore] = useState(false);
  const [auditLoadingMore, setAuditLoadingMore] = useState(false);
  const [qrToken, setQrToken] = useState<string | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [loading, setLoading] = useState(true);
  const [settlementRefreshKey, setSettlementRefreshKey] = useState("");
  const [managementOpen, setManagementOpen] = useState(false);
  const [currentRole, setCurrentRole] = useState<GroupRole | null>(null);
  const refreshGeneration = useRef(0);

  const refresh = useCallback(async () => {
    if (!session?.user.id) return;
    const generation = ++refreshGeneration.current;
    const { data: groupRows, error: groupError } = await supabase
      .from("groups")
      .select("id,name,closed_at,workspace_type")
      .order("created_at", { ascending: false });
    if (groupError) throw groupError;
    const nextGroups = (groupRows ?? []) as Group[];
    if (generation !== refreshGeneration.current) return;
    setGroups(nextGroups);
    const groupId =
      selectedId && nextGroups.some((item) => item.id === selectedId)
        ? selectedId
        : nextGroups[0]?.id;
    setSelectedId(groupId ?? null);
    if (!groupId) {
      setMembers([]);
      setExpenseTotal(0);
      setExpenseCount(0);
      setCurrentRole(null);
      setAuditLogs([]);
      setAuditCursor(null);
      setAuditHasMore(false);
      return;
    }
    const [memberResult, summaryResult, auditResult] = await Promise.all([
      supabase
        .from("group_members")
        .select("user_id,role")
        .eq("group_id", groupId)
        .eq("status", "active"),
      supabase.rpc("get_group_summary", { p_group_id: groupId }),
      supabase.rpc("get_group_audit_logs_page", {
        p_group_id: groupId,
        p_cursor_created_at: null,
        p_cursor_id: null,
        p_limit: 8,
      }),
    ]);
    const detailError =
      memberResult.error ?? summaryResult.error ?? auditResult.error;
    if (detailError) throw detailError;
    const userIds = (memberResult.data ?? []).map((row: any) => row.user_id);
    setCurrentRole(
      ((memberResult.data ?? []).find(
        (row: any) => row.user_id === session.user.id,
      )?.role as GroupRole | undefined) ?? null,
    );
    const profileResult = userIds.length
      ? await supabase
          .from("profiles")
          .select("id,display_name,avatar_url")
          .in("id", userIds)
      : { data: [], error: null };
    if (profileResult.error) throw profileResult.error;
    const aliasResult = userIds.length
      ? await supabase
          .from("profile_aliases")
          .select("target_profile_id,alias")
          .in("target_profile_id", userIds)
      : { data: [], error: null };
    if (aliasResult.error) throw aliasResult.error;
    const aliases = new Map(
      (aliasResult.data ?? []).map((row: any) => [
        row.target_profile_id,
        row.alias,
      ]),
    );
    const balances = new Map(userIds.map((id: string) => [id, 0]));
    (summaryResult.data ?? []).forEach((row: any) =>
      balances.set(
        row.member_id,
        Number(row.paid_minor) - Number(row.owed_minor),
      ),
    );
    if (generation !== refreshGeneration.current) return;
    setMembers(
      (profileResult.data ?? []).map((row: any) => {
        const realName = row.display_name || "Thành viên";
        const name = aliases.get(row.id) || realName;
        return {
          id: row.id,
          name,
          realName,
          avatarUrl: row.avatar_url,
          initials: name
            .split(/\s+/)
            .map((part: string) => part[0])
            .join("")
            .slice(-2)
            .toUpperCase(),
          balance: balances.get(row.id) ?? 0,
        };
      }),
    );
    const summary = (summaryResult.data ?? [])[0];
    setExpenseTotal(Number(summary?.total_minor ?? 0));
    setExpenseCount(Number(summary?.expense_count ?? 0));
    const nextAuditLogs = (auditResult.data ?? []) as AuditLog[];
    const lastAuditLog = nextAuditLogs.at(-1);
    setAuditLogs(nextAuditLogs);
    setAuditCursor(
      lastAuditLog
        ? { createdAt: lastAuditLog.created_at, id: lastAuditLog.id }
        : null,
    );
    setAuditHasMore(nextAuditLogs.length === 8);
  }, [selectedId, session?.user.id]);

  const loadMoreAuditLogs = useCallback(async () => {
    if (!selectedId || !auditCursor || !auditHasMore || auditLoadingMore)
      return;
    setAuditLoadingMore(true);
    try {
      const { data, error } = await supabase.rpc("get_group_audit_logs_page", {
        p_group_id: selectedId,
        p_cursor_created_at: auditCursor.createdAt,
        p_cursor_id: auditCursor.id,
        p_limit: 20,
      });
      if (error) throw error;
      const next = (data ?? []) as AuditLog[];
      setAuditLogs((current) => {
        const ids = new Set(current.map((item) => item.id));
        return [...current, ...next.filter((item) => !ids.has(item.id))];
      });
      const last = next.at(-1);
      setAuditCursor(
        last ? { createdAt: last.created_at, id: last.id } : auditCursor,
      );
      setAuditHasMore(next.length === 20);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Chưa thể tải thêm hoạt động.",
        "error",
      );
    } finally {
      setAuditLoadingMore(false);
    }
  }, [auditCursor, auditHasMore, auditLoadingMore, selectedId, showToast]);

  useEffect(() => {
    setLoading(true);
    void runBlocking(refresh, "Đang tải nhóm")
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, [refresh, runBlocking]);
  const refreshRealtime = useCallback(async () => {
    await refresh();
    setSettlementRefreshKey(String(Date.now()));
  }, [refresh]);
  const realtimeStatus = useSupabaseRealtime(
    selectedId ? `group-live-${selectedId}` : null,
    selectedId
      ? [
          { table: "group_expenses", filter: `group_id=eq.${selectedId}` },
          { table: "group_members", filter: `group_id=eq.${selectedId}` },
          { table: "settlements", filter: `group_id=eq.${selectedId}` },
        ]
      : [],
    refreshRealtime,
  );
  const settlements = useMemo(() => {
    try {
      return optimizeSettlements(
        members.map((member) => ({
          memberId: member.id,
          amount: member.balance,
        })),
      );
    } catch {
      return [];
    }
  }, [members]);
  const selected = groups.find((item) => item.id === selectedId);
  const canWrite = !selected?.closed_at && currentRole !== "viewer";
  const canInvite =
    !selected?.closed_at &&
    (currentRole === "owner" || currentRole === "admin");
  const onRefresh = async () => {
    playSound("refresh");
    setRefreshing(true);
    try {
      await refresh();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Chưa thể làm mới nhóm.",
        "error",
      );
    } finally {
      setRefreshing(false);
    }
  };
  const loadInvites = async (newToken?: string) => {
    if (!selectedId) return;
    const { data, error } = await supabase
      .from("invitation_tokens")
      .select("id,token_hash,expires_at,max_uses,used_count,revoked_at")
      .eq("group_id", selectedId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    const rows = (data ?? []) as Invite[];
    if (newToken) {
      const tokenHash = await hashInviteToken(newToken);
      const createdInvite = rows.find((item) => item.token_hash === tokenHash);
      if (createdInvite) {
        await saveInviteToken(createdInvite.token_hash, newToken);
      }
    }
    const tokenEntries = await Promise.all(
      rows.map(async (item) => {
        try {
          const token = await SecureStore.getItemAsync(
            inviteTokenStorageKey(item.token_hash),
          );
          return token ? ([item.id, token] as const) : null;
        } catch {
          return null;
        }
      }),
    );
    setInvites(rows);
    setInviteTokens(
      Object.fromEntries(
        tokenEntries.filter(
          (entry): entry is readonly [string, string] => entry !== null,
        ),
      ),
    );
  };
  const inviteMember = async (days = 7, uses = 10) => {
    if (!selectedId) {
      showToast("Hãy chọn một nhóm trước khi mời thành viên.", "error");
      return;
    }
    try {
      await runBlocking(async () => {
        const { data, error } = await supabase.rpc("create_group_invite_v2", {
          p_group_id: selectedId,
          p_expires_in_days: days,
          p_max_uses: uses,
        });
        if (error) {
          const message =
            error.message.includes("does not exist") ||
            error.message.includes("schema cache")
              ? "Supabase chưa có migration lời mời. Hãy chạy migration mới nhất rồi thử lại."
              : error.message.includes("Chỉ chủ nhóm")
                ? "Chỉ chủ nhóm mới được tạo lời mời."
                : error.message;
          throw new Error(message);
        }
        const token = String(data);
        setQrToken(token);
        await loadInvites(token);
        await Share.share({
          message: `Tham gia nhóm ${selected?.name ?? "Mực"}: muc://invite?token=${encodeURIComponent(token)}`,
        });
      }, "Đang tạo lời mời");
      showToast(
        "Đã tạo liên kết. Bạn cũng có thể quét QR ngay trên màn hình.",
        "success",
      );
    } catch (error) {
      showDialog({
        title: "Chưa thể tạo lời mời",
        message:
          error instanceof Error ? error.message : "Vui lòng thử lại sau.",
        tone: "danger",
        icon: "link-outline",
      });
    }
  };
  const inviteContact = async (contact: ExistingContact) => {
    if (!selectedId) {
      showToast("Hãy chọn một nhóm trước khi mời thành viên.", "error");
      return;
    }
    setContactOpen(false);
    try {
      await runBlocking(async () => {
        const { data, error } = await supabase.rpc("create_group_invite_v2", {
          p_group_id: selectedId,
          p_expires_in_days: 7,
          p_max_uses: 10,
        });
        if (error) throw error;
        const destination =
          contact.phoneNumbers?.[0]?.number ??
          contact.emails?.[0]?.email ??
          "liên hệ của bạn";
        await loadInvites(String(data));
        await Share.share({
          title: `Mời ${contact.name}`,
          message: `Mời ${contact.name} (${destination}) tham gia nhóm ${selected?.name ?? "Mực"}: muc://invite?token=${data}`,
        });
      }, "Đang tạo lời mời");
      showToast(`Đã tạo lời mời cho ${contact.name}.`, "success");
    } catch (error) {
      showDialog({
        title: "Chưa thể tạo lời mời",
        message:
          error instanceof Error ? error.message : "Vui lòng thử lại sau.",
        tone: "danger",
        icon: "link-outline",
      });
    }
  };
  const shareInvite = async (invite: Invite) => {
    const token = inviteTokens[invite.id];
    if (!token) {
      showDialog({
        title: "Không còn token trên thiết bị",
        message:
          "Liên kết này được tạo trên thiết bị khác hoặc trước khi bật tính năng lưu an toàn. Hãy tạo một liên kết mới để chia sẻ.",
        tone: "info",
        icon: "lock-closed-outline",
      });
      return;
    }
    try {
      await Share.share({
        title: "Chia sẻ liên kết nhóm",
        message: `Tham gia nhóm ${selected?.name ?? "Mực"}: muc://invite?token=${encodeURIComponent(token)}`,
      });
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Chưa thể chia sẻ liên kết.",
        "error",
      );
    }
  };
  const saveGroupExpense = async (payload: GroupExpensePayload) => {
    if (!selectedId) return;
    await runBlocking(async () => {
      const { error } = await supabase.rpc("create_group_expense_with_splits", {
        p_group_id: selectedId,
        p_title: payload.title,
        p_total_minor: payload.totalMinor,
        p_paid_by: payload.paidBy,
        p_occurred_on: payload.occurredOn,
        p_split_method: payload.splitMethod,
        p_splits: payload.splits.map((item) => ({
          member_id: item.memberId,
          owed_minor: item.owedMinor,
        })),
      });
      if (error) throw error;
      await refresh();
    }, "Đang lưu chi phí nhóm");
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top"]}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.tide}
          />
        }
      >
        <View style={styles.header}>
          <View style={styles.headerCopy}>
            <Text numberOfLines={1} style={styles.title}>
              {selected?.name ?? "Chi tiêu nhóm"}
            </Text>
            <View style={styles.subtitleRow}>
              <View
                style={[
                  styles.liveDot,
                  {
                    backgroundColor:
                      realtimeStatus === "connected"
                        ? colors.tide
                        : realtimeStatus === "error"
                          ? colors.coral
                          : colors.inkMuted,
                  },
                ]}
              />
              <Text numberOfLines={1} style={styles.subtitle}>
                {selected
                  ? `${members.length} thành viên · ${expenseCount} khoản chi${selected.closed_at ? " · đã đóng" : currentRole === "viewer" ? " · chỉ xem" : ""}`
                  : "Chia sẻ minh bạch, quyết toán gọn hơn"}
              </Text>
            </View>
          </View>
          <View style={styles.headerActions}>
            {selected ? (
              <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Quản lý nhóm"
                  onPress={() => setManagementOpen(true)}
                  style={styles.invite}
                >
                  <Ionicons
                    name="settings-outline"
                    size={18}
                    color={colors.tide}
                  />
                </Pressable>
                {canInvite ? (
                  <>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Mời từ danh bạ"
                      onPress={() => setContactOpen(true)}
                      style={styles.invite}
                    >
                      <Ionicons
                        name="person-add-outline"
                        size={19}
                        color={colors.tide}
                      />
                    </Pressable>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Quản lý liên kết mời"
                      onPress={() => {
                        setInviteOpen(true);
                        void loadInvites();
                      }}
                      style={styles.invite}
                    >
                      <Ionicons
                        name="link-outline"
                        size={19}
                        color={colors.tide}
                      />
                    </Pressable>
                  </>
                ) : null}
                {canWrite ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Thêm chi phí nhóm"
                    onPress={() => setExpenseOpen(true)}
                    style={[styles.invite, styles.inviteActive]}
                  >
                    <Ionicons name="add" size={22} color={colors.white} />
                  </Pressable>
                ) : null}
              </>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tạo nhóm"
                onPress={() => setCreateOpen(true)}
                style={styles.invite}
              >
                <Ionicons name="add" size={22} color={colors.tide} />
              </Pressable>
            )}
          </View>
        </View>
        {groups.length ? (
          <ScrollView
            horizontal
            nestedScrollEnabled
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.groupTabs}
          >
            {groups.map((group) => (
              <Pressable
                key={group.id}
                onPress={() => setSelectedId(group.id)}
                style={[
                  styles.groupChip,
                  group.id === selectedId && styles.groupChipActive,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.groupChipText,
                    group.id === selectedId && styles.groupChipTextActive,
                  ]}
                >
                  {group.name}
                </Text>
              </Pressable>
            ))}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Tạo nhóm mới"
              onPress={() => setCreateOpen(true)}
              style={styles.groupAdd}
            >
              <Ionicons
                name="add-circle-outline"
                size={17}
                color={colors.tide}
              />
              <Text style={styles.groupAddText}>Nhóm mới</Text>
            </Pressable>
          </ScrollView>
        ) : null}
        {loading ? (
          <FinanceListSkeleton rows={5} />
        ) : !selected ? (
          <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Ionicons name="people-outline" size={25} color={colors.tide} />
            </View>
            <Text style={styles.emptyTitle}>Chưa có nhóm chi tiêu</Text>
            <Text style={styles.emptyBody}>
              Tạo nhóm trong bottom sheet để chuẩn bị chia hóa đơn và theo dõi
              quyết toán.
            </Text>
            <Pressable
              accessibilityRole="button"
              onPress={() => setCreateOpen(true)}
              style={styles.primary}
            >
              <Text style={styles.primaryText}>Tạo nhóm đầu tiên</Text>
            </Pressable>
          </View>
        ) : (
          <>
            <View style={styles.total}>
              <Text style={styles.totalLabel}>Tổng chi chung</Text>
              <Text style={styles.totalValue}>{formatMoney(expenseTotal)}</Text>
              <View style={styles.totalFooter}>
                <View style={styles.memberStack}>
                  {members.map((member, index) => (
                    <View
                      key={member.id}
                      style={[styles.avatar, { marginLeft: index ? -8 : 0 }]}
                    >
                      {member.avatarUrl ? (
                        <ExpoImage
                          source={member.avatarUrl}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          recyclingKey={`stack-${member.id}`}
                          style={styles.avatarImage}
                        />
                      ) : (
                        <Text style={styles.avatarText}>{member.initials}</Text>
                      )}
                    </View>
                  ))}
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Chia sẻ báo cáo nhóm"
                  onPress={() => setReportOpen(true)}
                  style={({ pressed }) => [
                    styles.reportButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="share-outline"
                    size={16}
                    color={colors.heroText}
                  />
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => setHistoryOpen(true)}
                  style={({ pressed }) => [
                    styles.historyButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name="time-outline"
                    size={16}
                    color={colors.heroText}
                  />
                  <Text style={styles.historyText}>Lịch sử</Text>
                  <Ionicons
                    name="chevron-forward"
                    size={15}
                    color={colors.heroMuted}
                  />
                </Pressable>
              </View>
            </View>
            <View style={styles.heading}>
              <View style={styles.headingLabel}>
                <Text style={styles.section}>Cần quyết toán</Text>
                <InfoButton
                  title="Quyết toán"
                  body="Theo dõi từ đề xuất đến trả một phần, trả đủ và người nhận xác nhận. Chỉ số tiền đã trả mới làm giảm số dư cần quyết toán."
                />
              </View>
              <Text style={styles.count}>{settlements.length} đề xuất</Text>
            </View>
            <GroupSettlementList
              groupId={selectedId!}
              currentUserId={session?.user.id ?? ""}
              members={members.map((member) => ({
                id: member.id,
                name: member.name,
              }))}
              proposals={settlements}
              readOnly={!canWrite}
              colors={colors}
              refreshKey={settlementRefreshKey}
              onChanged={refresh}
            />
            <Text style={styles.sectionStandalone}>Số dư thành viên</Text>
            <View style={styles.members}>
              {members.length ? (
                members.map((member, index) => (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Đặt biệt danh cho ${member.name}`}
                    onPress={() => setAliasTarget(member)}
                    key={member.id}
                    style={({ pressed }) => [
                      styles.memberRow,
                      index > 0 && styles.rowBorder,
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.memberAvatar}>
                      {member.avatarUrl ? (
                        <ExpoImage
                          source={member.avatarUrl}
                          contentFit="cover"
                          cachePolicy="memory-disk"
                          recyclingKey={`member-${member.id}`}
                          style={styles.memberAvatarImage}
                        />
                      ) : (
                        <Text style={styles.memberAvatarText}>
                          {member.initials}
                        </Text>
                      )}
                    </View>
                    <View style={styles.memberCopy}>
                      <Text style={styles.memberName}>{member.name}</Text>
                      {member.name !== member.realName ? (
                        <Text style={styles.realName}>{member.realName}</Text>
                      ) : (
                        <Text style={styles.realName}>
                          Chạm để đặt biệt danh
                        </Text>
                      )}
                    </View>
                    <View>
                      <Text
                        style={[
                          styles.memberAmount,
                          member.balance >= 0
                            ? styles.positive
                            : styles.negative,
                        ]}
                      >
                        {member.balance >= 0 ? "nhận lại" : "cần trả"}
                      </Text>
                      <Text style={styles.money}>
                        {formatMoney(member.balance)}
                      </Text>
                    </View>
                  </Pressable>
                ))
              ) : (
                <Text style={styles.noSettlement}>
                  Chưa có thành viên hoạt động.
                </Text>
              )}
            </View>
            <Text style={styles.sectionStandalone}>Hoạt động gần đây</Text>
            <View style={styles.members}>
              {auditLogs.length ? (
                auditLogs.map((log, index) => (
                  <View
                    key={log.id}
                    style={[styles.auditRow, index > 0 && styles.rowBorder]}
                  >
                    <Ionicons
                      name="pulse-outline"
                      size={17}
                      color={colors.tide}
                    />
                    <Text style={styles.auditText}>
                      {auditLabel(log)} ·{" "}
                      {new Date(log.created_at).toLocaleDateString("vi-VN")}
                    </Text>
                  </View>
                ))
              ) : (
                <Text style={styles.noSettlement}>
                  Chưa có thay đổi được ghi nhận.
                </Text>
              )}
              {auditHasMore ? (
                <Pressable
                  disabled={auditLoadingMore}
                  onPress={() => void loadMoreAuditLogs()}
                  style={({ pressed }) => [
                    styles.auditMore,
                    pressed && styles.pressed,
                  ]}
                >
                  {auditLoadingMore ? (
                    <ActivityIndicator size="small" color={colors.tide} />
                  ) : (
                    <>
                      <Text style={styles.auditMoreText}>
                        Xem thêm hoạt động
                      </Text>
                      <Ionicons
                        name="chevron-down"
                        size={15}
                        color={colors.tide}
                      />
                    </>
                  )}
                </Pressable>
              ) : null}
            </View>
          </>
        )}
      </ScrollView>
      <CreateGroupSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        colors={colors}
        onCreate={async (name) => {
          if (!session?.user.id) return;
          await runBlocking(async () => {
            const { error } = await supabase
              .from("groups")
              .insert({ name, created_by: session.user.id });
            if (error) throw error;
            await refresh();
          }, "Đang tạo nhóm");
        }}
      />
      <AliasSheet
        member={aliasTarget}
        colors={colors}
        onClose={() => setAliasTarget(null)}
        onSave={async (alias) => {
          if (!session?.user.id || !aliasTarget) return;
          await runBlocking(async () => {
            if (alias.trim()) {
              const { error } = await supabase.from("profile_aliases").upsert({
                owner_id: session.user.id,
                target_profile_id: aliasTarget.id,
                alias: alias.trim(),
              });
              if (error) throw error;
            } else {
              const { error } = await supabase
                .from("profile_aliases")
                .delete()
                .eq("target_profile_id", aliasTarget.id);
              if (error) throw error;
            }
            await refresh();
          }, "Đang lưu biệt danh");
        }}
      />
      <GroupExpenseSheet
        visible={expenseOpen}
        members={members.map((member) => ({
          id: member.id,
          name: member.name,
        }))}
        colors={colors}
        onClose={() => setExpenseOpen(false)}
        onSubmit={saveGroupExpense}
      />
      <GroupExpenseHistorySheet
        visible={historyOpen}
        groupId={selectedId}
        members={members.map((member) => ({
          id: member.id,
          name: member.name,
        }))}
        currentUserId={session?.user.id ?? ""}
        currentRole={currentRole}
        colors={colors}
        onClose={() => setHistoryOpen(false)}
        onChanged={refresh}
      />
      <GroupManagementSheet
        visible={managementOpen}
        groupId={selectedId}
        groupName={selected?.name ?? "Nhóm"}
        workspaceType={selected?.workspace_type ?? "family"}
        currentUserId={session?.user.id ?? ""}
        closed={Boolean(selected?.closed_at)}
        colors={colors}
        onClose={() => setManagementOpen(false)}
        onChanged={refresh}
      />
      <ContactPickerSheet
        visible={contactOpen}
        colors={colors}
        onClose={() => setContactOpen(false)}
        onSelect={(contact) => void inviteContact(contact)}
      />
      <InviteManagementSheet
        visible={inviteOpen}
        colors={colors}
        invites={invites}
        inviteTokens={inviteTokens}
        onClose={() => setInviteOpen(false)}
        onRefresh={() => void loadInvites()}
        onCreate={(days, uses) => void inviteMember(days, uses)}
        onShare={(invite) => void shareInvite(invite)}
        onRevoke={async (id) => {
          await runBlocking(async () => {
            const { error } = await supabase.rpc("revoke_group_invite", {
              p_invite_id: id,
            });
            if (error) throw error;
            const revokedInvite = invites.find((item) => item.id === id);
            if (revokedInvite) {
              await deleteInviteToken(revokedInvite.token_hash);
            }
            await loadInvites();
          }, "Đang thu hồi lời mời");
          showToast("Đã thu hồi liên kết mời.", "success");
        }}
      />
      <QrInviteSheet
        token={qrToken}
        groupName={selected?.name ?? "Mực"}
        colors={colors}
        onClose={() => setQrToken(null)}
      />
      <GroupReportSheet
        visible={reportOpen}
        groupName={selected?.name ?? "Mực"}
        total={expenseTotal}
        members={members}
        settlements={settlements}
        colors={colors}
        onClose={() => setReportOpen(false)}
      />
    </SafeAreaView>
  );
}

function auditLabel(log: AuditLog) {
  const entity =
    log.entity_type === "group_expense"
      ? "chi phí nhóm"
      : log.entity_type === "group_member"
        ? "thành viên"
        : "quyết toán";
  const action =
    log.action === "insert"
      ? "Đã thêm"
      : log.action === "update"
        ? "Đã cập nhật"
        : "Đã xóa";
  return `${action} ${entity}`;
}

function AliasSheet({
  member,
  colors,
  onClose,
  onSave,
}: {
  member: Member | null;
  colors: AppColors;
  onClose: () => void;
  onSave: (alias: string) => Promise<void>;
}) {
  const [alias, setAlias] = useState("");
  const { showDialog } = useDialog();
  useEffect(() => {
    if (member) playSound("transition");
  }, [member]);
  useEffect(
    () =>
      setAlias(member && member.name !== member.realName ? member.name : ""),
    [member],
  );
  const submit = async () => {
    try {
      await onSave(alias);
      onClose();
    } catch (error) {
      showDialog({
        title: "Chưa thể lưu biệt danh",
        message: error instanceof Error ? error.message : "Vui lòng thử lại.",
        tone: "danger",
        icon: "pricetag-outline",
      });
    }
  };
  return (
    <Modal
      transparent
      visible={Boolean(member)}
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={stylesSheet.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <SafeAreaView
          style={[stylesSheet.overlay, { backgroundColor: colors.overlay }]}
          edges={["bottom"]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View
            style={[stylesSheet.sheet, { backgroundColor: colors.surface }]}
          >
            <View
              style={[stylesSheet.handle, { backgroundColor: colors.mist }]}
            />
            <Text style={[stylesSheet.title, { color: colors.ink }]}>
              Biệt danh của {member?.realName}
            </Text>
            <Text style={[stylesSheet.subtitle, { color: colors.inkMuted }]}>
              Biệt danh này chỉ hiển thị trong tài khoản của bạn.
            </Text>
            <View
              style={[
                stylesSheet.inputWrap,
                { borderColor: colors.mist, backgroundColor: colors.paper },
              ]}
            >
              <Ionicons name="pricetag-outline" size={19} color={colors.tide} />
              <TextInput
                autoFocus
                value={alias}
                maxLength={40}
                onChangeText={setAlias}
                placeholder={member?.realName}
                placeholderTextColor={colors.inkMuted}
                style={[stylesSheet.input, { color: colors.ink }]}
                returnKeyType="done"
                onSubmitEditing={() => void submit()}
              />
            </View>
            <Pressable
              accessibilityRole="button"
              onPress={() => void submit()}
              style={[stylesSheet.button, { backgroundColor: colors.tide }]}
            >
              <Text style={[stylesSheet.buttonText, { color: colors.white }]}>
                {alias.trim() ? "Lưu biệt danh" : "Dùng tên thật"}
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function CreateGroupSheet({
  visible,
  onClose,
  onCreate,
  colors,
}: {
  visible: boolean;
  onClose: () => void;
  onCreate: (name: string) => Promise<void>;
  colors: AppColors;
}) {
  const [name, setName] = useState("");
  const { showDialog } = useDialog();
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  const nameError =
    name.length > 0 && name.trim().length < 2
      ? "Tên nhóm cần ít nhất 2 ký tự."
      : null;
  const canSubmit = name.trim().length >= 2 && !saving;
  const submit = async () => {
    if (!canSubmit) return;
    setSaving(true);
    try {
      await onCreate(name.trim());
      setName("");
      onClose();
    } catch (error) {
      showDialog({
        title: "Chưa thể tạo nhóm",
        message: error instanceof Error ? error.message : "Vui lòng thử lại.",
        tone: "danger",
        icon: "people-outline",
      });
    } finally {
      setSaving(false);
    }
  };
  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={stylesSheet.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <SafeAreaView
          style={[stylesSheet.overlay, { backgroundColor: colors.overlay }]}
          edges={["bottom"]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View
            style={[stylesSheet.sheet, { backgroundColor: colors.surface }]}
          >
            <View
              style={[stylesSheet.handle, { backgroundColor: colors.mist }]}
            />
            <Text style={[stylesSheet.title, { color: colors.ink }]}>
              Tạo nhóm chi tiêu
            </Text>
            <Text style={[stylesSheet.subtitle, { color: colors.inkMuted }]}>
              Tên nhóm giúp phân biệt gia đình, chuyến đi hoặc nhà chung.
            </Text>
            <View
              style={[
                stylesSheet.inputWrap,
                {
                  borderColor: nameError ? colors.coral : colors.mist,
                  backgroundColor: colors.paper,
                },
              ]}
            >
              <Ionicons name="people-outline" size={19} color={colors.tide} />
              <TextInput
                autoFocus
                value={name}
                onChangeText={setName}
                placeholder="Ví dụ: Chuyến đi Đà Lạt"
                placeholderTextColor={colors.inkMuted}
                style={[stylesSheet.input, { color: colors.ink }]}
                returnKeyType="done"
                onSubmitEditing={() => void submit()}
              />
            </View>
            {nameError ? (
              <Text style={[stylesSheet.error, { color: colors.coral }]}>
                {nameError}
              </Text>
            ) : null}
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canSubmit }}
              disabled={!canSubmit}
              onPress={() => void submit()}
              style={[
                stylesSheet.button,
                { backgroundColor: colors.tide },
                !canSubmit && stylesSheet.disabled,
              ]}
            >
              <Text style={[stylesSheet.buttonText, { color: colors.white }]}>
                {saving ? "Đang tạo…" : "Tạo nhóm"}
              </Text>
            </Pressable>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
function InviteManagementSheet({
  visible,
  colors,
  invites,
  inviteTokens,
  onClose,
  onRefresh,
  onCreate,
  onShare,
  onRevoke,
}: {
  visible: boolean;
  colors: AppColors;
  invites: Invite[];
  inviteTokens: Record<string, string>;
  onClose: () => void;
  onRefresh: () => void;
  onCreate: (days: number, uses: number) => void;
  onShare: (invite: Invite) => void;
  onRevoke: (id: string) => Promise<void>;
}) {
  const [days, setDays] = useState("7");
  const [uses, setUses] = useState("10");
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  const daysNumber = Number(days);
  const usesNumber = Number(uses);
  const daysError =
    !days || daysNumber < 1 || daysNumber > 30 ? "Từ 1 đến 30 ngày." : null;
  const usesError =
    !uses || usesNumber < 1 || usesNumber > 100 ? "Từ 1 đến 100 lượt." : null;
  const canCreate = !daysError && !usesError;
  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={inviteStyles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <SafeAreaView
          style={[inviteStyles.overlay, { backgroundColor: colors.overlay }]}
          edges={["bottom"]}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
          <View
            style={[inviteStyles.sheet, { backgroundColor: colors.surface }]}
          >
            <View style={inviteStyles.head}>
              <View>
                <Text style={[inviteStyles.title, { color: colors.ink }]}>
                  Liên kết mời nhóm
                </Text>
                <Text
                  style={[inviteStyles.subtitle, { color: colors.inkMuted }]}
                >
                  Giới hạn thời hạn và số lượt dùng để kiểm soát thành viên.
                </Text>
              </View>
              <Pressable onPress={onClose}>
                <Ionicons name="close" size={22} color={colors.inkMuted} />
              </Pressable>
            </View>
            <View style={inviteStyles.inline}>
              <View style={inviteStyles.field}>
                <Text
                  style={[
                    inviteStyles.label,
                    { color: daysError ? colors.coral : colors.inkMuted },
                  ]}
                >
                  Ngày hết hạn
                </Text>
                <TextInput
                  value={days}
                  onChangeText={(value) =>
                    setDays(value.replace(/\D/g, "").slice(0, 2))
                  }
                  keyboardType="number-pad"
                  style={[
                    inviteStyles.input,
                    {
                      color: colors.ink,
                      borderColor: daysError ? colors.coral : colors.mist,
                    },
                  ]}
                />
                {daysError ? (
                  <Text style={[inviteStyles.error, { color: colors.coral }]}>
                    {daysError}
                  </Text>
                ) : null}
              </View>
              <View style={inviteStyles.field}>
                <Text
                  style={[
                    inviteStyles.label,
                    { color: usesError ? colors.coral : colors.inkMuted },
                  ]}
                >
                  Số lượt dùng
                </Text>
                <TextInput
                  value={uses}
                  onChangeText={(value) =>
                    setUses(value.replace(/\D/g, "").slice(0, 3))
                  }
                  keyboardType="number-pad"
                  style={[
                    inviteStyles.input,
                    {
                      color: colors.ink,
                      borderColor: usesError ? colors.coral : colors.mist,
                    },
                  ]}
                />
                {usesError ? (
                  <Text style={[inviteStyles.error, { color: colors.coral }]}>
                    {usesError}
                  </Text>
                ) : null}
              </View>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityState={{ disabled: !canCreate }}
              disabled={!canCreate}
              onPress={() => onCreate(daysNumber, usesNumber)}
              style={[
                inviteStyles.create,
                { backgroundColor: colors.tide },
                !canCreate && inviteStyles.disabled,
              ]}
            >
              <Ionicons name="link-outline" size={18} color={colors.white} />
              <Text style={[inviteStyles.createText, { color: colors.white }]}>
                Tạo và chia sẻ liên kết
              </Text>
            </Pressable>
            <View style={inviteStyles.listHead}>
              <Text style={[inviteStyles.listTitle, { color: colors.ink }]}>
                Liên kết đang có
              </Text>
              <Pressable onPress={onRefresh}>
                <Ionicons
                  name="refresh-outline"
                  size={18}
                  color={colors.tide}
                />
              </Pressable>
            </View>
            <ScrollView style={inviteStyles.list}>
              {invites.length ? (
                invites.map((invite) => (
                  <View
                    key={invite.id}
                    style={[
                      inviteStyles.inviteRow,
                      { borderColor: colors.mist },
                    ]}
                  >
                    <View style={inviteStyles.inviteCopy}>
                      <Text
                        style={[inviteStyles.inviteDate, { color: colors.ink }]}
                      >
                        {new Date(invite.expires_at).toLocaleDateString(
                          "vi-VN",
                        )}{" "}
                        · {invite.used_count}/{invite.max_uses} lượt
                      </Text>
                      <Text
                        style={[
                          inviteStyles.inviteMeta,
                          { color: colors.inkMuted },
                        ]}
                      >
                        {inviteStatus(invite)}
                      </Text>
                    </View>
                    <View style={inviteStyles.inviteActions}>
                      {isInviteActive(invite) ? (
                        (() => {
                          const hasLocalToken = Boolean(inviteTokens[invite.id]);
                          return (
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={
                                hasLocalToken
                                  ? "Chia sẻ lại liên kết nhóm"
                                  : "Liên kết chưa được lưu trên thiết bị"
                              }
                              onPress={() => onShare(invite)}
                              style={inviteStyles.actionButton}
                            >
                              <Ionicons
                                name={
                                  hasLocalToken
                                    ? "share-social-outline"
                                    : "link-outline"
                                }
                                size={18}
                                color={
                                  hasLocalToken ? colors.tide : colors.inkMuted
                                }
                              />
                            </Pressable>
                          );
                        })()
                      ) : null}
                      {!invite.revoked_at ? (
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Thu hồi liên kết nhóm"
                          onPress={() => void onRevoke(invite.id)}
                          style={inviteStyles.actionButton}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={18}
                            color={colors.coral}
                          />
                        </Pressable>
                      ) : null}
                    </View>
                  </View>
                ))
              ) : (
                <Text style={[inviteStyles.empty, { color: colors.inkMuted }]}>
                  Chưa có liên kết nào.
                </Text>
              )}
            </ScrollView>
          </View>
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function QrInviteSheet({
  token,
  groupName,
  colors,
  onClose,
}: {
  token: string | null;
  groupName: string;
  colors: AppColors;
  onClose: () => void;
}) {
  const inviteUrl = token
    ? `muc://invite?token=${encodeURIComponent(token)}`
    : "";
  useEffect(() => {
    if (token) playSound("transition");
  }, [token]);
  return (
    <Modal
      transparent
      visible={Boolean(token)}
      animationType="fade"
      onRequestClose={onClose}
    >
      <View style={[qrStyles.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[qrStyles.card, { backgroundColor: colors.surface }]}>
          <View style={qrStyles.head}>
            <View>
              <Text style={[qrStyles.title, { color: colors.ink }]}>
                QR mời vào nhóm
              </Text>
              <Text style={[qrStyles.subtitle, { color: colors.inkMuted }]}>
                {groupName} · quét bằng máy ảnh
              </Text>
            </View>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.inkMuted} />
            </Pressable>
          </View>
          <View style={[qrStyles.qr, { backgroundColor: colors.white }]}>
            {inviteUrl ? (
              <QRCode
                value={inviteUrl}
                size={210}
                color="#102A2A"
                backgroundColor="#FFFFFF"
              />
            ) : null}
          </View>
          <Text style={[qrStyles.hint, { color: colors.inkMuted }]}>
            Mã QR chứa token có thời hạn và giới hạn lượt dùng. Không đăng công
            khai nếu không muốn người lạ tham gia.
          </Text>
          <View style={qrStyles.buttonRow}>
            <Pressable
              onPress={() =>
                void Share.share({
                  message: `Tham gia nhóm ${groupName}: ${inviteUrl}`,
                })
              }
              style={[qrStyles.share, { backgroundColor: colors.tide }]}
            >
              <Ionicons name="share-outline" size={18} color={colors.white} />
              <Text style={[qrStyles.shareText, { color: colors.white }]}>
                Chia sẻ
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                onClose();
                router.push("/invite-qr-scanner" as never);
              }}
              style={[
                qrStyles.scan,
                { borderColor: colors.mist, backgroundColor: colors.paper },
              ]}
            >
              <Ionicons name="scan-outline" size={18} color={colors.tide} />
              <Text style={[qrStyles.scanText, { color: colors.tide }]}>
                Quét QR
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

function GroupReportSheet({
  visible,
  groupName,
  total,
  members,
  settlements,
  colors,
  onClose,
}: {
  visible: boolean;
  groupName: string;
  total: number;
  members: Member[];
  settlements: { from: string; to: string; amount: number }[];
  colors: AppColors;
  onClose: () => void;
}) {
  const reportRef = useRef<View>(null);
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const [busy, setBusy] = useState<"image" | "pdf" | null>(null);
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  const data = { groupName, totalMinor: total, members, settlements };
  const shareImage = async () => {
    if (!reportRef.current) return;
    setBusy("image");
    try {
      const uri = await captureRef(reportRef, { format: "png", quality: 0.95 });
      await shareCapturedImage(uri);
    } finally {
      setBusy(null);
    }
  };
  const sharePdf = async () => {
    setBusy("pdf");
    try {
      await exportGroupReportPdf(data);
    } finally {
      setBusy(null);
    }
  };
  const runShare = async (task: () => Promise<void>, message: string) => {
    try {
      await runBlocking(task, message);
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : "Chưa thể chia sẻ báo cáo.",
        "error",
      );
    }
  };
  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={[reportStyles.overlay, { backgroundColor: colors.overlay }]}>
        <View style={[reportStyles.sheet, { backgroundColor: colors.paper }]}>
          <View style={reportStyles.head}>
            <View>
              <Text style={[reportStyles.title, { color: colors.ink }]}>
                Chia sẻ báo cáo nhóm
              </Text>
              <Text style={[reportStyles.subtitle, { color: colors.inkMuted }]}>
                Ảnh hoặc PDF, không bao gồm token mời.
              </Text>
            </View>
            <Pressable onPress={onClose}>
              <Ionicons name="close" size={22} color={colors.inkMuted} />
            </Pressable>
          </View>
          <View
            ref={reportRef}
            collapsable={false}
            style={[reportStyles.preview, { backgroundColor: colors.hero }]}
          >
            <Text style={[reportStyles.eyebrow, { color: colors.heroMuted }]}>
              MỰC · BÁO CÁO NHÓM
            </Text>
            <Text style={[reportStyles.groupName, { color: colors.heroText }]}>
              {groupName}
            </Text>
            <Text style={[reportStyles.total, { color: colors.heroText }]}>
              {formatMoney(total)}
            </Text>
            <Text style={[reportStyles.meta, { color: colors.heroMuted }]}>
              {members.length} thành viên · {settlements.length} lượt cần quyết
              toán
            </Text>
          </View>
          <View style={reportStyles.actions}>
            <Pressable
              disabled={Boolean(busy)}
              onPress={() => void runShare(shareImage, "Đang tạo ảnh báo cáo")}
              style={[
                reportStyles.action,
                { borderColor: colors.mist, backgroundColor: colors.surface },
              ]}
            >
              {busy === "image" ? (
                <ActivityIndicator color={colors.tide} />
              ) : (
                <Ionicons name="image-outline" size={20} color={colors.tide} />
              )}
              <Text style={[reportStyles.actionText, { color: colors.ink }]}>
                Chia sẻ ảnh
              </Text>
            </Pressable>
            <Pressable
              disabled={Boolean(busy)}
              onPress={() => void runShare(sharePdf, "Đang tạo PDF báo cáo")}
              style={[
                reportStyles.action,
                { borderColor: colors.mist, backgroundColor: colors.surface },
              ]}
            >
              {busy === "pdf" ? (
                <ActivityIndicator color={colors.tide} />
              ) : (
                <Ionicons
                  name="document-text-outline"
                  size={20}
                  color={colors.tide}
                />
              )}
              <Text style={[reportStyles.actionText, { color: colors.ink }]}>
                Chia sẻ PDF
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
const inviteStyles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    alignSelf: "stretch",
    maxHeight: "90%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: space.lg,
  },
  head: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "nowrap",
    justifyContent: "space-between",
    gap: space.md,
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 18,
  },
  subtitle: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 15,
    marginTop: 3,
    maxWidth: 280,
  },
  inline: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "nowrap",
    gap: space.sm,
    marginTop: space.lg,
  },
  field: { flex: 1, minWidth: 0 },
  label: { fontFamily: "BeVietnamPro_500Medium", fontSize: 9, marginBottom: 4 },
  input: {
    width: "100%",
    height: 44,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: space.md,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 12,
  },
  error: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 8,
    lineHeight: 12,
    marginTop: 4,
  },
  create: {
    width: "100%",
    minHeight: 46,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: space.sm,
    marginTop: space.md,
  },
  createText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  listHead: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "nowrap",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: space.xl,
    marginBottom: space.sm,
  },
  listTitle: {
    flexShrink: 1,
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 13,
  },
  list: { width: "100%", maxHeight: 180 },
  inviteRow: {
    width: "100%",
    minHeight: 54,
    borderWidth: 1,
    borderRadius: radius.field,
    paddingHorizontal: space.md,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: space.xs,
  },
  inviteCopy: { flex: 1, minWidth: 0, marginRight: space.sm },
  inviteActions: {
    flexShrink: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: space.xs,
  },
  actionButton: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: "center",
    justifyContent: "center",
  },
  inviteDate: { fontFamily: "BeVietnamPro_500Medium", fontSize: 10 },
  inviteMeta: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 9,
    marginTop: 3,
  },
  empty: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    textAlign: "center",
    padding: space.lg,
  },
  disabled: { opacity: 0.5 },
});
const qrStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: space.lg,
  },
  card: {
    width: "100%",
    borderRadius: radius.card,
    padding: space.lg,
    alignItems: "center",
  },
  head: {
    width: "100%",
    flexDirection: "row",
    justifyContent: "space-between",
  },
  title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 18 },
  subtitle: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: 3,
  },
  qr: { padding: space.md, borderRadius: radius.field, marginTop: space.xl },
  hint: {
    textAlign: "center",
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 16,
    marginTop: space.lg,
  },
  buttonRow: {
    width: "100%",
    flexDirection: "row",
    gap: space.sm,
    marginTop: space.lg,
  },
  share: {
    flex: 1,
    minHeight: 48,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: space.sm,
  },
  shareText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
  scan: {
    flex: 1,
    minHeight: 48,
    borderWidth: 1,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: space.sm,
  },
  scanText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 },
});
const reportStyles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    alignSelf: "stretch",
    maxHeight: "78%",
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    padding: space.lg,
  },
  head: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "nowrap",
    justifyContent: "space-between",
    gap: space.md,
  },
  title: {
    flex: 1,
    minWidth: 0,
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 18,
  },
  subtitle: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: 3,
  },
  preview: {
    width: "100%",
    borderRadius: radius.card,
    padding: space.lg,
    marginTop: space.xl,
  },
  eyebrow: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 8,
    letterSpacing: 1,
  },
  groupName: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 20,
    marginTop: space.sm,
  },
  total: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 26,
    marginTop: space.xl,
  },
  meta: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    marginTop: space.xs,
  },
  actions: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "nowrap",
    gap: space.sm,
    marginTop: space.lg,
  },
  action: {
    flex: 1,
    minWidth: 0,
    minHeight: 54,
    borderWidth: 1,
    borderRadius: radius.field,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: space.sm,
  },
  actionText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
});
const stylesSheet = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    alignSelf: "stretch",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    padding: space.lg,
  },
  handle: { width: 42, height: 4, borderRadius: 3, alignSelf: "center" },
  title: {
    fontFamily: "BeVietnamPro_700Bold",
    fontSize: 19,
    marginTop: space.lg,
  },
  subtitle: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 11,
    lineHeight: 17,
    marginTop: 4,
  },
  inputWrap: {
    width: "100%",
    minHeight: 52,
    borderRadius: radius.field,
    borderWidth: 1,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    gap: space.sm,
    paddingHorizontal: space.md,
    marginTop: space.lg,
  },
  input: {
    flex: 1,
    minWidth: 0,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 12,
  },
  error: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 15,
    marginTop: 5,
  },
  button: {
    width: "100%",
    minHeight: 50,
    borderRadius: radius.pill,
    justifyContent: "center",
    alignItems: "center",
    marginTop: space.lg,
  },
  buttonText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 },
  disabled: { opacity: 0.5 },
});
const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    content: { width: "100%", padding: space.lg, paddingBottom: 40 },
    header: {
      width: "100%",
      minHeight: 48,
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
      justifyContent: "space-between",
      marginBottom: space.xl,
    },
    headerCopy: { flex: 1, minWidth: 0, paddingRight: space.sm },
    headerActions: {
      flexShrink: 0,
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
      gap: space.xs,
    },
    title: {
      flexShrink: 1,
      fontFamily: "BeVietnamPro_700Bold",
      fontSize: 27,
      color: colors.ink,
      letterSpacing: -0.8,
    },
    subtitleRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginTop: 3,
    },
    liveDot: { width: 6, height: 6, flexShrink: 0, borderRadius: 3 },
    subtitle: {
      flexShrink: 1,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 11,
      color: colors.inkMuted,
    },
    invite: {
      width: 38,
      height: 38,
      flexShrink: 0,
      borderRadius: 19,
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    inviteActive: { backgroundColor: colors.tide },
    groupTabs: {
      gap: space.sm,
      marginTop: space.lg,
      paddingRight: space.lg,
      alignItems: "center",
    },
    groupChip: {
      minHeight: 38,
      maxWidth: 180,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.mist,
      backgroundColor: colors.surface,
      justifyContent: "center",
      paddingHorizontal: space.lg,
      flexShrink: 0,
    },
    groupChipActive: {
      borderColor: colors.tide,
      backgroundColor: colors.tideSoft,
    },
    groupChipText: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_500Medium",
      fontSize: 10,
    },
    groupChipTextActive: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_600SemiBold",
    },
    groupAdd: {
      minHeight: 38,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.tide,
      backgroundColor: colors.surface,
      paddingHorizontal: space.md,
      flexDirection: "row",
      alignItems: "center",
      gap: space.xs,
      flexShrink: 0,
    },
    groupAddText: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 10,
    },
    empty: {
      marginTop: space.xl,
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      padding: space.xl,
      alignItems: "center",
    },
    emptyIcon: {
      width: 52,
      height: 52,
      borderRadius: 26,
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    emptyTitle: {
      color: colors.ink,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 15,
      marginTop: space.md,
    },
    emptyBody: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 11,
      lineHeight: 18,
      textAlign: "center",
      marginTop: space.xs,
    },
    primary: {
      minHeight: 46,
      backgroundColor: colors.tide,
      borderRadius: radius.pill,
      paddingHorizontal: space.xl,
      justifyContent: "center",
      marginTop: space.lg,
    },
    primaryText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 12,
    },
    total: {
      width: "100%",
      marginTop: space.xl,
      backgroundColor: colors.hero,
      borderRadius: radius.card,
      padding: space.xl,
    },
    totalLabel: {
      fontFamily: "BeVietnamPro_400Regular",
      color: colors.heroMuted,
      fontSize: 11,
    },
    totalValue: {
      fontFamily: "BeVietnamPro_700Bold",
      fontVariant: ["tabular-nums"],
      color: colors.heroText,
      fontSize: 28,
      marginTop: 5,
    },
    totalFooter: {
      width: "100%",
      minHeight: 38,
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: space.xl,
    },
    memberStack: { flex: 1, minWidth: 0, flexDirection: "row" },
    avatar: {
      width: 32,
      height: 32,
      flexShrink: 0,
      borderRadius: 16,
      overflow: "hidden",
      backgroundColor: colors.tide,
      borderWidth: 2,
      borderColor: colors.hero,
      alignItems: "center",
      justifyContent: "center",
    },
    avatarImage: { width: "100%", height: "100%" },
    avatarText: {
      color: colors.white,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 9,
    },
    reportButton: {
      width: 38,
      height: 38,
      flexShrink: 0,
      borderRadius: 19,
      borderWidth: 1,
      borderColor: colors.heroDivider,
      alignItems: "center",
      justifyContent: "center",
      marginRight: space.xs,
    },
    historyButton: {
      flexShrink: 0,
      height: 38,
      borderRadius: radius.pill,
      borderWidth: 1,
      borderColor: colors.heroDivider,
      paddingHorizontal: space.md,
      flexDirection: "row",
      alignItems: "center",
      gap: space.xs,
    },
    historyText: {
      color: colors.heroText,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 9,
    },
    heading: {
      width: "100%",
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
      justifyContent: "space-between",
      marginTop: space.xxl,
      marginBottom: space.md,
    },
    headingLabel: {
      flexDirection: "row",
      alignItems: "center",
      gap: space.sm,
      minWidth: 0,
    },
    section: {
      flexShrink: 1,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 17,
      color: colors.ink,
    },
    sectionStandalone: {
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 17,
      color: colors.ink,
      marginTop: space.xxl,
      marginBottom: space.md,
    },
    count: {
      flexShrink: 0,
      fontFamily: "BeVietnamPro_500Medium",
      color: colors.coral,
      fontSize: 11,
    },
    settleCard: {
      width: "100%",
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      paddingHorizontal: space.lg,
    },
    settlement: {
      width: "100%",
      minHeight: 68,
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
    },
    arrow: {
      width: 38,
      height: 38,
      flexShrink: 0,
      borderRadius: 19,
      alignItems: "center",
      justifyContent: "center",
      backgroundColor: colors.tideSoft,
    },
    settlementBody: { flex: 1, minWidth: 0, marginLeft: space.md },
    settlementText: {
      fontFamily: "BeVietnamPro_400Regular",
      color: colors.ink,
      fontSize: 11,
    },
    strong: { fontFamily: "BeVietnamPro_600SemiBold" },
    settlementHint: {
      fontFamily: "BeVietnamPro_400Regular",
      color: colors.inkMuted,
      fontSize: 8,
      marginTop: 2,
    },
    settlementAmount: {
      flexShrink: 0,
      maxWidth: "40%",
      fontFamily: "BeVietnamPro_600SemiBold",
      fontVariant: ["tabular-nums"],
      color: colors.ink,
      fontSize: 11,
    },
    noSettlement: {
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 11,
      lineHeight: 17,
      paddingVertical: space.xl,
      textAlign: "center",
    },
    members: {
      width: "100%",
      backgroundColor: colors.surface,
      borderRadius: radius.card,
      paddingHorizontal: space.lg,
    },
    memberRow: {
      width: "100%",
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
      paddingVertical: space.lg,
    },
    auditRow: {
      width: "100%",
      flexDirection: "row",
      flexWrap: "nowrap",
      alignItems: "center",
      gap: space.sm,
      minHeight: 46,
    },
    auditText: {
      flex: 1,
      minWidth: 0,
      color: colors.inkMuted,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 10,
    },
    auditMore: {
      minHeight: 44,
      borderTopWidth: 1,
      borderTopColor: colors.mist,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: space.xs,
    },
    auditMoreText: {
      color: colors.tide,
      fontFamily: "BeVietnamPro_600SemiBold",
      fontSize: 10,
    },
    rowBorder: { borderTopWidth: 1, borderTopColor: colors.mist },
    memberAvatar: {
      width: 40,
      height: 40,
      flexShrink: 0,
      borderRadius: 20,
      overflow: "hidden",
      backgroundColor: colors.tideSoft,
      alignItems: "center",
      justifyContent: "center",
    },
    memberAvatarImage: { width: "100%", height: "100%" },
    memberAvatarText: {
      fontFamily: "BeVietnamPro_600SemiBold",
      color: colors.tide,
      fontSize: 10,
    },
    memberCopy: { flex: 1, minWidth: 0, marginLeft: space.md },
    memberName: {
      fontFamily: "BeVietnamPro_600SemiBold",
      color: colors.ink,
      fontSize: 12,
    },
    realName: {
      fontFamily: "BeVietnamPro_400Regular",
      color: colors.inkMuted,
      fontSize: 8,
      marginTop: 2,
    },
    memberAmount: {
      flexShrink: 0,
      fontFamily: "BeVietnamPro_400Regular",
      fontSize: 8,
      textAlign: "right",
    },
    positive: { color: colors.tide },
    negative: { color: colors.coral },
    money: {
      fontFamily: "BeVietnamPro_600SemiBold",
      color: colors.ink,
      fontSize: 11,
      marginTop: 2,
      fontVariant: ["tabular-nums"],
    },
    pressed: { opacity: 0.72 },
  });
