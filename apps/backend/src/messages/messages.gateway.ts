import { Inject, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  OnGatewayInit,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { MessageType, UserStatus } from '@prisma/client';
import type { Server, Socket } from 'socket.io';
import { PrismaService } from '../prisma/prisma.service';
import { MessagesFeaturesService } from './messages-features.service';
import { MessagesRealtimeService } from './messages-realtime.service';
import type { MessagesService } from './messages.service';
import { MESSAGES_SERVICE } from './messages.tokens';

type AccessPayload = {
  sub: string;
  sid: string;
  did: string;
};

type SendPayload = {
  conversationId: string;
  text?: string;
  type?: MessageType;
  mediaUrl?: string;
  durationMs?: number;
  sharedPostId?: string;
  sharedStoryId?: string;
  clientId?: string;
  replyToId?: string;
  vanishMode?: boolean;
};

@WebSocketGateway({
  namespace: '/ws',
  transports: ['polling', 'websocket'],
  cors: {
    origin: true,
    credentials: true,
    methods: ['GET', 'POST'],
  },
})
export class MessagesGateway
  implements OnGatewayInit, OnGatewayConnection, OnGatewayDisconnect
{
  private readonly logger = new Logger(MessagesGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
    @Inject(MESSAGES_SERVICE)
    private readonly messagesService: MessagesService,
    private readonly features: MessagesFeaturesService,
    private readonly realtime: MessagesRealtimeService,
  ) {}

  afterInit(server: Server) {
    this.realtime.bindServer(server ?? this.server);
  }

  async handleConnection(client: Socket) {
    // Prefer the decorator-injected server (always the /ws namespace)
    this.realtime.bindServer(this.server ?? client.nsp);

    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ||
        extractBearer(client.handshake.headers.authorization);
      if (!token) {
        this.rejectAuth(client, 'missing token');
        return;
      }

      const payload = await this.jwt.verifyAsync<AccessPayload>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });

      const [user, session] = await Promise.all([
        this.prisma.user.findUnique({ where: { id: payload.sub } }),
        this.prisma.session.findUnique({ where: { id: payload.sid } }),
      ]);

      if (
        !user ||
        user.status !== UserStatus.ACTIVE ||
        !session ||
        session.revokedAt ||
        session.userId !== user.id
      ) {
        this.rejectAuth(client, 'inactive user/session');
        return;
      }

      client.data.userId = user.id;
      await client.join(userRoom(user.id));
      this.logger.debug(`WS joined ${userRoom(user.id)}`);
      void this.features.presenceHeartbeat(user.id).catch(() => undefined);
    } catch (err) {
      this.rejectAuth(
        client,
        err instanceof Error ? err.message : 'auth failed',
      );
    }
  }

  private rejectAuth(client: Socket, reason: string) {
    this.logger.debug(`WS reject: ${reason}`);
    client.emit('auth:error', { reason });
    client.disconnect(true);
  }

  handleDisconnect(client: Socket) {
    const userId = client.data?.userId as string | undefined;
    if (userId) {
      void this.features.presenceOffline(userId).catch(() => undefined);
    }
  }

  @SubscribeMessage('typing')
  async handleTyping(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: { conversationId?: string; typing?: boolean },
  ) {
    const userId = client.data?.userId as string | undefined;
    if (!userId || !body?.conversationId) return { ok: false as const };
    try {
      const peers = await this.messagesService.participantIds(
        body.conversationId,
        userId,
      );
      if (peers.length === 0) {
        // Fallback: check legacy DIRECT pair
        const conv = await this.prisma.conversation.findUnique({
          where: { id: body.conversationId },
        });
        if (
          !conv ||
          (conv.userLowId !== userId && conv.userHighId !== userId)
        ) {
          return { ok: false as const };
        }
      }
      for (const peerId of peers) {
        this.realtime.emitTyping(peerId, {
          conversationId: body.conversationId,
          userId,
          typing: Boolean(body.typing),
        });
      }
      return { ok: true as const };
    } catch {
      return { ok: false as const };
    }
  }

  @SubscribeMessage('message:send')
  async handleSend(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: SendPayload,
  ) {
    const userId = client.data?.userId as string | undefined;
    if (!userId) {
      return { ok: false as const, error: 'Unauthorized', clientId: body?.clientId };
    }
    if (!body?.conversationId) {
      return { ok: false as const, error: 'Invalid payload', clientId: body?.clientId };
    }

    try {
      const message = await this.messagesService.sendInConversation(
        userId,
        body.conversationId,
        {
          type: body.type,
          text: body.text,
          mediaUrl: body.mediaUrl,
          durationMs: body.durationMs,
          sharedPostId: body.sharedPostId,
          sharedStoryId: body.sharedStoryId,
          clientId: body.clientId,
          replyToId: body.replyToId,
          vanishMode: body.vanishMode,
        },
      );
      return {
        ok: true as const,
        clientId: body.clientId,
        message,
      };
    } catch (err) {
      const error =
        err && typeof err === 'object' && 'message' in err
          ? String((err as { message: unknown }).message)
          : 'Could not send';
      return { ok: false as const, error, clientId: body.clientId };
    }
  }

  @SubscribeMessage('presence:heartbeat')
  async handlePresence(@ConnectedSocket() client: Socket) {
    const userId = client.data?.userId as string | undefined;
    if (!userId) return { ok: false as const };
    await this.features.presenceHeartbeat(userId);
    return { ok: true as const };
  }

  @SubscribeMessage('message:delivered')
  async handleDelivered(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { conversationId?: string },
  ) {
    const userId = client.data?.userId as string | undefined;
    if (!userId || !body?.conversationId) return { ok: false as const };
    try {
      await this.features.markDelivered(userId, body.conversationId);
      return { ok: true as const };
    } catch {
      return { ok: false as const };
    }
  }

  @SubscribeMessage('call:signal')
  async handleCallSignal(
    @ConnectedSocket() client: Socket,
    @MessageBody()
    body: {
      conversationId?: string;
      callId?: string;
      signal?: {
        type?: 'offer' | 'answer' | 'ice';
        sdp?: string;
        candidate?: unknown;
      };
    },
  ) {
    const userId = client.data?.userId as string | undefined;
    if (
      !userId ||
      !body?.conversationId ||
      !body.callId ||
      !body.signal?.type
    ) {
      return { ok: false as const };
    }
    try {
      const peers = await this.messagesService.participantIds(
        body.conversationId,
        userId,
      );
      if (peers.length === 0) {
        const conv = await this.prisma.conversation.findUnique({
          where: { id: body.conversationId },
          select: { userLowId: true, userHighId: true },
        });
        if (
          !conv ||
          (conv.userLowId !== userId && conv.userHighId !== userId)
        ) {
          return { ok: false as const };
        }
        const other =
          conv.userLowId === userId ? conv.userHighId : conv.userLowId;
        if (other) {
          this.realtime.emitCallSignal(other, {
            conversationId: body.conversationId,
            callId: body.callId,
            fromUserId: userId,
            signal: body.signal as Record<string, unknown>,
          });
        }
        return { ok: true as const };
      }
      for (const peerId of peers) {
        this.realtime.emitCallSignal(peerId, {
          conversationId: body.conversationId,
          callId: body.callId,
          fromUserId: userId,
          signal: body.signal as Record<string, unknown>,
        });
      }
      return { ok: true as const };
    } catch {
      return { ok: false as const };
    }
  }
}

function userRoom(userId: string) {
  return `user:${userId}`;
}

function extractBearer(header?: string) {
  if (!header?.startsWith('Bearer ')) return undefined;
  return header.slice(7);
}
