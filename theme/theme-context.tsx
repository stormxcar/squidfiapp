import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { colors, darkColors, type AppColors } from "@/theme/tokens";

export type ThemeMode = "light" | "dark" | "system";
type ThemeValue = { mode: ThemeMode; isDark: boolean; colors: AppColors; setMode: (mode: ThemeMode) => void; toggleTheme: () => void };
const ThemeContext = createContext<ThemeValue | null>(null);
const STORAGE_KEY = "muc.theme.mode";

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");
  useEffect(() => { AsyncStorage.getItem(STORAGE_KEY).then((saved) => { if (saved === "light" || saved === "dark" || saved === "system") setModeState(saved); }).catch(() => undefined); }, []);
  const isDark = mode === "dark" || (mode === "system" && system === "dark");
  const setMode = (next: ThemeMode) => { setModeState(next); void AsyncStorage.setItem(STORAGE_KEY, next); };
  const value = useMemo(() => ({ mode, isDark, colors: isDark ? darkColors : colors, setMode, toggleTheme: () => setMode(isDark ? "light" : "dark") }), [mode, isDark]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme phải được dùng bên trong ThemeProvider");
  return value;
}
