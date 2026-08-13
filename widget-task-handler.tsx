import AsyncStorage from "@react-native-async-storage/async-storage";
import type { WidgetTaskHandlerProps } from "react-native-android-widget";
import { BalanceWidget } from "@/components/balance-widget";

const BALANCE_WIDGET_KEY = "muc.balance-widget.snapshot";

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  let stored: string | null = null;
  try { stored = await AsyncStorage.getItem(BALANCE_WIDGET_KEY); } catch { stored = null; }
  let snapshot: { balance?: number; updatedAt?: string } | null = null;
  try { snapshot = stored ? JSON.parse(stored) as { balance?: number; updatedAt?: string } : null; } catch { snapshot = null; }
  const balance = Number(snapshot?.balance ?? 0);
  if (props.widgetAction === "WIDGET_ADDED" || props.widgetAction === "WIDGET_UPDATE" || props.widgetAction === "WIDGET_RESIZED") {
    props.renderWidget(<BalanceWidget balance={Number.isFinite(balance) ? balance : 0} updatedAt={snapshot?.updatedAt} />);
  }
}
