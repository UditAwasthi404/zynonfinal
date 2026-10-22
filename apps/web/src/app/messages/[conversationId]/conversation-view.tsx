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
import type {
  ChatMessage,
  ConversationThread,
  InboxThread,
  PresenceState,
} from "@/lib/types";
import { useChatEncryption } from "@/hooks/use-chat-encryption";
import { useAuth } from "@/providers/auth-provider";
import {
  ChatComposer,
  type ComposerSend,
} from "@/components/messages/chat-composer";
import { MessageActionsSheet } from "@/components/messages/message-actions";
import { CaptureStudio } from "@/components/capture/capture-studio";
import {
  MessageList,
  type LocalMessage,
} from "@/components/messages/message-list";
import { MediaFrame } from "@/components/media/media-frame";
import { Avatar } from "@/components/profile/avatar";
import { Button } from "@/components/ui/button";
import {
  ConfirmDialog,
  InlineConfirmButton,
  PromptDialog,
} from "@/components/ui/confirm-dialog";
import { LockIcon } from "@/components/ui/icons";
import { toast } from "@/components/ui/toaster";
import { useCall } from "@/providers/call-provider";
import { StreakBadge, StreakWarning } from "@/components/messages/streak-badge";
import { PeerQuietBanner } from "@/components/wellbeing/peer-quiet-banner";
import { musicMessagePreview } from "@/lib/music-message";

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
  replyToId?: string;
  vanishMode?: boolean;
};

type ReplyTarget = { id: string; username: string; text: string };

function formatPresenceSubtitle(
  presence: PresenceState | null,
  fallback: string,
) {
  if (!presence) return fallback;
  if (presence.online) return "Active now";
  const mins = Math.floor(
    (Date.now() - new Date(presence.lastSeenAt).getTime()) / 60000,
  );
  if (mins < 1) return "Active just now";
  if (mins < 60) return `Active ${mins}m ago`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `Active ${hours}h ago`;
  return fallback;
}

/** Set (or clear, when emoji is null) one user's reaction on a message. */
function withReaction(
  m: LocalMessage,
  userId: string,
  emoji: string | null,
  who: { username: string; avatarUrl: string | null },
  viewerId: string | undefined,
): LocalMessage {
  const rest = (m.reactions ?? []).filter((r) => r.userId !== userId);
  return {
    ...m,
    reactions: emoji
      ? [
          ...rest,
          {
            emoji,
            userId,
            username: who.username,
            avatarUrl: who.avatarUrl,
            isOwn: userId === viewerId,
          },
        ]
      : rest,
  };
}

