"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ApiError, api } from "@/lib/api";
import {
  MsgKeys,
  persistThreadSnapshot,
  seedThreadFromCreate,
  setCachedThread,
  upsertCachedThreadMessage,
} from "@/lib/message-cache";
import { cachePeek } from "@/lib/query-cache";
import {
  getRealtimeSocket,
  isRealtimeConnected,
  onRealtime,
} from "@/lib/socket";
import type { ChatMessage, ConversationThread } from "@/lib/types";
import { useChatEncryption } from "@/hooks/use-chat-encryption";
import { useAuth } from "@/providers/auth-provider";
import {
  ChatComposer,
  type ComposerSend,
} from "@/components/messages/chat-composer";
import {
  MessageList,
  type LocalMessage,
} from "@/components/messages/message-list";
import { MediaFrame } from "@/components/media/media-frame";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";

type SendAck = {
  ok: boolean;
  error?: string;
  clientId?: string;
  message?: ChatMessage;
};

type SendBody = {
  conversationId: string;
  clientId: string;
  type?: ChatMessage["type"];
  text?: string;
  mediaUrl?: string;
  durationMs?: number;
};

function mergeMessage(prev: LocalMessage[], msg: LocalMessage): LocalMessage[] {
  const normalized: LocalMessage = {
    ...msg,
    createdAt:
      typeof msg.createdAt === "string"
        ? msg.createdAt
        : new Date(msg.createdAt).toISOString(),
    pending: msg.pending ?? false,
    failed: msg.failed ?? false,
  };

  if (normalized.clientId) {
    const byClient = prev.findIndex((m) => m.clientId === normalized.clientId);
    if (byClient >= 0) {
      const next = prev.slice();
      next[byClient] = {
        ...next[byClient],
        ...normalized,
        pending: Boolean(normalized.pending),
        failed: Boolean(normalized.failed),
      };
      return next;
    }
  }

  const byId = prev.findIndex(
    (m) => m.id === normalized.id || m.clientId === normalized.id,
  );
  if (byId >= 0) {
    const next = prev.slice();
    next[byId] = {
      ...next[byId],
      ...normalized,
      clientId: next[byId].clientId ?? normalized.clientId,
      pending: Boolean(normalized.pending),
      failed: Boolean(normalized.failed),
    };
    return next;
  }

  return [...prev, normalized];
}

function normalizeMessages(serverMessages: ChatMessage[]): LocalMessage[] {
  return serverMessages.map((m) => ({
    ...m,
    createdAt:
      typeof m.createdAt === "string"
        ? m.createdAt
        : new Date(m.createdAt).toISOString(),
    pending: false,
    failed: false,
  }));
}

function ChatSkeleton() {
  return (
    <div className="flex flex-1 flex-col" aria-busy="true">
      <div className="z-msg-header flex h-14 items-center gap-3 px-4">
        <div className="z-skeleton h-9 w-9 !rounded-full" />
        <div className="space-y-2">
          <div className="z-skeleton h-3 w-28" />
          <div className="z-skeleton h-2.5 w-16" />
        </div>
      </div>
      <div className="z-msg-stage flex flex-1 flex-col justify-end gap-2 px-4 py-6">
        <div className="z-skeleton ml-auto h-10 w-48 !rounded-[20px]" />
        <div className="z-skeleton h-10 w-56 !rounded-[20px]" />
        <div className="z-skeleton ml-auto h-10 w-36 !rounded-[20px]" />
        <div className="z-skeleton h-10 w-44 !rounded-[20px]" />
        <div className="z-skeleton ml-auto h-16 w-52 !rounded-[20px]" />
      </div>
    </div>
  );
}

