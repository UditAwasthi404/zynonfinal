"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function LoginForm() {
  const router = useRouter();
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
        router.replace(`/${auth.user.username}`);
        return;
      }

      const result = await api.login({ identifier, password });
      if ("requiresTwoFactor" in result) {
        setPreAuthToken(result.preAuthToken);
        return;
      }

      setSession(result);
      router.replace(`/${result.user.username}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not log in");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      {!preAuthToken ? (
        <>
          <Field label="Username or email">
            <Input
              autoComplete="username"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              required
            />
          </Field>
          <Field label="Password">
            <Input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={8}
            />
          </Field>
          <p className="text-right text-sm">
            <Link
              href="/forgot-password"
              className="font-semibold text-[var(--z-accent)]"
            >
              Forgot password?
            </Link>
          </p>
        </>
      ) : (
        <>
          <p className="text-sm text-[var(--z-muted)]">
            Enter the 6-digit code from your authenticator app, or a backup code.
          </p>
          <Field label="Authentication code">
            <Input
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
              placeholder="123456 or ABCD-EFGH"
            />
          </Field>
          <button
            type="button"
            className="text-sm font-semibold text-[var(--z-accent)]"
            onClick={() => {
              setPreAuthToken(null);
              setCode("");
              setError(null);
            }}
          >
            Back to password
          </button>
        </>
      )}
      {notice ? <p className="text-sm text-[var(--z-accent)]">{notice}</p> : null}
      {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending
          ? "Please wait…"
          : preAuthToken
            ? "Verify and log in"
            : "Log in"}
      </Button>
      <p className="text-center text-sm text-[var(--z-muted)]">
        Don&apos;t have an account?{" "}
        <Link href="/signup" className="font-semibold text-[var(--z-accent)]">
          Sign up
        </Link>
      </p>
    </form>
  );
}
