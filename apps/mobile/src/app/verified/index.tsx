import { useState } from "react";
import { Alert, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { colors, space } from "@/lib/theme";
import { Button } from "@/components/ui";

export default function VerifiedScreen() {
  const { user, refreshUser } = useAuth();
  const [busy, setBusy] = useState(false);
  const verified = Boolean(user?.verifiedAt);

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Verified", headerShown: true }} />
      <Text style={styles.title}>
        {verified ? "You’re verified" : "Request verification"}
      </Text>
      <Text style={styles.body}>
        Opt-in badge review for notable accounts. Submitting queues a request —
        grants are manual for now.
      </Text>
      {!verified ? (
        <Button
          label={busy ? "Submitting…" : "Request verification"}
          loading={busy}
          onPress={() => {
            setBusy(true);
            void api
              .requestVerification()
              .then(async () => {
                Alert.alert("Submitted", "We’ll review your request.");
                await refreshUser();
              })
              .catch(() => Alert.alert("Could not submit"))
              .finally(() => setBusy(false));
          }}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: space.lg, gap: 14 },
  title: { color: colors.text, fontSize: 22, fontWeight: "800" },
  body: { color: colors.muted, lineHeight: 22 },
});
