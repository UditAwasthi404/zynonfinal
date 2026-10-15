import { Alert, StyleSheet, Text, View } from "react-native";
import { router, Stack } from "expo-router";
import { colors, space } from "@/lib/theme";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui";
import { API_URL } from "@/lib/config";

export default function SettingsScreen() {
  const { user, logout } = useAuth();

  return (
    <View style={styles.screen}>
      <Stack.Screen options={{ title: "Settings" }} />
      <Text style={styles.section}>Account</Text>
      <Text style={styles.row}>Signed in as @{user?.username}</Text>
      <Text style={styles.row}>{user?.email}</Text>

      <Text style={[styles.section, { marginTop: 24 }]}>App</Text>
      <Text style={styles.meta}>API: {API_URL}</Text>
      <Text style={styles.meta}>
        More account & privacy controls are available on the web app.
      </Text>

      <View style={styles.actions}>
        <Button
          label="Messages"
          variant="secondary"
          onPress={() => router.push("/messages")}
        />
        <Button
          label="Log out"
          variant="danger"
          onPress={() => {
            Alert.alert("Log out?", undefined, [
              { text: "Cancel", style: "cancel" },
              {
                text: "Log out",
                style: "destructive",
                onPress: () => {
                  void logout().then(() => router.replace("/(auth)/login"));
                },
              },
            ]);
          }}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg, padding: space.xl },
  section: {
    fontSize: 13,
    fontWeight: "600",
    color: colors.muted,
    textTransform: "uppercase",
    letterSpacing: 0.4,
    marginBottom: 8,
  },
  row: { fontSize: 15, color: colors.text, marginBottom: 4 },
  meta: { fontSize: 13, color: colors.muted, marginBottom: 6, lineHeight: 18 },
  actions: { marginTop: 28, gap: 10 },
});
