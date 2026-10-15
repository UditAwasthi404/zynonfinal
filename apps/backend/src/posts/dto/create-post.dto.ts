import { MediaKind } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

export class CreatePostDto {
  /** Absolute http(s) URL (object bucket) or local `/uploads/` path */
  @IsString()
  @MaxLength(2000)
  @Matches(/^(https?:\/\/\S+|\/uploads\/\S+)$/i, {
    message:
      'imageUrl must be a valid http(s) URL or an uploaded /uploads/ path',
  })
  imageUrl!: string;

  @IsOptional()
  @IsEnum(MediaKind)
  mediaType?: MediaKind;

  @IsOptional()
  @IsString()
  @MaxLength(2200)
  caption?: string;
}
