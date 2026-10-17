"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { api } from "@/lib/api";
import {
  MsgKeys,
  clearInboxUnread,
  patchInboxFromMessage as patchCachedInbox,
  setCachedInbox,
  setCachedRequests,
} from "@/lib/message-cache";
import { CacheTTL, cachePeek, cachedQuery } from "@/lib/query-cache";
import {
  getRealtimeSocket,
  isRealtimeConnected,
  onRealtime,
} from "@/lib/socket";
import type { ChatMessage, InboxThread } from "@/lib/types";
import { useAuth } from "@/providers/auth-provider";
import { AppShell } from "@/components/layout/app-shell";
import { MessagesUiProvider } from "@/components/messages/messages-context";
import { NewGroupModal } from "@/components/messages/new-group-modal";
import { NewMessageModal } from "@/components/messages/new-message-modal";
import { Avatar } from "@/components/profile/avatar";

function formatTime(iso: string) {
  const d = new Date(iso);
  const diff = Date.now() - d.getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "now";
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

function previewForMessage(m: {
  type?: string;
  text: string | null;
  isOwn?: boolean;
}) {
  let body: string;
  if (m.type === "STORY_REPLY") {
    const reply = m.text?.trim();
    body = m.isOwn
      ? reply
        ? `Replied to their story: ${reply}`
        : "Replied to their story"
      : reply
        ? `Replied to your story: ${reply}`
        : "Replied to your story";
  } else if (m.type === "STORY_SHARE") {
    body = m.text?.trim() || "Shared a story";
  } else {
    body =
      m.text?.trim() ||
      (m.type === "IMAGE"
        ? "Photo"
        : m.type === "GIF"
          ? "GIF"
          : m.type === "VOICE"
            ? "Voice message"
            : m.type === "POST_SHARE"
              ? "Shared a post"
              : "Message");
  }
  return `${m.isOwn ? "You: " : ""}${body}`;
}

function NewMessageIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 20h9M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"
      />
    </svg>
  );
}

function SearchIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      className={className}
    >
      <circle cx="11" cy="11" r="6.5" />
      <path strokeLinecap="round" d="m16 16 4 4" />
    </svg>
  );
}

function InboxSkeleton() {
  return (
    <ul className="space-y-0.5 px-2 py-1" aria-hidden>
      {Array.from({ length: 8 }).map((_, i) => (
        <li key={i} className="flex items-center gap-3 px-2 py-2.5">
          <div className="z-skeleton h-12 w-12 !rounded-full" />
          <div className="min-w-0 flex-1 space-y-2">
            <div className="z-skeleton h-3 w-[45%]" />
            <div className="z-skeleton h-2.5 w-[75%]" />
          </div>
        </li>
      ))}
    </ul>
  );
}

function patchThreadFromMessage(
  threads: InboxThread[],
  conversationId: string,
  message: ChatMessage,
  viewerId: string,
  activeConversationId?: string,
): InboxThread[] {
  const idx = threads.findIndex((t) => t.id === conversationId);
  if (idx < 0) return threads;

  const isOwn = message.senderId === viewerId || Boolean(message.isOwn);
  const viewing = conversationId === activeConversationId;
  const next: InboxThread = {
    ...threads[idx],
    lastMessage: {
      id: message.id,
      type: message.type,
      text: previewForMessage({
        type: message.type,
        text: message.text,
        isOwn: false,
      }).replace(/^You: /, ""),
      createdAt:
        typeof message.createdAt === "string"
          ? message.createdAt
          : new Date(message.createdAt).toISOString(),
      senderId: message.senderId,
      isOwn,
    },
    updatedAt:
      typeof message.createdAt === "string"
        ? message.createdAt
        : new Date(message.createdAt).toISOString(),
    unread: isOwn || viewing ? false : true,
    unreadCount:
      isOwn || viewing
        ? 0
        : (threads[idx].unreadCount ?? 0) + 1,
  };

  const rest = threads.filter((_, i) => i !== idx);
  return [next, ...rest];
}

