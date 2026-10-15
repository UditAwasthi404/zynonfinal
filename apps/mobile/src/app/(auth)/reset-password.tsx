import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Link, router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError } from "@/lib/api";
import { colors, space } from "@/lib/theme";
import { Button, Field, Title } from "@/components/ui";

export default function ResetPasswordScreen() {
  const params = useLocalSearchParams<{ token?: string }>();
  const token =
    typeof params.token === "string"
      ? params.token
      : Array.isArray(params.token)
        ? params.token[0]
        : "";

  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    setError(null);
    if (newPassword !== confirm) {
      setError("Passwords do not match");
      return;
    }
    if (!token) {
      setError("This reset link is missing or invalid.");
      return;
    }

    setBusy(true);
    try {
      await api.resetPassword({ token, newPassword });
      router.replace("/(auth)/login");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not reset password",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={styles.wrap}
      >
        <View style={styles.brand}>
          <Title>Reset password</Title>
          <Text style={styles.sub}>
            Choose a new password at least 8 characters long.
          </Text>
        </View>

        <View style={styles.card}>
          {!token ? (
            <Text style={styles.error}>
              Open the link from your email, or request a new reset.
            </Text>
          ) : (
            <>
              <Field
                value={newPassword}
                onChangeText={setNewPassword}
                placeholder="New password"
                secureTextEntry
              />
              <Field
                value={confirm}
                onChangeText={setConfirm}
                placeholder="Confirm new password"
                secureTextEntry
              />
            </>
          )}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label="Update password"
            onPress={() => void onSubmit()}
            loading={busy}
            disabled={!token || newPassword.length < 8 || confirm.length < 8}
          />
        </View>

        <Text style={styles.footerText}>
          <Link href="/(auth)/forgot-password" style={styles.link}>
            Request a new link
          </Link>
          {"  ·  "}
          <Link href="/(auth)/login" style={styles.link}>
            Log in
          </Link>
        </Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  wrap: { flex: 1, padding: space.xl, justifyContent: "center" },
  brand: { marginBottom: 28 },
  sub: { marginTop: 8, color: colors.muted, fontSize: 14, lineHeight: 20 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    padding: space.xl,
    gap: 12,
  },
  error: { color: colors.danger, fontSize: 13 },
  footerText: {
    marginTop: 20,
    textAlign: "center",
    color: colors.muted,
    fontSize: 14,
  },
  link: { color: colors.accent, fontWeight: "600" },
});
