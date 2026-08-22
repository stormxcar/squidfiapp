import AsyncStorage from "@react-native-async-storage/async-storage";
import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { BalanceWidget, type BalanceWidgetSnapshot } from "@/components/balance-widget";
import { BALANCE_WIDGET_KEY, defaultWidgetPreferences } from "@/lib/balance-widget";

const emptySnapshot: BalanceWidgetSnapshot = {
  balance: 0,
  monthIncome: 0,
  monthExpense: 0,
  ...defaultWidgetPreferences,
};

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  let snapshot = emptySnapshot;
  try {
    const stored = await AsyncStorage.getItem(BALANCE_WIDGET_KEY);
    if (stored) snapshot = { ...emptySnapshot, ...(JSON.parse(stored) as BalanceWidgetSnapshot) };
  } catch {
    snapshot = emptySnapshot;
  }
  if (props.widgetAction === "WIDGET_ADDED" || props.widgetAction === "WIDGET_UPDATE" || props.widgetAction === "WIDGET_RESIZED") {
    props.renderWidget(<BalanceWidget {...snapshot} />);
  }
}
