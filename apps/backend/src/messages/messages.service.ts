import {
  BadRequestException,
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  AudienceOption,
  ConversationKind,
  ConversationRole,
  ConversationStatus,
  MessageType,
  UserStatus,
  type Conversation,
} from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { ObjectStorageService } from '../storage/object-storage.service';
import { MessagesRealtimeService } from './messages-realtime.service';
import { streakUpdateOnSend, streakView } from './streak';
import { quietSelect, quietState } from '../settings/quiet';

const userCard = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
  encryptionPublicKey: true,
} as const;

const sharedPostSelect = {
  id: true,
  imageUrl: true,
  mediaType: true,
  caption: true,
  user: { select: userCard },
} as const;

const sharedStorySelect = {
  id: true,
  imageUrl: true,
  mediaType: true,
  caption: true,
  expiresAt: true,
  user: { select: userCard },
} as const;

const replyPreviewSelect = {
  id: true,
  type: true,
  text: true,
  mediaUrl: true,
  senderId: true,
  deletedForAll: true,
  sender: { select: { id: true, username: true, fullName: true, avatarUrl: true } },
} as const;

const messageSelect = {
  id: true,
  type: true,
  text: true,
  mediaUrl: true,
  durationMs: true,
  clientId: true,
  replyToId: true,
  forwardedFromId: true,
  snapOpenedAt: true,
  deletedAt: true,
  deletedForAll: true,
  editedAt: true,
  expiresAt: true,
  vanishMode: true,
  sharedPostId: true,
  sharedStoryId: true,
  createdAt: true,
  senderId: true,
  sender: { select: userCard },
  sharedPost: { select: sharedPostSelect },
  sharedStory: { select: sharedStorySelect },
  replyTo: { select: replyPreviewSelect },
  reactions: {
    select: {
      emoji: true,
      userId: true,
      user: { select: { id: true, username: true, avatarUrl: true } },
    },
  },
} as const;

export type AppendMessageInput = {
  type?: MessageType;
  text?: string | null;
  mediaUrl?: string | null;
  durationMs?: number | null;
  sharedPostId?: string | null;
  sharedStoryId?: string | null;
  clientId?: string | null;
  replyToId?: string | null;
  vanishMode?: boolean;
  forwardedFromId?: string | null;
};

const SNAP_DEFAULT_MS = 5000;
const SNAP_MIN_MS = 1000;
const SNAP_MAX_MS = 10000;

const NOT_FORWARDABLE = new Set<MessageType>([
  MessageType.SYSTEM,
  MessageType.CALL,
  MessageType.SNAP,
]);

