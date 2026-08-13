import {
  AppState,
  type AppStateStatus,
} from "react-native";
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
import * as Crypto from "expo-crypto";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import { useAuth } from "@/data/auth-context";

const PIN_HASH_KEY = "muc.security.pinHash";
const BIOMETRIC_KEY = "muc.security.biometric";

type LockContextValue = {
  configured: boolean;
  locked: boolean;
  biometricEnabled: boolean;
  biometricAvailable: boolean;
  loading: boolean;
  setupPin: (pin: string, enableBiometric: boolean) => Promise<void>;
  disablePin: () => Promise<void>;
  unlockWithPin: (pin: string) => Promise<boolean>;
  unlockWithBiometrics: () => Promise<boolean>;
};

const LockContext = createContext<LockContextValue | null>(null);

const hashPin = (pin: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, pin);

export function LockProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [configured, setConfigured] = useState(false);
  const [locked, setLocked] = useState(false);
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [loading, setLoading] = useState(true);
  const enabledRef = useRef(false);

  useEffect(() => {
    let mounted = true;
    if (!session) {
      setConfigured(false);
      setLocked(false);
      setBiometricEnabled(false);
      enabledRef.current = false;
      setLoading(false);
      return () => { mounted = false; };
    }
    setLoading(true);
    Promise.all([
      SecureStore.getItemAsync(PIN_HASH_KEY),
      SecureStore.getItemAsync(BIOMETRIC_KEY),
      LocalAuthentication.hasHardwareAsync().then((hasHardware) =>
        hasHardware ? LocalAuthentication.isEnrolledAsync() : false,
      ),
    ]).then(([pinHash, biometricFlag, enrolled]) => {
      if (!mounted) return;
      const isConfigured = Boolean(pinHash);
      setConfigured(isConfigured);
      setLocked(isConfigured);
      setBiometricEnabled(isConfigured && biometricFlag === "true");
      setBiometricAvailable(Boolean(enrolled));
      enabledRef.current = isConfigured;
      setLoading(false);
    }).catch(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [session]);

  useEffect(() => {
    const handleAppState = (nextState: AppStateStatus) => {
      if (enabledRef.current && (nextState === "background" || nextState === "inactive")) setLocked(true);
    };
    const subscription = AppState.addEventListener("change", handleAppState);
    return () => subscription.remove();
  }, []);

  const setupPin = useCallback(async (pin: string, enableBiometric: boolean) => {
    if (!/^\d{4,6}$/.test(pin)) throw new Error("PIN phải gồm 4–6 chữ số");
    await SecureStore.setItemAsync(PIN_HASH_KEY, await hashPin(pin));
    await SecureStore.setItemAsync(BIOMETRIC_KEY, enableBiometric ? "true" : "false");
    setConfigured(true);
    setBiometricEnabled(enableBiometric);
    enabledRef.current = true;
    setLocked(false);
  }, []);

  const disablePin = useCallback(async () => {
    await SecureStore.deleteItemAsync(PIN_HASH_KEY);
    await SecureStore.deleteItemAsync(BIOMETRIC_KEY);
    setConfigured(false);
    setBiometricEnabled(false);
    enabledRef.current = false;
    setLocked(false);
  }, []);

  const unlockWithPin = useCallback(async (pin: string) => {
    const expected = await SecureStore.getItemAsync(PIN_HASH_KEY);
    if (!expected || (await hashPin(pin)) !== expected) return false;
    setLocked(false);
    return true;
  }, []);

  const unlockWithBiometrics = useCallback(async () => {
    if (!biometricEnabled || !biometricAvailable) return false;
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: "Mở khóa Mực",
      cancelLabel: "Hủy",
      disableDeviceFallback: false,
    });
    if (result.success) setLocked(false);
    return result.success;
  }, [biometricAvailable, biometricEnabled]);

  const value = useMemo(() => ({ configured, locked, biometricEnabled, biometricAvailable, loading, setupPin, disablePin, unlockWithPin, unlockWithBiometrics }), [configured, locked, biometricEnabled, biometricAvailable, loading, setupPin, disablePin, unlockWithPin, unlockWithBiometrics]);
  return <LockContext.Provider value={value}>{children}</LockContext.Provider>;
}

export function useLock() {
  const value = useContext(LockContext);
  if (!value) throw new Error("useLock phải được dùng bên trong LockProvider");
  return value;
}
