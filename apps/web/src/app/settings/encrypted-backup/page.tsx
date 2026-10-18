"use client";

import { useT } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import {
  createEncryptedBackup,
  restoreEncryptedBackup,
} from "@/lib/e2e-crypto";
import {
  SettingsCard,
  SettingsHint,
  SettingsPage,
} from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";

export default function EncryptedBackupPage() {
  const t = useT();
  const [blobKey, setBlobKey] = useState<string | null>(null);
  const [sizeBytes, setSizeBytes] = useState(0);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [passphrase, setPassphrase] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getEncryptedBackup();
      setBlobKey(data.blobKey);
      setSizeBytes(data.sizeBytes);
      setLastBackupAt(data.lastBackupAt);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load backup info",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function createBackup() {
    if (passphrase.trim().length < 8) {
      setError("Use a passphrase of at least 8 characters");
      return;
    }
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const { fingerprint, sizeBytes: size } =
        await createEncryptedBackup(passphrase);
      await api.saveEncryptedBackup({ blobKey: fingerprint, sizeBytes: size });
      setBlobKey(fingerprint);
      setSizeBytes(size);
      setLastBackupAt(new Date().toISOString());
      setStatus("Encrypted backup created on this device");
      setPassphrase("");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not create backup",
      );
    } finally {
      setBusy(false);
    }
  }

  async function restoreBackup() {
    if (passphrase.trim().length < 8) {
      setError("Enter the passphrase used for this backup");
      return;
    }
    setBusy(true);
    setError(null);
    setStatus(null);
    try {
      const count = await restoreEncryptedBackup(passphrase);
      setStatus(`Restored ${count} key entr${count === 1 ? "y" : "ies"}`);
      setPassphrase("");
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not restore backup",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsPage
      title="Encrypted backup"
      description="Lock your chat keys with a passphrase. The ciphertext stays on this device; only a fingerprint is stored on the server."
    >
      <SettingsCard>
        {loading ? (
          <p className="px-4 py-6 text-sm text-[var(--z-muted)]">Loading…</p>
        ) : (
          <div className="space-y-3 px-4 py-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">
                {t("Last backup")}
              </p>
              <p className="mt-1 text-sm">
                {lastBackupAt
                  ? new Date(lastBackupAt).toLocaleString()
                  : "Never"}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">
                {t("Fingerprint")}
              </p>
              <p className="mt-1 break-all font-mono text-xs text-[var(--z-muted)]">
                {blobKey || "—"}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">
                {t("Size")}
              </p>
              <p className="mt-1 text-sm">
                {sizeBytes > 0 ? `${sizeBytes.toLocaleString()} bytes` : "—"}
              </p>
            </div>
            <label className="block">
              <span className="text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">
                {t("Passphrase")}
              </span>
              <input
                type="password"
                value={passphrase}
                onChange={(e) => setPassphrase(e.target.value)}
                autoComplete="new-password"
                className="mt-1 h-10 w-full rounded-[10px] border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-3 text-sm outline-none focus:border-[var(--z-accent)] focus:shadow-[0_0_0_3px_var(--z-ring)]"
                placeholder="At least 8 characters"
              />
            </label>
            <div className="flex flex-wrap gap-2 pt-1">
              <Button disabled={busy} onClick={() => void createBackup()}>
                {busy ? "Working…" : "Create backup"}
              </Button>
              <Button
                variant="secondary"
                disabled={busy}
                onClick={() => void restoreBackup()}
              >
                {t("Restore on this device")}
              </Button>
            </div>
            {status ? (
              <p className="text-xs font-medium text-[var(--z-success)]">
                {status}
              </p>
            ) : null}
          </div>
        )}
      </SettingsCard>

      {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}

      <SettingsHint>
        Your passphrase never leaves this browser. Cloud blob sync can attach
        later; for now the encrypted package lives in local storage.
      </SettingsHint>
    </SettingsPage>
  );
}
