/**
 * Zynon mobile — Carbon, Chalk & Crimson
 * Exact parity with apps/web/src/app/globals.css tokens.
 */

export type ThemeColors = {
  bg: string;
  bgElevated: string;
  surface: string;
  soft: string;
  surfaceHigh: string;
  text: string;
  muted: string;
  border: string;
  borderStrong: string;
  hover: string;
  accent: string;
  accentHover: string;
  accentPress: string;
  accentSoft: string;
  accentTint: string;
  accentInk: string;
  secondary: string;
  tertiary: string;
  like: string;
  likeSoft: string;
  danger: string;
  dangerSoft: string;
  success: string;
  warning: string;
  ring: string;
  ink: string;
  inkFg: string;
  white: string;
  black: string;
  media: string;
  overlay: string;
  /** Auth brand pane (always dark) */
  authBrand: string;
};

/** Web light `:root` / `html[data-theme="light"]` */
export const colorsLight: ThemeColors = {
  bg: "#f4f4f2",
  bgElevated: "#ffffff",
  surface: "#ffffff",
  soft: "#eaeae6",
  surfaceHigh: "#dcdcd6",
  text: "#0b0b0e",
  muted: "#68686e",
  border: "rgba(11, 11, 14, 0.09)",
  borderStrong: "rgba(11, 11, 14, 0.2)",
  hover: "rgba(11, 11, 14, 0.045)",
  accent: "#d71921",
  accentHover: "#b81219",
  accentPress: "#990d13",
  accentSoft: "rgba(215, 25, 33, 0.1)",
  accentTint: "rgba(215, 25, 33, 0.06)",
  accentInk: "#ffffff",
  secondary: "#1c1c1f",
  tertiary: "#68686e",
  like: "#d71921",
  likeSoft: "rgba(215, 25, 33, 0.12)",
  danger: "#d71921",
  dangerSoft: "rgba(215, 25, 33, 0.1)",
  success: "#15803d",
  warning: "#b45309",
  ring: "rgba(215, 25, 33, 0.32)",
  ink: "#0b0b0e",
  inkFg: "#ffffff",
  white: "#ffffff",
  black: "#0b0b0e",
  media: "#0c0e12",
  overlay: "rgba(0, 0, 0, 0.55)",
  authBrand: "#08080a",
};

/** Web `html[data-theme="dark"]` — app default (matches web boot + app.json) */
export const colorsDark: ThemeColors = {
  bg: "#070709",
  bgElevated: "#0e0e11",
  surface: "#121216",
  soft: "#1a1a20",
  surfaceHigh: "#24242c",
  text: "#f5f5f7",
  muted: "#8e8e98",
  border: "rgba(255, 255, 255, 0.09)",
  borderStrong: "rgba(255, 255, 255, 0.2)",
  hover: "rgba(255, 255, 255, 0.055)",
  accent: "#ff2831",
  accentHover: "#ff424a",
  accentPress: "#d71921",
  accentSoft: "rgba(215, 25, 33, 0.16)",
  accentTint: "rgba(215, 25, 33, 0.1)",
  accentInk: "#ffffff",
  secondary: "#e4e4e7",
  tertiary: "#8e8e98",
  like: "#ff2831",
  likeSoft: "rgba(255, 40, 49, 0.16)",
  danger: "#ff2831",
  dangerSoft: "rgba(255, 40, 49, 0.14)",
  success: "#4ade80",
  warning: "#facc15",
  ring: "rgba(255, 40, 49, 0.4)",
  ink: "#d71921",
  inkFg: "#ffffff",
  white: "#ffffff",
  black: "#0b0b0e",
  media: "#0c0e12",
  overlay: "rgba(0, 0, 0, 0.55)",
  authBrand: "#08080a",
};

/**
 * Live palette, swapped by ThemeProvider before its children render.
 * Only safe to read during render — module-level StyleSheets must use
 * `makeStyles` from the theme provider, or they freeze on the first palette.
 */
export const colors: ThemeColors = { ...colorsDark };

/** @deprecated alias — use colors / colorsDark */
export const colorsDarkLegacy = colorsDark;

export const grad = {
  /** --z-grad-primary (dark) */
  primary: ["#ff333b", "#d71921", "#9e0e14"] as const,
  primaryLight: ["#f0242c", "#d71921", "#a50f15"] as const,
  create: ["#ff333b", "#d71921", "#9e0e14"] as const,
  createLight: ["#f0242c", "#d71921", "#a50f15"] as const,
  /** --z-story-grad (unseen story ring) */
  story: ["#ffffff", "#ff2831", "#d71921", "#ffffff"] as const,
  storyLight: ["#0b0b0e", "#d71921", "#ff3b42", "#0b0b0e"] as const,
};

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  pad: 16,
} as const;

/** Exact web radii */
export const radius = {
  sm: 10,
  md: 16,
  card: 18,
  lg: 22,
  nav: 18,
  pill: 9999,
} as const;

export const fonts = {
  body: "SpaceGrotesk_400Regular",
  bodyMedium: "SpaceGrotesk_500Medium",
  bodySemi: "SpaceGrotesk_600SemiBold",
  bodyBold: "SpaceGrotesk_700Bold",
  display: "SpaceGrotesk_700Bold",
  displaySemi: "SpaceGrotesk_600SemiBold",
  mono: "SpaceMono_400Regular",
  monoBold: "SpaceMono_700Bold",
} as const;

export const type = {
  display: {
    fontFamily: fonts.display,
    fontSize: 28,
    fontWeight: "700" as const,
    letterSpacing: -1.1,
  },
  title: {
    fontFamily: fonts.bodyBold,
    fontSize: 22,
    fontWeight: "700" as const,
    letterSpacing: -0.4,
  },
  headline: {
    fontFamily: fonts.bodySemi,
    fontSize: 17,
    fontWeight: "600" as const,
    letterSpacing: -0.2,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 13,
    fontWeight: "400" as const,
    lineHeight: 19,
    letterSpacing: -0.13,
  },
  callout: {
    fontFamily: fonts.bodyMedium,
    fontSize: 14,
    fontWeight: "500" as const,
    lineHeight: 20,
  },
  caption: {
    fontFamily: fonts.body,
    fontSize: 12,
    fontWeight: "400" as const,
    lineHeight: 16,
  },
  overline: {
    fontFamily: fonts.monoBold,
    fontSize: 11,
    fontWeight: "700" as const,
    letterSpacing: 1.76,
    textTransform: "uppercase" as const,
  },
  logo: {
    fontFamily: fonts.monoBold,
    fontSize: 18,
    fontWeight: "700" as const,
    letterSpacing: 2.16,
    textTransform: "uppercase" as const,
  },
};

export const shadow = {
  soft: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.48,
    shadowRadius: 11,
    elevation: 4,
  },
  card: {
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.55,
    shadowRadius: 18,
    elevation: 8,
  },
  accent: {
    shadowColor: "#d71921",
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.45,
    shadowRadius: 12,
    elevation: 6,
  },
} as const;

export const hit = 44;

export const nav = {
  height: 58,
  inset: 12,
  bottom: 10,
  radius: radius.nav,
} as const;

/** Apply a resolved palette onto the shared `colors` object. */
export function applyColors(next: ThemeColors) {
  Object.assign(colors, next);
}
