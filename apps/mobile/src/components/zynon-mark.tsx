import { Image } from "expo-image";

/** Zynon brand mark — rounded logo tile from `apps/zynon-logo` (web parity). */
export function ZynonMark({ size = 44 }: { size?: number }) {
  return (
    <Image
      source={require("../../assets/zynon-mark.png")}
      style={{ width: size, height: size }}
      contentFit="contain"
      accessibilityIgnoresInvertColors
    />
  );
}
