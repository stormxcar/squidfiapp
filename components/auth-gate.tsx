import { useEffect } from "react";
import { router, useLocalSearchParams, useSegments } from "expo-router";
import { useAuth } from "@/data/auth-context";

const publicRoutes = new Set(["", "index", "onboarding", "auth", "invite", "reset-password"]);

export function AuthGate() {
  const segments = useSegments();
  const { redirect } = useLocalSearchParams<{ redirect?: string }>();
  const { session, loading } = useAuth();
  useEffect(() => {
    if (loading) return;
    const root = String(segments[0] ?? "");
    if (!session && !publicRoutes.has(root)) router.replace("/auth" as never);
    if (session && root === "auth") router.replace((typeof redirect === "string" && redirect ? redirect : "/(tabs)") as never);
  }, [loading, redirect, segments, session]);
  return null;
}
