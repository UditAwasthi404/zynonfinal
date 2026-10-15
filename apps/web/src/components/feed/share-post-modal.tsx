"use client";

import { useEffect, useState } from "react";
import { ApiError, api } from "@/lib/api";
import { MsgKeys, setCachedInbox } from "@/lib/message-cache";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import type { InboxThread, ProfileListUser } from "@/lib/types";
import { Modal } from "@/components/profile/modal";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";

type PickRow =
  | { key: string; kind: "user"; username: string; label: string; avatarUrl: string | null }
  | { key: string; kind: "conversation"; conversationId: string; label: string; avatarUrl: string | null };

export function SharePostModal({
  open,
  postId,
  onClose,
}: {
  open: boolean;
  postId: string;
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
      await api.sharePost({
        postId,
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
    <Modal open={open} title="Share post" onClose={onClose}>
      <div className="space-y-3 p-4">
        {loading ? (
          <p className="py-8 text-center text-sm text-[var(--z-muted)]">
            Loading…
          </p>
        ) : rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-[var(--z-muted)]">
            Follow people or start chats to share.
          </p>
        ) : (
          <ul className="max-h-64 space-y-1 overflow-y-auto">
            {rows.map((r) => {
              const on = selected.has(r.key);
              return (
                <li key={r.key}>
                  <button
                    type="button"
                    onClick={() => toggle(r.key)}
                    className={[
                      "flex w-full items-center gap-3 rounded-[var(--z-radius-sm)] px-2 py-2 text-left",
                      on ? "bg-[var(--z-accent-soft)]" : "hover:bg-[var(--z-hover)]",
                    ].join(" ")}
                  >
                    <Avatar src={r.avatarUrl} name={r.label} size="sm" className="!h-9 !w-9" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">
                      {r.label}
                      {r.kind === "conversation" ? (
                        <span className="ml-1 text-xs font-normal text-[var(--z-muted)]">
                          Group
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={[
                        "h-5 w-5 rounded-full border",
                        on
                          ? "border-[var(--z-accent)] bg-[var(--z-accent)]"
                          : "border-[var(--z-border)]",
                      ].join(" ")}
                    />
                  </button>
                </li>
              );
            })}
          </ul>
        )}

        <input
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={2200}
          placeholder="Write a message…"
          className="h-10 w-full rounded-[var(--z-radius-sm)] border border-[var(--z-border)] px-3 text-sm outline-none focus:border-[var(--z-accent)]"
        />

        {error ? (
          <p className="text-sm text-[var(--z-danger)]">{error}</p>
        ) : done ? (
          <p className="text-sm text-[var(--z-accent)]">Sent!</p>
        ) : null}

        <Button
          className="w-full"
          disabled={selected.size === 0 || busy}
          onClick={() => void onShare()}
        >
          {busy ? "Sharing…" : `Share${selected.size ? ` (${selected.size})` : ""}`}
        </Button>
      </div>
    </Modal>
  );
}
