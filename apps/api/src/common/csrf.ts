import {
  ForbiddenException,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import type { Environment } from '../config/environment.js';
import { ACCESS_TOKEN_COOKIE, REFRESH_TOKEN_COOKIE } from './auth-cookies.js';

const TRUSTED_ORIGIN = Symbol('trusted-origin');
export const RequireTrustedOrigin = () => SetMetadata(TRUSTED_ORIGIN, true);

@Injectable()
export class CsrfGuard implements CanActivate {
  constructor(
    private readonly config: ConfigService<Environment, true>,
    private readonly reflector: Reflector,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const request = context.switchToHttp().getRequest<Request>();
    if (['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return true;

    const required = this.reflector.getAllAndOverride<boolean>(TRUSTED_ORIGIN, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (
      !required &&
      !request.cookies?.[ACCESS_TOKEN_COOKIE] &&
      !request.cookies?.[REFRESH_TOKEN_COOKIE]
    )
      return true;

    const origin = request.get('Origin');
    if (
      !origin ||
      !this.config.get('CORS_ORIGINS', { infer: true }).includes(origin)
    ) {
      throw new ForbiddenException('Untrusted request origin');
    }
    return true;
  }
}
