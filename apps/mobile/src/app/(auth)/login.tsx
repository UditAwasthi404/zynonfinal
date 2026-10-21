import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Link, router } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError } from "@/lib/api";
import type { AuthResponse } from "@/lib/types";
import { fonts, space, type } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { useAuth } from "@/providers/auth-provider";
import { Button, Field, Kicker } from "@/components/ui";
import { ZynonMark } from "@/components/zynon-mark";

export default function LoginScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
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
    <View style={styles.root}>
      <LinearGradient
        colors={[
          "rgba(215, 25, 33, 0.18)",
          "transparent",
          "rgba(255, 40, 49, 0.08)",
        ]}
        locations={[0, 0.45, 1]}
        style={StyleSheet.absoluteFill}
      />
      <SafeAreaView style={styles.safe}>
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={{ flex: 1 }}
        >
          <ScrollView
            contentContainerStyle={styles.wrap}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.kickerRow}>
              <Text style={styles.kickerLabel}>Modern Networking</Text>
              <View style={styles.kickerRule} />
            </View>

            <View style={styles.markWrap}>
              <ZynonMark size={52} color={colors.accent} />
            </View>

            <Kicker>{preAuth ? "Security" : "Welcome back"}</Kicker>
            <Text style={styles.title}>
              {preAuth ? "VERIFY" : "SIGN IN"}
              {"\n"}
              <Text style={styles.titleAccent}>
                {preAuth ? "YOURSELF" : "TO ZYNON"}
              </Text>
            </Text>
            <Text style={styles.lede}>
              {preAuth
                ? "Enter the code from your authenticator app."
                : "Feed, messages, and people — one carbon canvas."}
            </Text>

            <View style={styles.form}>
              {preAuth ? (
                <Field
                  label="2FA code"
                  value={code}
                  onChangeText={setCode}
                  placeholder="000000"
                  keyboardType="number-pad"
                  autoFocus
                />
              ) : (
                <>
                  <Field
                    label="Email or username"
                    value={identifier}
                    onChangeText={setIdentifier}
                    placeholder="you@zynon.app"
                    autoCapitalize="none"
                    autoCorrect={false}
                  />
                  <Field
                    label="Password"
                    value={password}
                    onChangeText={setPassword}
                    placeholder="••••••••"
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
                size="lg"
                disabled={
                  preAuth
                    ? code.trim().length < 4
                    : !identifier.trim() || !password
                }
              />
            </View>

            <View style={styles.meta}>
              <Text style={styles.metaText}>No account?</Text>
              <Link href="/(auth)/signup" style={styles.metaLink}>
                Sign up
              </Link>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </View>
  );
}

const useStyles = makeStyles((colors) =>
  StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.bg },
    safe: { flex: 1 },
    wrap: {
      flexGrow: 1,
      paddingHorizontal: space.xl,
      paddingTop: 28,
      paddingBottom: 40,
      justifyContent: "center",
    },
    kickerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 16,
      marginBottom: 28,
    },
    kickerLabel: {
      ...type.overline,
      color: colors.text,
    },
    kickerRule: {
      flex: 1,
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.borderStrong,
    },
    markWrap: {
      width: 72,
      height: 72,
      borderRadius: 18,
      borderWidth: 1,
      borderColor: colors.borderStrong,
      backgroundColor: colors.surface,
      alignItems: "center",
      justifyContent: "center",
      marginBottom: 28,
    },
    title: {
      marginTop: 10,
      fontFamily: fonts.display,
      fontSize: 36,
      fontWeight: "700",
      lineHeight: 38,
      letterSpacing: -1.4,
      textTransform: "uppercase",
      color: colors.text,
    },
    titleAccent: { color: colors.accent },
    lede: {
      marginTop: 14,
      maxWidth: 320,
      fontFamily: fonts.body,
      fontSize: 14,
      lineHeight: 22,
      color: colors.muted,
    },
    form: { marginTop: 28, gap: 14 },
    error: {
      color: colors.danger,
      fontFamily: fonts.body,
      fontSize: 13,
    },
    forgot: {
      alignSelf: "flex-end",
      color: colors.accent,
      fontFamily: fonts.bodySemi,
      fontWeight: "600",
      fontSize: 13,
    },
    meta: {
      marginTop: 40,
      paddingTop: 24,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
    },
    metaText: {
      fontFamily: fonts.monoBold,
      fontSize: 11,
      letterSpacing: 0.66,
      textTransform: "uppercase",
      color: colors.text,
    },
    metaLink: {
      fontFamily: fonts.monoBold,
      fontSize: 11,
      letterSpacing: 0.66,
      textTransform: "uppercase",
      color: colors.accent,
    },
  }),
);
