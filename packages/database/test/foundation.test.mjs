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

        const queueData = { ...booking, name: 'Walk-ins', tokenPrefix: 'A' };
        const queue = await tx.queue.create({ data: queueData });
        await rejectWrite(tx, () => tx.queue.create({ data: queueData }), {
          code: 'P2002',
        });
        await rejectWrite(
          tx,
          () =>
            tx.queue.create({
              data: { ...queueData, organizationId: otherOrg.id },
            }),
          { code: 'P2003' },
        );
        const sessionData = {
          ...booking,
          queueId: queue.id,
          serviceDate: new Date('2026-12-07'),
          ordinal: 1,
          timezone: branch.timezone,
          tokenPrefix: queue.tokenPrefix,
          requiresCheckIn: false,
        };
        const queueSession = await tx.queueSession.create({
          data: sessionData,
        });
        await rejectWrite(
          tx,
          () =>
            tx.queueSession.create({
              data: { ...sessionData, ordinal: 2, status: 'PAUSED' },
            }),
          { code: 'P2002' },
        );
        const ticket = {
          ...booking,
          sessionId: queueSession.id,
          customerName: 'Example Customer',
          number: 1,
          displayLabel: 'A1-001',
          issuanceKey: randomUUID(),
          issuanceFingerprint: 'test-fingerprint',
        };
        const token = await tx.token.create({ data: ticket });
        await rejectWrite(
          tx,
          () => tx.token.create({ data: { ...ticket, number: 2 } }),
          { code: 'P2002' },
        );
        await rejectWrite(
          tx,
          () =>
            tx.token.create({ data: { ...ticket, issuanceKey: randomUUID() } }),
          { code: 'P2002' },
        );
        await rejectWrite(
          tx,
          () =>
            tx.token.update({
              where: { id: token.id },
              data: { providerId: otherProvider.id },
            }),
          { code: 'P2003' },
        );
        await tx.token.update({
          where: { id: token.id },
          data: { status: 'CALLED', providerId: provider.id },
        });
        const anotherOffering = { ...booking, serviceId: unavailable.id };
        await tx.branchService.create({ data: anotherOffering });
        await tx.providerAssignment.create({
          data: { ...anotherOffering, providerId: provider.id },
        });
        const anotherQueue = await tx.queue.create({
          data: { ...queueData, ...anotherOffering },
        });
        const anotherSession = await tx.queueSession.create({
          data: {
            ...sessionData,
            ...anotherOffering,
            queueId: anotherQueue.id,
          },
        });
        await rejectWrite(
          tx,
          () =>
            tx.token.create({
              data: {
                ...ticket,
                ...anotherOffering,
                sessionId: anotherSession.id,
                status: 'IN_SERVICE',
                providerId: provider.id,
              },
            }),
          { code: 'P2002' },
        );
        await rejectWrite(
          tx,
          () =>
            tx.token.create({
              data: {
                ...ticket,
                serviceId: unavailable.id,
                number: 2,
                issuanceKey: randomUUID(),
              },
            }),
          { code: 'P2003' },
        );
        const event = {
          organizationId: org.id,
          tokenId: token.id,
          actorUserId: user.id,
          action: 'ISSUED',
          nextStatus: 'WAITING',
          revision: 1,
        };
        const staffEvent = await tx.tokenEvent.create({ data: event });
        assert.equal(staffEvent.actorType, 'STAFF');
        await rejectWrite(
          tx,
          () =>
            tx.$executeRaw`UPDATE token_events SET actor_user_id = NULL WHERE id = ${staffEvent.id}::uuid`,
          /token_events_actor_check/,
        );
        await rejectWrite(
          tx,
          () =>
            tx.$executeRaw`UPDATE token_events SET actor_type = 'CUSTOMER' WHERE id = ${staffEvent.id}::uuid`,
          /token_events_actor_check/,
        );
        const publicTicket = {
          ...ticket,
          source: 'ONLINE_BOOKING',
          number: 2,
          displayLabel: 'A1-002',
          trackingKeyHash: `test-tracking-hash-${key}`,
          trackingKeyVersion: 1,
          trackingExpiresAt: new Date(Date.now() + 48 * 60 * 60 * 1000),
        };
        const onlineToken = await tx.token.create({ data: publicTicket });
        const customerEvent = await tx.tokenEvent.create({
          data: {
            ...event,
            tokenId: onlineToken.id,
            actorType: 'CUSTOMER',
            actorUserId: null,
          },
        });
        assert.equal(customerEvent.actorUserId, null);
        await rejectWrite(
          tx,
          () =>
            tx.token.create({
              data: { ...publicTicket, number: 3, issuanceKey: randomUUID() },
            }),
          { code: 'P2002' },
        );
        const change = (id, data) =>
          tx.token.update({ where: { id }, data: { ...data } });
        const agreed = {
          whatsappAgreedAt: new Date(),
          whatsappPhone: '+919876543210',
        };
        const tracked = {
          trackingKeyHash: `test-walk-in-hash-${key}`,
          trackingKeyVersion: 1,
          trackingExpiresAt: publicTicket.trackingExpiresAt,
        };
        for (const [id, data] of [
          [onlineToken.id, { trackingKeyHash: null }],
          [token.id, { ...tracked, trackingExpiresAt: null }],
          [token.id, { ...tracked, trackingKeyVersion: 0 }],
          [token.id, { entryChannel: 'QR' }],
          // The messages link to the tracking page.
          [token.id, agreed],
          [onlineToken.id, { ...agreed, whatsappPhone: null }],
          [onlineToken.id, { ...agreed, whatsappPhone: '9876543210' }],
        ])
          await rejectWrite(tx, () => change(id, data), /_check/);
        await change(token.id, { ...tracked, ...agreed });
        const message = (data) =>
          tx.whatsappMessage.create({
            data: {
              organizationId: org.id,
              tokenId: token.id,
              kind: 'NEAR',
              ...data,
            },
          });
        assert.equal((await message()).status, 'PENDING');
        await rejectWrite(tx, () => message(), { code: 'P2002' });
        await rejectWrite(tx, () => message({ organizationId: otherOrg.id }), {
          code: 'P2003',
        });
        await rejectWrite(
          tx,
          () =>
            tx.tokenEvent.create({
              data: { ...event, organizationId: otherOrg.id },
            }),
          {
            code: 'P2003',
          },
        );

        await tx.businessSettings.create({ data: { organizationId: org.id } });
        await rejectWrite(
          tx,
          () =>
            tx.businessSettings.create({ data: { organizationId: org.id } }),
          { code: 'P2002' },
        );
        for (const data of [
          { whatsappNearCount: 0 },
          { whatsappNearCount: 11 },
          { whatsappLanguage: 'fr' },
        ])
          await rejectWrite(
            tx,
            () =>
              tx.businessSettings.update({
                where: { organizationId: org.id },
                data,
              }),
            /_check/,
          );

        const subscription = (data) =>
          tx.subscription.create({ data: { organizationId: org.id, ...data } });
        for (const data of [
          { basePricePaise: -1 },
          { includedBranches: 0 },
          { extraBranchPricePaise: -1 },
          { graceDays: -1 },
          { graceDays: 91 },
        ])
          await rejectWrite(tx, () => subscription(data), /_check/);
        const feature = (data) =>
          tx.subscriptionFeature.create({
            data: { organizationId: org.id, ...data },
          });
        // A feature needs a subscription.
        await rejectWrite(tx, () => feature({ feature: 'TOKENS' }), {
          code: 'P2003',
        });
        assert.equal((await subscription()).graceDays, 7);
        await rejectWrite(tx, () => subscription(), { code: 'P2002' });
        await feature({ feature: 'TOKENS' });
        await rejectWrite(tx, () => feature({ feature: 'TOKENS' }), {
          code: 'P2002',
        });
        for (const data of [
          { feature: 'APPOINTMENTS', pricePaise: -1 },
          { feature: 'APPOINTMENTS', websiteTier: 'HOME' },
          { feature: 'WEBSITE' },
          { feature: 'TOKENS', messageLimit: 100 },
          { feature: 'WHATSAPP' },
          { feature: 'WHATSAPP', messageLimit: 0 },
        ])
          await rejectWrite(tx, () => feature(data), /_check/);
        await feature({ feature: 'WEBSITE', websiteTier: 'HOME' });

        const payment = (data) =>
          tx.subscriptionPayment.create({
            data: {
              organizationId: org.id,
              amountPaise: 99900,
              paidOn: new Date('2027-01-01'),
              method: 'UPI',
              coversFrom: new Date('2027-01-01'),
              coversUntil: new Date('2027-01-31'),
              recordedByUserId: user.id,
              ...data,
            },
          });
        for (const data of [
          { amountPaise: 0 },
          { coversUntil: new Date('2026-12-31') },
          { coversUntil: null },
          { coversFrom: null },
          { voidedAt: new Date() },
        ])
          await rejectWrite(tx, () => payment(data), /_check/);
        await payment();
        await payment({ coversFrom: null, coversUntil: null });

        const request = (data) =>
          tx.websiteRequest.create({
            data: {
              organizationId: org.id,
              links: ['https://example.test/'],
              wishes: '',
              phone: '0000000000',
              createdByUserId: user.id,
              ...data,
            },
          });
        for (const data of [
          { links: Array(6).fill('https://example.test/') },
          { pricePaise: 0, agreedAt: new Date() },
          { pricePaise: 100 },
          { agreedAt: new Date() },
        ])
          await rejectWrite(tx, () => request(data), /_check/);
        // Any number of closed requests, but only one open.
        await request({ closedAt: new Date() });
        await request({ closedAt: new Date() });
        await request();
        await rejectWrite(tx, () => request(), { code: 'P2002' });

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
