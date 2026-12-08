import { randomBytes } from 'node:crypto';
import { env } from 'node:process';
import { expect, test } from '@playwright/test';

async function signIn(page, email, password) {
  await page.goto('/login');
  await page.getByLabel('Email address', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
}

test('an owner can copy a staff invitation and a new receptionist can join', async ({
  page,
  browser,
  baseURL,
}) => {
  const email = `reception-${randomBytes(6).toString('hex')}@example.test`;
  const password = randomBytes(22).toString('base64url');
  await signIn(page, 'clinic.owner@qms-demo.test', env.SEED_DEMO_PASSWORD);
  await page
    .getByRole('navigation', { name: 'Organization navigation' })
    .getByRole('link', { name: 'Staff', exact: true })
    .click();
  await page
    .getByRole('button', { name: 'Invite staff member', exact: true })
    .click();
  const inviteForm = page.getByRole('dialog', {
    name: 'Invite staff member',
    exact: true,
  });
  await inviteForm.getByLabel('Email address').fill(email);
  await inviteForm
    .getByRole('combobox', { name: 'Role' })
    .selectOption('RECEPTIONIST');
  await inviteForm
    .getByRole('button', { name: 'Invite staff member', exact: true })
    .click();
  const created = page.getByRole('dialog', { name: 'Invitation created' });
  await expect(
    created.getByRole('button', { name: 'Copy invitation link' }),
  ).toBeVisible();
  const url = await created.getByLabel('Staff invitation link').inputValue();
  await created.getByRole('button', { name: 'Done' }).click();
  await expect(
    page
      .getByRole('region', { name: 'Staff invitations' })
      .getByText(email, { exact: true }),
  ).toBeVisible();

  const recipient = await browser.newContext({ baseURL });
  try {
    const staff = await recipient.newPage();
    await staff.goto(url);
    await expect(
      staff.getByRole('heading', { name: 'Join City Care Clinic' }),
    ).toBeVisible();
    expect(new URL(staff.url()).hash).toBe('');
    await staff.getByLabel('First name').fill('Tara');
    await staff.getByLabel('Last name').fill('Desk');
    await staff.getByLabel('New password', { exact: true }).fill(password);
    await staff.getByLabel('Confirm password', { exact: true }).fill(password);
    await staff.getByRole('button', { name: 'Set up account' }).click();
    await expect(
      staff.getByText('Your account is ready. Sign in to continue.'),
    ).toBeVisible();
    await signIn(staff, email, password);
    const nav = staff.getByRole('navigation', {
      name: 'Organization navigation',
    });
    await nav.getByRole('link', { name: 'Live Queue', exact: true }).click();
    await expect(
      staff.getByRole('heading', { name: 'Live Queue' }),
    ).toBeVisible();
    await expect(
      nav.getByRole('link', { name: 'Staff', exact: true }),
    ).toHaveCount(0);
    await staff.goto(url);
    await expect(
      staff.getByText('Invalid or expired staff invitation'),
    ).toBeVisible();
  } finally {
    await recipient.close();
  }
});
