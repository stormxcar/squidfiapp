import { useMemo, useState, type ReactNode } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router, useLocalSearchParams } from "expo-router";
import { useTheme } from "@/theme/theme-context";
import { useTour } from "@/data/tour-context";
import { radius, space, type AppColors } from "@/theme/tokens";

type HelpTab = "start" | "workflows" | "faq";
type AppRoute =
  | "/add-transaction"
  | "/manage-finance"
  | "/(tabs)/budgets"
  | "/(tabs)/groups"
  | "/reports"
  | "/bills"
  | "/goals"
  | "/debts"
  | "/import-csv"
  | "/export"
  | "/security";

const quickStart = [
  {
    icon: "wallet-outline",
    title: "Chuẩn bị tài khoản tiền",
    body: "Tạo ví tiền mặt, tài khoản ngân hàng hoặc thẻ tín dụng. Số dư ban đầu giúp báo cáo chính xác ngay từ ngày đầu.",
    action: "Thiết lập tài khoản",
    route: "/manage-finance" as AppRoute,
  },
  {
    icon: "add-circle-outline",
    title: "Ghi giao dịch đầu tiên",
    body: "Chọn Thu, Chi hoặc Chuyển. Nhập số tiền, ngày, tài khoản và danh mục. Mực tự định dạng tiền Việt Nam.",
    action: "Thêm giao dịch",
    route: "/add-transaction" as AppRoute,
  },
  {
    icon: "speedometer-outline",
    title: "Đặt giới hạn chi tiêu",
    body: "Tạo ngân sách tổng hoặc theo danh mục. Theo dõi mức đã dùng và dự báo nguy cơ vượt ngân sách.",
    action: "Tạo ngân sách",
    route: "/(tabs)/budgets" as AppRoute,
  },
  {
    icon: "analytics-outline",
    title: "Xem lại mỗi tuần",
    body: "Dùng báo cáo để so sánh kỳ, xem top danh mục, merchant và dòng tiền theo từng tài khoản.",
    action: "Mở báo cáo",
    route: "/reports" as AppRoute,
  },
] as const;

const workflows = [
  {
    id: "daily",
    icon: "calendar-outline",
    title: "Quy trình quản lý mỗi ngày",
    summary: "Ghi nhanh, kiểm tra và xử lý giao dịch ngay khi phát sinh.",
    steps: [
      "Ghi giao dịch ngay sau khi thanh toán hoặc nhận tiền.",
      "Chọn đúng tài khoản để số dư từng nguồn tiền không bị lệch.",
      "Dùng merchant và nhãn khi cần tìm hoặc thống kê lại sau này.",
      "Vuốt xuống để đồng bộ dữ liệu mới nhất trước khi đối chiếu.",
    ],
    action: "Mở giao dịch",
    route: "/add-transaction" as AppRoute,
  },
  {
    id: "monthly",
    icon: "pie-chart-outline",
    title: "Quy trình chốt tháng",
    summary: "Đối soát số dư, xem báo cáo và chuẩn bị ngân sách kỳ tới.",
    steps: [
      "Đối chiếu số dư trong Mực với ứng dụng ngân hàng hoặc tiền mặt thực tế.",
      "Kiểm tra các giao dịch chưa đúng danh mục và chỉnh lại trước khi xem báo cáo.",
      "So sánh thu chi với tháng trước và tìm các khoản tăng bất thường.",
      "Sao chép hoặc điều chỉnh ngân sách cho tháng tiếp theo.",
    ],
    action: "Xem báo cáo tháng",
    route: "/reports" as AppRoute,
  },
  {
    id: "group",
    icon: "people-outline",
    title: "Chi tiêu và quyết toán nhóm",
    summary: "Tạo nhóm, mời thành viên, chia khoản chung và xác nhận thanh toán.",
    steps: [
      "Tạo nhóm rồi chia sẻ liên kết hoặc QR có thời hạn cho thành viên.",
      "Khi thêm chi phí, chọn người trả và cách chia đều, phần trăm hoặc tùy chỉnh.",
      "Kiểm tra số dư thành viên và đề xuất chuyển tiền tối ưu.",
      "Người trả và người nhận xác nhận để lịch sử quyết toán minh bạch.",
    ],
    action: "Mở nhóm",
    route: "/(tabs)/groups" as AppRoute,
  },
  {
    id: "automation",
    icon: "repeat-outline",
    title: "Tự động hóa khoản lặp lại",
    summary: "Dùng hóa đơn và giao dịch định kỳ để tránh quên hạn.",
    steps: [
      "Tạo hóa đơn cho khoản cần nhắc thanh toán như điện, nước hoặc thuê nhà.",
      "Tạo giao dịch định kỳ cho khoản thu chi lặp lại có số tiền ổn định.",
      "Bật thông báo trên development build hoặc bản APK để nhận push đầy đủ.",
      "Luôn kiểm tra giao dịch được tạo tự động trước khi chốt báo cáo.",
    ],
    action: "Quản lý hóa đơn",
    route: "/bills" as AppRoute,
  },
  {
    id: "backup",
    icon: "cloud-download-outline",
    title: "Nhập và bảo vệ dữ liệu",
    summary: "Xem trước CSV, chống trùng và tạo bản sao lưu có thể phục hồi.",
    steps: [
      "Xuất CSV từ ngân hàng và chọn đúng file trong màn Nhập CSV.",
      "Kiểm tra mapping cột, tài khoản, danh mục và các dòng bị cảnh báo.",
      "Chỉ nhập sau khi preview đúng. Mực sẽ bỏ qua fingerprint trùng.",
      "Định kỳ xuất JSON backup và lưu ở nơi riêng tư ngoài thiết bị.",
    ],
    action: "Nhập CSV",
    route: "/import-csv" as AppRoute,
  },
] as const;

