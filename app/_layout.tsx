import { useEffect } from "react";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { FinanceProvider } from "@/data/finance-context";
import { TourProvider } from "@/data/tour-context";
import { CoachMark } from "@/components/coach-mark";
import { ThemeProvider, useTheme } from "@/theme/theme-context";
import { BlockingProvider } from "@/data/blocking-context";
import { BlockingOverlay } from "@/components/blocking-overlay";
import { FinanceLoadingOverlay } from "@/components/finance-loading-overlay";
import { AuthProvider } from "@/data/auth-context";
import { AuthGate } from "@/components/auth-gate";
import { ToastProvider } from "@/data/toast-context";
import { LockProvider } from "@/data/lock-context";
import { AppLockGate } from "@/components/app-lock-gate";
import { AppErrorBoundary } from "@/components/app-error-boundary";
import { RuntimeNotice } from "@/components/runtime-notice";
import { NetworkProvider } from "@/data/network-context";
import { OfflineBanner } from "@/components/offline-banner";
import { DialogProvider } from "@/data/dialog-context";
import Constants from "expo-constants";
import { LogBox } from "react-native";
import { primeSounds } from "@/lib/sound-effects";

if (
  Constants.appOwnership === "expo" ||
  Constants.executionEnvironment === "storeClient"
) {
  LogBox.ignoreLogs([
    "expo-notifications functionality is not fully supported in Expo Go",
    "expo-notifications: Android Push notifications",
    "Due to changes in Androids permission requirements",
  ]);
}

export default function RootLayout() {
  const [loaded] = useFonts({
    BeVietnamPro_400Regular: require("../assets/fonts/BeVietnamPro-Regular.ttf"),
    BeVietnamPro_500Medium: require("../assets/fonts/BeVietnamPro-Medium.ttf"),
    BeVietnamPro_600SemiBold: require("../assets/fonts/BeVietnamPro-SemiBold.ttf"),
    BeVietnamPro_700Bold: require("../assets/fonts/BeVietnamPro-Bold.ttf"),
  });
  if (!loaded) return null;

  return (
    <ThemeProvider>
      <ThemedRoot />
    </ThemeProvider>
  );
}

function ThemedRoot() {
  const { colors, isDark } = useTheme();
  useEffect(() => {
    primeSounds();
  }, []);
  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <AppErrorBoundary>
        <ToastProvider>
          <DialogProvider>
            <BlockingProvider>
              <AuthProvider>
                <NetworkProvider>
                  <LockProvider>
                    <AuthGate />
                    <AppLockGate />
                    <FinanceProvider>
                      <OfflineBanner />
                      <FinanceLoadingOverlay />
                      <TourProvider>
                        <Stack
                          screenOptions={{
                            headerShown: false,
                            animation: "fade",
                            contentStyle: { backgroundColor: colors.paper },
                          }}
                        >
                          <Stack.Screen name="index" />
                          <Stack.Screen name="onboarding" />
                          <Stack.Screen
                            name="auth"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen name="(tabs)" />
                          <Stack.Screen
                            name="add-transaction"
                            options={{
                              presentation: "modal",
                              animation: "slide_from_bottom",
                            }}
                          />
                          <Stack.Screen
                            name="voice-transaction"
                            options={{
                              presentation: "modal",
                              animation: "slide_from_bottom",
                            }}
                          />
                          <Stack.Screen
                            name="transaction-details"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="profile"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="manage-finance"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="invite"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="invite-qr-scanner"
                            options={{
                              presentation: "fullScreenModal",
                              animation: "fade",
                            }}
                          />
                          <Stack.Screen
                            name="reset-password"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="security"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="account-security"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="legal"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="export"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="bills"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="goals"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="debts"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="recurring-transactions"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="import-csv"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="reports"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="appearance"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="widget-settings"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="dashboard-settings"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="report-schedules"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="report-sharing"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="shared-report"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="categorization-rules"
                            options={{ animation: "slide_from_right" }}
                          />
                          <Stack.Screen
                            name="personal-audit"
                            options={{ animation: "slide_from_right" }}
                          />
                        </Stack>
                        <CoachMark />
                      </TourProvider>
                    </FinanceProvider>
                  </LockProvider>
                </NetworkProvider>
              </AuthProvider>
              <BlockingOverlay />
            </BlockingProvider>
          </DialogProvider>
        </ToastProvider>
      </AppErrorBoundary>
      <RuntimeNotice />
    </>
  );
}
