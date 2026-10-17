import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  CallKind,
  CallStatus,
  ConversationKind,
  ConversationRole,
  MessageType,
  UserStatus,
  type Conversation,
  type ConversationMember,
} from '@prisma/client';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { MessagesRealtimeService } from './messages-realtime.service';

const EDIT_WINDOW_MS = 15 * 60 * 1000;
/** A call still RINGING after this is treated as abandoned. */
const STALE_RINGING_MS = 60 * 1000;
/** An ACTIVE call older than this is treated as abandoned (no heartbeat). */
const STALE_ACTIVE_MS = 4 * 60 * 60 * 1000;

const userCard = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

@Injectable()
export class MessagesFeaturesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: MessagesRealtimeService,
  ) {}

  // ── Reactions ────────────────────────────────────────────────────────────

  async react(userId: string, messageId: string, emoji: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        conversationId: true,
        deletedAt: true,
      },
    });
    if (!message || message.deletedAt) {
      throw new NotFoundException('Message not found');
    }
    await this.requireParticipant(userId, message.conversationId);

    const trimmed = emoji.trim();
    if (!trimmed) {
      await this.prisma.messageReaction.deleteMany({
        where: { messageId, userId },
      });
      await this.emitToConversationPeers(message.conversationId, (peerId) => {
        this.realtime.emitReaction(peerId, {
          conversationId: message.conversationId,
          messageId,
          userId,
          emoji: null,
        });
      });
      return { messageId, emoji: null, removed: true as const };
    }

    if (trimmed.length > 32) {
      throw new BadRequestException('Emoji too long');
    }

    const reaction = await this.prisma.messageReaction.upsert({
      where: { messageId_userId: { messageId, userId } },
      create: { messageId, userId, emoji: trimmed },
      update: { emoji: trimmed },
    });

    await this.emitToConversationPeers(message.conversationId, (peerId) => {
      this.realtime.emitReaction(peerId, {
        conversationId: message.conversationId,
        messageId,
        userId,
        emoji: reaction.emoji,
      });
    });

    return {
      messageId,
      emoji: reaction.emoji,
      removed: false as const,
    };
  }

  // ── Unsend / edit ────────────────────────────────────────────────────────

  async unsend(userId: string, messageId: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
    });
    if (!message || message.deletedAt) {
      throw new NotFoundException('Message not found');
    }
    if (message.senderId !== userId) {
      throw new ForbiddenException('Only the sender can unsend this message');
    }
    await this.requireParticipant(userId, message.conversationId);

    const updated = await this.prisma.message.update({
      where: { id: messageId },
      data: {
        deletedAt: new Date(),
        deletedForAll: true,
        text: null,
        mediaUrl: null,
      },
      select: {
        id: true,
        conversationId: true,
        deletedAt: true,
        deletedForAll: true,
      },
    });

    await this.emitToConversationPeers(message.conversationId, (peerId) => {
      this.realtime.emitMessageUnsent(peerId, {
        conversationId: message.conversationId,
        messageId,
      });
    });

    return updated;
  }

  async editMessage(userId: string, messageId: string, text: string) {
    const message = await this.prisma.message.findUnique({
      where: { id: messageId },
    });
    if (!message || message.deletedAt) {
      throw new NotFoundException('Message not found');
    }
    if (message.senderId !== userId) {
      throw new ForbiddenException('Only the sender can edit this message');
    }
    if (message.type !== MessageType.TEXT) {
      throw new BadRequestException('Only text messages can be edited');
    }
    await this.requireParticipant(userId, message.conversationId);

    const age = Date.now() - message.createdAt.getTime();
    if (age > EDIT_WINDOW_MS) {
      throw new BadRequestException('Edit window has expired');
    }

    const trimmed = text.trim();
    if (!trimmed) {
      throw new BadRequestException('Message cannot be empty');
    }

    const updated = await this.prisma.message.update({
      where: { id: messageId },
      data: { text: trimmed, editedAt: new Date() },
      select: {
        id: true,
        conversationId: true,
        type: true,
        text: true,
        editedAt: true,
        senderId: true,
        createdAt: true,
      },
    });

    const patch = {
      id: updated.id,
      type: updated.type,
      text: updated.text,
      editedAt: updated.editedAt?.toISOString() ?? null,
      senderId: updated.senderId,
      createdAt: updated.createdAt.toISOString(),
    };

    await this.emitToConversationPeers(message.conversationId, (peerId) => {
      this.realtime.emitMessageUpdated(peerId, {
        conversationId: message.conversationId,
        message: patch,
      });
    });

    return updated;
  }

  // ── Forward ──────────────────────────────────────────────────────────────

  async forwardMessages(
    userId: string,
    messageIds: string[],
    conversationIds: string[],
  ) {
    const ids = [...new Set(messageIds)].filter(Boolean);
    const targets = [...new Set(conversationIds)].filter(Boolean);
    if (ids.length === 0 || targets.length === 0) {
      throw new BadRequestException('messageIds and conversationIds required');
    }
    if (ids.length > 50 || targets.length > 20) {
      throw new BadRequestException('Too many messages or conversations');
    }

    const sources = await this.prisma.message.findMany({
      where: {
        id: { in: ids },
        deletedAt: null,
      },
    });
    if (sources.length !== ids.length) {
      throw new NotFoundException('One or more messages not found');
    }

    for (const src of sources) {
      await this.requireParticipant(userId, src.conversationId);
    }

    const byId = new Map(sources.map((m) => [m.id, m]));
    const ordered = ids.map((id) => byId.get(id)!);
    const created: Array<{
      id: string;
      conversationId: string;
      forwardedFromId: string | null;
    }> = [];

    for (const conversationId of targets) {
      await this.requireParticipant(userId, conversationId);
      for (const src of ordered) {
        if (
          src.type === MessageType.SYSTEM ||
          src.type === MessageType.CALL
        ) {
          continue;
        }
        const message = await this.prisma.$transaction(async (tx) => {
          const row = await tx.message.create({
            data: {
              conversationId,
              senderId: userId,
              type: src.type,
              text: src.text,
              mediaUrl: src.mediaUrl,
              durationMs: src.durationMs,
              sharedPostId: src.sharedPostId,
              sharedStoryId: src.sharedStoryId,
              forwardedFromId: src.id,
            },
            select: {
              id: true,
              conversationId: true,
              type: true,
              text: true,
              mediaUrl: true,
              durationMs: true,
              sharedPostId: true,
              sharedStoryId: true,
              forwardedFromId: true,
              createdAt: true,
              senderId: true,
              sender: { select: userCard },
            },
          });
          await tx.conversation.update({
            where: { id: conversationId },
            data: { lastMessageAt: row.createdAt },
          });
          return row;
        });

        created.push({
          id: message.id,
          conversationId,
          forwardedFromId: message.forwardedFromId,
        });

        const participants = await this.participantIds(conversationId);
        this.realtime.emitNewMessage(participants, {
          conversationId,
          message: {
            id: message.id,
            type: message.type,
            text: message.text,
            mediaUrl: message.mediaUrl,
            durationMs: message.durationMs,
            sharedPostId: message.sharedPostId,
            sharedStoryId: message.sharedStoryId,
            createdAt: message.createdAt,
            senderId: message.senderId,
            sender: message.sender,
          },
        });
      }
    }

    return { forwarded: created.length, messages: created };
  }

  // ── Delivery / thread prefs ──────────────────────────────────────────────

  async markDelivered(userId: string, conversationId: string) {
    const conversation = await this.requireParticipant(userId, conversationId);
    const now = new Date();

    await this.prisma.conversationMember.updateMany({
      where: { conversationId, userId },
      data: { lastDeliveredAt: now },
    });

    if (conversation.kind === ConversationKind.DIRECT) {
      const isLow = conversation.userLowId === userId;
      await this.prisma.conversation.update({
        where: { id: conversationId },
        data: isLow
          ? { userLowLastDeliveredAt: now }
          : { userHighLastDeliveredAt: now },
      });
    }

    const deliveredAt = now.toISOString();
    await this.emitToConversationPeers(
      conversationId,
      (peerId) => {
        this.realtime.emitDelivered(peerId, {
          conversationId,
          userId,
          deliveredAt,
        });
      },
      userId,
    );

    return { conversationId, deliveredAt };
  }

  async updateThreadPrefs(
    userId: string,
    conversationId: string,
    prefs: {
      mutedUntil?: Date | string | null;
      pinned?: boolean;
      archived?: boolean;
      hidden?: boolean;
    },
  ) {
    await this.requireParticipant(userId, conversationId);

    const data: {
      mutedUntil?: Date | null;
      pinnedAt?: Date | null;
      archivedAt?: Date | null;
      hiddenAt?: Date | null;
    } = {};

    if (prefs.mutedUntil !== undefined) {
      data.mutedUntil =
        prefs.mutedUntil === null
          ? null
          : prefs.mutedUntil instanceof Date
            ? prefs.mutedUntil
            : new Date(prefs.mutedUntil);
    }
    if (prefs.pinned !== undefined) {
      data.pinnedAt = prefs.pinned ? new Date() : null;
    }
    if (prefs.archived !== undefined) {
      data.archivedAt = prefs.archived ? new Date() : null;
    }
    if (prefs.hidden !== undefined) {
      data.hiddenAt = prefs.hidden ? new Date() : null;
    }

    if (Object.keys(data).length === 0) {
      throw new BadRequestException('No preferences provided');
    }

    const member = await this.prisma.conversationMember.update({
      where: {
        conversationId_userId: { conversationId, userId },
      },
      data,
    });

    this.realtime.emitThreadUpdated(userId, {
      conversationId,
      patch: {
        mutedUntil: member.mutedUntil?.toISOString() ?? null,
        pinnedAt: member.pinnedAt?.toISOString() ?? null,
        archivedAt: member.archivedAt?.toISOString() ?? null,
        hiddenAt: member.hiddenAt?.toISOString() ?? null,
      },
    });

    return {
      conversationId,
      mutedUntil: member.mutedUntil,
      pinnedAt: member.pinnedAt,
      archivedAt: member.archivedAt,
      hiddenAt: member.hiddenAt,
    };
  }

  // ── Disappear / vanish / theme ───────────────────────────────────────────

  async setDisappear(
    userId: string,
    conversationId: string,
    disappearAfterSec: number | null,
  ) {
    const { conversation } = await this.requireCanManageThread(
      userId,
      conversationId,
    );

    if (
      disappearAfterSec !== null &&
      ![0, 86400, 604800, 7776000].includes(disappearAfterSec)
    ) {
      throw new BadRequestException('Invalid disappearAfterSec');
    }

    const value =
      disappearAfterSec === null || disappearAfterSec === 0
        ? null
        : disappearAfterSec;

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { disappearAfterSec: value },
    });

    const label =
      value === null
        ? 'Disappearing messages turned off'
        : `Disappearing messages set to ${formatDisappearLabel(value)}`;

    await this.appendSystemMessage(userId, conversationId, label);
    await this.emitThreadPatch(conversationId, {
      disappearAfterSec: value,
    });

    return { conversationId, disappearAfterSec: value, kind: conversation.kind };
  }

  async setVanish(userId: string, conversationId: string, on: boolean) {
    await this.requireCanManageThread(userId, conversationId);

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { vanishMode: on },
    });

    await this.appendSystemMessage(
      userId,
      conversationId,
      on ? 'Vanish mode turned on' : 'Vanish mode turned off',
    );
    await this.emitThreadPatch(conversationId, { vanishMode: on });

    return { conversationId, vanishMode: on };
  }

  async setTheme(
    userId: string,
    conversationId: string,
    theme: string | null,
  ) {
    await this.requireCanManageThread(userId, conversationId);

    const value =
      theme === null || theme.trim() === '' ? null : theme.trim().slice(0, 64);

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { theme: value },
    });

    await this.emitThreadPatch(conversationId, { theme: value });

    return { conversationId, theme: value };
  }

  // ── Presence ─────────────────────────────────────────────────────────────

  async presenceHeartbeat(userId: string) {
    const now = new Date();
    const row = await this.prisma.userPresence.upsert({
      where: { userId },
      create: { userId, online: true, lastSeenAt: now },
      update: { online: true, lastSeenAt: now },
    });

    const payload = {
      userId,
      online: true,
      lastSeenAt: row.lastSeenAt.toISOString(),
    };
    // Multi-device sync for the same user
    this.realtime.emitPresence(userId, payload);

    return payload;
  }

  async presenceOffline(userId: string) {
    const now = new Date();
    const row = await this.prisma.userPresence.upsert({
      where: { userId },
      create: { userId, online: false, lastSeenAt: now },
      update: { online: false, lastSeenAt: now },
    });

    const payload = {
      userId,
      online: false,
      lastSeenAt: row.lastSeenAt.toISOString(),
    };
    this.realtime.emitPresence(userId, payload);

    return payload;
  }

  async getPresence(viewerId: string, userIds: string[]) {
    void viewerId;
    const ids = [...new Set(userIds)].filter(Boolean).slice(0, 100);
    if (ids.length === 0) return [];

    const rows = await this.prisma.userPresence.findMany({
      where: { userId: { in: ids } },
    });
    const byId = new Map(rows.map((r) => [r.userId, r]));

    return ids.map((id) => {
      const row = byId.get(id);
      return {
        userId: id,
        online: row?.online ?? false,
        lastSeenAt: row?.lastSeenAt ?? null,
      };
    });
  }

  // ── Group management ─────────────────────────────────────────────────────

  async groupAddMembers(
    userId: string,
    conversationId: string,
    usernames: string[],
  ) {
    const { conversation, member } = await this.requireAdminOrOwner(
      userId,
      conversationId,
    );
    if (conversation.kind !== ConversationKind.GROUP) {
      throw new BadRequestException('Not a group conversation');
    }
    void member;

    const cleaned = [
      ...new Set(
        usernames
          .map((u) => u.trim().replace(/^@/, '').toLowerCase())
          .filter(Boolean),
      ),
    ];
    if (cleaned.length === 0) {
      throw new BadRequestException('No usernames provided');
    }

    const users = await this.prisma.user.findMany({
      where: { username: { in: cleaned }, status: UserStatus.ACTIVE },
      select: { id: true, username: true },
    });
    if (users.length !== cleaned.length) {
      throw new NotFoundException('One or more users not found');
    }

    const existing = await this.prisma.conversationMember.findMany({
      where: {
        conversationId,
        userId: { in: users.map((u) => u.id) },
      },
      select: { userId: true },
    });
    const existingSet = new Set(existing.map((e) => e.userId));
    const toAdd = users.filter((u) => !existingSet.has(u.id));

    if (toAdd.length > 0) {
      await this.prisma.conversationMember.createMany({
        data: toAdd.map((u) => ({
          conversationId,
          userId: u.id,
          role: ConversationRole.MEMBER,
        })),
      });
    }

    const names = toAdd.map((u) => u.username).join(', ');
    if (names) {
      await this.appendSystemMessage(
        userId,
        conversationId,
        `Added ${names}`,
      );
    }

    await this.emitThreadPatch(conversationId, {
      membersAdded: toAdd.map((u) => u.id),
    });

    return { conversationId, added: toAdd.map((u) => u.id) };
  }

  async groupRemoveMember(
    userId: string,
    conversationId: string,
    targetUserId: string,
  ) {
    const { conversation, member: actor } = await this.requireAdminOrOwner(
      userId,
      conversationId,
    );
    if (conversation.kind !== ConversationKind.GROUP) {
      throw new BadRequestException('Not a group conversation');
    }
    if (targetUserId === userId) {
      throw new BadRequestException('Use groupLeave to leave the group');
    }

    const target = await this.prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: { conversationId, userId: targetUserId },
      },
      include: { user: { select: { username: true } } },
    });
    if (!target) {
      throw new NotFoundException('Member not found');
    }
    if (
      target.role === ConversationRole.OWNER ||
      (target.role === ConversationRole.ADMIN &&
        actor.role !== ConversationRole.OWNER)
    ) {
      throw new ForbiddenException('Cannot remove this member');
    }

    await this.prisma.conversationMember.delete({
      where: {
        conversationId_userId: { conversationId, userId: targetUserId },
      },
    });

    await this.appendSystemMessage(
      userId,
      conversationId,
      `Removed ${target.user.username}`,
    );
    await this.emitThreadPatch(conversationId, {
      membersRemoved: [targetUserId],
    });
    this.realtime.emitThreadUpdated(targetUserId, {
      conversationId,
      patch: { removed: true },
    });

    return { conversationId, removed: targetUserId };
  }

  async groupSetRole(
    userId: string,
    conversationId: string,
    targetUserId: string,
    role: ConversationRole,
  ) {
    const { conversation, member: actor } = await this.requireAdminOrOwner(
      userId,
      conversationId,
    );
    if (conversation.kind !== ConversationKind.GROUP) {
      throw new BadRequestException('Not a group conversation');
    }
    if (role === ConversationRole.OWNER) {
      throw new BadRequestException('Cannot assign OWNER via setRole');
    }
    if (
      role !== ConversationRole.ADMIN &&
      role !== ConversationRole.MEMBER
    ) {
      throw new BadRequestException('Invalid role');
    }
    if (actor.role !== ConversationRole.OWNER && role === ConversationRole.ADMIN) {
      throw new ForbiddenException('Only the owner can promote admins');
    }

    const target = await this.prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: { conversationId, userId: targetUserId },
      },
    });
    if (!target) {
      throw new NotFoundException('Member not found');
    }
    if (target.role === ConversationRole.OWNER) {
      throw new ForbiddenException('Cannot change owner role');
    }

    const updated = await this.prisma.conversationMember.update({
      where: {
        conversationId_userId: { conversationId, userId: targetUserId },
      },
      data: { role },
    });

    await this.emitThreadPatch(conversationId, {
      roleChange: { userId: targetUserId, role },
    });

    return {
      conversationId,
      userId: targetUserId,
      role: updated.role,
    };
  }

  async groupLeave(userId: string, conversationId: string) {
    const { conversation, member } = await this.requireMemberRow(
      userId,
      conversationId,
    );
    if (conversation.kind !== ConversationKind.GROUP) {
      throw new BadRequestException('Not a group conversation');
    }

    if (member.role === ConversationRole.OWNER) {
      const otherAdmins = await this.prisma.conversationMember.findFirst({
        where: {
          conversationId,
          userId: { not: userId },
          role: {
            in: [ConversationRole.ADMIN, ConversationRole.OWNER],
          },
        },
        orderBy: { joinedAt: 'asc' },
      });
      const successor =
        otherAdmins ??
        (await this.prisma.conversationMember.findFirst({
          where: { conversationId, userId: { not: userId } },
          orderBy: { joinedAt: 'asc' },
        }));
      if (successor) {
        await this.prisma.conversationMember.update({
          where: { id: successor.id },
          data: { role: ConversationRole.OWNER },
        });
      }
    }

    await this.prisma.conversationMember.delete({
      where: {
        conversationId_userId: { conversationId, userId },
      },
    });

    const remaining = await this.participantIds(conversationId);
    for (const peerId of remaining) {
      this.realtime.emitThreadUpdated(peerId, {
        conversationId,
        patch: { membersRemoved: [userId] },
      });
    }
    this.realtime.emitThreadUpdated(userId, {
      conversationId,
      patch: { left: true },
    });

    return { conversationId, left: true as const };
  }

  async groupRename(
    userId: string,
    conversationId: string,
    title: string,
  ) {
    const { conversation } = await this.requireAdminOrOwner(
      userId,
      conversationId,
    );
    if (conversation.kind !== ConversationKind.GROUP) {
      throw new BadRequestException('Not a group conversation');
    }

    const name = title.trim().slice(0, 80);
    if (!name) {
      throw new BadRequestException('Title required');
    }

    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { title: name },
    });

    await this.appendSystemMessage(
      userId,
      conversationId,
      `Group renamed to "${name}"`,
    );
    await this.emitThreadPatch(conversationId, { title: name });

    return { conversationId, title: name };
  }

  // ── Calls ────────────────────────────────────────────────────────────────

  async startCall(
    userId: string,
    conversationId: string,
    kind: CallKind = CallKind.AUDIO,
  ) {
    await this.requireParticipant(userId, conversationId);

    const existing = await this.prisma.callSession.findFirst({
      where: {
        conversationId,
        status: { in: [CallStatus.RINGING, CallStatus.ACTIVE] },
      },
    });
    if (existing) {
      // Calls left RINGING/ACTIVE by a client that never sent /end (tab
      // closed, signaling failed) would block every new call. Auto-close
      // stale ones; still refuse while a genuinely live call exists.
      const now = Date.now();
      const stale =
        existing.status === CallStatus.RINGING
          ? now - existing.createdAt.getTime() > STALE_RINGING_MS ||
            existing.initiatorId === userId
          : now - (existing.startedAt ?? existing.createdAt).getTime() >
            STALE_ACTIVE_MS;
      if (!stale) {
        throw new BadRequestException('A call is already in progress');
      }
      await this.closeStaleCall(existing);
    }

    const call = await this.prisma.callSession.create({
      data: {
        conversationId,
        initiatorId: userId,
        kind,
        status: CallStatus.RINGING,
      },
    });

    await this.appendSystemMessage(
      userId,
      conversationId,
      kind === CallKind.VIDEO ? 'Video call started' : 'Audio call started',
      MessageType.CALL,
    );

    const payload = callToDto(call);
    // Notify everyone except the initiator (they already show outbound UI).
    await this.emitToConversationPeers(
      conversationId,
      (peerId) => {
        this.realtime.emitCall(peerId, { conversationId, call: payload });
      },
      userId,
    );

    return payload;
  }

  /** Mark an abandoned call MISSED/ENDED and tell peers so UIs clear. */
  private async closeStaleCall(call: {
    id: string;
    conversationId: string;
    status: CallStatus;
    startedAt: Date | null;
  }) {
    const endedAt = new Date();
    const status =
      call.status === CallStatus.RINGING ? CallStatus.MISSED : CallStatus.ENDED;
    const durationSec =
      call.startedAt != null
        ? Math.max(
            0,
            Math.round((endedAt.getTime() - call.startedAt.getTime()) / 1000),
          )
        : null;
    const res = await this.prisma.callSession.updateMany({
      where: {
        id: call.id,
        status: { in: [CallStatus.RINGING, CallStatus.ACTIVE] },
      },
      data: { status, endedAt, durationSec },
    });
    if (res.count === 0) return;
    const updated = await this.prisma.callSession.findUnique({
      where: { id: call.id },
    });
    if (!updated) return;
    const payload = callToDto(updated);
    await this.emitToConversationPeers(call.conversationId, (peerId) => {
      this.realtime.emitCall(peerId, {
        conversationId: call.conversationId,
        call: payload,
      });
    });
  }

  /**
   * WebRTC signaling relay over HTTP (Socket.IO can't run on Vercel).
   * Delivered as `call:signal` on each other member's realtime channel.
   */
  async relayCallSignal(
    userId: string,
    conversationId: string,
    callId: string,
    signal: Record<string, unknown>,
  ) {
    await this.requireParticipant(userId, conversationId);
    const call = await this.prisma.callSession.findUnique({
      where: { id: callId },
      select: { id: true, conversationId: true, status: true },
    });
    if (!call || call.conversationId !== conversationId) {
      throw new NotFoundException('Call not found');
    }
    if (
      call.status !== CallStatus.RINGING &&
      call.status !== CallStatus.ACTIVE
    ) {
      throw new BadRequestException('Call already ended');
    }
    await this.emitToConversationPeers(
      conversationId,
      (peerId) => {
        this.realtime.emitCallSignal(peerId, {
          conversationId,
          callId,
          fromUserId: userId,
          signal,
        });
      },
      userId,
    );
    return { ok: true as const };
  }

  /** Typing indicator over HTTP (replaces the socket `typing` emit). */
  async sendTyping(userId: string, conversationId: string, typing: boolean) {
    await this.requireParticipant(userId, conversationId);
    await this.emitToConversationPeers(
      conversationId,
      (peerId) => {
        this.realtime.emitTyping(peerId, { conversationId, userId, typing });
      },
      userId,
    );
    return { ok: true as const };
  }

  async answerCall(userId: string, callId: string) {
    const call = await this.prisma.callSession.findUnique({
      where: { id: callId },
    });
    if (!call) throw new NotFoundException('Call not found');
    await this.requireParticipant(userId, call.conversationId);

    if (call.initiatorId === userId) {
      throw new BadRequestException('Initiator cannot answer their own call');
    }
    if (call.status !== CallStatus.RINGING) {
      throw new BadRequestException('Call is not ringing');
    }

    const updated = await this.prisma.callSession.update({
      where: { id: callId },
      data: { status: CallStatus.ACTIVE, startedAt: new Date() },
    });

    const payload = callToDto(updated);
    await this.emitToConversationPeers(call.conversationId, (peerId) => {
      this.realtime.emitCall(peerId, {
        conversationId: call.conversationId,
        call: payload,
      });
    });

    return payload;
  }

  async endCall(userId: string, callId: string) {
    const call = await this.prisma.callSession.findUnique({
      where: { id: callId },
    });
    if (!call) throw new NotFoundException('Call not found');
    await this.requireParticipant(userId, call.conversationId);

    if (
      call.status !== CallStatus.RINGING &&
      call.status !== CallStatus.ACTIVE
    ) {
      throw new BadRequestException('Call already ended');
    }

    const endedAt = new Date();
    const durationSec =
      call.startedAt != null
        ? Math.max(
            0,
            Math.round((endedAt.getTime() - call.startedAt.getTime()) / 1000),
          )
        : null;

    const status =
      call.status === CallStatus.RINGING ? CallStatus.MISSED : CallStatus.ENDED;

    const updated = await this.prisma.callSession.update({
      where: { id: callId },
      data: { status, endedAt, durationSec },
    });

    await this.appendSystemMessage(
      userId,
      call.conversationId,
      status === CallStatus.MISSED ? 'Missed call' : 'Call ended',
      MessageType.CALL,
    );

    const payload = callToDto(updated);
    await this.emitToConversationPeers(call.conversationId, (peerId) => {
      this.realtime.emitCall(peerId, {
        conversationId: call.conversationId,
        call: payload,
      });
    });

    return payload;
  }

  async declineCall(userId: string, callId: string) {
    const call = await this.prisma.callSession.findUnique({
      where: { id: callId },
    });
    if (!call) throw new NotFoundException('Call not found');
    await this.requireParticipant(userId, call.conversationId);

    if (call.initiatorId === userId) {
      throw new BadRequestException('Initiator cannot decline their own call');
    }
    if (call.status !== CallStatus.RINGING) {
      throw new BadRequestException('Call is not ringing');
    }

    const updated = await this.prisma.callSession.update({
      where: { id: callId },
      data: {
        status: CallStatus.DECLINED,
        endedAt: new Date(),
      },
    });

    await this.appendSystemMessage(
      userId,
      call.conversationId,
      'Call declined',
      MessageType.CALL,
    );

    const payload = callToDto(updated);
    await this.emitToConversationPeers(call.conversationId, (peerId) => {
      this.realtime.emitCall(peerId, {
        conversationId: call.conversationId,
        call: payload,
      });
    });

    return payload;
  }

  // ── Linked devices ───────────────────────────────────────────────────────

  async listLinkedDevices(userId: string) {
    return this.prisma.linkedDevice.findMany({
      where: { userId, revokedAt: null },
      orderBy: { lastActiveAt: 'desc' },
      select: {
        id: true,
        name: true,
        deviceKey: true,
        lastActiveAt: true,
        createdAt: true,
      },
    });
  }

  async registerLinkedDevice(
    userId: string,
    input: { name: string; deviceKey?: string | null },
  ) {
    const name = input.name.trim().slice(0, 80);
    if (!name) throw new BadRequestException('Device name required');

    return this.prisma.linkedDevice.create({
      data: {
        userId,
        name,
        deviceKey: input.deviceKey?.trim() || null,
      },
      select: {
        id: true,
        name: true,
        deviceKey: true,
        lastActiveAt: true,
        createdAt: true,
      },
    });
  }

  async revokeLinkedDevice(userId: string, deviceId: string) {
    const device = await this.prisma.linkedDevice.findFirst({
      where: { id: deviceId, userId },
    });
    if (!device) throw new NotFoundException('Device not found');
    if (device.revokedAt) {
      return { id: device.id, revoked: true as const };
    }

    await this.prisma.linkedDevice.update({
      where: { id: deviceId },
      data: { revokedAt: new Date() },
    });

    return { id: deviceId, revoked: true as const };
  }

  // ── Encrypted backup ─────────────────────────────────────────────────────

  async getEncryptedBackup(userId: string) {
    const row = await this.prisma.encryptedBackup.findUnique({
      where: { userId },
    });
    if (!row) {
      return {
        userId,
        blobKey: null,
        sizeBytes: 0,
        lastBackupAt: null,
      };
    }
    return {
      userId: row.userId,
      blobKey: row.blobKey,
      sizeBytes: row.sizeBytes,
      lastBackupAt: row.lastBackupAt,
    };
  }

  async upsertEncryptedBackup(
    userId: string,
    input: { blobKey?: string | null; sizeBytes?: number },
  ) {
    const sizeBytes =
      typeof input.sizeBytes === 'number' && input.sizeBytes >= 0
        ? Math.floor(input.sizeBytes)
        : 0;
    const blobKey =
      input.blobKey === undefined
        ? undefined
        : input.blobKey === null || input.blobKey.trim() === ''
          ? null
          : input.blobKey.trim().slice(0, 512);

    const row = await this.prisma.encryptedBackup.upsert({
      where: { userId },
      create: {
        userId,
        blobKey: blobKey ?? null,
        sizeBytes,
        lastBackupAt: new Date(),
      },
      update: {
        ...(blobKey !== undefined ? { blobKey } : {}),
        sizeBytes,
        lastBackupAt: new Date(),
      },
    });

    return {
      userId: row.userId,
      blobKey: row.blobKey,
      sizeBytes: row.sizeBytes,
      lastBackupAt: row.lastBackupAt,
    };
  }

  // ── Security code ────────────────────────────────────────────────────────

  async securityCode(userId: string, conversationId: string) {
    const conversation = await this.requireParticipant(userId, conversationId);
    if (conversation.kind !== ConversationKind.DIRECT) {
      throw new BadRequestException(
        'Security codes are only available for direct chats',
      );
    }

    const otherId =
      conversation.userLowId === userId
        ? conversation.userHighId
        : conversation.userLowId;
    if (!otherId) {
      throw new NotFoundException('Conversation not found');
    }

    const users = await this.prisma.user.findMany({
      where: { id: { in: [userId, otherId] } },
      select: { id: true, encryptionPublicKey: true },
    });
    const keys = users.map((u) => u.encryptionPublicKey ?? '');
    if (keys.length !== 2) {
      throw new NotFoundException('Users not found');
    }

    const hashes = keys
      .map((k) => createHash('sha256').update(k).digest('hex'))
      .sort();
    const raw = (hashes[0]! + hashes[1]!).slice(0, 60);
    const code = raw.match(/.{1,5}/g)?.join(' ') ?? raw;

    return { conversationId, code };
  }

  // ── Internals ────────────────────────────────────────────────────────────

  /**
   * Fan-out helper: load conversation participants and invoke `emit` per peer.
   * Pass `exceptUserId` to skip the actor (delivery receipts, etc.).
   */
  private async emitToConversationPeers(
    conversationId: string,
    emit: (peerId: string) => void,
    exceptUserId?: string,
  ) {
    const peers = await this.participantIds(conversationId, exceptUserId);
    for (const peerId of peers) {
      emit(peerId);
    }
  }

  private async emitThreadPatch(
    conversationId: string,
    patch: Record<string, unknown>,
  ) {
    await this.emitToConversationPeers(conversationId, (peerId) => {
      this.realtime.emitThreadUpdated(peerId, { conversationId, patch });
    });
  }

  private async appendSystemMessage(
    userId: string,
    conversationId: string,
    text: string,
    type: MessageType = MessageType.SYSTEM,
  ) {
    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId,
          senderId: userId,
          type,
          text,
        },
        select: {
          id: true,
          type: true,
          text: true,
          mediaUrl: true,
          durationMs: true,
          sharedPostId: true,
          sharedStoryId: true,
          createdAt: true,
          senderId: true,
          sender: { select: userCard },
        },
      });
      await tx.conversation.update({
        where: { id: conversationId },
        data: { lastMessageAt: created.createdAt },
      });
      return created;
    });

    const participants = await this.participantIds(conversationId);
    this.realtime.emitNewMessage(participants, {
      conversationId,
      message: {
        id: message.id,
        type: message.type,
        text: message.text,
        mediaUrl: message.mediaUrl,
        durationMs: message.durationMs,
        sharedPostId: message.sharedPostId,
        sharedStoryId: message.sharedStoryId,
        createdAt: message.createdAt,
        senderId: message.senderId,
        sender: message.sender,
      },
    });

    return message;
  }

  private async participantIds(
    conversationId: string,
    exceptUserId?: string,
  ) {
    const members = await this.prisma.conversationMember.findMany({
      where: {
        conversationId,
        ...(exceptUserId ? { userId: { not: exceptUserId } } : {}),
      },
      select: { userId: true },
    });
    if (members.length > 0) {
      return members.map((m) => m.userId);
    }

    // Legacy DIRECT: members row may be missing until first write path.
    const conv = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { kind: true, userLowId: true, userHighId: true },
    });
    if (
      conv?.kind === ConversationKind.DIRECT &&
      conv.userLowId &&
      conv.userHighId
    ) {
      return [conv.userLowId, conv.userHighId].filter(
        (id) => id !== exceptUserId,
      );
    }
    return [];
  }

  private async requireParticipant(userId: string, conversationId: string) {
    const conversation = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
    });
    if (!conversation) {
      throw new NotFoundException('Conversation not found');
    }
    const member = await this.prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: { conversationId, userId },
      },
    });
    if (member) return conversation;

    // Legacy fallback for DIRECT before backfill
    if (
      conversation.kind === ConversationKind.DIRECT &&
      (conversation.userLowId === userId || conversation.userHighId === userId)
    ) {
      await this.ensureMembers(conversationId, [
        conversation.userLowId!,
        conversation.userHighId!,
      ]);
      return conversation;
    }

    throw new NotFoundException('Conversation not found');
  }

  private async ensureMembers(conversationId: string, userIds: string[]) {
    for (const id of userIds) {
      await this.prisma.conversationMember.upsert({
        where: {
          conversationId_userId: { conversationId, userId: id },
        },
        create: {
          conversationId,
          userId: id,
          role: ConversationRole.MEMBER,
        },
        update: {},
      });
    }
  }

  private async requireMemberRow(userId: string, conversationId: string) {
    const conversation = await this.requireParticipant(userId, conversationId);
    const member = await this.prisma.conversationMember.findUnique({
      where: {
        conversationId_userId: { conversationId, userId },
      },
    });
    if (!member) {
      throw new NotFoundException('Conversation not found');
    }
    return { conversation, member };
  }

  private async requireAdminOrOwner(userId: string, conversationId: string) {
    const { conversation, member } = await this.requireMemberRow(
      userId,
      conversationId,
    );
    if (
      member.role !== ConversationRole.OWNER &&
      member.role !== ConversationRole.ADMIN
    ) {
      throw new ForbiddenException('Admin privileges required');
    }
    return { conversation, member };
  }

  /** Groups: admin/owner. DMs: any participant. */
  private async requireCanManageThread(
    userId: string,
    conversationId: string,
  ): Promise<{ conversation: Conversation; member: ConversationMember }> {
    const { conversation, member } = await this.requireMemberRow(
      userId,
      conversationId,
    );
    if (conversation.kind === ConversationKind.DIRECT) {
      return { conversation, member };
    }
    if (
      member.role !== ConversationRole.OWNER &&
      member.role !== ConversationRole.ADMIN
    ) {
      throw new ForbiddenException('Admin privileges required');
    }
    return { conversation, member };
  }
}

function callToDto(call: {
  id: string;
  conversationId: string;
  initiatorId: string;
  kind: CallKind;
  status: CallStatus;
  startedAt: Date | null;
  endedAt: Date | null;
  durationSec: number | null;
  createdAt: Date;
}) {
  return {
    id: call.id,
    conversationId: call.conversationId,
    initiatorId: call.initiatorId,
    kind: call.kind,
    status: call.status,
    startedAt: call.startedAt?.toISOString() ?? null,
    endedAt: call.endedAt?.toISOString() ?? null,
    durationSec: call.durationSec,
    createdAt: call.createdAt.toISOString(),
  };
}

function formatDisappearLabel(sec: number) {
  if (sec === 86400) return '24 hours';
  if (sec === 604800) return '7 days';
  if (sec === 7776000) return '90 days';
  return `${sec}s`;
}
