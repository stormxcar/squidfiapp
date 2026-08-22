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
import { normalizePinAttemptState, pinLockSeconds, recordPinFailure, type PinAttemptState } from "@/domain/pin-security";

const PIN_HASH_KEY = "muc.security.pinHash";
const BIOMETRIC_KEY = "muc.security.biometric";
const PIN_ATTEMPTS_KEY = "muc.security.pinAttempts";
const PIN_OWNER_KEY = "muc.security.pinOwner";

type LockContextValue = {
  configured: boolean;
  locked: boolean;
  biometricEnabled: boolean;
  biometricAvailable: boolean;
  loading: boolean;
  setupPin: (pin: string, enableBiometric: boolean) => Promise<void>;
  disablePin: () => Promise<void>;
  unlockWithPin: (pin: string) => Promise<{ success: boolean; remainingAttempts: number; lockedSeconds: number }>;
  unlockWithBiometrics: () => Promise<boolean>;
};

const LockContext = createContext<LockContextValue | null>(null);

const hashPin = (pin: string) => Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, pin);
async function readAttemptState(): Promise<PinAttemptState> {
  const raw = await SecureStore.getItemAsync(PIN_ATTEMPTS_KEY);
  if (!raw) return { attempts: 0, lockedUntil: null };
  try { return normalizePinAttemptState(JSON.parse(raw) as PinAttemptState); }
  catch { return { attempts: 0, lockedUntil: null }; }
}
const writeAttemptState = (state: PinAttemptState) => SecureStore.setItemAsync(PIN_ATTEMPTS_KEY, JSON.stringify(state));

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
      SecureStore.getItemAsync(PIN_OWNER_KEY),
      LocalAuthentication.hasHardwareAsync().then((hasHardware) =>
        hasHardware ? LocalAuthentication.isEnrolledAsync() : false,
      ),
    ]).then(async ([storedPinHash, biometricFlag, pinOwner, enrolled]) => {
      if (!mounted) return;
      const belongsToCurrentUser = !pinOwner || pinOwner === session.user.id;
      const pinHash = belongsToCurrentUser ? storedPinHash : null;
      if (!belongsToCurrentUser) {
        await Promise.all([SecureStore.deleteItemAsync(PIN_HASH_KEY), SecureStore.deleteItemAsync(BIOMETRIC_KEY), SecureStore.deleteItemAsync(PIN_ATTEMPTS_KEY), SecureStore.deleteItemAsync(PIN_OWNER_KEY)]);
      }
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
    if (session?.user.id) await SecureStore.setItemAsync(PIN_OWNER_KEY, session.user.id);
    await SecureStore.deleteItemAsync(PIN_ATTEMPTS_KEY);
    setConfigured(true);
    setBiometricEnabled(enableBiometric);
    enabledRef.current = true;
    setLocked(false);
  }, [session?.user.id]);

  const disablePin = useCallback(async () => {
    await SecureStore.deleteItemAsync(PIN_HASH_KEY);
    await SecureStore.deleteItemAsync(BIOMETRIC_KEY);
    await SecureStore.deleteItemAsync(PIN_ATTEMPTS_KEY);
    await SecureStore.deleteItemAsync(PIN_OWNER_KEY);
    setConfigured(false);
    setBiometricEnabled(false);
    enabledRef.current = false;
    setLocked(false);
  }, []);

  const unlockWithPin = useCallback(async (pin: string) => {
    const attemptState = await readAttemptState();
    const lockedSeconds = pinLockSeconds(attemptState);
    if (lockedSeconds > 0) return { success: false, remainingAttempts: 0, lockedSeconds };
    const expected = await SecureStore.getItemAsync(PIN_HASH_KEY);
    if (!expected || (await hashPin(pin)) !== expected) {
      const failure = recordPinFailure(attemptState);
      await writeAttemptState(failure.state);
      return { success: false, remainingAttempts: failure.remainingAttempts, lockedSeconds: pinLockSeconds(failure.state) };
    }
    await SecureStore.deleteItemAsync(PIN_ATTEMPTS_KEY);
    setLocked(false);
    return { success: true, remainingAttempts: 5, lockedSeconds: 0 };
  }, []);

  const unlockWithBiometrics = useCallback(async () => {
    if (!biometricEnabled || !biometricAvailable) return false;
    const result = await LocalAuthentication.authenticateAsync({
      promptMessage: "Mở khóa Mực",
      cancelLabel: "Hủy",
      disableDeviceFallback: false,
    });
    if (result.success) { await SecureStore.deleteItemAsync(PIN_ATTEMPTS_KEY); setLocked(false); }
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
