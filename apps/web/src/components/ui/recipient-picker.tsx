"use client";

import { useEffect, useMemo, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { MsgKeys, setCachedInbox } from "@/lib/message-cache";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { InboxThread, ProfileListUser } from "@/lib/types";
import { Modal } from "@/components/profile/modal";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { UserRowSkeleton } from "@/components/ui/skeleton";
import { CheckIcon } from "@/components/ui/icons";

export type RecipientRow =
  | {
      key: string;
      kind: "user";
      username: string;
      label: string;
      avatarUrl: string | null;
    }
  | {
      key: string;
      kind: "conversation";
      conversationId: string;
      label: string;
      avatarUrl: string | null;
    };

function rowFromUser(u: ProfileListUser): RecipientRow {
  return {
    key: `u:${u.username}`,
    kind: "user",
    username: u.username,
    label: u.fullName || u.username,
    avatarUrl: u.avatarUrl,
  };
}

function buildFromInbox(
  suggestions: ProfileListUser[],
  inbox: InboxThread[],
): RecipientRow[] {
  // Recent chats first (inbox order), then suggestions not already listed.
  const map = new Map<string, RecipientRow>();
  for (const t of inbox) {
    if (t.kind === "GROUP") {
      map.set(`c:${t.id}`, {
        key: `c:${t.id}`,
        kind: "conversation",
        conversationId: t.id,
        label: t.title || "Group",
        avatarUrl: t.members?.[0]?.avatarUrl ?? null,
      });
    } else if (t.otherUser) {
      map.set(`u:${t.otherUser.username}`, {
        key: `u:${t.otherUser.username}`,
        kind: "user",
        username: t.otherUser.username,
        label: t.otherUser.fullName || t.otherUser.username,
        avatarUrl: t.otherUser.avatarUrl,
      });
    }
  }
  for (const u of suggestions) {
    const key = `u:${u.username}`;
    if (!map.has(key)) map.set(key, rowFromUser(u));
  }
  return [...map.values()];
}

export function RecipientPicker({
  open,
  title,
  confirmLabel = "Send",
  onClose,
  onConfirm,
  allowNote = false,
  extraActions,
  peopleOnly = false,
  layer,
}: {
  open: boolean;
  title: string;
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: (payload: {
    usernames: string[];
    conversationIds: string[];
    note: string;
  }) => Promise<void>;
  allowNote?: boolean;
  /** Shown in the footer while nobody is selected (e.g. Copy link). */
  extraActions?: React.ReactNode;
  /** Hide group chats (e.g. snaps go to people only). */
  peopleOnly?: boolean;
  /** Raise above full-screen overlays such as the capture studio. */
  layer?: "default" | "story";
}) {
  const [baseRows, setBaseRows] = useState<RecipientRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [query, setQuery] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [remoteHits, setRemoteHits] = useState<ProfileListUser[]>([]);

  useEffect(() => {
    if (!open) return;
    setSelected(new Set());
    setQuery("");
    setNote("");
    setError(null);
    setRemoteHits([]);

    const warmInbox = cachePeek<InboxThread[]>(MsgKeys.inbox);
    const warmSuggestions = cachePeek<ProfileListUser[]>("suggestions:home");
    if (warmInbox || warmSuggestions) {
      setBaseRows(buildFromInbox(warmSuggestions ?? [], warmInbox ?? []));
      setLoading(false);
    } else {
      setLoading(true);
    }

    void Promise.all([
      cachedQuery("suggestions:home", () => api.suggestions(), {
        ttlMs: CacheTTL.suggestions,
        staleWhileRevalidate: true,
      }).catch(() => [] as ProfileListUser[]),
      cachedQuery(MsgKeys.inbox, () => api.listInbox(), {
        ttlMs: CacheTTL.inbox,
        staleWhileRevalidate: true,
      }).catch(() => [] as InboxThread[]),
    ])
      .then(([suggestions, inbox]) => {
        setCachedInbox(inbox);
        setBaseRows(buildFromInbox(suggestions, inbox));
      })
      .finally(() => setLoading(false));
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const term = query.trim();
    if (term.length < 1) {
      setRemoteHits([]);
      return;
    }
    const t = window.setTimeout(() => {
      void api
        .searchProfiles(term)
        .then(setRemoteHits)
        .catch(() => setRemoteHits([]));
    }, 200);
    return () => window.clearTimeout(t);
  }, [query, open]);

  const byKey = useMemo(() => {
    const map = new Map<string, RecipientRow>();
    for (const r of baseRows) map.set(r.key, r);
    for (const u of remoteHits) map.set(`u:${u.username}`, rowFromUser(u));
    return map;
  }, [baseRows, remoteHits]);

  const list = useMemo(() => {
    const all = [...byKey.values()].filter(
      (r) => !peopleOnly || r.kind === "user",
    );
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (r) =>
        r.label.toLowerCase().includes(q) ||
        (r.kind === "user" && r.username.toLowerCase().includes(q)),
    );
  }, [byKey, query, peopleOnly]);

  const chips = useMemo(
    () =>
      [...selected]
        .map((k) => byKey.get(k))
        .filter((r): r is RecipientRow => Boolean(r)),
    [selected, byKey],
  );

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function submit() {
    if (selected.size === 0 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const usernames: string[] = [];
      const conversationIds: string[] = [];
      for (const key of selected) {
        const row = byKey.get(key);
        if (!row) continue;
        if (row.kind === "user") usernames.push(row.username);
        else conversationIds.push(row.conversationId);
      }
      await onConfirm({ usernames, conversationIds, note: note.trim() });
      onClose();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={title} onClose={onClose} size="lg" layer={layer}>
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="shrink-0 space-y-3 border-b border-[var(--z-border)] px-4 py-3">
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search people"
            className="z-search-field !h-11 !shadow-none"
            aria-label="Search recipients"
            autoFocus
          />
          {chips.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {chips.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => toggle(c.key)}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[var(--z-accent-soft)] px-2.5 py-1 text-xs font-semibold text-[var(--z-accent-text)]"
                >
                  {c.label}
                  <span aria-hidden>×</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2 sm:max-h-[min(56vh,420px)]">
          {loading ? (
            <UserRowSkeleton count={6} />
          ) : list.length === 0 ? (
            <p className="px-3 py-10 text-center text-sm text-[var(--z-muted)]">
              {query.trim()
                ? "No matches. Try another name."
                : "Search for someone to send this to."}
            </p>
          ) : (
            <ul className="space-y-0.5">
              {list.map((r) => {
                const on = selected.has(r.key);
                return (
                  <li key={r.key}>
                    <button
                      type="button"
                      onClick={() => toggle(r.key)}
                      className={[
                        "flex w-full items-center gap-3 rounded-[var(--z-radius)] px-3 py-2.5 text-left transition-colors",
                        on
                          ? "bg-[var(--z-accent-tint)]"
                          : "hover:bg-[var(--z-hover)]",
                      ].join(" ")}
                    >
                      <Avatar
                        src={r.avatarUrl}
                        name={r.label}
                        size="sm"
                        className="!h-10 !w-10"
                      />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">
                        {r.label}
                        {r.kind === "conversation" ? (
                          <span className="ml-1 text-xs font-normal text-[var(--z-muted)]">
                            Group
                          </span>
                        ) : (
                          <span className="mt-0.5 block truncate text-xs font-normal text-[var(--z-muted)]">
                            @{r.username}
                          </span>
                        )}
                      </span>
                      <span
                        className={[
                          "flex h-5 w-5 items-center justify-center rounded-full border text-[10px]",
                          on
                            ? "border-[var(--z-accent)] bg-[var(--z-accent)] text-[var(--z-ink-fg)]"
                            : "border-[var(--z-border)]",
                        ].join(" ")}
                        aria-hidden
                      >
                        {on ? <CheckIcon size={12} aria-hidden /> : null}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="shrink-0 space-y-3 border-t border-[var(--z-border)] px-4 py-3">
          {allowNote ? (
            <input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              maxLength={2200}
              placeholder="Write a message…"
              className="h-10 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] bg-[var(--z-bg)] px-3 text-sm outline-none focus:border-[var(--z-accent)] focus:ring-2 focus:ring-[var(--z-ring)]"
            />
          ) : null}
          {error ? (
            <p className="text-sm text-[var(--z-danger)]">{error}</p>
          ) : null}
          {extraActions && selected.size === 0 ? (
            <div className="flex gap-2">{extraActions}</div>
          ) : null}
          <Button
            className="w-full"
            disabled={selected.size === 0 || busy}
            onClick={() => void submit()}
          >
            {busy
              ? "Sending…"
              : selected.size
                ? `${confirmLabel} to ${selected.size}`
                : confirmLabel}
          </Button>
        </div>
      </div>
    </Modal>
  );
}
