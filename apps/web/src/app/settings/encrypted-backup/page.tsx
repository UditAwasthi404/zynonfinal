"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import {
  SettingsCard,
  SettingsHint,
  SettingsPage,
} from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";

export default function EncryptedBackupPage() {
  const [blobKey, setBlobKey] = useState<string | null>(null);
  const [sizeBytes, setSizeBytes] = useState(0);
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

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

  async function saveStub() {
    setBusy(true);
    setError(null);
    setSaved(false);
    try {
      const key = `stub-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
      await api.saveEncryptedBackup({ blobKey: key, sizeBytes: 0 });
      setBlobKey(key);
      setSizeBytes(0);
      setLastBackupAt(new Date().toISOString());
      setSaved(true);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not save backup",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsPage
      title="Encrypted backup"
      description="Keep a recovery key for your end-to-end encrypted chats. Keys never leave your devices unencrypted."
    >
      <SettingsCard>
        {loading ? (
          <p className="px-4 py-6 text-sm text-[var(--z-muted)]">Loading…</p>
        ) : (
          <div className="space-y-3 px-4 py-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">
                Last backup
              </p>
              <p className="mt-1 text-sm">
                {lastBackupAt
                  ? new Date(lastBackupAt).toLocaleString()
                  : "Never"}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">
                Blob key
              </p>
              <p className="mt-1 break-all font-mono text-xs text-[var(--z-muted)]">
                {blobKey || "—"}
              </p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">
                Size
              </p>
              <p className="mt-1 text-sm">{sizeBytes} bytes</p>
            </div>
            <Button
              className="mt-2"
              disabled={busy}
              onClick={() => void saveStub()}
            >
              {busy ? "Saving…" : "Save backup stub"}
            </Button>
            {saved ? (
              <p className="text-xs font-medium text-[var(--z-success)]">
                Backup stub saved
              </p>
            ) : null}
          </div>
        )}
      </SettingsCard>

      {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}

      <SettingsHint>
        This stores a stub blob key on the server for recovery workflows. Full
        encrypted blob upload will attach here later.
      </SettingsHint>
    </SettingsPage>
  );
}
