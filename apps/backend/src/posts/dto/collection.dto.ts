import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateCollectionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;
}

export class RenameCollectionDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  name!: string;
}

export class SavePostDto {
  @IsOptional()
  @IsString()
  collectionId?: string | null;
}

export class MoveSavedDto {
  @IsOptional()
  @IsString()
  collectionId?: string | null;
}
