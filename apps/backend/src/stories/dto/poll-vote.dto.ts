import { IsInt, Max, Min } from 'class-validator';

export class PollVoteDto {
  /** Index of the poll sticker inside Story.stickers */
  @IsInt()
  @Min(0)
  @Max(20)
  stickerIndex!: number;

  /** Chosen option index */
  @IsInt()
  @Min(0)
  @Max(3)
  option!: number;
}
