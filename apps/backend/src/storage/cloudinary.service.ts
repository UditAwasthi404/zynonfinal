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
