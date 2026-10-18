import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { CreateCollectionDto, RenameCollectionDto } from './dto/collection.dto';
import type { UpsertDraftDto } from './dto/upsert-draft.dto';

@Injectable()
export class PostsLibraryService {
  constructor(private readonly prisma: PrismaService) {}

  async getDraft(userId: string) {
    const draft = await this.prisma.postDraft.findUnique({
      where: { userId },
    });
    if (!draft) return null;
    return this.formatDraft(draft);
  }

  async upsertDraft(userId: string, dto: UpsertDraftDto) {
    const mediaUrls = (dto.mediaUrls ?? []).map((u) => u.trim()).filter(Boolean);
    const caption =
      dto.caption === undefined
        ? undefined
        : dto.caption?.trim() || null;
    const altText =
      dto.altText === undefined
        ? undefined
        : dto.altText === null
          ? null
          : dto.altText.trim() || null;

    const existing = await this.prisma.postDraft.findUnique({
      where: { userId },
    });

    if (!existing) {
      const empty =
        !mediaUrls.length &&
        !(caption && caption.length) &&
        !(altText && altText.length);
      if (empty) return null;
      const created = await this.prisma.postDraft.create({
        data: {
          userId,
          caption: caption ?? null,
          altText: altText ?? null,
          mediaUrls,
        },
      });
      return this.formatDraft(created);
    }

    const nextUrls =
      dto.mediaUrls !== undefined
        ? mediaUrls
        : (existing.mediaUrls as string[]);
    const nextCaption =
      caption !== undefined ? caption : existing.caption;
    const nextAlt =
      altText !== undefined ? altText : existing.altText;

    if (
      !nextUrls.length &&
      !(nextCaption && nextCaption.length) &&
      !(nextAlt && nextAlt.length)
    ) {
      await this.prisma.postDraft.delete({ where: { userId } });
      return null;
    }

    const updated = await this.prisma.postDraft.update({
      where: { userId },
      data: {
        ...(dto.mediaUrls !== undefined
          ? { mediaUrls: nextUrls }
          : {}),
        ...(caption !== undefined ? { caption: nextCaption } : {}),
        ...(altText !== undefined ? { altText: nextAlt } : {}),
      },
    });
    return this.formatDraft(updated);
  }

  async clearDraft(userId: string) {
    await this.prisma.postDraft.deleteMany({ where: { userId } });
    return { cleared: true as const };
  }

  async listCollections(userId: string) {
    const rows = await this.prisma.saveCollection.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      include: { _count: { select: { posts: true } } },
    });
    const [uncategorized, total] = await Promise.all([
      this.prisma.savedPost.count({ where: { userId, collectionId: null } }),
      this.prisma.savedPost.count({ where: { userId, post: { archivedAt: null } } }),
    ]);
    // Up to 4 recent covers per collection (and for All) for mosaic cards.
    const coversFor = async (collectionId?: string) => {
      const saved = await this.prisma.savedPost.findMany({
        where: {
          userId,
          post: { archivedAt: null },
          ...(collectionId ? { collectionId } : {}),
        },
        orderBy: { createdAt: 'desc' },
        take: 4,
        select: { post: { select: { imageUrl: true, mediaType: true } } },
      });
      return saved.map((r) => ({
        url: r.post.imageUrl,
        mediaType: r.post.mediaType,
      }));
    };
    const [allCovers, ...collectionCovers] = await Promise.all([
      coversFor(),
      ...rows.map((r) => coversFor(r.id)),
    ]);
    return {
      collections: rows.map((r, i) => ({
        id: r.id,
        name: r.name,
        postsCount: r._count.posts,
        createdAt: r.createdAt,
        covers: collectionCovers[i] ?? [],
      })),
      uncategorizedCount: uncategorized,
      totalCount: total,
      allCovers,
    };
  }

  async createCollection(userId: string, dto: CreateCollectionDto) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Name required');
    try {
      const row = await this.prisma.saveCollection.create({
        data: { userId, name },
      });
      return { id: row.id, name: row.name, postsCount: 0, createdAt: row.createdAt };
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new BadRequestException('Collection name already exists');
      }
      throw e;
    }
  }

  async renameCollection(
    userId: string,
    collectionId: string,
    dto: RenameCollectionDto,
  ) {
    const name = dto.name.trim();
    if (!name) throw new BadRequestException('Name required');
    const existing = await this.prisma.saveCollection.findFirst({
      where: { id: collectionId, userId },
    });
    if (!existing) throw new NotFoundException('Collection not found');
    try {
      const row = await this.prisma.saveCollection.update({
        where: { id: collectionId },
        data: { name },
        include: { _count: { select: { posts: true } } },
      });
      return {
        id: row.id,
        name: row.name,
        postsCount: row._count.posts,
        createdAt: row.createdAt,
      };
    } catch (e) {
      if (
        e instanceof Prisma.PrismaClientKnownRequestError &&
        e.code === 'P2002'
      ) {
        throw new BadRequestException('Collection name already exists');
      }
      throw e;
    }
  }

  async deleteCollection(userId: string, collectionId: string) {
    const existing = await this.prisma.saveCollection.findFirst({
      where: { id: collectionId, userId },
    });
    if (!existing) throw new NotFoundException('Collection not found');
    // posts keep bookmark but become uncategorized (ON DELETE SET NULL)
    await this.prisma.saveCollection.delete({ where: { id: collectionId } });
    return { deleted: true as const };
  }

  async resolveCollectionId(
    userId: string,
    collectionId: string | null | undefined,
  ): Promise<string | null> {
    if (collectionId === undefined || collectionId === null || collectionId === '') {
      return null;
    }
    const row = await this.prisma.saveCollection.findFirst({
      where: { id: collectionId, userId },
      select: { id: true },
    });
    if (!row) throw new BadRequestException('Collection not found');
    return row.id;
  }

  private formatDraft(draft: {
    userId: string;
    caption: string | null;
    altText: string | null;
    mediaUrls: Prisma.JsonValue;
    updatedAt: Date;
    createdAt: Date;
  }) {
    const mediaUrls = Array.isArray(draft.mediaUrls)
      ? (draft.mediaUrls as unknown[]).filter(
          (u): u is string => typeof u === 'string',
        )
      : [];
    return {
      caption: draft.caption,
      altText: draft.altText,
      mediaUrls,
      updatedAt: draft.updatedAt,
      createdAt: draft.createdAt,
    };
  }
}