const ALLOWED_MEDIA_TYPES = new Set([
  'audio/webm',
  'audio/ogg',
  'audio/mpeg',
  'audio/mp4',
  'audio/wav',
  'audio/x-wav',
  'image/gif',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

@Injectable()
export class MessagesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: MessagesRealtimeService,
    private readonly config: ConfigService,
    private readonly storage: ObjectStorageService,
  ) {}

  /**
   * Number of conversations with unread messages (each peer/group counts as
   * 1). Archived chats are hidden from the inbox, so they don't count either.
   */
  async unreadConversationCount(userId: string) {
    const memberOf = await this.prisma.conversationMember.findMany({
      where: { userId, archivedAt: null },
      select: { conversationId: true },
    });
    const ids = memberOf.map((m) => m.conversationId);
    if (ids.length === 0) return { count: 0 };

    const rows = await this.prisma.conversation.findMany({
      where: {
        id: { in: ids },
        status: ConversationStatus.ACCEPTED,
      },
      select: {
        id: true,
        kind: true,
        userLowId: true,
        userHighId: true,
        userLowLastReadAt: true,
        userHighLastReadAt: true,
        members: {
          where: { userId },
          select: { lastReadAt: true },
        },
      },
    });

    let count = 0;
    await Promise.all(
      rows.map(async (c) => {
        const n = await this.countUnread(userId, c);
        if (n > 0) count += 1;
      }),
    );
    return { count };
  }

  async listInbox(userId: string) {
    const rows = await this.prisma.conversation.findMany({
      where: {
        status: ConversationStatus.ACCEPTED,
        members: { some: { userId, archivedAt: null } },
      },
      orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
      include: {
        userLow: { select: userCard },
        userHigh: { select: userCard },
        members: {
          include: { user: { select: userCard } },
          take: 8,
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            type: true,
            text: true,
            mediaUrl: true,
            createdAt: true,
            senderId: true,
          },
        },
      },
    });

    const prefs = await this.prisma.conversationMember.findMany({
      where: {
        userId,
        conversationId: { in: rows.map((r) => r.id) },
      },
      select: {
        conversationId: true,
        mutedUntil: true,
        pinnedAt: true,
        archivedAt: true,
      },
    });
    const prefsById = new Map(prefs.map((p) => [p.conversationId, p]));

    return Promise.all(
      rows.map((c) => this.toThreadSummary(c, userId, prefsById.get(c.id))),
    );
  }

  async listRequests(userId: string) {
    const rows = await this.prisma.conversation.findMany({
      where: {
        kind: ConversationKind.DIRECT,
        status: ConversationStatus.REQUESTED,
        members: { some: { userId } },
        NOT: { requesterId: userId },
      },
      orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }],
      include: {
        userLow: { select: userCard },
        userHigh: { select: userCard },
        members: {
          include: { user: { select: userCard } },
          take: 8,
        },
        messages: {
          orderBy: { createdAt: 'desc' },
          take: 1,
          select: {
            id: true,
            type: true,
            text: true,
            mediaUrl: true,
            createdAt: true,
            senderId: true,
          },
        },
      },
    });

    return Promise.all(rows.map((c) => this.toThreadSummary(c, userId)));
  }

  async getThread(
    userId: string,
    conversationId: string,
    opts?: { cursor?: string; limit?: number; markRead?: boolean },
  ) {
    const conversation = await this.requireParticipant(userId, conversationId);
    if (conversation.status === ConversationStatus.DECLINED) {
      throw new ForbiddenException('This conversation was declined');
    }

    const limit = opts?.limit ?? 40;
    const markRead = opts?.markRead !== false;
    const cursorMsg = opts?.cursor
      ? await this.prisma.message.findUnique({
          where: { id: opts.cursor },
          select: { id: true, createdAt: true, conversationId: true },
        })
      : null;
    if (cursorMsg && cursorMsg.conversationId !== conversationId) {
      throw new BadRequestException('Invalid cursor');
    }

    const rows = await this.prisma.message.findMany({
      where: {
        conversationId,
        OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
        ...(cursorMsg
          ? {
              AND: [
                {
                  OR: [
                    { createdAt: { lt: cursorMsg.createdAt } },
                    {
                      createdAt: cursorMsg.createdAt,
                      id: { lt: cursorMsg.id },
                    },
                  ],
                },
              ],
            }
          : {}),
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      select: messageSelect,
    });

    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const messages = page.reverse().map((m) => this.toMessageDto(m, userId));

    if (markRead) {
      await this.markRead(userId, conversation);
      const unread = await this.unreadConversationCount(userId);
      this.realtime.emitInboxPing([userId], conversationId, {
        unreadConversationCount: unread.count,
      });
      const peers = await this.participantIds(conversationId, userId);
      const readAt = new Date().toISOString();
      for (const peerId of peers) {
        this.realtime.emitRead(peerId, {
          conversationId,
          readerId: userId,
          readAt,
        });
      }
    }

    const members = await this.prisma.conversationMember.findMany({
      where: { conversationId },
      include: { user: { select: userCard } },
    });

    let otherUser = null as (typeof userCard extends never ? never : {
      id: string;
      username: string;
      fullName: string | null;
      avatarUrl: string | null;
    }) | null;
    let peerLastReadAt: Date | null = null;
    let peerLastDeliveredAt: Date | null = null;

    if (conversation.kind === ConversationKind.DIRECT) {
      const otherId =
        conversation.userLowId === userId
          ? conversation.userHighId
          : conversation.userLowId;
      if (!otherId) throw new NotFoundException('Conversation not found');
      otherUser = await this.prisma.user.findUniqueOrThrow({
        where: { id: otherId },
        select: userCard,
      });
      peerLastReadAt =
        conversation.userLowId === userId
          ? conversation.userHighLastReadAt
          : conversation.userLowLastReadAt;
      peerLastDeliveredAt =
        conversation.userLowId === userId
          ? conversation.userHighLastDeliveredAt
          : conversation.userLowLastDeliveredAt;
    } else {
      const peerReads = members
        .filter((m) => m.userId !== userId && m.lastReadAt)
        .map((m) => m.lastReadAt!.getTime());
      const peerDeliv = members
        .filter((m) => m.userId !== userId && m.lastDeliveredAt)
        .map((m) => m.lastDeliveredAt!.getTime());
      if (peerReads.length) peerLastReadAt = new Date(Math.max(...peerReads));
      if (peerDeliv.length)
        peerLastDeliveredAt = new Date(Math.max(...peerDeliv));
    }

    // Peer's quiet mode, shown in accepted 1:1 chats only (and only when
    // they share activity status) so strangers can't probe it.
    let peerQuiet: ReturnType<typeof quietState> | null = null;
    if (
      otherUser &&
      conversation.kind === ConversationKind.DIRECT &&
      conversation.status === ConversationStatus.ACCEPTED
    ) {
      const ps = await this.prisma.userSettings.findUnique({
        where: { userId: otherUser.id },
        select: { ...quietSelect, showActivityStatus: true },
      });
      const q = quietState(ps);
      if (q.active && ps?.showActivityStatus !== false) peerQuiet = q;
    }

    const myMembership = members.find((m) => m.userId === userId);
    const wraps =
      (conversation.e2eKeyWraps as Record<string, string> | null) ?? null;

    return {
      id: conversation.id,
      kind: conversation.kind,
      title: conversation.title,
      status: conversation.status,
      isRequest: conversation.status === ConversationStatus.REQUESTED,
      isRequester: conversation.requesterId === userId,
      otherUser,
      members: members.map((m) => ({
        ...m.user,
        role: m.role,
        lastReadAt: m.lastReadAt,
        lastDeliveredAt: m.lastDeliveredAt,
      })),
      peerLastReadAt,
      peerLastDeliveredAt,
      disappearAfterSec: conversation.disappearAfterSec ?? null,
      vanishMode: conversation.vanishMode,
      theme: conversation.theme ?? null,
      mutedUntil: myMembership?.mutedUntil ?? null,
      pinnedAt: myMembership?.pinnedAt ?? null,
      archivedAt: myMembership?.archivedAt ?? null,
      e2eKeyWrap: wraps?.[userId] ?? null,
      streak:
        conversation.kind === ConversationKind.DIRECT
          ? streakView(conversation, userId)
          : null,
      peerQuiet,
      messages,
      nextCursor: hasMore ? (page[0]?.id ?? null) : null,
    };
  }

  /** Current DM streak (null for groups / no streak). */
  async getStreak(userId: string, conversationId: string) {
    const conversation = await this.requireParticipant(userId, conversationId);
    return {
      streak:
        conversation.kind === ConversationKind.DIRECT
          ? streakView(conversation, userId)
          : null,
    };
  }

  async saveE2eKeyWraps(
    userId: string,
    conversationId: string,
    wraps: Record<string, string>,
  ) {
    await this.requireParticipant(userId, conversationId);
    const entries = Object.entries(wraps).filter(
      ([id, w]) => id && typeof w === 'string' && w.length > 8 && w.length < 4000,
    );
    if (entries.length === 0) {
      throw new BadRequestException('No key wraps provided');
    }
    const existing = await this.prisma.conversation.findUnique({
      where: { id: conversationId },
      select: { e2eKeyWraps: true },
    });
    const merged = {
      ...((existing?.e2eKeyWraps as Record<string, string> | null) ?? {}),
      ...Object.fromEntries(entries),
    };
    await this.prisma.conversation.update({
      where: { id: conversationId },
      data: { e2eKeyWraps: merged },
    });
    return { success: true as const, count: Object.keys(merged).length };
  }

  async createGroup(
    userId: string,
    title: string,
    usernames: string[],
  ) {
    const cleaned = [
      ...new Set(
        usernames
          .map((u) => u.trim().replace(/^@/, '').toLowerCase())
          .filter(Boolean),
      ),
    ].filter((u) => u.length > 0);

    if (cleaned.length < 2) {
      throw new BadRequestException('Add at least two other people');
    }
    if (cleaned.length > 48) {
      throw new BadRequestException('Too many members');
    }

    const users = await this.prisma.user.findMany({
      where: {
        username: { in: cleaned },
        status: UserStatus.ACTIVE,
      },
      select: { id: true, username: true },
    });
    if (users.length !== cleaned.length) {
      throw new NotFoundException('One or more users not found');
    }

    for (const u of users) {
      await this.assertNotBlocked(userId, u.id);
    }

    const name = title.trim().slice(0, 80) || 'Group chat';
    const conversation = await this.prisma.conversation.create({
      data: {
        kind: ConversationKind.GROUP,
        title: name,
        status: ConversationStatus.ACCEPTED,
        members: {
          create: [
            { userId, role: ConversationRole.OWNER },
            ...users.map((u) => ({
              userId: u.id,
              role: ConversationRole.MEMBER,
            })),
          ],
        },
      },
    });

    return this.getThread(userId, conversation.id, { markRead: false });
  }

  async sharePost(
    userId: string,
    input: {
      postId: string;
      usernames?: string[];
      conversationIds?: string[];
      text?: string;
    },
  ) {
    const post = await this.prisma.post.findUnique({
      where: { id: input.postId },
      select: { id: true, archivedAt: true },
    });
    if (!post || post.archivedAt) {
      throw new NotFoundException('Post not found');
    }

    const usernames = [
      ...new Set(
        (input.usernames ?? []).map((u) =>
          u.trim().replace(/^@/, '').toLowerCase(),
        ),
      ),
    ].filter(Boolean);
    const conversationIds = [...new Set(input.conversationIds ?? [])];

    if (usernames.length === 0 && conversationIds.length === 0) {
      throw new BadRequestException('Select at least one recipient');
    }

    const results = [];
    for (const username of usernames) {
      const conv = await this.ensureDirectConversation(userId, username);
      results.push(
        await this.appendMessage(userId, conv.id, {
          type: MessageType.POST_SHARE,
          text: input.text?.trim() || null,
          sharedPostId: post.id,
        }),
      );
    }
    for (const conversationId of conversationIds) {
      await this.requireParticipant(userId, conversationId);
      results.push(
        await this.appendMessage(userId, conversationId, {
          type: MessageType.POST_SHARE,
          text: input.text?.trim() || null,
          sharedPostId: post.id,
        }),
      );
    }
    return { shared: results.length, messages: results };
  }

  async shareStory(
    userId: string,
    input: {
      storyId: string;
      usernames?: string[];
      conversationIds?: string[];
      text?: string;
    },
  ) {
    const story = await this.prisma.story.findUnique({
      where: { id: input.storyId },
      include: { user: { select: userCard } },
    });
    if (!story || story.expiresAt <= new Date()) {
      throw new NotFoundException('Story not found');
    }
    await this.assertCanInteractWithStory(userId, story);

    const usernames = [
      ...new Set(
        (input.usernames ?? []).map((u) =>
          u.trim().replace(/^@/, '').toLowerCase(),
        ),
      ),
    ].filter(Boolean);
    const conversationIds = [...new Set(input.conversationIds ?? [])];

    if (usernames.length === 0 && conversationIds.length === 0) {
      throw new BadRequestException('Select at least one recipient');
    }

    const results = [];
    for (const username of usernames) {
      const conv = await this.ensureDirectConversation(userId, username);
      results.push(
        await this.appendMessage(userId, conv.id, {
          type: MessageType.STORY_SHARE,
          text: input.text?.trim() || null,
          mediaUrl: story.imageUrl,
          sharedStoryId: story.id,
        }),
      );
    }
    for (const conversationId of conversationIds) {
      await this.requireParticipant(userId, conversationId);
      results.push(
        await this.appendMessage(userId, conversationId, {
          type: MessageType.STORY_SHARE,
          text: input.text?.trim() || null,
          mediaUrl: story.imageUrl,
          sharedStoryId: story.id,
        }),
      );
    }
    return { shared: results.length, messages: results };
  }

  /** Send one snap (view-once photo) to each selected person as a DM. */
  async sendSnap(
    userId: string,
    input: {
      mediaUrl: string;
      text?: string;
      durationMs?: number;
      usernames: string[];
    },
  ) {
    const mediaUrl = input.mediaUrl.trim();
    if (!mediaUrl) throw new BadRequestException('mediaUrl required');

    const usernames = [
      ...new Set(
        input.usernames.map((u) => u.trim().replace(/^@/, '').toLowerCase()),
      ),
    ].filter(Boolean);
    if (usernames.length === 0) {
      throw new BadRequestException('Select at least one recipient');
    }

    const durationMs = Math.min(
      SNAP_MAX_MS,
      Math.max(SNAP_MIN_MS, Math.round(input.durationMs ?? SNAP_DEFAULT_MS)),
    );

    const messages = [];
    const failed: string[] = [];
    let firstError: unknown = null;
    for (const username of usernames) {
      try {
        const conv = await this.ensureDirectConversation(userId, username);
        messages.push(
          await this.appendMessage(userId, conv.id, {
            type: MessageType.SNAP,
            text: input.text?.trim() || null,
            mediaUrl,
            durationMs,
          }),
        );
      } catch (err) {
        firstError ??= err;
        failed.push(username);
      }
    }
    if (messages.length === 0) throw firstError;

    return { sent: messages.length, failed, messages };
  }

  /**
   * Recipient opens a snap: hands back the media once, then clears it so the
   * snap can never be viewed again.
   */
  async openSnap(userId: string, messageId: string) {
    const snap = await this.prisma.message.findUnique({
      where: { id: messageId },
      select: {
        id: true,
        conversationId: true,
        type: true,
        senderId: true,
        text: true,
        mediaUrl: true,
        durationMs: true,
        snapOpenedAt: true,
        deletedAt: true,
      },
    });
    if (!snap || snap.type !== MessageType.SNAP || snap.deletedAt) {
      throw new NotFoundException('Snap not found');
    }
    await this.requireParticipant(userId, snap.conversationId);
    if (snap.senderId === userId) {
      throw new ForbiddenException('You cannot open your own snap');
    }
    if (snap.snapOpenedAt || !snap.mediaUrl) {
      throw new GoneException('This snap was already opened');
    }

    const openedAt = new Date();
    const claimed = await this.prisma.message.updateMany({
      where: { id: snap.id, snapOpenedAt: null },
      data: { snapOpenedAt: openedAt, mediaUrl: null, text: null },
    });
    if (claimed.count === 0) {
      throw new GoneException('This snap was already opened');
    }

    const updated = await this.prisma.message.findUniqueOrThrow({
      where: { id: snap.id },
      select: messageSelect,
    });
    for (const peerId of await this.participantIds(snap.conversationId)) {
      this.realtime.emitMessageUpdated(peerId, {
        conversationId: snap.conversationId,
        message: this.toMessageDto(updated, peerId),
      });
    }

    return {
      id: snap.id,
      mediaUrl: snap.mediaUrl,
      text: snap.text,
      durationMs: snap.durationMs ?? SNAP_DEFAULT_MS,
      openedAt,
    };
  }

  /**
   * Re-send messages into other chats through the normal send path, so
   * blocks, message requests, streaks and realtime all behave like a send.
   * `plainTexts` carries client-decrypted text for end-to-end encrypted
   * messages, whose stored ciphertext is unreadable in another chat.
   */
  async forwardMessages(
    userId: string,
    input: {
      messageIds: string[];
      conversationIds?: string[];
      usernames?: string[];
      plainTexts?: Record<string, string>;
    },
  ) {
    const ids = [...new Set(input.messageIds)].filter(Boolean);
    const usernames = [
      ...new Set(
        (input.usernames ?? []).map((u) =>
          u.trim().replace(/^@/, '').toLowerCase(),
        ),
      ),
    ].filter(Boolean);
    if (
      ids.length === 0 ||
      (usernames.length === 0 && !input.conversationIds?.length)
    ) {
      throw new BadRequestException('Select at least one recipient');
    }

    const sources = await this.prisma.message.findMany({
      where: { id: { in: ids }, deletedAt: null },
      select: {
        id: true,
        conversationId: true,
        type: true,
        text: true,
        mediaUrl: true,
        durationMs: true,
        sharedPostId: true,
        sharedStoryId: true,
      },
    });
    if (sources.length !== ids.length) {
      throw new NotFoundException('One or more messages not found');
    }
    for (const conversationId of new Set(sources.map((s) => s.conversationId))) {
      await this.requireParticipant(userId, conversationId);
    }

    const byId = new Map(sources.map((m) => [m.id, m]));
    const ordered = ids
      .map((id) => byId.get(id)!)
      .filter((m) => !NOT_FORWARDABLE.has(m.type));
    if (ordered.length === 0) {
      throw new BadRequestException('These messages cannot be forwarded');
    }

    const targets = new Set((input.conversationIds ?? []).filter(Boolean));
    let firstError: unknown = null;
    let unreachable = 0;
    for (const username of usernames) {
      try {
        targets.add((await this.ensureDirectConversation(userId, username)).id);
      } catch (err) {
        firstError ??= err;
        unreachable += 1;
      }
    }

    const messages = [];
    for (const conversationId of targets) {
      for (const src of ordered) {
        const raw = input.plainTexts?.[src.id];
        const plain = typeof raw === 'string' ? raw.trim().slice(0, 2200) : '';
        const text =
          plain && (src.type === MessageType.TEXT || src.type === MessageType.STORY_REPLY)
            ? plain
            : src.text;
        // A story reply only makes sense in the story owner's chat.
        const payload: AppendMessageInput =
          src.type === MessageType.STORY_REPLY
            ? { type: MessageType.TEXT, text }
            : {
                type: src.type,
                text,
                mediaUrl: src.mediaUrl,
                durationMs: src.durationMs,
                sharedPostId: src.sharedPostId,
                sharedStoryId: src.sharedStoryId,
              };
        try {
          messages.push(
            await this.sendInConversation(userId, conversationId, {
              ...payload,
              forwardedFromId: src.id,
            }),
          );
        } catch (err) {
          firstError ??= err;
        }
      }
    }
    if (messages.length === 0) throw firstError;

    return {
      forwarded: messages.length,
      failed:
        (targets.size + unreachable) * ordered.length - messages.length,
      messages,
    };
  }

  async replyToStory(userId: string, storyId: string, text: string) {
    const trimmed = text.trim();
    if (!trimmed) throw new BadRequestException('Reply cannot be empty');

    const story = await this.prisma.story.findUnique({
      where: { id: storyId },
      include: { user: { select: userCard } },
    });
    if (!story || story.expiresAt <= new Date()) {
      throw new NotFoundException('Story not found');
    }
    if (story.userId === userId) {
      throw new BadRequestException('You cannot reply to your own story');
    }
    await this.assertCanInteractWithStory(userId, story);
    await this.assertCanReplyToStory(userId, story.userId);

    const conv = await this.ensureDirectConversation(
      userId,
      story.user.username,
    );
    return this.appendMessage(userId, conv.id, {
      type: MessageType.STORY_REPLY,
      text: trimmed,
      mediaUrl: story.imageUrl,
      sharedStoryId: story.id,
    });
  }

  /** Reply to a friend’s note — lands in their DM with the note quoted. */
  async replyToNote(userId: string, noteId: string, text: string) {
    const trimmed = text.trim();
    if (!trimmed) throw new BadRequestException('Reply cannot be empty');
    if (trimmed.length > 500) {
      throw new BadRequestException('Reply is too long');
    }

    const note = await this.prisma.note.findUnique({
      where: { id: noteId },
      include: { user: { select: userCard } },
    });
    if (!note || note.expiresAt <= new Date()) {
      throw new NotFoundException('Note not found');
    }
    if (note.userId === userId) {
      throw new BadRequestException('You cannot reply to your own note');
    }

    const snippet =
      note.text.length > 48 ? `${note.text.slice(0, 48)}…` : note.text;
    const conv = await this.ensureDirectConversation(
      userId,
      note.user.username,
    );
    return this.appendMessage(userId, conv.id, {
      type: MessageType.TEXT,
      text: `↩️ Note: “${snippet}”\n${trimmed}`,
    });
  }

  async sendToUsername(userId: string, username: string, text: string) {
    const conversation = await this.ensureDirectConversation(userId, username);
    return this.appendMessage(userId, conversation.id, {
      type: MessageType.TEXT,
      text,
    });
  }

  async sendInConversation(
    userId: string,
    conversationId: string,
    input: AppendMessageInput | string,
  ) {
    const payload: AppendMessageInput =
      typeof input === 'string' ? { type: MessageType.TEXT, text: input } : input;

    const conversation = await this.requireParticipant(userId, conversationId);

    if (conversation.status === ConversationStatus.DECLINED) {
      throw new ForbiddenException('This conversation was declined');
    }
    if (
      conversation.status === ConversationStatus.REQUESTED &&
      conversation.requesterId !== userId
    ) {
      throw new ForbiddenException(
        'Accept the message request before replying',
      );
    }
    if (
      payload.type === MessageType.SNAP &&
      conversation.kind !== ConversationKind.DIRECT
    ) {
      throw new BadRequestException('Snaps can only be sent to people');
    }

    if (conversation.kind === ConversationKind.DIRECT) {
      const otherId =
        conversation.userLowId === userId
          ? conversation.userHighId
          : conversation.userLowId;
      if (otherId) await this.assertNotBlocked(userId, otherId);
    }

    return this.appendMessage(userId, conversationId, payload);
  }

  async uploadMedia(
    userId: string,
    conversationId: string,
    file: Express.Multer.File | undefined,
  ) {
    await this.requireParticipant(userId, conversationId);
    return this.storeMessageMedia(userId, file);
  }

  /** Snap photos go to several chats, so they upload before any chat exists. */
  async uploadSnapMedia(userId: string, file: Express.Multer.File | undefined) {
    if (file && !file.mimetype.startsWith('image/')) {
      throw new BadRequestException('Snaps must be photos');
    }
    return this.storeMessageMedia(userId, file);
  }

  private async storeMessageMedia(
    userId: string,
    file: Express.Multer.File | undefined,
  ) {
    if (!file?.buffer?.length) {
      throw new BadRequestException('File required');
    }
    if (!ALLOWED_MEDIA_TYPES.has(file.mimetype)) {
      throw new BadRequestException('Unsupported media type');
    }
    if (file.size > 12 * 1024 * 1024) {
      throw new BadRequestException('File too large');
    }

    const ext =
      extname(file.originalname).toLowerCase() ||
      (file.mimetype.includes('webm')
        ? '.webm'
        : file.mimetype.includes('ogg')
          ? '.ogg'
          : file.mimetype.includes('gif')
            ? '.gif'
            : file.mimetype.includes('png')
              ? '.png'
              : file.mimetype.includes('webp')
                ? '.webp'
                : file.mimetype.includes('jpeg') || file.mimetype.includes('jpg')
                  ? '.jpg'
                  : '.bin');
    const key = `messages/${userId}/${randomUUID()}${ext}`;
    const put = await this.storage.putObject({
      key,
      body: file.buffer,
      contentType: file.mimetype,
    });
    return { url: put.url };
  }

  /**
   * GIF / sticker search via Giphy (free beta keys).
   * Falls back to legacy TENOR_API_KEY if still configured.
   */
  async searchGifs(q: string, kind: 'gif' | 'sticker' = 'gif') {
    const query = q.trim() || (kind === 'sticker' ? 'hello' : 'happy');
    const giphy = this.config.get<string>('GIPHY_API_KEY')?.trim();
    if (giphy) {
      return this.searchGiphy(giphy, query, kind);
    }

    // Legacy Tenor (often unavailable for new free keys)
    const tenor = this.config.get<string>('TENOR_API_KEY')?.trim();
    if (tenor && kind === 'gif') {
      return this.searchTenor(tenor, query);
    }
    return [];
  }

  private async searchGiphy(
    apiKey: string,
    query: string,
    kind: 'gif' | 'sticker',
  ) {
    const path = kind === 'sticker' ? 'stickers' : 'gifs';
    const params = new URLSearchParams({
      api_key: apiKey,
      q: query,
      limit: '24',
      rating: 'pg-13',
      lang: 'en',
    });
    if (kind === 'gif') {
      params.set('bundle', 'messaging_non_clips');
    }
    try {
      const res = await fetch(
        `https://api.giphy.com/v1/${path}/search?${params}`,
      );
      if (!res.ok) return [];
      const data = (await res.json()) as {
        data?: {
          id: string;
          images?: {
            original?: { url?: string };
            fixed_width?: { url?: string };
            fixed_width_small?: { url?: string };
            preview_gif?: { url?: string };
            downsized?: { url?: string };
          };
        }[];
      };
      return (data.data ?? [])
        .map((r) => {
          const imgs = r.images ?? {};
          const url =
            imgs.fixed_width?.url ||
            imgs.downsized?.url ||
            imgs.original?.url ||
            '';
          const previewUrl =
            imgs.fixed_width_small?.url ||
            imgs.preview_gif?.url ||
            imgs.fixed_width?.url ||
            url;
          return { id: r.id, url, previewUrl, kind };
        })
        .filter((r) => r.url);
    } catch {
      return [];
    }
  }

  private async searchTenor(key: string, query: string) {
    const params = new URLSearchParams({
      q: query,
      key,
      limit: '24',
      media_filter: 'gif,tinygif',
      contentfilter: 'medium',
      client_key: 'zynon',
    });
    try {
      const res = await fetch(
        `https://tenor.googleapis.com/v2/search?${params}`,
      );
      if (!res.ok) return [];
      const data = (await res.json()) as {
        results?: {
          id: string;
          media_formats?: {
            gif?: { url?: string };
            tinygif?: { url?: string };
          };
        }[];
      };
      return (data.results ?? [])
        .map((r) => ({
          id: r.id,
          url: r.media_formats?.gif?.url ?? '',
          previewUrl:
            r.media_formats?.tinygif?.url ??
            r.media_formats?.gif?.url ??
            '',
          kind: 'gif' as const,
        }))
        .filter((r) => r.url);
    } catch {
      return [];
    }
  }

  async acceptRequest(userId: string, conversationId: string) {
    const conversation = await this.requireParticipant(userId, conversationId);
    if (conversation.status !== ConversationStatus.REQUESTED) {
      throw new BadRequestException('Not a pending message request');
    }
    if (conversation.requesterId === userId) {
      throw new ForbiddenException('You cannot accept your own request');
    }

    await this.prisma.conversation.update({
      where: { id: conversation.id },
      data: {
        status: ConversationStatus.ACCEPTED,
        requesterId: null,
      },
    });

    return this.getThread(userId, conversationId);
  }

  async declineRequest(userId: string, conversationId: string) {
    const conversation = await this.requireParticipant(userId, conversationId);
    if (conversation.status !== ConversationStatus.REQUESTED) {
      throw new BadRequestException('Not a pending message request');
    }
    if (conversation.requesterId === userId) {
      throw new ForbiddenException('You cannot decline your own request');
    }

    await this.prisma.conversation.update({
      where: { id: conversation.id },
      data: { status: ConversationStatus.DECLINED },
    });

    return { success: true as const };
  }

  /** Public for gateway typing fan-out */
  async participantIds(conversationId: string, exceptUserId?: string) {
    const members = await this.prisma.conversationMember.findMany({
      where: {
        conversationId,
        ...(exceptUserId ? { userId: { not: exceptUserId } } : {}),
      },
      select: { userId: true },
    });
    return members.map((m) => m.userId);
  }

  private async ensureDirectConversation(userId: string, username: string) {
    const target = await this.requireActiveUser(username);
    if (target.id === userId) {
      throw new BadRequestException('You cannot message yourself');
    }
    await this.assertNotBlocked(userId, target.id);

    const { low, high } = orderedPair(userId, target.id);
    let conversation = await this.prisma.conversation.findUnique({
      where: { userLowId_userHighId: { userLowId: low, userHighId: high } },
    });

    if (!conversation) {
      const mode = await this.resolveStartMode(userId, target.id);
      conversation = await this.prisma.conversation.create({
        data: {
          kind: ConversationKind.DIRECT,
          userLowId: low,
          userHighId: high,
          status: mode.status,
          requesterId: mode.requesterId,
          members: {
            create: [
              { userId: low, role: ConversationRole.MEMBER },
              { userId: high, role: ConversationRole.MEMBER },
            ],
          },
        },
      });
    } else if (conversation.status === ConversationStatus.DECLINED) {
      const mode = await this.resolveStartMode(userId, target.id);
      conversation = await this.prisma.conversation.update({
        where: { id: conversation.id },
        data: {
          status: mode.status,
          requesterId: mode.requesterId,
        },
      });
      await this.ensureMembers(conversation.id, [low, high]);
    } else if (conversation.status === ConversationStatus.REQUESTED) {
      if (conversation.requesterId !== userId) {
        throw new ForbiddenException(
          'Accept the message request before replying',
        );
      }
    } else {
      await this.ensureMembers(conversation.id, [low, high]);
    }

    return conversation;
  }

  private async ensureMembers(conversationId: string, userIds: string[]) {
    for (const userId of userIds) {
      await this.prisma.conversationMember.upsert({
        where: {
          conversationId_userId: { conversationId, userId },
        },
        create: {
          conversationId,
          userId,
          role: ConversationRole.MEMBER,
        },
        update: {},
      });
    }
  }

  private async appendMessage(
    userId: string,
    conversationId: string,
    input: AppendMessageInput,
  ) {
    const type = input.type ?? MessageType.TEXT;
    const text = input.text?.trim() || null;
    const mediaUrl = input.mediaUrl?.trim() || null;
    const sharedPostId = input.sharedPostId || null;
    const sharedStoryId = input.sharedStoryId || null;
    const durationMs =
      typeof input.durationMs === 'number' && input.durationMs > 0
        ? Math.round(input.durationMs)
        : null;

    if (type === MessageType.TEXT && !text) {
      throw new BadRequestException('Message cannot be empty');
    }
    if (type === MessageType.POST_SHARE && !sharedPostId) {
      throw new BadRequestException('sharedPostId required');
    }
    if (
      (type === MessageType.STORY_REPLY || type === MessageType.STORY_SHARE) &&
      !sharedStoryId &&
      !mediaUrl
    ) {
      throw new BadRequestException('sharedStoryId or mediaUrl required');
    }
    if (type === MessageType.STORY_REPLY && !text) {
      throw new BadRequestException('Reply cannot be empty');
    }
    if (
      (type === MessageType.VOICE ||
        type === MessageType.GIF ||
        type === MessageType.IMAGE ||
        type === MessageType.MUSIC ||
        type === MessageType.SNAP) &&
      !mediaUrl
    ) {
      throw new BadRequestException('mediaUrl required');
    }
    if (type === MessageType.MUSIC && !text) {
      throw new BadRequestException('Music metadata required');
    }

    const convMeta = await this.prisma.conversation.findUniqueOrThrow({
      where: { id: conversationId },
      select: {
        kind: true,
        userLowId: true,
        userHighId: true,
        disappearAfterSec: true,
        vanishMode: true,
        status: true,
        streakCount: true,
        streakDay: true,
        userLowStreakDay: true,
        userHighStreakDay: true,
      },
    });

    let expiresAt: Date | null = null;
    const vanish = Boolean(input.vanishMode || convMeta.vanishMode);
    if (!vanish && convMeta.disappearAfterSec && convMeta.disappearAfterSec > 0) {
      // Countdown starts on send; refine to "on seen" later via markRead
      expiresAt = new Date(Date.now() + convMeta.disappearAfterSec * 1000);
    }

    // Idempotent resend: a client retrying the same clientId (e.g. after a
    // dropped connection) gets the already-stored message back instead of a
    // unique-constraint error, so web can silently retry sends.
    if (input.clientId) {
      const existing = await this.prisma.message.findUnique({
        where: {
          conversationId_clientId: { conversationId, clientId: input.clientId },
        },
        select: messageSelect,
      });
      if (existing && existing.senderId === userId) {
        return { ...this.toMessageDto(existing, userId), conversationId };
      }
    }

    const message = await this.prisma.$transaction(async (tx) => {
      const created = await tx.message.create({
        data: {
          conversationId,
          senderId: userId,
          type,
          text,
          mediaUrl,
          durationMs,
          sharedPostId,
          sharedStoryId,
          clientId: input.clientId || null,
          replyToId: input.replyToId || null,
          forwardedFromId: input.forwardedFromId || null,
          vanishMode: vanish,
          expiresAt,
        },
        select: messageSelect,
      });

      const updateData: {
        lastMessageAt: Date;
        userLowLastReadAt?: Date;
        userHighLastReadAt?: Date;
        userLowLastDeliveredAt?: Date;
        userHighLastDeliveredAt?: Date;
        userLowStreakDay?: string;
        userHighStreakDay?: string;
        streakCount?: number;
        streakDay?: string;
      } = { lastMessageAt: created.createdAt };

      if (convMeta.kind === ConversationKind.DIRECT) {
        const streak = streakUpdateOnSend(convMeta, userId, created.createdAt);
        // Each side's day is always recorded (so a request opener's message
        // counts once accepted); the streak itself only grows when accepted.
        if (convMeta.status !== ConversationStatus.ACCEPTED) {
          delete streak.streakCount;
          delete streak.streakDay;
        }
        Object.assign(updateData, streak);
      }

      if (convMeta.kind === ConversationKind.DIRECT) {
        if (convMeta.userLowId === userId) {
          updateData.userLowLastReadAt = created.createdAt;
          updateData.userLowLastDeliveredAt = created.createdAt;
        } else if (convMeta.userHighId === userId) {
          updateData.userHighLastReadAt = created.createdAt;
          updateData.userHighLastDeliveredAt = created.createdAt;
        }
      }

      await tx.conversation.update({
        where: { id: conversationId },
        data: updateData,
      });

      await tx.conversationMember.updateMany({
        where: { conversationId, userId },
        data: {
          lastReadAt: created.createdAt,
          lastDeliveredAt: created.createdAt,
        },
      });

      return { created };
    });

    const participants = await this.participantIds(conversationId);
    const dto = this.toMessageDto(message.created, userId);
    this.realtime.emitNewMessage(participants, {
      conversationId,
      message: {
        ...dto,
        createdAt: dto.createdAt,
        sender: dto.sender!,
      },
    });

    const recipients = participants.filter((id) => id !== userId);
    for (const recipientId of recipients) {
      const recipientUnread = await this.unreadConversationCount(recipientId);
      this.realtime.emitInboxPing([recipientId], conversationId, {
        unreadConversationCount: recipientUnread.count,
      });
    }
    this.realtime.emitInboxPing([userId], conversationId);

    return { ...dto, conversationId };
  }

  private toMessageDto(
    m: {
      id: string;
      type: MessageType;
      text: string | null;
      mediaUrl: string | null;
      durationMs: number | null;
      clientId?: string | null;
      replyToId?: string | null;
      forwardedFromId?: string | null;
      snapOpenedAt?: Date | null;
      deletedAt?: Date | null;
      deletedForAll?: boolean;
      editedAt?: Date | null;
      expiresAt?: Date | null;
      vanishMode?: boolean;
      sharedPostId: string | null;
      sharedStoryId?: string | null;
      createdAt: Date;
      senderId: string;
      sender: {
        id: string;
        username: string;
        fullName: string | null;
        avatarUrl: string | null;
      };
      sharedPost: {
        id: string;
        imageUrl: string;
        mediaType?: string;
        caption: string | null;
        user: {
          id: string;
          username: string;
          fullName: string | null;
          avatarUrl: string | null;
        };
      } | null;
      sharedStory?: {
        id: string;
        imageUrl: string;
        mediaType?: string;
        caption: string | null;
        expiresAt: Date;
        user: {
          id: string;
          username: string;
          fullName: string | null;
          avatarUrl: string | null;
        };
      } | null;
      replyTo?: {
        id: string;
        type: MessageType;
        text: string | null;
        mediaUrl: string | null;
        senderId: string;
        deletedForAll: boolean;
        sender: {
          id: string;
          username: string;
          fullName: string | null;
          avatarUrl: string | null;
        };
      } | null;
      reactions?: {
        emoji: string;
        userId: string;
        user: { id: string; username: string; avatarUrl: string | null };
      }[];
    },
    viewerId: string,
  ) {
    const deleted = Boolean(m.deletedForAll || m.deletedAt);
    const isSnap = m.type === MessageType.SNAP;
    const storyPreview = m.sharedStory
      ? {
          id: m.sharedStory.id,
          imageUrl: m.sharedStory.imageUrl,
          mediaType: m.sharedStory.mediaType ?? 'IMAGE',
          caption: m.sharedStory.caption,
          expiresAt: m.sharedStory.expiresAt,
          author: m.sharedStory.user,
        }
      : m.mediaUrl &&
          (m.type === MessageType.STORY_REPLY ||
            m.type === MessageType.STORY_SHARE)
        ? {
            id: m.sharedStoryId ?? 'expired',
            imageUrl: m.mediaUrl,
            mediaType: 'IMAGE' as const,
            caption: null,
            expiresAt: null,
            author: m.sender,
          }
        : null;

    const replyHidden = Boolean(
      m.replyTo &&
        (m.replyTo.deletedForAll || m.replyTo.type === MessageType.SNAP),
    );

    return {
      id: m.id,
      type: m.type,
      text: deleted || isSnap ? null : m.text,
      mediaUrl: deleted || isSnap ? null : m.mediaUrl,
      durationMs: m.durationMs,
      clientId: m.clientId ?? null,
      replyToId: m.replyToId ?? null,
      replyTo: m.replyTo
        ? {
            id: m.replyTo.id,
            type: m.replyTo.type,
            text: replyHidden ? null : m.replyTo.text,
            mediaUrl: replyHidden ? null : m.replyTo.mediaUrl,
            unavailable: m.replyTo.deletedForAll,
            sender: m.replyTo.sender,
          }
        : null,
      forwardedFromId: m.forwardedFromId ?? null,
      snap: isSnap
        ? {
            openedAt: m.snapOpenedAt ?? null,
            durationMs: m.durationMs ?? SNAP_DEFAULT_MS,
          }
        : null,
      deletedForAll: deleted,
      editedAt: m.editedAt ?? null,
      expiresAt: m.expiresAt ?? null,
      vanishMode: Boolean(m.vanishMode),
      sharedPostId: deleted ? null : m.sharedPostId,
      sharedPost:
        deleted || !m.sharedPost
          ? null
          : {
              id: m.sharedPost.id,
              imageUrl: m.sharedPost.imageUrl,
              mediaType: m.sharedPost.mediaType ?? 'IMAGE',
              caption: m.sharedPost.caption,
              author: m.sharedPost.user,
            },
      sharedStoryId: deleted ? null : (m.sharedStoryId ?? null),
      sharedStory: deleted ? null : storyPreview,
      reactions: (m.reactions ?? []).map((r) => ({
        emoji: r.emoji,
        userId: r.userId,
        username: r.user.username,
        avatarUrl: r.user.avatarUrl,
        isOwn: r.userId === viewerId,
      })),
      createdAt: m.createdAt,
      senderId: m.senderId,
      sender: m.sender,
      isOwn: m.senderId === viewerId,
    };
  }

  private previewText(m: {
    type: MessageType;
    text: string | null;
    mediaUrl: string | null;
  }) {
    switch (m.type) {
      case MessageType.STORY_REPLY: {
        const reply = m.text?.trim();
        return reply
          ? `Replied to your story: ${reply}`
          : 'Replied to your story';
      }
      case MessageType.STORY_SHARE:
        return m.text?.trim() || 'Shared a story';
      case MessageType.POST_SHARE:
        return m.text?.trim() || 'Shared a post';
      case MessageType.VOICE:
        return m.text?.trim() || 'Voice message';
      case MessageType.GIF:
        return m.text?.trim() || 'GIF';
      case MessageType.IMAGE:
        return m.text?.trim() || 'Photo';
      case MessageType.SNAP:
        return 'Sent a snap';
      case MessageType.MUSIC: {
        const raw = m.text?.trim();
        if (!raw) return 'Music';
        try {
          const o = JSON.parse(raw) as { title?: string; artist?: string };
          if (o?.title) {
            return o.artist ? `${o.title} · ${o.artist}` : o.title;
          }
        } catch {
          /* plain title */
        }
        return raw.length > 80 ? `${raw.slice(0, 77)}…` : raw;
      }
      default:
        return m.text?.trim() || '';
    }
  }

  private async assertCanInteractWithStory(
    viewerId: string,
    story: {
      userId: string;
      closeFriendsOnly: boolean;
    },
  ) {
    if (story.userId === viewerId) return;

    const blocked = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: story.userId },
          { blockerId: story.userId, blockedId: viewerId },
        ],
      },
    });
    if (blocked) throw new NotFoundException('Story not found');

    if (story.closeFriendsOnly) {
      const cf = await this.prisma.closeFriend.findFirst({
        where: {
          ownerId: story.userId,
          friendId: viewerId,
        },
      });
      if (!cf) throw new ForbiddenException('This story is for Close Friends');
    }

    const author = await this.prisma.user.findUnique({
      where: { id: story.userId },
    });
    if (!author || author.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('Story not found');
    }
    if (author.isPrivate) {
      const follow = await this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerId,
            followingId: story.userId,
          },
        },
      });
      if (!follow) throw new ForbiddenException('This account is private');
    }
  }

  private async assertCanReplyToStory(viewerId: string, authorId: string) {
    const settings = await this.prisma.userSettings.findUnique({
      where: { userId: authorId },
    });
    const allowFrom =
      settings?.allowStoryRepliesFrom ?? AudienceOption.EVERYONE;

    if (allowFrom === AudienceOption.OFF) {
      throw new ForbiddenException('Story replies are turned off');
    }

    const [viewerFollowsAuthor, authorFollowsViewer] = await Promise.all([
      this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: viewerId,
            followingId: authorId,
          },
        },
      }),
      this.prisma.follow.findUnique({
        where: {
          followerId_followingId: {
            followerId: authorId,
            followingId: viewerId,
          },
        },
      }),
    ]);

    if (allowFrom === AudienceOption.FOLLOWERS && !viewerFollowsAuthor) {
      throw new ForbiddenException('Only followers can reply to this story');
    }
    if (allowFrom === AudienceOption.FOLLOWING && !authorFollowsViewer) {
      throw new ForbiddenException(
        'Only people this account follows can reply',
      );
    }
  }

  private async resolveStartMode(senderId: string, recipientId: string) {
    const [senderFollows, recipientFollows, settings, restricted] =
      await Promise.all([
        this.prisma.follow.findUnique({
          where: {
            followerId_followingId: {
              followerId: senderId,
              followingId: recipientId,
            },
          },
        }),
        this.prisma.follow.findUnique({
          where: {
            followerId_followingId: {
              followerId: recipientId,
              followingId: senderId,
            },
          },
        }),
        this.prisma.userSettings.findUnique({
          where: { userId: recipientId },
        }),
        this.prisma.restrictedUser.findUnique({
          where: {
            ownerId_restrictedId: {
              ownerId: recipientId,
              restrictedId: senderId,
            },
          },
        }),
      ]);

    if (restricted) {
      return {
        status: ConversationStatus.REQUESTED,
        requesterId: senderId as string | null,
      };
    }

    if (senderFollows || recipientFollows) {
      return {
        status: ConversationStatus.ACCEPTED,
        requesterId: null as string | null,
      };
    }

    const allow =
      settings?.allowMessageRequestsFrom ?? AudienceOption.EVERYONE;

    if (allow === AudienceOption.OFF) {
      throw new ForbiddenException(
        'This user is not accepting message requests',
      );
    }

    if (allow === AudienceOption.FOLLOWERS) {
      throw new ForbiddenException('Only followers can message this user');
    }

    if (allow === AudienceOption.FOLLOWING) {
      throw new ForbiddenException(
        'Only people this user follows can message them',
      );
    }

    return {
      status: ConversationStatus.REQUESTED,
      requesterId: senderId,
    };
  }

  private async countUnread(
    userId: string,
    c: {
      id: string;
      kind: ConversationKind;
      userLowId: string | null;
      userHighId: string | null;
      userLowLastReadAt: Date | null;
      userHighLastReadAt: Date | null;
      members?: { lastReadAt: Date | null }[];
    },
  ) {
    let myLastRead: Date | null = null;
    if (c.kind === ConversationKind.GROUP) {
      myLastRead = c.members?.[0]?.lastReadAt ?? null;
      if (myLastRead === undefined || c.members === undefined) {
        const row = await this.prisma.conversationMember.findUnique({
          where: {
            conversationId_userId: { conversationId: c.id, userId },
          },
          select: { lastReadAt: true },
        });
        myLastRead = row?.lastReadAt ?? null;
      }
    } else {
      myLastRead =
        c.userLowId === userId ? c.userLowLastReadAt : c.userHighLastReadAt;
    }

    return this.prisma.message.count({
      where: {
        conversationId: c.id,
        senderId: { not: userId },
        ...(myLastRead ? { createdAt: { gt: myLastRead } } : {}),
      },
    });
  }

  private async toThreadSummary(
    c: Conversation & {
      userLow: {
        id: string;
        username: string;
        fullName: string | null;
        avatarUrl: string | null;
      } | null;
      userHigh: {
        id: string;
        username: string;
        fullName: string | null;
        avatarUrl: string | null;
      } | null;
      members?: {
        user: {
          id: string;
          username: string;
          fullName: string | null;
          avatarUrl: string | null;
        };
      }[];
      messages: {
        id: string;
        type: MessageType;
        text: string | null;
        mediaUrl: string | null;
        createdAt: Date;
        senderId: string;
      }[];
    },
    userId: string,
    membership?: {
      mutedUntil: Date | null;
      pinnedAt: Date | null;
      archivedAt: Date | null;
    } | null,
  ) {
    const last = c.messages[0] ?? null;
    const unreadCount = await this.countUnread(userId, {
      ...c,
      members: undefined,
    });

    const otherUser =
      c.kind === ConversationKind.DIRECT
        ? c.userLowId === userId
          ? c.userHigh
          : c.userLow
        : null;

    return {
      id: c.id,
      kind: c.kind,
      title: c.title,
      status: c.status,
      otherUser,
      members: (c.members ?? []).map((m) => m.user),
      lastMessage: last
        ? {
            id: last.id,
            type: last.type,
            text: this.previewText(last),
            createdAt: last.createdAt,
            senderId: last.senderId,
            isOwn: last.senderId === userId,
          }
        : null,
      unread: unreadCount > 0,
      unreadCount,
      updatedAt: c.lastMessageAt ?? c.updatedAt,
      mutedUntil: membership?.mutedUntil?.toISOString() ?? null,
      pinnedAt: membership?.pinnedAt?.toISOString() ?? null,
      archivedAt: membership?.archivedAt?.toISOString() ?? null,
      streak:
        c.kind === ConversationKind.DIRECT ? streakView(c, userId) : null,
    };
  }

  private async markRead(userId: string, conversation: Conversation) {
    if (conversation.kind === ConversationKind.GROUP) {
      await this.prisma.conversationMember.updateMany({
        where: { conversationId: conversation.id, userId },
        data: { lastReadAt: new Date() },
      });
      return;
    }
    const isLow = conversation.userLowId === userId;
    await this.prisma.conversation.update({
      where: { id: conversation.id },
      data: isLow
        ? { userLowLastReadAt: new Date() }
        : { userHighLastReadAt: new Date() },
    });
    await this.prisma.conversationMember.updateMany({
      where: { conversationId: conversation.id, userId },
      data: { lastReadAt: new Date() },
    });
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

  private async requireActiveUser(username: string) {
    const user = await this.prisma.user.findUnique({
      where: { username: username.toLowerCase() },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  private async assertNotBlocked(a: string, b: string) {
    const blocked = await this.prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: a, blockedId: b },
          { blockerId: b, blockedId: a },
        ],
      },
    });
    if (blocked) {
      throw new ForbiddenException('You cannot message this user');
    }
  }
}

function orderedPair(a: string, b: string) {
  return a < b ? { low: a, high: b } : { low: b, high: a };
}
