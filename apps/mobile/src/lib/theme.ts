export const colors = {
  bg: "#171923",
  surface: "#2B2D42",
  elevated: "#41445B",
  soft: "#232536",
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
} as const;

/** Light companion of the dark slate/crimson system (web parity). */
export const colorsLight = {
  bg: "#F5F6F9",
  surface: "#FFFFFF",
  elevated: "#FFFFFF",
  soft: "#EBEDF3",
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
} as const;

export const space = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;