export function ConversationView({
  conversationId,
}: {
  conversationId: string;
}) {
  const router = useRouter();
  const { user } = useAuth();
  const [thread, setThread] = useState<ConversationThread | null>(null);
  const [messages, setMessages] = useState<LocalMessage[]>([]);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [peerTyping, setPeerTyping] = useState(false);
  const [peerLastReadAt, setPeerLastReadAt] = useState<string | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [muted, setMuted] = useState(false);
  const loadGen = useRef(0);
  const conversationIdRef = useRef(conversationId);
  conversationIdRef.current = conversationId;
  const typingClearRef = useRef<number | null>(null);
  const loadingMoreRef = useRef(false);
  const threadRef = useRef<ConversationThread | null>(null);
  const messagesRef = useRef<LocalMessage[]>([]);
  const nextCursorRef = useRef<string | null>(null);
  threadRef.current = thread;
  messagesRef.current = messages;
  nextCursorRef.current = nextCursor;

  const { enabled: encryptionOn, encryptOutgoing, decryptMessage, decryptMany } =
    useChatEncryption(thread);

  useEffect(() => {
    try {
      setMuted(window.localStorage.getItem(`zynon.mute.${conversationId}`) === "1");
    } catch {
      setMuted(false);
    }
  }, [conversationId]);

  const upsertMessage = useCallback(
    (msg: LocalMessage) => {
      void decryptMessage(msg).then((decoded) => {
        setMessages((prev) => {
          const next = mergeMessage(prev, decoded);
          if (!decoded.pending && !decoded.failed) {
            upsertCachedThreadMessage(conversationIdRef.current, decoded);
          }
          return next;
        });
      });
    },
    [decryptMessage],
  );

  const load = useCallback(
    async (opts?: { silent?: boolean }) => {
      const silent = opts?.silent ?? false;
      const gen = silent ? loadGen.current : ++loadGen.current;
      const requestedId = conversationId;
      if (!silent) {
        setLoading(true);
        setError(null);
        setDetailsOpen(false);
      }
      try {
        const data = await api.getConversation(requestedId, {
          markRead: silent ? false : undefined,
        });
        if (requestedId !== conversationIdRef.current) return;
        if (!silent && gen !== loadGen.current) return;

        setThread(data);
        setNextCursor(data.nextCursor);
        if (data.peerLastReadAt) {
          setPeerLastReadAt((prev) => {
            if (!prev) return data.peerLastReadAt ?? null;
            return new Date(data.peerLastReadAt!).getTime() >
              new Date(prev).getTime()
              ? data.peerLastReadAt!
              : prev;
          });
        }

        const confirmed = await decryptMany(normalizeMessages(data.messages));
        const applyMerged = (prev: LocalMessage[]) => {
          const serverIds = new Set(confirmed.map((m) => m.id));
          const stillLocal = prev.filter(
            (m) => (m.pending || m.failed) && !serverIds.has(m.id),
          );
          const oldestServer = confirmed[0]?.createdAt;
          const older = oldestServer
            ? prev.filter(
                (m) =>
                  !m.pending &&
                  !m.failed &&
                  !serverIds.has(m.id) &&
                  new Date(m.createdAt).getTime() <
                    new Date(oldestServer).getTime(),
              )
            : [];
          const merged = [...older, ...confirmed, ...stillLocal];
          persistThreadSnapshot(
            requestedId,
            data,
            merged,
            data.nextCursor,
          );
          return merged;
        };

        if (silent) {
          setMessages(applyMerged);
        } else {
          setMessages((prev) =>
            prev.length ? applyMerged(prev) : confirmed,
          );
          if (!messagesRef.current.length) {
            setCachedThread(data);
          }
        }
      } catch (err) {
        if (requestedId !== conversationIdRef.current) return;
        if (!silent && gen !== loadGen.current) return;
        if (!silent) {
          const warm = cachePeek<ConversationThread>(
            MsgKeys.thread(requestedId),
          );
          if (warm) {
            setThread(warm);
            setMessages(normalizeMessages(warm.messages));
            setNextCursor(warm.nextCursor);
            setLoading(false);
            return;
          }
          setThread(null);
          setMessages([]);
          setError(
            err instanceof ApiError ? err.message : "Failed to load chat",
          );
        }
      } finally {
        if (
          !silent &&
          gen === loadGen.current &&
          requestedId === conversationIdRef.current
        ) {
          setLoading(false);
        }
      }
    },
    [conversationId, decryptMany],
  );

  useEffect(() => {
    if (!encryptionOn) return;
    void decryptMany(messagesRef.current).then(setMessages);
  }, [encryptionOn, decryptMany, conversationId]);

  const loadOlder = useCallback(async () => {
    if (!nextCursor || loadingMoreRef.current) return;
    loadingMoreRef.current = true;
    setLoadingMore(true);
    try {
      const data = await api.getConversation(conversationId, {
        cursor: nextCursor,
        markRead: false,
      });
      if (conversationId !== conversationIdRef.current) return;
      setNextCursor(data.nextCursor);
      setMessages((prev) => {
        const older = normalizeMessages(data.messages);
        const ids = new Set(prev.map((m) => m.id));
        const merged = [...older.filter((m) => !ids.has(m.id)), ...prev];
        persistThreadSnapshot(
          conversationId,
          threadRef.current,
          merged,
          data.nextCursor,
        );
        return merged;
      });
    } catch {
      /* keep current page */
    } finally {
      loadingMoreRef.current = false;
      setLoadingMore(false);
    }
  }, [conversationId, nextCursor]);

  useEffect(() => {
    if (!user) return;
    setPeerTyping(false);
    setPeerLastReadAt(null);
    // Instant paint from localStorage
    const warm = cachePeek<ConversationThread>(
      MsgKeys.thread(conversationId),
    );
    if (warm) {
      setThread(warm);
      setMessages(normalizeMessages(warm.messages));
      setNextCursor(warm.nextCursor);
      if (warm.peerLastReadAt) setPeerLastReadAt(warm.peerLastReadAt);
      setLoading(false);
    } else {
      setNextCursor(null);
      setThread(null);
      setMessages([]);
      setLoading(true);
    }
    void load();
  }, [user?.id, conversationId, load, user]);

  const userIdRef = useRef(user?.id);
  const loadRef = useRef(load);
  userIdRef.current = user?.id;
  loadRef.current = load;

  // Fallback sync only when socket is down
  useEffect(() => {
    if (!user?.id) return;
    const tick = () => {
      const connected = isRealtimeConnected();
      setLive(connected);
      if (!connected) void loadRef.current({ silent: true });
    };
    tick();
    const poll = window.setInterval(tick, 10_000);
    return () => window.clearInterval(poll);
  }, [user?.id]);

  useEffect(() => {
    if (!user?.id) return;
    const sock = getRealtimeSocket();

    const syncLive = () => setLive(Boolean(getRealtimeSocket()?.connected));
    syncLive();

    const onNew = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        message?: ChatMessage;
      };
      if (!payload?.conversationId || !payload.message) return;
      if (payload.conversationId !== conversationIdRef.current) return;
      const uid = userIdRef.current;
      setPeerTyping(false);
      upsertMessage({
        ...payload.message,
        isOwn: uid
          ? payload.message.senderId === uid
          : Boolean(payload.message.isOwn),
      });
      if (uid && payload.message.senderId !== uid) {
        void api
          .getConversation(payload.conversationId, { markRead: true })
          .catch(() => undefined);
      }
    };

    const onTyping = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        userId?: string;
        typing?: boolean;
      };
      if (!payload?.conversationId) return;
      if (payload.conversationId !== conversationIdRef.current) return;
      if (payload.userId && payload.userId === userIdRef.current) return;
      setPeerTyping(Boolean(payload.typing));
      if (typingClearRef.current) window.clearTimeout(typingClearRef.current);
      if (payload.typing) {
        typingClearRef.current = window.setTimeout(
          () => setPeerTyping(false),
          3000,
        );
      }
    };

    const onRead = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        readerId?: string;
        readAt?: string;
      };
      if (!payload?.conversationId || !payload.readAt) return;
      if (payload.conversationId !== conversationIdRef.current) return;
      if (payload.readerId && payload.readerId === userIdRef.current) return;
      setPeerLastReadAt((prev) => {
        if (!prev) return payload.readAt!;
        return new Date(payload.readAt!).getTime() > new Date(prev).getTime()
          ? payload.readAt!
          : prev;
      });
    };

    const offNew = onRealtime("message:new", onNew);
    const offTyping = onRealtime("typing", onTyping);
    const offRead = onRealtime("message:read", onRead);
    const offConnect = onRealtime("connect", syncLive);
    const offDisconnect = onRealtime("disconnect", syncLive);
    sock?.connect();

    return () => {
      offNew();
      offTyping();
      offRead();
      offConnect();
      offDisconnect();
      if (typingClearRef.current) window.clearTimeout(typingClearRef.current);
    };
  }, [user?.id, upsertMessage]);

  const emitTyping = useCallback(
    (typing: boolean) => {
      const sock = getRealtimeSocket();
      if (!sock?.connected) return;
      sock.emit("typing", { conversationId, typing });
    },
    [conversationId],
  );

  const sendMessage = useCallback(
    (payload: ComposerSend) => {
      if (!thread || !user) return;

      void (async () => {
        const clientId = `c-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
        const body: SendBody = {
          conversationId,
          clientId,
          type: payload.type,
        };
        let plainText: string | undefined;
        if (payload.type === "TEXT") {
          plainText = payload.text;
          body.text = await encryptOutgoing(payload.text);
        } else if (payload.type === "GIF" || payload.type === "IMAGE") {
          body.mediaUrl = payload.mediaUrl;
          if (payload.text) {
            plainText = payload.text;
            body.text = await encryptOutgoing(payload.text);
          }
        } else {
          body.mediaUrl = payload.mediaUrl;
          body.durationMs = payload.durationMs;
        }

        const retryPayload =
          payload.type === "TEXT"
            ? { type: "TEXT" as const, text: payload.text }
            : payload.type === "VOICE"
              ? {
                  type: "VOICE" as const,
                  mediaUrl: payload.mediaUrl,
                  durationMs: payload.durationMs,
                }
              : {
                  type: payload.type,
                  mediaUrl: payload.mediaUrl,
                  text: payload.text,
                };

        upsertMessage({
          id: clientId,
          clientId,
          type: payload.type,
          text: body.text ?? null,
          decryptedText: plainText,
          mediaUrl: body.mediaUrl ?? null,
          durationMs: body.durationMs ?? null,
          createdAt: new Date().toISOString(),
          senderId: user.id,
          sender: {
            id: user.id,
            username: user.username,
            fullName: user.fullName,
            avatarUrl: user.avatarUrl,
          },
          isOwn: true,
          pending: true,
          retryPayload,
        });
        setError(null);

        const sock = getRealtimeSocket();
        const finalizeOk = (msg: ChatMessage) => {
          upsertMessage({
            ...msg,
            clientId,
            decryptedText: plainText,
            isOwn: true,
            pending: false,
            failed: false,
          });
        };
        const finalizeFail = (message: string) => {
          setMessages((prev) =>
            prev.map((m) =>
              m.clientId === clientId
                ? { ...m, pending: false, failed: true, retryPayload }
                : m,
            ),
          );
          setError(message);
        };

        const httpSend = () =>
          api.sendInConversation(conversationId, {
            type: body.type,
            text: body.text,
            mediaUrl: body.mediaUrl,
            durationMs: body.durationMs,
          });

        if (sock?.connected && payload.type === "TEXT") {
          sock
            .timeout(5000)
            .emit(
              "message:send",
              {
                conversationId,
                text: body.text,
                clientId,
                type: "TEXT",
              },
              (err: Error | null, ack?: SendAck) => {
                if (err || !ack?.ok || !ack.message) {
                  void httpSend()
                    .then(finalizeOk)
                    .catch((httpErr) => {
                      finalizeFail(
                        httpErr instanceof ApiError
                          ? httpErr.message
                          : "Could not send",
                      );
                    });
                  return;
                }
                finalizeOk(ack.message);
              },
            );
          return;
        }

        void httpSend()
          .then(finalizeOk)
          .catch((err) => {
            finalizeFail(
              err instanceof ApiError ? err.message : "Could not send",
            );
          });
      })();
    },
    [thread, user, conversationId, upsertMessage, encryptOutgoing],
  );

  async function onAccept() {
    setBusy(true);
    try {
      const data = await api.acceptMessageRequest(conversationId);
      setThread(data);
      setNextCursor(data.nextCursor);
      setMessages(normalizeMessages(data.messages));
      seedThreadFromCreate(data);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not accept");
    } finally {
      setBusy(false);
    }
  }

  async function onDecline() {
    setBusy(true);
    try {
      await api.declineMessageRequest(conversationId);
      router.push("/messages");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not decline");
      setBusy(false);
    }
  }

  if (!user) return null;

  const canReply =
    thread &&
    (thread.status === "ACCEPTED" ||
      (thread.status === "REQUESTED" && thread.isRequester));

  const isGroup = thread?.kind === "GROUP";
  const otherName = thread
    ? isGroup
      ? thread.title || "Group"
      : thread.otherUser?.fullName?.trim() || thread.otherUser?.username || null
    : null;
  const headerAvatar = isGroup
    ? thread?.members?.[0]?.avatarUrl ?? null
    : thread?.otherUser?.avatarUrl ?? null;
  const memberCount = thread?.members?.length ?? 0;

  if (loading) return <ChatSkeleton />;

  if (!thread) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
        <p className="text-sm text-[var(--z-danger)]">
          {error ?? "Conversation not found"}
        </p>
        <Link
          href="/messages"
          className="text-sm font-medium text-[var(--z-accent)] hover:underline"
        >
          Back to inbox
        </Link>
      </div>
    );
  }

  const subtitle = peerTyping ? (
    <span className="z-msg-typing-label text-[var(--z-accent)]">
      {isGroup ? "Someone is typing…" : "typing…"}
    </span>
  ) : isGroup ? (
    `${memberCount} member${memberCount === 1 ? "" : "s"}`
  ) : thread.otherUser ? (
    `@${thread.otherUser.username}`
  ) : (
    "Chat"
  );

  const sharedMedia = messages.filter(
    (m) =>
      (m.type === "IMAGE" || m.type === "GIF" || m.type === "POST_SHARE") &&
      (m.mediaUrl || m.sharedPost?.imageUrl),
  );

  function retryFailed(m: LocalMessage) {
    if (!m.retryPayload || !m.failed) return;
    setMessages((prev) => prev.filter((x) => x.clientId !== m.clientId && x.id !== m.id));
    const p = m.retryPayload;
    if (p.type === "TEXT" && p.text) sendMessage({ type: "TEXT", text: p.text });
    else if (p.type === "VOICE" && p.mediaUrl && p.durationMs != null) {
      sendMessage({
        type: "VOICE",
        mediaUrl: p.mediaUrl,
        durationMs: p.durationMs,
      });
    } else if ((p.type === "IMAGE" || p.type === "GIF") && p.mediaUrl) {
      sendMessage({ type: p.type, mediaUrl: p.mediaUrl, text: p.text });
    }
  }

  return (
    <div className="relative flex min-h-0 flex-1 overflow-hidden">
      <div className="flex min-w-0 flex-1 flex-col">
        {!live ? (
          <div className="shrink-0 border-b border-[var(--z-border)] bg-[var(--z-surface-soft)] px-3 py-1.5 text-center text-[11px] font-medium text-[var(--z-muted)]">
            Waiting for network… Cached messages stay available.
          </div>
        ) : null}
        <header
          className="z-msg-header flex h-14 shrink-0 items-center gap-3 px-3 sm:px-4"
          data-elevated="true"
        >
          <Link
            href="/messages"
            className="z-icon-btn !h-9 !w-9 md:hidden"
            aria-label="Back to inbox"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="h-6 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M15 18 9 12l6-6"
              />
            </svg>
          </Link>

          <button
            type="button"
            onClick={() => setDetailsOpen(true)}
            className="flex min-w-0 flex-1 items-center gap-3 rounded-full py-1 text-left transition-colors hover:bg-[var(--z-hover)] sm:px-1"
          >
            <Avatar
              src={headerAvatar}
              name={otherName || "Chat"}
              size="sm"
              className="!h-9 !w-9 ring-2 ring-[var(--z-accent-soft)]"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold leading-4">
                {otherName || "Chat"}
              </p>
              <p className="truncate text-xs text-[var(--z-muted)]">
                {subtitle}
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setDetailsOpen((v) => !v)}
            className="z-icon-btn !h-9 !w-9"
            aria-label="Conversation details"
            aria-pressed={detailsOpen}
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
            >
              <circle cx="12" cy="12" r="9" />
              <path strokeLinecap="round" d="M12 11v5M12 8h.01" />
            </svg>
          </button>
        </header>

        {thread.isRequest && !thread.isRequester ? (
          <div className="z-enter mx-4 mt-3 shrink-0 rounded-[var(--z-radius)] border border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-3 shadow-[var(--z-shadow-soft)]">
            <p className="text-center text-sm text-[var(--z-muted)]">
              <strong className="text-[var(--z-text)]">
                {thread.otherUser?.username ?? "Someone"}
              </strong>{" "}
              wants to send you a message.
            </p>
            <div className="mt-3 flex justify-center gap-2">
              <Button
                className="h-8 px-4 text-sm"
                disabled={busy}
                onClick={() => void onAccept()}
              >
                Accept
              </Button>
              <Button
                variant="secondary"
                className="h-8 px-4 text-sm"
                disabled={busy}
                onClick={() => void onDecline()}
              >
                Decline
              </Button>
            </div>
          </div>
        ) : null}

        {thread.isRequest && thread.isRequester ? (
          <p className="z-fade shrink-0 px-4 py-2 text-center text-xs text-[var(--z-muted)]">
            Message request sent — they can accept to reply.
          </p>
        ) : null}

        <MessageList
          key={conversationId}
          messages={messages}
          otherUser={thread.otherUser}
          isGroup={isGroup}
          encryptionOn={encryptionOn}
          peerLastReadAt={peerLastReadAt}
          peerTyping={peerTyping}
          embedded
          hasMore={Boolean(nextCursor)}
          loadingMore={loadingMore}
          onLoadMore={() => void loadOlder()}
          onRetry={retryFailed}
          header={
            <div className="z-msg-hero flex flex-col items-center px-2 pb-6 pt-6">
              <Avatar
                src={headerAvatar}
                name={otherName || "Chat"}
                size="md"
                className="z-msg-hero-avatar !h-[72px] !w-[72px] !text-2xl"
              />
              <p className="mt-3 text-lg font-semibold tracking-tight">
                {otherName}
              </p>
              {isGroup ? (
                <p className="mt-0.5 text-sm text-[var(--z-muted)]">
                  {memberCount} members · Group chat
                </p>
              ) : thread.otherUser ? (
                <>
                  <p className="mt-0.5 text-sm text-[var(--z-muted)]">
                    @{thread.otherUser.username}
                  </p>
                  <Link
                    href={`/${thread.otherUser.username}`}
                    className="mt-3 inline-flex h-8 items-center rounded-full border border-[var(--z-border)] bg-[var(--z-surface)] px-3.5 text-xs font-medium text-[var(--z-text)] transition-all hover:border-[var(--z-accent)] hover:text-[var(--z-accent)]"
                  >
                    View profile
                  </Link>
                </>
              ) : null}
            </div>
          }
        />

        {error ? (
          <p className="z-enter px-4 pb-1 text-center text-sm text-[var(--z-danger)]">
            {error}
          </p>
        ) : null}

        {canReply ? (
          <ChatComposer
            conversationId={conversationId}
            onSend={sendMessage}
            onTyping={emitTyping}
          />
        ) : (
          <p className="border-t border-[var(--z-border)] bg-[var(--z-surface)] px-4 py-4 text-center text-sm text-[var(--z-muted)]">
            Accept this request to reply.
          </p>
        )}
      </div>

      {detailsOpen ? (
        <>
          <button
            type="button"
            className="z-msg-details-scrim absolute inset-0 z-10 bg-black/25 md:bg-black/10"
            aria-label="Close details"
            onClick={() => setDetailsOpen(false)}
          />
          <aside className="z-msg-details absolute inset-y-0 right-0 z-20 flex w-full max-w-[320px] flex-col border-l border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow)] md:static md:z-0 md:max-w-[300px]">
            <div className="flex h-14 items-center justify-between border-b border-[var(--z-border)] px-4">
              <h2 className="text-sm font-semibold">Details</h2>
              <button
                type="button"
                className="z-icon-btn !h-8 !w-8"
                aria-label="Close"
                onClick={() => setDetailsOpen(false)}
              >
                <svg
                  aria-hidden
                  viewBox="0 0 24 24"
                  className="h-4 w-4"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div className="flex flex-col items-center px-6 py-6">
              <Avatar
                src={headerAvatar}
                name={otherName || "Chat"}
                size="md"
                className="z-msg-hero-avatar !h-20 !w-20 !text-2xl"
              />
              <p className="mt-3 text-lg font-semibold">{otherName}</p>
              {!isGroup && thread.otherUser ? (
                <p className="text-sm text-[var(--z-muted)]">
                  @{thread.otherUser.username}
                </p>
              ) : (
                <p className="text-sm text-[var(--z-muted)]">
                  {memberCount} members
                </p>
              )}
              {!isGroup && thread.otherUser ? (
                <Link
                  href={`/${thread.otherUser.username}`}
                  className="mt-4 inline-flex h-9 items-center rounded-full bg-[var(--z-accent)] px-4 text-sm font-medium text-white transition-transform hover:bg-[var(--z-accent-hover)] active:scale-[0.98]"
                >
                  View profile
                </Link>
              ) : null}
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto border-t border-[var(--z-border)]">
              <div className="space-y-1 px-3 py-3">
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-left text-sm hover:bg-[var(--z-hover)]"
                  onClick={() => {
                    const next = !muted;
                    setMuted(next);
                    try {
                      window.localStorage.setItem(
                        `zynon.mute.${conversationId}`,
                        next ? "1" : "0",
                      );
                    } catch {
                      /* ignore */
                    }
                  }}
                >
                  <span>Mute notifications</span>
                  <span className="text-xs font-medium text-[var(--z-muted)]">
                    {muted ? "On" : "Off"}
                  </span>
                </button>
                {encryptionOn ? (
                  <p className="rounded-[10px] bg-[var(--z-accent-soft)] px-3 py-2.5 text-xs leading-relaxed text-[var(--z-muted)]">
                    🔒 End-to-end encrypted. Only people in this chat can read
                    these messages.
                  </p>
                ) : null}
                {!isGroup && thread.otherUser ? (
                  <Link
                    href={`/settings/blocked`}
                    className="block rounded-[10px] px-3 py-2.5 text-sm text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
                  >
                    Block @{thread.otherUser.username}
                  </Link>
                ) : null}
              </div>

              {sharedMedia.length > 0 ? (
                <div className="border-t border-[var(--z-border)] px-3 py-3">
                  <p className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">
                    Shared media
                  </p>
                  <div className="grid grid-cols-3 gap-1.5">
                    {sharedMedia.slice(-12).reverse().map((m) => {
                      const src =
                        m.type === "POST_SHARE"
                          ? m.sharedPost?.imageUrl
                          : m.mediaUrl;
                      if (!src) return null;
                      return (
                        <div
                          key={m.id}
                          className="aspect-square overflow-hidden rounded-lg bg-[var(--z-surface-soft)]"
                        >
                          <MediaFrame
                            src={src}
                            mediaType={
                              m.type === "POST_SHARE"
                                ? m.sharedPost?.mediaType
                                : undefined
                            }
                            alt=""
                            mode="thumb"
                            className="h-full w-full object-cover"
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : null}

              {isGroup && thread.members?.length ? (
                <div className="border-t border-[var(--z-border)] px-2 py-2">
                  <p className="px-2 py-2 text-xs font-medium uppercase tracking-wide text-[var(--z-muted)]">
                    Members
                  </p>
                  <ul>
                    {thread.members.map((m) => (
                      <li key={m.id}>
                        <Link
                          href={`/${m.username}`}
                          className="flex items-center gap-3 rounded-[var(--z-radius-sm)] px-2 py-2 transition-colors hover:bg-[var(--z-hover)]"
                        >
                          <Avatar
                            src={m.avatarUrl}
                            name={m.fullName || m.username}
                            size="sm"
                            className="!h-9 !w-9"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-medium">
                              {m.fullName || m.username}
                            </p>
                            <p className="truncate text-xs text-[var(--z-muted)]">
                              @{m.username}
                            </p>
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </aside>
        </>
      ) : null}
    </div>
  );
}