const faqs = [
  {
    question: "Dữ liệu của tôi được lưu ở đâu?",
    answer: "Dữ liệu tài chính được lưu theo tài khoản trên Supabase và bảo vệ bằng RLS. Cache trên thiết bị giúp xem dữ liệu gần đây khi mất mạng. Không chia sẻ file backup hoặc token mời công khai.",
  },
  {
    question: "Tại sao số dư tài khoản không khớp ngân hàng?",
    answer: "Nguyên nhân thường là số dư ban đầu sai, thiếu giao dịch, chọn nhầm tài khoản hoặc ghi chuyển khoản như một khoản chi. Hãy mở Tài khoản & danh mục và dùng Đối soát số dư để tạo bút toán điều chỉnh có lịch sử rõ ràng.",
  },
  {
    question: "Thu, Chi và Chuyển khác nhau thế nào?",
    answer: "Thu làm tăng tổng tài sản, Chi làm giảm tổng tài sản. Chuyển chỉ di chuyển tiền giữa hai tài khoản của bạn và không được tính là thu nhập hoặc chi phí trong báo cáo.",
  },
  {
    question: "Ngân sách tổng và ngân sách danh mục có cộng dồn không?",
    answer: "Hai loại ngân sách là các góc nhìn riêng. Ngân sách tổng theo dõi toàn bộ chi tiêu, còn ngân sách danh mục chỉ theo dõi nhóm chi đã chọn. Không cộng các giới hạn này để suy ra tổng tiền có thể chi.",
  },
  {
    question: "Mời thành viên vào nhóm cần điều kiện gì?",
    answer: "Bạn phải đăng nhập, là chủ nhóm hoặc quản trị viên, nhóm chưa bị đóng và Supabase đã có migration lời mời. Token phải còn hạn, chưa bị thu hồi và chưa dùng hết số lượt. Người được mời cần cài app, đăng nhập rồi mở deep link hoặc quét QR.",
  },
  {
    question: "Mực có dùng được khi mất mạng không?",
    answer: "Bạn có thể xem cache gần đây và tạo giao dịch mới khi offline. Giao dịch được giữ trong hàng đợi theo đúng tài khoản rồi tự đồng bộ khi có mạng. Các thao tác sửa, xóa và nghiệp vụ nhóm vẫn cần kết nối.",
  },
  {
    question: "Xóa giao dịch có hoàn tác được không?",
    answer: "Các luồng xóa hỗ trợ sẽ hiển thị xác nhận trước và có thể đưa ra hành động Hoàn tác trên toast. Hãy kiểm tra kỹ với giao dịch chuyển khoản vì hai bút toán đối ứng cần được xử lý cùng nhau.",
  },
  {
    question: "Thông báo push không hoạt động trong Expo Go?",
    answer: "Expo Go không hỗ trợ đầy đủ remote push từ SDK 53 trở lên. Bạn cần development build hoặc APK được EAS Build tạo, cấp quyền thông báo và đăng ký push token thành công.",
  },
  {
    question: "Nên sao lưu dữ liệu bao lâu một lần?",
    answer: "Nên tạo JSON backup sau mỗi kỳ chốt tháng hoặc trước khi nhập, gộp hay xóa dữ liệu lớn. CSV phù hợp để phân tích, còn JSON backup phù hợp để phục hồi cấu trúc dữ liệu.",
  },
] as const;

