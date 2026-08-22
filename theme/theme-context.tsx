import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { colors, darkColors, type AppColors } from "@/theme/tokens";

export type ThemeMode = "light" | "dark" | "system";
type ThemeValue = { mode: ThemeMode; isDark: boolean; colors: AppColors; accent: string; setMode: (mode: ThemeMode) => void; setAccent: (value: string) => void; toggleTheme: () => void };
const ThemeContext = createContext<ThemeValue | null>(null);
const STORAGE_KEY = "muc.theme.mode";
const ACCENT_STORAGE_KEY = "muc.theme.accent";
const DEFAULT_ACCENT = colors.tide;

export function normalizeAccent(value: string): string | null {
  const input = value.trim();
  const hex = input.match(/^#?([0-9a-f]{6}|[0-9a-f]{3})$/i);
  if (hex) {
    const raw = hex[1].length === 3 ? hex[1].split("").map((char) => `${char}${char}`).join("") : hex[1];
    return `#${raw.toUpperCase()}`;
  }
  const rgb = input.match(/^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/i);
  if (!rgb) return null;
  const values = rgb.slice(1).map(Number);
  if (values.some((part) => part < 0 || part > 255)) return null;
  return `#${values.map((part) => part.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function mix(hexA: string, hexB: string, amount: number) {
  const parse = (hex: string) => [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset + 1, offset + 3), 16));
  const a = parse(hexA);
  const b = parse(hexB);
  const ratio = Math.max(0, Math.min(1, amount));
  return `#${a.map((part, index) => Math.round(part + (b[index] - part) * ratio).toString(16).padStart(2, "0")).join("").toUpperCase()}`;
}

function relativeLuminance(hex: string) {
  const channel = (offset: number) => {
    const value = Number.parseInt(hex.slice(offset + 1, offset + 3), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
}

function readableAccent(hex: string) {
  const white = relativeLuminance("#FFFFFF");
  for (let step = 0; step <= 16; step += 1) {
    const candidate = mix(hex, "#000000", step / 20);
    const light = relativeLuminance(candidate);
    const contrast = (Math.max(light, white) + 0.05) / (Math.min(light, white) + 0.05);
    if (contrast >= 4.5) return candidate;
  }
  return "#111817";
}

export function buildThemeColors(
  isDark: boolean,
  accent: string,
): AppColors {
  const base = isDark ? darkColors : colors;
  const tide = readableAccent(isDark ? mix(accent, "#FFFFFF", 0.08) : accent);
  const tideSoft = isDark ? mix(tide, base.paper, 0.72) : mix(tide, base.paper, 0.84);
  return { ...base, tide, tideSoft };
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [accent, setAccentState] = useState<string>(DEFAULT_ACCENT);
  useEffect(() => { AsyncStorage.getItem(STORAGE_KEY).then((saved) => { if (saved === "light" || saved === "dark" || saved === "system") setModeState(saved); }).catch(() => undefined); }, []);
  useEffect(() => { AsyncStorage.getItem(ACCENT_STORAGE_KEY).then((saved) => { const normalized = saved ? normalizeAccent(saved) : null; if (normalized) setAccentState(normalized); }).catch(() => undefined); }, []);
  const isDark = mode === "dark" || (mode === "system" && system === "dark");
  const setMode = (next: ThemeMode) => { setModeState(next); void AsyncStorage.setItem(STORAGE_KEY, next); };
  const setAccent = (next: string) => { const normalized = normalizeAccent(next); if (!normalized) return; setAccentState(normalized); void AsyncStorage.setItem(ACCENT_STORAGE_KEY, normalized); };
  const value = useMemo(() => ({ mode, isDark, colors: buildThemeColors(isDark, accent), accent, setMode, setAccent, toggleTheme: () => setMode(isDark ? "light" : "dark") }), [accent, isDark, mode]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme phải được dùng bên trong ThemeProvider");
  return value;
}
