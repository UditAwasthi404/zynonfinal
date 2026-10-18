import {
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

export class UpdateProfileDto {
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(30)
  @Matches(/^[a-zA-Z0-9._]+$/, {
    message: 'username can only contain letters, numbers, dots, and underscores',
  })
  username?: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  fullName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  bio?: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  avatarUrl?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  pronouns?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  ctaLabel?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  ctaUrl?: string | null;

  @IsOptional()
  @IsString()
  @Matches(/^(PERSONAL|CREATOR|BUSINESS)$/)
  accountType?: 'PERSONAL' | 'CREATOR' | 'BUSINESS';

  @IsOptional()
  @IsString()
  @MaxLength(200)
  profileMusicTitle?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  profileMusicArtist?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(32)
  profileMusicVideoId?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  profileMusicUrl?: string | null;
}
