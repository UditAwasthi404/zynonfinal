"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ApiError, api } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

export function ResetPasswordForm({ token }: { token: string }) {
  const t = useT();
  const router = useRouter();
  const [newPassword, setNewPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (newPassword !== confirm) {
      setError(t("Passwords do not match"));
      return;
    }

    setPending(true);
    try {
      await api.resetPassword({ token, newPassword });
      sessionStorage.setItem(
        "zynon.authNotice",
        t("Password updated. You can log in now."),
      );
      router.replace("/login");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : t("Could not reset password"),
      );
    } finally {
      setPending(false);
    }
  }

  if (!token) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-[var(--z-danger)]">
          {t("This reset link is missing or invalid.")}
        </p>
        <p className="text-center text-sm text-[var(--z-muted)]">
          <Link
            href="/forgot-password"
            className="font-semibold text-[var(--z-accent-text)]"
          >
            {t("Request a new link")}
          </Link>
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <Field label={t("New password")}>
        <Input
          type="password"
          autoComplete="new-password"
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          required
          minLength={8}
        />
      </Field>
      <Field label={t("Confirm new password")}>
        <Input
          type="password"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          required
          minLength={8}
        />
      </Field>
      {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}
      <Button type="submit" className="w-full" disabled={pending}>
        {pending ? t("Updating…") : t("Update password")}
      </Button>
      <p className="text-center text-sm text-[var(--z-muted)]">
        <Link href="/login" className="font-semibold text-[var(--z-accent-text)]">
          {t("Back to log in")}
        </Link>
      </p>
    </form>
  );
}
