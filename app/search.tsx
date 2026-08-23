import { useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SectionList,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useFinance } from "@/data/finance-context";
import { formatMoney } from "@/domain/money";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";

const HISTORY_KEY = "muc.search.history";
type IconName = keyof typeof Ionicons.glyphMap;
type SearchItem = {
  id: string;
  label: string;
  icon: IconName;
  description: string;
  route?: string;
  history?: boolean;
  group?: string;
  keywords?: string;
};

/** Mục tĩnh để tìm thấy chức năng ngay cả khi dữ liệu tài chính chưa tải. */
const appIndex: SearchItem[] = [
  { id: "home", label: "Tổng quan", description: "Số dư, thu chi và biểu đồ tháng này", icon: "home-outline", route: "/(tabs)", group: "Điều hướng", keywords: "trang chủ dashboard home" },
  { id: "transactions", label: "Giao dịch", description: "Xem, lọc, sắp xếp và quản lý thu chi", icon: "swap-vertical-outline", route: "/(tabs)/transactions", group: "Điều hướng", keywords: "lịch sử thu chi" },
  { id: "add-transaction", label: "Thêm giao dịch", description: "Ghi khoản thu, chi hoặc chuyển tiền", icon: "add-circle-outline", route: "/add-transaction", group: "Thao tác", keywords: "tạo ghi thêm khoản tiền" },
  { id: "voice-transaction", label: "Nhập bằng giọng nói", description: "Nói giao dịch tiếng Việt và kiểm tra bản nháp", icon: "mic-outline", route: "/voice-transaction", group: "Thao tác", keywords: "ai giọng nói ghi âm whisper nói giao dịch" },
  { id: "budgets", label: "Ngân sách", description: "Theo dõi hạn mức, rollover và dự báo vượt", icon: "pie-chart-outline", route: "/(tabs)/budgets", group: "Tài chính", keywords: "budget hạn mức kế hoạch" },
  { id: "groups", label: "Nhóm", description: "Chi phí nhóm, thành viên và quyết toán", icon: "people-outline", route: "/(tabs)/groups", group: "Tài chính", keywords: "group chia tiền mời bạn" },
  { id: "profile", label: "Hồ sơ cá nhân", description: "Avatar, biệt danh và thông tin tài khoản", icon: "person-circle-outline", route: "/profile", group: "Tài khoản", keywords: "profile cá nhân avatar" },
  { id: "settings", label: "Cài đặt", description: "Giao diện, bảo mật, dữ liệu và hỗ trợ", icon: "settings-outline", route: "/(tabs)/settings", group: "Cài đặt", keywords: "settings tùy chỉnh" },
  { id: "theme", label: "Giao diện & màu sắc", description: "Chọn sáng tối, màu chủ đạo và xem trước", icon: "color-palette-outline", route: "/appearance", group: "Cài đặt", keywords: "theme dark light màu nền rgb hex màu chủ đạo" },
  { id: "dashboard-settings", label: "Tùy chỉnh Tổng quan", description: "Sắp xếp hoặc ẩn nội dung trên dashboard", icon: "options-outline", route: "/dashboard-settings", group: "Cài đặt", keywords: "dashboard bố cục section tổng quan sắp xếp" },
  { id: "widget-settings", label: "Widget màn hình chính", description: "Tùy chỉnh số dư và quyền riêng tư Android", icon: "phone-portrait-outline", route: "/widget-settings", group: "Cài đặt", keywords: "widget số dư thu chi android màn hình chính" },
  { id: "security", label: "Bảo mật ứng dụng", description: "PIN và Face ID / vân tay trên thiết bị", icon: "shield-checkmark-outline", route: "/security", group: "Cài đặt", keywords: "pin biometric face id vân tay khóa" },
  { id: "account-security", label: "Tài khoản & phiên đăng nhập", description: "Đổi email, thu hồi thiết bị và xóa tài khoản", icon: "key-outline", route: "/account-security", group: "Cài đặt", keywords: "đăng nhập email phiên thiết bị" },
  { id: "manage-finance", label: "Tài khoản & danh mục", description: "Thêm, sửa hoặc ẩn tài khoản và danh mục", icon: "construct-outline", route: "/manage-finance", group: "Cài đặt", keywords: "account category danh mục" },
  { id: "export", label: "Xuất & sao lưu dữ liệu", description: "PDF, ảnh, CSV và JSON backup/restore", icon: "share-outline", route: "/export", group: "Dữ liệu", keywords: "export backup restore csv json pdf" },
  { id: "bills", label: "Hóa đơn định kỳ", description: "Theo dõi kỳ thanh toán và nhắc hạn", icon: "repeat-outline", route: "/bills", group: "Tài chính", keywords: "hóa đơn recurring định kỳ" },
  { id: "goals", label: "Mục tiêu tiết kiệm", description: "Theo dõi quỹ dự phòng và kế hoạch lớn", icon: "flag-outline", route: "/goals", group: "Tài chính", keywords: "saving tiết kiệm mục tiêu" },
  { id: "debts", label: "Nợ cá nhân", description: "Theo dõi khoản cho mượn và cần trả", icon: "swap-vertical-outline", route: "/debts", group: "Tài chính", keywords: "debt vay nợ cho mượn" },
  { id: "recurring", label: "Giao dịch định kỳ", description: "Tự tạo khoản lặp lại khi đến ngày", icon: "repeat-outline", route: "/recurring-transactions", group: "Tài chính", keywords: "recurring lặp lại tự động" },
  { id: "import-csv", label: "Nhập CSV ngân hàng", description: "Xem trước và bỏ qua giao dịch trùng", icon: "cloud-upload-outline", route: "/import-csv", group: "Dữ liệu", keywords: "import ngân hàng sao kê" },
  { id: "report-schedules", label: "Lịch gửi báo cáo", description: "Nhắc báo cáo tuần hoặc tháng bằng push", icon: "calendar-outline", route: "/report-schedules", group: "Tự động hóa", keywords: "schedule gửi báo cáo định kỳ" },
  { id: "report-sharing", label: "Chia sẻ báo cáo an toàn", description: "Quyền xem tải, email, hạn và lượt mở", icon: "link-outline", route: "/report-sharing", group: "Báo cáo", keywords: "share token quyền hạn báo cáo" },
  { id: "categorization-rules", label: "Tự động phân loại", description: "Rule danh mục theo nội dung và merchant", icon: "flash-outline", route: "/categorization-rules", group: "Tự động hóa", keywords: "rule category phân loại giao dịch" },
  { id: "personal-audit", label: "Lịch sử thay đổi", description: "Audit các thao tác dữ liệu cá nhân", icon: "time-outline", route: "/personal-audit", group: "Bảo mật", keywords: "audit log lịch sử thay đổi" },
  { id: "invite", label: "Mời thành viên", description: "Tạo lời mời hoặc quét QR tham gia nhóm", icon: "person-add-outline", route: "/invite", group: "Nhóm", keywords: "invite qr bạn bè" },
  { id: "help", label: "Hướng dẫn sử dụng", description: "Tour và tài liệu cho người mới", icon: "compass-outline", route: "/help", group: "Hỗ trợ", keywords: "help tour hướng dẫn" },
  { id: "about", label: "Giới thiệu Mực", description: "Mục tiêu và cách ứng dụng vận hành", icon: "information-circle-outline", route: "/(tabs)/settings", group: "Hỗ trợ", keywords: "about app ứng dụng" },
  { id: "privacy", label: "Quyền riêng tư", description: "Dữ liệu được bảo vệ theo từng tài khoản", icon: "shield-checkmark-outline", route: "/legal?type=privacy", group: "Hỗ trợ", keywords: "privacy bảo mật dữ liệu" },
  { id: "terms", label: "Điều khoản sử dụng", description: "Quyền, trách nhiệm và giới hạn dịch vụ", icon: "document-text-outline", route: "/legal?type=terms", group: "Hỗ trợ", keywords: "terms pháp lý" },
  { id: "version", label: "Thông số ứng dụng", description: "Phiên bản, Expo SDK và nền tảng đang sử dụng", icon: "build-outline", route: "/(tabs)/settings", group: "Hỗ trợ", keywords: "version thông số expo sdk" },
];

