import { AudienceOption } from '@prisma/client';
import {
  IsBoolean,
  IsDateString,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import { Type } from 'class-transformer';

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

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(100)
  reelsFocusLimit?: number | null;

  @IsOptional()
  @IsBoolean()
  hideReadReceipts?: boolean;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsDateString()
  quietModeUntil?: string | null;

  @IsOptional()
  @IsBoolean()
  captionsEnabled?: boolean;

  @IsOptional()
  @IsBoolean()
  takeABreakReminders?: boolean;

  @IsOptional()
  @IsBoolean()
  aiAssistEnabled?: boolean;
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
