import { useEffect, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Stack } from "expo-router";
import { api } from "@/lib/api";
import type { UserSettings } from "@/lib/types";
import { space } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";
import { Button, Loading } from "@/components/ui";
import { toast } from "@/lib/toast";

export default function AlgorithmScreen() {
  const styles = useStyles();
  const [settings, setSettings] = useState<UserSettings | null>(null);

  useEffect(() => {
    void api.getSettings().then(setSettings).catch(() => setSettings(null));
  }, []);

  if (!settings) return <Loading />;

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Your algorithm", headerShown: true }} />
      <Text style={styles.title}>How your feed is ranked</Text>
      <Text style={styles.body}>
        Current mode: {settings.feedMode ?? "FOLLOWING"}. Suggested mix is{" "}
        {settings.suggestedFeedEnabled ? "on" : "off"}. Use “See fewer” on any
        post to downrank that author or topic for 30 days.
      </Text>
      <Button
        label={
          settings.suggestedFeedEnabled
            ? "Turn off Suggested mix"
            : "Enable Suggested mix"
        }
        variant="secondary"
        onPress={() => {
          void api
            .updateSettings({
              suggestedFeedEnabled: !settings.suggestedFeedEnabled,
            })
            .then(setSettings)
            .catch(() => toast.error("Couldn’t update. Try again."));
        }}
      />
      <Button
        label="Reset to Following-only"
        onPress={() => {
          void api
            .updateSettings({
              feedMode: "FOLLOWING",
              suggestedFeedEnabled: false,
            })
            .then(setSettings)
            .catch(() => toast.error("Couldn’t update. Try again."));
        }}
      />
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.bg, padding: space.lg, gap: 14 },
    title: { color: colors.text, fontSize: 22, fontWeight: "800" },
    body: { color: colors.muted, lineHeight: 22 },
  }),
);
