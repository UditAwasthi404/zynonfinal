import { Type } from 'class-transformer';
import { IsString, MinLength, ValidateNested } from 'class-validator';
import { DeviceDto } from './device.dto.js';

export class LoginDto {
  /** Email or username */
  @IsString()
  @MinLength(3)
  identifier!: string;

  @IsString()
  @MinLength(8)
  password!: string;

  @ValidateNested()
  @Type(() => DeviceDto)
  device!: DeviceDto;
}
