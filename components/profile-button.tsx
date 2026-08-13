import { Pressable, StyleSheet, Text, View } from "react-native";
import { useEffect, useState } from "react";
import { router } from "expo-router";
import { radius } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";
import { useAuth } from "@/data/auth-context";
import { Image } from "expo-image";

export function ProfileButton() {
  const { colors } = useTheme();
  const { profile, session } = useAuth();
  const [avatarFailed, setAvatarFailed] = useState(false);
  useEffect(() => setAvatarFailed(false), [profile?.avatarUrl]);
  const initials = (profile?.displayName || session?.user.email || "M").trim().split(/\s+/).map((part) => part[0]).join("").slice(-2).toLocaleUpperCase("vi");
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="Mở hồ sơ cá nhân" onPress={() => router.push("/profile")} style={({ pressed }) => [styles.button, { backgroundColor: colors.tideSoft, borderColor: colors.surface }, pressed && styles.pressed]}>
      <View style={styles.frame}>
        {profile?.avatarUrl && !avatarFailed ? <Image source={profile.avatarUrl} contentFit="cover" transition={150} onError={() => setAvatarFailed(true)} style={styles.image} /> : <Text style={[styles.initials, { color: colors.tide }]}>{initials}</Text>}
      </View>
      <View style={[styles.online, { backgroundColor: colors.tide, borderColor: colors.paper }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, borderRadius: radius.pill, borderWidth: 2, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  frame: { width: 36, height: 36, borderRadius: radius.pill, overflow: "hidden", alignItems: "center", justifyContent: "center" },
  initials: { fontFamily: "BeVietnamPro_700Bold", fontSize: 12 },
  image: { width: 36, height: 36, borderRadius: radius.pill },
  online: { position: "absolute", right: -1, bottom: -1, width: 12, height: 12, borderRadius: radius.pill, borderWidth: 2 },
  pressed: { opacity: 0.74, transform: [{ scale: 0.96 }] },
});
