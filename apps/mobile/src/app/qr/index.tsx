import { useEffect, useState } from "react";
import { Share, StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { space } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";
import { Button, Loading } from "@/components/ui";

export default function QrScreen() {
  const styles = useStyles();
  const { user } = useAuth();
  const [payload, setPayload] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.username) return;
    void api
      .profileQr(user.username)
      .then((r) => setPayload(r.qrPayload))
      .catch(() => setPayload(`zynon://user/${user.username}`))
      .finally(() => setLoading(false));
  }, [user?.username]);

  if (loading) return <Loading />;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "QR code", headerShown: true }} />
      <View style={styles.card}>
        <Text style={styles.handle}>@{user?.username}</Text>
        <Text style={styles.code}>{payload}</Text>
        <Text style={styles.hint}>
          Share this link or encode it as a QR in any generator. Native QR
          scanner lands with the camera pack.
        </Text>
      </View>
      <Button
        label="Share profile link"
        onPress={() => {
          if (!payload) return;
          void Share.share({ message: payload });
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.bg,
      padding: space.lg,
      gap: 16,
    },
    card: {
      backgroundColor: colors.surface,
      padding: space.lg,
      borderRadius: 12,
      gap: 8,
    },
    handle: { color: colors.text, fontSize: 22, fontWeight: "800" },
    code: { color: colors.accent, fontFamily: "monospace" },
    hint: { color: colors.muted, lineHeight: 20 },
  }),
);
