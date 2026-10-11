import { Type } from 'class-transformer';
import {
  IsString,
  Matches,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { DeviceDto } from './device.dto.js';

export class TwoFactorCodeDto {
  /** 6-digit TOTP or backup code like ABCD-EFGH */
  @IsString()
  @MinLength(6)
  @Matches(/^(\d{6}|[A-Za-z0-9]{4}-[A-Za-z0-9]{4})$/, {
    message: 'Enter a 6-digit code or a backup code (XXXX-XXXX)',
  })
  code!: string;
}

export class TwoFactorDisableDto extends TwoFactorCodeDto {
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;
}

export class TwoFactorVerifyLoginDto extends TwoFactorCodeDto {
  @IsString()
  @MinLength(20)
  preAuthToken!: string;

  @ValidateNested()
  @Type(() => DeviceDto)
  device!: DeviceDto;
}
