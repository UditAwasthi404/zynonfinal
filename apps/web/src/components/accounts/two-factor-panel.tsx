"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { useAuth } from "@/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Field, Input } from "@/components/ui/field";

type Status = {
  enabled: boolean;
  enabledAt: string | null;
  pendingSetup: boolean;
  backupCodesRemaining: number;
};

type SetupPayload = {
  secret: string;
  otpauthUrl: string;
  qrCodeDataUrl: string;
};

export function TwoFactorPanel() {
  const { refreshUser } = useAuth();
  const [status, setStatus] = useState<Status | null>(null);
  const [setup, setSetup] = useState<SetupPayload | null>(null);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [backupCodes, setBackupCodes] = useState<string[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const loadStatus = useCallback(async () => {
    const data = await api.twoFactorStatus();
    setStatus(data);
  }, []);

  useEffect(() => {
    void loadStatus().catch((err) => {
      setError(err instanceof ApiError ? err.message : "Could not load 2FA status");
    });
  }, [loadStatus]);

  async function startSetup() {
    setPending(true);
    setError(null);
    setMessage(null);
    setBackupCodes(null);
    try {
      const data = await api.twoFactorSetup();
      setSetup(data);
      setMessage("Scan the QR code with Google Authenticator or Authy, then enter the 6-digit code.");
      await loadStatus();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start 2FA setup");
    } finally {
      setPending(false);
    }
  }

  async function enable() {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const result = await api.twoFactorEnable(code);
      setBackupCodes(result.backupCodes);
      setSetup(null);
      setCode("");
      setMessage("Two-factor authentication is now on. Save your backup codes.");
      await loadStatus();
      await refreshUser();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not enable 2FA");
    } finally {
      setPending(false);
    }
  }

  async function disable() {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      await api.twoFactorDisable({ password, code });
      setPassword("");
      setCode("");
      setBackupCodes(null);
      setSetup(null);
      setMessage("Two-factor authentication turned off.");
      await loadStatus();
      await refreshUser();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not disable 2FA");
    } finally {
      setPending(false);
    }
  }

  async function regenerate() {
    setPending(true);
    setError(null);
    setMessage(null);
    try {
      const result = await api.twoFactorRegenerateBackupCodes({
        password,
        code,
      });
      setBackupCodes(result.backupCodes);
      setPassword("");
      setCode("");
      setMessage("New backup codes generated. Old ones no longer work.");
      await loadStatus();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not regenerate backup codes",
      );
    } finally {
      setPending(false);
    }
  }

  if (!status) {
    return <p className="px-5 py-6 text-sm text-[var(--z-muted)]">Loading…</p>;
  }

  return (
    <div className="space-y-5 px-5 py-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[15px] font-semibold text-[var(--z-text)]">
            Authenticator app
          </p>
          <p className="mt-1 text-sm text-[var(--z-muted)]">
            {status.enabled
              ? `On · ${status.backupCodesRemaining} backup code(s) left`
              : "Add a second step when you log in with a code from your phone."}
          </p>
        </div>
        <span
          className={[
            "rounded-full px-2.5 py-1 text-xs font-semibold",
            status.enabled
              ? "bg-[var(--z-success-soft)] text-[var(--z-success)]"
              : "bg-[var(--z-hover)] text-[var(--z-muted)]",
          ].join(" ")}
        >
          {status.enabled ? "Enabled" : "Off"}
        </span>
      </div>

      {!status.enabled && !setup ? (
        <Button onClick={() => void startSetup()} disabled={pending}>
          {pending ? "Starting…" : "Set up two-factor authentication"}
        </Button>
      ) : null}

      {setup ? (
        <div className="space-y-4 rounded-xl border border-[var(--z-border)] bg-[var(--z-surface-soft)] p-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={setup.qrCodeDataUrl}
            alt="2FA QR code"
            className="mx-auto h-[220px] w-[220px] rounded-lg bg-[var(--z-surface)]"
          />
          <p className="text-center text-xs text-[var(--z-muted)]">
            Or enter this key manually:{" "}
            <code className="rounded bg-[var(--z-surface)] px-1.5 py-0.5 font-mono text-[var(--z-text)]">
              {setup.secret}
            </code>
          </p>
          <Field label="Authentication code">
            <Input
              inputMode="numeric"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              maxLength={6}
            />
          </Field>
          <Button onClick={() => void enable()} disabled={pending || code.length < 6}>
            {pending ? "Enabling…" : "Confirm and enable"}
          </Button>
        </div>
      ) : null}

      {status.enabled ? (
        <div className="space-y-4 rounded-xl border border-[var(--z-border)] p-4">
          <Field label="Password">
            <Input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </Field>
          <Field label="Authentication or backup code">
            <Input
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456 or ABCD-EFGH"
            />
          </Field>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="secondary"
              onClick={() => void regenerate()}
              disabled={pending}
            >
              Get new backup codes
            </Button>
            <Button variant="danger" onClick={() => void disable()} disabled={pending}>
              Turn off 2FA
            </Button>
          </div>
        </div>
      ) : null}

      {backupCodes ? (
        <div className="rounded-xl border border-[var(--z-border)] bg-[var(--z-accent-soft)] p-4">
          <p className="text-sm font-semibold text-[var(--z-text)]">
            Save these backup codes
          </p>
          <p className="mt-1 text-xs text-[var(--z-muted)]">
            Each code works once. Store them somewhere safe.
          </p>
          <ul className="mt-3 grid grid-cols-2 gap-2 font-mono text-sm">
            {backupCodes.map((item) => (
              <li key={item} className="rounded bg-[var(--z-surface)] px-2 py-1.5">
                {item}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}
      {message ? <p className="text-sm text-[var(--z-accent-text)]">{message}</p> : null}
    </div>
  );
}
