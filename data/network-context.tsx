import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import NetInfo from "@react-native-community/netinfo";
import { useAuth } from "@/data/auth-context";
import { readOfflineQueue } from "@/lib/offline-store";

type NetworkValue = {
  isOnline: boolean;
  initialized: boolean;
  pendingCount: number;
  refreshPending: () => Promise<void>;
};

const NetworkContext = createContext<NetworkValue | null>(null);

export function NetworkProvider({ children }: { children: ReactNode }) {
  const { session } = useAuth();
  const [isOnline, setOnline] = useState(true);
  const [initialized, setInitialized] = useState(false);
  const [pendingCount, setPendingCount] = useState(0);

  const refreshPending = useCallback(async () => {
    setPendingCount(
      session?.user.id ? (await readOfflineQueue(session.user.id)).length : 0,
    );
  }, [session?.user.id]);

  useEffect(
    () =>
      NetInfo.addEventListener((state) => {
        setOnline(
          state.isConnected !== false && state.isInternetReachable !== false,
        );
        setInitialized(true);
      }),
    [],
  );

  useEffect(() => {
    void refreshPending();
  }, [refreshPending]);

  const value = useMemo(
    () => ({ isOnline, initialized, pendingCount, refreshPending }),
    [initialized, isOnline, pendingCount, refreshPending],
  );

  return (
    <NetworkContext.Provider value={value}>{children}</NetworkContext.Provider>
  );
}

export function useNetwork() {
  const value = useContext(NetworkContext);
  if (!value)
    throw new Error("useNetwork phải nằm trong NetworkProvider");
  return value;
}
