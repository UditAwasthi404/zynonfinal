"use client";

import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { SessionDeviceView } from "@/lib/types";
import { Button } from "@/components/ui/button";

function formatWhen(value: string) {
  try {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(new Date(value));
  } catch {
    return value;
  }
}

export function SessionsPanel() {
  const [sessions, setSessions] = useState<SessionDeviceView[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const data = await api.listSessions();
      setSessions(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not load sessions");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function revoke(sessionId: string) {
    setBusyId(sessionId);
    try {
      await api.revokeSession(sessionId);
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not revoke session");
    } finally {
      setBusyId(null);
    }
  }

  async function logoutOthers() {
    setBusyId("others");
    try {
      await api.logoutOthers();
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not log out others");
    } finally {
      setBusyId(null);
    }
  }

  if (loading) {
    return <p className="px-5 py-6 text-sm text-[var(--z-muted)]">Loading sessions…</p>;
  }

  return (
    <div>
      <div className="flex items-center justify-between gap-3 border-b border-[var(--z-border)] px-5 py-4">
        <p className="text-sm text-[var(--z-muted)]">
          These are the devices currently logged into your Zynon account.
        </p>
        <Button
          variant="ghost"
          onClick={() => void logoutOthers()}
          disabled={busyId === "others" || sessions.filter((s) => !s.current).length === 0}
        >
          Log out others
        </Button>
      </div>

      {error ? (
        <p className="px-5 py-3 text-sm text-[var(--z-danger)]">{error}</p>
      ) : null}

      <ul>
        {sessions.map((session) => (
          <li
            key={session.id}
            className="flex items-start justify-between gap-4 border-b border-[var(--z-border)] px-5 py-4 last:border-b-0"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <p className="truncate text-[15px] font-semibold text-[var(--z-text)]">
                  {session.device.name || session.device.platform}
                </p>
                {session.current ? (
                  <span className="rounded-full bg-[#e8f5e9] px-2 py-0.5 text-[11px] font-semibold text-[#2e7d32]">
                    This device
                  </span>
                ) : null}
              </div>
              <p className="mt-1 text-sm text-[var(--z-muted)]">
                {session.device.platform}
                {session.device.appVersion ? ` · ${session.device.appVersion}` : ""}
              </p>
              <p className="mt-1 text-sm text-[var(--z-muted)]">
                Active {formatWhen(session.lastActiveAt)}
                {session.ipAddress ? ` · ${session.ipAddress}` : ""}
              </p>
            </div>
            {!session.current ? (
              <Button
                variant="danger"
                onClick={() => void revoke(session.id)}
                disabled={busyId === session.id}
              >
                {busyId === session.id ? "…" : "Log out"}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
    </div>
  );
}