/** Instagram Direct–style inbox + chat stage, shared across /messages routes */
export function MessagesShell({
  activeConversationId,
  children,
  hideListOnMobile = false,
  initialComposeUsername = "",
}: {
  activeConversationId?: string;
  children: ReactNode;
  hideListOnMobile?: boolean;
  initialComposeUsername?: string;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [tab, setTab] = useState<"inbox" | "requests">("inbox");
  const [filter, setFilter] = useState<"all" | "unread">("all");
  const [query, setQuery] = useState("");
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [requestCount, setRequestCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [composeOpen, setComposeOpen] = useState(
    Boolean(initialComposeUsername),
  );
  const [composeTo, setComposeTo] = useState(initialComposeUsername);
  const [groupOpen, setGroupOpen] = useState(false);
  const [socketLive, setSocketLive] = useState(false);

  useEffect(() => {
    if (!initialComposeUsername) return;
    setComposeTo(initialComposeUsername);
    setComposeOpen(true);
  }, [initialComposeUsername]);

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      const silent = opts?.silent ?? false;
      if (!silent) setLoading(true);
      try {
        if (tab === "inbox") {
          const [rows, requests] = await Promise.all([
            cachedQuery(MsgKeys.inbox, () => api.listInbox(), {
              ttlMs: CacheTTL.inbox,
              staleWhileRevalidate: true,
            }),
            cachedQuery(
              MsgKeys.requests,
              () => api.listMessageRequests(),
              {
                ttlMs: CacheTTL.messageRequests,
                staleWhileRevalidate: true,
              },
            ).catch(() => [] as InboxThread[]),
          ]);
          setThreads(rows);
          setCachedInbox(rows);
          setRequestCount(requests.length);
          setCachedRequests(requests);
        } else {
          const rows = await cachedQuery(
            MsgKeys.requests,
            () => api.listMessageRequests(),
            {
              ttlMs: CacheTTL.messageRequests,
              staleWhileRevalidate: true,
            },
          );
          setThreads(rows);
          setRequestCount(rows.length);
          setCachedRequests(rows);
        }
      } catch {
        /* chat pane surfaces load errors */
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [tab],
  );

  useEffect(() => {
    if (!user) return;
    // Hydrate from localStorage after mount (no Date.now in render)
    const key = tab === "inbox" ? MsgKeys.inbox : MsgKeys.requests;
    const warm = cachePeek<InboxThread[]>(key);
    if (warm) {
      setThreads(warm);
      setLoading(false);
    } else {
      setThreads([]);
      setLoading(true);
    }
    const warmRequests = cachePeek<InboxThread[]>(MsgKeys.requests);
    if (warmRequests) setRequestCount(warmRequests.length);
    void load();
  }, [user?.id, load, tab, user]);

  const loadRef = useRef(load);
  loadRef.current = load;
  const activeIdRef = useRef(activeConversationId);
  activeIdRef.current = activeConversationId;
  const userIdRef = useRef(user?.id);
  userIdRef.current = user?.id;
  const tabRef = useRef(tab);
  tabRef.current = tab;

  // Fallback poll only when realtime is down
  useEffect(() => {
    if (!user?.id) return;
    const tick = () => {
      const live = isRealtimeConnected();
      setSocketLive(live);
      if (!live) void loadRef.current({ silent: true });
    };
    tick();
    const poll = window.setInterval(tick, 12_000);
    return () => window.clearInterval(poll);
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const sock = getRealtimeSocket();
    let timer: number | undefined;

    const scheduleRefresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void loadRef.current({ silent: true });
      }, 200);
    };

    const onNew = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        message?: ChatMessage;
      };
      if (!payload?.conversationId || !payload.message) {
        scheduleRefresh();
        return;
      }
      const uid = userIdRef.current;
      if (!uid) {
        scheduleRefresh();
        return;
      }
      setThreads((prev) => {
        const patched = patchThreadFromMessage(
          prev,
          payload.conversationId!,
          payload.message!,
          uid,
          activeIdRef.current,
        );
        // Unknown thread → full refresh
        if (patched === prev) {
          scheduleRefresh();
          return patched;
        }
        if (tabRef.current === "inbox") {
          setCachedInbox(patched);
        } else {
          patchCachedInbox(
            payload.conversationId!,
            payload.message!,
            uid,
            activeIdRef.current,
          );
        }
        return patched;
      });
    };

    const syncLive = () => setSocketLive(Boolean(getRealtimeSocket()?.connected));

    const offInbox = onRealtime("inbox:updated", scheduleRefresh);
    const offNew = onRealtime("message:new", onNew);
    const offConnect = onRealtime("connect", syncLive);
    const offDisconnect = onRealtime("disconnect", () => {
      setSocketLive(false);
      void loadRef.current({ silent: true });
    });
    sock?.connect();
    syncLive();

    return () => {
      offInbox();
      offNew();
      offConnect();
      offDisconnect();
      window.clearTimeout(timer);
    };
  }, [user?.id]);

  // Clear unread badge for the open conversation locally + cache
  useEffect(() => {
    if (!activeConversationId) return;
    setThreads((prev) => {
      const next = prev.map((t) =>
        t.id === activeConversationId
          ? { ...t, unread: false, unreadCount: 0 }
          : t,
      );
      if (tabRef.current === "inbox") setCachedInbox(next);
      else clearInboxUnread(activeConversationId);
      return next;
    });
  }, [activeConversationId]);

  const openCompose = useCallback((username = "") => {
    setComposeTo(username);
    setComposeOpen(true);
  }, []);

  const openGroup = useCallback(() => setGroupOpen(true), []);

  const uiValue = useMemo(
    () => ({ openCompose, openGroup }),
    [openCompose, openGroup],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return threads.filter((t) => {
      if (filter === "unread" && !t.unread && !(t.unreadCount > 0)) {
        return false;
      }
      if (!q) return true;
      const isGroup = t.kind === "GROUP";
      const name = isGroup
        ? t.title || "Group"
        : t.otherUser?.fullName?.trim() ||
          t.otherUser?.username ||
          "Chat";
      const username = t.otherUser?.username ?? "";
      const preview = t.lastMessage?.text ?? "";
      return (
        name.toLowerCase().includes(q) ||
        username.toLowerCase().includes(q) ||
        preview.toLowerCase().includes(q)
      );
    });
  }, [threads, query, filter]);

  if (!user) return null;

  return (
    <AppShell wide>
      <MessagesUiProvider value={uiValue}>
        <div className="z-msg-shell flex h-[calc(100dvh-64px)] min-h-0 w-full md:h-dvh">
          <section
            className={[
              "z-msg-inbox flex w-full flex-col border-r border-[var(--z-border)] bg-[var(--z-surface)] md:w-[360px] md:shrink-0 xl:w-[380px]",
              hideListOnMobile ? "hidden md:flex" : "flex",
            ].join(" ")}
          >
            <header className="flex h-14 shrink-0 items-center justify-between gap-3 px-4">
              <button
                type="button"
                className="min-w-0 truncate text-left text-lg font-semibold tracking-tight"
                onClick={() => router.push(`/${user.username}`)}
              >
                {user.username}
              </button>
              <div className="flex shrink-0 items-center gap-0.5">
                <button
                  type="button"
                  onClick={openGroup}
                  className="inline-flex h-9 items-center rounded-full px-2.5 text-xs font-medium text-[var(--z-muted)] transition-colors hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
                >
                  Group
                </button>
                <button
                  type="button"
                  onClick={() => openCompose()}
                  className="z-icon-btn !h-9 !w-9"
                  aria-label="New message"
                >
                  <NewMessageIcon className="h-5 w-5" />
                </button>
              </div>
            </header>

            <div className="shrink-0 px-3 pb-2">
              <label className="relative block">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--z-muted)]" />
                <input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search messages"
                  className="h-10 w-full rounded-full border border-[var(--z-border)] bg-[var(--z-surface-soft)] pl-9 pr-3 text-sm outline-none transition-[border-color,box-shadow] placeholder:text-[var(--z-muted)] focus:border-[var(--z-accent)] focus:bg-[var(--z-surface)] focus:shadow-[0_0_0_3px_var(--z-ring)]"
                  aria-label="Search conversations"
                />
              </label>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2 px-3 pb-3">
              <button
                type="button"
                onClick={() => setTab("inbox")}
                className="z-chip"
                data-active={tab === "inbox"}
              >
                Primary
              </button>
              <button
                type="button"
                onClick={() => setTab("requests")}
                className="z-chip"
                data-active={tab === "requests"}
              >
                Requests
                {requestCount > 0 && tab === "inbox" ? (
                  <span className="rounded-full bg-[var(--z-accent)] px-1.5 text-[10px] font-bold text-white">
                    {requestCount > 99 ? "99+" : requestCount}
                  </span>
                ) : null}
              </button>
              {tab === "inbox" ? (
                <button
                  type="button"
                  onClick={() =>
                    setFilter((f) => (f === "all" ? "unread" : "all"))
                  }
                  className="z-chip ml-auto"
                  data-active={filter === "unread"}
                >
                  Unread
                </button>
              ) : null}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pb-16 md:pb-0">
              {loading ? (
                <InboxSkeleton />
              ) : filtered.length === 0 ? (
                <div className="px-6 py-14 text-center">
                  <p className="text-sm font-medium text-[var(--z-text)]">
                    {query.trim()
                      ? "No matches"
                      : tab === "inbox"
                        ? filter === "unread"
                          ? "You're all caught up"
                          : "No messages yet"
                        : "No requests"}
                  </p>
                  <p className="mt-1 text-xs text-[var(--z-muted)]">
                    {query.trim()
                      ? "Try another name or preview text."
                      : tab === "inbox" && filter === "all"
                        ? "Send a private message to a friend or group."
                        : tab === "requests"
                          ? "Message requests from people you don’t follow show up here."
                          : null}
                  </p>
                  {tab === "inbox" && filter === "all" && !query.trim() ? (
                    <button
                      type="button"
                      onClick={() => openCompose()}
                      className="mt-4 inline-flex h-9 items-center rounded-full bg-[var(--z-accent)] px-4 text-sm font-semibold text-white hover:bg-[var(--z-accent-hover)]"
                    >
                      Send message
                    </button>
                  ) : null}
                </div>
              ) : (
                <ul>
                  {filtered.map((t) => {
                    const isGroup = t.kind === "GROUP";
                    const name = isGroup
                      ? t.title || "Group"
                      : t.otherUser?.fullName?.trim() ||
                        t.otherUser?.username ||
                        "Chat";
                    const avatarSrc = isGroup
                      ? t.members?.[0]?.avatarUrl ?? null
                      : t.otherUser?.avatarUrl ?? null;
                    const preview = t.lastMessage
                      ? previewForMessage({
                          type: t.lastMessage.type,
                          text: t.lastMessage.text,
                          isOwn: t.lastMessage.isOwn,
                        })
                      : "No messages yet";
                    const time = t.lastMessage
                      ? formatTime(t.lastMessage.createdAt)
                      : null;
                    const active = t.id === activeConversationId;
                    const unread = t.unread || (t.unreadCount ?? 0) > 0;

                    return (
                      <li key={t.id}>
                        <Link
                          href={`/messages/${t.id}`}
                          prefetch
                          className={[
                            "z-msg-thread flex items-center gap-3 px-3 py-2.5 transition-colors",
                            active
                              ? "bg-[var(--z-accent-soft)]"
                              : "hover:bg-[var(--z-hover)]",
                          ].join(" ")}
                        >
                          <div className="relative shrink-0">
                            <Avatar
                              src={avatarSrc}
                              name={name}
                              size="md"
                              className="!h-12 !w-12"
                            />
                            {unread ? (
                              <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-[var(--z-accent)] ring-2 ring-[var(--z-surface)]" />
                            ) : null}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-baseline justify-between gap-2">
                              <p
                                className={[
                                  "truncate text-sm leading-5",
                                  unread ? "font-semibold" : "font-medium",
                                ].join(" ")}
                              >
                                {name}
                                {isGroup ? (
                                  <span className="ml-1 text-xs font-normal text-[var(--z-muted)]">
                                    · {(t.members?.length ?? 0) || "group"}
                                  </span>
                                ) : null}
                                {tab === "requests" || t.status === "REQUESTED" ? (
                                  <span className="ml-1.5 rounded-full bg-[var(--z-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--z-accent)]">
                                    Request
                                  </span>
                                ) : null}
                              </p>
                              {time ? (
                                <span
                                  className={[
                                    "shrink-0 text-[11px]",
                                    unread
                                      ? "font-medium text-[var(--z-accent)]"
                                      : "text-[var(--z-muted)]",
                                  ].join(" ")}
                                >
                                  {time}
                                </span>
                              ) : null}
                            </div>
                            <div className="mt-0.5 flex items-center gap-2">
                              <p
                                className={[
                                  "min-w-0 flex-1 truncate text-[13px] leading-5",
                                  unread
                                    ? "text-[var(--z-text)]"
                                    : "text-[var(--z-muted)]",
                                ].join(" ")}
                              >
                                {preview}
                              </p>
                              {(t.unreadCount ?? 0) > 0 ? (
                                <span
                                  className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--z-accent)] px-1.5 text-[11px] font-medium text-white"
                                  title={`${t.unreadCount} unread`}
                                >
                                  {t.unreadCount > 99 ? "99+" : t.unreadCount}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {!socketLive ? (
              <div className="shrink-0 border-t border-[var(--z-border)] bg-[var(--z-surface-soft)] px-4 py-2 text-center text-[11px] font-medium text-[var(--z-muted)]">
                Connecting… Messages will send when you’re back online.
              </div>
            ) : (
              <footer className="hidden shrink-0 items-center gap-2 border-t border-[var(--z-border)] px-4 py-2 text-[11px] text-[var(--z-muted)] md:flex">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--z-success)]" />
                Live updates
              </footer>
            )}
          </section>

          <section className="flex min-w-0 flex-1 flex-col bg-[var(--z-bg)]">
            {children}
          </section>
        </div>

        <NewMessageModal
          open={composeOpen}
          initialUsername={composeTo}
          onClose={() => setComposeOpen(false)}
        />
        <NewGroupModal open={groupOpen} onClose={() => setGroupOpen(false)} />
      </MessagesUiProvider>
    </AppShell>
  );
}
