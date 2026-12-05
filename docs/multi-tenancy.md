# Multi-tenancy

QMS uses a shared PostgreSQL database and schema. Tenant-owned rows carry `organizationId`, and composite foreign keys keep related rows in the same organization.

## Request authorization

1. The JWT guard verifies the access-token cookie and takes the user UUID from the signed `sub` claim.
2. The tenant guard takes the organization UUID from the `:organizationId` route parameter. The body, query string, headers, and token claims provide no tenant authority.
3. The guard loads the user's membership for that organization with Prisma, checking that the account, membership, and organization are all active. `@RequireTenant('OWNER', 'ADMIN')` adds a role check using the membership's current role.
4. `@CurrentTenant()` gives controllers the verified organization ID and role. The context belongs to the current request. A platform administrator needs an active membership for ordinary tenant routes.

The API returns `401` for a missing or invalid access token, `400` for a malformed organization UUID after authentication, and `403` for failed tenant authorization. A valid UUID for an unknown organization gets the same denial as an organization the caller cannot access.

## Tenant data access

Use `/api/v1/organizations/:organizationId` as the route prefix for tenant-owned branches, services, providers, and members. Pass the verified tenant context from the controller to the service. Use `tenant.organizationId` on every read and write, including record lookups, counts, and relationship changes. For example, branch lookups by ID can use the existing composite unique key.

```ts
await prisma.branch.findUnique({
  where: {
    organizationId_id: { organizationId: tenant.organizationId, id: branchId },
  },
});
```

Treat a resource outside the verified organization the same as an absent resource. Set `organizationId` on creates from the verified context, and validate related IDs within that scope before writing.

PostgreSQL row-level security could add defense in depth later. A future rollout would need to set tenant context within each database transaction and verify that it stays isolated across pooled connections. The current application enforces access through the tenant guard, explicitly scoped queries, and database relationship constraints.
