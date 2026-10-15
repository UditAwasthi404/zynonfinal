import { Injectable } from '@nestjs/common';
import { MediaUploadService } from '../storage/media-upload.service';

const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;

@Injectable()
export class PostsUploadService {
  constructor(private readonly mediaUpload: MediaUploadService) {}

  async saveImage(userId: string, file?: Express.Multer.File) {
    const saved = await this.mediaUpload.saveUserMedia({
      userId,
      bucket: 'posts',
      file,
      maxImageBytes: MAX_IMAGE,
      maxVideoBytes: MAX_VIDEO,
    });

    return {
      imageUrl: saved.path,
      path: saved.path,
      mediaType: saved.mediaType,
    };
  }
}
