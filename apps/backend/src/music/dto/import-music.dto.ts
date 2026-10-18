import { IsIn, IsString, Matches } from 'class-validator';
import { MUSIC_SOURCES, type MusicSource } from '../music.normalize';

export class ImportMusicDto {
  @IsIn(MUSIC_SOURCES as unknown as string[])
  source!: MusicSource;

  /** Raw provider id (`3135556`) or namespaced id (`deezer:3135556`). */
  @IsString()
  @Matches(/^((deezer|itunes):)?\d{1,20}$/)
  id!: string;
}
