"use client";

import { useT } from "@/lib/i18n";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { ApiError, api } from "@/lib/api";
import type { CloseFriendList, ListedUser } from "@/lib/types";
import { Avatar } from "@/components/profile/avatar";
import { SettingsPage, SettingsCard } from "@/components/settings/settings-page";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { UserRowSkeleton } from "@/components/ui/skeleton";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Spinner } from "@/components/ui/spinner";
import { toast } from "@/components/ui/toaster";
import { StarIcon } from "@/components/ui/icons";

const CF_GREEN = "#0b7a2e";

function message(err: unknown, fallback: string) {
  return err instanceof ApiError ? err.message : fallback;
}

function StarBadge() {
  return (
    <span
      aria-hidden
      className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] text-white"
      style={{ background: CF_GREEN }}
    >
      <StarIcon size={11} filled aria-hidden />
    </span>
  );
}

export default function CloseFriendsPage() {
  const t = useT();
  const [lists, setLists] = useState<CloseFriendList[]>([]);
  const [activeListId, setActiveListId] = useState<string | null>(null);
  const [users, setUsers] = useState<ListedUser[]>([]);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ListedUser[]>([]);
  const [searchedQ, setSearchedQ] = useState("");
  const [filter, setFilter] = useState("");
  const [newListName, setNewListName] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadedListId, setLoadedListId] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<CloseFriendList | null>(null);
  const searchSeq = useRef(0);

  const loadLists = useCallback(async () => {
    const rows = await api.listCloseFriendLists();
    setLists(rows);
    setActiveListId((prev) =>
      prev && rows.some((r) => r.id === prev) ? prev : (rows[0]?.id ?? null),
    );
    return rows;
  }, []);

  useEffect(() => {
    void loadLists()
      .catch((err) => setError(message(err, "Failed to load")))
      .finally(() => setLoading(false));
  }, [loadLists]);

  useEffect(() => {
    if (!activeListId) return;
    let alive = true;
    api
      .listCloseFriends(activeListId)
      .then((rows) => {
        if (!alive) return;
        setUsers(rows);
        setLoadedListId(activeListId);
      })
      .catch((err) => alive && setError(message(err, "Failed to load members")));
    return () => {
      alive = false;
    };
  }, [activeListId]);

  // Debounced people search for the picker.
  useEffect(() => {
    const q = query.trim().replace(/^@/, "");
    const seq = ++searchSeq.current;
    if (!q) return;
    const t = window.setTimeout(() => {
      api
        .searchProfiles(q)
        .then((rows) => rows.slice(0, 8))
        .catch(() => [] as ListedUser[])
        .then((rows) => {
          if (seq !== searchSeq.current) return;
          setResults(rows);
          setSearchedQ(q);
        });
    }, 220);
    return () => window.clearTimeout(t);
  }, [query]);

  const cleanQ = query.trim().replace(/^@/, "");
  const searching = Boolean(cleanQ) && searchedQ !== cleanQ;
  const membersLoading = Boolean(activeListId) && loadedListId !== activeListId;
  const memberIds = useMemo(() => new Set(users.map((u) => u.id)), [users]);

  const bumpCount = (listId: string, delta: number) =>
    setLists((prev) =>
      prev.map((l) =>
        l.id === listId
          ? { ...l, membersCount: Math.max(0, l.membersCount + delta) }
          : l,
      ),
    );

  async function add(u: ListedUser, restoring = false) {
    if (!activeListId || (!restoring && memberIds.has(u.id))) return;
    setBusy(u.username);
    setError(null);
    setUsers((prev) => [u, ...prev]);
    bumpCount(activeListId, 1);
    try {
      await api.addCloseFriend(u.username, activeListId);
    } catch (err) {
      setUsers((prev) => prev.filter((row) => row.id !== u.id));
      bumpCount(activeListId, -1);
      setError(message(err, "Couldn’t add"));
    } finally {
      setBusy(null);
    }
  }

  async function remove(u: ListedUser) {
    if (!activeListId) return;
    setBusy(u.username);
    setError(null);
    const before = users;
    setUsers((prev) => prev.filter((row) => row.id !== u.id));
    bumpCount(activeListId, -1);
    try {
      await api.removeCloseFriend(u.username, activeListId);
      toast.undo(`Removed ${u.username}`, () => void add(u, true));
    } catch (err) {
      setUsers(before);
      bumpCount(activeListId, 1);
      setError(message(err, "Couldn’t remove"));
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
      toast.success(`Created “${name}”`);
    } catch (err) {
      setError(message(err, "Could not create list"));
    } finally {
      setBusy(null);
    }
  }

  async function deleteList(list: CloseFriendList) {
    setBusy(list.id);
    setError(null);
    try {
      await api.deleteCloseFriendList(list.id);
      setActiveListId(null);
      await loadLists();
      toast.success(`Deleted “${list.name}”`);
    } catch (err) {
      setError(message(err, "Could not delete list"));
    } finally {
      setBusy(null);
      setConfirmDelete(null);
    }
  }

  const active = lists.find((l) => l.id === activeListId);
  const f = filter.trim().toLowerCase();
  const shown = f
    ? users.filter(
        (u) =>
          u.username.toLowerCase().includes(f) ||
          (u.fullName ?? "").toLowerCase().includes(f),
      )
    : users;

  return (
    <SettingsPage
      title="Close Friends"
      description="Only people on a list can see the Close Friends stories you share to it. They aren’t notified when you add or remove them."
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Lists">
          {lists.map((l) => (
            <button
              key={l.id}
              type="button"
              role="tab"
              aria-selected={activeListId === l.id}
              onClick={() => setActiveListId(l.id)}
              className={[
                "z-press inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition",
                activeListId === l.id
                  ? "bg-[var(--z-text)] text-[var(--z-bg)]"
                  : "border border-[var(--z-border)] text-[var(--z-muted)] hover:text-[var(--z-text)]",
              ].join(" ")}
            >
              {l.name}
              <span className="tabular-nums opacity-70">{l.membersCount}</span>
            </button>
          ))}
        </div>

        <form onSubmit={createList} className="flex gap-2">
          <Input
            value={newListName}
            onChange={(e) => setNewListName(e.target.value)}
            placeholder="New list name"
            aria-label="New list name"
            maxLength={40}
            className="flex-1"
          />
          <Button
            type="submit"
            variant="secondary"
            disabled={busy === "list" || !newListName.trim()}
          >
            {t("Create list")}
          </Button>
        </form>

        <SettingsCard>
          <div className="space-y-2 p-3">
            <label htmlFor="cf-search" className="flex items-center gap-2 text-[13px] font-semibold">
              <StarBadge />
              Add people{active ? ` to ${active.name}` : ""}
            </label>
            <div className="relative">
              <Input
                id="cf-search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name or username"
                autoComplete="off"
                role="combobox"
                aria-expanded={Boolean(cleanQ) && results.length > 0}
                aria-controls="cf-results"
              />
              {searching ? (
                <span className="absolute right-3 top-1/2 -translate-y-1/2">
                  <Spinner size="sm" />
                </span>
              ) : null}
            </div>
            {cleanQ ? (
              <ul id="cf-results" role="listbox" aria-label="Search results" className="z-fade-in">
                {!searching && results.length === 0 ? (
                  <li className="px-1 py-3 text-[13px] text-[var(--z-muted)]">
                    {t("No people found.")}
                  </li>
                ) : null}
                {results.map((u) => {
                  const member = memberIds.has(u.id);
                  return (
                    <li
                      key={u.id}
                      role="option"
                      aria-selected={member}
                      className="flex items-center gap-3 rounded-xl px-1 py-2"
                    >
                      <Avatar src={u.avatarUrl} name={u.username} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{u.username}</p>
                        {u.fullName ? (
                          <p className="truncate text-xs text-[var(--z-muted)]">{u.fullName}</p>
                        ) : null}
                      </div>
                      <Button
                        variant={member ? "secondary" : "primary"}
                        className="h-8 px-3 text-xs"
                        disabled={!activeListId || busy === u.username}
                        aria-label={member ? `Remove ${u.username}` : `Add ${u.username}`}
                        onClick={() => void (member ? remove(u) : add(u))}
                      >
                        {member ? "Added" : "Add"}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            ) : null}
          </div>
        </SettingsCard>

        {error ? (
          <p role="alert" className="text-sm text-[var(--z-danger)]">
            {error}
          </p>
        ) : null}

        <SettingsCard>
          <div className="flex items-center justify-between gap-3 border-b border-[var(--z-border)] px-4 py-3">
            <p className="text-[13px] font-semibold">
              {active ? active.name : "List"} ·{" "}
              <span className="tabular-nums text-[var(--z-muted)]">
                {users.length} {users.length === 1 ? "person" : "people"}
              </span>
            </p>
            {users.length > 6 ? (
              <Input
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Filter"
                aria-label="Filter members"
                className="h-8 max-w-[160px] text-xs"
              />
            ) : null}
          </div>
          {loading || membersLoading ? (
            <UserRowSkeleton count={4} />
          ) : shown.length === 0 ? (
            <p className="px-4 py-8 text-center text-sm text-[var(--z-muted)]">
              {f ? "No matches." : "Search above to add people to this list."}
            </p>
          ) : (
            <ul>
              {shown.map((u) => (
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
                      <p className="truncate text-sm font-semibold">{u.username}</p>
                      {u.fullName ? (
                        <p className="truncate text-sm text-[var(--z-muted)]">{u.fullName}</p>
                      ) : null}
                    </div>
                  </Link>
                  <Button
                    variant="secondary"
                    className="h-8 px-3 text-xs"
                    disabled={busy === u.username}
                    aria-label={`Remove ${u.username}`}
                    onClick={() => void remove(u)}
                  >
                    {t("Remove")}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </SettingsCard>

        {active && active.name !== "Close Friends" ? (
          <button
            type="button"
            className="text-xs font-semibold text-[var(--z-danger)] underline-offset-2 hover:underline"
            disabled={busy === active.id}
            onClick={() => setConfirmDelete(active)}
          >
            Delete “{active.name}”
          </button>
        ) : null}
      </div>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Delete “${confirmDelete?.name ?? ""}”?`}
        description="Stories already shared to this list stay visible to its members until they expire."
        confirmLabel="Delete"
        tone="danger"
        busy={Boolean(confirmDelete && busy === confirmDelete.id)}
        onCancel={() => setConfirmDelete(null)}
        onConfirm={() => confirmDelete && void deleteList(confirmDelete)}
      />
    </SettingsPage>
  );
}
