import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { AuthEventType, Prisma, type User } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { generateSecret, generateURI, verifySync } from 'otplib';
import QRCode from 'qrcode';
import {
  decryptSecret,
  encryptSecret,
} from '../common/utils/secret-crypto.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { RequestContext } from './types/request-context.js';

const ISSUER = 'Zynon';
const BACKUP_CODE_COUNT = 10;

@Injectable()
export class TwoFactorService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
    private readonly jwtService: JwtService,
  ) {}

  async getStatus(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      include: {
        twoFactorBackupCodes: {
          where: { usedAt: null },
          select: { id: true },
        },
      },
    });

    return {
      enabled: user.totpEnabled,
      enabledAt: user.totpEnabledAt,
      pendingSetup: Boolean(user.totpSecretEnc) && !user.totpEnabled,
      backupCodesRemaining: user.twoFactorBackupCodes.length,
    };
  }

  async setup(user: User, ctx: RequestContext) {
    if (user.totpEnabled) {
      throw new BadRequestException('Two-factor authentication is already enabled');
    }

    const secret = generateSecret();
    const encKey = this.encKey();
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        totpSecretEnc: encryptSecret(secret, encKey),
        totpEnabled: false,
        totpEnabledAt: null,
      },
    });

    const otpauthUrl = generateURI({
      issuer: ISSUER,
      label: user.email,
      secret,
    });
    const qrCodeDataUrl = await QRCode.toDataURL(otpauthUrl, {
      errorCorrectionLevel: 'M',
      margin: 1,
      width: 220,
    });

    await this.recordEvent(user.id, AuthEventType.TWO_FACTOR_SETUP, ctx);

    return {
      secret,
      otpauthUrl,
      qrCodeDataUrl,
    };
  }

  async enable(user: User, code: string, ctx: RequestContext) {
    if (user.totpEnabled) {
      throw new BadRequestException('Two-factor authentication is already enabled');
    }
    if (!user.totpSecretEnc) {
      throw new BadRequestException('Start setup before enabling 2FA');
    }

    const secret = decryptSecret(user.totpSecretEnc, this.encKey());
    if (!this.verifyTotp(secret, code)) {
      await this.recordEvent(user.id, AuthEventType.TWO_FACTOR_FAILED, ctx, {
        stage: 'enable',
      });
      throw new UnauthorizedException('Invalid authentication code');
    }

    const backupCodes = this.generateBackupCodes();
    const hashes = await Promise.all(
      backupCodes.map((c) => bcrypt.hash(c, 12)),
    );

    await this.prisma.$transaction([
      this.prisma.twoFactorBackupCode.deleteMany({ where: { userId: user.id } }),
      this.prisma.twoFactorBackupCode.createMany({
        data: hashes.map((codeHash) => ({ userId: user.id, codeHash })),
      }),
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          totpEnabled: true,
          totpEnabledAt: new Date(),
        },
      }),
    ]);

    await this.recordEvent(user.id, AuthEventType.TWO_FACTOR_ENABLED, ctx);

    return {
      enabled: true as const,
      backupCodes,
    };
  }

  async disable(
    user: User,
    password: string,
    code: string,
    ctx: RequestContext,
  ) {
    if (!user.totpEnabled) {
      throw new BadRequestException('Two-factor authentication is not enabled');
    }

    const passwordOk = await bcrypt.compare(password, user.passwordHash);
    if (!passwordOk) {
      throw new UnauthorizedException('Invalid password');
    }

    const valid = await this.verifyUserCode(user, code, ctx, false);
    if (!valid) {
      await this.recordEvent(user.id, AuthEventType.TWO_FACTOR_FAILED, ctx, {
        stage: 'disable',
      });
      throw new UnauthorizedException('Invalid authentication code');
    }

    await this.prisma.$transaction([
      this.prisma.twoFactorBackupCode.deleteMany({ where: { userId: user.id } }),
      this.prisma.user.update({
        where: { id: user.id },
        data: {
          totpSecretEnc: null,
          totpEnabled: false,
          totpEnabledAt: null,
        },
      }),
    ]);

    await this.recordEvent(user.id, AuthEventType.TWO_FACTOR_DISABLED, ctx);
    return { enabled: false as const };
  }

  async regenerateBackupCodes(
    user: User,
    password: string,
    code: string,
    ctx: RequestContext,
  ) {
    if (!user.totpEnabled) {
      throw new BadRequestException('Two-factor authentication is not enabled');
    }

    const passwordOk = await bcrypt.compare(password, user.passwordHash);
    if (!passwordOk) {
      throw new UnauthorizedException('Invalid password');
    }

    const valid = await this.verifyUserCode(user, code, ctx, false);
    if (!valid) {
      throw new UnauthorizedException('Invalid authentication code');
    }

    const backupCodes = this.generateBackupCodes();
    const hashes = await Promise.all(
      backupCodes.map((c) => bcrypt.hash(c, 12)),
    );

    await this.prisma.$transaction([
      this.prisma.twoFactorBackupCode.deleteMany({ where: { userId: user.id } }),
      this.prisma.twoFactorBackupCode.createMany({
        data: hashes.map((codeHash) => ({ userId: user.id, codeHash })),
      }),
    ]);

    return { backupCodes };
  }

  async issuePreAuthToken(user: User, ctx: RequestContext): Promise<string> {
    await this.recordEvent(user.id, AuthEventType.TWO_FACTOR_CHALLENGE, ctx);
    return this.jwtService.signAsync(
      {
        sub: user.id,
        purpose: '2fa',
        email: user.email,
        username: user.username,
      },
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: '5m',
      },
    );
  }

  async verifyPreAuthToken(token: string): Promise<User> {
    try {
      const payload = await this.jwtService.verifyAsync<{
        sub: string;
        purpose?: string;
      }>(token, {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
      });

      if (payload.purpose !== '2fa') {
        throw new UnauthorizedException('Invalid pre-auth token');
      }

      const user = await this.prisma.user.findUnique({
        where: { id: payload.sub },
      });
      if (!user || !user.totpEnabled) {
        throw new UnauthorizedException('Invalid pre-auth token');
      }
      return user;
    } catch {
      throw new UnauthorizedException('Invalid or expired pre-auth token');
    }
  }

  async verifyUserCode(
    user: User,
    code: string,
    ctx: RequestContext,
    allowBackup: boolean,
  ): Promise<boolean> {
    if (!user.totpSecretEnc) return false;
    const secret = decryptSecret(user.totpSecretEnc, this.encKey());
    const normalized = code.trim();

    if (/^\d{6}$/.test(normalized) && this.verifyTotp(secret, normalized)) {
      return true;
    }

    if (!allowBackup) return false;

    const backupMatch = /^[A-Za-z0-9]{4}-[A-Za-z0-9]{4}$/.test(normalized);
    if (!backupMatch) return false;

    const codes = await this.prisma.twoFactorBackupCode.findMany({
      where: { userId: user.id, usedAt: null },
    });

    for (const row of codes) {
      const ok = await bcrypt.compare(normalized.toUpperCase(), row.codeHash);
      if (ok) {
        await this.prisma.twoFactorBackupCode.update({
          where: { id: row.id },
          data: { usedAt: new Date() },
        });
        await this.recordEvent(
          user.id,
          AuthEventType.TWO_FACTOR_BACKUP_USED,
          ctx,
          { codeId: row.id },
        );
        return true;
      }
    }

    return false;
  }

  private verifyTotp(secret: string, token: string): boolean {
    const result = verifySync({ secret, token });
    return Boolean(result.valid);
  }

  private generateBackupCodes(): string[] {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const codes: string[] = [];
    for (let i = 0; i < BACKUP_CODE_COUNT; i++) {
      const bytes = randomBytes(8);
      let raw = '';
      for (let j = 0; j < 8; j++) {
        raw += alphabet[bytes[j]! % alphabet.length];
      }
      codes.push(`${raw.slice(0, 4)}-${raw.slice(4)}`);
    }
    return codes;
  }

  private encKey(): string {
    return (
      this.config.get<string>('TOTP_ENCRYPTION_KEY') ??
      this.config.getOrThrow<string>('JWT_ACCESS_SECRET')
    );
  }

  private async recordEvent(
    userId: string,
    type: AuthEventType,
    ctx: RequestContext,
    metadata?: Record<string, unknown>,
  ) {
    await this.prisma.authEvent.create({
      data: {
        userId,
        type,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        metadata: metadata
          ? (metadata as Prisma.InputJsonValue)
          : undefined,
      },
    });
  }
}
