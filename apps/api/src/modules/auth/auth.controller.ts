import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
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
  @Length(staffPasswordLimits.minimum, staffPasswordLimits.maximum)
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
  @HttpCode(204)
  @Header('Cache-Control', 'no-store')
  async completeOwnerSetup(
    @Body() input: OwnerSetupDto,
    @Req() request: Request,
  ) {
    await this.limiter.consume('owner-setup', clientIp(request), 10, 900);
    await this.setup.claim(input.code, input.password);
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
