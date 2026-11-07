import { StyleSheet, Text, View } from "react-native";
import { Redirect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useAuth } from "@/providers/auth-provider";
import { colors } from "@/lib/theme";

export default function HomeTab() {
  const insets = useSafeAreaInsets();
  const { user, loading } = useAuth();

  if (!loading && !user) return <Redirect href="/login" />;

  return (
    <View style={[styles.wrap, { paddingTop: insets.top + 24 }]}>
      <Text style={styles.eyebrow}>Feed</Text>
      <Text style={styles.title}>
        Welcome back,{"\n"}
        <Text style={styles.muted}>@{user?.username ?? "…"}</Text>
      </Text>
      <Text style={styles.lede}>
        Your profile is live — open the Profile tab to edit, follow people, and
        browse posts, reels, tagged, and saved.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: colors.bg,
    paddingHorizontal: 24,
    gap: 12,
  },
  eyebrow: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.accentText,
  },
  title: {
    fontSize: 32,
    fontWeight: "700",
    lineHeight: 36,
    color: colors.text,
  },
  muted: { color: colors.muted },
  lede: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
    maxWidth: 360,
  },
});
