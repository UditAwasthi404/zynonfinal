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
import type { AuthResponse } from "@/lib/types";
import { colors, space } from "@/lib/theme";
import { useAuth } from "@/providers/auth-provider";
import { Button, Field, Title } from "@/components/ui";

export default function LoginScreen() {
  const { setSession } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [preAuth, setPreAuth] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit() {
    setBusy(true);
    setError(null);
    try {
      if (preAuth) {
        const res = await api.verifyTwoFactorLogin({
          preAuthToken: preAuth,
          code: code.trim(),
        });
        await setSession(res);
        router.replace("/(tabs)");
        return;
      }
      const res = await api.login({
        identifier: identifier.trim(),
        password,
      });
      if ("requiresTwoFactor" in res && res.requiresTwoFactor) {
        setPreAuth(res.preAuthToken);
        return;
      }
      await setSession(res as AuthResponse);
      router.replace("/(tabs)");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Login failed");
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
          <View style={styles.logo}>
            <Text style={styles.logoText}>Z</Text>
          </View>
          <Title>Zynon</Title>
          <Text style={styles.sub}>Log in to continue</Text>
        </View>

        <View style={styles.card}>
          {preAuth ? (
            <Field
              value={code}
              onChangeText={setCode}
              placeholder="2FA code"
              keyboardType="number-pad"
              autoFocus
            />
          ) : (
            <>
              <Field
                value={identifier}
                onChangeText={setIdentifier}
                placeholder="Email or username"
                autoCapitalize="none"
                autoCorrect={false}
              />
              <Field
                value={password}
                onChangeText={setPassword}
                placeholder="Password"
                secureTextEntry
              />
              <Link href="/(auth)/forgot-password" style={styles.forgot}>
                Forgot password?
              </Link>
            </>
          )}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <Button
            label={preAuth ? "Verify" : "Log in"}
            onPress={() => void onSubmit()}
            loading={busy}
            disabled={
              preAuth
                ? code.trim().length < 4
                : !identifier.trim() || !password
            }
          />
        </View>

        <Text style={styles.footerText}>
          No account?{" "}
          <Link href="/(auth)/signup" style={styles.link}>
            Sign up
          </Link>
        </Text>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  wrap: { flex: 1, padding: space.xl, justifyContent: "center" },
  brand: { alignItems: "center", marginBottom: 32 },
  logo: {
    width: 64,
    height: 64,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 14,
  },
  logoText: { color: "#fff", fontSize: 26, fontWeight: "800", letterSpacing: -0.5 },
  sub: { marginTop: 8, color: colors.muted, fontSize: 15 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: space.xl,
    gap: 12,
  },
  error: { color: colors.danger, fontSize: 13 },
  forgot: {
    alignSelf: "flex-end",
    color: colors.accent,
    fontWeight: "600",
    fontSize: 13,
  },
  footerText: {
    marginTop: 24,
    textAlign: "center",
    color: colors.muted,
    fontSize: 14,
  },
  link: { color: colors.accent, fontWeight: "700" },
});
