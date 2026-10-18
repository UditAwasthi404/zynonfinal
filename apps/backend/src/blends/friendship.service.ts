import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { PostsService } from '../posts/posts.service';
import { PrismaService } from '../prisma/prisma.service';

const userSelect = {
  id: true,
  username: true,
  fullName: true,
  avatarUrl: true,
} as const;

/** "Friendship" view: what you and one other person share. */
@Injectable()
export class FriendshipService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly posts: PostsService,
  ) {}

  async get(viewerId: string, username: string) {
    const other = await this.prisma.user.findFirst({
      where: { username: username.trim().toLowerCase(), status: UserStatus.ACTIVE },
      select: { ...userSelect, isPrivate: true },
    });
    if (!other) throw new NotFoundException('User not found');
    if (other.id === viewerId) throw new ForbiddenException('That’s you');
    const block = await this.prisma.block.count({
      where: {
        OR: [
          { blockerId: viewerId, blockedId: other.id },
          { blockerId: other.id, blockedId: viewerId },
        ],
      },
    });
    if (block) throw new NotFoundException('User not found');

    const me = viewerId;
    const them = other.id;
    const [
      iFollow,
      theyFollow,
      myFollowing,
      theirFollowing,
      likesGiven,
      likesReceived,
      commentsGiven,
      commentsReceived,
      firstLikeGiven,
      firstLikeReceived,
      firstCommentGiven,
      firstCommentReceived,
      collabs,
      tagsTogether,
      blend,
      conv,
    ] = await Promise.all([
      this.prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: me, followingId: them } },
        select: { createdAt: true },
      }),
      this.prisma.follow.findUnique({
        where: { followerId_followingId: { followerId: them, followingId: me } },
        select: { createdAt: true },
      }),
      this.prisma.follow.findMany({ where: { followerId: me }, select: { followingId: true }, take: 5000 }),
      this.prisma.follow.findMany({ where: { followerId: them }, select: { followingId: true }, take: 5000 }),
      this.prisma.like.count({ where: { userId: me, post: { userId: them } } }),
      this.prisma.like.count({ where: { userId: them, post: { userId: me } } }),
      this.prisma.comment.count({ where: { userId: me, post: { userId: them } } }),
      this.prisma.comment.count({ where: { userId: them, post: { userId: me } } }),
      this.prisma.like.findFirst({
        where: { userId: me, post: { userId: them } },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true, postId: true },
      }),
      this.prisma.like.findFirst({
        where: { userId: them, post: { userId: me } },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true, postId: true },
      }),
      this.prisma.comment.findFirst({
        where: { userId: me, post: { userId: them } },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true, postId: true, text: true },
      }),
      this.prisma.comment.findFirst({
        where: { userId: them, post: { userId: me } },
        orderBy: { createdAt: 'asc' },
        select: { createdAt: true, postId: true, text: true },
      }),
      this.prisma.postCollab.findMany({
        where: {
          status: 'ACCEPTED',
          OR: [
            { userId: me, post: { userId: them } },
            { userId: them, post: { userId: me } },
          ],
        },
        select: { postId: true },
        take: 30,
      }),
      this.prisma.postUserTag.findMany({
        where: {
          OR: [
            { userId: me, post: { userId: them } },
            { userId: them, post: { userId: me } },
          ],
        },
        select: { postId: true },
        take: 30,
      }),
      this.prisma.blend.findFirst({
        where: {
          OR: [
            { inviterId: me, inviteeId: them },
            { inviterId: them, inviteeId: me },
          ],
          status: { in: ['PENDING', 'ACTIVE'] },
        },
        select: { id: true, status: true, inviterId: true },
      }),
      this.prisma.conversation.findFirst({
        where: {
          kind: 'DIRECT',
          userLowId: me < them ? me : them,
          userHighId: me < them ? them : me,
        },
        select: { id: true, createdAt: true, streakCount: true },
      }),
    ]);

    const theirSet = new Set(theirFollowing.map((f) => f.followingId));
    const commonIds = myFollowing
      .map((f) => f.followingId)
      .filter((id) => theirSet.has(id) && id !== me && id !== them);
    const common = commonIds.length
      ? await this.prisma.user.findMany({
          where: { id: { in: commonIds.slice(0, 500) }, status: UserStatus.ACTIVE },
          select: userSelect,
          take: 12,
        })
      : [];

    // Posts you share: their posts you liked/commented on, yours they did,
    // collabs and tags together. Newest interaction first.
    const [likedTheirs, theyLikedMine] = await Promise.all([
      this.prisma.like.findMany({
        where: { userId: me, post: { userId: them } },
        orderBy: { createdAt: 'desc' },
        take: 12,
        select: { postId: true },
      }),
      this.prisma.like.findMany({
        where: { userId: them, post: { userId: me } },
        orderBy: { createdAt: 'desc' },
        take: 12,
        select: { postId: true },
      }),
    ]);
    const sharedIds = [
      ...new Set([
        ...collabs.map((c) => c.postId),
        ...tagsTogether.map((c) => c.postId),
        ...likedTheirs.map((l) => l.postId),
        ...theyLikedMine.map((l) => l.postId),
      ]),
    ].slice(0, 24);
    const shared = await this.posts.listVisibleByIds(me, sharedIds);

    const sinceCandidates = [iFollow?.createdAt, theyFollow?.createdAt].filter(
      (d): d is Date => Boolean(d),
    );
    const since =
      iFollow && theyFollow
        ? new Date(Math.max(...sinceCandidates.map((d) => d.getTime())))
        : null;

    const timeline = [
      iFollow && { kind: 'you_followed', at: iFollow.createdAt },
      theyFollow && { kind: 'they_followed', at: theyFollow.createdAt },
      since && { kind: 'friends', at: since },
      firstLikeGiven && { kind: 'first_like_given', at: firstLikeGiven.createdAt, postId: firstLikeGiven.postId },
      firstLikeReceived && { kind: 'first_like_received', at: firstLikeReceived.createdAt, postId: firstLikeReceived.postId },
      firstCommentGiven && { kind: 'first_comment_given', at: firstCommentGiven.createdAt, postId: firstCommentGiven.postId, text: firstCommentGiven.text },
      firstCommentReceived && { kind: 'first_comment_received', at: firstCommentReceived.createdAt, postId: firstCommentReceived.postId, text: firstCommentReceived.text },
      conv && { kind: 'first_chat', at: conv.createdAt },
    ]
      .filter(Boolean)
      .sort((a, b) => (a as { at: Date }).at.getTime() - (b as { at: Date }).at.getTime());

    return {
      user: { id: other.id, username: other.username, fullName: other.fullName, avatarUrl: other.avatarUrl },
      youFollow: Boolean(iFollow),
      followsYou: Boolean(theyFollow),
      youFollowSince: iFollow?.createdAt ?? null,
      followsYouSince: theyFollow?.createdAt ?? null,
      friendsSince: since,
      counts: {
        likesGiven,
        likesReceived,
        commentsGiven,
        commentsReceived,
        collabs: collabs.length,
        tagged: tagsTogether.length,
        commonFollowing: commonIds.length,
      },
      common,
      shared,
      timeline,
      blend: blend
        ? { id: blend.id, status: blend.status, outgoing: blend.inviterId === me }
        : null,
      conversationId: conv?.id ?? null,
      streak: conv?.streakCount ?? 0,
    };
  }
}
