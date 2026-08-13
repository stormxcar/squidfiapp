import { Component, type ErrorInfo, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { captureException } from "@/lib/observability";

type Props = { children: ReactNode };
type State = { error: Error | null };
export class AppErrorBoundary extends Component<Props, State> {
  state: State = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  componentDidCatch(error: Error, info: ErrorInfo) { captureException(error, "render"); void info; }
  render() {
    if (!this.state.error) return this.props.children;
    return <View style={styles.root}><Text style={styles.title}>Mực cần khởi động lại</Text><Text style={styles.body}>Một màn hình gặp lỗi ngoài dự kiến. Dữ liệu đã đồng bộ vẫn an toàn.</Text><Pressable style={styles.button} onPress={() => this.setState({ error: null })}><Text style={styles.buttonText}>Thử lại</Text></Pressable></View>;
  }
}
const styles = StyleSheet.create({ root: { flex: 1, alignItems: "center", justifyContent: "center", padding: 28, backgroundColor: "#F7F9F8" }, title: { fontFamily: "BeVietnamPro_700Bold", fontSize: 18, color: "#173333" }, body: { fontFamily: "BeVietnamPro_400Regular", fontSize: 11, lineHeight: 17, color: "#607575", textAlign: "center", marginTop: 8 }, button: { minHeight: 44, borderRadius: 22, paddingHorizontal: 24, alignItems: "center", justifyContent: "center", backgroundColor: "#176B62", marginTop: 18 }, buttonText: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 12, color: "#fff" } });
