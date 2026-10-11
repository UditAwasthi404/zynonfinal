"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import type { ListedUser } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { SettingsCard } from "./settings-page";

type Mode = "blocked" | "restricted" | "muted" | "close-friends";

const config: Record<
  Mode,
  {
    empty: string;
    addLabel: string;
    removeLabel: string;
    list: () => Promise<ListedUser[]>;
    add: (username: string) => Promise<unknown>;
    remove: (username: string) => Promise<unknown>;
  }
> = {
  blocked: {
    empty: "You haven't blocked anyone.",
    addLabel: "Block",
    removeLabel: "Unblock",
    list: () => api.listBlocked(),
    add: (u) => api.blockUser(u),
    remove: (u) => api.unblockUser(u),
  },
  restricted: {
    empty: "You haven't restricted anyone.",
    addLabel: "Restrict",
    removeLabel: "Unrestrict",
    list: () => api.listRestricted(),
    add: (u) => api.restrictUser(u),
    remove: (u) => api.unrestrictUser(u),
  },
  muted: {
    empty: "You haven't muted anyone.",
    addLabel: "Mute",
    removeLabel: "Unmute",
    list: () => api.listMuted(),
    add: (u) => api.muteUser(u),
    remove: (u) => api.unmuteUser(u),
  },
  "close-friends": {
    empty: "People you add will appear here.",
    addLabel: "Add",
    removeLabel: "Remove",
    list: () => api.listCloseFriends(),
    add: (u) => api.addCloseFriend(u),
    remove: (u) => api.removeCloseFriend(u),
  },
};

export function UserListManager({ mode }: { mode: Mode }) {
  const cfg = config[mode];
  const [users, setUsers] = useState<ListedUser[]>([]);
  const [username, setUsername] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setUsers(await cfg.list());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to load");
    } finally {
      setLoading(false);
    }
  }, [cfg]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onAdd(e: React.FormEvent) {
    e.preventDefault();
    const value = username.trim().replace(/^@/, "").toLowerCase();
    if (!value) return;
    setBusy("add");
    setError(null);
    try {
      await cfg.add(value);
      setUsername("");
      await load();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  async function onRemove(u: string) {
    setBusy(u);
    setError(null);
    try {
      await cfg.remove(u);
      setUsers((prev) => prev.filter((row) => row.username !== u));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-4">
      <form onSubmit={onAdd} className="flex gap-2">
        <Input
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          placeholder="Username"
          className="flex-1"
        />
        <Button type="submit" disabled={busy === "add" || !username.trim()}>
          {cfg.addLabel}
        </Button>
      </form>
      {error ? <p className="text-sm text-[#ed4956]">{error}</p> : null}
      <SettingsCard>
        {loading ? (
          <p className="px-4 py-8 text-center text-sm text-[var(--ig-muted)]">
            Loading…
          </p>
        ) : users.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-[var(--ig-muted)]">
            {cfg.empty}
          </p>
        ) : (
          <ul>
            {users.map((u) => (
              <li
                key={u.id}
                className="flex items-center gap-3 border-b border-[var(--ig-border)] px-4 py-3 last:border-b-0"
              >
                <Link
                  href={`/${u.username}`}
                  className="flex min-w-0 flex-1 items-center gap-3"
                >
                  <Avatar src={u.avatarUrl} name={u.username} size="md" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{u.username}</p>
                    {u.fullName ? (
                      <p className="truncate text-sm text-[var(--ig-muted)]">
                        {u.fullName}
                      </p>
                    ) : null}
                  </div>
                </Link>
                <Button
                  variant="secondary"
                  className="h-8 px-3 text-xs"
                  disabled={busy === u.username}
                  onClick={() => void onRemove(u.username)}
                >
                  {cfg.removeLabel}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </SettingsCard>
    </div>
  );
}
