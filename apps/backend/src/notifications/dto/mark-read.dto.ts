import { IsArray, IsOptional, IsString } from 'class-validator';

export class MarkReadDto {
  /** Omit or empty = mark all unread as read */
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  ids?: string[];

  @IsOptional()
  @IsString()
  include?: string;
}
