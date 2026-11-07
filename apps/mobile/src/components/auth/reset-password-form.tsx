import { useState } from "react";
import { Pressable, Text, View, StyleSheet } from "react-native";
import { router } from "expo-router";
import { ApiError, api } from "@/lib/api";
import { authNoticeStorage } from "@/lib/storage";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { colors } from "@/lib/theme";

export function ResetPasswordForm({ token }: { token: string }) {
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit() {
    setError(null);
    if (newPassword !== confirm) {
      setError("Passwords do not match");
      return;
    }
    setPending(true);
    try {
      await api.resetPassword({ token, newPassword });
      await authNoticeStorage.set("Password updated. You can log in now.");
      router.replace("/login");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not reset password",
      );
    } finally {
      setPending(false);
    }
  }

  if (!token) {
    return (
      <View style={styles.form}>
        <Text style={styles.error}>This reset link is missing or invalid.</Text>
        <Pressable onPress={() => router.push("/forgot-password")}>
          <Text style={styles.back}>Request a new link</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.form}>
      <Field label="New password">
        <Input
          secureTextEntry
          autoComplete="new-password"
          value={newPassword}
          onChangeText={setNewPassword}
        />
      </Field>
      <Field label="Confirm new password">
        <Input
          secureTextEntry
          autoComplete="new-password"
          value={confirm}
          onChangeText={setConfirm}
        />
      </Field>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      <Button
        pending={pending}
        onPress={() => void onSubmit()}
        disabled={pending || newPassword.length < 8 || confirm.length < 8}
      >
        {pending ? "Updating…" : "Update password"}
      </Button>
      <Pressable onPress={() => router.push("/login")}>
        <Text style={styles.back}>Back to log in</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 16 },
  error: { fontSize: 14, color: colors.danger },
  back: {
    textAlign: "center",
    fontSize: 14,
    fontWeight: "700",
    color: colors.accentText,
  },
});
