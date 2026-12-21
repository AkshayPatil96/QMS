import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
  Res,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiProperty, ApiTags } from '@nestjs/swagger';
import {
  ownerSetupCodeLength,
  ownerSetupCodePattern,
  staffEmailMaxLength,
  staffPasswordLimits,
} from '@qms/validation';
import { Transform } from 'class-transformer';
import { IsEmail, IsString, Length, Matches, MaxLength } from 'class-validator';
import type { CookieOptions, Request, Response } from 'express';
import { CurrentUser, Public } from '../../common/access.js';
import {
  ACCESS_TOKEN_COOKIE,
  REFRESH_TOKEN_COOKIE,
} from '../../common/auth-cookies.js';
import { RequireTrustedOrigin } from '../../common/csrf.js';
import { StrongPassword } from '../../common/password-policy.js';
import type { Environment } from '../../config/environment.js';
import { MembershipsService } from '../memberships/memberships.service.js';
import { AuthRateLimitService } from './auth-rate-limit.service.js';
import { AuthService, type AuthenticatedUser } from './auth.service.js';
import { StaffCredentialSetupService } from './staff-credential-setup.service.js';

class LoginDto {
  @ApiProperty({ format: 'email', maxLength: staffEmailMaxLength })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(staffEmailMaxLength)
  email!: string;

  @ApiProperty({
    format: 'password',
    minLength: 1,
    maxLength: staffPasswordLimits.maximum,
  })
  @IsString()
  @Length(1, staffPasswordLimits.maximum)
  password!: string;
}

class OwnerSetupDto {
  @ApiProperty({
    writeOnly: true,
    description: 'Single-use owner setup code',
    minLength: ownerSetupCodeLength,
    maxLength: ownerSetupCodeLength,
  })
  @IsString()
  @Matches(ownerSetupCodePattern)
  code!: string;

  @ApiProperty({
    format: 'password',
    writeOnly: true,
    minLength: staffPasswordLimits.minimum,
    maxLength: staffPasswordLimits.maximum,
  })
  @IsString()
  @StrongPassword()
  password!: string;
}

class ResetPasswordDto extends OwnerSetupDto {}

class ForgotPasswordDto {
  @ApiProperty({ format: 'email', maxLength: staffEmailMaxLength })
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail()
  @MaxLength(staffEmailMaxLength)
  email!: string;
}

class ChangePasswordDto {
  @ApiProperty({ format: 'password', writeOnly: true })
  @IsString()
  @Length(1, staffPasswordLimits.maximum)
  currentPassword!: string;

  @ApiProperty({
    format: 'password',
    writeOnly: true,
    minLength: staffPasswordLimits.minimum,
    maxLength: staffPasswordLimits.maximum,
  })
  @IsString()
  @StrongPassword()
  password!: string;
}

const clientIp = (request: Request) =>
  request.ip ?? request.socket.remoteAddress ?? 'unknown';

