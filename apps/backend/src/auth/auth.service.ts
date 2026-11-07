import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  AuthEventType,
  Prisma,
  UserStatus,
  type Device,
  type User,
} from '@prisma/client';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import * as bcrypt from 'bcryptjs';
import { addDuration } from '../common/utils/duration';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService, type SafeUser } from '../users/users.service';
import {
  RESERVED_USERNAMES,
  UsernameBloomService,
} from '../users/username-bloom.service';
import { EmailBloomService } from '../users/email-bloom.service';
import type { BloomSnapshot } from '../common/bloom-filter';
import type {
  DeleteAccountDto,
  DisableAccountDto,
} from './dto/account.dto';
import type { ChangePasswordDto } from './dto/change-password.dto';
import type { DeviceDto } from './dto/device.dto';
import type { ForgotPasswordDto } from './dto/forgot-password.dto';
import type { LoginDto } from './dto/login.dto';
import type { RegisterDto } from './dto/register.dto';
import type { ResetPasswordDto } from './dto/reset-password.dto';
import type { TwoFactorVerifyLoginDto } from './dto/two-factor.dto';
import { SessionsService } from './sessions.service';
import { TwoFactorService } from './two-factor.service';
import type { RequestContext } from './types/request-context';

const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;
const GENERIC_RESET_MESSAGE =
  'If an account exists for that email, we sent a password reset link.';

export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
  sessionId: string;
  expiresIn: string;
};

export type AuthResponse = {
  user: SafeUser;
} & AuthTokens;

export type LoginChallenge = {
  requiresTwoFactor: true;
  preAuthToken: string;
};

