import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import { CallKind, ConversationRole } from '@prisma/client';

export class ReactDto {
  @IsString()
  @MaxLength(32)
  emoji!: string;
}

export class EditMessageDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2200)
  text!: string;
}

export class ForwardDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @IsString({ each: true })
  messageIds!: string[];

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  conversationIds?: string[];

  /** People without an existing chat; a DM is opened for each. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  usernames?: string[];

  /** messageId → decrypted text, for end-to-end encrypted messages. */
  @IsOptional()
  @IsObject()
  plainTexts?: Record<string, string>;
}

export class ThreadPrefsDto {
  @IsOptional()
  mutedUntil?: string | null;

  @IsOptional()
  @IsBoolean()
  pinned?: boolean;

  @IsOptional()
  @IsBoolean()
  archived?: boolean;

  @IsOptional()
  @IsBoolean()
  hidden?: boolean;
}

export class DisappearDto {
  @ValidateIf((_, v) => v !== null)
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(7_776_000)
  disappearAfterSec!: number | null;
}

export class VanishDto {
  @IsBoolean()
  on!: boolean;
}

export class ThemeDto {
  @IsOptional()
  @IsString()
  @MaxLength(40)
  theme?: string | null;
}

export class GroupMembersDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(48)
  @IsString({ each: true })
  usernames!: string[];
}

export class GroupRoleDto {
  @IsString()
  @MinLength(1)
  username!: string;

  @IsEnum(ConversationRole)
  role!: ConversationRole;
}

export class GroupRenameDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  title!: string;
}

export class StartCallDto {
  @IsOptional()
  @IsEnum(CallKind)
  kind?: CallKind;
}

export class CallSignalPayloadDto {
  @IsIn(['offer', 'answer', 'ice'])
  type!: 'offer' | 'answer' | 'ice';

  @IsOptional()
  @IsString()
  @MaxLength(100_000)
  sdp?: string;

  /** RTCIceCandidateInit, or null for end-of-candidates. */
  @IsOptional()
  @IsObject()
  candidate?: Record<string, unknown> | null;
}

export class CallSignalDto {
  @ValidateNested()
  @Type(() => CallSignalPayloadDto)
  signal!: CallSignalPayloadDto;
}

export class TypingDto {
  @IsBoolean()
  typing!: boolean;
}

export class LinkedDeviceDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name!: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  deviceKey?: string;
}

export class EncryptedBackupDto {
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  blobKey?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  sizeBytes?: number;
}

export class PresenceQueryDto {
  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' ? value.split(',').filter(Boolean) : value,
  )
  @IsArray()
  @IsString({ each: true })
  userIds?: string[];
}
