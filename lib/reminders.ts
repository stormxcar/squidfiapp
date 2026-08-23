import Constants from "expo-constants";
import { Platform } from "react-native";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { supabase } from "@/lib/supabase";

const isExpoGo = Constants.appOwnership === "expo" || Constants.executionEnvironment === "storeClient";

let configured = false;
const DEVICE_ID_KEY = "muc.push.device-id";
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
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
  await Notifications.setNotificationChannelAsync("bill-reminders", { name: "Nhắc hóa đơn", importance: Notifications.AndroidImportance.DEFAULT, sound: "notification_push.mp3" });
  await Notifications.setNotificationChannelAsync("activity", { name: "Hoạt động và cảnh báo", importance: Notifications.AndroidImportance.DEFAULT, sound: "notification_push.mp3" });
  configured = true;
  return true;
}

export async function requestReminderPermission() {
  return ensurePermission();
}

export type PushRegistrationResult = { status: "registered" | "expo-go" | "denied" | "unavailable"; message: string };
export async function registerPushDevice(userId: string | null): Promise<PushRegistrationResult> {
  if (!userId) return { status: "unavailable", message: "Bạn cần đăng nhập để đăng ký thiết bị." };
  if (isExpoGo) return { status: "expo-go", message: "Expo Go không hỗ trợ push token Android đầy đủ." };
  if (!(await ensurePermission())) return { status: "denied", message: "Quyền thông báo chưa được cấp trong cài đặt thiết bị." };
  const Notifications = await import("expo-notifications");
  const projectId = Constants.easConfig?.projectId ?? Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) return { status: "unavailable", message: "Thiếu EAS projectId trong cấu hình app để lấy Expo push token." };
  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  let deviceId = await SecureStore.getItemAsync(DEVICE_ID_KEY);
  if (!deviceId) { deviceId = Crypto.randomUUID(); await SecureStore.setItemAsync(DEVICE_ID_KEY, deviceId); }
  const { error } = await supabase.from("push_devices").upsert({ user_id: userId, expo_push_token: token, device_id: deviceId, platform: Platform.OS, app_version: Constants.expoConfig?.version ?? null, enabled: true, last_seen_at: new Date().toISOString() }, { onConflict: "user_id,device_id" });
  if (error) return { status: "unavailable", message: error.message };
  return { status: "registered", message: "Thiết bị đã được đăng ký nhận push." };
}

export async function disablePushDevice(userId: string | null) {
  if (!userId) return;
  const deviceId = await SecureStore.getItemAsync(DEVICE_ID_KEY);
  if (!deviceId) return;
  // Remove the user/device binding before sign-out. Keeping a disabled row
  // would retain the globally unique Expo token and block the same phone from
  // registering safely for another account later.
  await supabase.from("push_devices").delete().eq("user_id", userId).eq("device_id", deviceId);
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
    content: { title: `Sắp đến hạn: ${bill.name}`, body: `Khoản dự kiến ${bill.amountMinor.toLocaleString("vi-VN")} đ sẽ đến hạn hôm nay.`, data: { billId: bill.id }, sound: "notification_push.mp3" },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: due, channelId: "bill-reminders" },
  });
  return true;
}
export async function cancelBillReminder(id: string) {
  if (isExpoGo) return;
  const Notifications = await import("expo-notifications");
  await Notifications.cancelScheduledNotificationAsync(`bill-${id}`).catch(() => undefined);
}
