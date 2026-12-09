import { randomBytes, randomUUID } from 'node:crypto';
import { env } from 'node:process';
import { expect, test } from '@playwright/test';

const api = 'http://127.0.0.1:4300/api/v1';
test.use({ actionTimeout: 15_000 });

async function signIn(page, email, organization) {
  await page.goto('/login');
  await page.getByLabel('Email address', { exact: true }).fill(email);
  await page
    .getByLabel('Password', { exact: true })
    .fill(env.SEED_DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  if (organization) {
    await page.getByRole('link', { name: new RegExp(organization) }).click();
  }
  await expect(
    page.getByRole('navigation', { name: 'Organization navigation' }),
  ).toBeVisible();
}

async function addOffering(page, organizationId, name) {
  const root = `${api}/organizations/${organizationId}`;
  const headers = { Origin: new URL(page.url()).origin };
  const [branches, providers] = await Promise.all([
    page.request.get(`${root}/branches`),
    page.request.get(`${root}/providers`),
  ]);
  await expect(branches).toBeOK();
  await expect(providers).toBeOK();
  const branch = (await branches.json()).items.find(
    (item) => item.name === 'Main Branch',
  );
  const provider = (await providers.json()).items[0];
  const serviceResponse = await page.request.post(`${root}/services`, {
    headers,
    data: { name, defaultDurationMinutes: 15 },
  });
  await expect(serviceResponse).toBeOK();
  const service = await serviceResponse.json();
  await expect(
    await page.request.put(
      `${root}/branches/${branch.id}/services/${service.id}`,
      { headers, data: { status: 'ACTIVE' } },
    ),
  ).toBeOK();
  await expect(
    await page.request.put(
      `${root}/providers/${provider.id}/assignments/${branch.id}/${service.id}`,
      { headers, data: { status: 'ACTIVE' } },
    ),
  ).toBeOK();
  return { branch, service };
}

for (const fixture of [
  {
    name: 'City Care Clinic',
    slug: 'demo-city-care-clinic',
    owner: 'clinic.owner@qms-demo.test',
    service: 'Consultation',
    customer: 'Patient',
    provider: 'Doctor',
    prefix: 'CC',
    verifyRetry: true,
  },
  {
    name: 'Studio Line Salon',
    slug: 'demo-studio-line-salon',
    owner: 'salon.owner@qms-demo.test',
    service: 'Treatment',
    customer: 'Client',
    provider: 'Stylist',
    prefix: 'SL',
    verifyRetry: false,
  },
]) {
  test(`${fixture.name} books a public token and tracks service`, async ({
    page,
    request,
  }) => {
    const suffix = randomBytes(4).toString('hex');
    const serviceName = `${fixture.service} ${suffix}`;
    await signIn(page, fixture.owner);
    const [, , organizationId] = new URL(page.url()).pathname.split('/');
    const { branch, service } = await addOffering(
      page,
      organizationId,
      serviceName,
    );
    const root = `${api}/organizations/${organizationId}`;
    const headers = { Origin: new URL(page.url()).origin };
    const created = await page.request.post(`${root}/queues`, {
      headers,
      data: {
        branchId: branch.id,
        serviceId: service.id,
        name: `Online ${suffix}`,
        tokenPrefix: fixture.prefix,
        maxTokens: 2,
        requiresCheckIn: true,
      },
    });
    await expect(created).toBeOK();
    const queue = await created.json();
    expect(queue.allowPublicBooking).toBe(false);
    const listingUrl = `${api}/public/organizations/${fixture.slug}/booking`;
    const bookingsUrl = `${api}/public/organizations/${fixture.slug}/bookings`;
    const unpublished = await request.get(listingUrl);
    if (unpublished.status() !== 404) {
      await expect(unpublished).toBeOK();
      expect(
        (await unpublished.json()).offerings.map(({ id }) => id),
      ).not.toContain(queue.id);
    }
    await expect(
      await page.request.patch(`${root}/queues/${queue.id}`, {
        headers,
        data: { allowPublicBooking: true },
      }),
    ).toBeOK();
    const opened = await page.request.post(
      `${root}/queues/${queue.id}/sessions`,
      { headers },
    );
    await expect(opened).toBeOK();
    const session = await opened.json();
    const listing = await request.get(listingUrl);
    await expect(listing).toBeOK();
    const offering = (await listing.json()).offerings.find(
      ({ id }) => id === queue.id,
    );
    expect(offering.availability).toBe('OPEN');
    const providerId = offering.providers[0].id;
    const data = {
      queueId: queue.id,
      sessionId: session.id,
      customerName: 'Online guest',
      customerPhone: '+919876543210',
      providerId,
      entryChannel: 'QR',
    };
    const bookingHeaders = { 'Idempotency-Key': randomUUID() };
    const book = (payload = data) =>
      request.post(bookingsUrl, { headers: bookingHeaders, data: payload });
    const booked = await book();
    await expect(booked).toBeOK();
    const confirmation = await booked.json();
    expect(await (await book()).json()).toEqual(confirmation);
    expect(
      (await book({ ...data, customerName: 'Changed name' })).status(),
    ).toBe(409);
    const trackingUrl = `${api}/public/tracking`;
    const trackingHeaders = {
      Authorization: `Bearer ${confirmation.trackingCredential}`,
    };
    const tracking = () =>
      request.get(trackingUrl, { headers: trackingHeaders });
    expect((await request.get(trackingUrl)).status()).toBe(404);
    const waiting = await (await tracking()).json();
    expect(waiting).toMatchObject({
      status: 'WAITING',
      checkedIn: false,
      ahead: null,
    });
    expect(JSON.stringify(waiting)).not.toMatch(
      /Online guest|9876543210|trackingCredential|issuanceKey/,
    );

    const desk = `${root}/queue-sessions/${session.id}`;
    const [walkIn, online] = await Promise.all([
      page.request.post(`${desk}/tokens`, {
        headers: { ...headers, 'Idempotency-Key': randomUUID() },
        data: { customerName: 'Final walk-in' },
      }),
      request.post(bookingsUrl, {
        headers: { 'Idempotency-Key': randomUUID() },
        data: { ...data, customerName: 'Final online guest' },
      }),
    ]);
    expect([walkIn.status(), online.status()].sort()).toEqual([201, 409]);
    const tokens = (await (await page.request.get(`${desk}/tokens`)).json())
      .items;
    expect(tokens.map(({ number }) => number).sort()).toEqual([1, 2]);
    const token = tokens.find(
      ({ displayLabel }) => displayLabel === confirmation.displayLabel,
    );
    expect(token).toMatchObject({
      source: 'ONLINE_BOOKING',
      entryChannel: 'QR',
    });
    const action = (value) =>
      page.request.post(`${desk}/tokens/${token.id}/actions`, {
        headers,
        data: { action: value },
      });
    await expect(await action('CHECK_IN')).toBeOK();
    const checkedIn = await (await tracking()).json();
    expect(checkedIn).toMatchObject({ checkedIn: true, ahead: 0 });
    await expect(
      await page.request.post(`${desk}/call-next`, {
        headers,
        data: { providerId, revision: checkedIn.revision },
      }),
    ).toBeOK();
    expect((await (await tracking()).json()).status).toBe('CALLED');
    expect(
      (
        await request.post(`${trackingUrl}/cancel`, {
          headers: trackingHeaders,
        })
      ).status(),
    ).toBe(409);
    await expect(await action('START')).toBeOK();
    await expect(await action('COMPLETE')).toBeOK();
    expect((await (await tracking()).json()).status).toBe('COMPLETED');
    const remaining = tokens.find(({ number }) => number === 2);
    await expect(
      await page.request.post(`${desk}/tokens/${remaining.id}/actions`, {
        headers,
        data: { action: 'CANCEL', reason: 'OTHER' },
      }),
    ).toBeOK();
    await expect(
      await page.request.post(`${desk}/actions`, {
        headers,
        data: { action: 'CLOSE' },
      }),
    ).toBeOK();
    const nextSession = await page.request.post(
      `${root}/queues/${queue.id}/sessions`,
      { headers },
    );
    await expect(nextSession).toBeOK();
    expect(await (await book()).json()).toEqual(confirmation);
    expect(
      (
        await request.post(bookingsUrl, {
          headers: { 'Idempotency-Key': randomUUID() },
          data,
        })
      ).status(),
    ).toBe(409);
    const nextSessionId = (await nextSession.json()).id;
    const cancellable = await request.post(bookingsUrl, {
      headers: { 'Idempotency-Key': randomUUID() },
      data: { ...data, sessionId: nextSessionId },
    });
    await expect(cancellable).toBeOK();
    const { trackingCredential } = await cancellable.json();
    const cancelled = await request.post(`${trackingUrl}/cancel`, {
      headers: { Authorization: `Bearer ${trackingCredential}` },
    });
    await expect(cancelled).toBeOK();
    expect((await cancelled.json()).status).toBe('CANCELLED');
    const nextDesk = `${root}/queue-sessions/${nextSessionId}`;
    const [cancelledToken] = (
      await (await page.request.get(`${nextDesk}/tokens`)).json()
    ).items;
    const history = await page.request.get(
      `${nextDesk}/tokens/${cancelledToken.id}`,
    );
    await expect(history).toBeOK();
    expect((await history.json()).events).toEqual([
      expect.objectContaining({
        action: 'ISSUED',
        actorType: 'CUSTOMER',
        actorUserId: null,
      }),
      expect.objectContaining({
        action: 'CANCELLED',
        actorType: 'CUSTOMER',
        actorUserId: null,
      }),
    ]);
    await expect(
      await page.request.patch(`${root}/queues/${queue.id}`, {
        headers,
        data: { allowPublicBooking: false },
      }),
    ).toBeOK();
    expect(await (await book()).json()).toEqual(confirmation);
  });

  test(`${fixture.name} runs a walk-in queue and retains token history`, async ({
    page,
    browser,
    baseURL,
  }, testInfo) => {
    const key = randomBytes(3).toString('hex');
    const name = `Walk-ins ${key}`;
    const offering = `${fixture.service} ${key}`;
    await signIn(page, fixture.owner);
    const [, , organizationId] = new URL(page.url()).pathname.split('/');
    await addOffering(page, organizationId, offering);
    const navigation = page.getByRole('navigation', {
      name: 'Organization navigation',
    });
    await navigation
      .getByRole('link', { name: 'Queue settings', exact: true })
      .click();
    await page
      .getByRole('button', { name: 'Create queue', exact: true })
      .click();
    const dialog = page.getByRole('dialog');
    await dialog
      .getByRole('combobox', { name: 'Branch', exact: true })
      .selectOption({ label: 'Main Branch' });
    await dialog
      .getByRole('combobox', { name: fixture.service, exact: true })
      .selectOption({ label: offering });
    await dialog.getByLabel('Queue name').fill(name);
    await dialog.getByLabel('Token prefix').fill(fixture.prefix);
    await dialog.getByLabel('Maximum tokens per session').fill('1');
    await dialog
      .getByRole('button', { name: 'Create queue', exact: true })
      .click();
    await expect(dialog).toBeHidden();
    const card = page.getByRole('region', { name, exact: true });
    const deskPath = await card
      .getByRole('link', { name: 'Open Live Queue' })
      .getAttribute('href');
    await card.getByRole('button', { name: 'Edit queue' }).click();
    await expect(dialog.getByLabel('Maximum tokens per session')).toHaveValue(
      '1',
    );
    await dialog.getByRole('button', { name: 'Save queue' }).click();
    await expect(dialog).toBeHidden();

    const receptionist = await browser.newContext({ baseURL });
    try {
      const desk = await receptionist.newPage();
      await signIn(desk, 'reception@qms-demo.test', fixture.name);
      await expect(
        desk
          .getByRole('navigation', { name: 'Organization navigation' })
          .getByRole('link', { name: 'Queue settings', exact: true }),
      ).toHaveCount(0);
      await desk.goto(`/dashboard/${organizationId}/queue-settings`);
      await expect(
        desk.getByRole('heading', { name: 'Queue settings are restricted' }),
      ).toBeVisible();
      await desk.goto(deskPath);
      await desk
        .getByRole('button', { name: 'Open queue', exact: true })
        .click();
      await expect(
        desk.getByRole('heading', { name: 'Session 1', exact: true }),
      ).toBeVisible();
      await expect(desk.getByText('Sample data', { exact: true })).toHaveCount(
        0,
      );
      await page.goto(deskPath);
      await expect(
        page.getByRole('heading', { name: 'Session 1', exact: true }),
      ).toBeVisible();
      if (fixture.verifyRetry)
        await desk.setViewportSize({ width: 820, height: 940 });
      const issuanceKeys = [];
      if (fixture.verifyRetry) {
        await desk.route('**/queue-sessions/*/tokens', async (route) => {
          if (route.request().method() !== 'POST') return route.continue();
          issuanceKeys.push(route.request().headers()['idempotency-key']);
          if (issuanceKeys.length === 1) {
            const response = await route.fetch();
            await expect(response).toBeOK();
            return route.abort();
          }
          return route.continue();
        });
      }
      const walkIn = desk.getByRole('dialog');
      await desk
        .getByRole('button', { name: 'Add walk-in', exact: true })
        .click();
      await walkIn
        .getByLabel(`${fixture.customer} name`, { exact: true })
        .fill('Demo Guest');
      await walkIn
        .getByRole('combobox', { name: fixture.provider, exact: true })
        .selectOption('');
      await walkIn.getByRole('checkbox', { name: 'Check in now' }).uncheck();
      await walkIn.getByRole('button', { name: 'Generate token' }).click();
      if (fixture.verifyRetry) {
        await expect(
          walkIn.getByLabel(`${fixture.customer} name`, { exact: true }),
        ).toHaveValue('Demo Guest');
        await walkIn.getByRole('button', { name: 'Retry issuance' }).click();
      }
      const number = `${fixture.prefix}1-001`;
      await expect(walkIn.getByTestId('issued-token')).toHaveText(number);
      if (fixture.verifyRetry) {
        expect(issuanceKeys).toHaveLength(2);
        expect(issuanceKeys[0]).toMatch(/^[0-9a-f-]{36}$/);
        expect(issuanceKeys[1]).toBe(issuanceKeys[0]);
      }
      await walkIn.getByRole('button', { name: 'Done' }).click();
      const table = desk.getByRole('region', {
        name: 'Session tokens',
        exact: true,
      });
      const guest = table.getByRole('row', { name: /Demo Guest/ });
      await expect(guest).toHaveCount(1);
      await expect(
        page
          .getByRole('region', { name: 'Session tokens', exact: true })
          .getByRole('row', { name: /Demo Guest/ }),
      ).toBeVisible();
      await expect(
        desk.getByRole('button', { name: 'Add walk-in', exact: true }),
      ).toBeDisabled();
      await expect(desk.getByText('Session capacity reached')).toBeVisible();
      await guest.getByRole('button', { name: `View ${number}` }).click();
      await walkIn
        .getByRole('button', { name: 'Check in', exact: true })
        .click();
      await expect(
        walkIn
          .getByRole('region', { name: 'Token activity' })
          .getByText('Checked in', { exact: true }),
      ).toBeVisible();
      await walkIn.getByRole('button', { name: 'Close dialog' }).click();

      await desk.getByRole('button', { name: 'Pause queue' }).click();
      await expect(
        page.getByText('Queue paused', { exact: true }),
      ).toBeVisible();
      await expect(
        desk.getByRole('button', { name: 'Call next', exact: true }),
      ).toBeDisabled();
      await desk.getByRole('button', { name: 'Resume queue' }).click();
      await desk
        .getByRole('button', { name: 'Call next', exact: true })
        .click();
      if (fixture.verifyRetry) {
        await expect(
          desk.getByRole('button', { name: 'Start service' }),
        ).toBeVisible();
        await desk.evaluate(() => window.scrollTo(0, 0));
        await desk.screenshot({
          path: testInfo.outputPath('live-queue-tablet.png'),
        });
        await desk.setViewportSize({ width: 390, height: 844 });
        await expect
          .poll(() => desk.evaluate(() => document.documentElement.scrollWidth))
          .toBeLessThanOrEqual(390);
        await desk.screenshot({
          path: testInfo.outputPath('live-queue-mobile.png'),
          fullPage: true,
        });
        await desk
          .getByRole('button', { name: `${number} details`, exact: true })
          .click();
        await walkIn
          .getByRole('button', { name: 'Recall', exact: true })
          .click();
        await expect(
          walkIn.getByText('Recalled', { exact: true }),
        ).toBeVisible();
        await walkIn.getByRole('button', { name: 'Skip', exact: true }).click();
        await walkIn
          .getByRole('button', { name: 'Return to queue', exact: true })
          .click();
        await expect(
          walkIn.getByText('Returned to queue', { exact: true }),
        ).toBeVisible();
        await walkIn.getByRole('button', { name: 'Close dialog' }).click();
        await desk
          .getByRole('button', { name: 'Call next', exact: true })
          .click();
      }
      await desk.getByRole('button', { name: 'Start service' }).click();
      await desk.getByRole('button', { name: 'Complete', exact: true }).click();
      await desk
        .getByRole('button', { name: 'Close session', exact: true })
        .click();
      await walkIn
        .getByRole('button', { name: 'Close session', exact: true })
        .click();
      await expect(
        desk.getByRole('heading', { name: 'No open session' }),
      ).toBeVisible();
      await desk
        .getByRole('link', { name: 'Token history', exact: true })
        .click();
      await expect(
        desk.getByRole('heading', { name: 'Token history' }),
      ).toBeVisible();
      await desk.reload();
      await desk.getByRole('button', { name: `View ${number}` }).click();
      await expect(
        desk
          .getByRole('region', { name: 'Token activity' })
          .getByText('Completed', { exact: true }),
      ).toBeVisible();
    } finally {
      await receptionist.close();
    }
  });
}
