"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";
import { InlineAlert } from "@/components/ui/inline-alert";

function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//")) return "/";
  return raw;
}

function LoginFormInner({ editorial }: { editorial?: boolean }) {
  const t = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { setSession } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [preAuthToken, setPreAuthToken] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    const stored = sessionStorage.getItem("zynon.authNotice");
    if (stored) {
      setNotice(stored);
      sessionStorage.removeItem("zynon.authNotice");
    }
  }, []);

  function goAfterLogin() {
    router.replace(safeNextPath(searchParams.get("next")));
  }

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    try {
      if (preAuthToken) {
        const auth = await api.verifyTwoFactorLogin({
          preAuthToken,
          code,
        });
        setSession(auth);
        goAfterLogin();
        return;
      }

      const result = await api.login({ identifier, password });
      if ("requiresTwoFactor" in result) {
        setPreAuthToken(result.preAuthToken);
        return;
      }

      setSession(result);
      goAfterLogin();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : t("Could not log in"));
    } finally {
      setPending(false);
    }
  }

  const inputClass = editorial
    ? "!h-13 !rounded-[16px] !border !border-[var(--z-border)] !bg-[var(--z-surface-soft)] !px-4 !text-[15px] !shadow-none focus:!border-[var(--z-accent)] focus:!bg-[var(--z-surface)] focus:!shadow-[0_0_0_4px_var(--z-ring)]"
    : "";

  return (
    <form
      onSubmit={onSubmit}
      className={editorial ? "z-auth-form space-y-5" : "space-y-4"}
    >
      {!preAuthToken ? (
        <>
          <Field label={t("Username or email")}>
            <Input
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
              className={inputClass}
            />
          </Field>
          <Field label={t("Password")}>
            <Input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
              className={inputClass}
            />
          </Field>
          <p className="text-right text-sm">
            <Link
              href="/forgot-password"
              className="font-medium underline underline-offset-4 decoration-[var(--z-border-strong)] hover:decoration-[var(--z-text)]"
            >
              {t("Forgot password?")}
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="text-sm text-[var(--z-muted)]">
            {t("Enter the 6-digit code from your authenticator app, or a backup code.")}
          </p>
          <Field label={t("Authentication code")}>
            <Input
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              placeholder="123456 or ABCD-EFGH"
              className={inputClass}
            />
          </Field>
          <button
            type="button"
            className="text-sm font-medium underline underline-offset-4"
            onClick={() => {
              setPreAuthToken(null);
              setCode("");
              setError(null);
            }}
          >
            {t("Back to password")}
          </button>
        </>
      )}
      {notice ? (
        <InlineAlert tone="info" onDismiss={() => setNotice(null)}>
          {notice}
        </InlineAlert>
      ) : null}
      {error ? (
        <InlineAlert tone="error" title={t("Couldn’t sign in")} onDismiss={() => setError(null)}>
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
        disabled={pending}
      >
        {pending
          ? t("Please wait…")
          : preAuthToken
            ? t("Verify and log in")
            : t("Log in")}
      </Button>
      <p className="text-center text-sm text-[var(--z-muted)]">
        {t("Don’t have an account?")}{" "}
        <Link
          href="/signup"
          className="font-medium text-[var(--z-text)] underline underline-offset-4"
        >
          {t("Sign up")}
        </Link>
      </p>
    </form>
  );
}

export function LoginForm({ editorial }: { editorial?: boolean } = {}) {
  return (
    <Suspense fallback={null}>
      <LoginFormInner editorial={editorial} />
    </Suspense>
  );
}
