import { useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";
import { useFinance } from "@/data/finance-context";
import { InfoButton } from "@/components/info-button";
import { useBlocking } from "@/data/blocking-context";
import { useToast } from "@/data/toast-context";
import {
  formatVndInput,
  numberToVietnameseWords,
  vndInputError,
} from "@/domain/money";
import { SelectField, type SelectOption } from "@/components/selection-sheet";
import {
  DateRangePicker,
  formatDisplayDate,
} from "@/components/date-range-picker";
import { supabase } from "@/lib/supabase";
import { useUnsavedChangesGuard } from "@/lib/use-unsaved-changes-guard";
import { playSound } from "@/lib/sound-effects";

type Kind = "Chi" | "Thu" | "Chuyển";
const kinds: Kind[] = ["Chi", "Thu", "Chuyển"];
const todayIso = () => {
  const today = new Date();
  return `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
};

export default function AddTransactionScreen() {
  const { colors } = useTheme();
  const styles: any = useMemo(
    () => StyleSheet.create(createStyles(colors) as any),
    [colors],
  );
  const {
    addTransaction,
    updateTransaction,
    getTransactionDetails,
    accounts,
    categories,
    merchants,
  } = useFinance();
  const params = useLocalSearchParams<{
    kind?: Kind;
    amount?: string;
    note?: string;
    occurredOn?: string;
    account?: string;
    destinationAccount?: string;
    category?: string;
    source?: "ocr" | "voice";
    confidence?: string;
    warnings?: string;
    transactionId?: string;
  }>();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const [kind, setKind] = useState<Kind>(() =>
    params.kind && kinds.includes(params.kind) ? params.kind : "Chi",
  );
  const [amount, setAmount] = useState(() =>
    params.amount ? formatVndInput(params.amount) : "",
  );
  const [note, setNote] = useState(() => params.note ?? "");
  const [account, setAccount] = useState(() => params.account ?? "");
  const [destinationAccount, setDestinationAccount] = useState(
    () => params.destinationAccount ?? "",
  );
  const [category, setCategory] = useState(() => params.category ?? "");
  const [categoryRuleHint, setCategoryRuleHint] = useState("");
  const [merchantId, setMerchantId] = useState("");
  const [occurredOn, setOccurredOn] = useState(
    () => params.occurredOn || todayIso(),
  );
  const [dateOpen, setDateOpen] = useState(false);
  const [segmentWidth, setSegmentWidth] = useState(0);
  const [expectedUpdatedAt, setExpectedUpdatedAt] = useState("");
  const [loadingExisting, setLoadingExisting] = useState(
    Boolean(params.transactionId),
  );
  const loadedTransactionId = useRef<string | null>(null);
  const initialDraftRef = useRef<string | null>(null);
  const categoryTouchedRef = useRef(false);
  const draftWarnings = useMemo(() => {
    if (!params.warnings) return [] as string[];
    try {
      const parsed = JSON.parse(params.warnings);
      return Array.isArray(parsed)
        ? parsed.filter((item): item is string => typeof item === "string")
        : [];
    } catch {
      return [];
    }
  }, [params.warnings]);
  const visibleKinds = useMemo(
    () =>
      !params.transactionId
        ? kinds
        : kind === "Chuyển"
          ? (["Chuyển"] as Kind[])
          : (["Chi", "Thu"] as Kind[]),
    [kind, params.transactionId],
  );
  const segmentX = useRef(new Animated.Value(0)).current;
  const accountOptions = useMemo<SelectOption<string>[]>(
    () =>
      accounts.map((item) => ({
        value: item.name,
        label: item.name,
        description:
          item.type === "bank"
            ? "Tài khoản ngân hàng"
            : item.type === "cash"
              ? "Tiền mặt"
              : "Ví điện tử",
        icon:
          item.type === "bank"
            ? "card-outline"
            : item.type === "cash"
              ? "cash-outline"
              : "wallet-outline",
      })),
    [accounts],
  );
  const destinationOptions = useMemo(
    () => accountOptions.filter((item) => item.value !== account),
    [account, accountOptions],
  );
  const wantedCategoryKind =
    kind === "Thu" ? "income" : kind === "Chuyển" ? "transfer" : "expense";
  const categoryOptions = useMemo<SelectOption<string>[]>(
    () =>
      categories
        .filter((item) => item.kind === wantedCategoryKind)
        .map((item) => ({
          value: item.name,
          label: item.name,
          icon: item.icon as keyof typeof Ionicons.glyphMap,
        })),
    [categories, wantedCategoryKind],
  );
  const merchantOptions = useMemo<SelectOption<string>[]>(
    () => [
      { value: "none", label: "Không chọn merchant" },
      ...merchants
        .filter((item) => !item.archived)
        .map((item) => ({
          value: item.id,
          label: item.name,
          icon: "storefront-outline" as const,
        })),
    ],
    [merchants],
  );
  useEffect(() => {
    if (!accounts.some((item) => item.name === account))
      setAccount(accounts[0]?.name ?? "");
  }, [account, accounts]);
  useEffect(() => {
    if (!destinationOptions.some((item) => item.value === destinationAccount))
      setDestinationAccount(destinationOptions[0]?.value ?? "");
  }, [destinationAccount, destinationOptions]);
  useEffect(() => {
    if (!categoryOptions.some((item) => item.value === category))
      setCategory(categoryOptions[0]?.value ?? "");
  }, [category, categoryOptions]);
  useEffect(() => {
    if (params.transactionId || kind === "Chuyển" || categoryTouchedRef.current)
      return;
    const accountId = accounts.find((item) => item.name === account)?.id;
    const timer = setTimeout(() => {
      void supabase
        .rpc("match_transaction_category_rule", {
          p_kind: kind === "Thu" ? "income" : "expense",
          p_note: note,
          p_account_id: accountId ?? null,
          p_merchant_id: merchantId || null,
        })
        .then(({ data, error }) => {
          if (error || categoryTouchedRef.current) return;
          const match = Array.isArray(data) ? data[0] : null;
          if (match?.category_name) {
            setCategory(match.category_name);
            setCategoryRuleHint(`Đã áp dụng quy tắc “${match.rule_name}”`);
          } else setCategoryRuleHint("");
        });
    }, 320);
    return () => clearTimeout(timer);
  }, [account, accounts, kind, merchantId, note, params.transactionId]);
  useEffect(() => {
    const transactionId = params.transactionId;
    if (
      !transactionId ||
      !accounts.length ||
      loadedTransactionId.current === transactionId
    )
      return;
    loadedTransactionId.current = transactionId;
    setLoadingExisting(true);
    void getTransactionDetails(transactionId)
      .then((details) => {
        const item = details.transaction;
        const nextKind: Kind =
          item.kind === "income"
            ? "Thu"
            : item.kind === "transfer"
              ? "Chuyển"
              : "Chi";
        setKind(nextKind);
        segmentX.setValue(nextKind === "Thu" ? 1 : 0);
        setAmount(formatVndInput(String(Math.abs(item.amount))));
        setNote(item.title);
        setAccount(
          accounts.find((entry) => entry.id === details.sourceAccountId)
            ?.name ?? item.account,
        );
        setDestinationAccount(
          accounts.find((entry) => entry.id === details.destinationAccountId)
            ?.name ?? "",
        );
        setCategory(item.category);
        setMerchantId(item.merchantId ?? "");
        setOccurredOn(item.occurredOn);
        setExpectedUpdatedAt(item.updatedAt);
      })
      .catch((error) => {
        showToast(
          error instanceof Error ? error.message : "Chưa thể tải giao dịch.",
          "error",
        );
        router.back();
      })
      .finally(() => setLoadingExisting(false));
  }, [
    accounts,
    getTransactionDetails,
    params.transactionId,
    segmentX,
    showToast,
  ]);
  const draftSnapshot = JSON.stringify({
    kind,
    amount,
    note,
    account,
    destinationAccount,
    category,
    merchantId,
    occurredOn,
  });
  useEffect(() => {
    const ready =
      !loadingExisting &&
      Boolean(account) &&
      Boolean(category) &&
      (kind !== "Chuyển" || Boolean(destinationAccount));
    if (ready && initialDraftRef.current === null)
      initialDraftRef.current = draftSnapshot;
  }, [
    account,
    category,
    destinationAccount,
    kind,
    loadingExisting,
    merchantId,
    note,
    occurredOn,
    amount,
    draftSnapshot,
  ]);
  const chooseKind = (next: Kind) => {
    if (params.transactionId && (kind === "Chuyển") !== (next === "Chuyển"))
      return;
    if (next !== kind) playSound("transition");
    setKind(next);
    categoryTouchedRef.current = false;
    setCategoryRuleHint("");
    Animated.spring(segmentX, {
      toValue: visibleKinds.indexOf(next),
      useNativeDriver: true,
      stiffness: 260,
      damping: 28,
    }).start();
  };
  const save = async () => {
    if (!amount || Number(amount.replace(/\D/g, "")) <= 0) {
      showToast("Nhập số tiền lớn hơn 0 để lưu giao dịch.", "error");
      return false;
    }
    if (!account || !category || (kind === "Chuyển" && !destinationAccount)) {
      showToast("Chọn đầy đủ tài khoản và danh mục trước khi lưu.", "error");
      return false;
    }
    try {
      const saveResult = await runBlocking(async () => {
        if (params.transactionId) {
          await updateTransaction({
            id: params.transactionId,
            expectedUpdatedAt,
            kind,
            amountInput: amount,
            note,
            account,
            category,
            occurredOn,
            destinationAccount,
            merchantId: merchantId || null,
          });
          return "synced" as const;
        }
        return addTransaction({
          kind,
          amountInput: amount,
          note,
          account,
          category,
          occurredOn,
          destinationAccount,
          merchantId: merchantId || null,
        });
      }, "Đang lưu giao dịch");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast(
        params.transactionId
          ? "Giao dịch đã được cập nhật."
          : saveResult === "queued"
            ? "Đã lưu an toàn trên thiết bị. Giao dịch sẽ tự đồng bộ khi có mạng."
            : `Giao dịch đã được thêm vào ${account}.`,
        "success",
      );
      playSound("success");
      return true;
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Có lỗi khi xử lý giao dịch. Dữ liệu nhập vẫn được giữ để bạn thử lại.",
        "error",
      );
      return false;
    }
  };
  const amountValue = amount ? Number(amount.replace(/\D/g, "")) : 0;
  const hasMeaningfulNewDraft = Boolean(params.transactionId) || amountValue > 0 || Boolean(note.trim()) || Boolean(merchantId) || occurredOn !== todayIso();
  const dirty =
    initialDraftRef.current !== null &&
    initialDraftRef.current !== draftSnapshot &&
    hasMeaningfulNewDraft;
  const requestLeave = useUnsavedChangesGuard({
    dirty,
    onSave: save,
  });
  const indicatorWidth = Math.max(0, segmentWidth / visibleKinds.length);
  const amountError = vndInputError(amount);

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        keyboardVerticalOffset={18}
      >
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Đóng"
            onPress={requestLeave}
            style={styles.close}
          >
            <Ionicons name="close" size={23} color={colors.ink} />
          </Pressable>
          <Text style={styles.title}>
            {params.transactionId ? "Sửa giao dịch" : "Thêm giao dịch"}
          </Text>
          <InfoButton
            title="Loại giao dịch"
            body="Chi làm giảm số dư, Thu làm tăng số dư, Chuyển ghi nhận tiền đi giữa hai tài khoản của bạn."
          />
        </View>
        {loadingExisting ? (
          <View style={styles.loading}>
            <ActivityIndicator color={colors.tide} />
            <Text style={styles.loadingText}>Đang tải giao dịch…</Text>
          </View>
        ) : (
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
          >
            {!params.transactionId ? (
              <View style={styles.smartActions}>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Quét hóa đơn"
                  onPress={() => router.push("/scan-receipt")}
                  style={({ pressed }) => [styles.smartAction, pressed && styles.pressed]}
                >
                  <Ionicons name="scan-outline" size={18} color={colors.tide} />
                  <Text style={styles.smartActionText}>Quét hóa đơn</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Nhập giao dịch bằng giọng nói"
                  onPress={() => router.push("/voice-transaction" as never)}
                  style={({ pressed }) => [styles.smartAction, pressed && styles.pressed]}
                >
                  <Ionicons name="mic-outline" size={18} color={colors.tide} />
                  <Text style={styles.smartActionText}>Nói giao dịch</Text>
                </Pressable>
              </View>
            ) : null}
            <View
              style={styles.segment}
              onLayout={(event) =>
                setSegmentWidth(event.nativeEvent.layout.width - 8)
              }
            >
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.segmentIndicator,
                  {
                    width: indicatorWidth,
                    transform: [
                      {
                        translateX: Animated.multiply(segmentX, indicatorWidth),
                      },
                    ],
                  },
                ]}
              />
              {visibleKinds.map((item) => (
                <Pressable
                  key={item}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: kind === item }}
                  onPress={() => chooseKind(item)}
                  style={styles.segmentItem}
                >
                  <Text
                    style={[
                      styles.segmentText,
                      kind === item && styles.segmentTextActive,
                    ]}
                  >
                    {item}
                  </Text>
                </Pressable>
              ))}
            </View>
            {params.source ? (
              <View style={styles.ocrNotice}>
                <Ionicons
                  name={params.source === "voice" ? "mic-outline" : "scan-outline"}
                  size={16}
                  color={colors.tide}
                />
                <Text style={styles.ocrNoticeText}>
                  Bản nháp từ {params.source === "voice" ? "giọng nói" : "OCR"} — độ tin cậy {Math.round(Number(params.confidence || 0) * 100)}%. Kiểm tra lại trước khi lưu.
                </Text>
              </View>
            ) : null}
            {draftWarnings.length ? (
              <View style={styles.draftWarnings}>
                <Ionicons name="alert-circle-outline" size={17} color={colors.coral} />
                <Text style={styles.draftWarningsText}>{draftWarnings.join(" ")}</Text>
              </View>
            ) : null}
            <Text style={styles.label}>Số tiền</Text>
            <View style={styles.amountRow}>
              <TextInput
                autoFocus={!params.source}
                keyboardType="number-pad"
                value={amount}
                onChangeText={(value) => setAmount(formatVndInput(value))}
                placeholder="0"
                placeholderTextColor={colors.inkMuted}
                style={styles.amount}
                accessibilityLabel="Số tiền"
              />
              <Text style={styles.currency}>đ</Text>
            </View>
            <Text style={styles.amountWords}>
              {amountError
                ? amountError
                : amountValue > 0
                  ? numberToVietnameseWords(amountValue)
                  : "Nhập số tiền để xem cách đọc bằng chữ"}
            </Text>
            <View style={styles.fields}>
              <SelectField
                icon="wallet-outline"
                label={kind === "Chuyển" ? "Tài khoản gửi" : "Tài khoản"}
                value={account}
                options={accountOptions}
                onChange={setAccount}
              />
              {kind === "Chuyển" ? (
                <SelectField
                  icon="arrow-forward-circle-outline"
                  label="Tài khoản nhận"
                  value={destinationAccount}
                  options={destinationOptions}
                  onChange={setDestinationAccount}
                />
              ) : (
                <SelectField
                  icon="restaurant-outline"
                  label="Danh mục"
                  value={category}
                  options={categoryOptions}
                  onChange={(value) => {
                    categoryTouchedRef.current = true;
                    setCategoryRuleHint("");
                    setCategory(value);
                  }}
                />
              )}
              {categoryRuleHint && kind !== "Chuyển" ? (
                <View style={styles.ruleHint}>
                  <Ionicons
                    name="flash-outline"
                    size={15}
                    color={colors.tide}
                  />
                  <Text style={styles.ruleHintText}>{categoryRuleHint}</Text>
                </View>
              ) : null}
              {kind !== "Chuyển" ? (
                <SelectField
                  icon="storefront-outline"
                  label="Merchant / người nhận (tùy chọn)"
                  value={merchantId || "none"}
                  options={merchantOptions}
                  onChange={(value) => {
                    setMerchantId(value === "none" ? "" : value);
                    const merchant = merchants.find(
                      (item) => item.id === value,
                    );
                    const suggested = categories.find(
                      (item) => item.id === merchant?.defaultCategoryId,
                    );
                    if (suggested?.kind === wantedCategoryKind)
                      setCategory(suggested.name);
                  }}
                />
              ) : null}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ngày giao dịch, ${formatDisplayDate(occurredOn)}`}
                onPress={() => setDateOpen(true)}
                style={({ pressed }) => [
                  styles.dateField,
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.fieldIcon}>
                  <Ionicons
                    name="calendar-outline"
                    size={19}
                    color={colors.tide}
                  />
                </View>
                <View style={styles.fieldBody}>
                  <Text style={styles.fieldLabel}>Ngày giao dịch</Text>
                  <Text style={styles.fieldValue}>
                    {formatDisplayDate(occurredOn)}
                  </Text>
                </View>
                <Ionicons name="calendar" size={18} color={colors.tide} />
              </Pressable>
              <View style={styles.noteField}>
                <View style={styles.fieldIcon}>
                  <Ionicons
                    name="create-outline"
                    size={19}
                    color={colors.tide}
                  />
                </View>
                <View style={styles.fieldBody}>
                  <Text style={styles.fieldLabel}>Ghi chú</Text>
                  <TextInput
                    value={note}
                    onChangeText={setNote}
                    placeholder="Thêm nội dung"
                    placeholderTextColor={colors.inkMuted}
                    style={styles.noteInput}
                    accessibilityLabel="Ghi chú"
                    returnKeyType="done"
                  />
                </View>
              </View>
            </View>
          </ScrollView>
        )}
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            disabled={
              loadingExisting ||
              Boolean(amountError) ||
              !account ||
              !category ||
              (kind === "Chuyển" && !destinationAccount)
            }
            onPress={() => void save().then((saved) => {
              if (!saved) return;
              initialDraftRef.current = draftSnapshot;
              requestLeave.allowNextRemove(() => router.back());
            })}
            style={({ pressed }) => [
              styles.save,
              (loadingExisting ||
                Boolean(amountError) ||
                !account ||
                !category ||
                (kind === "Chuyển" && !destinationAccount)) &&
                styles.saveDisabled,
              pressed && styles.pressed,
            ]}
          >
            <Text style={styles.saveText}>
              {params.transactionId ? "Lưu thay đổi" : "Lưu giao dịch"}
            </Text>
          </Pressable>
        </View>
        <DateRangePicker
          visible={dateOpen}
          mode="single"
          value={{ start: occurredOn, end: occurredOn }}
          onApply={(value) => {
            if (value.start) setOccurredOn(value.start);
          }}
          onClose={() => setDateOpen(false)}
        />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) => ({
  safe: { flex: 1, backgroundColor: colors.paper },
  flex: { flex: 1 },
  header: {
    height: 58,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: space.lg,
  },
  close: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 16,
    color: colors.ink,
  },
  content: { padding: space.lg },
  smartActions: {
    flexDirection: "row",
    gap: space.sm,
    marginBottom: space.md,
  },
  smartAction: {
    flex: 1,
    minWidth: 0,
    minHeight: 42,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.mist,
    backgroundColor: colors.surface,
  },
  smartActionText: {
    flexShrink: 1,
    color: colors.tide,
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 10,
  },
  segment: {
    flexDirection: "row",
    backgroundColor: colors.mist,
    borderRadius: radius.pill,
    padding: 4,
    overflow: "hidden",
  },
  segmentIndicator: {
    position: "absolute",
    height: 40,
    top: 4,
    left: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  segmentItem: {
    flex: 1,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
    zIndex: 1,
  },
  segmentText: {
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 12,
    color: colors.inkMuted,
  },
  segmentTextActive: {
    color: colors.tide,
    fontFamily: "BeVietnamPro_600SemiBold",
  },
  label: {
    fontFamily: "BeVietnamPro_500Medium",
    color: colors.inkMuted,
    fontSize: 11,
    textAlign: "center",
    marginTop: 36,
  },
  amountRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginTop: 2,
    marginBottom: space.xs,
  },
  amount: {
    fontFamily: "BeVietnamPro_700Bold",
    fontVariant: ["tabular-nums"],
    color: colors.ink,
    fontSize: 42,
    letterSpacing: -1.5,
    minWidth: 40,
    textAlign: "center",
  },
  currency: {
    fontFamily: "BeVietnamPro_600SemiBold",
    color: colors.inkMuted,
    fontSize: 20,
    marginLeft: 5,
  },
  amountWords: {
    minHeight: 38,
    paddingHorizontal: space.lg,
    textAlign: "center",
    fontFamily: "BeVietnamPro_400Regular",
    color: colors.inkMuted,
    fontSize: 11,
    lineHeight: 17,
    marginBottom: space.xl,
  },
  fields: {
    backgroundColor: colors.surface,
    borderRadius: radius.card,
    paddingHorizontal: space.lg,
  },
  noteField: { minHeight: 67, flexDirection: "row", alignItems: "center" },
  dateField: {
    minHeight: 67,
    flexDirection: "row",
    alignItems: "center",
    borderBottomWidth: 1,
    borderBottomColor: colors.mist,
  },
  fieldIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.field,
    backgroundColor: colors.tideSoft,
    alignItems: "center",
    justifyContent: "center",
  },
  fieldBody: {
    flex: 1,
    minWidth: 0,
    marginLeft: space.md,
    marginRight: space.sm,
  },
  fieldLabel: {
    fontFamily: "BeVietnamPro_400Regular",
    color: colors.inkMuted,
    fontSize: 9,
  },
  fieldValue: {
    fontFamily: "BeVietnamPro_600SemiBold",
    color: colors.ink,
    fontSize: 13,
    marginTop: 2,
    flexShrink: 1,
  },
  noteInput: {
    fontFamily: "BeVietnamPro_500Medium",
    color: colors.ink,
    fontSize: 13,
    paddingVertical: 2,
  },
  footer: {
    padding: space.lg,
    borderTopWidth: 1,
    borderTopColor: colors.mist,
    backgroundColor: colors.surface,
  },
  save: {
    height: 52,
    backgroundColor: colors.tide,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  saveText: {
    fontFamily: "BeVietnamPro_600SemiBold",
    color: colors.white,
    fontSize: 14,
  },
  pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
  saveDisabled: { opacity: 0.45 },
  loading: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
  },
  loadingText: {
    fontFamily: "BeVietnamPro_400Regular",
    color: colors.inkMuted,
    fontSize: 11,
  },
  ocrNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    alignSelf: "center",
    backgroundColor: colors.tideSoft,
    borderRadius: radius.pill,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
    marginTop: space.xl,
  },
  ocrNoticeText: {
    flex: 1,
    minWidth: 0,
    color: colors.tide,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 10,
  },
  draftWarnings: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    backgroundColor: colors.coralSoft,
    borderRadius: radius.field,
    padding: space.md,
    marginTop: space.sm,
  },
  draftWarningsText: {
    flex: 1,
    minWidth: 0,
    color: colors.coral,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 10,
    lineHeight: 17,
  },
  ruleHint: {
    minHeight: 38,
    paddingHorizontal: space.sm,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.mist,
  },
  ruleHintText: {
    flex: 1,
    color: colors.tide,
    fontFamily: "BeVietnamPro_500Medium",
    fontSize: 9,
  },
});
