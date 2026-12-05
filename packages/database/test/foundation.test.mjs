import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { test } from 'node:test';
import { URL } from 'node:url';
import { createPrismaClient } from '../dist/index.js';

async function rejectWrite(tx, operation, expected) {
  await tx.$executeRaw`SAVEPOINT reject_write`;
  try {
    await assert.rejects(async () => operation(), expected);
  } finally {
    await tx.$executeRaw`ROLLBACK TO SAVEPOINT reject_write`;
    await tx.$executeRaw`RELEASE SAVEPOINT reject_write`;
  }
}

test('the migration enforces tenant relationships, uniqueness, and stored-value constraints', async (t) => {
  assert.ok(
    env.QMS_TEST_DATABASE_URL,
    'Set QMS_TEST_DATABASE_URL to a local qms_test database',
  );
  const url = new URL(env.QMS_TEST_DATABASE_URL);
  assert.ok(['postgres:', 'postgresql:'].includes(url.protocol));
  assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname));
  assert.equal(url.pathname, '/qms_test');

  const prisma = createPrismaClient(url.href);
  t.after(() => prisma.$disconnect());
  const rollback = new Error('Rollback test data');

  await assert.rejects(
    prisma.$transaction(
      async (tx) => {
        const key = randomUUID();
        const staff = {
          firstName: 'Demo',
          lastName: 'Staff',
          email: `staff-${key}@example.test`,
          passwordHash: 'test-password-hash',
        };
        const user = await tx.user.create({ data: staff });
        assert.equal(Object.hasOwn(user, 'passwordHash'), false);
        assert.equal(user.platformRole, 'USER');
        await rejectWrite(tx, () => tx.user.create({ data: staff }), {
          code: 'P2002',
        });
        await rejectWrite(
          tx,
          () => tx.$executeRaw`INSERT INTO users (first_name, last_name, email, password_hash)
          VALUES ('Demo', 'Staff', ${staff.email.toUpperCase()}, 'test-password-hash')`,
          /users_email_normalized_check/,
        );

        const tenant = {
          name: 'Demo Organization',
          slug: `demo-${key}`,
          businessCategory: 'HEALTHCARE',
          email: 'tenant@example.test',
          phone: '0000000000',
        };
        const org = await tx.organization.create({ data: tenant });
        const otherOrg = await tx.organization.create({
          data: {
            ...tenant,
            slug: `${tenant.slug}-other`,
            businessCategory: 'BEAUTY_AND_WELLNESS',
          },
        });
        assert.equal(org.timezone, 'Asia/Kolkata');
        await rejectWrite(tx, () => tx.organization.create({ data: tenant }), {
          code: 'P2002',
        });

        const membership = {
          userId: user.id,
          organizationId: org.id,
          role: 'OWNER',
        };
        await tx.membership.create({ data: membership });
        await rejectWrite(
          tx,
          () => tx.membership.create({ data: membership }),
          { code: 'P2002' },
        );

        const branchData = {
          name: 'Demo Branch',
          slug: 'main',
          city: 'Pune',
          state: 'Maharashtra',
          postalCode: '000000',
          addressLine1: 'Example Street',
          organizationId: org.id,
        };
        const branch = await tx.branch.create({ data: branchData });
        const otherBranch = await tx.branch.create({
          data: { ...branchData, organizationId: otherOrg.id },
        });
        assert.equal(branch.country, 'India');
        await rejectWrite(tx, () => tx.branch.create({ data: branchData }), {
          code: 'P2002',
        });

        const catalogEntry = {
          name: 'Demo Service',
          defaultDurationMinutes: 15,
          organizationId: org.id,
        };
        const service = await tx.service.create({ data: catalogEntry });
        const unavailable = await tx.service.create({
          data: { ...catalogEntry, name: 'Other Service' },
        });
        const otherService = await tx.service.create({
          data: { ...catalogEntry, organizationId: otherOrg.id },
        });
        await rejectWrite(
          tx,
          () => tx.$executeRaw`INSERT INTO services (organization_id, name, default_duration_minutes)
          VALUES (${org.id}::uuid, 'Invalid duration', 0)`,
          /services_positive_duration_check/,
        );

        const booking = {
          organizationId: org.id,
          branchId: branch.id,
          serviceId: service.id,
        };
        await tx.branchService.create({ data: booking });
        await rejectWrite(
          tx,
          () => tx.branchService.create({ data: booking }),
          { code: 'P2002' },
        );
        await rejectWrite(
          tx,
          () =>
            tx.branchService.create({
              data: { ...booking, branchId: otherBranch.id },
            }),
          { code: 'P2003' },
        );
        await rejectWrite(
          tx,
          () =>
            tx.branchService.create({
              data: { ...booking, serviceId: otherService.id },
            }),
          { code: 'P2003' },
        );

        const profile = {
          firstName: 'Demo',
          lastName: 'Provider',
          displayName: 'Demo Provider',
        };
        await rejectWrite(
          tx,
          () =>
            tx.serviceProvider.create({
              data: {
                ...profile,
                organizationId: otherOrg.id,
                userId: user.id,
              },
            }),
          { code: 'P2003' },
        );
        const provider = await tx.serviceProvider.create({
          data: { ...profile, organizationId: org.id, userId: user.id },
        });
        const otherProvider = await tx.serviceProvider.create({
          data: { ...profile, organizationId: otherOrg.id },
        });
        assert.equal(otherProvider.userId, null);
        await tx.membership.create({
          data: { ...membership, organizationId: otherOrg.id },
        });

        const assignment = { ...booking, providerId: provider.id };
        await tx.providerAssignment.create({ data: assignment });
        await rejectWrite(
          tx,
          () => tx.providerAssignment.create({ data: assignment }),
          { code: 'P2002' },
        );
        await rejectWrite(
          tx,
          () =>
            tx.providerAssignment.create({
              data: { ...assignment, providerId: otherProvider.id },
            }),
          { code: 'P2003' },
        );
        await rejectWrite(
          tx,
          () =>
            tx.providerAssignment.create({
              data: { ...assignment, serviceId: unavailable.id },
            }),
          { code: 'P2003' },
        );

        await tx.businessSettings.create({ data: { organizationId: org.id } });
        await rejectWrite(
          tx,
          () =>
            tx.businessSettings.create({ data: { organizationId: org.id } }),
          { code: 'P2002' },
        );
        const session = await tx.refreshSession.create({
          data: {
            userId: user.id,
            tokenHash: `test-token-hash-${key}`,
            expiresAt: new Date(Date.now() + 60_000),
          },
        });
        assert.equal(Object.hasOwn(session, 'tokenHash'), false);
        const audit = await tx.auditLog.create({
          data: {
            action: 'organization.created',
            entityType: 'Organization',
            entityId: org.id,
            actorUserId: user.id,
          },
        });
        assert.equal(audit.organizationId, null);
        throw rollback;
      },
      { timeout: 10_000 },
    ),
    (error) => error === rollback,
  );
});
