import { StyleSheet, Text, View } from "react-native";
import { Stack, router } from "expo-router";
import { space } from "@/lib/theme";
import { makeStyles } from "@/providers/theme-provider";
import { Button } from "@/components/ui";

export default function EditorShellScreen() {
  const styles = useStyles();
  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Creator editor", headerShown: true }} />
      <Text style={styles.title}>Timeline editor</Text>
      <Text style={styles.body}>
        Green screen, cutouts, multi-clip timelines, and export presets ship
        here. For now, use Create → Reel for filters, trim, music, and
        templates.
      </Text>
      <Button label="Open Create" onPress={() => router.push("/create")} />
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
