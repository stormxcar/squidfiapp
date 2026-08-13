import { useEffect, useMemo, useRef, useState } from "react";
import {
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
import { formatVndInput, numberToVietnameseWords, vndInputError } from "@/domain/money";
import { SelectField, type SelectOption } from "@/components/selection-sheet";
import {
  DateRangePicker,
  formatDisplayDate,
} from "@/components/date-range-picker";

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
  const { addTransaction, accounts, categories } = useFinance();
  const params = useLocalSearchParams<{ amount?: string; note?: string; occurredOn?: string }>();
  const { runBlocking } = useBlocking();
  const { showToast } = useToast();
  const [kind, setKind] = useState<Kind>("Chi");
  const [amount, setAmount] = useState(() => params.amount ? formatVndInput(params.amount) : "");
  const [note, setNote] = useState(() => params.note ?? "");
  const [account, setAccount] = useState("");
  const [destinationAccount, setDestinationAccount] = useState("");
  const [category, setCategory] = useState("");
  const [occurredOn, setOccurredOn] = useState(() => params.occurredOn || todayIso());
  const [dateOpen, setDateOpen] = useState(false);
  const [segmentWidth, setSegmentWidth] = useState(0);
  const segmentX = useRef(new Animated.Value(0)).current;
  const accountOptions = useMemo<SelectOption<string>[]>(() => accounts.map((item) => ({
    value: item.name,
    label: item.name,
    description: item.type === "bank" ? "Tài khoản ngân hàng" : item.type === "cash" ? "Tiền mặt" : "Ví điện tử",
    icon: item.type === "bank" ? "card-outline" : item.type === "cash" ? "cash-outline" : "wallet-outline",
  })), [accounts]);
  const destinationOptions = useMemo(() => accountOptions.filter((item) => item.value !== account), [account, accountOptions]);
  const wantedCategoryKind = kind === "Thu" ? "income" : kind === "Chuyển" ? "transfer" : "expense";
  const categoryOptions = useMemo<SelectOption<string>[]>(() => categories
    .filter((item) => item.kind === wantedCategoryKind)
    .map((item) => ({ value: item.name, label: item.name, icon: item.icon as keyof typeof Ionicons.glyphMap })), [categories, wantedCategoryKind]);
  useEffect(() => {
    if (!accounts.some((item) => item.name === account)) setAccount(accounts[0]?.name ?? "");
  }, [account, accounts]);
  useEffect(() => {
    if (!destinationOptions.some((item) => item.value === destinationAccount)) setDestinationAccount(destinationOptions[0]?.value ?? "");
  }, [destinationAccount, destinationOptions]);
  useEffect(() => {
    if (!categoryOptions.some((item) => item.value === category)) setCategory(categoryOptions[0]?.value ?? "");
  }, [category, categoryOptions]);
  const chooseKind = (next: Kind) => {
    setKind(next);
    Animated.spring(segmentX, {
      toValue: kinds.indexOf(next),
      useNativeDriver: true,
      stiffness: 260,
      damping: 28,
    }).start();
  };
  const save = async () => {
    if (!amount || Number(amount.replace(/\D/g, "")) <= 0) {
      showToast("Nhập số tiền lớn hơn 0 để lưu giao dịch.", "error");
      return;
    }
    if (!account || !category || (kind === "Chuyển" && !destinationAccount)) {
      showToast("Chọn đầy đủ tài khoản và danh mục trước khi lưu.", "error");
      return;
    }
    try {
      await runBlocking(
        () =>
          addTransaction({
            kind,
            amountInput: amount,
            note,
            account,
            category,
            occurredOn,
            destinationAccount,
          }),
        "Đang lưu giao dịch",
      );
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      showToast(`Giao dịch đã được thêm vào ${account}.`, "success");
      router.back();
    } catch (error) {
      showToast(error instanceof Error ? error.message : "Có lỗi khi xử lý giao dịch. Dữ liệu nhập vẫn được giữ để bạn thử lại.", "error");
    }
  };
  const indicatorWidth = Math.max(0, segmentWidth / kinds.length);
  const amountValue = amount ? Number(amount.replace(/\D/g, "")) : 0;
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
            onPress={() => router.back()}
            style={styles.close}
          >
            <Ionicons name="close" size={23} color={colors.ink} />
          </Pressable>
          <Text style={styles.title}>Thêm giao dịch</Text>
          <InfoButton
            title="Loại giao dịch"
            body="Chi làm giảm số dư, Thu làm tăng số dư, Chuyển ghi nhận tiền đi giữa hai tài khoản của bạn."
          />
        </View>
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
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
                    { translateX: Animated.multiply(segmentX, indicatorWidth) },
                  ],
                },
              ]}
            />
            {kinds.map((item) => (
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
          {params.amount || params.note ? <View style={styles.ocrNotice}><Ionicons name="sparkles-outline" size={16} color={colors.tide} /><Text style={styles.ocrNoticeText}>Bản nháp từ OCR — kiểm tra lại trước khi lưu</Text></View> : null}
          <Text style={styles.label}>Số tiền</Text>
          <View style={styles.amountRow}>
            <TextInput
              autoFocus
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
            {amountError ? amountError : amountValue > 0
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
            {kind === "Chuyển" ? <SelectField
              icon="arrow-forward-circle-outline"
              label="Tài khoản nhận"
              value={destinationAccount}
              options={destinationOptions}
              onChange={setDestinationAccount}
            /> : <SelectField
              icon="restaurant-outline"
              label="Danh mục"
              value={category}
              options={categoryOptions}
              onChange={setCategory}
            />}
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
                <Ionicons name="create-outline" size={19} color={colors.tide} />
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
        <View style={styles.footer}>
          <Pressable
            accessibilityRole="button"
            onPress={save}
            style={({ pressed }) => [styles.save, pressed && styles.pressed]}
          >
            <Text style={styles.saveText}>Lưu giao dịch</Text>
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
  fieldBody: { flex: 1, minWidth: 0, marginLeft: space.md, marginRight: space.sm },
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
  ocrNotice: { flexDirection: "row", alignItems: "center", gap: space.sm, alignSelf: "center", backgroundColor: colors.tideSoft, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: space.sm, marginTop: space.xl },
  ocrNoticeText: { color: colors.tide, fontFamily: "BeVietnamPro_500Medium", fontSize: 10 },
});
