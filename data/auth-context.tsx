import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Session } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { supabase } from "@/lib/supabase";
import { router } from "expo-router";
import { disablePushDevice } from "@/lib/reminders";

export type UserProfile = {
  id: string;
  displayName: string;
  avatarUrl: string | null;
  locale: string;
  timezone: string;
  baseCurrency: string;
};

type AuthContextValue = {
  session: Session | null;
  profile: UserProfile | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signInWithGoogle: () => Promise<"success" | "cancelled">;
  signUp: (displayName: string, email: string, password: string) => Promise<{ needsVerification: boolean; email: string }>;
  verifyEmailOtp: (email: string, token: string) => Promise<void>;
  verifyPasswordResetOtp: (email: string, token: string) => Promise<void>;
  resendSignupOtp: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  updatePassword: (password: string) => Promise<void>;
  requestEmailChange: (email: string) => Promise<void>;
  signOutOtherDevices: () => Promise<void>;
  signOutAllDevices: () => Promise<void>;
  deleteAccount: () => Promise<void>;
  updateProfile: (displayName: string) => Promise<void>;
  updateAvatar: (avatarUrl: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);
const REMEMBER_LOGIN_KEY = "muc.auth.remember";

WebBrowser.maybeCompleteAuthSession();

async function createSessionFromAuthUrl(url: string) {
  const parsed = Linking.parse(url);
  const query = parsed.queryParams ?? {};
  const fragment = url.split("#")[1] ?? "";
  const fragmentParams = new URLSearchParams(fragment);
  const valueFromUrl = (key: string) => {
    const queryValue = query[key];
    return typeof queryValue === "string"
      ? queryValue
      : fragmentParams.get(key) ?? undefined;
  };
  const providerError = valueFromUrl("error_description") ?? valueFromUrl("error");
  if (providerError) throw new Error(decodeURIComponent(providerError));
  const code = valueFromUrl("code");
  if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return data.session;
  }
  const accessToken = valueFromUrl("access_token");
  const refreshToken = valueFromUrl("refresh_token");
  if (!accessToken || !refreshToken) {
    throw new Error("Google chưa trả về phiên đăng nhập hợp lệ");
  }
  const { data, error } = await supabase.auth.setSession({
    access_token: accessToken,
    refresh_token: refreshToken,
  });
  if (error) throw error;
  return data.session;
}

function mapProfile(row: any): UserProfile {
  return {
    id: row.id,
    displayName: row.display_name,
    avatarUrl: row.avatar_url,
    locale: row.locale,
    timezone: row.timezone,
    baseCurrency: row.base_currency,
  };
}

function getGoogleAvatarUrl(user: Session["user"] | null | undefined): string | null {
  if (!user) return null;
  const provider = user.app_metadata?.provider;
  const hasGoogleIdentity = user.identities?.some((identity) => identity.provider === "google") ?? false;
  if (provider !== "google" && !hasGoogleIdentity) return null;

  const metadata = user.user_metadata ?? {};
  const candidate = metadata.avatar_url ?? metadata.picture ?? metadata.avatar;
  return typeof candidate === "string" && /^https?:\/\//i.test(candidate)
    ? candidate
    : null;
}

