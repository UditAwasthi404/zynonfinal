import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { Appearance, useColorScheme } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as SystemUI from "expo-system-ui";
import {
  DarkTheme,
  DefaultTheme,
  ThemeProvider as NavigationThemeProvider,
} from "expo-router";
import {
  applyColors,
  colorsDark,
  colorsLight,
  type ThemeColors,
} from "@/lib/theme";

export type ThemeMode = "dark" | "light" | "system";
export type ResolvedTheme = "dark" | "light";

const STORAGE_KEY = "zynon.theme";

type ThemeContextValue = {
  theme: ThemeMode;
  resolved: ResolvedTheme;
  colors: ThemeColors;
  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function resolve(mode: ThemeMode, system: ResolvedTheme): ResolvedTheme {
  return mode === "system" ? system : mode;
}

function paletteFor(resolved: ResolvedTheme) {
  return resolved === "light" ? colorsLight : colorsDark;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const system: ResolvedTheme = systemScheme === "light" ? "light" : "dark";
  const [theme, setThemeState] = useState<ThemeMode>("system");

  useEffect(() => {
    void AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (stored === "light" || stored === "dark" || stored === "system") {
          setThemeState(stored);
        }
      })
      .catch(() => undefined);
  }, []);

  const resolved = resolve(theme, system);
  const palette = paletteFor(resolved);

  // Children read the shared `colors` object during this same render pass,
  // so it has to be swapped before they render (an effect would lag a frame).
  applyColors(palette);

  useEffect(() => {
    Appearance.setColorScheme?.(theme === "system" ? "unspecified" : theme);
  }, [theme]);

  useEffect(() => {
    void SystemUI.setBackgroundColorAsync(palette.bg).catch(() => undefined);
  }, [palette]);

  const setTheme = useCallback((next: ThemeMode) => {
    setThemeState(next);
    void AsyncStorage.setItem(STORAGE_KEY, next).catch(() => undefined);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme(resolved === "dark" ? "light" : "dark");
  }, [resolved, setTheme]);

  const value = useMemo(
    () => ({ theme, resolved, colors: palette, setTheme, toggleTheme }),
    [theme, resolved, palette, setTheme, toggleTheme],
  );

  const navTheme = useMemo(() => {
    const base = resolved === "dark" ? DarkTheme : DefaultTheme;
    return {
      ...base,
      dark: resolved === "dark",
      colors: {
        ...base.colors,
        primary: palette.accent,
        background: palette.bg,
        card: palette.bg,
        text: palette.text,
        border: palette.border,
        notification: palette.like,
      },
    };
  }, [resolved, palette]);

  return (
    <ThemeContext.Provider value={value}>
      <NavigationThemeProvider value={navTheme}>{children}</NavigationThemeProvider>
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within ThemeProvider");
  return ctx;
}

/**
 * Theme-aware stylesheet factory. Call at module scope, then call the
 * returned hook inside the component: styles rebuild once per palette.
 */
export function makeStyles<T>(
  factory: (colors: ThemeColors, resolved: ResolvedTheme) => T,
) {
  const cache = new Map<ResolvedTheme, T>();
  return function useStyles(): T {
    const { resolved, colors } = useTheme();
    let styles = cache.get(resolved);
    if (!styles) {
      styles = factory(colors, resolved);
      cache.set(resolved, styles);
    }
    return styles;
  };
}
