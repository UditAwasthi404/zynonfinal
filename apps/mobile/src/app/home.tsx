import { Text, View, StyleSheet } from "react-native";
import { Redirect, router } from "expo-router";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { colors } from "@/lib/theme";

export default function HomeScreen() {
  const { user, loading, logout } = useAuth();

  if (!loading && !user) return <Redirect href="/login" />;

  return (
    <View style={styles.wrap}>
      <Text style={styles.eyebrow}>Signed in</Text>
      <Text style={styles.title}>
        Hello,{"\n"}
        <Text style={styles.muted}>@{user?.username ?? "…"}</Text>
      </Text>
      <Text style={styles.lede}>
        Mobile auth is live with the same login, signup, 2FA, and password reset
        flows as web.
      </Text>
      <Button
        onPress={() => {
          void logout().then(() => router.replace("/login"));
        }}
      >
        Log out
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: colors.bg,
    padding: 24,
    justifyContent: "center",
    gap: 16,
    maxWidth: 420,
    width: "100%",
    alignSelf: "center",
  },
  eyebrow: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.accentText,
  },
  title: {
    fontSize: 34,
    fontWeight: "700",
    lineHeight: 38,
    color: colors.text,
  },
  muted: { color: colors.muted },
  lede: {
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
    marginBottom: 8,
  },
});
