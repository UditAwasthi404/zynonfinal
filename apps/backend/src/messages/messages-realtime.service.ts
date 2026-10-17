import { Injectable, Logger } from '@nestjs/common';
import * as Ably from 'ably';
import type { Namespace, Server } from 'socket.io';

type NewMessagePayload = {
  conversationId: string;
  message: {
    id: string;
    type?: string;
    text: string | null;
    mediaUrl?: string | null;
    durationMs?: number | null;
    sharedPostId?: string | null;
    sharedPost?: unknown;
    sharedStoryId?: string | null;
    sharedStory?: unknown;
    createdAt: Date | string;
    senderId: string;
    sender: {
      id: string;
      username: string;
      fullName: string | null;
      avatarUrl: string | null;
    };
  };
};

/** Upper bound for awaiting in-flight Ably publishes before a response ends. */
const FLUSH_TIMEOUT_MS = 3000;

@Injectable()
export class MessagesRealtimeService {
  private readonly logger = new Logger(MessagesRealtimeService.name);
  /** Always the `/ws` namespace — never the root Server. */
  private nsp: Namespace | null = null;
  /**
   * Ably REST publisher. Socket.IO can't hold connections on Vercel Functions,
   * so when ABLY_API_KEY is set every event is also published to the per-user
   * Ably channel `user:<id>` (same event names + payloads as the socket rooms).
   */
  private readonly ably: Ably.Rest | null;
  private readonly pending = new Set<Promise<unknown>>();

  constructor() {
    const key = process.env.ABLY_API_KEY?.trim();
    this.ably = key ? new Ably.Rest({ key }) : null;
    if (this.ably) {
      this.logger.log('Realtime delivery via Ably enabled');
    }
  }

  get ablyEnabled() {
    return this.ably !== null;
  }

  /**
   * Ably TokenRequest for a browser/mobile client: subscribe-only on that
   * user's own channel. Returns null when Ably isn't configured.
   */
  async createClientTokenRequest(userId: string) {
    if (!this.ably) return null;
    return this.ably.auth.createTokenRequest({
      clientId: userId,
      capability: JSON.stringify({ [userRoom(userId)]: ['subscribe'] }),
      ttl: 60 * 60 * 1000,
    });
  }

  /**
   * Wait (bounded) for in-flight Ably publishes. Serverless functions may be
   * frozen right after the response is sent, so the HTTP interceptor calls
   * this before completing each request.
   */
  async flush() {
    if (this.pending.size === 0) return;
    const all = Promise.allSettled(Array.from(this.pending));
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<void>((resolve) => {
      timer = setTimeout(resolve, FLUSH_TIMEOUT_MS);
    });
    await Promise.race([all, timeout]);
    if (timer) clearTimeout(timer);
  }

  /** Fan an event out to one user: Ably channel (if configured) + socket room. */
  private deliver(userId: string, event: string, payload: unknown) {
    if (this.ably) {
      const p = this.ably.channels
        .get(userRoom(userId))
        .publish(event, payload)
        .catch((err: unknown) => {
          this.logger.warn(
            `Ably publish ${event} → ${userRoom(userId)} failed: ${
              err instanceof Error ? err.message : String(err)
            }`,
          );
        })
        .finally(() => {
          this.pending.delete(p);
        });
      this.pending.add(p);
    }
    this.nsp?.to(userRoom(userId)).emit(event, payload);
  }

  bindServer(server: Server | Namespace | null | undefined) {
    if (!server) return;

    // Nest may hand us either the root Server or the gateway Namespace.
    const nsp =
      'name' in server && typeof server.name === 'string'
        ? (server as Namespace)
        : (server as Server).of('/ws');

    this.nsp = nsp;
    this.logger.log(`Realtime bound to namespace "${nsp.name}"`);
  }

  emitNewMessage(participantIds: string[], payload: NewMessagePayload) {
    if (!this.nsp && !this.ably) {
      this.logger.warn('emitNewMessage skipped — no realtime transport');
      return;
    }

    const createdAt =
      payload.message.createdAt instanceof Date
        ? payload.message.createdAt.toISOString()
        : payload.message.createdAt;

    for (const id of participantIds) {
      this.deliver(id, 'message:new', {
        conversationId: payload.conversationId,
        message: {
          ...payload.message,
          createdAt,
          isOwn: payload.message.senderId === id,
        },
      });
    }
  }

  emitInboxPing(
    participantIds: string[],
    conversationId: string,
    extra?: { unreadConversationCount?: number },
  ) {
    for (const id of participantIds) {
      this.deliver(id, 'inbox:updated', {
        conversationId,
        ...extra,
      });
    }
  }

  emitNotification(
    recipientId: string,
    notification: Record<string, unknown>,
  ) {
    this.deliver(recipientId, 'notification:new', notification);
  }

  emitTyping(
    recipientId: string,
    payload: { conversationId: string; userId: string; typing: boolean },
  ) {
    this.deliver(recipientId, 'typing', payload);
  }

  emitRead(
    recipientId: string,
    payload: { conversationId: string; readerId: string; readAt: string },
  ) {
    this.deliver(recipientId, 'message:read', payload);
  }

  emitReaction(
    recipientId: string,
    payload: {
      conversationId: string;
      messageId: string;
      userId: string;
      emoji: string | null;
    },
  ) {
    this.deliver(recipientId, 'message:reaction', payload);
  }

  emitMessageUpdated(
    recipientId: string,
    payload: {
      conversationId: string;
      message: Record<string, unknown>;
    },
  ) {
    this.deliver(recipientId, 'message:updated', payload);
  }

  emitMessageUnsent(
    recipientId: string,
    payload: { conversationId: string; messageId: string },
  ) {
    this.deliver(recipientId, 'message:unsent', payload);
  }

  emitDelivered(
    recipientId: string,
    payload: {
      conversationId: string;
      userId: string;
      deliveredAt: string;
    },
  ) {
    this.deliver(recipientId, 'message:delivered', payload);
  }

  emitPresence(
    recipientId: string,
    payload: {
      userId: string;
      online: boolean;
      lastSeenAt: string;
    },
  ) {
    this.deliver(recipientId, 'presence:update', payload);
  }

  emitCall(
    recipientId: string,
    payload: {
      conversationId: string;
      call: Record<string, unknown>;
    },
  ) {
    this.deliver(recipientId, 'call:update', payload);
  }

  emitCallSignal(
    recipientId: string,
    payload: {
      conversationId: string;
      callId: string;
      fromUserId: string;
      signal: Record<string, unknown>;
    },
  ) {
    this.deliver(recipientId, 'call:signal', payload);
  }

  emitThreadUpdated(
    recipientId: string,
    payload: {
      conversationId: string;
      patch: Record<string, unknown>;
    },
  ) {
    this.deliver(recipientId, 'thread:updated', payload);
  }
}

function userRoom(userId: string) {
  return `user:${userId}`;
}
