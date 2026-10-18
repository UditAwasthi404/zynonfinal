import { MediaKind } from '@prisma/client';
import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';
import { Transform, Type } from 'class-transformer';

export class CreateStoryDto {
  /** Absolute Cloudinary / bucket URL (preferred when client uploaded directly) */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  @Matches(/^(https?:\/\/\S+|\/uploads\/\S+)$/i, {
    message:
      'imageUrl must be a valid http(s) URL or an uploaded /uploads/ path',
  })
  imageUrl?: string;

  @IsOptional()
  @IsEnum(MediaKind)
  mediaType?: MediaKind;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  caption?: string;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  closeFriendsOnly?: boolean;

  @IsOptional()
  @IsString()
  closeFriendsListId?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  ttlHours?: number;

  /** Stickers payload (text / mention / poll / music) */
  @IsOptional()
  @IsArray()
  stickers?: unknown[];

  @IsOptional()
  @IsString()
  @MaxLength(200)
  audioTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  audioUrl?: string;
}
