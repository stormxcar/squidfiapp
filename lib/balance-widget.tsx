import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { requestWidgetUpdate } from "react-native-android-widget";
import { BalanceWidget } from "@/components/balance-widget";

const BALANCE_WIDGET_KEY = "muc.balance-widget.snapshot";

export async function updateBalanceWidget(balance: number) {
  if (Platform.OS !== "android") return;
  const snapshot = { balance, updatedAt: new Date().toLocaleDateString("vi-VN") };
  await AsyncStorage.setItem(BALANCE_WIDGET_KEY, JSON.stringify(snapshot));
  await requestWidgetUpdate({ widgetName: "Balance", renderWidget: () => <BalanceWidget {...snapshot} /> });
}

export async function clearBalanceWidget() {
  if (Platform.OS !== "android") return;
  await AsyncStorage.removeItem(BALANCE_WIDGET_KEY);
  await requestWidgetUpdate({ widgetName: "Balance", renderWidget: () => <BalanceWidget balance={0} updatedAt={new Date().toLocaleDateString("vi-VN")} /> });
}
