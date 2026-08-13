import Constants from "expo-constants";

const isExpoGo = Constants.appOwnership === "expo" || Constants.executionEnvironment === "storeClient";

let configured = false;
async function ensurePermission() {
  // Expo Go SDK 53+ cannot schedule Android remote/local notifications reliably.
  // The UI explains this limitation; silently skip native calls so it never
  // interrupts a transaction flow while testing in Expo Go.
  if (isExpoGo) return false;
  if (configured) return true;
  const Notifications = await import("expo-notifications");
  const permission = await Notifications.requestPermissionsAsync();
  if (!permission.granted) return false;
  await Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
  await Notifications.setNotificationChannelAsync("bill-reminders", { name: "Nhắc hóa đơn", importance: Notifications.AndroidImportance.DEFAULT });
  configured = true;
  return true;
}

export async function requestReminderPermission() {
  return ensurePermission();
}

export type ReminderBill = { id: string; name: string; amountMinor: number; nextDueOn: string };
export async function scheduleBillReminder(bill: ReminderBill) {
  if (!(await ensurePermission())) return false;
  const Notifications = await import("expo-notifications");
  await Notifications.cancelScheduledNotificationAsync(`bill-${bill.id}`).catch(() => undefined);
  const [year, month, day] = bill.nextDueOn.split("-").map(Number);
  const due = new Date(year, month - 1, day, 9, 0, 0, 0);
  if (due <= new Date()) return false;
  await Notifications.scheduleNotificationAsync({
    identifier: `bill-${bill.id}`,
    content: { title: `Sắp đến hạn: ${bill.name}`, body: `Khoản dự kiến ${bill.amountMinor.toLocaleString("vi-VN")} đ sẽ đến hạn hôm nay.`, data: { billId: bill.id }, sound: false },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: due, channelId: "bill-reminders" },
  });
  return true;
}
export async function cancelBillReminder(id: string) {
  if (isExpoGo) return;
  const Notifications = await import("expo-notifications");
  await Notifications.cancelScheduledNotificationAsync(`bill-${id}`).catch(() => undefined);
}
