import AsyncStorage from "@react-native-async-storage/async-storage";
import { Platform } from "react-native";
import { requestWidgetUpdate } from "react-native-android-widget";
import { BalanceWidget, type BalanceWidgetSnapshot } from "@/components/balance-widget";

export const BALANCE_WIDGET_KEY = "muc.balance-widget.snapshot.v2";
export const WIDGET_PREFERENCES_KEY = "muc.balance-widget.preferences.v2";

export type WidgetPreferences = Pick<BalanceWidgetSnapshot, "hideAmounts" | "showCashFlow">;

export const defaultWidgetPreferences: WidgetPreferences = {
  hideAmounts: false,
  showCashFlow: true,
};

export async function getWidgetPreferences(): Promise<WidgetPreferences> {
  const stored = await AsyncStorage.getItem(WIDGET_PREFERENCES_KEY).catch(() => null);
  if (!stored) return defaultWidgetPreferences;
  try {
    const parsed = JSON.parse(stored) as Partial<WidgetPreferences>;
    return {
      hideAmounts: Boolean(parsed.hideAmounts),
      showCashFlow: parsed.showCashFlow !== false,
    };
  } catch {
    return defaultWidgetPreferences;
  }
}

async function renderSnapshot(snapshot: BalanceWidgetSnapshot) {
  if (Platform.OS !== "android") return;
  await requestWidgetUpdate({
    widgetName: "Balance",
    renderWidget: () => <BalanceWidget {...snapshot} />,
  });
}

export async function saveWidgetPreferences(preferences: WidgetPreferences) {
  await AsyncStorage.setItem(WIDGET_PREFERENCES_KEY, JSON.stringify(preferences));
  const stored = await AsyncStorage.getItem(BALANCE_WIDGET_KEY).catch(() => null);
  if (!stored) return;
  try {
    const snapshot = JSON.parse(stored) as BalanceWidgetSnapshot;
    const next = { ...snapshot, ...preferences };
    await AsyncStorage.setItem(BALANCE_WIDGET_KEY, JSON.stringify(next));
    await renderSnapshot(next);
  } catch {
    await AsyncStorage.removeItem(BALANCE_WIDGET_KEY).catch(() => undefined);
  }
}

export async function updateBalanceWidget(input: { balance: number; monthIncome: number; monthExpense: number }) {
  if (Platform.OS !== "android") return;
  const preferences = await getWidgetPreferences();
  const snapshot: BalanceWidgetSnapshot = {
    ...input,
    ...preferences,
    updatedAt: new Date().toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }),
  };
  await AsyncStorage.setItem(BALANCE_WIDGET_KEY, JSON.stringify(snapshot));
  await renderSnapshot(snapshot);
}

export async function clearBalanceWidget() {
  if (Platform.OS !== "android") return;
  await AsyncStorage.removeItem(BALANCE_WIDGET_KEY);
  const preferences = await getWidgetPreferences();
  await renderSnapshot({ balance: 0, monthIncome: 0, monthExpense: 0, ...preferences, updatedAt: new Date().toLocaleDateString("vi-VN") });
}
