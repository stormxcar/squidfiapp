import AsyncStorage from "@react-native-async-storage/async-storage";
import { defaultDashboardPreferences, normalizeDashboardPreferences, type DashboardPreferences } from "@/domain/dashboard-preferences";

const keyFor = (userId?: string | null) => `muc.dashboard.preferences.v1.${userId ?? "guest"}`;

export async function loadDashboardPreferences(userId?: string | null): Promise<DashboardPreferences> {
  const stored = await AsyncStorage.getItem(keyFor(userId)).catch(() => null);
  if (!stored) return defaultDashboardPreferences;
  try { return normalizeDashboardPreferences(JSON.parse(stored)); }
  catch { return defaultDashboardPreferences; }
}

export async function saveDashboardPreferences(userId: string | null | undefined, value: DashboardPreferences) {
  const normalized = normalizeDashboardPreferences(value);
  await AsyncStorage.setItem(keyFor(userId), JSON.stringify(normalized));
  return normalized;
}
