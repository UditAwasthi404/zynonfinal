import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCommentDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2200)
  text!: string;

  @IsOptional()
  @IsString()
  parentId?: string;
}
