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
  MaxLength,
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

  /** Nightly quiet hours (IST minutes 0–1439); null clears. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(1439)
  quietScheduleStart?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(1439)
  quietScheduleEnd?: number | null;

  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsString()
  @MaxLength(80)
  quietStatusText?: string | null;

  /** Daily time limit in minutes; null/0 clears. */
  @IsOptional()
  @ValidateIf((_, v) => v !== null)
  @IsInt()
  @Min(0)
  @Max(600)
  dailyLimitMinutes?: number | null;
}

export class UsagePingDto {
  @IsInt()
  @Min(1)
  @Max(120)
  seconds!: number;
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
