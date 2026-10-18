"use client";

import { useT } from "@/lib/i18n";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { FollowRequestItem } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { SettingsCard, SettingsPage } from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";

export default function FollowRequestsPage() {
  const t = useT();
  const [items, setItems] = useState<FollowRequestItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setItems(await api.listFollowRequests());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function accept(id: string) {
    setBusyId(id);
    try {
      await api.acceptFollowRequest(id);
      setItems((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed");
    } finally {
      setBusyId(null);
    }
  }

  async function decline(id: string) {
    setBusyId(id);
    try {
      await api.declineFollowRequest(id);
      setItems((prev) => prev.filter((r) => r.id !== id));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed");
    } finally {
      setBusyId(null);
    }
  }

  return (
    <SettingsPage
      title="Follow requests"
      description="When your account is private, people who want to follow you appear here."
    >
      {error ? <p className="mb-3 text-sm text-[var(--z-danger)]">{error}</p> : null}
      <SettingsCard>
        {loading ? (
          <p className="px-4 py-8 text-center text-sm text-[var(--z-muted)]">
            {t("Loading…")}
          </p>
        ) : items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-[var(--z-muted)]">
            {t("No pending requests")}
          </p>
        ) : (
          <ul>
            {items.map((item) => (
              <li
                key={item.id}
                className="flex items-center gap-3 border-b border-[var(--z-border)] px-4 py-3 last:border-b-0"
              >
                <Link
                  href={`/${item.user.username}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <Avatar
                    src={item.user.avatarUrl}
                    name={item.user.username}
                    size="md"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {item.user.username}
                    </p>
                    {item.user.fullName ? (
                      <p className="truncate text-sm text-[var(--z-muted)]">
                        {item.user.fullName}
                      </p>
                    ) : null}
                  </div>
                </Link>
                <Button
                  className="h-8 px-3 text-xs"
                  disabled={busyId === item.id}
                  onClick={() => void accept(item.id)}
                >
                  {t("Confirm")}
                </Button>
                <Button
                  variant="secondary"
                  className="h-8 px-3 text-xs"
                  disabled={busyId === item.id}
                  onClick={() => void decline(item.id)}
                >
                  Delete
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>
    </SettingsPage>
  );
}
