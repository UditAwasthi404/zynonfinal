import { BadRequestException, Injectable } from '@nestjs/common';
import { MediaKind } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import { ObjectStorageService } from './object-storage.service';

const IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
]);

export type SavedMedia = {
  /** Public https URL (bucket) or `/uploads/...` (local) */
  path: string;
  mediaType: MediaKind;
  key: string;
};

export type MediaBucket = 'posts' | 'stories' | 'avatars' | 'messages';

@Injectable()
export class MediaUploadService {
  constructor(private readonly storage: ObjectStorageService) {}

  detectMediaKind(mimetype: string): MediaKind {
    if (IMAGE_TYPES.has(mimetype)) return MediaKind.IMAGE;
    if (VIDEO_TYPES.has(mimetype)) return MediaKind.VIDEO;
    throw new BadRequestException(
      'Only JPEG, PNG, WebP, GIF, MP4, WebM, and MOV are allowed',
    );
  }

  private extensionFor(file: Express.Multer.File, kind: MediaKind): string {
    const fromName = extname(file.originalname).toLowerCase();
    const allowed =
      kind === MediaKind.VIDEO
        ? ['.mp4', '.webm', '.mov', '.m4v']
        : ['.jpg', '.jpeg', '.png', '.webp', '.gif'];

    if (allowed.includes(fromName)) return fromName;

    if (kind === MediaKind.VIDEO) {
      if (file.mimetype === 'video/webm') return '.webm';
      if (file.mimetype === 'video/quicktime') return '.mov';
      return '.mp4';
    }

    if (file.mimetype === 'image/png') return '.png';
    if (file.mimetype === 'image/webp') return '.webp';
    if (file.mimetype === 'image/gif') return '.gif';
    return '.jpg';
  }

  /**
   * Validate + persist user media to the configured object bucket (or local disk).
   */
  async saveUserMedia(opts: {
    userId: string;
    bucket: MediaBucket;
    file?: Express.Multer.File;
    maxImageBytes: number;
    maxVideoBytes: number;
    imagesOnly?: boolean;
  }): Promise<SavedMedia> {
    const { file } = opts;
    if (!file?.buffer?.length) {
      throw new BadRequestException('Media file is required');
    }

    const mediaType = this.detectMediaKind(file.mimetype);
    if (opts.imagesOnly && mediaType === MediaKind.VIDEO) {
      throw new BadRequestException('Only images are allowed here');
    }

    const max =
      mediaType === MediaKind.VIDEO ? opts.maxVideoBytes : opts.maxImageBytes;
    if (file.size > max) {
      const mb = Math.round(max / (1024 * 1024));
      throw new BadRequestException(
        mediaType === MediaKind.VIDEO
          ? `Video must be ${mb}MB or smaller`
          : `Image must be ${mb}MB or smaller`,
      );
    }

    const ext = this.extensionFor(file, mediaType);
    const key = `${opts.bucket}/${opts.userId}/${randomUUID()}${ext}`;
    const put = await this.storage.putObject({
      key,
      body: file.buffer,
      contentType: file.mimetype,
    });

    return {
      path: put.url,
      mediaType,
      key: put.key,
    };
  }
}
