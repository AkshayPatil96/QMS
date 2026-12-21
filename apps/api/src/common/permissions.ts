import type { OrganizationRole, PlatformRole } from '@qms/database';

export type PlatformPermission =
  'platform:organizations:manage' | 'platform:notifications:test';
export type OrganizationPermission =
  | 'organization:read'
  | 'organization:manage'
  | 'memberships:manage'
  | 'owners:manage'
  | 'queues:operate'
  | 'queues:configure'
  | 'provider:assignments:read-own'
  | 'queues:serve-own';

const platform: Record<PlatformRole, readonly PlatformPermission[]> = {
  SUPER_ADMIN: ['platform:organizations:manage', 'platform:notifications:test'],
  USER: [],
};

const organization: Record<
  OrganizationRole,
  readonly OrganizationPermission[]
> = {
  OWNER: [
    'organization:read',
    'organization:manage',
    'memberships:manage',
    'owners:manage',
    'queues:operate',
    'queues:configure',
    'provider:assignments:read-own',
    'queues:serve-own',
  ],
  ADMIN: [
    'organization:read',
    'organization:manage',
    'memberships:manage',
    'queues:operate',
    'queues:configure',
    'provider:assignments:read-own',
    'queues:serve-own',
  ],
  RECEPTIONIST: ['organization:read', 'queues:operate'],
  SERVICE_PROVIDER: [
    'organization:read',
    'provider:assignments:read-own',
    'queues:serve-own',
  ],
};

export function hasPlatformPermission(
  role: PlatformRole,
  permission: PlatformPermission,
): boolean {
  return platform[role].includes(permission);
}

export function hasOrganizationPermission(
  role: OrganizationRole,
  permission: OrganizationPermission,
): boolean {
  return organization[role].includes(permission);
}
