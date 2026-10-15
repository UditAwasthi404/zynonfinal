import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class ReplyStoryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2200)
  text!: string;
}

export class ReshareStoryDto {
  @IsOptional()
  @IsString()
  @MaxLength(2200)
  caption?: string;

  @IsOptional()
  @IsBoolean()
  closeFriendsOnly?: boolean;
}
