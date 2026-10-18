/**
 * Zynon mobile — light social canvas + crimson accent.
 * Matches web light tokens; crimson is action-only, never a wash.
 */
export const colors = {
  bg: "#F5F6F9",
  surface: "#FFFFFF",
  elevated: "#FFFFFF",
  soft: "#EBEDF3",
  hover: "#EEF0F5",
  text: "#171923",
  muted: "#5C657A",
  border: "#D8DCE6",
  accent: "#EF233C",
  accentHover: "#D90429",
  accentSoft: "#FCE8EB",
  danger: "#EF233C",
  success: "#16A34A",
  warning: "#D97706",
  white: "#FFFFFF",
  black: "#0B0C10",
  /** Immersive media (Reels / Stories) */
  media: "#0B0C10",
  overlay: "rgba(11, 12, 16, 0.48)",
} as const;

/** Dark companion — Reels overlays, story viewer only */
export const colorsDark = {
  bg: "#171923",
  surface: "#2B2D42",
  elevated: "#41445B",
  soft: "#232536",
  hover: "#34384B",
  text: "#EDF2F4",
  muted: "#8D99AE",
  border: "#34384B",
  accent: "#EF233C",
  accentHover: "#FF6B81",
  accentSoft: "#3A1F28",
  danger: "#EF233C",
  success: "#22C55E",
  warning: "#F59E0B",
  white: "#FFFFFF",
  black: "#0B0C10",
  media: "#0B0C10",
  overlay: "rgba(0,0,0,0.55)",
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 10,
  md: 14,
  lg: 20,
  pill: 999,
} as const;

export const type = {
  display: { fontSize: 28, fontWeight: "700" as const, letterSpacing: -0.6 },
  title: { fontSize: 22, fontWeight: "700" as const, letterSpacing: -0.4 },
  headline: { fontSize: 17, fontWeight: "600" as const, letterSpacing: -0.2 },
  body: { fontSize: 15, fontWeight: "400" as const, lineHeight: 22 },
  callout: { fontSize: 14, fontWeight: "500" as const, lineHeight: 20 },
  caption: { fontSize: 12, fontWeight: "400" as const, lineHeight: 16 },
  overline: {
    fontSize: 11,
    fontWeight: "600" as const,
    letterSpacing: 0.5,
    textTransform: "uppercase" as const,
  },
};

export const hit = 44;
