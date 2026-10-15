import { Global, Module } from '@nestjs/common';
import { CloudinaryService } from './cloudinary.service';
import { MediaController } from './media.controller';
import { MediaUploadService } from './media-upload.service';
import { ObjectStorageService } from './object-storage.service';

@Global()
@Module({
  controllers: [MediaController],
  providers: [ObjectStorageService, MediaUploadService, CloudinaryService],
  exports: [ObjectStorageService, MediaUploadService, CloudinaryService],
})
export class ObjectStorageModule {}
