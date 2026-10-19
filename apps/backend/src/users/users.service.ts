import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { UpdateProfileDto } from './dto/update-profile.dto';
import { UsernameBloomService } from './username-bloom.service';

export type SafeUser = {
  id: string;
  email: string;
  username: string;
  fullName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  pronouns: string | null;
  ctaLabel: string | null;
  ctaUrl: string | null;
  accountType: string;
  verifiedAt: Date | null;
  verificationRequestedAt: Date | null;
  status: User['status'];
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  twoFactorEnabled: boolean;
  deletionScheduledAt: Date | null;
  encryptionPublicKey: string | null;
  profileMusicTitle: string | null;
  profileMusicArtist: string | null;
  profileMusicVideoId: string | null;
  profileMusicUrl: string | null;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly usernameBloom: UsernameBloomService,
  ) {}

  async findByEmail(email: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { email } });
  }

  async findByUsername(username: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { username } });
  }

  async findById(id: string): Promise<User | null> {
    return this.prisma.user.findUnique({ where: { id } });
  }

  async getSafeById(id: string): Promise<SafeUser> {
    const user = await this.findById(id);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.toSafeUser(user);
  }

  async create(data: {
    email: string;
    username: string;
    passwordHash: string;
    fullName?: string;
  }): Promise<User> {
    return this.prisma.user.create({
      data: {
        ...data,
        settings: { create: {} },
      },
    });
  }

  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<SafeUser> {
    const data: {
      username?: string;
      fullName?: string | null;
      bio?: string | null;
      avatarUrl?: string | null;
      pronouns?: string | null;
      ctaLabel?: string | null;
      ctaUrl?: string | null;
      accountType?: string;
      profileMusicTitle?: string | null;
      profileMusicArtist?: string | null;
      profileMusicVideoId?: string | null;
      profileMusicUrl?: string | null;
    } = {};

    if (dto.username !== undefined) {
      const username = dto.username.toLowerCase().trim();
      const existing = await this.findByUsername(username);
      if (existing && existing.id !== userId) {
        throw new ConflictException('Username is already taken');
      }
      data.username = username;
      this.usernameBloom.add(username);
    }

    if (dto.fullName !== undefined) {
      data.fullName = dto.fullName.trim() || null;
    }

    if (dto.bio !== undefined) {
      data.bio = dto.bio.trim() || null;
    }

    if (dto.avatarUrl !== undefined) {
      const value = dto.avatarUrl?.trim() || null;
      data.avatarUrl = value;
    }

    if (dto.pronouns !== undefined) {
      data.pronouns = dto.pronouns?.trim() || null;
    }
    if (dto.ctaLabel !== undefined) {
      data.ctaLabel = dto.ctaLabel?.trim() || null;
    }
    if (dto.ctaUrl !== undefined) {
      data.ctaUrl = dto.ctaUrl?.trim() || null;
    }
    if (dto.accountType !== undefined) {
      data.accountType = dto.accountType;
    }

    if (dto.profileMusicTitle !== undefined) {
      data.profileMusicTitle = dto.profileMusicTitle?.trim() || null;
    }
    if (dto.profileMusicArtist !== undefined) {
      data.profileMusicArtist = dto.profileMusicArtist?.trim() || null;
    }
    if (dto.profileMusicVideoId !== undefined) {
      data.profileMusicVideoId = dto.profileMusicVideoId?.trim() || null;
    }
    if (dto.profileMusicUrl !== undefined) {
      data.profileMusicUrl = dto.profileMusicUrl?.trim() || null;
    }

    const user = await this.prisma.user.update({
      where: { id: userId },
      data,
    });

    return this.toSafeUser(user);
  }

  async setEncryptionPublicKey(
    userId: string,
    publicKey: string,
  ): Promise<SafeUser> {
    const trimmed = publicKey.trim();
    if (trimmed.length < 20 || trimmed.length > 4000) {
      throw new BadRequestException('Invalid encryption public key');
    }
    try {
      const parsed = JSON.parse(trimmed) as { kty?: string; crv?: string };
      if (parsed.kty !== 'EC' || parsed.crv !== 'P-256') {
        throw new Error('bad jwk');
      }
    } catch {
      throw new BadRequestException('encryptionPublicKey must be a P-256 JWK');
    }
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { encryptionPublicKey: trimmed },
    });
    return this.toSafeUser(user);
  }

  async registerPushToken(
    userId: string,
    deviceId: string,
    pushToken: string,
  ) {
    const key = deviceId.trim();
    const token = pushToken.trim();
    if (!key || !token) {
      throw new BadRequestException('deviceId and pushToken required');
    }
    const device = await this.prisma.device.findUnique({
      where: { userId_deviceKey: { userId, deviceKey: key } },
    });
    if (!device) {
      // Create a lightweight device row if login hasn't linked yet
      await this.prisma.device.create({
        data: {
          userId,
          deviceKey: key,
          name: 'Mobile',
          pushToken: token,
          lastSeenAt: new Date(),
        },
      });
      return { registered: true as const };
    }
    await this.prisma.device.update({
      where: { id: device.id },
      data: { pushToken: token, lastSeenAt: new Date() },
    });
    return { registered: true as const };
  }

  toSafeUser(user: User): SafeUser {
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      fullName: user.fullName,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      pronouns: user.pronouns ?? null,
      ctaLabel: user.ctaLabel ?? null,
      ctaUrl: user.ctaUrl ?? null,
      accountType: user.accountType ?? 'PERSONAL',
      verifiedAt: user.verifiedAt ?? null,
      verificationRequestedAt: user.verificationRequestedAt ?? null,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      lastLoginAt: user.lastLoginAt,
      twoFactorEnabled: user.totpEnabled,
      deletionScheduledAt: user.deletionScheduledAt,
      encryptionPublicKey: user.encryptionPublicKey ?? null,
      profileMusicTitle: user.profileMusicTitle ?? null,
      profileMusicArtist: user.profileMusicArtist ?? null,
      profileMusicVideoId: user.profileMusicVideoId ?? null,
      profileMusicUrl: user.profileMusicUrl ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