function replyPreviewText(m: LocalMessage) {
  if (m.type === "MUSIC") {
    return musicMessagePreview(m.decryptedText ?? m.text);
  }
  const raw = m.decryptedText ?? m.text;
  if (raw?.trim()) return raw.trim().slice(0, 120);
  if (m.type === "IMAGE") return "Photo";
  if (m.type === "GIF") return "GIF";
  if (m.type === "VOICE") return "Voice message";
  if (m.type === "POST_SHARE") return "Shared a post";
  return "Message";
}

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

  function mergeInto(existing: LocalMessage): LocalMessage {
    return {
      ...existing,
      ...normalized,
      clientId: existing.clientId ?? normalized.clientId,
      pending: Boolean(normalized.pending),
      failed: Boolean(normalized.failed),
      // Never drop plaintext we already resolved
      decryptedText: normalized.decryptedText ?? existing.decryptedText,
    };
  }

  if (normalized.clientId) {
    const byClient = prev.findIndex((m) => m.clientId === normalized.clientId);
    if (byClient >= 0) {
      const next = prev.slice();
      next[byClient] = mergeInto(next[byClient]!);
      return next;
    }
  }

  const byId = prev.findIndex(
    (m) => m.id === normalized.id || m.clientId === normalized.id,
  );
  if (byId >= 0) {
    const next = prev.slice();
    next[byId] = mergeInto(next[byId]!);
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
  const viewerIdRef = useRef<string | undefined>(user?.id);
  useEffect(() => {
    viewerIdRef.current = user?.id;
  }, [user?.id]);
  const {
    call: shellCall,
    minimized: callMinimized,
    startCall: shellStartCall,
    endCall: shellEndCall,
    expandCall,
  } = useCall();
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
  const [peerLastDeliveredAt, setPeerLastDeliveredAt] = useState<string | null>(
    null,
  );
  const [peerPresence, setPeerPresence] = useState<PresenceState | null>(null);
  const [replyTo, setReplyTo] = useState<ReplyTarget | null>(null);

  function startReply(m: LocalMessage) {
    setReplyTo({
      id: m.id,
      username: m.sender?.username || (m.isOwn ? "You" : "Message"),
      text: replyPreviewText(m),
    });
  }

  /** Optimistic toggle: same emoji again removes your reaction. */
  function toggleReaction(m: LocalMessage, emoji: string) {
    if (!user) return;
    const mine = m.reactions?.find((r) => r.isOwn || r.userId === user.id);
    const next = mine?.emoji === emoji ? null : emoji;
    const before = m.reactions;
    setMessages((prev) =>
      prev.map((x) =>
        x.id === m.id
          ? withReaction(x, user.id, next, { username: user.username, avatarUrl: user.avatarUrl }, user.id)
          : x,
      ),
    );
    void api.reactToMessage(m.id, next ?? "").catch((err) => {
      setMessages((prev) =>
        prev.map((x) => (x.id === m.id ? { ...x, reactions: before } : x)),
      );
      setError(err instanceof ApiError ? err.message : "Could not react");
    });
  }
  const [actionMsg, setActionMsg] = useState<LocalMessage | null>(null);
  const [infoMsg, setInfoMsg] = useState<LocalMessage | null>(null);
  const [vanishMode, setVanishMode] = useState(false);
  const [forwardMsg, setForwardMsg] = useState<LocalMessage | null>(null);
  const [forwardTargets, setForwardTargets] = useState<InboxThread[]>([]);
  const [forwardPicked, setForwardPicked] = useState<Set<string>>(new Set());
  const [forwardBusy, setForwardBusy] = useState(false);
  const [snapOpen, setSnapOpen] = useState(false);
  const [securityCode, setSecurityCode] = useState<{
    code: string;
    qrPayload?: string;
  } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  // Confirm & Prompt Dialog states (replaces browser window.confirm / window.prompt)
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [renameGroupOpen, setRenameGroupOpen] = useState(false);
  const [confirmLeaveGroup, setConfirmLeaveGroup] = useState(false);
  const [confirmDeclineOpen, setConfirmDeclineOpen] = useState(false);
  const [unsendTarget, setUnsendTarget] = useState<LocalMessage | null>(null);

  // In-thread search & shared links inspector
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchMatchIdx, setSearchMatchIdx] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const [sharedTab, setSharedTab] = useState<"media" | "links">("media");
  const [muted, setMuted] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [archived, setArchived] = useState(false);
  const [disappearAfterSec, setDisappearAfterSec] = useState<number | null>(
    null,
  );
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

  const {
    ready: encryptionReady,
    enabled: encryptionOn,
    encryptOutgoing,
    decryptMessage,
    decryptMany,
  } = useChatEncryption(thread);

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
        setVanishMode(Boolean(data.vanishMode));
        setDisappearAfterSec(data.disappearAfterSec ?? null);
        setPinned(Boolean(data.pinnedAt));
        setArchived(Boolean(data.archivedAt));
        setMuted(
          Boolean(
            data.mutedUntil &&
              new Date(data.mutedUntil).getTime() > Date.now(),
          ),
        );
        if (data.peerLastReadAt) {
          setPeerLastReadAt((prev) => {
            if (!prev) return data.peerLastReadAt ?? null;
            return new Date(data.peerLastReadAt!).getTime() >
              new Date(prev).getTime()
              ? data.peerLastReadAt!
              : prev;
          });
        }
        if (data.peerLastDeliveredAt) {
          setPeerLastDeliveredAt((prev) => {
            if (!prev) return data.peerLastDeliveredAt ?? null;
            return new Date(data.peerLastDeliveredAt!).getTime() >
              new Date(prev).getTime()
              ? data.peerLastDeliveredAt!
              : prev;
          });
        }

        if (!silent) {
          void api.markDelivered(requestedId).catch(() => undefined);
          const sock = getRealtimeSocket();
          sock?.emit("message:delivered", { conversationId: requestedId });
          const otherId = data.otherUser?.id;
          if (otherId) {
            void api
              .getPresence([otherId])
              .then((rows) => {
                if (requestedId !== conversationIdRef.current) return;
                const row = rows.find((r) => r.userId === otherId);
                if (row) setPeerPresence(row);
              })
              .catch(() => undefined);
          } else {
            setPeerPresence(null);
          }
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

  // Re-decrypt when keys become ready (load often finishes before ECDH setup).
  useEffect(() => {
    if (!encryptionReady) return;
    void decryptMany(messagesRef.current).then(setMessages);
  }, [encryptionReady, encryptionOn, decryptMany, conversationId]);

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
      const older = await decryptMany(normalizeMessages(data.messages));
      setMessages((prev) => {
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
  }, [conversationId, nextCursor, decryptMany]);

  useEffect(() => {
    if (!user) return;
    setPeerTyping(false);
    setPeerLastReadAt(null);
    setPeerLastDeliveredAt(null);
    setPeerPresence(null);
    setReplyTo(null);
    setActionMsg(null);
    setInfoMsg(null);
    setForwardMsg(null);
    setSnapOpen(false);
    setSecurityCode(null);
    // Instant paint from localStorage
    const warm = cachePeek<ConversationThread>(
      MsgKeys.thread(conversationId),
    );
    if (warm) {
      setThread(warm);
      setMessages(normalizeMessages(warm.messages));
      setNextCursor(warm.nextCursor);
      if (warm.peerLastReadAt) setPeerLastReadAt(warm.peerLastReadAt);
      if (warm.peerLastDeliveredAt) {
        setPeerLastDeliveredAt(warm.peerLastDeliveredAt);
      }
      setVanishMode(Boolean(warm.vanishMode));
      setDisappearAfterSec(warm.disappearAfterSec ?? null);
      setPinned(Boolean(warm.pinnedAt));
      setArchived(Boolean(warm.archivedAt));
      setMuted(
        Boolean(
          warm.mutedUntil && new Date(warm.mutedUntil).getTime() > Date.now(),
        ),
      );
      setLoading(false);
    } else {
      setNextCursor(null);
      setThread(null);
      setMessages([]);
      setLoading(true);
    }
    void load();
  }, [user?.id, conversationId, load, user]);

  // Presence heartbeat while chat is open
  useEffect(() => {
    if (!user?.id) return;
    void api.presenceHeartbeat().catch(() => undefined);
    const t = window.setInterval(() => {
      void api.presenceHeartbeat().catch(() => undefined);
    }, 40_000);
    return () => window.clearInterval(t);
  }, [user?.id, conversationId]);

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
      if (payload.readerId) {
        setThread((prev) => {
          if (!prev?.members) return prev;
          return {
            ...prev,
            members: prev.members.map((m) =>
              m.id === payload.readerId
                ? { ...m, lastReadAt: payload.readAt! }
                : m,
            ),
          };
        });
      }
    };

    const onDelivered = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        deliveredAt?: string;
        userId?: string;
      };
      if (!payload?.conversationId || !payload.deliveredAt) return;
      if (payload.conversationId !== conversationIdRef.current) return;
      if (payload.userId && payload.userId === userIdRef.current) return;
      setPeerLastDeliveredAt((prev) => {
        if (!prev) return payload.deliveredAt!;
        return new Date(payload.deliveredAt!).getTime() >
          new Date(prev).getTime()
          ? payload.deliveredAt!
          : prev;
      });
    };

    const onPresence = (...args: unknown[]) => {
      const payload = args[0] as PresenceState | undefined;
      if (!payload?.userId) return;
      const otherId = threadRef.current?.otherUser?.id;
      if (!otherId || payload.userId !== otherId) return;
      setPeerPresence(payload);
    };

    const onReaction = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        messageId?: string;
        reactions?: ChatMessage["reactions"];
        userId?: string;
        emoji?: string | null;
      };
      if (!payload?.conversationId || !payload.messageId) return;
      if (payload.conversationId !== conversationIdRef.current) return;
      const t = threadRef.current;
      setMessages((prev) =>
        prev.map((m) => {
          if (m.id !== payload.messageId) return m;
          if (payload.reactions) return { ...m, reactions: payload.reactions };
          if (!payload.userId) return m;
          // Server sends a per-user delta: { userId, emoji | null }.
          const member =
            t?.members?.find((x) => x.id === payload.userId) ??
            (t?.otherUser?.id === payload.userId ? t.otherUser : null);
          return withReaction(
            m,
            payload.userId,
            payload.emoji ?? null,
            {
              username: member?.username ?? "",
              avatarUrl: member?.avatarUrl ?? null,
            },
            viewerIdRef.current,
          );
        }),
      );
    };

    const onUnsent = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        messageId?: string;
      };
      if (!payload?.conversationId || !payload.messageId) return;
      if (payload.conversationId !== conversationIdRef.current) return;
      setMessages((prev) =>
        prev.map((m) =>
          m.id === payload.messageId
            ? {
                ...m,
                deletedForAll: true,
                text: null,
                mediaUrl: null,
                decryptedText: undefined,
              }
            : m,
        ),
      );
    };

    const onUpdated = (...args: unknown[]) => {
      const payload = args[0] as {
        conversationId?: string;
        message?: ChatMessage;
      };
      if (!payload?.conversationId || !payload.message) return;
      if (payload.conversationId !== conversationIdRef.current) return;
      upsertMessage({
        ...payload.message,
        isOwn: userIdRef.current
          ? payload.message.senderId === userIdRef.current
          : Boolean(payload.message.isOwn),
      });
    };

    const offNew = onRealtime("message:new", onNew);
    const offTyping = onRealtime("typing", onTyping);
    const offRead = onRealtime("message:read", onRead);
    const offDelivered = onRealtime("message:delivered", onDelivered);
    const offPresence = onRealtime("presence:update", onPresence);
    const offReaction = onRealtime("message:reaction", onReaction);
    const offUnsent = onRealtime("message:unsent", onUnsent);
    const offUpdated = onRealtime("message:updated", onUpdated);
    const offConnect = onRealtime("connect", syncLive);
    const offDisconnect = onRealtime("disconnect", syncLive);
    sock?.connect();

    return () => {
      offNew();
      offTyping();
      offRead();
      offDelivered();
      offPresence();
      offReaction();
      offUnsent();
      offUpdated();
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
        const replyToId =
          payload.type === "TEXT" ? payload.replyToId : undefined;
        const vanish =
          "vanishMode" in payload && payload.vanishMode
            ? true
            : vanishMode || undefined;
        const body: SendBody = {
          conversationId,
          clientId,
          type: payload.type,
          replyToId,
          vanishMode: vanish,
        };
        let plainText: string | undefined;
        if (payload.type === "TEXT") {
          plainText = payload.text;
          body.text = await encryptOutgoing(payload.text);
        } else if (payload.type === "MUSIC") {
          body.mediaUrl = payload.mediaUrl;
          body.durationMs = payload.durationMs;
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
              : payload.type === "MUSIC"
                ? {
                    type: "MUSIC" as const,
                    mediaUrl: payload.mediaUrl,
                    text: payload.text,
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
          replyToId: replyToId ?? null,
          vanishMode: Boolean(vanish),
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
        setReplyTo(null);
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
            clientId,
            replyToId: body.replyToId,
            vanishMode: body.vanishMode,
          });

        // Socket ack path only exists on Socket.IO; Ably mode sends over HTTP.
        if (
          sock?.connected &&
          sock.transport === "socket" &&
          payload.type === "TEXT"
        ) {
          sock
            .timeout(5000)
            .emit(
              "message:send",
              {
                conversationId,
                text: body.text,
                clientId,
                type: "TEXT",
                replyToId: body.replyToId,
                vanishMode: body.vanishMode,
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
    [thread, user, conversationId, upsertMessage, encryptOutgoing, vanishMode],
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

  // Streaks change at most once a day; re-check after a confirmed message
  // only while there's no streak yet or it's at risk.
  const lastConfirmedId = [...messages]
    .reverse()
    .find((m) => !m.pending && !m.failed)?.id;
  const streakStale =
    thread?.kind !== "GROUP" &&
    thread?.status === "ACCEPTED" &&
    (!thread?.streak || thread.streak.atRisk);
  const streakCheckedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!streakStale || !lastConfirmedId) return;
    if (streakCheckedFor.current === null) {
      // Initial load already carried the streak.
      streakCheckedFor.current = lastConfirmedId;
      return;
    }
    if (streakCheckedFor.current === lastConfirmedId) return;
    streakCheckedFor.current = lastConfirmedId;
    const id = conversationId;
    const t = window.setTimeout(() => {
      void api
        .getStreak(id)
        .then(({ streak }) => {
          setThread((prev) =>
            prev && prev.id === id ? { ...prev, streak } : prev,
          );
        })
        .catch(() => undefined);
    }, 800);
    return () => window.clearTimeout(t);
  }, [streakStale, lastConfirmedId, conversationId]);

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

  const myMember = thread.members?.find((m) => m.id === user.id);
  const canManageGroup =
    isGroup &&
    (myMember?.role === "OWNER" || myMember?.role === "ADMIN");

  const subtitle = peerTyping ? (
    <span className="z-msg-typing-label text-[var(--z-accent)]">
      {isGroup ? "Someone is typing…" : "typing…"}
    </span>
  ) : isGroup ? (
    `${memberCount} member${memberCount === 1 ? "" : "s"}`
  ) : (
    formatPresenceSubtitle(
      peerPresence,
      thread.otherUser ? `@${thread.otherUser.username}` : "Chat",
    )
  );

  const sharedMedia = messages.filter(
    (m) =>
      (m.type === "IMAGE" || m.type === "GIF" || m.type === "POST_SHARE") &&
      (m.mediaUrl || m.sharedPost?.imageUrl),
  );

  const sharedLinks = (() => {
    const urlRegex = /https?:\/\/[^\s<>"']+/gi;
    const found: { id: string; url: string; host: string; createdAt: string }[] = [];
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (!m || m.deletedForAll) continue;
      const body = m.decryptedText ?? m.text;
      if (!body) continue;
      const matches = body.match(urlRegex);
      if (!matches) continue;
      for (const rawUrl of matches) {
        const clean = rawUrl.replace(/[.,;!?)]+$/, "");
        try {
          const u = new URL(clean);
          found.push({
            id: `${m.id}-${clean}`,
            url: clean,
            host: u.hostname.replace(/^www\./, ""),
            createdAt: m.createdAt,
          });
        } catch {
          /* ignore malformed */
        }
      }
    }
    return found.slice(0, 20);
  })();

  const searchMatches = (() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [] as LocalMessage[];
    return messages.filter((m) => {
      if (m.deletedForAll) return false;
      const body = (m.decryptedText ?? m.text ?? "").toLowerCase();
      return body.includes(q);
    });
  })();

  function jumpToMessageById(messageId: string) {
    const el = document.getElementById(`msg-${messageId}`);
    if (!el) return;
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    el.classList.remove("z-msg-flash");
    void el.offsetWidth;
    el.classList.add("z-msg-flash");
    window.setTimeout(() => el.classList.remove("z-msg-flash"), 1600);
  }

  function stepSearchMatch(delta: number) {
    if (searchMatches.length === 0) return;
    const nextIdx =
      (searchMatchIdx + delta + searchMatches.length) % searchMatches.length;
    setSearchMatchIdx(nextIdx);
    const target = searchMatches[nextIdx];
    if (target) jumpToMessageById(target.id);
  }

  function retryFailed(m: LocalMessage) {
    if (!m.retryPayload || !m.failed) return;
    setMessages((prev) =>
      prev.filter((x) => x.clientId !== m.clientId && x.id !== m.id),
    );
    const p = m.retryPayload;
    if (p.type === "TEXT" && p.text) sendMessage({ type: "TEXT", text: p.text });
    else if (p.type === "VOICE" && p.mediaUrl && p.durationMs != null) {
      sendMessage({
        type: "VOICE",
        mediaUrl: p.mediaUrl,
        durationMs: p.durationMs,
      });
    } else if (p.type === "MUSIC" && p.mediaUrl && p.text) {
      sendMessage({
        type: "MUSIC",
        mediaUrl: p.mediaUrl,
        text: p.text,
        durationMs: p.durationMs,
      });
    } else if ((p.type === "IMAGE" || p.type === "GIF") && p.mediaUrl) {
      sendMessage({ type: p.type, mediaUrl: p.mediaUrl, text: p.text });
    }
  }

  async function startCall(kind: "AUDIO" | "VIDEO") {
    try {
      await shellStartCall(conversationId, kind, {
        name: otherName || "Chat",
        avatarUrl: headerAvatar,
      });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start call");
    }
  }

  async function openForwardPicker(msg: LocalMessage) {
    try {
      const rows = await api.listInbox();
      setForwardTargets(rows.filter((t) => t.id !== conversationId));
      setForwardPicked(new Set());
      setForwardMsg(msg);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Could not load conversations",
      );
    }
  }

  async function sendForward() {
    if (!forwardMsg || forwardPicked.size === 0 || forwardBusy) return;
    setForwardBusy(true);
    try {
      const res = await api.forwardMessages(
        [forwardMsg.id],
        [...forwardPicked],
        forwardMsg.decryptedText
          ? { [forwardMsg.id]: forwardMsg.decryptedText }
          : undefined,
      );
      setForwardMsg(null);
      if (res.failed > 0) {
        toast.error(`Forwarded to ${res.forwarded}, ${res.failed} failed`);
      } else {
        toast.success(
          res.forwarded === 1 ? "Forwarded" : `Forwarded to ${res.forwarded} chats`,
        );
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : "Could not forward");
    } finally {
      setForwardBusy(false);
    }
  }

  return (
    <div
      className={[
        "relative flex min-h-0 flex-1 overflow-hidden",
        vanishMode ? "z-msg-vanish" : "",
      ].join(" ")}
      data-vanish={vanishMode ? "true" : undefined}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        {!live ? (
          <div className="shrink-0 border-b border-[var(--z-border)] bg-[var(--z-surface-soft)] px-3 py-1.5 text-center text-[11px] font-medium text-[var(--z-muted)]">
            Waiting for network… Cached messages stay available.
          </div>
        ) : null}
        {!isGroup && otherName ? (
          <StreakWarning streak={thread.streak} name={otherName} />
        ) : null}
        {!isGroup && otherName ? (
          <PeerQuietBanner quiet={thread.peerQuiet} name={otherName} />
        ) : null}
        {vanishMode ? (
          <div className="z-msg-vanish-banner shrink-0 px-3 py-1.5 text-center text-[11px] font-medium">
            Vanish mode · Messages disappear after they’re seen
          </div>
        ) : null}
        <header
          className="z-msg-header flex h-[60px] shrink-0 items-center gap-2.5 px-3 sm:px-4"
          data-elevated="true"
        >
          <Link
            href="/messages"
            className="z-icon-btn !h-10 !w-10 md:hidden"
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
            className="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-1 text-left transition-colors hover:bg-[var(--z-hover)] sm:px-1.5"
          >
            <Avatar
              src={headerAvatar}
              name={otherName || "Chat"}
              size="sm"
              className="!h-10 !w-10 ring-2 ring-[var(--z-accent-soft)]"
            />
            <div className="min-w-0">
              <p className="flex items-center gap-1.5 truncate text-[15px] font-semibold leading-5 tracking-tight">
                {otherName || "Chat"}
                {!isGroup ? <StreakBadge streak={thread.streak} className="ml-0.5" /> : null}
                {encryptionOn ? (
                  <span
                    title="End-to-end encrypted"
                    aria-label="Encrypted"
                    className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[var(--z-accent-soft)] text-[var(--z-accent)]"
                  >
                    <svg
                      viewBox="0 0 24 24"
                      className="h-3 w-3"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                    >
                      <rect x="5" y="11" width="14" height="10" rx="2" />
                      <path
                        strokeLinecap="round"
                        d="M8 11V8a4 4 0 0 1 8 0v3"
                      />
                    </svg>
                  </span>
                ) : null}
              </p>
              <p className="truncate text-xs text-[var(--z-muted)]">
                {subtitle}
              </p>
            </div>
          </button>

          {canReply && !isGroup ? (
            <>
              <button
                type="button"
                className="z-icon-btn !h-9 !w-9"
                aria-label="Audio call"
                onClick={() => void startCall("AUDIO")}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M6.5 4.5c.8-.8 2.1-.7 2.8.2l1.2 1.6c.6.8.5 1.9-.2 2.6l-.8.8a12.4 12.4 0 0 0 5.1 5.1l.8-.8c.7-.7 1.8-.8 2.6-.2l1.6 1.2c.9.7 1 2 .2 2.8l-1 1.1c-.7.8-1.8 1.1-2.8.8C10.3 18.2 5.8 13.7 4 7.9c-.3-1 .0-2.1.8-2.8l.7-.6z"
                  />
                </svg>
              </button>
              <button
                type="button"
                className="z-icon-btn !h-9 !w-9"
                aria-label="Video call"
                onClick={() => void startCall("VIDEO")}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                >
                  <rect x="3" y="7" width="12" height="10" rx="2" />
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m15 10.5 5-2.5v8l-5-2.5"
                  />
                </svg>
              </button>
            </>
          ) : null}

          <button
            type="button"
            onClick={() => {
              setSearchOpen((v) => {
                const next = !v;
                if (next) {
                  window.setTimeout(() => searchInputRef.current?.focus(), 30);
                } else {
                  setSearchQuery("");
                }
                return next;
              });
            }}
            className={[
              "z-icon-btn !h-9 !w-9",
              searchOpen ? "!bg-[var(--z-accent-soft)] !text-[var(--z-accent)]" : "",
            ].join(" ")}
            aria-label="Search in conversation"
            aria-pressed={searchOpen}
            title="Search in conversation"
          >
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="h-5 w-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.7"
            >
              <circle cx="11" cy="11" r="6.5" />
              <path strokeLinecap="round" d="m16 16 4 4" />
            </svg>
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

        {searchOpen ? (
          <div className="flex shrink-0 items-center gap-2 border-b border-[var(--z-border)] bg-[var(--z-surface)] px-3 py-2 z-enter">
            <svg
              aria-hidden
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0 text-[var(--z-muted)]"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
            >
              <circle cx="11" cy="11" r="6.5" />
              <path strokeLinecap="round" d="m16 16 4 4" />
            </svg>
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const v = e.target.value;
                setSearchQuery(v);
                setSearchMatchIdx(0);
                const q = v.trim().toLowerCase();
                if (q) {
                  const first = messages.find(
                    (m) =>
                      !m.deletedForAll &&
                      (m.decryptedText ?? m.text ?? "").toLowerCase().includes(q),
                  );
                  if (first) jumpToMessageById(first.id);
                }
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  stepSearchMatch(e.shiftKey ? -1 : 1);
                }
                if (e.key === "Escape") {
                  e.preventDefault();
                  setSearchOpen(false);
                  setSearchQuery("");
                }
              }}
              placeholder="Find in conversation…"
              className="h-8 min-w-0 flex-1 bg-transparent text-sm text-[var(--z-text)] outline-none placeholder:text-[var(--z-muted)]"
            />
            {searchQuery.trim() ? (
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--z-muted)]">
                {searchMatches.length > 0
                  ? `${Math.min(searchMatchIdx + 1, searchMatches.length)} / ${searchMatches.length}`
                  : "0 matches"}
              </span>
            ) : null}
            <div className="flex shrink-0 items-center gap-0.5">
              <button
                type="button"
                disabled={searchMatches.length === 0}
                onClick={() => stepSearchMatch(-1)}
                aria-label="Previous match"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)] disabled:opacity-35"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m18 15-6-6-6 6" />
                </svg>
              </button>
              <button
                type="button"
                disabled={searchMatches.length === 0}
                onClick={() => stepSearchMatch(1)}
                aria-label="Next match"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)] disabled:opacity-35"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
                </svg>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(false);
                  setSearchQuery("");
                }}
                aria-label="Close search"
                className="flex h-7 w-7 items-center justify-center rounded-full text-[var(--z-muted)] hover:bg-[var(--z-hover)] hover:text-[var(--z-text)]"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
                  <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
          </div>
        ) : null}

        {shellCall?.conversationId === conversationId && callMinimized ? (
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-black/10 bg-[#31c452] px-3 py-2.5 text-[13px] font-semibold text-white">
            <button
              type="button"
              className="min-w-0 flex-1 truncate text-left"
              onClick={expandCall}
            >
              Tap to return to{" "}
              {shellCall.kind === "VIDEO" ? "video" : "audio"} call
            </button>
            <button
              type="button"
              className="shrink-0 rounded-full bg-white/20 px-3 py-1 text-[12px] font-semibold"
              onClick={() => void shellEndCall()}
            >
              End
            </button>
          </div>
        ) : null}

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
                onClick={() => setConfirmDeclineOpen(true)}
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
          onSendText={(text) => sendMessage({ type: "TEXT", text })}
          messages={messages}
          otherUser={thread.otherUser}
          members={thread.members}
          viewerId={user?.id}
          isGroup={isGroup}
          encryptionOn={encryptionOn}
          peerLastReadAt={peerLastReadAt}
          peerLastDeliveredAt={peerLastDeliveredAt}
          peerTyping={peerTyping}
          embedded
          hasMore={Boolean(nextCursor)}
          loadingMore={loadingMore}
          onLoadMore={() => void loadOlder()}
          onRetry={retryFailed}
          onOpenActions={setActionMsg}
          onSeenInfo={setInfoMsg}
          onReactEmoji={toggleReaction}
          onReply={startReply}
          header={
            <div className="z-msg-hero flex flex-col items-center px-2 pb-8 pt-8">
              <Avatar
                src={headerAvatar}
                name={otherName || "Chat"}
                size="md"
                className="z-msg-hero-avatar !h-[84px] !w-[84px] !text-2xl"
              />
              <p className="mt-4 text-xl font-semibold tracking-tight">
                {otherName}
              </p>
              {isGroup ? (
                <p className="mt-1 text-sm text-[var(--z-muted)]">
                  {memberCount} members · Group chat
                </p>
              ) : thread.otherUser ? (
                <>
                  <p className="mt-1 text-sm text-[var(--z-muted)]">
                    @{thread.otherUser.username}
                  </p>
                  <Link
                    href={`/${thread.otherUser.username}`}
                    className="mt-4 inline-flex h-9 items-center rounded-full border border-[var(--z-border)] bg-[var(--z-surface)]/80 px-4 text-xs font-semibold text-[var(--z-text)] shadow-[var(--z-shadow-soft)] transition-all hover:border-[var(--z-accent)] hover:text-[var(--z-accent)]"
                  >
                    View profile
                  </Link>
                </>
              ) : null}
              {encryptionOn ? (
                <p className="mt-4 flex items-center gap-1.5 text-[11px] font-medium text-[var(--z-muted)]">
                  <LockIcon size={11} aria-hidden />
                  End-to-end encrypted
                </p>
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
            replyTo={replyTo}
            onCancelReply={() => setReplyTo(null)}
            vanishMode={vanishMode}
            onSnap={
              thread?.kind !== "GROUP" && thread?.otherUser
                ? () => setSnapOpen(true)
                : undefined
            }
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
                  className="mt-4 inline-flex h-9 items-center rounded-full bg-[var(--z-accent)] px-4 text-sm font-medium text-[var(--z-ink-fg)] transition-transform hover:bg-[var(--z-accent-hover)] active:scale-[0.98]"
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
                    const mutedUntil = next
                      ? new Date(
                          Date.now() + 7 * 24 * 60 * 60 * 1000,
                        ).toISOString()
                      : null;
                    void api
                      .updateThreadPrefs(conversationId, { mutedUntil })
                      .catch(() => setMuted(!next));
                  }}
                >
                  <span>Mute notifications</span>
                  <span className="text-xs font-medium text-[var(--z-muted)]">
                    {muted ? "1 week" : "Off"}
                  </span>
                </button>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-left text-sm hover:bg-[var(--z-hover)]"
                  onClick={() => {
                    const next = !pinned;
                    setPinned(next);
                    void api
                      .updateThreadPrefs(conversationId, { pinned: next })
                      .catch(() => setPinned(!next));
                  }}
                >
                  <span>Pin chat</span>
                  <span className="text-xs font-medium text-[var(--z-muted)]">
                    {pinned ? "On" : "Off"}
                  </span>
                </button>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-left text-sm hover:bg-[var(--z-hover)]"
                  onClick={() => {
                    const next = !archived;
                    setArchived(next);
                    void api
                      .updateThreadPrefs(conversationId, { archived: next })
                      .catch(() => setArchived(!next));
                  }}
                >
                  <span>Archive</span>
                  <span className="text-xs font-medium text-[var(--z-muted)]">
                    {archived ? "On" : "Off"}
                  </span>
                </button>
                <div className="rounded-[10px] px-3 py-2.5">
                  <p className="mb-2 text-sm">Disappearing messages</p>
                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        { label: "Off", value: null },
                        { label: "24h", value: 86400 },
                        { label: "7d", value: 604800 },
                        { label: "90d", value: 7776000 },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.label}
                        type="button"
                        className="z-chip"
                        data-active={disappearAfterSec === opt.value}
                        onClick={() => {
                          setDisappearAfterSec(opt.value);
                          void api
                            .setDisappear(conversationId, opt.value)
                            .catch(() =>
                              setDisappearAfterSec(
                                thread.disappearAfterSec ?? null,
                              ),
                            );
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  type="button"
                  className="flex w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-left text-sm hover:bg-[var(--z-hover)]"
                  onClick={() => {
                    const next = !vanishMode;
                    setVanishMode(next);
                    void api
                      .setVanish(conversationId, next)
                      .catch(() => setVanishMode(!next));
                  }}
                >
                  <span>Vanish mode</span>
                  <span className="text-xs font-medium text-[var(--z-muted)]">
                    {vanishMode ? "On" : "Off"}
                  </span>
                </button>
                {encryptionOn ? (
                  <>
                    <p className="flex gap-2 rounded-[10px] bg-[var(--z-accent-soft)] px-3 py-2.5 text-xs leading-relaxed text-[var(--z-muted)]">
                      <LockIcon size={14} className="mt-0.5 shrink-0" aria-hidden />
                      <span>End-to-end encrypted. Only people in this chat can read these messages.</span>
                    </p>
                    <button
                      type="button"
                      className="flex w-full items-center justify-between rounded-[10px] px-3 py-2.5 text-left text-sm hover:bg-[var(--z-hover)]"
                      onClick={() => {
                        void api
                          .getSecurityCode(conversationId)
                          .then((res) =>
                            setSecurityCode({
                              code: res.code,
                              qrPayload: res.qrPayload,
                            }),
                          )
                          .catch((err) =>
                            setError(
                              err instanceof ApiError
                                ? err.message
                                : "Could not load security code",
                            ),
                          );
                      }}
                    >
                      <span>Security code</span>
                      <span className="text-xs font-medium text-[var(--z-muted)]">
                        View
                      </span>
                    </button>
                  </>
                ) : null}
                {isGroup && canManageGroup ? (
                  <>
                    <button
                      type="button"
                      className="block w-full rounded-[10px] px-3 py-2.5 text-left text-sm hover:bg-[var(--z-hover)]"
                      onClick={() => setAddMemberOpen(true)}
                    >
                      Add member
                    </button>
                    <button
                      type="button"
                      className="block w-full rounded-[10px] px-3 py-2.5 text-left text-sm hover:bg-[var(--z-hover)]"
                      onClick={() => setRenameGroupOpen(true)}
                    >
                      Rename group
                    </button>
                  </>
                ) : null}
                {isGroup ? (
                  <button
                    type="button"
                    className="block w-full rounded-[10px] px-3 py-2.5 text-left text-sm text-[var(--z-danger)] hover:bg-[var(--z-danger-soft)]"
                    onClick={() => setConfirmLeaveGroup(true)}
                  >
                    Leave group
                  </button>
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

              {sharedMedia.length > 0 || sharedLinks.length > 0 ? (
                <div className="border-t border-[var(--z-border)] px-3 py-3">
                  <div className="mb-2.5 flex items-center justify-between px-1">
                    <p className="text-xs font-semibold uppercase tracking-wide text-[var(--z-muted)]">
                      Shared content
                    </p>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={() => setSharedTab("media")}
                        className="z-chip !px-2.5 !py-0.5 !text-[11px]"
                        data-active={sharedTab === "media"}
                      >
                        Media ({sharedMedia.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSharedTab("links")}
                        className="z-chip !px-2.5 !py-0.5 !text-[11px]"
                        data-active={sharedTab === "links"}
                      >
                        Links ({sharedLinks.length})
                      </button>
                    </div>
                  </div>

                  {sharedTab === "media" ? (
                    sharedMedia.length === 0 ? (
                      <p className="py-4 text-center text-xs text-[var(--z-muted)]">
                        No photos or posts shared yet
                      </p>
                    ) : (
                      <div className="grid grid-cols-3 gap-1.5">
                        {sharedMedia.slice(-12).reverse().map((m) => {
                          const src =
                            m.type === "POST_SHARE"
                              ? m.sharedPost?.imageUrl
                              : m.mediaUrl;
                          if (!src) return null;
                          return (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => jumpToMessageById(m.id)}
                              title="Jump to message"
                              className="relative aspect-square overflow-hidden rounded-lg bg-[var(--z-surface-soft)] transition-opacity hover:opacity-85"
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
                            </button>
                          );
                        })}
                      </div>
                    )
                  ) : sharedLinks.length === 0 ? (
                    <p className="py-4 text-center text-xs text-[var(--z-muted)]">
                      No links shared in this conversation
                    </p>
                  ) : (
                    <ul className="space-y-1.5">
                      {sharedLinks.map((item) => (
                        <li key={item.id}>
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="block rounded-[10px] border border-[var(--z-border)] bg-[var(--z-surface-soft)] px-2.5 py-2 transition-colors hover:border-[var(--z-border-strong)]"
                          >
                            <p className="truncate font-mono text-[10px] uppercase tracking-wider text-[var(--z-muted)]">
                              {item.host}
                            </p>
                            <p className="mt-0.5 truncate text-xs font-medium text-[var(--z-text)]">
                              {item.url}
                            </p>
                          </a>
                        </li>
                      ))}
                    </ul>
                  )}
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
                        <div className="flex items-center gap-2 px-2 py-2">
                          <Link
                            href={`/${m.username}`}
                            className="flex min-w-0 flex-1 items-center gap-3 rounded-[var(--z-radius-sm)] transition-colors hover:bg-[var(--z-hover)]"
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
                                {m.role && m.role !== "MEMBER" ? (
                                  <span className="ml-1 text-[10px] font-semibold uppercase text-[var(--z-muted)]">
                                    {m.role}
                                  </span>
                                ) : null}
                              </p>
                              <p className="truncate text-xs text-[var(--z-muted)]">
                                @{m.username}
                              </p>
                            </div>
                          </Link>
                          {canManageGroup && m.id !== user.id ? (
                            <InlineConfirmButton
                              label="Remove"
                              confirmLabel="Remove"
                              tone="danger"
                              onConfirm={() => {
                                void api
                                  .removeGroupMember(
                                    conversationId,
                                    m.username,
                                  )
                                  .then(() => {
                                    toast.message(`Removed @${m.username}`);
                                    void load({ silent: true });
                                  })
                                  .catch((err) =>
                                    setError(
                                      err instanceof ApiError
                                        ? err.message
                                        : "Could not remove",
                                    ),
                                  );
                              }}
                            />
                          ) : null}
                        </div>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          </aside>
        </>
      ) : null}

      {actionMsg ? (
        <MessageActionsSheet
          message={actionMsg}
          onClose={() => setActionMsg(null)}
          onReact={(emoji) => toggleReaction(actionMsg, emoji)}
          onReply={() => startReply(actionMsg)}
          onCopy={() => {
            const text = actionMsg.decryptedText ?? actionMsg.text;
            if (text) {
              void navigator.clipboard.writeText(text);
              toast.copy("Message copied");
            }
          }}
          onUnsend={() => {
            setUnsendTarget(actionMsg);
          }}
          onForward={() => {
            void openForwardPicker(actionMsg);
          }}
          onInfo={() => setInfoMsg(actionMsg)}
        />
      ) : null}

      <PromptDialog
        open={addMemberOpen}
        title="Add member to group"
        description="Enter the username of the person you want to add."
        placeholder="username"
        maxLength={40}
        confirmLabel="Add member"
        onCancel={() => setAddMemberOpen(false)}
        onConfirm={(val) => {
          const username = val.trim().replace(/^@/, "");
          if (!username) return;
          setAddMemberOpen(false);
          void api
            .addGroupMembers(conversationId, [username])
            .then((data) => {
              setThread(data);
              toast.message(`Added @${username}`);
            })
            .catch((err) =>
              setError(
                err instanceof ApiError ? err.message : "Could not add member",
              ),
            );
        }}
      />

      <PromptDialog
        open={renameGroupOpen}
        title="Rename group"
        description="Choose a clear name for everyone in this conversation."
        initialValue={thread.title ?? ""}
        placeholder="Group name"
        maxLength={80}
        confirmLabel="Save name"
        onCancel={() => setRenameGroupOpen(false)}
        onConfirm={(title) => {
          setRenameGroupOpen(false);
          void api
            .renameGroup(conversationId, title)
            .then((data) => {
              setThread(data);
              toast.message("Group renamed");
            })
            .catch((err) =>
              setError(
                err instanceof ApiError ? err.message : "Could not rename",
              ),
            );
        }}
      />

      <ConfirmDialog
        open={confirmLeaveGroup}
        title="Leave this group?"
        description="You won't receive new messages from this group unless someone adds you back."
        contextPreview={thread.title || "Group conversation"}
        confirmLabel="Leave group"
        cancelLabel="Stay"
        tone="danger"
        onCancel={() => setConfirmLeaveGroup(false)}
        onConfirm={() => {
          setConfirmLeaveGroup(false);
          void api
            .leaveGroup(conversationId)
            .then(() => router.push("/messages"))
            .catch((err) =>
              setError(
                err instanceof ApiError ? err.message : "Could not leave group",
              ),
            );
        }}
      />

      <ConfirmDialog
        open={confirmDeclineOpen}
        title="Decline message request?"
        description="This conversation will be removed from your requests."
        contextPreview={
          thread.otherUser ? `@${thread.otherUser.username}` : undefined
        }
        confirmLabel="Decline"
        cancelLabel="Cancel"
        tone="danger"
        busy={busy}
        onCancel={() => setConfirmDeclineOpen(false)}
        onConfirm={() => {
          setConfirmDeclineOpen(false);
          void onDecline();
        }}
      />

      <ConfirmDialog
        open={Boolean(unsendTarget)}
        title="Unsend message for everyone?"
        description="This message will be permanently removed for all people in the chat."
        contextPreview={
          unsendTarget ? replyPreviewText(unsendTarget) : undefined
        }
        confirmLabel="Unsend"
        cancelLabel="Keep message"
        tone="danger"
        onCancel={() => setUnsendTarget(null)}
        onConfirm={() => {
          const target = unsendTarget;
          setUnsendTarget(null);
          if (!target) return;
          void api
            .unsendMessage(target.id)
            .then(() => {
              setMessages((prev) =>
                prev.map((m) =>
                  m.id === target.id
                    ? {
                        ...m,
                        deletedForAll: true,
                        text: null,
                        mediaUrl: null,
                        decryptedText: undefined,
                      }
                    : m,
                ),
              );
              toast.message("Message unsent");
            })
            .catch((err) =>
              setError(
                err instanceof ApiError ? err.message : "Could not unsend",
              ),
            );
        }}
      />

      {infoMsg ? (
        <div className="fixed inset-0 z-[250] flex items-end justify-center sm:items-center sm:p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/45"
            aria-label="Close"
            onClick={() => setInfoMsg(null)}
          />
          <div className="relative z-10 flex max-h-[70vh] w-full max-w-sm flex-col overflow-hidden rounded-t-[20px] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow)] sm:rounded-[16px]">
            <div className="border-b border-[var(--z-border)] px-4 py-3">
              <p className="text-center text-sm font-semibold">Message info</p>
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
              {(() => {
                const createdMs = new Date(infoMsg.createdAt).getTime();
                const rows: {
                  id: string;
                  username: string;
                  fullName: string | null;
                  avatarUrl: string | null;
                  seenAt: string;
                }[] =
                  isGroup && thread.members
                    ? thread.members
                        .filter(
                          (m) =>
                            m.id !== user?.id &&
                            m.id !== infoMsg.senderId &&
                            Boolean(m.lastReadAt) &&
                            new Date(m.lastReadAt!).getTime() >= createdMs,
                        )
                        .map((m) => ({
                          id: m.id,
                          username: m.username,
                          fullName: m.fullName,
                          avatarUrl: m.avatarUrl,
                          seenAt: m.lastReadAt!,
                        }))
                    : thread.otherUser &&
                        peerLastReadAt &&
                        createdMs <= new Date(peerLastReadAt).getTime()
                      ? [
                          {
                            id: thread.otherUser.id,
                            username: thread.otherUser.username,
                            fullName: thread.otherUser.fullName,
                            avatarUrl: thread.otherUser.avatarUrl,
                            seenAt: peerLastReadAt,
                          },
                        ]
                      : [];
                if (rows.length === 0) {
                  return (
                    <li className="px-3 py-8 text-center text-sm text-[var(--z-muted)]">
                      Not seen yet
                    </li>
                  );
                }
                return rows.map((m) => (
                  <li
                    key={m.id}
                    className="flex items-center gap-3 rounded-[12px] px-2 py-2.5"
                  >
                    <Avatar
                      src={m.avatarUrl}
                      name={m.fullName?.trim() || m.username}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">
                        {m.fullName?.trim() || m.username}
                      </p>
                      <p className="truncate text-xs text-[var(--z-muted)]">
                        {`Seen ${new Date(m.seenAt).toLocaleString()}`}
                      </p>
                    </div>
                  </li>
                ));
              })()}
            </ul>
            <button
              type="button"
              className="border-t border-[var(--z-border)] px-4 py-3.5 text-center text-[15px] font-semibold hover:bg-[var(--z-hover)]"
              onClick={() => setInfoMsg(null)}
            >
              Close
            </button>
          </div>
        </div>
      ) : null}

      <CaptureStudio
        open={snapOpen && Boolean(thread?.otherUser)}
        mode="snap"
        snapTo={thread?.otherUser?.username}
        onClose={() => setSnapOpen(false)}
      />

      {forwardMsg ? (
        <div className="fixed inset-0 z-[250] flex items-end justify-center sm:items-center sm:p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/45"
            aria-label="Close"
            onClick={() => setForwardMsg(null)}
          />
          <div className="relative z-10 flex max-h-[70vh] w-full max-w-sm flex-col overflow-hidden rounded-t-[20px] border border-[var(--z-border)] bg-[var(--z-surface)] shadow-[var(--z-shadow)] sm:rounded-[16px]">
            <div className="border-b border-[var(--z-border)] px-4 py-3">
              <p className="text-center text-sm font-semibold">Forward to</p>
            </div>
            <ul className="min-h-0 flex-1 overflow-y-auto">
              {forwardTargets.length === 0 ? (
                <li className="px-4 py-8 text-center text-sm text-[var(--z-muted)]">
                  No other chats yet
                </li>
              ) : (
                forwardTargets.map((t) => {
                  const name =
                    t.kind === "GROUP"
                      ? t.title || "Group"
                      : t.otherUser?.fullName?.trim() ||
                        t.otherUser?.username ||
                        "Chat";
                  const picked = forwardPicked.has(t.id);
                  return (
                    <li key={t.id}>
                      <button
                        type="button"
                        aria-pressed={picked}
                        className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-[var(--z-hover)]"
                        onClick={() => {
                          setForwardPicked((prev) => {
                            const next = new Set(prev);
                            if (next.has(t.id)) next.delete(t.id);
                            else next.add(t.id);
                            return next;
                          });
                        }}
                      >
                        <Avatar
                          src={
                            t.kind === "GROUP"
                              ? t.members?.[0]?.avatarUrl ?? null
                              : t.otherUser?.avatarUrl ?? null
                          }
                          name={name}
                          size="sm"
                          className="!h-9 !w-9"
                        />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {name}
                        </span>
                        <span
                          aria-hidden
                          className={[
                            "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[11px] font-bold",
                            picked
                              ? "border-[var(--z-accent)] bg-[var(--z-accent)] text-white"
                              : "border-[var(--z-border-strong)]",
                          ].join(" ")}
                        >
                          {picked ? "✓" : ""}
                        </span>
                      </button>
                    </li>
                  );
                })
              )}
            </ul>
            <div className="flex gap-2 border-t border-[var(--z-border)] p-3">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => setForwardMsg(null)}
              >
                Cancel
              </Button>
              <Button
                className="flex-1"
                disabled={forwardPicked.size === 0 || forwardBusy}
                onClick={() => void sendForward()}
              >
                {forwardBusy
                  ? "Sending…"
                  : forwardPicked.size > 1
                    ? `Send to ${forwardPicked.size}`
                    : "Send"}
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {securityCode ? (
        <div className="fixed inset-0 z-[250] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-black/45"
            aria-label="Close"
            onClick={() => setSecurityCode(null)}
          />
          <div className="relative z-10 w-full max-w-sm rounded-[16px] border border-[var(--z-border)] bg-[var(--z-surface)] p-5 shadow-[var(--z-shadow)]">
            <h2 className="text-center text-base font-semibold">
              Security code
            </h2>
            <p className="mt-4 text-center font-mono text-[15px] leading-7 tracking-[0.18em] text-[var(--z-text)]">
              {(securityCode.code.match(/.{1,5}/g) ?? [securityCode.code]).join(
                " ",
              )}
            </p>
            {securityCode.qrPayload ? (
              <p className="mt-3 break-all rounded-[10px] bg-[var(--z-surface-soft)] px-3 py-2 text-center font-mono text-[10px] text-[var(--z-muted)]">
                {securityCode.qrPayload}
              </p>
            ) : null}
            <p className="mt-3 text-center text-xs text-[var(--z-muted)]">
              Compare this code with the other person to verify encryption.
            </p>
            <div className="mt-4 flex gap-2">
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  void navigator.clipboard.writeText(securityCode.code);
                }}
              >
                Copy
              </Button>
              <Button className="flex-1" onClick={() => setSecurityCode(null)}>
                Done
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
