import {
  BadRequestException,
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
import type { OrganizationRole } from '@qms/database';
import type { Request } from 'express';
import { z } from 'zod';
import { MembershipsService } from '../modules/memberships/memberships.service.js';

const PUBLIC_ROUTE = Symbol('public-route');
const TENANT_ROLES = Symbol('tenant-roles');
const uuid = z.uuid().transform((value) => value.toLowerCase());

export const ACCESS_TOKEN_COOKIE = 'qms_access';
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
export const RequireTenant = (...roles: OrganizationRole[]) =>
  SetMetadata(TENANT_ROLES, roles);

export type AuthenticatedUser = { id: string };
export type TenantContext = { organizationId: string; role: OrganizationRole };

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
  (_: unknown, context: ExecutionContext): TenantContext => {
    const tenant = context.switchToHttp().getRequest<ApiRequest>().tenant;
    if (!tenant) throw new ForbiddenException();
    return tenant;
  },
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
      const subject = uuid.safeParse(claims.sub);
      if (!subject.success || typeof claims.exp !== 'number') {
        throw new UnauthorizedException();
      }
      request.user = { id: subject.data };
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
    const roles = this.reflector.getAllAndOverride<OrganizationRole[]>(
      TENANT_ROLES,
      [context.getHandler(), context.getClass()],
    );
    const routeOrganizationId = request.params.organizationId;
    if (roles === undefined && routeOrganizationId === undefined) return true;
    if (!request.user) throw new UnauthorizedException();
    const organization = uuid.safeParse(routeOrganizationId);
    if (!organization.success) {
      throw new BadRequestException('organizationId must be a UUID');
    }

    const membership = await this.memberships.findActiveTenant(
      request.user.id,
      organization.data,
    );
    if (
      membership?.organizationId !== organization.data ||
      (roles?.length && !roles.includes(membership.role))
    ) {
      throw new ForbiddenException();
    }

    request.tenant = membership;
    return true;
  }
}
