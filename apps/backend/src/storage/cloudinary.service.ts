import { Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';

export type CloudinaryPurpose = 'posts' | 'stories' | 'avatars' | 'messages';

export type CloudinarySignResponse =
  | {
      provider: 'cloudinary';
      cloudName: string;
      apiKey: string;
      timestamp: number;
      signature: string;
      folder: string;
      uploadUrl: string;
    }
  | { provider: 'server' };

@Injectable()
export class CloudinaryService {
  constructor(private readonly config: ConfigService) {}

  isConfigured() {
    return Boolean(
      this.config.get<string>('CLOUDINARY_CLOUD_NAME')?.trim() &&
        this.config.get<string>('CLOUDINARY_API_KEY')?.trim() &&
        this.config.get<string>('CLOUDINARY_API_SECRET')?.trim(),
    );
  }

  /**
   * Sign a direct-to-Cloudinary upload. Client sends `file` + these params
   * to `uploadUrl`; API secret never leaves the server.
   */
  sign(userId: string, purpose: CloudinaryPurpose): CloudinarySignResponse {
    if (!this.isConfigured()) {
      return { provider: 'server' };
    }

    const cloudName = this.config.getOrThrow<string>('CLOUDINARY_CLOUD_NAME').trim();
    const apiKey = this.config.getOrThrow<string>('CLOUDINARY_API_KEY').trim();
    const apiSecret = this.config
      .getOrThrow<string>('CLOUDINARY_API_SECRET')
      .trim();
    const root =
      this.config.get<string>('CLOUDINARY_FOLDER')?.trim() || 'zynon';

    const timestamp = Math.floor(Date.now() / 1000);
    const folder = `${root}/${purpose}/${userId}`;

    // Only params the client will POST (except file / api_key / resource_type)
    const params: Record<string, string | number> = { folder, timestamp };
    const signature = this.apiSignRequest(params, apiSecret);

    return {
      provider: 'cloudinary',
      cloudName,
      apiKey,
      timestamp,
      signature,
      folder,
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/auto/upload`,
    };
  }

  /** Require Cloudinary for callers that cannot fall back. */
  requireSign(userId: string, purpose: CloudinaryPurpose) {
    const signed = this.sign(userId, purpose);
    if (signed.provider !== 'cloudinary') {
      throw new ServiceUnavailableException(
        'Cloudinary is not configured (CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET)',
      );
    }
    return signed;
  }

  /**
   * Server-side signed upload of raw bytes (e.g. imported music previews).
   * `resourceType` "video" covers audio on Cloudinary. A fixed `publicId` +
   * `overwrite=false` makes repeat imports return the existing asset.
   */
  async uploadBuffer(opts: {
    body: Buffer;
    filename: string;
    contentType: string;
    /** Sub-folder under CLOUDINARY_FOLDER, e.g. "music". */
    folder: string;
    publicId: string;
    resourceType?: 'image' | 'video' | 'raw' | 'auto';
  }): Promise<{ secureUrl: string; publicId: string; existing: boolean }> {
    if (!this.isConfigured()) {
      throw new ServiceUnavailableException(
        'Cloudinary is not configured (CLOUDINARY_CLOUD_NAME / API_KEY / API_SECRET)',
      );
    }
    const cloudName = this.config.getOrThrow<string>('CLOUDINARY_CLOUD_NAME').trim();
    const apiKey = this.config.getOrThrow<string>('CLOUDINARY_API_KEY').trim();
    const apiSecret = this.config
      .getOrThrow<string>('CLOUDINARY_API_SECRET')
      .trim();
    const root =
      this.config.get<string>('CLOUDINARY_FOLDER')?.trim() || 'zynon';

    const params: Record<string, string | number> = {
      folder: `${root}/${opts.folder}`,
      overwrite: 'false',
      public_id: opts.publicId,
      timestamp: Math.floor(Date.now() / 1000),
    };
    const signature = this.apiSignRequest(params, apiSecret);

    const form = new FormData();
    form.append(
      'file',
      new Blob([new Uint8Array(opts.body)], { type: opts.contentType }),
      opts.filename,
    );
    for (const [k, v] of Object.entries(params)) form.append(k, String(v));
    form.append('api_key', apiKey);
    form.append('signature', signature);

    const resourceType = opts.resourceType ?? 'video';
    const res = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/${resourceType}/upload`,
      { method: 'POST', body: form },
    );
    const json = (await res.json().catch(() => ({}))) as {
      secure_url?: string;
      public_id?: string;
      existing?: boolean;
      error?: { message?: string };
    };
    if (!res.ok || !json.secure_url) {
      throw new ServiceUnavailableException(
        `Cloudinary upload failed${json.error?.message ? `: ${json.error.message}` : ''}`,
      );
    }
    return {
      secureUrl: json.secure_url,
      publicId: json.public_id ?? opts.publicId,
      existing: Boolean(json.existing),
    };
  }

  private apiSignRequest(
    params: Record<string, string | number>,
    apiSecret: string,
  ) {
    const toSign = Object.keys(params)
      .sort()
      .map((key) => `${key}=${params[key]}`)
      .join('&');
    return createHash('sha1')
      .update(`${toSign}${apiSecret}`)
      .digest('hex');
  }
}
