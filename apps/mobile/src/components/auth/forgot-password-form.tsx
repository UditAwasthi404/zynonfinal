import { useState } from "react";
import { Linking, Pressable, Text, View, StyleSheet } from "react-native";
import { router } from "expo-router";
import { ApiError, api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { colors } from "@/lib/theme";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit() {
    setPending(true);
    setError(null);
    setMessage(null);
    setDevResetUrl(null);
    try {
      const res = await api.forgotPassword(email.trim());
      setMessage(res.message);
      if (res.devResetUrl) setDevResetUrl(res.devResetUrl);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not send reset email",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <View style={styles.form}>
      <Field label="Email">
        <Input
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
      </Field>
      {error ? <Text style={styles.error}>{error}</Text> : null}
      {message ? <Text style={styles.message}>{message}</Text> : null}
      {devResetUrl ? (
        <Text style={styles.dev}>
          Dev link (email not configured):{" "}
          <Text
            style={styles.devLink}
            onPress={() => {
              const match = /[?&]token=([^&]+)/.exec(devResetUrl);
              if (match?.[1]) {
                router.push({
                  pathname: "/reset-password",
                  params: { token: decodeURIComponent(match[1]) },
                });
              } else {
                void Linking.openURL(devResetUrl);
              }
            }}
          >
            Reset password
          </Text>
        </Text>
      ) : null}
      <Button
        pending={pending}
        onPress={() => void onSubmit()}
        disabled={pending || !email.trim()}
      >
        {pending ? "Sending…" : "Send reset link"}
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
  message: { fontSize: 14, color: colors.accentText },
  dev: { fontSize: 14, color: colors.muted },
  devLink: {
    fontWeight: "700",
    color: colors.accentText,
  },
  back: {
    textAlign: "center",
    fontSize: 14,
    fontWeight: "700",
    color: colors.accentText,
  },
});
