import { randomBytes } from 'node:crypto';
import { env } from 'node:process';
import { expect, test } from '@playwright/test';

async function fill(target, fields) {
  for (const [label, value] of Object.entries(fields)) {
    await target.getByLabel(label, { exact: true }).fill(value);
  }
}

async function signIn(page, email, password) {
  await page.goto('/login');
  await fill(page, { 'Email address': email, Password: password });
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

const branchFields = {
  'Address line 1': '100 Example Lane',
  City: 'Sample City',
  'State or region': 'Maharashtra',
  'Postal code': '400001',
};

test('platform onboarding through provider assignment', async ({
  page,
  browser,
  baseURL,
}) => {
  const key = randomBytes(4).toString('hex');
  const name = `Sample Service Desk ${key}`;
  const ownerEmail = `owner-${key}@qms-demo.test`;
  const ownerPassword = randomBytes(24).toString('base64url');
  await signIn(page, env.SEED_ADMIN_EMAIL.trim(), env.SEED_ADMIN_PASSWORD);
  await expect(
    page.getByRole('heading', { name: 'Platform overview' }),
  ).toBeVisible();
  await page.getByRole('link', { name: 'Create organization' }).click();
  await fill(page, {
    'Organization name': name,
    'Organization slug': `demo-${key}`,
    'Organization email': `desk-${key}@qms-demo.test`,
    'Organization phone': '5550100100',
    'Owner email': ownerEmail,
    'Owner first name': 'Mina',
    'Owner last name': 'Reed',
    'Branch name': 'Main Branch',
    'Branch slug': 'main',
    ...branchFields,
  });
  await page
    .getByLabel('Business category', { exact: true })
    .selectOption('OTHER');
  await page
    .getByRole('button', { name: 'Create organization', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: 'Organization created' }),
  ).toBeVisible();
  const invite = await page.getByLabel('Owner setup link').inputValue();

  const ownerContext = await browser.newContext({ baseURL });
  try {
    const owner = await ownerContext.newPage();
    await owner.goto(invite);
    await expect.poll(() => new URL(owner.url()).hash).toBe('');
    await expect(owner.getByLabel('Setup code', { exact: true })).toBeHidden();
    await fill(owner, {
      'New password': ownerPassword,
      'Confirm password': ownerPassword,
    });
    await owner
      .getByRole('button', { name: 'Save password', exact: true })
      .click();
    await expect(
      owner.getByText('Your account is ready. Sign in to continue.'),
    ).toBeVisible();
    await signIn(owner, ownerEmail, ownerPassword);
    await expect(
      owner.getByRole('heading', { name: 'Business overview' }),
    ).toBeVisible();
    await expect(owner.getByText(name, { exact: true }).last()).toBeVisible();
    const navigation = owner.getByRole('navigation', {
      name: 'Organization navigation',
    });

    await navigation
      .getByRole('link', { name: 'Branches', exact: true })
      .click();
    await owner
      .getByRole('button', { name: 'Add branch', exact: true })
      .click();
    const dialog = owner.getByRole('dialog');
    await fill(dialog, {
      'Branch name': 'Uptown',
      'Branch slug': 'uptown',
      ...branchFields,
    });
    await dialog
      .getByRole('button', { name: 'Add branch', exact: true })
      .click();
    await expect(
      owner.getByRole('row').filter({ hasText: 'Uptown' }),
    ).toBeVisible();

    await navigation
      .getByRole('link', { name: 'Services', exact: true })
      .click();
    await owner
      .getByRole('button', { name: 'Add service', exact: true })
      .click();
    await fill(dialog, {
      'Service name': 'Assessment',
      'Default duration in minutes': '25',
    });
    await dialog
      .getByRole('button', { name: 'Add service', exact: true })
      .click();
    await expect(
      owner.getByRole('cell', { name: 'Assessment', exact: true }),
    ).toBeVisible();

    await navigation
      .getByRole('link', { name: 'Branches', exact: true })
      .click();
    await owner
      .getByRole('link', { name: 'Services for Uptown', exact: true })
      .click();
    await owner
      .getByRole('button', { name: 'Assign service', exact: true })
      .click();
    await dialog
      .getByLabel('Service', { exact: true })
      .selectOption({ label: 'Assessment' });
    await dialog
      .getByRole('button', { name: 'Assign service', exact: true })
      .click();
    await expect(
      owner.getByRole('cell', { name: 'Assessment', exact: true }),
    ).toBeVisible();

    await navigation
      .getByRole('link', { name: 'Providers', exact: true })
      .click();
    await owner
      .getByRole('button', { name: 'Add provider', exact: true })
      .click();
    await fill(dialog, {
      'First name': 'Pia',
      'Last name': 'Roy',
      'Display name': 'Pia Roy',
    });
    await dialog
      .getByRole('button', { name: 'Add provider', exact: true })
      .click();
    await owner
      .getByRole('link', { name: 'Assignments for Pia Roy', exact: true })
      .click();
    await owner
      .getByRole('button', { name: 'Assign provider', exact: true })
      .click();
    await dialog
      .getByLabel('Branch', { exact: true })
      .selectOption({ label: 'Uptown' });
    await dialog
      .getByLabel('Service', { exact: true })
      .selectOption({ label: 'Assessment' });
    await dialog
      .getByRole('button', { name: 'Assign provider', exact: true })
      .click();
    await expect(
      owner
        .getByRole('row')
        .filter({ hasText: 'Uptown' })
        .getByRole('cell', { name: 'Assessment', exact: true }),
    ).toBeVisible();

    await owner.goto('/admin/dashboard');
    await expect(
      owner.getByRole('heading', {
        name: 'You don’t have access to this workspace',
      }),
    ).toBeVisible();
  } finally {
    await ownerContext.close();
  }
});

test('seeded reception staff switch between clinic and salon terminology', async ({
  page,
}) => {
  await signIn(page, 'reception@qms-demo.test', env.SEED_DEMO_PASSWORD);
  await expect(
    page.getByRole('heading', { name: 'Choose an organization' }),
  ).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Organization navigation' });
  await page.getByRole('link', { name: /City Care Clinic/ }).click();
  await nav.getByRole('link', { name: 'Providers', exact: true }).click();
  await expect(
    page.getByRole('columnheader', { name: 'Doctor', exact: true }),
  ).toBeVisible();
  await expect(
    nav.getByRole('link', { name: 'Staff', exact: true }),
  ).toHaveCount(0);

  await page.goto('/organizations');
  await page.getByRole('link', { name: /Studio Line Salon/ }).click();
  await nav.getByRole('link', { name: 'Providers', exact: true }).click();
  await expect(
    page.getByRole('columnheader', { name: 'Stylist', exact: true }),
  ).toBeVisible();
});
