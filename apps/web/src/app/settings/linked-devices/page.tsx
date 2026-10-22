"use client";

import { useT } from "@/lib/i18n";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { getDevicePayload, getOrCreateDeviceId } from "@/lib/device";
import {
  SettingsCard,
  SettingsHint,
  SettingsPage,
} from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { InlineConfirmButton } from "@/components/ui/confirm-dialog";

type LinkedDevice = {
  id: string;
  name: string;
  deviceKey?: string | null;
  lastActiveAt: string;
  createdAt: string;
};

function formatActive(iso: string) {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "Active now";
  if (mins < 60) return `Active ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Active ${hours}h ago`;
  return `Active ${new Date(iso).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  })}`;
}

export default function LinkedDevicesPage() {
  const t = useT();
  const [devices, setDevices] = useState<LinkedDevice[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const rows = await api.listLinkedDevices();
      setDevices(rows);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to load devices",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const thisDeviceKey =
    typeof window !== "undefined" ? getOrCreateDeviceId() : "";

  async function registerThisBrowser() {
    setBusy(true);
    setError(null);
    try {
      const device = getDevicePayload();
      const existing = devices.find((d) => d.deviceKey === device.deviceId);
      if (existing) {
        setError(null);
        await load();
        return;
      }
      await api.registerLinkedDevice(device.name, device.deviceId);
      await load();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not register device",
      );
    } finally {
      setBusy(false);
    }
  }

  async function revoke(id: string) {
    setBusy(true);
    setError(null);
    try {
      await api.revokeLinkedDevice(id);
      setDevices((prev) => prev.filter((d) => d.id !== id));
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not revoke device",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <SettingsPage
      title="Linked devices"
      description="Devices that can access your encrypted chats. Revoke any you don’t recognize."
    >
      <SettingsCard>
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-sm font-medium">This browser</p>
            <p className="text-xs text-[var(--z-muted)]">
              {t("Register so message backups can sync here")}
            </p>
          </div>
          <Button
            className="h-8 shrink-0 px-3 text-sm"
            disabled={busy}
            onClick={() => void registerThisBrowser()}
          >
            {t("Register")}
          </Button>
        </div>
      </SettingsCard>

      {error ? <p className="text-sm text-[var(--z-danger)]">{error}</p> : null}

      <SettingsCard>
        {loading ? (
          <p className="px-4 py-6 text-sm text-[var(--z-muted)]">Loading…</p>
        ) : devices.length === 0 ? (
          <p className="px-4 py-6 text-sm text-[var(--z-muted)]">
            {t("No linked devices yet.")}
          </p>
        ) : (
          <ul>
            {devices.map((d, i) => (
              <li
                key={d.id}
                className={[
                  "flex items-center justify-between gap-3 px-4 py-3",
                  i > 0 ? "border-t border-[var(--z-border)]" : "",
                ].join(" ")}
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">
                    {d.name}
                    {d.deviceKey && d.deviceKey === thisDeviceKey ? (
                      <span className="ml-2 rounded-full bg-[var(--z-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--z-accent-text)]">
                        {t("This device")}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-[var(--z-muted)]">
                    {formatActive(d.lastActiveAt)}
                  </p>
                </div>
                {d.deviceKey === thisDeviceKey ? (
                  <span
                    className="shrink-0 text-xs text-[var(--z-muted)]"
                    title="Current device stays registered"
                  >
                    Active
                  </span>
                ) : (
                  <InlineConfirmButton
                    label={t("Revoke")}
                    confirmLabel={t("Confirm")}
                    disabled={busy}
                    onConfirm={() => void revoke(d.id)}
                    className="shrink-0 text-sm font-medium text-[var(--z-danger)] hover:underline disabled:opacity-50"
                  />
                )}
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>

      <SettingsHint>
        Revoking a device signs it out of chat sync. You can register this
        browser again anytime.
      </SettingsHint>
    </SettingsPage>
  );
}
