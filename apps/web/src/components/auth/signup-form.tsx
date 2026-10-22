"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { BloomFilter } from "@zynon/shared";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { captureInviteRef } from "@/lib/invite";
import { InlineAlert } from "@/components/ui/inline-alert";

type UsernameStatus =
  | "idle"
  | "checking"
  | "available"
  | "taken"
  | "reserved"
  | "invalid";

const USERNAME_RE = /^[a-zA-Z0-9._]+$/;

export function SignupForm({ editorial }: { editorial?: boolean } = {}) {
  const t = useT();
  const router = useRouter();
  const { setSession } = useAuth();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<UsernameStatus>("idle");
  const bloomRef = useRef<BloomFilter | null>(null);
  const checkGen = useRef(0);

  // Invite links (?ref=username) are remembered until setup records them.
  useEffect(() => {
    captureInviteRef(window.location.search);
  }, []);

  useEffect(() => {
    let alive = true;
    void api
      .usernameBloom()
      .then((snap) => {
        if (!alive) return;
        bloomRef.current = BloomFilter.fromSnapshot(snap);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    const value = username.trim();
    if (!value) {
      setUsernameStatus("idle");
      return;
    }
    if (value.length < 3 || value.length > 30 || !USERNAME_RE.test(value)) {
      setUsernameStatus("invalid");
      return;
    }

    const bloom = bloomRef.current;
    // Negative bloom ⇒ definitely free — no network.
    if (bloom && !bloom.mightContain(value)) {
      setUsernameStatus("available");
      return;
    }

    setUsernameStatus("checking");
    const gen = ++checkGen.current;
    const timer = window.setTimeout(() => {
      void api
        .usernameAvailable(value)
        .then((r) => {
          if (gen !== checkGen.current) return;
          if (r.available) setUsernameStatus("available");
          else if (r.reason === "reserved") setUsernameStatus("reserved");
          else if (r.reason === "invalid") setUsernameStatus("invalid");
          else setUsernameStatus("taken");
        })
        .catch(() => {
          if (gen === checkGen.current) setUsernameStatus("idle");
        });
    }, 280);
    return () => window.clearTimeout(timer);
  }, [username]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (usernameStatus === "taken" || usernameStatus === "reserved" || usernameStatus === "invalid") {
      setError(t("Pick a different username"));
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
      bloomRef.current?.add(username);
      setSession(auth);
      router.replace("/setup");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not sign up"));
    } finally {
      setPending(false);
    }
  }

  const inputClass = editorial
    ? "!h-13 !rounded-[16px] !border !border-[var(--z-border)] !bg-[var(--z-surface-soft)] !px-4 !text-[15px] !shadow-none focus:!border-[var(--z-accent)] focus:!bg-[var(--z-surface)] focus:!shadow-[0_0_0_4px_var(--z-ring)]"
    : "";

  const usernameError =
    usernameStatus === "taken"
      ? t("Username is already taken")
      : usernameStatus === "reserved"
        ? t("That username is reserved")
        : usernameStatus === "invalid"
          ? t("3–30 letters, numbers, dots, or underscores")
          : undefined;

  const usernameHint =
    usernameStatus === "checking"
      ? t("Checking username…")
      : usernameStatus === "available"
        ? t("Username is available")
        : undefined;

  return (
    <form
      onSubmit={onSubmit}
      className={editorial ? "z-auth-form space-y-5" : "space-y-4"}
    >
      <Field label={t("Full name")}>
        <Input
          autoComplete="name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          className={inputClass}
        />
      </Field>
      <Field label={t("Email")}>
        <Input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          className={inputClass}
        />
      </Field>
      <Field label={t("Username")} hint={usernameHint} error={usernameError}>
        <Input
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value.replace(/\s/g, ""))}
          required
          minLength={3}
          maxLength={30}
          spellCheck={false}
          className={inputClass}
          aria-invalid={usernameError ? true : undefined}
        />
      </Field>
      <Field label={t("Password")} hint={t("At least 8 characters")}>
        <Input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
          minLength={8}
          className={inputClass}
        />
      </Field>
      {error ? (
        <InlineAlert
          tone="error"
          title={t("Couldn’t create account")}
          onDismiss={() => setError(null)}
        >
          {error}
        </InlineAlert>
      ) : null}
      <Button
        type="submit"
        className={
          editorial
            ? "!mt-2 !h-12 !w-full !rounded-xl !bg-[image:var(--z-grad-primary)] !text-[13px] !font-semibold !tracking-[0.06em] !uppercase !text-white !shadow-[0_10px_28px_-6px_rgba(215,25,33,0.55)]"
            : "w-full"
        }
        disabled={
          pending ||
          usernameStatus === "taken" ||
          usernameStatus === "reserved" ||
          usernameStatus === "invalid" ||
          usernameStatus === "checking"
        }
      >
        {pending ? t("Creating…") : t("Sign up")}
      </Button>
      <p className="text-center text-sm text-[var(--z-muted)]">
        {t("Already have an account?")}{" "}
        <Link
          href="/login"
          className="font-medium text-[var(--z-text)] underline underline-offset-4"
        >
          {t("Log in")}
        </Link>
      </p>
    </form>
  );
}
