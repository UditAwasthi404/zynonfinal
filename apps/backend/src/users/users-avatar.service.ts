import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MediaUploadService } from '../storage/media-upload.service';
import { ObjectStorageService } from '../storage/object-storage.service';
import { UsersService, type SafeUser } from './users.service';

const MAX_BYTES = 5 * 1024 * 1024;

@Injectable()
export class UsersAvatarService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    private readonly mediaUpload: MediaUploadService,
    private readonly storage: ObjectStorageService,
  ) {}

  async upload(userId: string, file?: Express.Multer.File): Promise<SafeUser> {
    const saved = await this.mediaUpload.saveUserMedia({
      userId,
      bucket: 'avatars',
      file,
      maxImageBytes: MAX_BYTES,
      maxVideoBytes: MAX_BYTES,
      imagesOnly: true,
    });

    const existing = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { avatarUrl: true },
    });

    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { avatarUrl: saved.path },
    });

    if (existing?.avatarUrl && existing.avatarUrl !== saved.path) {
      await this.storage.deleteObject(existing.avatarUrl);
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
      await this.storage.deleteObject(existing.avatarUrl);
    }

    return this.usersService.toSafeUser(user);
  }
}
