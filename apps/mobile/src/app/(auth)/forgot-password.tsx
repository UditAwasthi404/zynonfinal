import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Link, router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError } from "@/lib/api";
import { colors, space } from "@/lib/theme";
import { Button, Field, Title } from "@/components/ui";

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    setBusy(true);
    setError(null);
    setMessage(null);
    setDevResetUrl(null);
    try {
      const res = await api.forgotPassword(email.trim());
      setMessage(res.message);
      if (res.devResetUrl) {
        setDevResetUrl(res.devResetUrl);
        const token = new URL(res.devResetUrl).searchParams.get("token");
        if (token) {
          router.push({
            pathname: "/(auth)/reset-password",
            params: { token },
          });
        }
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not send reset email",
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
          <Title>Forgot password</Title>
          <Text style={styles.sub}>
            Enter your account email and we&apos;ll send a reset link.
          </Text>
        </View>

        <View style={styles.card}>
          <Field
            value={email}
            onChangeText={setEmail}
            placeholder="Email"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
          />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {message && !devResetUrl ? (
            <Text style={styles.notice}>{message}</Text>
          ) : null}
          <Button
            label="Send reset link"
            onPress={() => void onSubmit()}
            loading={busy}
            disabled={!email.trim()}
          />
        </View>

        <Text style={styles.footerText}>
          <Link href="/(auth)/login" style={styles.link}>
            Back to log in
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
  notice: { color: colors.accent, fontSize: 13 },
  footerText: {
    marginTop: 20,
    textAlign: "center",
    color: colors.muted,
    fontSize: 14,
  },
  link: { color: colors.accent, fontWeight: "600" },
});
