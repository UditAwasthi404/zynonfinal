"use client";

import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { MsgKeys, setCachedInbox } from "@/lib/message-cache";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { InboxThread, ProfileListUser } from "@/lib/types";
import { Modal } from "@/components/profile/modal";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import { UserRowSkeleton } from "@/components/ui/skeleton";
import { CheckIcon } from "@/components/ui/icons";

type PickRow =
  | { key: string; kind: "user"; username: string; label: string; avatarUrl: string | null }
  | { key: string; kind: "conversation"; conversationId: string; label: string; avatarUrl: string | null };

export function ShareStoryModal({
  open,
  storyId,
  onClose,
}: {
  open: boolean;
  storyId: string;
  onClose: () => void;
}) {
  const [rows, setRows] = useState<PickRow[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    setSelected(new Set());
    setNote("");
    setError(null);
    setDone(false);

    const buildRows = (
      suggestions: ProfileListUser[],
      inbox: InboxThread[],
    ) => {
      const map = new Map<string, PickRow>();
      for (const u of suggestions) {
        map.set(`u:${u.username}`, {
          key: `u:${u.username}`,
          kind: "user",
          username: u.username,
          label: u.fullName || u.username,
          avatarUrl: u.avatarUrl,
        });
      }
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
      return [...map.values()];
    };

    const warmInbox = cachePeek<InboxThread[]>(MsgKeys.inbox);
    const warmSuggestions = cachePeek<ProfileListUser[]>("suggestions:home");
    if (warmInbox || warmSuggestions) {
      setRows(buildRows(warmSuggestions ?? [], warmInbox ?? []));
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
        setRows(buildRows(suggestions, inbox));
      })
      .finally(() => setLoading(false));
  }, [open]);

  function toggle(key: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  async function onShare() {
    if (selected.size === 0 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const usernames: string[] = [];
      const conversationIds: string[] = [];
      for (const key of selected) {
        const row = rows.find((r) => r.key === key);
        if (!row) continue;
        if (row.kind === "user") usernames.push(row.username);
        else conversationIds.push(row.conversationId);
      }
      await api.shareStory({
        storyId,
        usernames,
        conversationIds,
        text: note.trim() || undefined,
      });
      setDone(true);
      window.setTimeout(onClose, 700);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not share");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="Send story" onClose={onClose} layer="story">
      <div className="space-y-3 p-4">
        {loading ? (
          <UserRowSkeleton count={5} />
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--z-muted)]">
            Follow people or start chats to share.
          </p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {rows.map((row) => {
              const on = selected.has(row.key);
              return (
                <li key={row.key}>
                  <button
                    type="button"
                    onClick={() => toggle(row.key)}
                    className={[
                      "flex w-full items-center gap-3 rounded-[var(--z-radius)] px-2 py-2 text-left transition-colors",
                      on
                        ? "bg-[var(--z-accent)]/15"
                        : "hover:bg-[var(--z-surface-soft)]",
                    ].join(" ")}
                  >
                    <Avatar
                      src={row.avatarUrl}
                      name={row.label}
                      size="sm"
                      className="!h-10 !w-10"
                    />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {row.label}
                    </span>
                    <span
                      className={[
                        "flex h-5 w-5 items-center justify-center rounded-full border text-[10px]",
                        on
                          ? "border-[var(--z-accent)] bg-[var(--z-accent)] text-[var(--z-ink-fg)]"
                          : "border-[var(--z-border)]",
                      ].join(" ")}
                    >
                      {on ? <CheckIcon size={12} aria-hidden /> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
        <input
          type="text"
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="Add a message…"
          maxLength={2200}
          className="w-full rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] px-3 py-2 text-sm outline-none focus:border-[var(--z-accent)]"
        />
        {error ? (
          <p className="text-sm text-[var(--z-danger)]">{error}</p>
        ) : null}
        {done ? (
          <p className="text-sm text-[var(--z-success,#22c55e)]">Sent!</p>
        ) : null}
        <Button
          type="button"
          disabled={selected.size === 0 || busy}
          onClick={() => void onShare()}
          className="w-full"
        >
          {busy ? "Sending…" : "Send"}
        </Button>
      </div>
    </Modal>
  );
}
