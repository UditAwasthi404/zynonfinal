import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
// IsBoolean already imported above for markRead / vanishMode
import { MessageType } from '@prisma/client';

export class SendMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(40)
  username!: string;

  @IsString()
  @MinLength(1)
  @MaxLength(2200)
  text!: string;
}

export class SendInConversationDto {
  @IsOptional()
  @IsEnum(MessageType)
  type?: MessageType;

  @IsOptional()
  @IsString()
  @MaxLength(2200)
  text?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2200)
  caption?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  mediaUrl?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(600_000)
  durationMs?: number;

  @IsOptional()
  @IsString()
  sharedPostId?: string;

  @IsOptional()
  @IsString()
  sharedStoryId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  clientId?: string;

  @IsOptional()
  @IsString()
  replyToId?: string;

  @IsOptional()
  @IsBoolean()
  vanishMode?: boolean;
}

export class SharePostDto {
  @IsString()
  @MinLength(1)
  postId!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  usernames?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  conversationIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2200)
  text?: string;
}

export class ShareStoryDto {
  @IsString()
  @MinLength(1)
  storyId!: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  usernames?: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(40)
  @IsString({ each: true })
  conversationIds?: string[];

  @IsOptional()
  @IsString()
  @MaxLength(2200)
  text?: string;
}

export class SendSnapDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  mediaUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  text?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1000)
  @Max(10_000)
  durationMs?: number;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(40)
  @IsString({ each: true })
  usernames!: string[];
}

export class CreateGroupDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  title!: string;

  @IsArray()
  @ArrayMaxSize(48)
  @IsString({ each: true })
  usernames!: string[];
}

export class MessagesQueryDto {
  @IsOptional()
  @IsString()
  cursor?: string;

  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  markRead?: boolean;
}
