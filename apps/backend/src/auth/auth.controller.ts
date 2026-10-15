import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { Throttle } from '../common/throttle.js';
import { UsersService } from '../users/users.service.js';
import { AuthService } from './auth.service.js';
import {
  CurrentUser,
  type AuthUser,
} from './decorators/current-user.decorator.js';
import { ReqContext } from './decorators/request-context.decorator.js';
import {
  DeleteAccountDto,
  DisableAccountDto,
} from './dto/account.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { LoginDto } from './dto/login.dto.js';
import { RefreshDto } from './dto/refresh.dto.js';
import { RegisterDto } from './dto/register.dto.js';
import {
  TwoFactorCodeDto,
  TwoFactorDisableDto,
  TwoFactorVerifyLoginDto,
} from './dto/two-factor.dto.js';
import { JwtAuthGuard } from './guards/jwt-auth.guard.js';
import { SessionsService } from './sessions.service.js';
import { TwoFactorService } from './two-factor.service.js';
import type { RequestContext } from './types/request-context.js';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly sessionsService: SessionsService,
    private readonly twoFactorService: TwoFactorService,
    private readonly usersService: UsersService,
  ) {}

  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('register')
  register(@Body() dto: RegisterDto, @ReqContext() ctx: RequestContext) {
    return this.authService.register(dto, ctx);
  }

  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  login(@Body() dto: LoginDto, @ReqContext() ctx: RequestContext) {
    return this.authService.login(dto, ctx);
  }

  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('2fa/verify-login')
  @HttpCode(200)
  verifyTwoFactorLogin(
    @Body() dto: TwoFactorVerifyLoginDto,
    @ReqContext() ctx: RequestContext,
  ) {
    return this.authService.verifyTwoFactorLogin(dto, ctx);
  }

  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  @Post('refresh')
  @HttpCode(200)
  refresh(@Body() dto: RefreshDto, @ReqContext() ctx: RequestContext) {
    return this.authService.refresh(dto.refreshToken, ctx, dto.device);
  }

  @Post('logout')
  @HttpCode(200)
  logout(@Body() dto: RefreshDto, @ReqContext() ctx: RequestContext) {
    return this.authService.logout(dto.refreshToken, ctx);
  }

  @UseGuards(JwtAuthGuard)
  @Post('logout-others')
  @HttpCode(200)
  logoutOthers(
    @CurrentUser() user: AuthUser,
    @ReqContext() ctx: RequestContext,
  ) {
    return this.authService.logoutAll(user.id, user.sessionId, ctx);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@CurrentUser() user: AuthUser) {
    return this.authService.me(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('sessions')
  listSessions(@CurrentUser() user: AuthUser) {
    return this.sessionsService.listActiveSessions(user.id, user.sessionId);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('sessions/:sessionId')
  revokeSession(
    @CurrentUser() user: AuthUser,
    @Param('sessionId') sessionId: string,
    @ReqContext() ctx: RequestContext,
  ) {
    return this.sessionsService.revokeSession(
      user.id,
      sessionId,
      user.sessionId,
      ctx,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Patch('password')
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @ReqContext() ctx: RequestContext,
  ) {
    return this.authService.changePassword(
      user.id,
      user.sessionId,
      dto,
      ctx,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('account/disable')
  @HttpCode(200)
  disableAccount(
    @CurrentUser() user: AuthUser,
    @Body() dto: DisableAccountDto,
    @ReqContext() ctx: RequestContext,
  ) {
    return this.authService.disableAccount(user.id, dto, ctx);
  }

  @UseGuards(JwtAuthGuard)
  @Post('account/delete')
  @HttpCode(200)
  deleteAccount(
    @CurrentUser() user: AuthUser,
    @Body() dto: DeleteAccountDto,
    @ReqContext() ctx: RequestContext,
  ) {
    return this.authService.deleteAccount(user.id, dto, ctx);
  }

  @UseGuards(JwtAuthGuard)
  @Get('2fa/status')
  twoFactorStatus(@CurrentUser() user: AuthUser) {
    return this.twoFactorService.getStatus(user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('2fa/setup')
  async twoFactorSetup(
    @CurrentUser() authUser: AuthUser,
    @ReqContext() ctx: RequestContext,
  ) {
    const user = await this.requireUser(authUser.id);
    return this.twoFactorService.setup(user, ctx);
  }

  @UseGuards(JwtAuthGuard)
  @Post('2fa/enable')
  async twoFactorEnable(
    @CurrentUser() authUser: AuthUser,
    @Body() dto: TwoFactorCodeDto,
    @ReqContext() ctx: RequestContext,
  ) {
    const user = await this.requireUser(authUser.id);
    return this.twoFactorService.enable(user, dto.code, ctx);
  }

  @UseGuards(JwtAuthGuard)
  @Post('2fa/disable')
  @HttpCode(200)
  async twoFactorDisable(
    @CurrentUser() authUser: AuthUser,
    @Body() dto: TwoFactorDisableDto,
    @ReqContext() ctx: RequestContext,
  ) {
    const user = await this.requireUser(authUser.id);
    return this.twoFactorService.disable(user, dto.password, dto.code, ctx);
  }

  @UseGuards(JwtAuthGuard)
  @Post('2fa/backup-codes')
  async regenerateBackupCodes(
    @CurrentUser() authUser: AuthUser,
    @Body() dto: TwoFactorDisableDto,
    @ReqContext() ctx: RequestContext,
  ) {
    const user = await this.requireUser(authUser.id);
    return this.twoFactorService.regenerateBackupCodes(
      user,
      dto.password,
      dto.code,
      ctx,
    );
  }

  private async requireUser(userId: string) {
    const user = await this.usersService.findById(userId);
    if (!user) throw new NotFoundException('User not found');
    return user;
  }
}