function assertSixDigitOtp(token: string) {
  if (!/^\d{6}$/.test(token.trim())) {
    throw new Error("Mã xác thực phải gồm đúng 6 chữ số");
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const allowCurrentSessionRef = useRef(false);

  const loadProfile = useCallback(async (userId: string, user?: Session["user"] | null) => {
    if (!userId) {
      setProfile(null);
      return;
    }
    const { data, error } = await supabase
      .from("profiles")
      .select("id,display_name,avatar_url,locale,timezone,base_currency")
      .eq("id", userId)
      .single();
    if (error) throw error;

    // Google exposes the profile image in user_metadata, while our app renders
    // the normalized profiles.avatar_url column. Sync only when the user has
    // not already chosen a Cloudinary avatar, so a custom avatar is preserved.
    const googleAvatarUrl = getGoogleAvatarUrl(user);
    if (!data.avatar_url && googleAvatarUrl) {
      const { error: avatarError } = await supabase
        .from("profiles")
        .update({ avatar_url: googleAvatarUrl })
        .eq("id", userId);
      // Keep the image visible in the current session even if a transient
      // network/RLS error prevents the database write. The next profile load
      // will retry the sync because the stored value is still empty.
      data.avatar_url = googleAvatarUrl;
      if (avatarError) console.warn("Không thể đồng bộ avatar Google vào hồ sơ");
    }

    setProfile(mapProfile(data));
  }, []);

  useEffect(() => {
    let mounted = true;
    const handleAuthUrl = async (url: string) => {
      await createSessionFromAuthUrl(url);
      const parsed = Linking.parse(url);
      const query = parsed.queryParams ?? {};
      const fragment = url.split("#")[1] ?? "";
      const fragmentParams = new URLSearchParams(fragment);
      const valueFromUrl = (key: string) => {
        const queryValue = query[key];
        return typeof queryValue === "string" ? queryValue : fragmentParams.get(key) ?? undefined;
      };
      const type = valueFromUrl("type");
      if (type === "recovery") router.replace("/reset-password");
    };
    void Linking.getInitialURL().then((url) => { if (url) return handleAuthUrl(url); }).catch(() => undefined);
    const linkingSubscription = Linking.addEventListener("url", ({ url }) => { void handleAuthUrl(url).catch(() => undefined); });
    const applySession = async (nextSession: Session | null) => {
      const remember = await AsyncStorage.getItem(REMEMBER_LOGIN_KEY).catch(() => null);
      if (nextSession && remember === "false" && !allowCurrentSessionRef.current) {
        await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
        nextSession = null;
      }
      if (!mounted) return;
      setSession(nextSession);
      if (!nextSession) setProfile(null);
      else void loadProfile(nextSession.user.id, nextSession.user).catch(() => setProfile(null));
      setLoading(false);
    };
    supabase.auth.getSession().then(({ data, error }) => {
      if (error) { if (mounted) setLoading(false); return; }
      void applySession(data.session);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") router.replace("/reset-password");
      void applySession(nextSession);
    });
    return () => {
      mounted = false;
      listener.subscription.unsubscribe();
      linkingSubscription.remove();
    };
  }, [loadProfile]);

  const value = useMemo<AuthContextValue>(() => ({
    session,
    profile,
    loading,
    signIn: async (email, password) => {
      if ((await AsyncStorage.getItem(REMEMBER_LOGIN_KEY).catch(() => "true")) === "false") allowCurrentSessionRef.current = true;
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (error) throw error;
    },
    signInWithGoogle: async () => {
      if ((await AsyncStorage.getItem(REMEMBER_LOGIN_KEY).catch(() => "true")) === "false") {
        allowCurrentSessionRef.current = true;
      }
      const redirectTo = Linking.createURL("auth");
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: true,
          queryParams: { prompt: "select_account" },
        },
      });
      if (error) throw error;
      if (!data.url) throw new Error("Chưa nhận được liên kết đăng nhập Google");
      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
      if (result.type !== "success") return "cancelled";
      const nextSession = await createSessionFromAuthUrl(result.url);
      if (!nextSession) throw new Error("Google chưa trả về phiên đăng nhập hợp lệ");
      await loadProfile(nextSession.user.id, nextSession.user);
      return "success";
    },
    signUp: async (displayName, email, password) => {
      if ((await AsyncStorage.getItem(REMEMBER_LOGIN_KEY).catch(() => "true")) === "false") allowCurrentSessionRef.current = true;
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { display_name: displayName.trim() } },
      });
      if (error) throw error;
      return { needsVerification: !data.session, email: email.trim() };
    },
    verifyEmailOtp: async (email, token) => {
      assertSixDigitOtp(token);
      const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: token.trim(), type: "email" });
      if (error) throw error;
    },
    verifyPasswordResetOtp: async (email, token) => {
      assertSixDigitOtp(token);
      const { error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token: token.trim(),
        type: "recovery",
      });
      if (error) throw error;
    },
    resendSignupOtp: async (email) => {
      const { error } = await supabase.auth.resend({ type: "signup", email: email.trim() });
      if (error) throw error;
    },
    signOut: async () => {
      allowCurrentSessionRef.current = false;
      await disablePushDevice(session?.user.id ?? null);
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
    },
    resetPassword: async (email) => {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: Linking.createURL("reset-password") });
      if (error) throw error;
    },
    updatePassword: async (password) => {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
    },
    requestEmailChange: async (email) => {
      if (!session) throw new Error("Bạn chưa đăng nhập");
      const normalized = email.trim().toLocaleLowerCase("vi");
      if (!/^\S+@\S+\.\S+$/.test(normalized)) throw new Error("Email mới chưa đúng định dạng");
      if (normalized === session.user.email?.toLocaleLowerCase("vi")) throw new Error("Email mới đang trùng email hiện tại");
      const { error } = await supabase.auth.updateUser({ email: normalized }, { emailRedirectTo: Linking.createURL("profile") });
      if (error) throw error;
    },
    signOutOtherDevices: async () => {
      const { error } = await supabase.auth.signOut({ scope: "others" });
      if (error) throw error;
    },
    signOutAllDevices: async () => {
      await disablePushDevice(session?.user.id ?? null);
      const { error } = await supabase.auth.signOut({ scope: "global" });
      if (error) throw error;
    },
    deleteAccount: async () => {
      if (!session) throw new Error("Bạn chưa đăng nhập");
      await disablePushDevice(session.user.id);
      const { data, error } = await supabase.functions.invoke<{ ok?: boolean; error?: string }>("delete-account", { body: {} });
      if (error || !data?.ok) throw new Error(data?.error ?? error?.message ?? "Chưa thể xóa tài khoản");
      allowCurrentSessionRef.current = false;
      await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
      setSession(null);
      setProfile(null);
    },
    updateProfile: async (displayName) => {
      if (!session?.user.id) throw new Error("Bạn chưa đăng nhập");
      const cleanName = displayName.trim();
      if (cleanName.length < 2) throw new Error("Tên cần có ít nhất 2 ký tự");
      const { error } = await supabase.from("profiles").update({ display_name: cleanName }).eq("id", session.user.id);
      if (error) throw error;
      await loadProfile(session.user.id, session.user);
    },
    updateAvatar: async (avatarUrl) => {
      if (!session?.user.id) throw new Error("Bạn chưa đăng nhập");
      const { error } = await supabase.from("profiles").update({ avatar_url: avatarUrl }).eq("id", session.user.id);
      if (error) throw error;
      await loadProfile(session.user.id, session.user);
    },
    refreshProfile: async () => {
      if (!session?.user.id) return;
      await loadProfile(session.user.id, session.user);
    },
  }), [loadProfile, loading, profile, session]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth phải được dùng bên trong AuthProvider");
  return value;
}
