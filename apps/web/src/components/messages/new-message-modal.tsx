"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ApiError, api } from "@/lib/api";
import { MsgKeys } from "@/lib/message-cache";
import { cacheInvalidate, cachePeek } from "@/lib/query-cache";
import type { InboxThread, ProfileListUser } from "@/lib/types";
import { Modal } from "@/components/profile/modal";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";

export function NewMessageModal({
  open,
  onClose,
  initialUsername = "",
}: {
  open: boolean;
  onClose: () => void;
  initialUsername?: string;
}) {
  const router = useRouter();
  const [username, setUsername] = useState(initialUsername);
  const [text, setText] = useState("");
  const [results, setResults] = useState<ProfileListUser[]>([]);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<ProfileListUser | null>(null);
  const [inbox, setInbox] = useState<InboxThread[]>([]);

  useEffect(() => {
    if (!open) return;
    setUsername(initialUsername);
    setText("");
    setError(null);
    setBusy(false);
    setResults([]);
    setPicked(null);
    setInbox(cachePeek<InboxThread[]>(MsgKeys.inbox) ?? []);
  }, [open, initialUsername]);

  // 1:1 threads you already have, for "Suggested" and jumping straight in.
  const dmThreads = inbox.filter((t) => t.kind !== "GROUP" && t.otherUser);
  const pickedName = (picked?.username ?? username)
    .trim()
    .replace(/^@/, "")
    .toLowerCase();
  const existing = pickedName
    ? dmThreads.find((t) => t.otherUser?.username.toLowerCase() === pickedName)
    : undefined;

  function pick(u: ProfileListUser) {
    setPicked(u);
    setUsername(u.username);
    setResults([]);
  }

  useEffect(() => {
    if (!open) return;
    const term = username.trim().replace(/^@/, "");
    if (term.length < 1 || picked) {
      setResults([]);
      setSearching(false);
      return;
    }
    const t = window.setTimeout(() => {
      setSearching(true);
      void api
        .searchProfiles(term)
        .then(setResults)
        .catch(() => setResults([]))
        .finally(() => setSearching(false));
    }, 200);
    return () => window.clearTimeout(t);
  }, [username, open, picked]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const to = (picked?.username ?? username).trim().replace(/^@/, "").toLowerCase();
    const body = text.trim();
    if (!to) return;
    if (!body) {
      // No message typed: open the existing chat instead of sending nothing.
      if (existing) {
        onClose();
        router.push(`/messages/${existing.id}`);
      }
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const msg = await api.sendMessage(to, body);
      cacheInvalidate(MsgKeys.inbox);
      onClose();
      if (msg.conversationId) {
        router.push(`/messages/${msg.conversationId}`);
      } else {
        router.refresh();
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title="New message" onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-col">
        <div className="flex items-center gap-3 border-b border-[var(--z-border)] px-4 py-3">
          <span className="text-sm font-semibold">To:</span>
          {picked ? (
            <button
              type="button"
              onClick={() => {
                setPicked(null);
                setUsername("");
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--z-accent-soft)] px-2.5 py-1 text-xs font-medium text-[var(--z-accent-text)]"
            >
              @{picked.username} ×
            </button>
          ) : (
            <input
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Search people…"
              autoFocus
              autoComplete="off"
              className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-[var(--z-muted)]"
            />
          )}
        </div>

        {!picked && username.trim() ? (
          <ul className="max-h-40 overflow-y-auto border-b border-[var(--z-border)]">
            {searching ? (
              <li className="px-4 py-3 text-xs text-[var(--z-muted)]">
                Searching…
              </li>
            ) : results.length === 0 ? (
              <li className="px-4 py-3 text-xs text-[var(--z-muted)]">
                No people found
              </li>
            ) : (
              results.map((u) => (
                <li key={u.id}>
                  <button
                    type="button"
                    onClick={() => pick(u)}
                    className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-[var(--z-hover)]"
                  >
                    <Avatar
                      src={u.avatarUrl}
                      name={u.fullName || u.username}
                      size="sm"
                      className="!h-9 !w-9"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">
                        {u.fullName || u.username}
                      </p>
                      <p className="truncate text-xs text-[var(--z-muted)]">
                        @{u.username}
                      </p>
                    </div>
                  </button>
                </li>
              ))
            )}
          </ul>
        ) : null}

        {!picked && !username.trim() && dmThreads.length > 0 ? (
          <div className="max-h-56 overflow-y-auto border-b border-[var(--z-border)] py-1">
            <p className="px-4 pb-1 pt-2 text-xs font-semibold text-[var(--z-muted)]">
              Suggested
            </p>
            <ul>
              {dmThreads.slice(0, 8).map((t) => {
                const u = t.otherUser;
                if (!u) return null;
                return (
                  <li key={t.id}>
                    <button
                      type="button"
                      onClick={() =>
                        pick({
                          id: u.id,
                          username: u.username,
                          fullName: u.fullName,
                          avatarUrl: u.avatarUrl,
                          isFollowing: false,
                          isOwnProfile: false,
                        })
                      }
                      className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-[var(--z-hover)]"
                    >
                      <Avatar
                        src={u.avatarUrl}
                        name={u.fullName || u.username}
                        size="sm"
                        className="!h-9 !w-9"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium">
                          {u.fullName || u.username}
                        </p>
                        <p className="truncate text-xs text-[var(--z-muted)]">
                          @{u.username}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ) : null}

        <div className="px-4 py-3">
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder={existing ? "Message… (optional)" : "Write your first message…"}
            maxLength={2200}
            rows={4}
            className="w-full resize-none bg-transparent text-sm outline-none placeholder:text-[var(--z-muted)]"
          />
          {error ? (
            <p className="mt-2 text-sm text-[var(--z-danger)]">{error}</p>
          ) : null}
        </div>
        <div className="border-t border-[var(--z-border)] px-4 py-3">
          <Button
            type="submit"
            className="h-9 w-full text-sm"
            disabled={busy || !pickedName || (!text.trim() && !existing)}
          >
            {busy ? "Sending…" : !text.trim() && existing ? "Chat" : "Send"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
