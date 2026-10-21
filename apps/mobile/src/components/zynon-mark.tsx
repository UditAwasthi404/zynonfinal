import Svg, { Circle, Path } from "react-native-svg";
import { colors } from "@/lib/theme";

/** Glyph-widget brand mark — monochrome LED rings + dot-matrix Z (web parity). */
export function ZynonMark({
  size = 44,
  color = colors.accent,
}: {
  size?: number;
  color?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none">
      <Circle
        cx="32"
        cy="32"
        r="29.25"
        stroke={color}
        strokeWidth="1.25"
        opacity={0.22}
      />
      <Circle
        cx="32"
        cy="32"
        r="23.5"
        stroke={color}
        strokeWidth="1"
        opacity={0.38}
      />
      <Circle
        cx="32"
        cy="32"
        r="17.75"
        stroke={color}
        strokeWidth="0.9"
        opacity={0.55}
      />

      <Circle cx="32" cy="5.5" r="1.15" fill={color} />
      <Circle cx="58.5" cy="32" r="1.15" fill={color} />
      <Circle cx="32" cy="58.5" r="1.15" fill={color} />
      <Circle cx="5.5" cy="32" r="1.15" fill={color} />

      <Path
        d="M46.8 14.2 A22 22 0 0 1 52.6 22.4"
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity={0.85}
      />
      <Path
        d="M17.2 49.8 A22 22 0 0 1 11.4 41.6"
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity={0.85}
      />

      <Circle cx="22" cy="22" r="1.55" fill={color} />
      <Circle cx="26.5" cy="22" r="1.55" fill={color} />
      <Circle cx="31" cy="22" r="1.55" fill={color} />
      <Circle cx="35.5" cy="22" r="1.55" fill={color} />
      <Circle cx="40" cy="22" r="1.55" fill={color} />
      <Circle cx="37.75" cy="26.5" r="1.55" fill={color} />
      <Circle cx="34.5" cy="30.5" r="1.55" fill={color} />
      <Circle cx="31.25" cy="34.5" r="1.55" fill={color} />
      <Circle cx="28" cy="38.5" r="1.55" fill={color} />
      <Circle cx="22" cy="42" r="1.55" fill={color} />
      <Circle cx="26.5" cy="42" r="1.55" fill={color} />
      <Circle cx="31" cy="42" r="1.55" fill={color} />
      <Circle cx="35.5" cy="42" r="1.55" fill={color} />
      <Circle cx="40" cy="42" r="1.55" fill={color} />

      <Circle cx="20" cy="30" r="0.7" fill={color} opacity={0.45} />
      <Circle cx="44" cy="34" r="0.7" fill={color} opacity={0.45} />
      <Circle cx="26" cy="48" r="0.65" fill={color} opacity={0.35} />
      <Circle cx="40" cy="16" r="0.65" fill={color} opacity={0.35} />
    </Svg>
  );
}
