import { FlexWidget, TextWidget } from "react-native-android-widget";

export type BalanceWidgetSnapshot = {
  balance: number;
  monthIncome: number;
  monthExpense: number;
  hideAmounts: boolean;
  showCashFlow: boolean;
  updatedAt?: string;
};

function displayMoney(value: number, hidden: boolean) {
  if (hidden) return "•••••• đ";
  const safe = Number.isFinite(value) ? value : 0;
  return `${safe < 0 ? "-" : ""}${Math.abs(safe).toLocaleString("vi-VN")} đ`;
}

export function BalanceWidget({
  balance,
  monthIncome,
  monthExpense,
  hideAmounts,
  showCashFlow,
  updatedAt,
}: BalanceWidgetSnapshot) {
  return (
    <FlexWidget
      style={{
        flex: 1,
        padding: 16,
        backgroundColor: "#102A2A",
        borderRadius: 24,
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      <TextWidget text="MỰC | TỔNG QUAN" style={{ color: "#8FC9BD", fontSize: 10, fontWeight: "bold" }} />
      <TextWidget text={displayMoney(balance, hideAmounts)} style={{ color: "#F7F9F8", fontSize: 23, fontWeight: "bold" }} />
      {showCashFlow ? (
        <FlexWidget style={{ width: "match_parent", flexDirection: "row" }}>
          <FlexWidget style={{ flex: 1 }}>
            <TextWidget text={`Thu ${displayMoney(monthIncome, hideAmounts)}`} style={{ color: "#B9DDD5", fontSize: 9 }} />
          </FlexWidget>
          <FlexWidget style={{ flex: 1, alignItems: "flex-end" }}>
            <TextWidget text={`Chi ${displayMoney(monthExpense, hideAmounts)}`} style={{ color: "#FFD1CE", fontSize: 9, textAlign: "right" }} />
          </FlexWidget>
        </FlexWidget>
      ) : (
        <TextWidget text={balance >= 0 ? "Số dư khả dụng" : "Cần kiểm tra số dư"} style={{ color: "#D7E8E4", fontSize: 9 }} />
      )}
      <TextWidget text={updatedAt ? `Cập nhật ${updatedAt}` : "Mở Mực để cập nhật"} style={{ color: "#819B97", fontSize: 8 }} />
    </FlexWidget>
  );
}
