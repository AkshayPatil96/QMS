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
import type { OrganizationRole } from '@qms/database';
import type { Request } from 'express';
import { z } from 'zod';
import {
  AuthService,
  type AuthenticatedUser,
} from '../modules/auth/auth.service.js';
import { MembershipsService } from '../modules/memberships/memberships.service.js';
import { ACCESS_TOKEN_COOKIE } from './auth-cookies.js';
import {
  hasOrganizationPermission,
  hasPlatformPermission,
  type OrganizationPermission,
  type PlatformPermission,
} from './permissions.js';

export { ACCESS_TOKEN_COOKIE } from './auth-cookies.js';

const PUBLIC_ROUTE = Symbol('public-route');
const TENANT_ROLES = Symbol('tenant-roles');
const ORGANIZATION_PERMISSION = Symbol('organization-permission');
const PLATFORM_PERMISSION = Symbol('platform-permission');
const uuid = z.uuid().transform((value) => value.toLowerCase());

export const Public = () => SetMetadata(PUBLIC_ROUTE, true);
export const RequireTenant = (...roles: OrganizationRole[]) =>
  SetMetadata(TENANT_ROLES, roles);
export const RequireOrganizationPermission = (
  permission: OrganizationPermission,
) => SetMetadata(ORGANIZATION_PERMISSION, permission);
export const RequirePlatformPermission = (permission: PlatformPermission) =>
  SetMetadata(PLATFORM_PERMISSION, permission);

// branchIds null means every branch.
export type TenantContext = {
  organizationId: string;
  role: OrganizationRole;
  branchIds: string[] | null;
};

export type ApiRequest = Request & {
  requestId: string;
  user?: AuthenticatedUser;
  tenant?: TenantContext;
};

export const CurrentUser = createParamDecorator(
  (_: unknown, context: ExecutionContext): AuthenticatedUser => {
    const user = context.switchToHttp().getRequest<ApiRequest>().user;
    if (!user) throw new UnauthorizedException();
    return user;
  },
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
    private readonly auth: AuthService,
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
    const user = await this.auth.authenticateAccessToken(
      request.cookies?.[ACCESS_TOKEN_COOKIE],
    );
    if (!user) throw new UnauthorizedException();
    request.user = user;
    return true;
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
    const targets = [context.getHandler(), context.getClass()];
    const roles = this.reflector.getAllAndOverride<OrganizationRole[]>(
      TENANT_ROLES,
      targets,
    );
    const organizationPermission =
      this.reflector.getAllAndOverride<OrganizationPermission>(
        ORGANIZATION_PERMISSION,
        targets,
      );
    const platformPermission =
      this.reflector.getAllAndOverride<PlatformPermission>(
        PLATFORM_PERMISSION,
        targets,
      );
    const routeOrganizationId = request.params.organizationId;
    const needsTenant =
      roles !== undefined ||
      organizationPermission !== undefined ||
      routeOrganizationId !== undefined;
    if (!platformPermission && !needsTenant) return true;
    if (!request.user) throw new UnauthorizedException();
    if (
      platformPermission &&
      !hasPlatformPermission(request.user.platformRole, platformPermission)
    )
      throw new ForbiddenException();
    if (!needsTenant) return true;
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
      (roles?.length && !roles.includes(membership.role)) ||
      (organizationPermission &&
        !hasOrganizationPermission(membership.role, organizationPermission))
    ) {
      throw new ForbiddenException();
    }

    request.tenant = membership;
    return true;
  }
}
