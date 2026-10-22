"use client";

import { getLocale, translate, useT } from "@/lib/i18n";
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
  publishUnread,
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
import {
  LazyNewGroupModal as NewGroupModal,
  LazyNewMessageModal as NewMessageModal,
} from "@/components/lazy-modals";
import { Avatar } from "@/components/profile/avatar";
import { EmptyState } from "@/components/ui/empty-state";
import { EmptyIcon } from "@/components/ui/empty-icon";
import { useCall } from "@/providers/call-provider";
import { InboxMapWidget } from "@/components/messages/inbox-map-widget";
import { InboxNotesWidget } from "@/components/messages/inbox-notes-widget";
import { toast } from "@/components/ui/toaster";
import { CameraIcon } from "@/components/ui/icons";
import { CaptureStudio } from "@/components/capture/capture-studio";
import { useContextMenu, type ContextMenuItem } from "@/components/ui/context-menu";
import { StreakBadge } from "./streak-badge";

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

function L(text: string) {
  return translate(getLocale(), text);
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
        : L("Replied to their story")
      : reply
        ? `Replied to your story: ${reply}`
        : L("Replied to your story");
  } else if (m.type === "STORY_SHARE") {
    body = m.text?.trim() || L("Shared a story");
  } else {
    if (m.type === "MUSIC") {
      body = (() => {
        const raw = m.text?.trim();
        if (!raw) return L("Music");
        try {
          const o = JSON.parse(raw) as { title?: string; artist?: string };
          if (o?.title) {
            return o.artist ? `${o.title} · ${o.artist}` : o.title;
          }
        } catch {
          /* encrypted / unknown — avoid leaking ciphertext */
        }
        return L("Music");
      })();
    } else {
      body =
        m.text?.trim() ||
        (m.type === "IMAGE"
          ? L("Photo")
          : m.type === "GIF"
            ? "GIF"
            : m.type === "VOICE"
              ? L("Voice message")
              : m.type === "POST_SHARE"
                ? L("Shared a post")
                : L("Message"));
    }
  }
  return `${m.isOwn ? L("You: ") : ""}${body}`;
}

const DRAFT_PREFIX = "zynon.draft.";

function draftKeyFor(conversationId: string) {
  return `${DRAFT_PREFIX}${conversationId}`;
}

function readDraft(conversationId: string): string {
  try {
    return window.localStorage.getItem(draftKeyFor(conversationId))?.trim() ?? "";
  } catch {
    return "";
  }
}

function isMuted(mutedUntil?: string | null) {
  if (!mutedUntil) return false;
  return new Date(mutedUntil).getTime() > Date.now();
}

function sortInboxThreads(threads: InboxThread[]): InboxThread[] {
  return [...threads].sort((a, b) => {
    const ap = a.pinnedAt ? new Date(a.pinnedAt).getTime() : 0;
    const bp = b.pinnedAt ? new Date(b.pinnedAt).getTime() : 0;
    if (ap && bp) return bp - ap;
    if (ap) return -1;
    if (bp) return 1;
    const at = new Date(a.updatedAt || a.lastMessage?.createdAt || 0).getTime();
    const bt = new Date(b.updatedAt || b.lastMessage?.createdAt || 0).getTime();
    return bt - at;
  });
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

function PinIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
    >
      <path d="M16 12V4h1V2H7v2h1v8l-2 2v2h5.2v6h1.6v-6H18v-2l-2-2z" />
    </svg>
  );
}

function MuteIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M13.5 4.5 9 8H5v8h4l4.5 3.5V4.5zM17 9l4 6M21 9l-4 6"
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

