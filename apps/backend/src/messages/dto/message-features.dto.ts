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
  ValidateIf,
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

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(5)
  @IsString({ each: true })
  conversationIds!: string[];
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