export default function HelpScreen() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialTab: HelpTab = tab === "faq" || tab === "workflows" ? tab : "start";
  const { colors } = useTheme();
  const { startTour } = useTour();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const [activeTab, setActiveTab] = useState<HelpTab>(initialTab);
  const [expanded, setExpanded] = useState<string | null>(null);

  const openTour = () => {
    router.replace("/(tabs)");
    setTimeout(startTour, 300);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Quay lại"
          onPress={() => router.back()}
          style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
        >
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
        <View style={styles.headerCopy}>
          <Text style={styles.headerTitle}>Trung tâm hướng dẫn</Text>
          <Text style={styles.headerSubtitle}>Hiểu rõ trước khi quản lý tiền</Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Mở tour nhanh"
          onPress={openTour}
          style={({ pressed }) => [styles.tourIcon, pressed && styles.pressed]}
        >
          <Ionicons name="compass-outline" size={20} color={colors.tide} />
        </Pressable>
      </View>

      <View style={styles.tabs}>
        {[
          ["start", "Bắt đầu", "rocket-outline"],
          ["workflows", "Quy trình", "git-branch-outline"],
          ["faq", "FAQ", "help-circle-outline"],
        ].map(([key, label, icon]) => {
          const selected = activeTab === key;
          return (
            <Pressable
              key={key}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                setActiveTab(key as HelpTab);
                setExpanded(null);
              }}
              style={({ pressed }) => [
                styles.tab,
                selected && styles.tabSelected,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={icon as keyof typeof Ionicons.glyphMap}
                size={17}
                color={selected ? colors.tide : colors.inkMuted}
              />
              <Text style={[styles.tabText, selected && styles.tabTextSelected]}>{label}</Text>
            </Pressable>
          );
        })}
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {activeTab === "start" ? (
          <>
            <View style={styles.hero}>
              <View style={styles.heroIcon}>
                <Ionicons name="sparkles-outline" size={25} color={colors.tide} />
              </View>
              <Text style={styles.heroTitle}>Mực giúp tiền bạc trở nên rõ ràng</Text>
              <Text style={styles.heroBody}>
                Ghi đúng dữ liệu, kiểm tra đều đặn và dùng báo cáo để đưa ra quyết định có căn cứ.
              </Text>
              <Pressable
                accessibilityRole="button"
                onPress={openTour}
                style={({ pressed }) => [styles.heroAction, pressed && styles.pressed]}
              >
                <Ionicons name="compass-outline" size={18} color={colors.white} />
                <Text style={styles.heroActionText}>Xem tour nhanh</Text>
              </Pressable>
            </View>

            <Text style={styles.sectionTitle}>Thiết lập lần đầu</Text>
            <View style={styles.timeline}>
              {quickStart.map((item, index) => (
                <View key={item.title} style={styles.timelineRow}>
                  <View style={styles.timelineRail}>
                    <View style={styles.timelineIcon}>
                      <Ionicons name={item.icon} size={19} color={colors.tide} />
                    </View>
                    {index < quickStart.length - 1 ? <View style={styles.timelineLine} /> : null}
                  </View>
                  <View style={styles.timelineBody}>
                    <Text style={styles.itemTitle}>{item.title}</Text>
                    <Text style={styles.itemBody}>{item.body}</Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => router.push(item.route as never)}
                      style={({ pressed }) => [styles.inlineAction, pressed && styles.pressed]}
                    >
                      <Text style={styles.inlineActionText}>{item.action}</Text>
                      <Ionicons name="arrow-forward" size={15} color={colors.tide} />
                    </Pressable>
                  </View>
                </View>
              ))}
            </View>

            <View style={styles.valueBlock}>
              <Text style={styles.valueTitle}>Ba nguyên tắc để dữ liệu có ý nghĩa</Text>
              {[
                ["checkmark-circle-outline", "Ghi đủ", "Không bỏ sót các khoản nhỏ và phí ngân hàng."],
                ["swap-horizontal-outline", "Ghi đúng", "Dùng Chuyển thay vì Chi khi tiền chỉ đổi tài khoản."],
                ["refresh-circle-outline", "Xem lại", "Đối soát định kỳ trước khi tin vào báo cáo."],
              ].map(([icon, title, body]) => (
                <View key={title} style={styles.valueRow}>
                  <Ionicons name={icon as keyof typeof Ionicons.glyphMap} size={20} color={colors.tide} />
                  <View style={styles.valueCopy}>
                    <Text style={styles.valueName}>{title}</Text>
                    <Text style={styles.valueBody}>{body}</Text>
                  </View>
                </View>
              ))}
            </View>
          </>
        ) : null}

        {activeTab === "workflows" ? (
          <>
            <Text style={styles.pageTitle}>Làm đúng theo từng tình huống</Text>
            <Text style={styles.pageBody}>
              Mở một quy trình để xem thứ tự thao tác và đi thẳng tới chức năng liên quan.
            </Text>
            <View style={styles.accordionGroup}>
              {workflows.map((item, index) => (
                <Disclosure
                  key={item.id}
                  id={item.id}
                  icon={item.icon}
                  title={item.title}
                  summary={item.summary}
                  expanded={expanded === item.id}
                  bordered={index > 0}
                  colors={colors}
                  styles={styles}
                  onToggle={() => setExpanded((current) => (current === item.id ? null : item.id))}
                >
                  <View style={styles.steps}>
                    {item.steps.map((step) => (
                      <View key={step} style={styles.stepRow}>
                        <Ionicons name="checkmark-circle" size={17} color={colors.tide} />
                        <Text style={styles.stepText}>{step}</Text>
                      </View>
                    ))}
                  </View>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push(item.route as never)}
                    style={({ pressed }) => [styles.workflowAction, pressed && styles.pressed]}
                  >
                    <Text style={styles.workflowActionText}>{item.action}</Text>
                    <Ionicons name="arrow-forward" size={16} color={colors.white} />
                  </Pressable>
                </Disclosure>
              ))}
            </View>
          </>
        ) : null}

        {activeTab === "faq" ? (
          <>
            <Text style={styles.pageTitle}>Câu hỏi thường gặp</Text>
            <Text style={styles.pageBody}>
              Giải đáp cả cách dùng ứng dụng và nguyên tắc quản lý chi tiêu cơ bản.
            </Text>
            <View style={styles.accordionGroup}>
              {faqs.map((item, index) => (
                <Disclosure
                  key={item.question}
                  id={`faq-${index}`}
                  icon="help-circle-outline"
                  title={item.question}
                  expanded={expanded === `faq-${index}`}
                  bordered={index > 0}
                  colors={colors}
                  styles={styles}
                  onToggle={() => setExpanded((current) => (current === `faq-${index}` ? null : `faq-${index}`))}
                >
                  <Text style={styles.answer}>{item.answer}</Text>
                </Disclosure>
              ))}
            </View>
            <View style={styles.securityNote}>
              <Ionicons name="shield-checkmark-outline" size={22} color={colors.tide} />
              <View style={styles.securityCopy}>
                <Text style={styles.securityTitle}>Cần hỗ trợ về bảo mật?</Text>
                <Text style={styles.securityBody}>Kiểm tra PIN, sinh trắc học và phiên đăng nhập trong phần Bảo mật ứng dụng.</Text>
              </View>
              <Pressable accessibilityRole="button" onPress={() => router.push("/security" as never)} style={styles.securityAction}>
                <Ionicons name="chevron-forward" size={18} color={colors.tide} />
              </Pressable>
            </View>
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

function Disclosure({
  id,
  icon,
  title,
  summary,
  expanded,
  bordered,
  children,
  colors,
  styles,
  onToggle,
}: {
  id: string;
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  summary?: string;
  expanded: boolean;
  bordered: boolean;
  children: ReactNode;
  colors: AppColors;
  styles: ReturnType<typeof createStyles>;
  onToggle: () => void;
}) {
  return (
    <View style={bordered && styles.disclosureBorder}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        accessibilityLabel={title}
        nativeID={id}
        onPress={onToggle}
        style={({ pressed }) => [styles.disclosureHead, pressed && styles.pressed]}
      >
        <View style={styles.disclosureIcon}>
          <Ionicons name={icon} size={19} color={colors.tide} />
        </View>
        <View style={styles.disclosureCopy}>
          <Text style={styles.disclosureTitle}>{title}</Text>
          {summary ? <Text style={styles.disclosureSummary}>{summary}</Text> : null}
        </View>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.inkMuted} />
      </Pressable>
      {expanded ? <View style={styles.disclosureContent}>{children}</View> : null}
    </View>
  );
}

const createStyles = (colors: AppColors) =>
  StyleSheet.create({
    safe: { flex: 1, backgroundColor: colors.paper },
    header: { minHeight: 66, paddingHorizontal: space.md, flexDirection: "row", alignItems: "center" },
    headerButton: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
    headerCopy: { flex: 1, minWidth: 0, paddingHorizontal: space.sm },
    headerTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 16 },
    headerSubtitle: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 2 },
    tourIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" },
    tabs: { marginHorizontal: space.lg, borderRadius: radius.field, backgroundColor: colors.surface, padding: space.xs, flexDirection: "row", gap: space.xs },
    tab: { flex: 1, minWidth: 0, minHeight: 42, borderRadius: 10, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: space.xs },
    tabSelected: { backgroundColor: colors.tideSoft },
    tabText: { color: colors.inkMuted, fontFamily: "BeVietnamPro_500Medium", fontSize: 10 },
    tabTextSelected: { color: colors.tide, fontFamily: "BeVietnamPro_600SemiBold" },
    content: { padding: space.lg, paddingBottom: 44 },
    hero: { borderRadius: radius.card, backgroundColor: colors.hero, padding: space.xl },
    heroIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" },
    heroTitle: { color: colors.heroText, fontFamily: "BeVietnamPro_700Bold", fontSize: 22, letterSpacing: -0.6, marginTop: space.lg },
    heroBody: { color: colors.heroMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 12, lineHeight: 19, marginTop: space.sm },
    heroAction: { alignSelf: "flex-start", minHeight: 42, borderRadius: radius.pill, backgroundColor: colors.tide, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.lg },
    heroActionText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
    sectionTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 16, marginTop: space.xxl, marginBottom: space.lg },
    timeline: { width: "100%" },
    timelineRow: { width: "100%", flexDirection: "row" },
    timelineRail: { width: 44, alignItems: "center" },
    timelineIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center", zIndex: 1 },
    timelineLine: { width: 2, flex: 1, minHeight: 90, backgroundColor: colors.mist },
    timelineBody: { flex: 1, minWidth: 0, paddingLeft: space.md, paddingBottom: space.xl },
    itemTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13, marginTop: 8 },
    itemBody: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 18, marginTop: space.xs },
    inlineAction: { alignSelf: "flex-start", minHeight: 34, flexDirection: "row", alignItems: "center", gap: space.xs, marginTop: space.sm },
    inlineActionText: { color: colors.tide, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 },
    valueBlock: { borderRadius: radius.card, backgroundColor: colors.surface, padding: space.lg, marginTop: space.sm },
    valueTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 14, marginBottom: space.md },
    valueRow: { flexDirection: "row", alignItems: "flex-start", paddingVertical: space.sm },
    valueCopy: { flex: 1, minWidth: 0, marginLeft: space.md },
    valueName: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
    valueBody: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16, marginTop: 2 },
    pageTitle: { color: colors.ink, fontFamily: "BeVietnamPro_700Bold", fontSize: 22, letterSpacing: -0.6 },
    pageBody: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 18, marginTop: space.sm, marginBottom: space.lg },
    accordionGroup: { width: "100%", borderRadius: radius.card, backgroundColor: colors.surface, paddingHorizontal: space.lg, overflow: "hidden" },
    disclosureBorder: { borderTopWidth: 1, borderTopColor: colors.mist },
    disclosureHead: { width: "100%", minHeight: 68, flexDirection: "row", alignItems: "center", paddingVertical: space.md },
    disclosureIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.tideSoft, flexShrink: 0, alignItems: "center", justifyContent: "center" },
    disclosureCopy: { flex: 1, minWidth: 0, marginLeft: space.md, paddingRight: space.sm },
    disclosureTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12, lineHeight: 17 },
    disclosureSummary: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: 2 },
    disclosureContent: { paddingLeft: 50, paddingBottom: space.lg },
    steps: { gap: space.sm },
    stepRow: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
    stepText: { flex: 1, minWidth: 0, color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 17 },
    workflowAction: { alignSelf: "flex-start", minHeight: 38, borderRadius: radius.pill, backgroundColor: colors.tide, paddingHorizontal: space.lg, flexDirection: "row", alignItems: "center", gap: space.sm, marginTop: space.md },
    workflowActionText: { color: colors.white, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 10 },
    answer: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 18 },
    securityNote: { borderRadius: radius.card, backgroundColor: colors.tideSoft, padding: space.lg, marginTop: space.lg, flexDirection: "row", alignItems: "center" },
    securityCopy: { flex: 1, minWidth: 0, marginLeft: space.md },
    securityTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
    securityBody: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: 2 },
    securityAction: { width: 38, height: 38, alignItems: "center", justifyContent: "center" },
    pressed: { opacity: 0.72, transform: [{ scale: 0.98 }] },
  });