function ArchiveIcon({ className = "" }: { className?: string }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      className={className}
    >
      <rect x="3" y="4" width="18" height="4" rx="1" />
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5 8v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8M10 12h4"
      />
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
  return sortInboxThreads([next, ...rest]);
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
  const t = useT();
  const [tab, setTab] = useState<"inbox" | "requests">("inbox");
  const [filter, setFilter] = useState<"all" | "unread" | "pinned" | "groups">("all");
  const [query, setQuery] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [threads, setThreads] = useState<InboxThread[]>([]);
  const [requestCount, setRequestCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [composeOpen, setComposeOpen] = useState(
    Boolean(initialComposeUsername),
  );
  const [composeTo, setComposeTo] = useState(initialComposeUsername);
  const [groupOpen, setGroupOpen] = useState(false);
  const [snapOpen, setSnapOpen] = useState(false);
  const [socketLive, setSocketLive] = useState(false);
  const [typingById, setTypingById] = useState<Record<string, boolean>>({});
  const [draftsById, setDraftsById] = useState<Record<string, string>>({});
  const typingClearById = useRef<Record<string, number>>({});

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
          const sorted = sortInboxThreads(rows);
          setThreads(sorted);
          setCachedInbox(sorted);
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
      setThreads(sortInboxThreads(warm));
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

    const onTyping = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        userId?: string;
        typing?: boolean;
      };
      if (!payload?.conversationId) return;
      if (payload.userId && payload.userId === userIdRef.current) return;
      const id = payload.conversationId;
      const prevTimer = typingClearById.current[id];
      if (prevTimer) window.clearTimeout(prevTimer);
      setTypingById((prev) => {
        if (!payload.typing) {
          if (!prev[id]) return prev;
          const next = { ...prev };
          delete next[id];
          return next;
        }
        return { ...prev, [id]: true };
      });
      if (payload.typing) {
        typingClearById.current[id] = window.setTimeout(() => {
          setTypingById((prev) => {
            if (!prev[id]) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
          });
          delete typingClearById.current[id];
        }, 3000);
      } else {
        delete typingClearById.current[id];
      }
    };

    const onThreadUpdated = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        patch?: {
          mutedUntil?: string | null;
          pinnedAt?: string | null;
          archivedAt?: string | null;
        };
      };
      if (!payload?.conversationId || !payload.patch) {
        scheduleRefresh();
        return;
      }
      setThreads((prev) => {
        const idx = prev.findIndex((t) => t.id === payload.conversationId);
        if (idx < 0) {
          scheduleRefresh();
          return prev;
        }
        const archivedAt = payload.patch!.archivedAt;
        if (archivedAt) {
          const next = prev.filter((t) => t.id !== payload.conversationId);
          if (tabRef.current === "inbox") setCachedInbox(next);
          return next;
        }
        const next = sortInboxThreads(
          prev.map((t) =>
            t.id === payload.conversationId
              ? {
                  ...t,
                  mutedUntil:
                    payload.patch!.mutedUntil !== undefined
                      ? payload.patch!.mutedUntil
                      : t.mutedUntil,
                  pinnedAt:
                    payload.patch!.pinnedAt !== undefined
                      ? payload.patch!.pinnedAt
                      : t.pinnedAt,
                  archivedAt:
                    payload.patch!.archivedAt !== undefined
                      ? payload.patch!.archivedAt
                      : t.archivedAt,
                }
              : t,
          ),
        );
        if (tabRef.current === "inbox") setCachedInbox(next);
        return next;
      });
    };

    const offInbox = onRealtime("inbox:updated", scheduleRefresh);
    const offNew = onRealtime("message:new", onNew);
    const offTyping = onRealtime("typing", onTyping);
    const offThread = onRealtime("thread:updated", onThreadUpdated);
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
      offTyping();
      offThread();
      offConnect();
      offDisconnect();
      window.clearTimeout(timer);
      for (const t of Object.values(typingClearById.current)) {
        window.clearTimeout(t);
      }
      typingClearById.current = {};
    };
  }, [user?.id]);

  // Draft previews for inbox rows (same keys as chat-composer)
  useEffect(() => {
    const syncDrafts = () => {
      const next: Record<string, string> = {};
      for (const t of threads) {
        const draft = readDraft(t.id);
        if (draft) next[t.id] = draft;
      }
      setDraftsById(next);
    };
    syncDrafts();

    const onDraft = (e: Event) => {
      const detail = (e as CustomEvent<{ conversationId?: string; text?: string }>)
        .detail;
      if (!detail?.conversationId) {
        syncDrafts();
        return;
      }
      setDraftsById((prev) => {
        const text = detail.text?.trim() ?? "";
        if (!text) {
          if (!(detail.conversationId! in prev)) return prev;
          const next = { ...prev };
          delete next[detail.conversationId!];
          return next;
        }
        return { ...prev, [detail.conversationId!]: text };
      });
    };
    const onStorage = (e: StorageEvent) => {
      if (!e.key?.startsWith(DRAFT_PREFIX)) return;
      syncDrafts();
    };
    window.addEventListener("zynon:draft-changed", onDraft);
    window.addEventListener("storage", onStorage);
    window.addEventListener("focus", syncDrafts);
    return () => {
      window.removeEventListener("zynon:draft-changed", onDraft);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("focus", syncDrafts);
    };
  }, [threads]);

  // Keep the nav badge equal to the unread chats the inbox is showing.
  useEffect(() => {
    if (loading || tab !== "inbox") return;
    publishUnread(
      threads.filter((t) => t.unread || (t.unreadCount ?? 0) > 0).length,
    );
  }, [threads, loading, tab]);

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

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable);
      if (inInput) return;
      if (e.key === "/") {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const toggleThreadPin = useCallback(
    (thread: InboxThread) => {
      const nextPinned = !Boolean(thread.pinnedAt);
      const pinnedAt = nextPinned ? new Date().toISOString() : null;
      setThreads((prev) => {
        const next = sortInboxThreads(
          prev.map((row) =>
            row.id === thread.id ? { ...row, pinnedAt } : row,
          ),
        );
        if (tabRef.current === "inbox") setCachedInbox(next);
        return next;
      });
      void api
        .updateThreadPrefs(thread.id, { pinned: nextPinned })
        .then(() => {
          toast.message(nextPinned ? "Conversation pinned" : "Conversation unpinned", 2200);
        })
        .catch(() => {
          void loadRef.current({ silent: true });
        });
    },
    [],
  );

  const toggleThreadMute = useCallback(
    (thread: InboxThread) => {
      const currentlyMuted = isMuted(thread.mutedUntil);
      const mutedUntil = currentlyMuted
        ? null
        : new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
      setThreads((prev) => {
        const next = prev.map((row) =>
          row.id === thread.id ? { ...row, mutedUntil } : row,
        );
        if (tabRef.current === "inbox") setCachedInbox(next);
        return next;
      });
      void api
        .updateThreadPrefs(thread.id, { mutedUntil })
        .then(() => {
          toast.message(currentlyMuted ? "Notifications unmuted" : "Muted for 7 days", 2200);
        })
        .catch(() => {
          void loadRef.current({ silent: true });
        });
    },
    [],
  );

  const archiveThread = useCallback(
    (thread: InboxThread) => {
      setThreads((prev) => {
        const next = prev.filter((row) => row.id !== thread.id);
        if (tabRef.current === "inbox") setCachedInbox(next);
        return next;
      });
      void api
        .updateThreadPrefs(thread.id, { archived: true })
        .then(() => {
          toast.undo("Conversation archived", () => {
            void api
              .updateThreadPrefs(thread.id, { archived: false })
              .then(() => void loadRef.current({ silent: true }));
          });
        })
        .catch(() => {
          void loadRef.current({ silent: true });
        });
    },
    [],
  );

  const {
    call,
    startCall,
    answerCall,
    declineCall,
    endCall,
    rememberPeer,
  } = useCall();

  // Seed call peer cache from inbox so incoming rings show the right name.
  useEffect(() => {
    for (const t of threads) {
      if (t.kind === "GROUP") {
        rememberPeer(t.id, {
          name: t.title || "Group",
          avatarUrl: t.members?.[0]?.avatarUrl ?? null,
        });
      } else {
        rememberPeer(t.id, {
          name:
            t.otherUser?.fullName?.trim() ||
            t.otherUser?.username ||
            "Chat",
          avatarUrl: t.otherUser?.avatarUrl ?? null,
        });
      }
    }
  }, [threads, rememberPeer]);

  const uiValue = useMemo(
    () => ({
      openCompose,
      openGroup,
      call,
      startCall,
      answerCall,
      declineCall,
      endCall,
    }),
    [
      openCompose,
      openGroup,
      call,
      startCall,
      answerCall,
      declineCall,
      endCall,
    ],
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = threads.filter((t) => {
      if (filter === "unread" && !t.unread && !(t.unreadCount > 0)) {
        return false;
      }
      if (filter === "pinned" && !t.pinnedAt) {
        return false;
      }
      if (filter === "groups" && t.kind !== "GROUP") {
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
      const draft = draftsById[t.id] ?? "";
      return (
        name.toLowerCase().includes(q) ||
        username.toLowerCase().includes(q) ||
        preview.toLowerCase().includes(q) ||
        draft.toLowerCase().includes(q)
      );
    });
    return sortInboxThreads(list);
  }, [threads, query, filter, draftsById]);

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
                  onClick={() => setSnapOpen(true)}
                  className="z-icon-btn !h-9 !w-9"
                  aria-label={t("New snap")}
                >
                  <CameraIcon size={20} />
                </button>
                <button
                  type="button"
                  onClick={openGroup}
                  className="inline-flex h-9 items-center rounded-full px-2.5 text-xs font-medium text-[var(--z-muted)] transition-colors hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
                >
                  {t("Group")}
                </button>
                <button
                  type="button"
                  onClick={() => openCompose()}
                  className="z-icon-btn !h-9 !w-9"
                  aria-label={t("New message")}
                >
                  <NewMessageIcon className="h-5 w-5" />
                </button>
              </div>
            </header>

            <div className="shrink-0 px-3 pb-2">
              <label className="relative block">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--z-muted)]" />
                <input
                  ref={searchInputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape" && query) {
                      e.preventDefault();
                      setQuery("");
                    }
                  }}
                  placeholder={t("Search messages")}
                  className="h-10 w-full rounded-full border border-[var(--z-border)] bg-[var(--z-surface-soft)] pl-9 pr-9 text-sm outline-none transition-[border-color,box-shadow] placeholder:text-[var(--z-muted)] focus:border-[var(--z-accent)] focus:bg-[var(--z-surface)] focus:shadow-[0_0_0_3px_var(--z-ring)]"
                  aria-label={t("Search conversations")}
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery("")}
                    aria-label="Clear search"
                    className="absolute right-2.5 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-full bg-[var(--z-border)] text-[11px] font-bold text-[var(--z-text)] hover:bg-[var(--z-border-strong)]"
                  >
                    ×
                  </button>
                ) : (
                  <kbd
                    aria-hidden
                    className="pointer-events-none absolute right-3 top-1/2 hidden -translate-y-1/2 rounded border border-[var(--z-border)] bg-[var(--z-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--z-muted)] sm:inline-block"
                  >
                    /
                  </kbd>
                )}
              </label>
            </div>

            <div className="flex shrink-0 items-center gap-1.5 overflow-x-auto px-3 pb-3 pt-1 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => {
                  setTab("inbox");
                  setFilter("all");
                }}
                className="z-chip shrink-0"
                data-active={tab === "inbox" && filter === "all"}
              >
                {t("Primary")}
              </button>
              {tab === "inbox" ? (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setFilter((f) => (f === "unread" ? "all" : "unread"))
                    }
                    className="z-chip shrink-0"
                    data-active={filter === "unread"}
                  >
                    {t("Unread")}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFilter((f) => (f === "pinned" ? "all" : "pinned"))
                    }
                    className="z-chip shrink-0"
                    data-active={filter === "pinned"}
                  >
                    Pinned
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setFilter((f) => (f === "groups" ? "all" : "groups"))
                    }
                    className="z-chip shrink-0"
                    data-active={filter === "groups"}
                  >
                    Groups
                  </button>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => setTab("requests")}
                className="z-chip ml-auto shrink-0"
                data-active={tab === "requests"}
              >
                {t("Requests")}
                {requestCount > 0 && tab === "inbox" ? (
                  <span className="rounded-full bg-[var(--z-accent)] px-1.5 text-[10px] font-bold text-[var(--z-ink-fg)]">
                    {requestCount > 99 ? "99+" : requestCount}
                  </span>
                ) : null}
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto pb-16 md:pb-0">
              {tab === "inbox" ? (
                <>
                  <InboxNotesWidget />
                  <InboxMapWidget />
                </>
              ) : null}
              {loading ? (
                <InboxSkeleton />
              ) : filtered.length === 0 ? (
                <EmptyState
                  icon={<EmptyIcon name={query.trim() ? "search" : "chat"} />}
                  title={
                    query.trim()
                      ? t("No matches")
                      : tab === "inbox"
                        ? filter === "unread"
                          ? t("You're all caught up")
                          : t("No messages yet")
                        : t("No requests")
                  }
                  description={
                    query.trim()
                      ? t("Try another name or preview text.")
                      : tab === "inbox" && filter === "all"
                        ? t("Send a private message to a friend or group.")
                        : tab === "requests"
                          ? t("Message requests from people you don’t follow show up here.")
                          : undefined
                  }
                  action={
                    tab === "inbox" && filter === "all" && !query.trim() ? (
                      <button
                        type="button"
                        onClick={() => openCompose()}
                        className="inline-flex h-9 items-center rounded-full bg-[var(--z-accent)] px-4 text-sm font-semibold text-[var(--z-ink-fg)] hover:bg-[var(--z-accent-hover)]"
                      >
                        {t("Send message")}
                      </button>
                    ) : undefined
                  }
                />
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
                    const typing = Boolean(typingById[t.id]);
                    const draft =
                      t.id !== activeConversationId
                        ? draftsById[t.id]
                        : undefined;
                    const preview = typing
                      ? "Typing…"
                      : draft
                        ? `Draft: ${draft}`
                        : t.lastMessage
                          ? previewForMessage({
                              type: t.lastMessage.type,
                              text: t.lastMessage.text,
                              isOwn: t.lastMessage.isOwn,
                            })
                          : L("No messages yet");
                    const time = t.lastMessage
                      ? formatTime(t.lastMessage.createdAt)
                      : null;
                    const active = t.id === activeConversationId;
                    const unread = t.unread || (t.unreadCount ?? 0) > 0;
                    const muted = isMuted(t.mutedUntil);
                    const pinned = Boolean(t.pinnedAt);

                    return (
                      <InboxRow
                        key={t.id}
                        items={() => [
                          { label: pinned ? "Unpin" : "Pin to top", onSelect: () => toggleThreadPin(t) },
                          { label: muted ? "Unmute" : "Mute for 7 days", onSelect: () => toggleThreadMute(t) },
                          {
                            label: "Copy chat link",
                            onSelect: () => {
                              void navigator.clipboard
                                ?.writeText(`${window.location.origin}/messages/${t.id}`)
                                .then(() => toast.message("Link copied", 1800));
                            },
                          },
                          ...(t.otherUser
                            ? ["separator" as const, { label: `View @${t.otherUser.username}`, onSelect: () => router.push(`/${t.otherUser!.username}`) }]
                            : []),
                        ]}
                      >
                        <Link
                          href={`/messages/${t.id}`}
                          prefetch
                          className={[
                            "z-msg-thread mx-2 flex items-center gap-3.5 rounded-[18px] px-3 py-3 transition-colors",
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
                                  "flex min-w-0 items-center gap-1 truncate text-sm leading-5",
                                  unread ? "font-semibold" : "font-medium",
                                ].join(" ")}
                              >
                                <span className="truncate">{name}</span>
                                {!isGroup ? <StreakBadge streak={t.streak} /> : null}
                                {pinned ? (
                                  <span title="Pinned" className="shrink-0">
                                    <PinIcon className="h-3 w-3 text-[var(--z-muted)]" />
                                  </span>
                                ) : null}
                                {muted ? (
                                  <span title="Muted" className="shrink-0">
                                    <MuteIcon className="h-3.5 w-3.5 text-[var(--z-muted)]" />
                                  </span>
                                ) : null}
                                {isGroup ? (
                                  <span className="ml-0.5 shrink-0 text-xs font-normal text-[var(--z-muted)]">
                                    · {(t.members?.length ?? 0) || "group"}
                                  </span>
                                ) : null}
                                {tab === "requests" || t.status === "REQUESTED" ? (
                                  <span className="ml-1 shrink-0 rounded-full bg-[var(--z-accent-soft)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--z-accent-text)]">
                                    {L("Request")}
                                  </span>
                                ) : null}
                              </p>
                              {time ? (
                                <span
                                  className={[
                                    "shrink-0 text-[11px] transition-opacity md:group-hover:opacity-0",
                                    unread
                                      ? "font-medium text-[var(--z-accent-text)]"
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
                                  typing || draft
                                    ? "font-medium text-[var(--z-accent-text)]"
                                    : unread
                                      ? "text-[var(--z-text)]"
                                      : "text-[var(--z-muted)]",
                                ].join(" ")}
                              >
                                {preview}
                              </p>
                              {(t.unreadCount ?? 0) > 0 && !typing ? (
                                <span
                                  className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-[var(--z-accent)] px-1.5 text-[11px] font-medium text-[var(--z-ink-fg)]"
                                  title={`${t.unreadCount} unread`}
                                >
                                  {t.unreadCount > 99 ? "99+" : t.unreadCount}
                                </span>
                              ) : null}
                            </div>
                          </div>
                        </Link>

                        {tab === "inbox" ? (
                          <div className="pointer-events-none absolute right-2 top-2 hidden items-center gap-0.5 rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] p-0.5 opacity-0 shadow-[var(--z-shadow-soft)] transition-opacity group-focus-within:pointer-events-auto group-focus-within:opacity-100 md:flex md:group-hover:pointer-events-auto md:group-hover:opacity-100">
                            <button
                              type="button"
                              title={pinned ? "Unpin" : "Pin"}
                              aria-label={pinned ? "Unpin conversation" : "Pin conversation"}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                toggleThreadPin(t);
                              }}
                              className={[
                                "flex h-6 w-6 items-center justify-center rounded-full transition-colors",
                                pinned
                                  ? "bg-[var(--z-accent-soft)] text-[var(--z-text)]"
                                  : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
                              ].join(" ")}
                            >
                              <PinIcon className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title={muted ? "Unmute" : "Mute"}
                              aria-label={muted ? "Unmute conversation" : "Mute conversation"}
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                toggleThreadMute(t);
                              }}
                              className={[
                                "flex h-6 w-6 items-center justify-center rounded-full transition-colors",
                                muted
                                  ? "bg-[var(--z-accent-soft)] text-[var(--z-text)]"
                                  : "text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]",
                              ].join(" ")}
                            >
                              <MuteIcon className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              title="Archive"
                              aria-label="Archive conversation"
                              onClick={(e) => {
                                e.preventDefault();
                                e.stopPropagation();
                                archiveThread(t);
                              }}
                              className="flex h-6 w-6 items-center justify-center rounded-full text-[var(--z-muted)] transition-colors hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
                            >
                              <ArchiveIcon className="h-3 w-3" />
                            </button>
                          </div>
                        ) : null}
                      </InboxRow>
                    );
                  })}
                </ul>
              )}
            </div>

            {!socketLive ? (
              <div className="shrink-0 border-t border-[var(--z-border)] bg-[var(--z-surface-soft)] px-4 py-2 text-center text-[11px] font-medium text-[var(--z-muted)]">
                {t("Connecting… Messages will send when you’re back online.")}
              </div>
            ) : (
              <footer className="hidden shrink-0 items-center gap-2 border-t border-[var(--z-border)] px-4 py-2 text-[11px] text-[var(--z-muted)] md:flex">
                <span className="inline-block h-1.5 w-1.5 rounded-full bg-[var(--z-success)]" />
                {t("Live updates")}
              </footer>
            )}
          </section>

          <section
            className={[
              "min-w-0 flex-1 flex-col bg-[var(--z-bg)]",
              // Phones show either the inbox or a thread, never both.
              hideListOnMobile ? "flex" : "hidden md:flex",
            ].join(" ")}
          >
            {children}
          </section>
        </div>

        <NewMessageModal
          open={composeOpen}
          initialUsername={composeTo}
          onClose={() => setComposeOpen(false)}
        />
        <NewGroupModal open={groupOpen} onClose={() => setGroupOpen(false)} />
        <CaptureStudio
          open={snapOpen}
          mode="snap"
          onClose={() => setSnapOpen(false)}
        />
      </MessagesUiProvider>
    </AppShell>
  );
}

/** Inbox row with right-click / long-press actions. */
function InboxRow({
  items,
  children,
}: {
  items: () => ContextMenuItem[];
  children: ReactNode;
}) {
  const menu = useContextMenu(items);
  return (
    <li className="group relative" {...menu.bind}>
      {children}
      {menu.element}
    </li>
  );
}
