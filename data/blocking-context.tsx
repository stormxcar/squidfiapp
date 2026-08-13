import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { captureException } from "@/lib/observability";

type BlockingContextValue = {
  isBlocking: boolean;
  message: string;
  runBlocking: <T>(task: () => Promise<T>, message?: string) => Promise<T>;
};

const BlockingContext = createContext<BlockingContextValue | null>(null);

export function BlockingProvider({ children }: { children: ReactNode }) {
  const pendingCount = useRef(0);
  const [isBlocking, setIsBlocking] = useState(false);
  const [message, setMessage] = useState("Đang xử lý...");

  const runBlocking = useCallback(async <T,>(task: () => Promise<T>, nextMessage = "Đang xử lý...") => {
    pendingCount.current += 1;
    setMessage(nextMessage);
    setIsBlocking(true);
    try {
      return await task();
    } catch (error) {
      captureException(error, nextMessage);
      throw error;
    } finally {
      pendingCount.current = Math.max(0, pendingCount.current - 1);
      if (pendingCount.current === 0) setIsBlocking(false);
    }
  }, []);

  const value = useMemo(() => ({ isBlocking, message, runBlocking }), [isBlocking, message, runBlocking]);
  return <BlockingContext.Provider value={value}>{children}</BlockingContext.Provider>;
}

export function useBlocking() {
  const context = useContext(BlockingContext);
  if (!context) throw new Error("useBlocking phải được dùng bên trong BlockingProvider");
  return context;
}
