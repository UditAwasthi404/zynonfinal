import { Injectable } from '@nestjs/common';
import { saveUserMedia } from '../common/media-upload.js';

const MAX_IMAGE = 8 * 1024 * 1024;
const MAX_VIDEO = 50 * 1024 * 1024;

@Injectable()
export class PostsUploadService {
  async saveImage(userId: string, file?: Express.Multer.File) {
    const saved = await saveUserMedia({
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
