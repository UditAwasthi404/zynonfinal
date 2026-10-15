import { BadRequestException } from '@nestjs/common';
import { MediaKind } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { extname, join } from 'node:path';

const IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);

const VIDEO_TYPES = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime', // .mov
]);

export type SavedMedia = {
  path: string;
  mediaType: MediaKind;
};

export function detectMediaKind(mimetype: string): MediaKind {
  if (IMAGE_TYPES.has(mimetype)) return MediaKind.IMAGE;
  if (VIDEO_TYPES.has(mimetype)) return MediaKind.VIDEO;
  throw new BadRequestException(
    'Only JPEG, PNG, WebP, GIF, MP4, WebM, and MOV are allowed',
  );
}

function extensionFor(file: Express.Multer.File, kind: MediaKind): string {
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
 * Persist an uploaded image or short video under uploads/{bucket}/{userId}/.
 */
export async function saveUserMedia(opts: {
  userId: string;
  bucket: 'posts' | 'stories' | 'avatars';
  file?: Express.Multer.File;
  maxImageBytes: number;
  maxVideoBytes: number;
  /** Avatars stay image-only when true */
  imagesOnly?: boolean;
}): Promise<SavedMedia> {
  const { file } = opts;
  if (!file?.buffer?.length) {
    throw new BadRequestException('Media file is required');
  }

  const mediaType = detectMediaKind(file.mimetype);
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

  const ext = extensionFor(file, mediaType);
  const dir = join(process.cwd(), 'uploads', opts.bucket, opts.userId);
  await mkdir(dir, { recursive: true });

  const filename = `${randomUUID()}${ext}`;
  await writeFile(join(dir, filename), file.buffer);

  return {
    path: `/uploads/${opts.bucket}/${opts.userId}/${filename}`,
    mediaType,
  };
}
