import { useEffect } from "react";
import {
  router,
  useLocalSearchParams,
  usePathname,
  useSegments,
} from "expo-router";
import { useAuth } from "@/data/auth-context";

const publicRoutes = new Set([
  "",
  "index",
  "onboarding",
  "auth",
  "invite",
  "reset-password",
]);

export function AuthGate() {
  const segments = useSegments();
  const pathname = usePathname();
  const { redirect, token } = useLocalSearchParams<{
    redirect?: string;
    token?: string;
  }>();
  const { session, loading } = useAuth();
  useEffect(() => {
    if (loading) return;
    const root = String(segments[0] ?? "");
    if (!session && !publicRoutes.has(root)) {
      const target = `${pathname}${typeof token === "string" && token ? `?token=${encodeURIComponent(token)}` : ""}`;
      router.replace({
        pathname: "/auth",
        params: { redirect: target },
      } as never);
    }
    if (session && root === "auth")
      router.replace(
        (typeof redirect === "string" && redirect
          ? redirect
          : "/(tabs)") as never,
      );
  }, [loading, pathname, redirect, segments, session, token]);
  return null;
}
