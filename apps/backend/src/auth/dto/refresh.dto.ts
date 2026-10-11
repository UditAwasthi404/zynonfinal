import { Type } from 'class-transformer';
import {
  IsOptional,
  IsString,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { DeviceDto } from './device.dto.js';

export class RefreshDto {
  @IsString()
  @MinLength(10)
  refreshToken!: string;

  @IsOptional()
  @ValidateNested()
  @Type(() => DeviceDto)
  device?: DeviceDto;
}
