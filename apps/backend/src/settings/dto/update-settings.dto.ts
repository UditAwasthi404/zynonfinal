import { AudienceOption } from '@prisma/client';
import {
  IsBoolean,
  IsEnum,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';

export class UpdateSettingsDto {
  @IsOptional()
  @IsBoolean()
  isPrivate?: boolean;

  @IsOptional()
  @IsEnum(AudienceOption)
  allowTagsFrom?: AudienceOption;

  @IsOptional()
  @IsEnum(AudienceOption)
  allowMentionsFrom?: AudienceOption;

  @IsOptional()
  @IsEnum(AudienceOption)
  allowCommentsFrom?: AudienceOption;

  @IsOptional()
  @IsEnum(AudienceOption)
  allowMessageRequestsFrom?: AudienceOption;

  @IsOptional()
  @IsEnum(AudienceOption)
  allowStoryRepliesFrom?: AudienceOption;

  @IsOptional()
  @IsBoolean()
  showActivityStatus?: boolean;

  @IsOptional()
  @IsBoolean()
  hideLikeAndViewCounts?: boolean;

  @IsOptional()
  @IsBoolean()
  similarAccountSuggestions?: boolean;

  @IsOptional()
  @IsBoolean()
  allowPostSharing?: boolean;

  @IsOptional()
  @IsBoolean()
  allowRemixes?: boolean;

  @IsOptional()
  @IsBoolean()
  limitInteractions?: boolean;

  @IsOptional()
  @IsObject()
  notifications?: Record<string, boolean>;

  @IsOptional()
  @IsString()
  feedMode?: 'FOLLOWING' | 'FAVORITES' | 'LATEST' | 'SUGGESTED';

  @IsOptional()
  @IsBoolean()
  suggestedFeedEnabled?: boolean;
}

export class UsernameBodyDto {
  @IsString()
  username!: string;
}

export class MuteUserDto {
  @IsString()
  username!: string;

  @IsOptional()
  @IsBoolean()
  mutePosts?: boolean;

  @IsOptional()
  @IsBoolean()
  muteStories?: boolean;
}
