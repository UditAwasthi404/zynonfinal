import {
  ArrayMaxSize,
  IsArray,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

const MEDIA_URL = /^(https?:\/\/\S+|\/uploads\/\S+)$/i;

export class UpsertDraftDto {
  @IsOptional()
  @IsString()
  @MaxLength(2200)
  caption?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  altText?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(2000, { each: true })
  @Matches(MEDIA_URL, {
    each: true,
    message: 'each mediaUrls entry must be http(s) or /uploads/',
  })
  mediaUrls?: string[];
}
