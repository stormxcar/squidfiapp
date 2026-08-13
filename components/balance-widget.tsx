import { FlexWidget, TextWidget } from "react-native-android-widget";

export function BalanceWidget({ balance, updatedAt }: { balance: number; updatedAt?: string }) {
  const display = `${balance < 0 ? "-" : ""}${Math.abs(balance).toLocaleString("vi-VN")} đ`;
  return <FlexWidget style={{ flex: 1, padding: 16, backgroundColor: "#102A2A", borderRadius: 24, flexDirection: "column", justifyContent: "space-between" }}><TextWidget text="MỰC · SỐ DƯ" style={{ color: "#8FC9BD", fontSize: 11, fontWeight: "bold" }} /><TextWidget text={display} style={{ color: "#FFFFFF", fontSize: 24, fontWeight: "bold" }} /><TextWidget text={`${balance >= 0 ? "Số dư hiện tại" : "Đang âm số dư"}${updatedAt ? ` · ${updatedAt}` : ""}`} style={{ color: "#D7E8E4", fontSize: 10 }} /></FlexWidget>;
}
