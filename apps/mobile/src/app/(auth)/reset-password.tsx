import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Link, router, useLocalSearchParams } from "expo-router";
import { LinearGradient } from "expo-linear-gradient";
import { SafeAreaView } from "react-native-safe-area-context";
import { api, ApiError } from "@/lib/api";
import { fonts, space, type } from "@/lib/theme";
import { makeStyles, useTheme } from "@/providers/theme-provider";
import { Button, Field, Kicker } from "@/components/ui";
import { ZynonMark } from "@/components/zynon-mark";

export default function ResetPasswordScreen() {
  const styles = useStyles();
  const { colors } = useTheme();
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

            <Kicker>Security</Kicker>
            <Text style={styles.title}>
              NEW{"\n"}
              <Text style={styles.titleAccent}>PASSWORD</Text>
            </Text>
            <Text style={styles.lede}>
              Choose a new password at least 8 characters long.
            </Text>

            <View style={styles.form}>
              {!token ? (
                <Text style={styles.error}>
                  Open the link from your email, or request a new reset.
                </Text>
              ) : (
                <>
                  <Field
                    label="New password"
                    value={newPassword}
                    onChangeText={setNewPassword}
                    placeholder="••••••••"
                    secureTextEntry
                  />
                  <Field
                    label="Confirm password"
                    value={confirm}
                    onChangeText={setConfirm}
                    placeholder="••••••••"
                    secureTextEntry
                  />
                </>
              )}
              {error ? <Text style={styles.error}>{error}</Text> : null}
              <Button
                label="Update password"
                onPress={() => void onSubmit()}
                loading={busy}
                size="lg"
                disabled={!token || newPassword.length < 8 || confirm.length < 8}
              />
            </View>

            <View style={styles.meta}>
              <Link href="/(auth)/forgot-password" style={styles.metaLink}>
                Request a new link
              </Link>
              <Link href="/(auth)/login" style={styles.metaLink}>
                Log in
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
    error: { color: colors.danger, fontFamily: fonts.body, fontSize: 13 },
    meta: {
      marginTop: 40,
      paddingTop: 24,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      flexDirection: "row",
      justifyContent: "space-between",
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
