import { Injectable, Logger } from '@nestjs/common';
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

@Injectable()
export class MessagesRealtimeService {
  private readonly logger = new Logger(MessagesRealtimeService.name);
  /** Always the `/ws` namespace — never the root Server. */
  private nsp: Namespace | null = null;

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
    const nsp = this.nsp;
    if (!nsp) {
      this.logger.warn('emitNewMessage skipped — socket namespace not bound');
      return;
    }

    const createdAt =
      payload.message.createdAt instanceof Date
        ? payload.message.createdAt.toISOString()
        : payload.message.createdAt;

    for (const id of participantIds) {
      const room = userRoom(id);
      nsp.to(room).emit('message:new', {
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
    const nsp = this.nsp;
    if (!nsp) {
      this.logger.warn('emitInboxPing skipped — socket namespace not bound');
      return;
    }
    for (const id of participantIds) {
      nsp.to(userRoom(id)).emit('inbox:updated', {
        conversationId,
        ...extra,
      });
    }
  }

  emitNotification(
    recipientId: string,
    notification: Record<string, unknown>,
  ) {
    const nsp = this.nsp;
    if (!nsp) {
      this.logger.warn('emitNotification skipped — socket namespace not bound');
      return;
    }
    nsp.to(userRoom(recipientId)).emit('notification:new', notification);
  }

  emitTyping(
    recipientId: string,
    payload: { conversationId: string; userId: string; typing: boolean },
  ) {
    const nsp = this.nsp;
    if (!nsp) return;
    nsp.to(userRoom(recipientId)).emit('typing', payload);
  }

  emitRead(
    recipientId: string,
    payload: { conversationId: string; readerId: string; readAt: string },
  ) {
    const nsp = this.nsp;
    if (!nsp) return;
    nsp.to(userRoom(recipientId)).emit('message:read', payload);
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
    const nsp = this.nsp;
    if (!nsp) return;
    nsp.to(userRoom(recipientId)).emit('message:reaction', payload);
  }

  emitMessageUpdated(
    recipientId: string,
    payload: {
      conversationId: string;
      message: Record<string, unknown>;
    },
  ) {
    const nsp = this.nsp;
    if (!nsp) return;
    nsp.to(userRoom(recipientId)).emit('message:updated', payload);
  }

  emitMessageUnsent(
    recipientId: string,
    payload: { conversationId: string; messageId: string },
  ) {
    const nsp = this.nsp;
    if (!nsp) return;
    nsp.to(userRoom(recipientId)).emit('message:unsent', payload);
  }

  emitDelivered(
    recipientId: string,
    payload: {
      conversationId: string;
      userId: string;
      deliveredAt: string;
    },
  ) {
    const nsp = this.nsp;
    if (!nsp) return;
    nsp.to(userRoom(recipientId)).emit('message:delivered', payload);
  }

  emitPresence(
    recipientId: string,
    payload: {
      userId: string;
      online: boolean;
      lastSeenAt: string;
    },
  ) {
    const nsp = this.nsp;
    if (!nsp) return;
    nsp.to(userRoom(recipientId)).emit('presence:update', payload);
  }

  emitCall(
    recipientId: string,
    payload: {
      conversationId: string;
      call: Record<string, unknown>;
    },
  ) {
    const nsp = this.nsp;
    if (!nsp) return;
    nsp.to(userRoom(recipientId)).emit('call:update', payload);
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
    const nsp = this.nsp;
    if (!nsp) return;
    nsp.to(userRoom(recipientId)).emit('call:signal', payload);
  }

  emitThreadUpdated(
    recipientId: string,
    payload: {
      conversationId: string;
      patch: Record<string, unknown>;
    },
  ) {
    const nsp = this.nsp;
    if (!nsp) return;
    nsp.to(userRoom(recipientId)).emit('thread:updated', payload);
  }
}

function userRoom(userId: string) {
  return `user:${userId}`;
}