@ApiTags('auth')
@Controller('auth')
@RequireTrustedOrigin()
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly limiter: AuthRateLimitService,
    private readonly setup: StaffCredentialSetupService,
    private readonly memberships: MembershipsService,
    private readonly config: ConfigService<Environment, true>,
  ) {}

  @Public()
  @Post('login')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async login(
    @Body() input: LoginDto,
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.limiter.login(clientIp(request), input.email);
    this.setCookies(
      response,
      await this.auth.login(input.email, input.password),
    );
  }

  @Public()
  @Post('owner-setup')
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  async completeOwnerSetup(
    @Body() input: OwnerSetupDto,
    @Req() request: Request,
  ) {
    await this.limiter.consume('owner-setup', clientIp(request), 10, 900);
    // The email lets the sign-in page fill it in; the code proved ownership.
    return { email: await this.setup.claim(input.code, input.password) };
  }

  @Public()
  @Post('password-reset/request')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async requestPasswordReset(
    @Body() input: ForgotPasswordDto,
    @Req() request: Request,
  ) {
    await this.limiter.consume('reset-ip', clientIp(request), 10, 900);
    await this.limiter.consume('reset-email', input.email, 3, 3600);
    // Not awaited: the response must take the same time whether or not the
    // account exists, so lookup and email delivery run after replying.
    this.setup.requestReset(input.email);
  }

  @Public()
  @Post('password-reset')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async resetPassword(
    @Body() input: ResetPasswordDto,
    @Req() request: Request,
  ) {
    await this.limiter.consume('reset-claim', clientIp(request), 10, 900);
    await this.setup.claimReset(input.code, input.password);
  }

  @Post('password')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async changePassword(
    @CurrentUser() user: AuthenticatedUser,
    @Body() input: ChangePasswordDto,
    @Req() request: Request,
  ) {
    await this.limiter.consume('change-password', user.id, 5, 900);
    await this.auth.changePassword(
      user.id,
      request.cookies?.[ACCESS_TOKEN_COOKIE],
      input.currentPassword,
      input.password,
    );
  }

  @Get('sessions')
  @Header('Cache-Control', 'no-store')
  async listSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    await this.limiter.consume('sessions', user.id, 60);
    return this.auth.listSessions(
      user.id,
      request.cookies?.[ACCESS_TOKEN_COOKIE],
    );
  }

  @Post('sessions/revoke-others')
  @HttpCode(204)
  async revokeOtherSessions(
    @CurrentUser() user: AuthenticatedUser,
    @Req() request: Request,
  ) {
    await this.limiter.consume('sessions-revoke', user.id, 30);
    await this.auth.revokeOtherSessions(
      user.id,
      request.cookies?.[ACCESS_TOKEN_COOKIE],
    );
  }

  @Post('sessions/:sessionId/revoke')
  @HttpCode(204)
  async revokeSession(
    @CurrentUser() user: AuthenticatedUser,
    @Param('sessionId', new ParseUUIDPipe({ version: '4' })) sessionId: string,
  ) {
    await this.limiter.consume('sessions-revoke', user.id, 30);
    await this.auth.revokeSession(user.id, sessionId);
  }

  @Public()
  @Post('refresh')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async refresh(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.limiter.consume('refresh', clientIp(request), 60);
    this.setCookies(
      response,
      await this.auth.refresh(request.cookies?.[REFRESH_TOKEN_COOKIE]),
    );
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async logout(
    @Req() request: Request,
    @Res({ passthrough: true }) response: Response,
  ) {
    await this.limiter.consume('logout', clientIp(request), 60);
    await this.auth.logout(
      request.cookies?.[REFRESH_TOKEN_COOKIE],
      request.cookies?.[ACCESS_TOKEN_COOKIE],
    );
    response.clearCookie(ACCESS_TOKEN_COOKIE, this.cookieOptions('/'));
    response.clearCookie(
      REFRESH_TOKEN_COOKIE,
      this.cookieOptions('/api/v1/auth'),
    );
  }

  @Get('me')
  @Header('Cache-Control', 'no-store')
  async me(@CurrentUser() user: AuthenticatedUser) {
    await this.limiter.consume('me', user.id, 120);
    return this.auth.me(user.id);
  }

  @Get('memberships')
  @Header('Cache-Control', 'no-store')
  async listMemberships(@CurrentUser() user: AuthenticatedUser) {
    await this.limiter.consume('memberships', user.id, 120);
    return this.memberships.listActive(user.id);
  }

  private cookieOptions(path: string): CookieOptions {
    const sameSite = this.config.get('AUTH_COOKIE_SAME_SITE', { infer: true });
    return {
      path,
      domain: this.config.get('AUTH_COOKIE_DOMAIN', { infer: true }),
      httpOnly: true,
      sameSite,
      secure:
        sameSite === 'none' ||
        this.config.get('NODE_ENV', { infer: true }) === 'production',
    };
  }

  private setCookies(
    response: Response,
    tokens: Awaited<ReturnType<AuthService['login']>>,
  ) {
    response.cookie(ACCESS_TOKEN_COOKIE, tokens.accessToken, {
      ...this.cookieOptions('/'),
      maxAge: tokens.accessMaxAge,
    });
    response.cookie(REFRESH_TOKEN_COOKIE, tokens.refreshToken, {
      ...this.cookieOptions('/api/v1/auth'),
      maxAge: tokens.refreshMaxAge,
    });
  }
}
