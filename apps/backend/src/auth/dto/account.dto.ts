import { IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';

export class DisableAccountDto {
  @IsString()
  @MinLength(8)
  @MaxLength(72)
  password!: string;

  /** Required when 2FA is enabled */
  @IsOptional()
  @IsString()
  @MinLength(6)
  @Matches(/^(\d{6}|[A-Za-z0-9]{4}-[A-Za-z0-9]{4})$/, {
    message: 'Enter a 6-digit code or a backup code (XXXX-XXXX)',
  })
  code?: string;
}

export class DeleteAccountDto extends DisableAccountDto {
  /** Must match your current username */
  @IsString()
  @MinLength(3)
  @MaxLength(30)
  confirmUsername!: string;
}
