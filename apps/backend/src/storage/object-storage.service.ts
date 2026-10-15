import {
  DeleteObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export type StoragePutResult = {
  /** Public URL (https) or local `/uploads/...` path */
  url: string;
  key: string;
};

/**
 * S3-compatible object storage (Backblaze B2, Cloudflare R2, AWS S3, MinIO).
 * Falls back to local `uploads/` when bucket env is not configured (local dev).
 *
 * Backblaze: use the bucket's S3 endpoint + Application Key.
 * Do not send object ACLs — set the B2 bucket to public (or use a CDN).
 */
@Injectable()
export class ObjectStorageService implements OnModuleInit {
  private readonly logger = new Logger(ObjectStorageService.name);
  private client: S3Client | null = null;
  private bucket = '';
  private publicBase = '';
  private mode: 's3' | 'local' = 'local';

  constructor(private readonly config: ConfigService) {}

  onModuleInit() {
    const bucket = this.config.get<string>('S3_BUCKET')?.trim() ?? '';
    const accessKeyId =
      this.config.get<string>('S3_ACCESS_KEY_ID')?.trim() ?? '';
    const secretAccessKey =
      this.config.get<string>('S3_SECRET_ACCESS_KEY')?.trim() ?? '';
    const publicBase =
      this.config.get<string>('S3_PUBLIC_URL')?.trim().replace(/\/$/, '') ?? '';
    const endpoint = this.config.get<string>('S3_ENDPOINT')?.trim();
    const isBackblaze = Boolean(
      endpoint?.includes('backblazeb2.com') ||
        endpoint?.includes('backblaze.com'),
    );
    const region =
      this.config.get<string>('S3_REGION')?.trim() ||
      (isBackblaze ? 'us-west-004' : 'auto');
    const forcePathStyleEnv = (
      this.config.get<string>('S3_FORCE_PATH_STYLE') ?? ''
    ).toLowerCase();
    const forcePathStyle =
      forcePathStyleEnv === 'true' ||
      forcePathStyleEnv === '1' ||
      // B2 / custom endpoints need path-style addressing
      Boolean(endpoint);

    if (bucket && accessKeyId && secretAccessKey && publicBase) {
      this.bucket = bucket;
      this.publicBase = publicBase;
      this.client = new S3Client({
        region,
        endpoint: endpoint || undefined,
        forcePathStyle,
        credentials: { accessKeyId, secretAccessKey },
      });
      this.mode = 's3';
      this.logger.log(
        `Object storage: ${isBackblaze ? 'Backblaze B2' : 'S3-compatible'} bucket "${bucket}" → ${publicBase}`,
      );
    } else {
      this.mode = 'local';
      this.logger.warn(
        'Object storage: local uploads/ (set S3_BUCKET, S3_ENDPOINT, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY, S3_PUBLIC_URL for Backblaze/production)',
      );
    }
  }

  get isRemote() {
    return this.mode === 's3';
  }

  /** Upload bytes; returns a durable public URL (or local path in dev). */
  async putObject(opts: {
    key: string;
    body: Buffer;
    contentType: string;
  }): Promise<StoragePutResult> {
    const key = opts.key.replace(/^\/+/, '');

    if (this.mode === 's3' && this.client) {
      await this.client.send(
        new PutObjectCommand({
          Bucket: this.bucket,
          Key: key,
          Body: opts.body,
          ContentType: opts.contentType,
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
      return { url: `${this.publicBase}/${key}`, key };
    }

    const abs = join(process.cwd(), 'uploads', key);
    await mkdir(dirname(abs), { recursive: true });
    await writeFile(abs, opts.body);
    return { url: `/uploads/${key}`, key };
  }

  /**
   * Best-effort delete. Accepts a stored URL or object key.
   * No-op when the URL is not owned by this storage.
   */
  async deleteObject(urlOrKey: string | null | undefined): Promise<void> {
    if (!urlOrKey) return;

    try {
      const key = this.keyFromUrlOrPath(urlOrKey);
      if (!key) return;

      if (this.mode === 's3' && this.client) {
        await this.client.send(
          new DeleteObjectCommand({ Bucket: this.bucket, Key: key }),
        );
        return;
      }

      await unlink(join(process.cwd(), 'uploads', key));
    } catch {
      // Best-effort cleanup
    }
  }

  private keyFromUrlOrPath(value: string): string | null {
    const trimmed = value.trim();
    if (!trimmed) return null;

    if (this.publicBase && trimmed.startsWith(`${this.publicBase}/`)) {
      return trimmed.slice(this.publicBase.length + 1);
    }

    const uploadIdx = trimmed.indexOf('/uploads/');
    if (uploadIdx !== -1) {
      return trimmed.slice(uploadIdx + '/uploads/'.length);
    }

    // Already a key like posts/userId/file.jpg
    if (!/^https?:\/\//i.test(trimmed) && !trimmed.startsWith('/')) {
      return trimmed;
    }

    return null;
  }
}
