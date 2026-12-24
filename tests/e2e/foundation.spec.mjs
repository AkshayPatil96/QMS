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
  await page.getByRole('link', { name: 'Onboard organization' }).click();
  const continueWizard = () =>
    page.getByRole('button', { name: 'Continue', exact: true }).click();
  await fill(page, {
    'Business name': name,
    Slug: `demo-${key}`,
    'Contact email': `desk-${key}@qms-demo.test`,
    'Phone number': '5550100100',
  });
  await page
    .getByLabel('Establishment type', { exact: true })
    .selectOption('PHYSIOTHERAPY');
  await continueWizard();
  await fill(page, {
    'First name': 'Mina',
    'Last name': 'Reed',
    Email: ownerEmail,
  });
  await continueWizard();
  await fill(page, {
    'Branch name': 'Main Branch',
    Address: branchFields['Address line 1'],
    City: branchFields.City,
    State: branchFields['State or region'],
    'Postal code': branchFields['Postal code'],
  });
  await continueWizard();
  await expect(page.getByLabel('Provider label', { exact: true })).toHaveValue(
    'Physiotherapist',
  );
  await fill(page, {
    'Customer label': 'Customer',
    'Provider label': 'Provider',
    'Service label': 'Service',
  });
  await continueWizard();
  await expect(page.getByLabel('Tokens', { exact: true })).toBeChecked();
  await expect(page.getByLabel('Appointments', { exact: true })).toBeDisabled();
  await expect(page.getByLabel('WhatsApp (add-on)')).toBeDisabled();
  await fill(page, {
    'Tokens price per month': '999',
    'Base price per month': '500.50',
  });
  await continueWizard();
  await expect(page.getByText('₹500.50', { exact: true })).toBeVisible();
  await page
    .getByRole('button', { name: 'Create organization', exact: true })
    .click();
  await expect(
    page.getByRole('heading', { name: `${name} is ready` }),
  ).toBeVisible();
  const invite = await page.getByLabel('Owner setup link').inputValue();

  const ownerContext = await browser.newContext({ baseURL });
  try {
    const owner = await ownerContext.newPage();
    await owner.goto(invite);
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
      owner.getByRole('heading', { name: `Welcome to QMS, ${name}` }),
    ).toBeVisible();
    const memberships = await owner.request.get(
      'http://127.0.0.1:4300/api/v1/auth/memberships',
    );
    expect((await memberships.json())[0].plan).toEqual({
      state: 'ACTIVE',
      features: ['TOKENS'],
      pausesOn: null,
    });
    await expect(owner.getByText(name, { exact: true }).last()).toBeVisible();
    const navigation = owner.getByRole('navigation', {
      name: 'Organization navigation',
    });
    const pageHeading = owner.locator('header').filter({
      has: owner.getByRole('heading', { level: 1 }),
    });

    await navigation
      .getByRole('link', { name: 'Branches', exact: true })
      .click();
    await pageHeading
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
    await pageHeading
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
    await pageHeading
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

  // The operator records the first payment, corrects it and pauses the plan.
  await page
    .getByRole('link', { name: 'Open organization details', exact: true })
    .click();
  const subscription = page.locator('section').filter({
    has: page.getByRole('heading', { name: 'Subscription', exact: true }),
  });
  const detail = (label) =>
    subscription.locator('dl > div').filter({
      has: page.getByText(label, { exact: true }),
    });
  const operatorDialog = page.getByRole('dialog');
  const press = (scope, label) =>
    scope.getByRole('button', { name: label, exact: true }).click();
  // The owner added a second branch, which is not charged yet.
  await expect(detail('Branches')).toContainText('2 active, 1 included');
  await expect(detail('Monthly total')).toContainText('₹1,499.50');
  await expect(detail('Paid until')).toContainText('No end date');

  await press(subscription, 'Edit plan');
  await fill(operatorDialog, {
    'Price per extra branch': '200',
    'Grace period in days': '15',
  });
  await press(operatorDialog, 'Save plan');
  await expect(operatorDialog).toBeHidden();
  await expect(detail('Monthly total')).toContainText('₹1,699.50');
  await expect(detail('Grace period')).toContainText('15 days');

  await press(subscription, 'Record payment');
  await expect(operatorDialog.getByLabel('Amount received (₹)')).toHaveValue(
    '1699.50',
  );
  await fill(operatorDialog, { Reference: `UPI-${key}` });
  await press(operatorDialog, 'Record payment');
  await expect(operatorDialog).toBeHidden();
  await expect(detail('Paid until')).not.toContainText('No end date');
  const payment = page.getByRole('row').filter({ hasText: `UPI-${key}` });
  await expect(payment).toContainText('₹1,699.50');

  await payment.getByRole('button', { name: /^Void payment/ }).click();
  await fill(operatorDialog, { 'Paid until, without this payment': '' });
  await press(operatorDialog, 'Void payment');
  await expect(payment).toContainText('Voided');
  await expect(detail('Paid until')).toContainText('No end date');

  await press(subscription, 'Pause plan');
  await press(operatorDialog, 'Pause plan');
  await expect(subscription.getByText('Paused', { exact: true })).toBeVisible();
  await press(subscription, 'Resume plan');
  await expect(subscription.getByText('Active', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Subscriptions', exact: true }).click();
  await expect(
    page.getByRole('heading', { name: 'Subscriptions', exact: true }),
  ).toBeVisible();
  const listed = page.getByRole('row').filter({ hasText: name });
  await expect(listed).toContainText('₹1,699.50');
  await page.getByLabel('Show', { exact: true }).selectOption('due');
  await expect(listed).toBeHidden();
});

test('seeded reception staff switch between clinic and dental terminology', async ({
  page,
}) => {
  await signIn(page, 'reception@qms-demo.test', env.SEED_DEMO_PASSWORD);
  await expect(
    page.getByRole('heading', { name: 'Choose an organization' }),
  ).toBeVisible();
  const nav = page.getByRole('navigation', { name: 'Organization navigation' });
  await page.getByRole('link', { name: /City Care Clinic/ }).click();
  await expect(nav).toBeVisible();
  await page.goto(`${page.url()}/providers`);
  await expect(
    page.getByRole('columnheader', { name: 'Doctor', exact: true }),
  ).toBeVisible();
  await expect(
    nav.getByRole('link', { name: 'Staff', exact: true }),
  ).toHaveCount(0);

  await page.goto('/organizations');
  await page.getByRole('link', { name: /Smile Care Dental Clinic/ }).click();
  await expect(nav).toBeVisible();
  await page.goto(`${page.url()}/providers`);
  await expect(
    page.getByRole('columnheader', { name: 'Dentist', exact: true }),
  ).toBeVisible();
});
