import { randomBytes } from 'node:crypto';
import { env } from 'node:process';
import { expect, test } from '@playwright/test';

const api = 'http://127.0.0.1:4300/api/v1';
const day = (offset) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

test('the dashboard follows what the clinic bought and paid', async ({
  page,
  browser,
  baseURL,
}) => {
  const key = randomBytes(4).toString('hex');
  const password = randomBytes(24).toString('base64url');
  const client = (context) => async (method, path, data) => {
    const response = await context.request.fetch(`${api}/${path}`, {
      method,
      data,
      headers: { Origin: baseURL },
    });
    expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true);
    return response.status() === 204 ? undefined : response.json();
  };
  const admin = client(page.context());
  await admin('POST', 'auth/login', {
    email: env.SEED_ADMIN_EMAIL.trim(),
    password: env.SEED_ADMIN_PASSWORD,
  });
  const { organization, branch, owner, ownerSetup } = await admin(
    'POST',
    'admin/organizations',
    {
      name: `Plan Clinic ${key}`,
      slug: `plan-${key}`,
      businessCategory: 'HEALTHCARE',
      email: `plan-${key}@qms-demo.test`,
      phone: '5550100100',
      owner: {
        email: `plan-owner-${key}@qms-demo.test`,
        firstName: 'Mina',
        lastName: 'Reed',
      },
      branch: {
        name: 'Main Branch',
        slug: 'main',
        addressLine1: '100 Example Lane',
        city: 'Sample City',
        state: 'Maharashtra',
        postalCode: '400001',
      },
      subscription: {
        features: [],
        basePricePaise: 50_000,
        extraBranchPricePaise: 20_000,
      },
    },
  );
  const tenant = `organizations/${organization.id}`;
  const plan = `admin/${tenant}/subscription`;
  const tokens = { feature: 'TOKENS', pricePaise: 99_900 };
  const setPlan = async (terms) => {
    const { updatedAt } = await admin('GET', plan);
    await admin('PUT', plan, { ...terms, updatedAt });
  };

  const contexts = [];
  const join = async (email) => {
    const context = await browser.newContext({ baseURL });
    contexts.push(context);
    const send = client(context);
    return {
      send,
      signIn: async () => {
        await send('POST', 'auth/login', { email, password });
        const screen = await context.newPage();
        await screen.goto(`/dashboard/${organization.id}`);
        return screen;
      },
    };
  };
  try {
    const { send: ownerSend, signIn: signInOwner } = await join(owner.email);
    await ownerSend('POST', 'auth/owner-setup', {
      code: ownerSetup.code,
      password,
    });
    const screen = await signInOwner();
    const menu = (target, name) =>
      target
        .getByRole('navigation', { name: 'Organization navigation' })
        .getByRole('link', { name, exact: true });

    // Base only: a setup summary and no queue screens anywhere.
    await expect(menu(screen, 'Branches')).toBeVisible();
    for (const name of [
      'Live Queue',
      'Tokens',
      'Queue settings',
      'Display Screens',
      'Analytics',
      'Notifications',
    ])
      await expect(menu(screen, name)).toHaveCount(0);
    const main = screen.getByRole('main');
    await expect(
      main.getByRole('link', { name: 'Services 0', exact: true }),
    ).toBeVisible();
    await expect(
      main.getByRole('link', { name: 'Open rate card' }),
    ).toHaveAttribute('href', `/c/${organization.slug}/rates`);
    const service = await ownerSend('POST', `${tenant}/services`, {
      name: 'Consultation',
      defaultDurationMinutes: 15,
    });
    await ownerSend(
      'PUT',
      `${tenant}/branches/${branch.id}/services/${service.id}`,
      { status: 'ACTIVE' },
    );
    await screen.reload();
    await expect(
      main.getByRole('link', { name: 'Services without a fee 1' }),
    ).toBeVisible();

    await screen.goto(`/dashboard/${organization.id}/queue`);
    await expect(
      main.getByRole('heading', { name: 'This feature is not in your plan' }),
    ).toBeVisible();

    await screen.goto(`/dashboard/${organization.id}/settings?tab=plan`);
    await expect(main.getByText('Base only', { exact: true })).toBeVisible();
    await expect(main.getByText('No end date', { exact: true })).toBeVisible();
    const tabs = screen.getByRole('navigation', { name: 'Settings sections' });
    await expect(tabs.getByRole('link', { name: 'Plan' })).toBeVisible();
    for (const name of ['Booking', 'Notifications', 'QR code'])
      await expect(tabs.getByRole('link', { name })).toHaveCount(0);

    await menu(screen, 'Branches').click();
    await screen
      .getByRole('button', { name: 'Add branch', exact: true })
      .click();
    await expect(
      screen
        .getByRole('dialog')
        .getByText('This branch adds ₹200 to your monthly total.'),
    ).toBeVisible();

    // Tokens on, with a payment due soon: the owner is reminded, reception isn't.
    await setPlan({ features: [tokens], activeUntil: day(3) });
    const invitation = await ownerSend('POST', `${tenant}/staff-invitations`, {
      email: `plan-desk-${key}@qms-demo.test`,
      role: 'RECEPTIONIST',
    });
    const { send: deskSend, signIn: signInDesk } = await join(invitation.email);
    await deskSend('POST', 'auth/staff-invitation/setup', {
      code: invitation.code,
      firstName: 'Asha',
      lastName: 'Rao',
      password,
    });
    const desk = await signInDesk();
    await expect(menu(desk, 'Live Queue')).toBeVisible();
    await screen.goto(`/dashboard/${organization.id}`);
    await expect(menu(screen, 'Live Queue')).toBeVisible();
    await expect(main.getByText('Your plan runs until')).toBeVisible();
    await expect(desk.getByText('Your plan runs until')).toHaveCount(0);

    await setPlan({ features: [tokens], activeUntil: day(-3) });
    await Promise.all([screen.reload(), desk.reload()]);
    await expect(main.getByText('Payment is due')).toBeVisible();
    await expect(menu(desk, 'Live Queue')).toBeVisible();
    await expect(desk.getByText('Payment is due')).toHaveCount(0);

    await setPlan({ features: [tokens], activeUntil: day(-20) });
    await Promise.all([screen.reload(), desk.reload()]);
    for (const target of [screen, desk]) {
      await expect(target.getByText('Your plan is paused')).toBeVisible();
      await expect(menu(target, 'Live Queue')).toBeVisible();
    }

    await admin('POST', `admin/${tenant}/payments`, {
      amountPaise: 149_900,
      paidOn: day(0),
      method: 'UPI',
      coversFrom: day(-19),
      coversUntil: day(40),
    });
    await Promise.all([screen.reload(), desk.reload()]);
    for (const target of [screen, desk]) {
      await expect(menu(target, 'Live Queue')).toBeVisible();
      await expect(target.getByText('Your plan')).toHaveCount(0);
    }

    // Turning Tokens off keeps the queue screens until the open session ends.
    const provider = await ownerSend('POST', `${tenant}/providers`, {
      firstName: 'Mira',
      lastName: 'Shah',
      displayName: 'Mira Shah',
    });
    await ownerSend(
      'PUT',
      `${tenant}/providers/${provider.id}/assignments/${branch.id}/${service.id}`,
      { status: 'ACTIVE' },
    );
    const queue = await ownerSend('POST', `${tenant}/queues`, {
      branchId: branch.id,
      serviceId: service.id,
      name: 'Consultation queue',
      tokenPrefix: 'P',
    });
    const session = await ownerSend(
      'POST',
      `${tenant}/queues/${queue.id}/sessions`,
      {},
    );
    await setPlan({ features: [], activeUntil: null });
    await desk.reload();
    await menu(desk, 'Live Queue').click();
    await expect(
      desk.getByRole('heading', { name: 'Live Queue' }),
    ).toBeVisible();
    await ownerSend('POST', `${tenant}/queue-sessions/${session.id}/actions`, {
      action: 'CLOSE',
    });
    await expect(menu(desk, 'Live Queue')).toHaveCount(0);
    await expect(
      desk.getByText('Ask your owner or administrator if you need it.'),
    ).toBeVisible();
  } finally {
    await Promise.all(contexts.map((context) => context.close()));
  }
});
