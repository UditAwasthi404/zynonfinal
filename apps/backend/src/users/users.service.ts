import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import type { UpdateProfileDto } from './dto/update-profile.dto';

export type SafeUser = {
  id: string;
  email: string;
  username: string;
  fullName: string | null;
  bio: string | null;
  avatarUrl: string | null;
  status: User['status'];
  emailVerifiedAt: Date | null;
  lastLoginAt: Date | null;
  twoFactorEnabled: boolean;
  deletionScheduledAt: Date | null;
  encryptionPublicKey: string | null;
  createdAt: Date;
  updatedAt: Date;
};

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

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
    } = {};

    if (dto.username !== undefined) {
      const username = dto.username.toLowerCase().trim();
      const existing = await this.findByUsername(username);
      if (existing && existing.id !== userId) {
        throw new ConflictException('Username is already taken');
      }
      data.username = username;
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

  toSafeUser(user: User): SafeUser {
    return {
      id: user.id,
      email: user.email,
      username: user.username,
      fullName: user.fullName,
      bio: user.bio,
      avatarUrl: user.avatarUrl,
      status: user.status,
      emailVerifiedAt: user.emailVerifiedAt,
      lastLoginAt: user.lastLoginAt,
      twoFactorEnabled: user.totpEnabled,
      deletionScheduledAt: user.deletionScheduledAt,
      encryptionPublicKey: user.encryptionPublicKey ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };
  }
}
