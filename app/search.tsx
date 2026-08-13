import { useEffect, useMemo, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { KeyboardAvoidingView, Platform, Pressable, SectionList, StyleSheet, Text, TextInput, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { router } from "expo-router";
import { useFinance } from "@/data/finance-context";
import { useTheme } from "@/theme/theme-context";
import { radius, space, type AppColors } from "@/theme/tokens";

const HISTORY_KEY = "muc.search.history";
const quickActions = [
  { label: "Giao dịch hôm nay", description: "Mở lịch sử thu chi", icon: "calendar-outline", route: "/(tabs)/transactions" },
  { label: "Ngân sách", description: "Xem tiến độ các hạn mức", icon: "pie-chart-outline", route: "/(tabs)/budgets" },
  { label: "Khoản cần quyết toán", description: "Theo dõi chi tiêu nhóm", icon: "people-outline", route: "/(tabs)/groups" },
  { label: "Thêm giao dịch", description: "Ghi một khoản thu, chi hoặc chuyển", icon: "add-circle-outline", route: "/add-transaction" },
] as const;

type SearchItem = { id: string; label: string; icon: string; description: string; route?: string; history?: boolean };

export default function SearchScreen() {
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { transactions } = useFinance();
  const [input, setInput] = useState("");
  const [query, setQuery] = useState("");
  const [history, setHistory] = useState<string[]>([]);
  useEffect(() => { AsyncStorage.getItem(HISTORY_KEY).then((raw) => setHistory(raw ? JSON.parse(raw) : [])).catch(() => undefined); }, []);
  useEffect(() => { const timeout = setTimeout(() => setQuery(input.trim()), 300); return () => clearTimeout(timeout); }, [input]);
  const saveHistory = (term: string) => { if (!term) return; setHistory((current) => { const next = [term, ...current.filter((item) => item !== term)].slice(0, 6); void AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next)); return next; }); };
  const clearHistory = () => { setHistory([]); void AsyncStorage.removeItem(HISTORY_KEY); };
  const result = useMemo(() => {
    const normalized = query.toLocaleLowerCase("vi");
    return transactions.filter((item) => `${item.title} ${item.category} ${item.account}`.toLocaleLowerCase("vi").includes(normalized)).map((item) => ({ id: item.id, label: item.title, icon: item.icon, description: `${item.category} · ${item.date}`, route: "/(tabs)/transactions" }));
  }, [query, transactions]);
  const sections = useMemo(() => {
    if (query) return [{ title: "Kết quả", data: result }];
    const data: { title: string; data: SearchItem[] }[] = [];
    if (history.length) data.push({ title: "Tìm gần đây", data: history.map((label, index) => ({ id: `history-${index}-${label}`, label, icon: "time-outline", description: "Chạm để tìm lại", history: true })) });
    data.push({ title: "Gợi ý nhanh", data: quickActions.map((item) => ({ ...item, id: item.route })) });
    return data;
  }, [history, query, result]);
  const choose = (item: SearchItem) => {
    saveHistory(item.label);
    if (item.history) { setInput(item.label); return; }
    if (item.route) router.push(item.route as never);
  };

  return <SafeAreaView style={styles.safe} edges={["top", "bottom"]}><KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === "ios" ? "padding" : "height"} keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 18}>
    <View style={styles.header}><Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={() => router.back()} style={styles.back}><Ionicons name="arrow-back" size={22} color={colors.ink} /></Pressable><View style={styles.search}><Ionicons name="search-outline" size={19} color={colors.inkMuted} /><TextInput autoFocus value={input} onChangeText={setInput} onSubmitEditing={() => saveHistory(query)} placeholder="Tìm chức năng hoặc giao dịch" placeholderTextColor={colors.inkMuted} style={styles.input} accessibilityLabel="Tìm kiếm toàn ứng dụng" returnKeyType="search" />{input ? <Pressable accessibilityRole="button" accessibilityLabel="Xóa từ khóa" onPress={() => setInput("")}><Ionicons name="close-circle" size={20} color={colors.inkMuted} /></Pressable> : null}</View></View>
    <SectionList sections={sections} stickySectionHeadersEnabled={false} keyboardShouldPersistTaps="handled" keyExtractor={(item) => item.id} contentContainerStyle={styles.content} renderSectionHeader={({ section }) => <View style={styles.sectionHeader}><Text style={styles.sectionTitle}>{section.title}</Text>{section.title === "Tìm gần đây" ? <Pressable accessibilityRole="button" onPress={clearHistory} hitSlop={8}><Text style={styles.clear}>Xóa lịch sử</Text></Pressable> : null}</View>} renderItem={({ item }) => <Pressable accessibilityRole="button" onPress={() => choose(item)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}><View style={styles.icon}><Ionicons name={item.icon as keyof typeof Ionicons.glyphMap} size={19} color={colors.tide} /></View><View style={styles.rowBody}><Text style={styles.rowTitle}>{item.label}</Text><Text style={styles.rowDescription}>{item.description}</Text></View><Ionicons name={item.history ? "return-up-back-outline" : "chevron-forward"} size={18} color={colors.inkMuted} /></Pressable>} ListEmptyComponent={<View style={styles.empty}><View style={styles.emptyIcon}><Ionicons name="search-outline" size={24} color={colors.tide} /></View><Text style={styles.emptyTitle}>Không có kết quả phù hợp</Text><Text style={styles.emptyBody}>Thử tên giao dịch, danh mục, tài khoản hoặc chức năng khác.</Text></View>} />
  </KeyboardAvoidingView></SafeAreaView>;
}