const quickActions = appIndex.filter((item) => ["add-transaction", "budgets", "groups", "settings", "export"].includes(item.id));
const normalize = (value: string) => value.toLocaleLowerCase("vi-VN").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const matches = (item: SearchItem, query: string) => {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  if (!tokens.length) return true;
  const haystack = normalize(`${item.label} ${item.description} ${item.keywords ?? ""}`);
  return tokens.every((token) => haystack.includes(token));
};

export default function SearchScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { transactions, accounts, categories, budgets, searchTransactions } = useFinance();
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  const [remoteTransactions, setRemoteTransactions] = useState<typeof transactions>([]);

  useEffect(() => { AsyncStorage.getItem(HISTORY_KEY).then((raw) => setHistory(raw ? JSON.parse(raw) : [])).catch(() => undefined); }, []);
  useEffect(() => { const timeout = setTimeout(() => setQuery(input.trim()), 280); return () => clearTimeout(timeout); }, [input]);
  useEffect(() => {
    let cancelled = false;
    if (query.length < 2) {
      setRemoteTransactions([]);
      return () => { cancelled = true; };
    }
    void searchTransactions(query)
      .then((items) => { if (!cancelled) setRemoteTransactions(items); })
      .catch(() => { if (!cancelled) setRemoteTransactions([]); });
    return () => { cancelled = true; };
  }, [query, searchTransactions]);
  const saveHistory = (term: string) => {
    if (!term) return;
    setHistory((current) => {
      const next = [term, ...current.filter((item) => item !== term)].slice(0, 8);
      void AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      return next;
    });
  };
  const clearHistory = () => { setHistory([]); void AsyncStorage.removeItem(HISTORY_KEY); };

  const entityItems = useMemo<SearchItem[]>(() => {
    const transactionRows = [...remoteTransactions, ...transactions].filter((item, index, rows) => rows.findIndex((candidate) => candidate.id === item.id) === index);
    return [
    ...transactionRows.map((item) => ({ id: `transaction-${item.id}`, label: item.title, icon: item.icon as IconName, description: `${item.category} · ${item.account} · ${item.date} · ${formatMoney(Math.abs(item.amount))}`, route: `/transaction-details?id=${encodeURIComponent(item.id)}`, group: "Giao dịch", keywords: `${item.title} ${item.category} ${item.account} ${item.kind}` })),
    ...accounts.map((item) => ({ id: `account-${item.id}`, label: item.name, icon: "wallet-outline" as IconName, description: `Tài khoản · số dư mở ${formatMoney(item.openingBalance)}`, route: "/manage-finance", group: "Tài khoản", keywords: `tài khoản account ${item.type}` })),
    ...categories.map((item) => ({ id: `category-${item.id}`, label: item.name, icon: item.icon as IconName, description: `Danh mục · ${item.kind === "expense" ? "chi" : item.kind === "income" ? "thu" : "chuyển"}`, route: "/manage-finance", group: "Danh mục", keywords: `category danh mục ${item.kind}` })),
    ...budgets.map((item) => ({ id: `budget-${item.id}`, label: item.name, icon: item.icon as IconName, description: `Ngân sách · đã dùng ${formatMoney(item.spent)} / ${formatMoney(item.limit + item.rollover)}`, route: "/(tabs)/budgets", group: "Ngân sách", keywords: "budget hạn mức" })),
    ];
  }, [accounts, budgets, categories, remoteTransactions, transactions]);

  const sections = useMemo(() => {
    if (query) {
      const filtered = [...appIndex, ...entityItems].filter((item) => matches(item, query));
      return [{ title: filtered.length ? `${filtered.length} kết quả phù hợp` : "Kết quả", data: filtered }];
    }
    const data: { title: string; data: SearchItem[] }[] = [];
    if (history.length) data.push({ title: "Tìm gần đây", data: history.map((label, index) => ({ id: `history-${index}-${label}`, label, icon: "time-outline", description: "Chạm để tìm lại", history: true })) });
    data.push({ title: "Gợi ý nhanh", data: quickActions });
    data.push({ title: "Khám phá ứng dụng", data: appIndex.filter((item) => item.group === "Tài chính").slice(0, 5) });
    return data;
  }, [entityItems, history, query]);

  const choose = (item: SearchItem) => {
    saveHistory(item.label);
    if (item.history) { setInput(item.label); return; }
    if (item.route) router.push(item.route as never);
  };

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 18}>
        <View style={styles.header}>
          <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable>
          <View style={styles.search}><Ionicons name="search-outline" size={19} color={colors.inkMuted} /><TextInput autoFocus value={input} onChangeText={setInput} onSubmitEditing={() => saveHistory(query)} placeholder="Tìm giao dịch, cài đặt, tính năng…" placeholderTextColor={colors.inkMuted} style={styles.input} accessibilityLabel="Tìm kiếm toàn ứng dụng" returnKeyType="search" />{input ? <Pressable accessibilityRole="button" accessibilityLabel="Xóa từ khóa" onPress={() => setInput("")}><Ionicons name="close-circle" size={20} color={colors.inkMuted} /></Pressable> : null}</View>
        </View>
        <SectionList sections={sections} stickySectionHeadersEnabled={false} keyboardShouldPersistTaps="handled" keyExtractor={(item) => item.id} contentContainerStyle={styles.content} renderSectionHeader={({ section }) => <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{section.title}</Text>{section.title === "Tìm gần đây" ? <Pressable accessibilityRole="button" onPress={clearHistory} hitSlop={8}><Text style={styles.clear}>Xóa lịch sử</Text></Pressable> : null}</View>} renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => choose(item)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}><View style={styles.icon}><Ionicons name={item.icon} size={19} color={colors.tide} /></View><View style={styles.rowBody}><Text numberOfLines={1} style={styles.rowTitle}>{item.label}</Text><Text numberOfLines={2} style={styles.rowDescription}>{item.description}</Text></View><Ionicons name={item.history ? "return-up-back-outline" : "chevron-forward"} size={18} color={colors.inkMuted} /></Pressable>} ListEmptyComponent={<View style={styles.empty}><View style={styles.emptyIcon}><Ionicons name="search-outline" size={24} color={colors.tide} /></View><Text style={styles.emptyTitle}>Không có kết quả phù hợp</Text><Text style={styles.emptyBody}>Thử tên giao dịch, tài khoản, danh mục, cài đặt hoặc thao tác khác.</Text></View>} />
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper }, flex: { flex: 1, minWidth: 0 }, header: { width: "100%", alignSelf: "stretch", flexDirection: "row", flexWrap: "nowrap", gap: space.sm, alignItems: "center", padding: space.lg, paddingBottom: space.sm }, back: { width: 42, height: 42, flexShrink: 0, borderRadius: 21, alignItems: "center", justifyContent: "center" }, search: { flex: 1, minWidth: 0, height: 48, borderWidth: 1, borderColor: colors.mist, borderRadius: radius.field, backgroundColor: colors.surface, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", paddingHorizontal: space.md, gap: space.sm }, input: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: "BeVietnamPro_400Regular", fontSize: 12 }, content: { width: "100%", padding: space.lg, paddingTop: 0, paddingBottom: space.xxl }, sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: space.xl, marginBottom: space.sm }, sectionTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 15 }, clear: { color: colors.tide, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 }, row: { width: "100%", alignSelf: "stretch", flexDirection: "row", flexWrap: "nowrap", minHeight: 68, alignItems: "center", paddingHorizontal: space.md, marginBottom: space.sm, borderRadius: radius.card, borderWidth: 1, borderColor: colors.mist, backgroundColor: colors.surface }, icon: { width: 38, height: 38, flexShrink: 0, borderRadius: 19, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" }, rowBody: { flex: 1, minWidth: 0, marginLeft: space.md, paddingRight: space.sm }, rowTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, rowDescription: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, lineHeight: 14, marginTop: 3 }, empty: { backgroundColor: colors.surface, borderRadius: radius.card, padding: space.xl, alignItems: "center", marginTop: space.lg }, emptyIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" }, emptyTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13, marginTop: space.md }, emptyBody: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 4 }, pressed: { opacity: 0.72, transform: [{ scale: 0.99 }] },
});
