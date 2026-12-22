import { randomBytes, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { env } from 'node:process';
import { expect, test } from '@playwright/test';
import decodeQr from 'jsqr';

const api = 'http://127.0.0.1:4300/api/v1';
test.use({ actionTimeout: 15_000 });
const { Redis } = createRequire(
  new URL('../../apps/api/package.json', import.meta.url),
)('ioredis');

// Public booking allows only a few bookings per device and phone, and these
// flows book many times from one test IP, so each phase starts with fresh limits.
async function resetBookingLimits() {
  const redis = new Redis(env.QMS_E2E_REDIS_URL);
  try {
    const keys = await redis.keys('qms:auth:public-booking*');
    if (keys.length) await redis.del(...keys);
  } finally {
    redis.disconnect();
  }
}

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

test('clinic publishes a QR booking and follows it on the tracker and reception TV', async ({
  page,
  browser,
  baseURL,
}, testInfo) => {
  const suffix = randomBytes(4).toString('hex');
  const serviceName = `QR consultation ${suffix}`;
  const queueName = `Public queue ${suffix}`;
  await signIn(page, 'clinic.owner@qms-demo.test');
  const organizationId = new URL(page.url()).pathname.split('/')[2];
  const dashboard = `/dashboard/${organizationId}`;
  const { branch, service } = await addOffering(
    page,
    organizationId,
    serviceName,
  );
  const headers = { Origin: new URL(page.url()).origin };
  const created = await page.request.post(
    `${api}/organizations/${organizationId}/queues`,
    {
      headers,
      data: {
        branchId: branch.id,
        serviceId: service.id,
        name: queueName,
        tokenPrefix: 'QR',
        requiresCheckIn: true,
      },
    },
  );
  await expect(created).toBeOK();
  const { id: queueId } = await created.json();

  await page.goto(`${dashboard}/queue-settings?queue=${queueId}`);
  const card = page.getByRole('region', { name: queueName, exact: true });
  await card.getByRole('button', { name: 'Edit queue' }).click();
  const settings = page.getByRole('dialog');
  await expect(
    settings.getByRole('switch', { name: 'Allow public booking' }),
  ).not.toBeChecked();
  await settings.getByRole('switch', { name: 'Allow public booking' }).check();
  await settings.getByRole('button', { name: 'Save queue' }).click();
  await card.getByRole('button', { name: 'Booking link & QR' }).click();
  const bookingLink = await settings
    .getByRole('textbox', { name: 'Booking link' })
    .inputValue();
  const qr = await settings
    .getByRole('img', { name: 'Booking QR code' })
    .evaluate((canvas) => ({
      width: canvas.width,
      height: canvas.height,
      pixels: Array.from(
        canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
          .data,
      ),
    }));
  const scanned = decodeQr(
    Uint8ClampedArray.from(qr.pixels),
    qr.width,
    qr.height,
  )?.data;
  const qrLink = new URL(bookingLink);
  qrLink.searchParams.set('via', 'qr');
  expect(scanned).toBe(qrLink.href);
  const downloaded = page.waitForEvent('download');
  await settings.getByRole('button', { name: 'Download QR' }).click();
  expect((await downloaded).suggestedFilename()).toMatch(/booking-qr\.png$/);
  await settings.getByRole('button', { name: 'Close dialog' }).click();

  const deskContext = await browser.newContext({ baseURL });
  const customerContext = await browser.newContext({
    baseURL,
    viewport: { width: 390, height: 844 },
    isMobile: true,
    hasTouch: true,
  });
  const tvContext = await browser.newContext({
    baseURL,
    viewport: { width: 1440, height: 810 },
  });
  try {
    const desk = await deskContext.newPage();
    await signIn(desk, 'reception@qms-demo.test', 'City Care Clinic');
    const displayApi = `${api}/organizations/${organizationId}/queues/${queueId}/display`;
    expect((await desk.request.post(displayApi, { headers })).status()).toBe(
      403,
    );
    const dental = await browser.newContext({ baseURL });
    try {
      const dentalOwner = await dental.newPage();
      await signIn(dentalOwner, 'dental.owner@qms-demo.test');
      const dentalId = new URL(dentalOwner.url()).pathname.split('/')[2];
      expect(
        (
          await dentalOwner.request.post(
            `${api}/organizations/${dentalId}/queues/${queueId}/display`,
            { headers },
          )
        ).status(),
      ).toBe(404);
    } finally {
      await dental.close();
    }
    await desk.goto(`${dashboard}/queue?queue=${queueId}`);
    await desk.getByRole('button', { name: 'Open queue', exact: true }).click();

    await page.goto(`${dashboard}/displays`);
    await page
      .getByRole('combobox', { name: 'Show on the screen', exact: true })
      .selectOption(`queues/${queueId}`);
    await page.getByRole('button', { name: 'Create display link' }).click();
    const displayLink = await page
      .getByLabel('Private display link')
      .inputValue();
    const tv = await tvContext.newPage();
    await tv.goto(displayLink);
    await expect(
      tv.getByRole('heading', { name: 'City Care Clinic' }),
    ).toBeVisible();

    const customer = await customerContext.newPage();
    await customer.goto(scanned);
    await expect(
      customer.getByRole('button', { name: 'Join queue' }),
    ).not.toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(
      customer.getByText(serviceName, { exact: true }),
    ).toBeVisible();
    await expect
      .poll(() => customer.evaluate(() => document.documentElement.scrollWidth))
      .toBeLessThanOrEqual(390);
    await customer.screenshot({
      path: testInfo.outputPath('public-booking-mobile.png'),
      fullPage: true,
    });
    const keys = [];
    const intercept = '**/public/organizations/*/bookings';
    const loseResponse = async (route) => {
      if (route.request().method() !== 'POST') return route.continue();
      keys.push(route.request().headers()['idempotency-key']);
      if (keys.length > 1) return route.continue();
      await expect(await route.fetch()).toBeOK();
      await route.abort();
    };
    await customer.route(intercept, loseResponse);
    await customer.getByLabel('Patient name').fill('QR Patient');
    await customer.getByRole('button', { name: 'Join queue' }).click();
    await customer.getByRole('button', { name: 'Retry booking' }).click();
    await expect(
      customer.getByRole('heading', { name: 'Token confirmed' }),
    ).toBeVisible();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);
    await customer.unroute(intercept, loseResponse);
    await customer.getByRole('link', { name: 'Track my token' }).click();
    await expect(
      customer.getByText('Check in at reception when you arrive.'),
    ).toBeVisible();
    await customer.reload();
    await expect(
      customer.getByText('Check in at reception when you arrive.'),
    ).toBeVisible();

    const booked = desk.getByRole('row', { name: /QR Patient/ });
    await expect(booked).toHaveCount(1);
    await expect(booked.getByText('Online booking · QR')).toBeVisible();
    await booked.getByRole('button', { name: 'View QR1-001' }).click();
    const token = desk.getByRole('dialog');
    await token.getByRole('button', { name: 'Check in', exact: true }).click();
    await expect(customer.getByText('You’re next')).toBeVisible();
    await token.getByRole('button', { name: 'Close dialog' }).click();

    await tvContext.setOffline(true);
    await expect(tv.getByText(/Connection interrupted/)).toBeVisible();
    await desk.getByRole('button', { name: 'Call next', exact: true }).click();
    await expect(customer.getByText('Called', { exact: true })).toBeVisible();
    await tvContext.setOffline(false);
    await expect(tv.getByText('Now calling')).toBeVisible();
    await expect(tv.getByText('QR1-001', { exact: true })).toBeVisible();
    await expect(tv.getByText('QR Patient')).toHaveCount(0);
    const displayKey = new URLSearchParams(
      new URL(displayLink).hash.slice(1),
    ).get('key');
    const displayResponse = await tv.request.get(`${api}/public/display`, {
      headers: { Authorization: `Bearer ${displayKey}` },
    });
    await expect(displayResponse).toBeOK();
    expect(await displayResponse.text()).not.toMatch(
      /QR Patient|customerName|customerPhone|trackingCredential/,
    );
    await tv.screenshot({ path: testInfo.outputPath('reception-display.png') });
    await desk
      .getByRole('button', { name: 'Start service', exact: true })
      .click();
    await desk.getByRole('button', { name: 'Complete', exact: true }).click();
    await expect(
      customer.getByText('Completed', { exact: true }),
    ).toBeVisible();

    await customer.goto(bookingLink);
    await customer.getByLabel('Patient name').fill('Cancellation guest');
    await customer.getByRole('button', { name: 'Join queue' }).click();
    await customer.getByRole('link', { name: 'Track my token' }).click();
    await customer.getByRole('button', { name: 'Cancel token' }).click();
    await customer
      .getByRole('dialog')
      .getByRole('button', { name: 'Cancel token' })
      .click();
    await expect(
      customer.getByText('Cancelled', { exact: true }),
    ).toBeVisible();
    await expect(
      desk.getByRole('row', { name: /Cancellation guest/ }),
    ).toHaveCount(0);

    await page.getByRole('button', { name: 'Replace display link' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Replace link' })
      .click();
    const replacement = await page
      .getByLabel('Private display link')
      .inputValue();
    expect(replacement).not.toBe(displayLink);
    await expect(
      tv.getByText(/This display link is unavailable/),
    ).toBeVisible();
    await tv.goto(replacement);
    await expect(
      tv.getByRole('heading', { name: 'City Care Clinic' }),
    ).toBeVisible();
    await page.getByRole('button', { name: 'Revoke display link' }).click();
    await page
      .getByRole('dialog')
      .getByRole('button', { name: 'Revoke link' })
      .click();
    await expect(
      tv.getByText(/This display link is unavailable/),
    ).toBeVisible();
  } finally {
    await Promise.all([
      deskContext.close(),
      customerContext.close(),
      tvContext.close(),
    ]);
  }
});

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
    name: 'Smile Care Dental Clinic',
    slug: 'demo-smile-care-dental',
    owner: 'dental.owner@qms-demo.test',
    service: 'Treatment',
    customer: 'Patient',
    provider: 'Dentist',
    prefix: 'SC',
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
    await expect(unpublished).toBeOK();
    expect(
      (await unpublished.json()).offerings.map(({ id }) => id),
    ).not.toContain(queue.id);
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
    await resetBookingLimits();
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
      ahead: 0,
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
        data: {
          ...data,
          customerName: 'Final online guest',
          customerPhone: '+919876543211',
        },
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
    await resetBookingLimits();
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
    await resetBookingLimits();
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
    // The booking test already holds fixture.prefix at Main Branch.
    const prefix = `${fixture.prefix}W`;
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
    await dialog.getByLabel('Token prefix').fill(prefix);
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
      const number = `${prefix}1-001`;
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
