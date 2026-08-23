import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Animated,
  Easing,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import * as Haptics from "expo-haptics";
import {
  AudioModule,
  RecordingPresets,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from "expo-audio";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";
import { useBlocking } from "@/data/blocking-context";
import { useDialog } from "@/data/dialog-context";
import { useToast } from "@/data/toast-context";
import { useFinance } from "@/data/finance-context";
import {
  parseVoiceTransactionText,
  type TransactionDraft,
} from "@/domain/transaction-draft";
import { formatMoney } from "@/domain/money";
import { formatDisplayDate } from "@/components/date-range-picker";
import { transcribeVoiceRecording } from "@/lib/voice-transcription";

const MAX_DURATION_MS = 30_000;

const kindLabel = {
  expense: "Chi",
  income: "Thu",
  transfer: "Chuyển",
} as const;

export default function VoiceTransactionScreen() {
  const params = useLocalSearchParams<{ autoStart?: string }>();
  const { colors } = useTheme();
  const styles = useMemo(() => StyleSheet.create(createStyles(colors)), [colors]);
  const { accounts, categories } = useFinance();
  const { runBlocking } = useBlocking();
  const { showDialog } = useDialog();
  const { showToast } = useToast();
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const recorderState = useAudioRecorderState(recorder, 120);
  const [draft, setDraft] = useState<TransactionDraft | null>(null);
  const [transcript, setTranscript] = useState("");
  const stoppingRef = useRef(false);
  const autoStartedRef = useRef(false);
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!recorderState.isRecording) {
      pulse.stopAnimation();
      pulse.setValue(0);
      return;
    }
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 650,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 650,
          easing: Easing.in(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
    );
    animation.start();
    return () => animation.stop();
  }, [pulse, recorderState.isRecording]);

  // useAudioRecorder owns and releases its native SharedObject on unmount.
  // Calling recorder.stop() from another cleanup races that release on Android
  // and produces "Cannot use shared object that was already released".
  useEffect(
    () => () => {
      void setAudioModeAsync({ allowsRecording: false });
    },
    [],
  );

  const startRecording = useCallback(async () => {
    setDraft(null);
    setTranscript("");
    const permission = await AudioModule.requestRecordingPermissionsAsync();
    if (!permission.granted) {
      showDialog({
        title: "Cần quyền microphone",
        message: permission.canAskAgain
          ? "Mực cần microphone để chuyển câu nói thành bản nháp giao dịch. Audio chỉ được gửi khi bạn dừng ghi âm."
          : "Quyền microphone đang bị tắt. Hãy mở Cài đặt thiết bị để cấp lại quyền.",
        tone: "warning",
        icon: "mic-off-outline",
        actions: permission.canAskAgain
          ? [{ label: "Đã hiểu", variant: "primary" }]
          : [
              { label: "Đóng", variant: "secondary" },
              {
                label: "Mở Cài đặt",
                variant: "primary",
                onPress: () => void Linking.openSettings(),
              },
            ],
      });
      return;
    }
    try {
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: "doNotMix",
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    } catch {
      showToast("Không thể bắt đầu ghi âm. Hãy thử lại.", "error");
    }
  }, [recorder, showDialog, showToast]);

  useEffect(() => {
    if (params.autoStart !== "1" || autoStartedRef.current) return;
    autoStartedRef.current = true;
    void startRecording();
  }, [params.autoStart, startRecording]);

  const stopAndAnalyze = useCallback(async () => {
    if (stoppingRef.current || !recorderState.isRecording) return;
    stoppingRef.current = true;
    const durationMs = recorderState.durationMillis;
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false });
      const uri = recorder.uri;
      if (!uri || durationMs < 500) {
        showToast("Bản ghi quá ngắn. Hãy nói rõ giao dịch rồi thử lại.", "error");
        return;
      }
      const result = await runBlocking(
        () => transcribeVoiceRecording(uri, durationMs),
        "Đang nhận diện giọng nói",
      );
      const nextDraft = parseVoiceTransactionText(result.text, {
        accounts: accounts.map((item) => item.name),
        categories: categories
          .filter((item) => !item.archived)
          .map((item) => ({ name: item.name, kind: item.kind })),
        transcriptionConfidence: result.confidence,
      });
      setTranscript(result.text);
      setDraft(nextDraft);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : "Không thể phân tích bản ghi. Hãy thử lại.",
        "error",
        3600,
      );
    } finally {
      stoppingRef.current = false;
    }
  }, [
    accounts,
    categories,
    recorder,
    recorderState.durationMillis,
    recorderState.isRecording,
    runBlocking,
    showToast,
  ]);

  useEffect(() => {
    if (
      recorderState.isRecording &&
      recorderState.durationMillis >= MAX_DURATION_MS &&
      !stoppingRef.current
    )
      void stopAndAnalyze();
  }, [
    recorderState.durationMillis,
    recorderState.isRecording,
    stopAndAnalyze,
  ]);

  const openDraft = () => {
    if (!draft) return;
    router.replace({
      pathname: "/add-transaction",
      params: {
        kind: kindLabel[draft.kind],
        amount: draft.amountMinor?.toString() ?? "",
        note: draft.note,
        occurredOn: draft.occurredOn ?? "",
        account: draft.accountName ?? "",
        destinationAccount: draft.destinationAccountName ?? "",
        category: draft.categoryName ?? "",
        source: "voice",
        confidence: String(draft.confidence),
        warnings: JSON.stringify(draft.warnings),
      },
    } as never);
  };

  const duration = Math.min(MAX_DURATION_MS, recorderState.durationMillis);
  const seconds = Math.floor(duration / 1000);
  const progress = duration / MAX_DURATION_MS;
  const meter = Math.max(0.12, Math.min(1, ((recorderState.metering ?? -55) + 60) / 60));

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() => router.back()}
          style={styles.iconButton}
        >
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.eyebrow}>AI GIỌNG NÓI</Text>
          <Text style={styles.title}>Nói một giao dịch</Text>
        </View>
        <View style={styles.iconButton} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>
            {recorderState.isRecording ? "Mực đang lắng nghe" : draft ? "Bản nháp đã sẵn sàng" : "Nói tự nhiên, kiểm tra trước khi lưu"}
          </Text>
          <Text style={styles.heroBody}>
            Ví dụ: “Chi 80 nghìn ăn trưa hôm nay bằng Tiền mặt”. Bản ghi tối đa 30 giây và không được lưu sau khi xử lý.
          </Text>

          <View style={styles.recorderStage}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.pulse,
                {
                  opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.18, 0] }),
                  transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.5] }) }],
                },
              ]}
            />
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={recorderState.isRecording ? "Dừng ghi âm" : "Bắt đầu ghi âm"}
              onPress={() => recorderState.isRecording ? void stopAndAnalyze() : void startRecording()}
              style={({ pressed }) => [
                styles.recordButton,
                recorderState.isRecording && styles.recordButtonActive,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={recorderState.isRecording ? "stop" : "mic"}
                size={32}
                color={colors.white}
              />
            </Pressable>
          </View>

          <Text style={styles.timer}>
            {recorderState.isRecording ? `00:${String(seconds).padStart(2, "0")} / 00:30` : draft ? "Chạm để ghi lại" : "Chạm để bắt đầu"}
          </Text>
          <View style={styles.progressTrack}>
            <View style={[styles.progressFill, { width: `${progress * 100}%` }]} />
          </View>
          {recorderState.isRecording ? (
            <View style={styles.wave} accessibilityLabel="Mức âm thanh đang ghi">
              {[0.42, 0.7, 1, 0.64, 0.86, 0.52, 0.74].map((factor, index) => (
                <View
                  key={index}
                  style={[styles.waveBar, { height: 10 + meter * factor * 34 }]}
                />
              ))}
            </View>
          ) : null}
        </View>

        {draft ? (
          <View style={styles.resultSection}>
            <View style={styles.resultHeader}>
              <View style={styles.resultCopy}>
                <Text style={styles.sectionEyebrow}>NỘI DUNG ĐÃ NGHE</Text>
                <Text style={styles.transcript}>“{transcript}”</Text>
              </View>
              <View style={styles.confidenceBadge}>
                <Text style={styles.confidenceText}>{Math.round(draft.confidence * 100)}%</Text>
              </View>
            </View>
            <View style={styles.summary}>
              <SummaryRow icon="swap-vertical-outline" label="Loại" value={kindLabel[draft.kind]} colors={colors} />
              <SummaryRow icon="cash-outline" label="Số tiền" value={draft.amountMinor ? formatMoney(draft.amountMinor) : "Cần bổ sung"} colors={colors} warning={!draft.amountMinor} />
              <SummaryRow icon="wallet-outline" label="Tài khoản" value={draft.accountName ?? "Cần chọn"} colors={colors} warning={!draft.accountName} />
              {draft.kind !== "transfer" ? <SummaryRow icon="pricetag-outline" label="Danh mục" value={draft.categoryName ?? "Cần chọn"} colors={colors} warning={!draft.categoryName} /> : null}
              <SummaryRow icon="calendar-outline" label="Ngày" value={draft.occurredOn ? formatDisplayDate(draft.occurredOn) : "Hôm nay (cần kiểm tra)"} colors={colors} />
            </View>
            {draft.warnings.length ? (
              <View style={styles.warningBox}>
                <Ionicons name="alert-circle-outline" size={19} color={colors.coral} />
                <Text style={styles.warningText}>{draft.warnings.join(" ")}</Text>
              </View>
            ) : null}
            <Pressable
              accessibilityRole="button"
              onPress={openDraft}
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <Text style={styles.primaryButtonText}>Mở form để kiểm tra</Text>
              <Ionicons name="arrow-forward" size={18} color={colors.white} />
            </Pressable>
          </View>
        ) : (
          <View style={styles.privacyRow}>
            <Ionicons name="shield-checkmark-outline" size={20} color={colors.tide} />
            <Text style={styles.privacyText}>
              Audio được gửi bảo mật qua Supabase tới Groq Whisper, chỉ để chuyển thành văn bản trong lần này.
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

function SummaryRow({
  icon,
  label,
  value,
  colors,
  warning = false,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: string;
  colors: AppColors;
  warning?: boolean;
}) {
  return (
    <View style={{ minHeight: 58, flexDirection: "row", alignItems: "center", borderBottomWidth: 1, borderBottomColor: colors.mist }}>
      <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={18} color={colors.tide} />
      </View>
      <Text style={{ width: 82, marginLeft: space.md, color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10 }}>{label}</Text>
      <Text numberOfLines={2} style={{ flex: 1, minWidth: 0, textAlign: "right", color: warning ? colors.coral : colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }}>{value}</Text>
    </View>
  );
}

const createStyles = (colors: AppColors) => ({
  safe: { flex: 1, backgroundColor: colors.paper },
  header: { minHeight: 66, flexDirection: "row" as const, alignItems: "center" as const, paddingHorizontal: space.lg },
  iconButton: { width: 44, height: 44, borderRadius: radius.pill, alignItems: "center" as const, justifyContent: "center" as const },
  headerCopy: { flex: 1, minWidth: 0, alignItems: "center" as const },
  eyebrow: { color: colors.tide, fontFamily: "BeVietnamPro_700Bold", fontSize: 8, letterSpacing: 1.2 },
  title: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 17, marginTop: 2 },
  content: { padding: space.lg, paddingBottom: space.xxl },
  hero: { backgroundColor: colors.surface, borderRadius: 24, padding: space.xl, alignItems: "center" as const, borderWidth: 1, borderColor: colors.mist },
  heroTitle: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 20, letterSpacing: -0.35, textAlign: "center" as const },
  heroBody: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 18, textAlign: "center" as const, marginTop: space.sm, maxWidth: 330 },
  recorderStage: { width: 126, height: 126, alignItems: "center" as const, justifyContent: "center" as const, marginTop: space.xl },
  pulse: { position: "absolute" as const, width: 94, height: 94, borderRadius: 47, backgroundColor: colors.coral },
  recordButton: { width: 86, height: 86, borderRadius: 43, backgroundColor: colors.tide, alignItems: "center" as const, justifyContent: "center" as const, shadowColor: colors.ink, shadowOpacity: 0.2, shadowRadius: 14, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  recordButtonActive: { backgroundColor: colors.coral },
  timer: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontVariant: ["tabular-nums" as const], fontSize: 12, marginTop: space.sm },
  progressTrack: { width: "100%" as const, height: 4, borderRadius: radius.pill, backgroundColor: colors.mist, overflow: "hidden" as const, marginTop: space.md },
  progressFill: { height: "100%" as const, borderRadius: radius.pill, backgroundColor: colors.coral },
  wave: { height: 52, flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "center" as const, gap: 6, marginTop: space.sm },
  waveBar: { width: 5, borderRadius: radius.pill, backgroundColor: colors.tide },
  resultSection: { marginTop: space.lg },
  resultHeader: { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: space.md, paddingHorizontal: space.xs },
  resultCopy: { flex: 1, minWidth: 0 },
  sectionEyebrow: { color: colors.tide, fontFamily: "BeVietnamPro_700Bold", fontSize: 8, letterSpacing: 1 },
  transcript: { color: colors.ink, fontFamily: "BeVietnamPro_500Medium", fontSize: 12, lineHeight: 19, marginTop: space.xs, flexShrink: 1 },
  confidenceBadge: { marginLeft: "auto" as const, backgroundColor: colors.tideSoft, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 7 },
  confidenceText: { color: colors.tide, fontFamily: "BeVietnamPro_700Bold", fontSize: 10 },
  summary: { marginTop: space.lg, backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: space.lg, borderWidth: 1, borderColor: colors.mist, overflow: "hidden" as const },
  warningBox: { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: space.sm, backgroundColor: colors.coralSoft, borderRadius: radius.field, padding: space.md, marginTop: space.md },
  warningText: { flex: 1, minWidth: 0, color: colors.coral, fontFamily: "BeVietnamPro_500Medium", fontSize: 10, lineHeight: 17 },
  primaryButton: { height: 52, borderRadius: radius.pill, backgroundColor: colors.tide, flexDirection: "row" as const, alignItems: "center" as const, justifyContent: "center" as const, gap: space.sm, marginTop: space.lg },
  primaryButtonText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 },
  privacyRow: { flexDirection: "row" as const, alignItems: "flex-start" as const, gap: space.md, padding: space.lg },
  privacyText: { flex: 1, minWidth: 0, color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 17 },
  pressed: { opacity: 0.78, transform: [{ scale: 0.98 }] },
});
