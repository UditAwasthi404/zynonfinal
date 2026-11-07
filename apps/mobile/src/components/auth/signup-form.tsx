import { useEffect, useRef, useState } from "react";
import { Text, View, StyleSheet } from "react-native";
import { Link, router, useLocalSearchParams } from "expo-router";
import { BloomFilter } from "@zynon/shared";
import { ApiError, api } from "@/lib/api";
import { captureInviteRef } from "@/lib/invite";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { InlineAlert } from "@/components/ui/inline-alert";
import { colors } from "@/lib/theme";

type UsernameStatus =
  | "idle"
  | "checking"
  | "available"
  | "taken"
  | "reserved"
  | "invalid";

type EmailStatus = "idle" | "checking" | "available" | "taken" | "invalid";

const USERNAME_RE = /^[a-zA-Z0-9._]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function SignupForm() {
  const { setSession } = useAuth();
  const params = useLocalSearchParams<{ ref?: string }>();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>("idle");
  const [emailStatus, setEmailStatus] = useState<EmailStatus>("idle");
  const usernameBloomRef = useRef<BloomFilter | null>(null);
  const emailBloomRef = useRef<BloomFilter | null>(null);
  const usernameCheckGen = useRef(0);
  const emailCheckGen = useRef(0);

  useEffect(() => {
    const ref = Array.isArray(params.ref) ? params.ref[0] : params.ref;
    if (ref) void captureInviteRef(`?ref=${encodeURIComponent(ref)}`);
  }, [params.ref]);

  useEffect(() => {
    let alive = true;
    void Promise.all([
      api.usernameBloom().then((snap) => {
        if (!alive) return;
        usernameBloomRef.current = BloomFilter.fromSnapshot(snap);
      }),
      api.emailBloom().then((snap) => {
        if (!alive) return;
        emailBloomRef.current = BloomFilter.fromSnapshot(snap);
      }),
    ]).catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const value = username.trim().toLowerCase();
    if (!value) {
      setUsernameStatus("idle");
      return;
    }
    if (value.length < 3 || value.length > 30 || !USERNAME_RE.test(value)) {
      setUsernameStatus("invalid");
      return;
    }

    const bloom = usernameBloomRef.current;
    if (bloom && !bloom.mightContain(value)) {
      setUsernameStatus("available");
      return;
    }

    setUsernameStatus("checking");
    const gen = ++usernameCheckGen.current;
    const timer = setTimeout(() => {
      void api
        .usernameAvailable(value)
        .then((r) => {
          if (gen !== usernameCheckGen.current) return;
          if (r.available) setUsernameStatus("available");
          else if (r.reason === "reserved") setUsernameStatus("reserved");
          else if (r.reason === "invalid") setUsernameStatus("invalid");
          else setUsernameStatus("taken");
        })
        .catch(() => {
          if (gen === usernameCheckGen.current) setUsernameStatus("idle");
        });
    }, 280);
    return () => clearTimeout(timer);
  }, [username]);

  useEffect(() => {
    const value = email.trim().toLowerCase();
    if (!value) {
      setEmailStatus("idle");
      return;
    }
    if (value.length < 5 || value.length > 254 || !EMAIL_RE.test(value)) {
      setEmailStatus("invalid");
      return;
    }

    const bloom = emailBloomRef.current;
    if (bloom && !bloom.mightContain(value)) {
      setEmailStatus("available");
      return;
    }

    setEmailStatus("checking");
    const gen = ++emailCheckGen.current;
    const timer = setTimeout(() => {
      void api
        .emailAvailable(value)
        .then((r) => {
          if (gen !== emailCheckGen.current) return;
          if (r.available) setEmailStatus("available");
          else if (r.reason === "invalid") setEmailStatus("invalid");
          else setEmailStatus("taken");
        })
        .catch(() => {
          if (gen === emailCheckGen.current) setEmailStatus("idle");
        });
    }, 280);
    return () => clearTimeout(timer);
  }, [email]);

  async function onSubmit() {
    if (emailStatus === "taken" || emailStatus === "invalid") {
      setError("Pick a different email");
      return;
    }
    if (
      usernameStatus === "taken" ||
      usernameStatus === "reserved" ||
      usernameStatus === "invalid"
    ) {
      setError("Pick a different username");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const auth = await api.register({
        email,
        username,
        password,
        fullName: fullName || undefined,
      });
      usernameBloomRef.current?.add(username.toLowerCase().trim());
      emailBloomRef.current?.add(email.toLowerCase().trim());
      await setSession(auth);
      router.replace("/setup");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not sign up");
    } finally {
      setPending(false);
    }
  }

  const emailError =
    emailStatus === "taken"
      ? "Email is already registered"
      : emailStatus === "invalid"
        ? "Enter a valid email"
        : undefined;

  const emailHint =
    emailStatus === "checking"
      ? "Checking email…"
      : emailStatus === "available"
        ? "Email is available"
        : undefined;

  const usernameError =
    usernameStatus === "taken"
      ? "Username is already taken"
      : usernameStatus === "reserved"
        ? "That username is reserved"
        : usernameStatus === "invalid"
          ? "3–30 letters, numbers, dots, or underscores"
          : undefined;

  const usernameHint =
    usernameStatus === "checking"
      ? "Checking username…"
      : usernameStatus === "available"
        ? "Username is available"
        : undefined;

  return (
    <View style={styles.form}>
      <Field label="Full name">
        <Input
          autoComplete="name"
          value={fullName}
          onChangeText={setFullName}
        />
      </Field>
      <Field label="Email" hint={emailHint} error={emailError}>
        <Input
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
        />
      </Field>
      <Field label="Username" hint={usernameHint} error={usernameError}>
        <Input
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="username"
          value={username}
          onChangeText={(v) => setUsername(v.replace(/\s/g, ""))}
          maxLength={30}
        />
      </Field>
      <Field label="Password" hint="At least 8 characters">
        <Input
          secureTextEntry
          autoComplete="new-password"
          value={password}
          onChangeText={setPassword}
        />
      </Field>

      {error ? (
        <InlineAlert
          tone="error"
          title="Couldn’t create account"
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
          !email.trim() ||
          username.trim().length < 3 ||
          password.length < 8 ||
          emailStatus === "taken" ||
          emailStatus === "invalid" ||
          emailStatus === "checking" ||
          usernameStatus === "taken" ||
          usernameStatus === "reserved" ||
          usernameStatus === "invalid" ||
          usernameStatus === "checking"
        }
      >
        {pending ? "Creating…" : "Sign up"}
      </Button>

      <Text style={styles.footer}>
        Already have an account?{" "}
        <Link href="/login" style={styles.footerLink}>
          Log in
        </Link>
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: 20 },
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
