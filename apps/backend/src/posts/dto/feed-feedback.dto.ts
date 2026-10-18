import { FeedFeedbackType } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';

export class FeedFeedbackDto {
  @IsEnum(FeedFeedbackType)
  type!: FeedFeedbackType;

  @IsOptional()
  @IsString()
  postId?: string;

  @IsOptional()
  @IsString()
  authorId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  topic?: string;
}
