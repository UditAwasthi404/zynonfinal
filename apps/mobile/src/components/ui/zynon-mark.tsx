import { View, StyleSheet } from "react-native";
import { colors } from "@/lib/theme";

/** Simple mark placeholder matching web brand tile proportions. */
export function ZynonMark({ size = 44, light = false }: { size?: number; light?: boolean }) {
  return (
    <View
      style={[
        styles.mark,
        {
          width: size,
          height: size,
          borderRadius: size * 0.22,
          backgroundColor: light ? "rgba(255,255,255,0.08)" : colors.accent,
          borderColor: light ? "rgba(255,255,255,0.15)" : "transparent",
        },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  mark: {
    borderWidth: 1,
  },
});
