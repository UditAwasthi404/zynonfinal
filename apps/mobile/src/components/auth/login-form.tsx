import { useEffect, useState } from "react";
import { Pressable, Text, View, StyleSheet } from "react-native";
import { Link, router, useLocalSearchParams } from "expo-router";
import { ApiError, api } from "@/lib/api";
import { authNoticeStorage } from "@/lib/storage";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { InlineAlert } from "@/components/ui/inline-alert";
import { colors } from "@/lib/theme";

function safeNextPath(raw: string | string[] | undefined): string {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

export function LoginForm() {
  const { setSession } = useAuth();
  const params = useLocalSearchParams<{ next?: string }>();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [preAuthToken, setPreAuthToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    void authNoticeStorage.take().then((stored) => {
      if (stored) setNotice(stored);
    });
  }, []);

  function goAfterLogin() {
    const next = safeNextPath(params.next);
    if (next === "/") router.replace("/");
    else router.replace(next as "/");
  }

  async function onSubmit() {
    setPending(true);
    setError(null);
    try {
      if (preAuthToken) {
        const auth = await api.verifyTwoFactorLogin({ preAuthToken, code });
        await setSession(auth);
        goAfterLogin();
        return;
      }

      const result = await api.login({ identifier, password });
      if ("requiresTwoFactor" in result) {
        setPreAuthToken(result.preAuthToken);
        return;
      }

      await setSession(result);
      goAfterLogin();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not log in");
    } finally {
      setPending(false);
    }
  }

  return (
    <View style={styles.form}>
      {!preAuthToken ? (
        <>
          <Field label="Username or email">
            <Input
              autoCapitalize="none"
              autoCorrect={false}
              autoComplete="username"
              value={identifier}
              onChangeText={setIdentifier}
            />
          </Field>
          <Field label="Password">
            <Input
              secureTextEntry
              autoComplete="password"
              value={password}
              onChangeText={setPassword}
            />
          </Field>
          <Pressable onPress={() => router.push("/forgot-password")} style={styles.forgot}>
            <Text style={styles.link}>Forgot password?</Text>
          </Pressable>
        </>
      ) : (
        <>
          <Text style={styles.helper}>
            Enter the 6-digit code from your authenticator app, or a backup code.
          </Text>
          <Field label="Authentication code">
            <Input
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="one-time-code"
              value={code}
              onChangeText={setCode}
              placeholder="123456 or ABCD-EFGH"
            />
          </Field>
          <Pressable
            onPress={() => {
              setPreAuthToken(null);
              setCode("");
              setError(null);
            }}
          >
            <Text style={styles.link}>Back to password</Text>
          </Pressable>
        </>
      )}

      {notice ? (
        <InlineAlert tone="info" onDismiss={() => setNotice(null)}>
          {notice}
        </InlineAlert>
      ) : null}
      {error ? (
        <InlineAlert
          tone="error"
          title="Couldn’t sign in"
          onDismiss={() => setError(null)}
        >
          {error}
        </InlineAlert>
      ) : null}

      <Button
        pending={pending}
        onPress={() => void onSubmit()}
        disabled={
          pending ||
          (!preAuthToken && (!identifier.trim() || password.length < 8)) ||
          (Boolean(preAuthToken) && !code.trim())
        }
      >
        {pending
          ? "Please wait…"
          : preAuthToken
            ? "Verify and log in"
            : "Log in"}
      </Button>

      <Text style={styles.footer}>
        Don’t have an account?{" "}
        <Link href="/signup" style={styles.footerLink}>
          Sign up
        </Link>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 20 },
  forgot: { alignSelf: "flex-end", marginTop: -8 },
  link: {
    fontSize: 14,
    fontWeight: "600",
    color: colors.text,
    textDecorationLine: "underline",
  },
  helper: { fontSize: 14, lineHeight: 20, color: colors.muted },
  footer: {
    textAlign: "center",
    fontSize: 14,
    color: colors.muted,
  },
  footerLink: {
    fontWeight: "600",
    color: colors.text,
    textDecorationLine: "underline",
  },
});