export type LoginResult = AuthResponse | LoginChallenge;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly usersService: UsersService,
    private readonly sessionsService: SessionsService,
    private readonly twoFactorService: TwoFactorService,
    private readonly mail: MailService,
    private readonly usernameBloom: UsernameBloomService,
    private readonly emailBloom: EmailBloomService,
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
  ) {}

  usernameBloomSnapshot(): BloomSnapshot {
    return this.usernameBloom.snapshot();
  }

  emailBloomSnapshot(): BloomSnapshot {
    return this.emailBloom.snapshot();
  }

  /**
   * Bloom-first username check for signup.
   * Negative bloom → free (no DB). Positive → confirm against DB.
   */
  async checkUsernameAvailable(raw: string): Promise<{
    available: boolean;
    reason?: 'invalid' | 'reserved' | 'taken';
    /** How the answer was decided */
    via: 'bloom' | 'db' | 'rules';
  }> {
    const username = raw.toLowerCase().trim();
    if (
      username.length < 3 ||
      username.length > 30 ||
      !/^[a-z0-9._]+$/.test(username)
    ) {
      return { available: false, reason: 'invalid', via: 'rules' };
    }
    if (
      RESERVED_USERNAMES.includes(
        username as (typeof RESERVED_USERNAMES)[number],
      )
    ) {
      return { available: false, reason: 'reserved', via: 'rules' };
    }

    // Definitely not taken → skip the DB round-trip.
    if (!this.usernameBloom.mightBeTaken(username)) {
      return { available: true, via: 'bloom' };
    }

    const existing = await this.usersService.findByUsername(username);
    if (existing) {
      return { available: false, reason: 'taken', via: 'db' };
    }
    // Bloom false positive — username is free.
    return { available: true, via: 'db' };
  }

  /**
   * Bloom-first email check for signup.
   * Negative bloom → free (no DB). Positive → confirm against DB.
   */
  async checkEmailAvailable(raw: string): Promise<{
    available: boolean;
    reason?: 'invalid' | 'taken';
    via: 'bloom' | 'db' | 'rules';
  }> {
    const email = raw.toLowerCase().trim();
    if (
      email.length < 5 ||
      email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
    ) {
      return { available: false, reason: 'invalid', via: 'rules' };
    }

    if (!this.emailBloom.mightBeTaken(email)) {
      return { available: true, via: 'bloom' };
    }

    const existing = await this.usersService.findByEmail(email);
    if (existing) {
      return { available: false, reason: 'taken', via: 'db' };
    }
    return { available: true, via: 'db' };
  }

  async register(
    dto: RegisterDto,
    ctx: RequestContext,
  ): Promise<AuthResponse> {
    const email = dto.email.toLowerCase().trim();
    const username = dto.username.toLowerCase().trim();

    if (
      RESERVED_USERNAMES.includes(
        username as (typeof RESERVED_USERNAMES)[number],
      )
    ) {
      throw new ConflictException('Username is already taken');
    }

    const [existingEmail, existingUsername] = await Promise.all([
      this.usersService.findByEmail(email),
      this.usersService.findByUsername(username),
    ]);

    if (existingEmail) {
      throw new ConflictException('Email is already registered');
    }
    if (existingUsername) {
      throw new ConflictException('Username is already taken');
    }

    const passwordHash = await bcrypt.hash(dto.password, 12);
    const user = await this.usersService.create({
      email,
      username,
      passwordHash,
      fullName: dto.fullName?.trim(),
    });

    this.usernameBloom.add(username);
    this.emailBloom.add(email);

    await this.recordEvent({
      userId: user.id,
      type: AuthEventType.REGISTER,
      ctx,
    });

    const tokens = await this.createSession(user, dto.device, ctx);
    return { user: this.usersService.toSafeUser(user), ...tokens };
  }

  async login(dto: LoginDto, ctx: RequestContext): Promise<LoginResult> {
    const identifier = dto.identifier.trim().toLowerCase();
    const user = identifier.includes('@')
      ? await this.usersService.findByEmail(identifier)
      : await this.usersService.findByUsername(identifier);

    if (!user) {
      await this.recordEvent({
        type: AuthEventType.LOGIN_FAILED,
        ctx,
        metadata: { identifier, reason: 'unknown_user' },
      });
      throw new UnauthorizedException('Invalid credentials');
    }

    this.assertLoginAllowed(user);

    const valid = await bcrypt.compare(dto.password, user.passwordHash);
    if (!valid) {
      await this.handleFailedLogin(user, ctx);
      throw new UnauthorizedException('Invalid credentials');
    }

    // Clear failed attempts after valid password, but delay session if 2FA is on
    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    if (user.totpEnabled) {
      const preAuthToken = await this.twoFactorService.issuePreAuthToken(
        user,
        ctx,
      );
      return { requiresTwoFactor: true, preAuthToken };
    }

    return this.finalizeLogin(user, dto.device, ctx);
  }

  async verifyTwoFactorLogin(
    dto: TwoFactorVerifyLoginDto,
    ctx: RequestContext,
  ): Promise<AuthResponse> {
    const user = await this.twoFactorService.verifyPreAuthToken(
      dto.preAuthToken,
    );
    this.assertLoginAllowed(user);

    const ok = await this.twoFactorService.verifyUserCode(
      user,
      dto.code,
      ctx,
      true,
    );
    if (!ok) {
      await this.handleFailedLogin(user, ctx);
      await this.recordEvent({
        userId: user.id,
        type: AuthEventType.TWO_FACTOR_FAILED,
        ctx,
        metadata: { stage: 'login' },
      });
      throw new UnauthorizedException('Invalid authentication code');
    }

    return this.finalizeLogin(user, dto.device, ctx);
  }

  private async finalizeLogin(
    user: User,
    device: DeviceDto,
    ctx: RequestContext,
  ): Promise<AuthResponse> {
    const wasDisabled = user.status === UserStatus.DISABLED;
    const cancelledDeletion = Boolean(user.deletionScheduledAt);

    const unlocked = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        failedLoginAttempts: 0,
        lockedUntil: null,
        lastLoginAt: new Date(),
        status: UserStatus.ACTIVE,
        disabledAt: null,
        deletionScheduledAt: null,
      },
    });

    if (wasDisabled || cancelledDeletion) {
      await this.recordEvent({
        userId: user.id,
        type: AuthEventType.ACCOUNT_REACTIVATED,
        ctx,
        metadata: { cancelledDeletion },
      });
    }

    await this.recordEvent({
      userId: user.id,
      type: AuthEventType.LOGIN_SUCCESS,
      ctx,
      metadata: {
        deviceKey: device.deviceId,
        platform: device.platform,
        twoFactor: user.totpEnabled,
        reactivated: wasDisabled || cancelledDeletion,
        cancelledDeletion,
      },
    });

    const tokens = await this.createSession(unlocked, device, ctx);
    return { user: this.usersService.toSafeUser(unlocked), ...tokens };
  }

  async disableAccount(
    userId: string,
    dto: DisableAccountDto,
    ctx: RequestContext,
  ): Promise<{ success: true; status: 'DISABLED' }> {
    const user = await this.usersService.findById(userId);
    if (!user) throw new UnauthorizedException();
    if (user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException('Account cannot be disabled in its current state');
    }

    await this.verifyAccountAction(user, dto.password, dto.code, ctx);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        status: UserStatus.DISABLED,
        disabledAt: new Date(),
        deletionScheduledAt: null,
      },
    });

    await this.revokeAllSessions(user.id, 'account_disabled');
    await this.recordEvent({
      userId: user.id,
      type: AuthEventType.ACCOUNT_DISABLED,
      ctx,
    });

    return { success: true, status: 'DISABLED' };
  }

  async deleteAccount(
    userId: string,
    dto: DeleteAccountDto,
    ctx: RequestContext,
  ): Promise<{
    success: true;
    status: 'PENDING_DELETION';
    deletionScheduledAt: Date;
    graceDays: number;
  }> {
    const user = await this.usersService.findById(userId);
    if (!user) throw new UnauthorizedException();
    if (user.status === UserStatus.DELETED) {
      throw new ForbiddenException('Account is already deleted');
    }
    if (user.deletionScheduledAt) {
      throw new ForbiddenException(
        `Account is already scheduled for deletion on ${user.deletionScheduledAt.toISOString()}`,
      );
    }

    if (dto.confirmUsername.trim().toLowerCase() !== user.username) {
      throw new ForbiddenException('Username confirmation does not match');
    }

    await this.verifyAccountAction(user, dto.password, dto.code, ctx);

    const graceDays = Number(
      this.config.get('ACCOUNT_DELETION_GRACE_DAYS', 30),
    );
    const deletionScheduledAt = addDuration(new Date(), `${graceDays}d`);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        status: UserStatus.DISABLED,
        disabledAt: new Date(),
        deletionScheduledAt,
      },
    });

    await this.revokeAllSessions(user.id, 'account_deletion_scheduled');
    await this.recordEvent({
      userId: user.id,
      type: AuthEventType.ACCOUNT_DELETION_SCHEDULED,
      ctx,
      metadata: { deletionScheduledAt: deletionScheduledAt.toISOString(), graceDays },
    });

    return {
      success: true,
      status: 'PENDING_DELETION',
      deletionScheduledAt,
      graceDays,
    };
  }

  /** Permanently shred accounts whose grace period has ended. */
  async purgeScheduledDeletions(): Promise<number> {
    const due = await this.prisma.user.findMany({
      where: {
        status: UserStatus.DISABLED,
        deletionScheduledAt: { lte: new Date() },
        deletedAt: null,
      },
      select: { id: true },
    });

    for (const row of due) {
      await this.permanentlyDeleteUser(row.id);
    }

    return due.length;
  }

  private async permanentlyDeleteUser(userId: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user || user.status === UserStatus.DELETED) return;

    const stamp = Date.now();
    const shreddedPassword = await bcrypt.hash(
      randomBytes(32).toString('hex'),
      12,
    );

    await this.prisma.$transaction([
      this.prisma.twoFactorBackupCode.deleteMany({ where: { userId } }),
      this.prisma.user.update({
        where: { id: userId },
        data: {
          status: UserStatus.DELETED,
          deletedAt: new Date(),
          disabledAt: user.disabledAt ?? new Date(),
          deletionScheduledAt: null,
          email: `deleted+${userId}.${stamp}@deleted.zynon.invalid`,
          username: `deleted_${userId.slice(0, 8)}_${stamp}`,
          fullName: null,
          bio: null,
          avatarUrl: null,
          totpSecretEnc: null,
          totpEnabled: false,
          totpEnabledAt: null,
          passwordHash: shreddedPassword,
        },
      }),
    ]);

    await this.revokeAllSessions(userId, 'account_deleted');
    await this.prisma.authEvent.create({
      data: {
        userId,
        type: AuthEventType.ACCOUNT_DELETED,
        metadata: { reason: 'grace_period_elapsed' },
      },
    });
  }

  private async verifyAccountAction(
    user: User,
    password: string,
    code: string | undefined,
    ctx: RequestContext,
  ): Promise<void> {
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Invalid password');
    }

    if (user.totpEnabled) {
      if (!code) {
        throw new ForbiddenException(
          'Two-factor authentication code is required',
        );
      }
      const ok = await this.twoFactorService.verifyUserCode(
        user,
        code,
        ctx,
        true,
      );
      if (!ok) {
        throw new UnauthorizedException('Invalid authentication code');
      }
    }
  }

  private async revokeAllSessions(
    userId: string,
    reason: string,
  ): Promise<void> {
    await this.prisma.session.updateMany({
      where: { userId, revokedAt: null },
      data: {
        revokedAt: new Date(),
        revokedReason: reason,
      },
    });
  }

  async refresh(
    refreshToken: string,
    ctx: RequestContext,
    device?: DeviceDto,
  ): Promise<AuthTokens> {
    const tokenHash = this.hashToken(refreshToken);

    const session =
      (await this.prisma.session.findUnique({
        where: { refreshTokenHash: tokenHash },
        include: { user: true, device: true },
      })) ??
      (await this.prisma.session.findUnique({
        where: { previousRefreshTokenHash: tokenHash },
        include: { user: true, device: true },
      }));

    if (!session) {
      await this.handlePossibleReuse(refreshToken, ctx);
      throw new UnauthorizedException('Invalid refresh token');
    }

    // Presented a already-rotated token → likely theft → kill the family
    if (session.previousRefreshTokenHash === tokenHash) {
      await this.revokeFamily(
        session.refreshFamily,
        'refresh_reuse',
        ctx,
        session.userId,
      );
      await this.recordEvent({
        userId: session.userId,
        sessionId: session.id,
        type: AuthEventType.REFRESH_REUSE_DETECTED,
        ctx,
      });
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    if (session.revokedAt) {
      await this.revokeFamily(
        session.refreshFamily,
        'refresh_reuse_revoked',
        ctx,
        session.userId,
      );
      throw new UnauthorizedException('Refresh token reuse detected');
    }

    const now = new Date();
    if (session.expiresAt < now || session.absoluteExpiresAt < now) {
      await this.sessionsService.revoke(session, 'expired', ctx, session.userId);
      throw new UnauthorizedException('Session expired');
    }

    this.assertAccountUsable(session.user);

    if (device && device.deviceId !== session.device.deviceKey) {
      await this.sessionsService.revoke(
        session,
        'device_mismatch',
        ctx,
        session.userId,
      );
      throw new UnauthorizedException('Device mismatch');
    }

    const nextRefreshToken = this.generateRefreshToken();
    const idleExpires = addDuration(
      now,
      this.config.get('JWT_REFRESH_EXPIRES_IN', '30d'),
    );

    const updated = await this.prisma.session.update({
      where: { id: session.id },
      data: {
        previousRefreshTokenHash: session.refreshTokenHash,
        refreshTokenHash: this.hashToken(nextRefreshToken),
        lastActiveAt: now,
        expiresAt:
          idleExpires < session.absoluteExpiresAt
            ? idleExpires
            : session.absoluteExpiresAt,
        ipAddress: ctx.ipAddress ?? session.ipAddress,
        userAgent: ctx.userAgent ?? session.userAgent,
      },
    });

    await this.prisma.device.update({
      where: { id: session.deviceId },
      data: {
        lastSeenAt: now,
        ...(device?.name ? { name: device.name } : {}),
        ...(device?.osVersion ? { osVersion: device.osVersion } : {}),
        ...(device?.appVersion ? { appVersion: device.appVersion } : {}),
      },
    });

    await this.recordEvent({
      userId: session.userId,
      sessionId: session.id,
      type: AuthEventType.REFRESH,
      ctx,
    });

    const accessToken = await this.signAccessToken(session.user, updated.id, updated.deviceId);

    return {
      accessToken,
      refreshToken: nextRefreshToken,
      sessionId: updated.id,
      expiresIn: this.config.get('JWT_ACCESS_EXPIRES_IN', '15m'),
    };
  }

  async logout(refreshToken: string, ctx: RequestContext): Promise<{ success: true }> {
    const session = await this.prisma.session.findUnique({
      where: { refreshTokenHash: this.hashToken(refreshToken) },
    });

    if (session && !session.revokedAt) {
      await this.sessionsService.revoke(session, 'logout', ctx, session.userId);
      await this.recordEvent({
        userId: session.userId,
        sessionId: session.id,
        type: AuthEventType.LOGOUT,
        ctx,
      });
    }

    return { success: true };
  }

  async logoutAll(
    userId: string,
    currentSessionId: string,
    ctx: RequestContext,
  ): Promise<{ revoked: number }> {
    return this.sessionsService.revokeAllOtherSessions(userId, currentSessionId, ctx);
  }

  async me(userId: string): Promise<SafeUser> {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException();
    }
    return this.usersService.toSafeUser(user);
  }

  async changePassword(
    userId: string,
    currentSessionId: string,
    dto: ChangePasswordDto,
    ctx: RequestContext,
  ): Promise<{ success: true; revokedOtherSessions: number }> {
    const user = await this.usersService.findById(userId);
    if (!user) {
      throw new UnauthorizedException();
    }

    const valid = await bcrypt.compare(dto.currentPassword, user.passwordHash);
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new ConflictException('New password must be different');
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        passwordHash,
        passwordChangedAt: new Date(),
        failedLoginAttempts: 0,
        lockedUntil: null,
      },
    });

    const { revoked } = await this.sessionsService.revokeAllOtherSessions(
      userId,
      currentSessionId,
      ctx,
    );

    await this.recordEvent({
      userId,
      sessionId: currentSessionId,
      type: AuthEventType.PASSWORD_CHANGED,
      ctx,
      metadata: { revokedOtherSessions: revoked },
    });

    return { success: true, revokedOtherSessions: revoked };
  }

  /**
   * Always returns a generic success payload (no email enumeration).
   * When Resend is unset, the reset URL is logged and returned as `devResetUrl`
   * outside production so local/dev testing still works.
   */
  async requestPasswordReset(
    dto: ForgotPasswordDto,
    ctx: RequestContext,
  ): Promise<{ success: true; message: string; devResetUrl?: string }> {
    const email = dto.email.toLowerCase().trim();
    const user = await this.usersService.findByEmail(email);

    if (
      !user ||
      user.status === UserStatus.DELETED ||
      user.status === UserStatus.SUSPENDED
    ) {
      return { success: true, message: GENERIC_RESET_MESSAGE };
    }

    await this.prisma.passwordResetToken.updateMany({
      where: { userId: user.id, usedAt: null },
      data: { usedAt: new Date() },
    });

    const rawToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);
    await this.prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(rawToken),
        expiresAt,
      },
    });

    const resetUrl = `${this.appOrigin()}/reset-password?token=${encodeURIComponent(rawToken)}`;
    const { delivered } = await this.mail.sendPasswordReset({
      to: user.email,
      resetUrl,
    });

    await this.recordEvent({
      userId: user.id,
      type: AuthEventType.PASSWORD_RESET_REQUESTED,
      ctx,
      metadata: { delivered },
    });

    const exposeDevLink =
      !delivered &&
      this.config.get<string>('NODE_ENV') !== 'production';

    if (exposeDevLink) {
      this.logger.log(`Dev password reset link for ${user.email}: ${resetUrl}`);
    }

    return {
      success: true,
      message: GENERIC_RESET_MESSAGE,
      ...(exposeDevLink ? { devResetUrl: resetUrl } : {}),
    };
  }

  async resetPassword(
    dto: ResetPasswordDto,
    ctx: RequestContext,
  ): Promise<{ success: true }> {
    const tokenHash = this.hashToken(dto.token.trim());
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (
      !record ||
      record.usedAt ||
      record.expiresAt.getTime() < Date.now() ||
      record.user.status === UserStatus.DELETED ||
      record.user.status === UserStatus.SUSPENDED
    ) {
      throw new BadRequestException(
        'This reset link is invalid or has expired. Request a new one.',
      );
    }

    const passwordHash = await bcrypt.hash(dto.newPassword, 12);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: {
          passwordHash,
          passwordChangedAt: new Date(),
          failedLoginAttempts: 0,
          lockedUntil: null,
        },
      }),
      this.prisma.passwordResetToken.update({
        where: { id: record.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.passwordResetToken.updateMany({
        where: { userId: record.userId, usedAt: null },
        data: { usedAt: new Date() },
      }),
    ]);

    await this.revokeAllSessions(record.userId, 'password_reset');

    await this.recordEvent({
      userId: record.userId,
      type: AuthEventType.PASSWORD_RESET_COMPLETED,
      ctx,
    });

    return { success: true };
  }

  private appOrigin(): string {
    const fromEnv =
      this.config.get<string>('PUBLIC_APP_URL')?.trim() ||
      this.config.get<string>('APP_URL')?.trim();
    if (fromEnv) return fromEnv.replace(/\/$/, '');

    const cors = this.config.get<string>('CORS_ORIGINS')?.split(',') ?? [];
    const first = cors
      .map((o) => o.trim())
      .find((o) => o && !o.includes('localhost'));
    if (first) return first.replace(/\/$/, '');

    if (this.config.get<string>('NODE_ENV') === 'production') {
      return 'https://zynon.in';
    }

    return 'http://localhost:3000';
  }

  private async createSession(
    user: User,
    deviceDto: DeviceDto,
    ctx: RequestContext,
  ): Promise<AuthTokens> {
    const device = await this.upsertDevice(user.id, deviceDto);
    const now = new Date();
    const refreshToken = this.generateRefreshToken();
    const refreshFamily = randomUUID();
    const expiresAt = addDuration(
      now,
      this.config.get('JWT_REFRESH_EXPIRES_IN', '30d'),
    );
    const absoluteExpiresAt = addDuration(
      now,
      this.config.get('JWT_SESSION_ABSOLUTE_EXPIRES_IN', '90d'),
    );

    const session = await this.prisma.session.create({
      data: {
        userId: user.id,
        deviceId: device.id,
        refreshTokenHash: this.hashToken(refreshToken),
        refreshFamily,
        ipAddress: ctx.ipAddress,
        userAgent: ctx.userAgent,
        lastActiveAt: now,
        expiresAt,
        absoluteExpiresAt,
      },
    });

    await this.enforceSessionLimit(user.id, session.id);

    const accessToken = await this.signAccessToken(user, session.id, device.id);

    return {
      accessToken,
      refreshToken,
      sessionId: session.id,
      expiresIn: this.config.get('JWT_ACCESS_EXPIRES_IN', '15m'),
    };
  }

  private async upsertDevice(userId: string, dto: DeviceDto): Promise<Device> {
    return this.prisma.device.upsert({
      where: {
        userId_deviceKey: {
          userId,
          deviceKey: dto.deviceId,
        },
      },
      create: {
        userId,
        deviceKey: dto.deviceId,
        name: dto.name,
        platform: dto.platform,
        osVersion: dto.osVersion,
        appVersion: dto.appVersion,
        lastSeenAt: new Date(),
      },
      update: {
        name: dto.name,
        platform: dto.platform,
        osVersion: dto.osVersion,
        appVersion: dto.appVersion,
        lastSeenAt: new Date(),
      },
    });
  }

  private async enforceSessionLimit(
    userId: string,
    keepSessionId: string,
  ): Promise<void> {
    const maxSessions = Number(this.config.get('MAX_SESSIONS_PER_USER', 10));
    const active = await this.prisma.session.findMany({
      where: {
        userId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
        absoluteExpiresAt: { gt: new Date() },
      },
      orderBy: { lastActiveAt: 'asc' },
    });

    const overflow = active.length - maxSessions;
    if (overflow <= 0) return;

    const toRevoke = active
      .filter((session) => session.id !== keepSessionId)
      .slice(0, overflow);

    if (toRevoke.length === 0) return;

    await this.prisma.session.updateMany({
      where: { id: { in: toRevoke.map((s) => s.id) } },
      data: {
        revokedAt: new Date(),
        revokedReason: 'session_limit',
      },
    });
  }

  private async signAccessToken(
    user: User,
    sessionId: string,
    deviceId: string,
  ): Promise<string> {
    return this.jwtService.signAsync(
      {
        sub: user.id,
        email: user.email,
        username: user.username,
        sid: sessionId,
        did: deviceId,
      },
      {
        secret: this.config.getOrThrow<string>('JWT_ACCESS_SECRET'),
        expiresIn: this.config.get('JWT_ACCESS_EXPIRES_IN', '15m'),
      },
    );
  }

  /** Allows DISABLED accounts so login can reactivate them. */
  private assertLoginAllowed(user: User): void {
    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException('Account is suspended');
    }
    if (user.status === UserStatus.DELETED) {
      throw new ForbiddenException('Account is unavailable');
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException(
        `Account is temporarily locked until ${user.lockedUntil.toISOString()}`,
      );
    }
  }

  /** Active sessions/refresh only — disabled accounts must log in again. */
  private assertAccountUsable(user: User): void {
    if (user.status === UserStatus.DISABLED) {
      throw new ForbiddenException('Account is disabled');
    }
    if (user.status === UserStatus.SUSPENDED) {
      throw new ForbiddenException('Account is suspended');
    }
    if (user.status === UserStatus.DELETED) {
      throw new ForbiddenException('Account is unavailable');
    }
    if (user.lockedUntil && user.lockedUntil > new Date()) {
      throw new ForbiddenException(
        `Account is temporarily locked until ${user.lockedUntil.toISOString()}`,
      );
    }
  }

  private async handleFailedLogin(user: User, ctx: RequestContext): Promise<void> {
    const maxAttempts = Number(this.config.get('MAX_FAILED_LOGIN_ATTEMPTS', 5));
    const lockMinutes = Number(this.config.get('LOCKOUT_DURATION_MINUTES', 15));
    const attempts = user.failedLoginAttempts + 1;

    const data: {
      failedLoginAttempts: number;
      lockedUntil?: Date | null;
    } = { failedLoginAttempts: attempts };

    let locked = false;
    if (attempts >= maxAttempts) {
      data.lockedUntil = addDuration(new Date(), `${lockMinutes}m`);
      data.failedLoginAttempts = 0;
      locked = true;
    }

    await this.prisma.user.update({
      where: { id: user.id },
      data,
    });

    await this.recordEvent({
      userId: user.id,
      type: locked ? AuthEventType.ACCOUNT_LOCKED : AuthEventType.LOGIN_FAILED,
      ctx,
      metadata: { attempts, locked },
    });
  }

  private async handlePossibleReuse(
    refreshToken: string,
    ctx: RequestContext,
  ): Promise<void> {
    // Best-effort: without the family we can't revoke by family from an unknown token.
    // Callers that hit a revoked session path handle family revocation explicitly.
    await this.recordEvent({
      type: AuthEventType.REFRESH_REUSE_DETECTED,
      ctx,
      metadata: { tokenFingerprint: this.hashToken(refreshToken).slice(0, 12) },
    });
  }

  private async revokeFamily(
    family: string,
    reason: string,
    ctx: RequestContext,
    userId: string,
  ): Promise<void> {
    await this.prisma.session.updateMany({
      where: { refreshFamily: family, revokedAt: null },
      data: {
        revokedAt: new Date(),
        revokedReason: reason,
      },
    });

    await this.recordEvent({
      userId,
      type: AuthEventType.REFRESH_REUSE_DETECTED,
      ctx,
      metadata: { family, reason },
    });
  }

  private async recordEvent(input: {
    userId?: string;
    sessionId?: string;
    type: AuthEventType;
    ctx: RequestContext;
    metadata?: Record<string, unknown>;
  }): Promise<void> {
    await this.prisma.authEvent.create({
      data: {
        userId: input.userId,
        sessionId: input.sessionId,
        type: input.type,
        ipAddress: input.ctx.ipAddress,
        userAgent: input.ctx.userAgent,
        metadata: input.metadata
          ? (input.metadata as Prisma.InputJsonValue)
          : undefined,
      },
    });
  }

  private generateRefreshToken(): string {
    return randomBytes(48).toString('base64url');
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
