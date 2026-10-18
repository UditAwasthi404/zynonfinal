import { MediaKind } from '@prisma/client';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import { Transform } from 'class-transformer';

// tagged usernames validated as plain strings (lowercase applied in service)

const MEDIA_URL =
  /^(https?:\/\/\S+|\/uploads\/\S+)$/i;

export class CreatePostDto {
  /**
   * Cover / primary URL. Required unless `mediaUrls` is provided
   * (then first mediaUrls entry is used as cover).
   */
  @ValidateIf((o: CreatePostDto) => !o.mediaUrls?.length)
  @IsString()
  @MaxLength(2000)
  @Matches(MEDIA_URL, {
    message:
      'imageUrl must be a valid http(s) URL or an uploaded /uploads/ path',
  })
  imageUrl?: string;

  /** Carousel slides (Z1). Max 10. First slide becomes imageUrl cover. */
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(2000, { each: true })
  @Matches(MEDIA_URL, {
    each: true,
    message:
      'each mediaUrls entry must be a valid http(s) URL or /uploads/ path',
  })
  mediaUrls?: string[];

  @IsOptional()
  @IsEnum(MediaKind)
  mediaType?: MediaKind;

  @IsOptional()
  @IsString()
  @MaxLength(2200)
  caption?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  altText?: string;

  /** Usernames to tag in this post (max 20). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  taggedUsernames?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(120)
  location?: string;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  isReel?: boolean;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  alsoOnFeed?: boolean;

  /** Only followers (and the author) can see this post. */
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  followersOnly?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  audioTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  audioUrl?: string;

  /** Width / height of the first media (captured client-side on upload). */
  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value == null ? undefined : Number(value),
  )
  @IsNumber({ allowNaN: false, allowInfinity: false })
  @Min(0.1)
  @Max(10)
  aspectRatio?: number;

  @IsOptional()
  @IsString()
  remixOfId?: string;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string;

  @IsOptional()
  @IsString()
  distributionDial?: 'REACH_NEW' | 'NOTIFY_FOLLOWERS';

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  isTrialReel?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  captionsUrl?: string;

  @IsOptional()
  @IsString()
  @MaxLength(64)
  templateId?: string;

  /** Feed poll: { question, options (2–4), durationHours (1|6|24|72|168) } */
  @IsOptional()
  @IsObject()
  poll?: { question?: string; options?: string[]; durationHours?: number };

  /** Usernames invited as collab partners (Wave 8). */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsString({ each: true })
  @MaxLength(30, { each: true })
  collabUsernames?: string[];
}
