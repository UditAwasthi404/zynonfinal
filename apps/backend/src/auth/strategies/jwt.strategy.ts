import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { UserStatus } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { UsersService } from '../../users/users.service.js';
import type { AuthUser } from '../decorators/current-user.decorator.js';
import { SessionsService } from '../sessions.service.js';

type JwtPayload = {
  sub: string;
  email: string;
  username: string;
  sid: string;
  did: string;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly usersService: UsersService,
    private readonly sessionsService: SessionsService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUser> {
    if (!payload.sid || !payload.did) {
      throw new UnauthorizedException('Invalid access token');
    }

    const [user, session] = await Promise.all([
      this.usersService.findById(payload.sub),
      this.sessionsService.assertActiveSession(payload.sid),
    ]);

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException();
    }

    if (session.userId !== user.id || session.deviceId !== payload.did) {
      throw new UnauthorizedException('Session mismatch');
    }

    return {
      id: user.id,
      email: user.email,
      username: user.username,
      sessionId: session.id,
      deviceId: session.deviceId,
    };
  }
}
