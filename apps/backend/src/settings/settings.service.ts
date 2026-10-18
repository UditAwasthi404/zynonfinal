import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AudienceOption,
  FollowRequestStatus,
  NotificationType,
  UserStatus,
  type Prisma,
} from '@prisma/client';
import { NotificationsService } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import type { UpdateSettingsDto } from './dto/update-settings.dto';
import { istDayKey, quietState } from './quiet';

const audienceDefaults = {
  allowTagsFrom: AudienceOption.EVERYONE,
  allowMentionsFrom: AudienceOption.EVERYONE,
  allowCommentsFrom: AudienceOption.EVERYONE,
  allowMessageRequestsFrom: AudienceOption.EVERYONE,
  allowStoryRepliesFrom: AudienceOption.EVERYONE,
  showActivityStatus: true,
  hideLikeAndViewCounts: false,
  similarAccountSuggestions: true,
  allowPostSharing: true,
  allowRemixes: true,
  limitInteractions: false,
  notifications: {} as Record<string, boolean>,
};

@Injectable()
export class SettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  async ensureSettings(userId: string) {
    return this.prisma.userSettings.upsert({
      where: { userId },
      create: { userId },
      update: {},
    });
  }

  async getSettings(userId: string) {
    const [user, settings] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: userId },
        select: { isPrivate: true },
      }),
      this.ensureSettings(userId),
    ]);
    if (!user) throw new NotFoundException('User not found');

    return {
      isPrivate: user.isPrivate,
      allowTagsFrom: settings.allowTagsFrom,
      allowMentionsFrom: settings.allowMentionsFrom,
      allowCommentsFrom: settings.allowCommentsFrom,
      allowMessageRequestsFrom: settings.allowMessageRequestsFrom,
      allowStoryRepliesFrom: settings.allowStoryRepliesFrom,
      showActivityStatus: settings.showActivityStatus,
      hideLikeAndViewCounts: settings.hideLikeAndViewCounts,
      similarAccountSuggestions: settings.similarAccountSuggestions,
      allowPostSharing: settings.allowPostSharing,
      allowRemixes: settings.allowRemixes,
      limitInteractions: settings.limitInteractions,
      notifications:
        (settings.notifications as Record<string, boolean> | null) ?? {},
      feedMode: settings.feedMode ?? 'FOLLOWING',
      suggestedFeedEnabled: settings.suggestedFeedEnabled ?? false,
      reelsFocusLimit: settings.reelsFocusLimit ?? null,
      hideReadReceipts: settings.hideReadReceipts ?? false,
      panicMuteUntil: settings.panicMuteUntil ?? null,
      quietModeUntil: settings.quietModeUntil ?? null,
      captionsEnabled: settings.captionsEnabled ?? true,
      takeABreakReminders: settings.takeABreakReminders ?? false,
      aiAssistEnabled: settings.aiAssistEnabled ?? false,
      quietScheduleStart: settings.quietScheduleStart ?? null,
      quietScheduleEnd: settings.quietScheduleEnd ?? null,
      quietStatusText: settings.quietStatusText ?? null,
      quiet: quietState(settings),
      dailyLimitMinutes: settings.dailyLimitMinutes ?? null,
      updatedAt: settings.updatedAt,
    };
  }

  /** Add foreground seconds to today's (IST) usage. */
  async pingUsage(userId: string, seconds: number) {
    const add = Math.max(1, Math.min(120, Math.round(seconds)));
    const day = istDayKey();
    const row = await this.prisma.usageDay.upsert({
      where: { userId_day: { userId, day } },
      create: { userId, day, seconds: add },
      update: { seconds: { increment: add } },
      select: { seconds: true },
    });
    const s = await this.prisma.userSettings.findUnique({
      where: { userId },
      select: { dailyLimitMinutes: true },
    });
    return {
      day,
      todaySeconds: row.seconds,
      dailyLimitMinutes: s?.dailyLimitMinutes ?? null,
    };
  }

  /** Last N IST days of usage (oldest first, zero-filled). */
  async usageSummary(userId: string, days = 7) {
    const n = Math.max(1, Math.min(30, days));
    const keys: string[] = [];
    for (let i = n - 1; i >= 0; i--) {
      keys.push(istDayKey(new Date(Date.now() - i * 86_400_000)));
    }
    const [rows, s] = await Promise.all([
      this.prisma.usageDay.findMany({
        where: { userId, day: { in: keys } },
        select: { day: true, seconds: true },
      }),
      this.prisma.userSettings.findUnique({
        where: { userId },
        select: { dailyLimitMinutes: true },
      }),
    ]);
    const by = new Map(rows.map((r) => [r.day, r.seconds]));
    const series = keys.map((day) => ({ day, seconds: by.get(day) ?? 0 }));
    const total = series.reduce((a, b) => a + b.seconds, 0);
    return {
      days: series,
      todaySeconds: series[series.length - 1]?.seconds ?? 0,
      averageSeconds: Math.round(total / n),
      dailyLimitMinutes: s?.dailyLimitMinutes ?? null,
    };
  }

  async updateSettings(userId: string, dto: UpdateSettingsDto) {
    await this.ensureSettings(userId);

    if (dto.isPrivate !== undefined) {
      const user = await this.prisma.user.findUnique({ where: { id: userId } });
      if (!user) throw new NotFoundException('User not found');

      if (dto.isPrivate === false && user.isPrivate) {
        // Going public: auto-accept pending follow requests
        await this.prisma.$transaction(async (tx) => {
          const pending = await tx.followRequest.findMany({
            where: { targetId: userId, status: FollowRequestStatus.PENDING },
          });
          for (const req of pending) {
            await tx.follow.upsert({
              where: {
                followerId_followingId: {
                  followerId: req.requesterId,
                  followingId: userId,
                },
              },
              create: {
                followerId: req.requesterId,
                followingId: userId,
              },
              update: {},
            });
          }
          await tx.followRequest.updateMany({
            where: { targetId: userId, status: FollowRequestStatus.PENDING },
            data: { status: FollowRequestStatus.ACCEPTED },
          });
          await tx.user.update({
            where: { id: userId },
            data: { isPrivate: false },
          });
        });
      } else if (dto.isPrivate === true && !user.isPrivate) {
        await this.prisma.user.update({
          where: { id: userId },
          data: { isPrivate: true },
        });
      }
    }

    const settingsData: Prisma.UserSettingsUpdateInput = {};
    if (dto.allowTagsFrom !== undefined)
      settingsData.allowTagsFrom = dto.allowTagsFrom;
    if (dto.allowMentionsFrom !== undefined)
      settingsData.allowMentionsFrom = dto.allowMentionsFrom;
    if (dto.allowCommentsFrom !== undefined)
      settingsData.allowCommentsFrom = dto.allowCommentsFrom;
    if (dto.allowMessageRequestsFrom !== undefined)
      settingsData.allowMessageRequestsFrom = dto.allowMessageRequestsFrom;
    if (dto.allowStoryRepliesFrom !== undefined)
      settingsData.allowStoryRepliesFrom = dto.allowStoryRepliesFrom;
    if (dto.showActivityStatus !== undefined)
      settingsData.showActivityStatus = dto.showActivityStatus;
    if (dto.hideLikeAndViewCounts !== undefined)
      settingsData.hideLikeAndViewCounts = dto.hideLikeAndViewCounts;
    if (dto.similarAccountSuggestions !== undefined)
      settingsData.similarAccountSuggestions = dto.similarAccountSuggestions;
    if (dto.allowPostSharing !== undefined)
      settingsData.allowPostSharing = dto.allowPostSharing;
    if (dto.allowRemixes !== undefined)
      settingsData.allowRemixes = dto.allowRemixes;
    if (dto.limitInteractions !== undefined)
      settingsData.limitInteractions = dto.limitInteractions;
    if (dto.notifications !== undefined)
      settingsData.notifications = dto.notifications;
    if (dto.feedMode !== undefined) {
      const allowed = new Set([
        'FOLLOWING',
        'FAVORITES',
        'LATEST',
        'SUGGESTED',
      ]);
      if (!allowed.has(dto.feedMode)) {
        throw new BadRequestException('Invalid feedMode');
      }
      settingsData.feedMode = dto.feedMode;
    }
    if (dto.suggestedFeedEnabled !== undefined)
      settingsData.suggestedFeedEnabled = dto.suggestedFeedEnabled;
    if (dto.reelsFocusLimit !== undefined) {
      settingsData.reelsFocusLimit =
        dto.reelsFocusLimit === null || dto.reelsFocusLimit === 0
          ? null
          : dto.reelsFocusLimit;
    }
    if (dto.hideReadReceipts !== undefined)
      settingsData.hideReadReceipts = dto.hideReadReceipts;
    if (dto.quietModeUntil !== undefined) {
      settingsData.quietModeUntil = dto.quietModeUntil
        ? new Date(dto.quietModeUntil)
        : null;
    }
    if (dto.captionsEnabled !== undefined)
      settingsData.captionsEnabled = dto.captionsEnabled;
    if (dto.takeABreakReminders !== undefined)
      settingsData.takeABreakReminders = dto.takeABreakReminders;
    if (dto.aiAssistEnabled !== undefined)
      settingsData.aiAssistEnabled = dto.aiAssistEnabled;
    if (dto.quietScheduleStart !== undefined || dto.quietScheduleEnd !== undefined) {
      const st = dto.quietScheduleStart ?? null;
      const en = dto.quietScheduleEnd ?? null;
      // Both or neither — a half-set schedule would never fire.
      settingsData.quietScheduleStart = st !== null && en !== null && st !== en ? st : null;
      settingsData.quietScheduleEnd = st !== null && en !== null && st !== en ? en : null;
    }
    if (dto.quietStatusText !== undefined)
      settingsData.quietStatusText = dto.quietStatusText?.trim().slice(0, 80) || null;
    if (dto.dailyLimitMinutes !== undefined)
      settingsData.dailyLimitMinutes = dto.dailyLimitMinutes ? dto.dailyLimitMinutes : null;
    if (dto.limitInteractions === true) {
      settingsData.limitInteractionsUntil = new Date(
        Date.now() + 24 * 3600_000,
      );
    }

    if (Object.keys(settingsData).length > 0) {
      await this.prisma.userSettings.update({
        where: { userId },
        data: settingsData,
      });
    }

    return this.getSettings(userId);
  }

  // —— Follow requests ——

  async listFollowRequests(userId: string) {
    const rows = await this.prisma.followRequest.findMany({
      where: { targetId: userId, status: FollowRequestStatus.PENDING },
      include: {
        requester: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      id: r.id,
      createdAt: r.createdAt,
      user: r.requester,
    }));
  }

  async acceptFollowRequest(userId: string, requestId: string) {
    const req = await this.prisma.followRequest.findFirst({
      where: {
        id: requestId,
        targetId: userId,
        status: FollowRequestStatus.PENDING,
      },
    });
    if (!req) throw new NotFoundException('Follow request not found');

    await this.prisma.$transaction([
      this.prisma.follow.upsert({
        where: {
          followerId_followingId: {
            followerId: req.requesterId,
            followingId: userId,
          },
        },
        create: { followerId: req.requesterId, followingId: userId },
        update: {},
      }),
      this.prisma.followRequest.update({
        where: { id: requestId },
        data: { status: FollowRequestStatus.ACCEPTED },
      }),
    ]);

    void this.notifications.create({
      recipientId: req.requesterId,
      actorId: userId,
      type: NotificationType.FOLLOW_ACCEPT,
    });

    return { success: true as const };
  }

  async declineFollowRequest(userId: string, requestId: string) {
    const req = await this.prisma.followRequest.findFirst({
      where: {
        id: requestId,
        targetId: userId,
        status: FollowRequestStatus.PENDING,
      },
    });
    if (!req) throw new NotFoundException('Follow request not found');
    await this.prisma.followRequest.update({
      where: { id: requestId },
      data: { status: FollowRequestStatus.DECLINED },
    });
    return { success: true as const };
  }

  // —— Blocks ——

  async listBlocked(userId: string) {
    const rows = await this.prisma.block.findMany({
      where: { blockerId: userId },
      include: {
        blocked: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({ ...r.blocked, blockedAt: r.createdAt }));
  }

  async blockUser(userId: string, username: string) {
    const target = await this.requireActiveUser(username);
    if (target.id === userId) {
      throw new BadRequestException('You cannot block yourself');
    }
    await this.prisma.$transaction([
      this.prisma.block.upsert({
        where: {
          blockerId_blockedId: { blockerId: userId, blockedId: target.id },
        },
        create: { blockerId: userId, blockedId: target.id },
        update: {},
      }),
      this.prisma.follow.deleteMany({
        where: {
          OR: [
            { followerId: userId, followingId: target.id },
            { followerId: target.id, followingId: userId },
          ],
        },
      }),
      this.prisma.followRequest.deleteMany({
        where: {
          OR: [
            { requesterId: userId, targetId: target.id },
            { requesterId: target.id, targetId: userId },
          ],
        },
      }),
      this.prisma.closeFriend.deleteMany({
        where: {
          OR: [
            { ownerId: userId, friendId: target.id },
            { ownerId: target.id, friendId: userId },
          ],
        },
      }),
    ]);
    return { blocked: true as const };
  }

  async unblockUser(userId: string, username: string) {
    const target = await this.requireActiveUser(username);
    await this.prisma.block.deleteMany({
      where: { blockerId: userId, blockedId: target.id },
    });
    return { blocked: false as const };
  }

  // —— Restricted ——

  async listRestricted(userId: string) {
    const rows = await this.prisma.restrictedUser.findMany({
      where: { ownerId: userId },
      include: {
        restricted: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => r.restricted);
  }

  async restrictUser(userId: string, username: string) {
    const target = await this.requireActiveUser(username);
    if (target.id === userId) {
      throw new BadRequestException('You cannot restrict yourself');
    }
    await this.prisma.restrictedUser.upsert({
      where: {
        ownerId_restrictedId: { ownerId: userId, restrictedId: target.id },
      },
      create: { ownerId: userId, restrictedId: target.id },
      update: {},
    });
    return { restricted: true as const };
  }

  async unrestrictUser(userId: string, username: string) {
    const target = await this.requireActiveUser(username);
    await this.prisma.restrictedUser.deleteMany({
      where: { ownerId: userId, restrictedId: target.id },
    });
    return { restricted: false as const };
  }

  // —— Muted ——

  async listMuted(userId: string) {
    const rows = await this.prisma.mutedUser.findMany({
      where: { muterId: userId },
      include: {
        muted: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => ({
      ...r.muted,
      mutePosts: r.mutePosts,
      muteStories: r.muteStories,
    }));
  }

  async muteUser(
    userId: string,
    username: string,
    opts?: { mutePosts?: boolean; muteStories?: boolean },
  ) {
    const target = await this.requireActiveUser(username);
    if (target.id === userId) {
      throw new BadRequestException('You cannot mute yourself');
    }
    const existing = await this.prisma.mutedUser.findUnique({
      where: { muterId_mutedId: { muterId: userId, mutedId: target.id } },
    });
    // Preserve existing flags; when only one is specified (e.g. mute stories
    // from the viewer), default the other to false for a first-time mute.
    const mutePosts =
      opts?.mutePosts ??
      existing?.mutePosts ??
      (opts?.muteStories !== undefined ? false : true);
    const muteStories =
      opts?.muteStories ??
      existing?.muteStories ??
      (opts?.mutePosts !== undefined ? false : true);

    if (!mutePosts && !muteStories) {
      await this.prisma.mutedUser.deleteMany({
        where: { muterId: userId, mutedId: target.id },
      });
      return { muted: false as const, mutePosts: false, muteStories: false };
    }

    await this.prisma.mutedUser.upsert({
      where: { muterId_mutedId: { muterId: userId, mutedId: target.id } },
      create: {
        muterId: userId,
        mutedId: target.id,
        mutePosts,
        muteStories,
      },
      update: { mutePosts, muteStories },
    });
    return { muted: true as const, mutePosts, muteStories };
  }

  async unmuteUser(userId: string, username: string) {
    const target = await this.requireActiveUser(username);
    await this.prisma.mutedUser.deleteMany({
      where: { muterId: userId, mutedId: target.id },
    });
    return { muted: false as const };
  }

  // —— Close friends (multi-list Z2) ——

  async ensureDefaultCloseFriendList(userId: string) {
    return this.prisma.closeFriendList.upsert({
      where: {
        ownerId_name: { ownerId: userId, name: 'Close Friends' },
      },
      create: { ownerId: userId, name: 'Close Friends' },
      update: {},
    });
  }

  async listCloseFriendLists(userId: string) {
    await this.ensureDefaultCloseFriendList(userId);
    const lists = await this.prisma.closeFriendList.findMany({
      where: { ownerId: userId },
      orderBy: { createdAt: 'asc' },
      include: {
        _count: { select: { members: true } },
      },
    });
    return lists.map((l) => ({
      id: l.id,
      name: l.name,
      membersCount: l._count.members,
      createdAt: l.createdAt,
    }));
  }

  async createCloseFriendList(userId: string, name: string) {
    const trimmed = name.trim();
    if (!trimmed) throw new BadRequestException('Name required');
    try {
      const list = await this.prisma.closeFriendList.create({
        data: { ownerId: userId, name: trimmed },
      });
      return { id: list.id, name: list.name, membersCount: 0, createdAt: list.createdAt };
    } catch {
      throw new BadRequestException('List name already exists');
    }
  }

  async deleteCloseFriendList(userId: string, listId: string) {
    const list = await this.prisma.closeFriendList.findFirst({
      where: { id: listId, ownerId: userId },
    });
    if (!list) throw new NotFoundException('List not found');
    if (list.name === 'Close Friends') {
      throw new BadRequestException('Cannot delete the default list');
    }
    await this.prisma.closeFriendList.delete({ where: { id: listId } });
    return { deleted: true as const };
  }

  async listCloseFriends(userId: string, listId?: string) {
    const list = listId
      ? await this.prisma.closeFriendList.findFirst({
          where: { id: listId, ownerId: userId },
        })
      : await this.ensureDefaultCloseFriendList(userId);
    if (!list) throw new NotFoundException('List not found');

    const rows = await this.prisma.closeFriend.findMany({
      where: { ownerId: userId, listId: list.id },
      include: {
        friend: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => r.friend);
  }

  async addCloseFriend(userId: string, username: string, listId?: string) {
    const target = await this.requireActiveUser(username);
    if (target.id === userId) {
      throw new BadRequestException('You cannot add yourself');
    }
    const list = listId
      ? await this.prisma.closeFriendList.findFirst({
          where: { id: listId, ownerId: userId },
        })
      : await this.ensureDefaultCloseFriendList(userId);
    if (!list) throw new NotFoundException('List not found');

    await this.prisma.closeFriend.upsert({
      where: {
        listId_friendId: { listId: list.id, friendId: target.id },
      },
      create: {
        ownerId: userId,
        friendId: target.id,
        listId: list.id,
      },
      update: {},
    });
    return { closeFriend: true as const, listId: list.id };
  }

  async removeCloseFriend(userId: string, username: string, listId?: string) {
    const target = await this.requireActiveUser(username);
    if (listId) {
      await this.prisma.closeFriend.deleteMany({
        where: { ownerId: userId, friendId: target.id, listId },
      });
    } else {
      await this.prisma.closeFriend.deleteMany({
        where: { ownerId: userId, friendId: target.id },
      });
    }
    return { closeFriend: false as const };
  }

  async listFavorites(userId: string) {
    const rows = await this.prisma.favorite.findMany({
      where: { ownerId: userId },
      include: {
        friend: {
          select: {
            id: true,
            username: true,
            fullName: true,
            avatarUrl: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    return rows.map((r) => r.friend);
  }

  async addFavorite(userId: string, username: string) {
    const target = await this.requireActiveUser(username);
    if (target.id === userId) {
      throw new BadRequestException('You cannot favorite yourself');
    }
    await this.prisma.favorite.upsert({
      where: {
        ownerId_friendId: { ownerId: userId, friendId: target.id },
      },
      create: { ownerId: userId, friendId: target.id },
      update: {},
    });
    return { favorite: true as const };
  }

  async removeFavorite(userId: string, username: string) {
    const target = await this.requireActiveUser(username);
    await this.prisma.favorite.deleteMany({
      where: { ownerId: userId, friendId: target.id },
    });
    return { favorite: false as const };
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
}

export { audienceDefaults };
