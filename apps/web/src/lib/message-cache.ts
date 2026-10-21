import type {
  ChatMessage,
  ConversationThread,
  InboxThread,
} from "@/lib/types";
import { CacheTTL, cachePeek, cacheSet } from "@/lib/query-cache";

/** Cap persisted messages per thread so localStorage stays bounded. */
const MAX_THREAD_MESSAGES = 400;

export const MsgKeys = {
  inbox: "messages:inbox",
  requests: "messages:requests",
  unread: "messages:unread-count",
  thread: (id: string) => `messages:thread:${id}`,
  gifs: (kind: "gif" | "sticker", q: string) =>
    `messages:${kind}s:${q.trim().toLowerCase() || "_"}`,
} as const;

function previewText(m: {
  type?: string;
  text: string | null;
}): string {
  if (m.type === "STORY_REPLY") {
    const reply = m.text?.trim();
    return reply
      ? `Replied to your story: ${reply}`
      : "Replied to your story";
  }
  if (m.type === "STORY_SHARE") {
    return m.text?.trim() || "Shared a story";
  }
  if (m.type === "SNAP") return "Sent a snap";
  if (m.type === "SNAP") return "Sent a snap";
  return (
    m.text?.trim() ||
    (m.type === "IMAGE"
      ? "Photo"
      : m.type === "GIF"
        ? "GIF"
        : m.type === "VOICE"
          ? "Voice message"
          : m.type === "POST_SHARE"
            ? "Shared a post"
            : "Message")
  );
}

function iso(value: string | Date): string {
  return typeof value === "string" ? value : new Date(value).toISOString();
}

function stripLocalFlags(messages: ChatMessage[]): ChatMessage[] {
  return messages
    .filter((m) => {
      const local = m as ChatMessage & { pending?: boolean; failed?: boolean };
      return !local.pending && !local.failed;
    })
    .map((m) => {
      const local = m as ChatMessage & {
        pending?: boolean;
        failed?: boolean;
        clientId?: string;
      };
      return {
        id: local.id,
        type: local.type,
        text: local.text,
        mediaUrl: local.mediaUrl,
        durationMs: local.durationMs,
        sharedPostId: local.sharedPostId,
        sharedPost: local.sharedPost,
        sharedStoryId: local.sharedStoryId,
        sharedStory: local.sharedStory,
        createdAt: local.createdAt,
        senderId: local.senderId,
        sender: local.sender,
        isOwn: local.isOwn,
        conversationId: local.conversationId,
      };
    });
}

function trimMessages(messages: ChatMessage[]): ChatMessage[] {
  if (messages.length <= MAX_THREAD_MESSAGES) return messages;
  return messages.slice(messages.length - MAX_THREAD_MESSAGES);
}

export function setCachedInbox(threads: InboxThread[]) {
  cacheSet(MsgKeys.inbox, threads, CacheTTL.inbox);
}

export function setCachedRequests(threads: InboxThread[]) {
  cacheSet(MsgKeys.requests, threads, CacheTTL.messageRequests);
}

export function setCachedUnread(count: number) {
  cacheSet(MsgKeys.unread, { count }, CacheTTL.msgUnread);
}

/** Window event carrying the DM unread-conversation count. */
export const MSG_UNREAD_EVENT = "zynon:msg-unread";

/**
 * Cache the unread count and tell the nav badge right away, so the badge
 * always matches what the inbox shows (no wait for the next socket event).
 */
export function publishUnread(count: number) {
  setCachedUnread(count);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(MSG_UNREAD_EVENT, { detail: count }));
  }
}

export function setCachedThread(thread: ConversationThread) {
  cacheSet(
    MsgKeys.thread(thread.id),
    {
      ...thread,
      messages: trimMessages(stripLocalFlags(thread.messages)),
    },
    CacheTTL.conversation,
  );
}

/** Persist first-page (or accumulated) thread snapshot from live state. */
export function persistThreadSnapshot(
  conversationId: string,
  meta: ConversationThread | null,
  messages: ChatMessage[],
  nextCursor: string | null,
) {
  if (!meta || meta.id !== conversationId) return;
  setCachedThread({
    ...meta,
    messages: trimMessages(stripLocalFlags(messages)),
    nextCursor,
  });
}

export function clearInboxUnread(conversationId: string) {
  const inbox = cachePeek<InboxThread[]>(MsgKeys.inbox);
  if (!inbox) return;
  const next = inbox.map((t) =>
    t.id === conversationId ? { ...t, unread: false, unreadCount: 0 } : t,
  );
  setCachedInbox(next);
}

export function patchInboxFromMessage(
  conversationId: string,
  message: ChatMessage,
  viewerId: string,
  activeConversationId?: string,
): InboxThread[] | undefined {
  const inbox = cachePeek<InboxThread[]>(MsgKeys.inbox);
  if (!inbox) return undefined;

  const idx = inbox.findIndex((t) => t.id === conversationId);
  if (idx < 0) return undefined;

  const isOwn = message.senderId === viewerId || Boolean(message.isOwn);
  const viewing = conversationId === activeConversationId;
  const next: InboxThread = {
    ...inbox[idx],
    lastMessage: {
      id: message.id,
      type: message.type,
      text: previewText(message),
      createdAt: iso(message.createdAt),
      senderId: message.senderId,
      isOwn,
    },
    updatedAt: iso(message.createdAt),
    unread: isOwn || viewing ? false : true,
    unreadCount:
      isOwn || viewing ? 0 : (inbox[idx].unreadCount ?? 0) + 1,
  };

  const patched = [next, ...inbox.filter((_, i) => i !== idx)];
  setCachedInbox(patched);
  return patched;
}

export function upsertCachedThreadMessage(
  conversationId: string,
  message: ChatMessage,
) {
  const cached = cachePeek<ConversationThread>(MsgKeys.thread(conversationId));
  if (!cached) return;

  const clean = stripLocalFlags([message])[0];
  if (!clean) return;

  const without = cached.messages.filter(
    (m) => m.id !== clean.id && m.id !== (message as { clientId?: string }).clientId,
  );
  const messages = trimMessages([...without, clean]);
  setCachedThread({ ...cached, messages });
}

export function seedThreadFromCreate(thread: ConversationThread) {
  setCachedThread(thread);
  const inbox = cachePeek<InboxThread[]>(MsgKeys.inbox) ?? [];
  if (inbox.some((t) => t.id === thread.id)) return;

  const last = thread.messages[thread.messages.length - 1] ?? null;
  const row: InboxThread = {
    id: thread.id,
    kind: thread.kind,
    title: thread.title,
    status: thread.status,
    otherUser: thread.otherUser,
    members: thread.members?.map(({ role: _r, ...u }) => u),
    lastMessage: last
      ? {
          id: last.id,
          type: last.type,
          text: previewText(last),
          createdAt: iso(last.createdAt),
          senderId: last.senderId,
          isOwn: last.isOwn,
        }
      : null,
    unread: false,
    unreadCount: 0,
    updatedAt: last ? iso(last.createdAt) : new Date().toISOString(),
  };
  setCachedInbox([row, ...inbox]);
}

export function gifCacheKey(kind: "gif" | "sticker", q: string) {
  return MsgKeys.gifs(kind, q);
}

export function gifTtl(kind: "gif" | "sticker") {
  return kind === "sticker" ? CacheTTL.stickers : CacheTTL.gifs;
}
