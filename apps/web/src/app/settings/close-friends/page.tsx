"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ApiError, api } from "@/lib/api";
import type { CloseFriendList, ListedUser } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { SettingsPage, SettingsCard } from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";

export default function CloseFriendsPage() {
  const [lists, setLists] = useState<CloseFriendList[]>([]);
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [users, setUsers] = useState<ListedUser[]>([]);
  const [username, setUsername] = useState("");
  const [newListName, setNewListName] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadLists = useCallback(async () => {
    const rows = await api.listCloseFriendLists();
    setLists(rows);
    setActiveListId((prev) => prev ?? rows[0]?.id ?? null);
    return rows;
  }, []);

  const loadMembers = useCallback(async (listId: string) => {
    setUsers(await api.listCloseFriends(listId));
  }, []);

  useEffect(() => {
    setLoading(true);
    void loadLists()
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "Failed to load"),
      )
      .finally(() => setLoading(false));
  }, [loadLists]);

  useEffect(() => {
    if (!activeListId) return;
    void loadMembers(activeListId).catch((err) =>
      setError(err instanceof ApiError ? err.message : "Failed to load members"),
    );
  }, [activeListId, loadMembers]);

  async function onAdd(e: React.FormEvent) {
    e.preventDefault();
    const value = username.trim().replace(/^@/, "").toLowerCase();
    if (!value || !activeListId) return;
    setBusy("add");
    setError(null);
    try {
      await api.addCloseFriend(value, activeListId);
      setUsername("");
      await loadMembers(activeListId);
      await loadLists();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  async function onRemove(u: string) {
    if (!activeListId) return;
    setBusy(u);
    setError(null);
    try {
      await api.removeCloseFriend(u, activeListId);
      setUsers((prev) => prev.filter((row) => row.username !== u));
      await loadLists();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Action failed");
    } finally {
      setBusy(null);
    }
  }

  async function createList(e: React.FormEvent) {
    e.preventDefault();
    const name = newListName.trim();
    if (!name) return;
    setBusy("list");
    setError(null);
    try {
      const list = await api.createCloseFriendList(name);
      setNewListName("");
      await loadLists();
      setActiveListId(list.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create list");
    } finally {
      setBusy(null);
    }
  }

  async function deleteList(listId: string) {
    if (!window.confirm("Delete this list?")) return;
    setBusy(listId);
    setError(null);
    try {
      await api.deleteCloseFriendList(listId);
      const rows = await loadLists();
      setActiveListId(rows[0]?.id ?? null);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not delete list");
    } finally {
      setBusy(null);
    }
  }

  const active = lists.find((l) => l.id === activeListId);

  return (
    <SettingsPage
      title="Close Friends"
      description="Multiple lists for different story circles. Pick a list when you share a Close Friends story."
    >
      <div className="space-y-4">
        <form onSubmit={createList} className="flex gap-2">
          <Input
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="New list name"
            className="flex-1"
          />
          <Button type="submit" disabled={busy === "list" || !newListName.trim()}>
            Create list
          </Button>
        </form>

        <div className="flex flex-wrap gap-1.5">
          {lists.map((l) => (
            <button
              key={l.id}
              type="button"
              onClick={() => setActiveListId(l.id)}
              className={[
                "rounded-full px-3 py-1.5 text-xs font-semibold transition",
                activeListId === l.id
                  ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                  : "border border-[var(--z-border)] text-[var(--z-muted)]",
              ].join(" ")}
            >
              {l.name} ({l.membersCount})
            </button>
          ))}
        </div>

        {active && active.name !== "Close Friends" ? (
          <button
            type="button"
            className="text-xs font-semibold text-[var(--z-danger)]"
            disabled={busy === active.id}
            onClick={() => void deleteList(active.id)}
          >
            Delete “{active.name}”
          </button>
        ) : null}

        <form onSubmit={onAdd} className="flex gap-2">
          <Input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Username"
            className="flex-1"
          />
          <Button type="submit" disabled={busy === "add" || !username.trim()}>
            Add
          </Button>
        </form>

        {error ? (
          <p className="text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}

        <SettingsCard>
          {loading ? (
            <p className="px-4 py-8 text-center text-sm text-[var(--z-muted)]">
              Loading…
            </p>
          ) : users.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-[var(--z-muted)]">
              People you add will appear here.
            </p>
          ) : (
            <ul>
              {users.map((u) => (
                <li
                  key={u.id}
                  className="z-list-row border-b border-[var(--z-border)] last:border-b-0"
                >
                  <Link
                    href={`/${u.username}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <Avatar src={u.avatarUrl} name={u.username} size="md" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold">
                        {u.username}
                      </p>
                      {u.fullName ? (
                        <p className="truncate text-sm text-[var(--z-muted)]">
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
                    Remove
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </SettingsCard>
      </div>
    </SettingsPage>
  );
}
