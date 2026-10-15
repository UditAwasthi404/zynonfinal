import { BadRequestException, Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { basename, extname, join } from 'node:path';
import { PrismaService } from '../prisma/prisma.service.js';
import { UsersService, type SafeUser } from './users.service.js';

const ALLOWED = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const MAX_BYTES = 5 * 1024 * 1024;

@Injectable()
export class UsersAvatarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
  ) {}

  async upload(userId: string, file?: Express.Multer.File): Promise<SafeUser> {
    if (!file?.buffer?.length) {
      throw new BadRequestException('Image file is required');
    }
    if (!ALLOWED.has(file.mimetype)) {
      throw new BadRequestException(
        'Only JPEG, PNG, WebP, and GIF images are allowed',
      );
    }
    if (file.size > MAX_BYTES) {
      throw new BadRequestException('Avatar must be 5MB or smaller');
    }

    const ext =
      extname(file.originalname).toLowerCase() ||
      (file.mimetype === 'image/png'
        ? '.png'
        : file.mimetype === 'image/webp'
          ? '.webp'
          : file.mimetype === 'image/gif'
            ? '.gif'
            : '.jpg');

    const safeExt = ['.jpg', '.jpeg', '.png', '.webp', '.gif'].includes(ext)
      ? ext
      : '.jpg';

    const dir = join(process.cwd(), 'uploads', 'avatars', userId);
    await mkdir(dir, { recursive: true });

    const filename = `${randomUUID()}${safeExt}`;
    await writeFile(join(dir, filename), file.buffer);

    // Store API-relative path; clients resolve via mediaUrl / PUBLIC_API_URL
    const avatarUrl = `/uploads/avatars/${userId}/${filename}`;

    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl },
    });

    if (existing?.avatarUrl) {
      await this.tryDeleteLocalFile(existing.avatarUrl, userId);
    }

    return this.usersService.toSafeUser(user);
  }

  async remove(userId: string): Promise<SafeUser> {
    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: null },
    });

    if (existing?.avatarUrl) {
      await this.tryDeleteLocalFile(existing.avatarUrl, userId);
    }

    return this.usersService.toSafeUser(user);
  }

  private async tryDeleteLocalFile(avatarUrl: string, userId: string) {
    try {
      const marker = `/uploads/avatars/${userId}/`;
      const idx = avatarUrl.indexOf(marker);
      if (idx === -1) return;
      const filename = basename(avatarUrl.slice(idx + marker.length));
      if (!filename || filename.includes('..') || filename.includes('/') || filename.includes('\\')) {
        return;
      }
      await unlink(join(process.cwd(), 'uploads', 'avatars', userId, filename));
    } catch {
      // Best-effort cleanup; ignore missing files
    }
  }
}
