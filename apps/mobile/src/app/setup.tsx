import { useEffect, useState } from "react";
import { ActivityIndicator, Text, View, StyleSheet } from "react-native";
import { Redirect, router } from "expo-router";
import { api } from "@/lib/api";
import { takeInviteRef } from "@/lib/invite";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { colors } from "@/lib/theme";

/** Post-signup setup — records invite ref exactly like web `/setup`. */
export default function SetupScreen() {
  const { user, loading } = useAuth();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const ref = await takeInviteRef();
        if (
          ref &&
          ref.toLowerCase() !== user.username.toLowerCase()
        ) {
          await api.setInvitedBy(ref).catch(() => undefined);
        }
      } finally {
        if (!cancelled) setReady(true);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, loading]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.accent} />
      </View>
    );
  }

  if (!user) return <Redirect href="/login?next=/setup" />;

  return (
    <View style={styles.wrap}>
      <Text style={styles.eyebrow}>You’re in</Text>
      <Text style={styles.title}>
        Welcome,{"\n"}
        <Text style={styles.muted}>@{user.username}</Text>
      </Text>
      <Text style={styles.lede}>
        Auth matches the web app. Feed and the rest of mobile come next.
      </Text>
      <Button
        pending={!ready}
        disabled={!ready}
        onPress={() => router.replace("/(tabs)")}
      >
        Continue
      </Button>
    </View>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bg,
  },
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
