import { useEffect, useState } from "react";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Redirect } from "expo-router";
import { View } from "react-native";
import { colors } from "@/theme/tokens";
import { useAuth } from "@/data/auth-context";

const ONBOARDING_KEY = "muc.onboarding.complete";

export default function EntryScreen() {
  const [completed, setCompleted] = useState<boolean | null>(null);
  const { session, loading } = useAuth();
  useEffect(() => { AsyncStorage.getItem(ONBOARDING_KEY).then((value) => setCompleted(value === "true")).catch(() => setCompleted(false)); }, []);
  if (completed === null || loading) return <View style={{ flex: 1, backgroundColor: colors.paper }} />;
  if (!completed) return <Redirect href="/onboarding" />;
  return <Redirect href={(session ? "/(tabs)" : "/auth") as never} />;
}