const createStyles = (colors: AppColors) => StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.paper }, flex: { flex: 1, minWidth: 0 }, header: { width: "100%", alignSelf: "stretch", flexDirection: "row", flexWrap: "nowrap", gap: space.sm, alignItems: "center", padding: space.lg, paddingBottom: space.sm }, back: { width: 42, height: 42, flexShrink: 0, borderRadius: 21, alignItems: "center", justifyContent: "center" }, search: { flex: 1, minWidth: 0, height: 48, borderWidth: 1, borderColor: colors.mist, borderRadius: radius.field, backgroundColor: colors.surface, flexDirection: "row", flexWrap: "nowrap", alignItems: "center", paddingHorizontal: space.md, gap: space.sm }, input: { flex: 1, minWidth: 0, color: colors.ink, fontFamily: "BeVietnamPro_400Regular", fontSize: 12 }, content: { width: "100%", padding: space.lg, paddingTop: 0, paddingBottom: space.xxl },
  sectionHeader: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", marginTop: space.xl, marginBottom: space.sm }, sectionTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 15 }, clear: { color: colors.tide, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 11 },
  row: { width: "100%", alignSelf: "stretch", flexDirection: "row", flexWrap: "nowrap", minHeight: 68, alignItems: "center", paddingHorizontal: space.md, marginBottom: space.sm, borderRadius: radius.card, borderWidth: 1, borderColor: colors.mist, backgroundColor: colors.surface }, icon: { width: 38, height: 38, flexShrink: 0, borderRadius: 19, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" }, rowBody: { flex: 1, minWidth: 0, marginLeft: space.md, paddingRight: space.sm }, rowTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12 }, rowDescription: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 9, marginTop: 3 },
  empty: { backgroundColor: colors.surface, borderRadius: radius.card, padding: space.xl, alignItems: "center", marginTop: space.lg }, emptyIcon: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.tideSoft, alignItems: "center", justifyContent: "center" }, emptyTitle: { color: colors.ink, fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13, marginTop: space.md }, emptyBody: { color: colors.inkMuted, fontFamily: "BeVietnamPro_400Regular", fontSize: 10, lineHeight: 16, textAlign: "center", marginTop: 4 }, pressed: { opacity: 0.72, transform: [{ scale: 0.99 }] },
});
