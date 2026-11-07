import { Text, View, StyleSheet } from "react-native";
import { Image } from "expo-image";
import { colors } from "@/lib/theme";

const SIZES = { sm: 36, md: 72, lg: 96, xl: 112 } as const;

export function Avatar({
  uri,
  name,
  size = "md",
  ring,
}: {
  uri?: string | null;
  name: string;
  size?: keyof typeof SIZES;
  ring?: boolean;
}) {
  const dim = SIZES[size];
  const initial = (name.trim()[0] || "?").toUpperCase();
  return (
    <View
      style={[
        styles.wrap,
        { width: dim, height: dim, borderRadius: dim / 2 },
        ring ? styles.ring : null,
      ]}
    >
      {uri ? (
        <Image
          source={{ uri }}
          style={{ width: dim, height: dim, borderRadius: dim / 2 }}
          contentFit="cover"
          transition={220}
        />
      ) : (
        <View style={[styles.fallback, { width: dim, height: dim, borderRadius: dim / 2 }]}>
          <Text style={[styles.initial, { fontSize: dim * 0.36 }]}>{initial}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { overflow: "hidden", backgroundColor: colors.surfaceSoft },
  ring: {
    padding: 2,
    borderWidth: 2,
    borderColor: colors.accent,
    backgroundColor: colors.bg,
  },
  fallback: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surfaceSoft,
  },
  initial: { fontWeight: "700", color: colors.muted },
});
