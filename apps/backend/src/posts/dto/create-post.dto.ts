import { IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class CreatePostDto {
  @IsString()
  @IsUrl({ require_protocol: true }, { message: 'imageUrl must be a valid URL' })
  @MaxLength(2000)
  imageUrl!: string;

  @IsOptional()
  @IsString()
  @MaxLength(2200)
  caption?: string;
}
