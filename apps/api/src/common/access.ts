import {
  CanActivate,
  createParamDecorator,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  SetMetadata,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
import { MembershipsService } from '../modules/memberships/memberships.service.js';

const PUBLIC_ROUTE = Symbol('public-route');
const TENANT_ROLES = Symbol('tenant-roles');

export const ACCESS_TOKEN_COOKIE = 'qms_access';
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
export const RequireTenant = (...roles: string[]) =>
  SetMetadata(TENANT_ROLES, roles);

export type AuthenticatedUser = { id: string };
export type TenantContext = { organizationId: string; role: string };

export type ApiRequest = Request & {
  requestId: string;
  user?: AuthenticatedUser;
  tenant?: TenantContext;
};

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<ApiRequest>().user,
);

export const CurrentTenant = createParamDecorator(
  (_: unknown, context: ExecutionContext) =>
    context.switchToHttp().getRequest<ApiRequest>().tenant,
);

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (
      this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
        context.getHandler(),
        context.getClass(),
      ])
    ) {
      return true;
    }

    const request = context.switchToHttp().getRequest<ApiRequest>();
    const token: unknown = request.cookies?.[ACCESS_TOKEN_COOKIE];
    if (typeof token !== 'string' || !token) throw new UnauthorizedException();

    try {
      const claims = await this.jwt.verifyAsync<{
        sub?: unknown;
        exp?: unknown;
      }>(token);
      if (
        typeof claims.sub !== 'string' ||
        !claims.sub ||
        typeof claims.exp !== 'number'
      ) {
        throw new UnauthorizedException();
      }
      request.user = { id: claims.sub };
      return true;
    } catch {
      throw new UnauthorizedException();
    }
  }
}

@Injectable()
export class TenantAccessGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly memberships: MembershipsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<ApiRequest>();
    const roles = this.reflector.getAllAndOverride<string[]>(TENANT_ROLES, [
      context.getHandler(),
      context.getClass(),
    ]);
    const organizationId = request.params.organizationId;
    if (roles === undefined && organizationId === undefined) return true;
    if (!request.user) throw new UnauthorizedException();
    if (typeof organizationId !== 'string' || !organizationId)
      throw new ForbiddenException();

    const membership = await this.memberships.findActiveTenant(
      request.user.id,
      organizationId,
    );
    if (
      membership?.organizationId !== organizationId ||
      (roles?.length && !roles.includes(membership.role))
    ) {
      throw new ForbiddenException();
    }

    request.tenant = membership;
    return true;
  }
}
