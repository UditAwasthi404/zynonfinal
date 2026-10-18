"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { InlineAlert } from "@/components/ui/inline-alert";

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

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      const auth = await api.register({
        email,
        username,
        password,
        fullName: fullName || undefined,
      });
      setSession(auth);
      router.replace("/setup");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not sign up"));
    } finally {
      setPending(false);
    }
  }

  const inputClass = editorial
    ? "!h-12 !rounded-none !border-0 !border-b !border-[var(--z-text)] !bg-transparent !px-0 !shadow-none focus:!ring-0 focus:!border-[var(--z-text)]"
    : "";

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
      <Field label={t("Username")}>
        <Input
          autoComplete="username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          required
          minLength={3}
          className={inputClass}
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
            ? "!mt-2 !h-12 !w-full !rounded-none !text-[13px] !font-semibold !tracking-[0.08em] !uppercase"
            : "w-full"
        }
        disabled={pending}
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
