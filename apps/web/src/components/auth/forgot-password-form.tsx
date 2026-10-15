"use client";

import Link from "next/link";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending(true);
    setError(null);
    setMessage(null);
    setDevResetUrl(null);
    try {
      const res = await api.forgotPassword(email.trim());
      setMessage(res.message);
      if (res.devResetUrl) setDevResetUrl(res.devResetUrl);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not send reset email",
      );
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label="Email">
        <Input
          type="email"
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
        />
      </Field>
      {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}
      {message ? (
        <p className="text-sm text-[var(--z-accent)]">{message}</p>
      ) : null}
      {devResetUrl ? (
        <p className="text-sm text-[var(--z-muted)]">
          Dev link (email not configured):{" "}
          <Link
            href={devResetUrl}
            className="font-semibold text-[var(--z-accent)] break-all"
          >
            Reset password
          </Link>
        </p>
      ) : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? "Sending…" : "Send reset link"}
      </Button>
      <p className="text-center text-sm text-[var(--z-muted)]">
        <Link href="/login" className="font-semibold text-[var(--z-accent)]">
          Back to log in
        </Link>
      </p>
    </form>
  );
}
