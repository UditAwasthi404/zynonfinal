import { InstantAudience } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreateInstantDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  mediaUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(250)
  caption?: string;

  @IsOptional()
  @IsEnum(InstantAudience)
  audience?: InstantAudience;
}
