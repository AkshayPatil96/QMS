import { env } from 'node:process';
import { expect, test } from '@playwright/test';

const onePixelPng =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

test('dental owner records a fee, doctor credentials and Marathi names', async ({
  page,
}) => {
  await page.goto('/login');
  await page
    .getByLabel('Email address', { exact: true })
    .fill('dental.owner@qms-demo.test');
  await page
    .getByLabel('Password', { exact: true })
    .fill(env.SEED_DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  const nav = page.getByRole('navigation', { name: 'Organization navigation' });
  await expect(nav).toBeVisible();
  const dashboard = page.url().replace(/(\/dashboard\/[^/?#]+).*/, '$1');

  await page.goto(`${dashboard}/branches`);
  await page.getByRole('link', { name: 'Treatments for Main Branch' }).click();
  const checkUp = page.getByRole('row', { name: /Dental Check-up/ });
  await checkUp.getByRole('button', { name: 'Edit' }).click();
  const offering = page.getByRole('dialog', { name: 'Update Dental Check-up' });
  await offering.getByLabel('Fee (₹)', { exact: true }).fill('350.505');
  await offering.getByRole('button', { name: 'Save changes' }).click();
  await expect(offering.getByText(/at most 2 decimals/)).toBeVisible();
  await offering.getByLabel('Fee (₹)', { exact: true }).fill('350.50');
  await offering.getByLabel('Fee note', { exact: true }).fill('Per visit');
  await offering
    .getByLabel('Fee note in Marathi', { exact: true })
    .fill('प्रति भेट');
  await offering.getByRole('button', { name: 'Save changes' }).click();
  await expect(offering).toBeHidden();
  await expect(checkUp.getByText('₹350.50', { exact: true })).toBeVisible();
  await expect(checkUp.getByText('Per visit', { exact: true })).toBeVisible();

  await page.goto(`${dashboard}/providers`);
  await page
    .getByRole('row', { name: /Riya Das/ })
    .getByRole('button', { name: 'Edit' })
    .click();
  const editor = page.getByRole('dialog', { name: 'Edit dentist' });
  await expect(
    editor.getByLabel('Qualifications', { exact: true }),
  ).toHaveValue('BDS');
  await expect(
    editor.getByLabel('Registration number', { exact: true }),
  ).toHaveValue('MSDC-DEMO-2001');
  const marathiName = editor.getByLabel('Display name in Marathi', {
    exact: true,
  });
  await expect(marathiName).toHaveAttribute('lang', 'mr');
  await marathiName.fill('डॉ. रिया दास');
  await editor
    .getByLabel('Registration council', { exact: true })
    .fill('Dental Council of India');
  // Closing the file picker without a choice must not close the drawer.
  await editor
    .getByLabel('Photo', { exact: true })
    .dispatchEvent('cancel', { bubbles: true });
  await expect(editor).toBeVisible();
  await editor.getByLabel('Photo', { exact: true }).setInputFiles({
    name: 'riya.png',
    mimeType: 'image/png',
    buffer: Buffer.from(onePixelPng, 'base64'),
  });
  await expect(editor.getByRole('img', { name: 'Current file' })).toBeVisible();
  await editor.getByRole('button', { name: 'Save changes' }).click();
  await expect(editor).toBeHidden();

  await page
    .getByRole('row', { name: /Riya Das/ })
    .getByRole('button', { name: 'Edit' })
    .click();
  await expect(
    editor.getByLabel('Display name in Marathi', { exact: true }),
  ).toHaveValue('डॉ. रिया दास');
  await expect(
    editor.getByLabel('Registration council', { exact: true }),
  ).toHaveValue('Dental Council of India');
  const photo = editor.getByRole('img', { name: 'Current file' });
  await expect(photo).toHaveAttribute('src', /\/qms-public\/org\/.+\.png$/);
  await expect
    .poll(() => photo.evaluate((image) => image.naturalWidth))
    .toBe(1);

  await editor.getByRole('button', { name: 'Cancel' }).click();

  // Timings at the branch, filled from its opening hours and then shortened.
  await page.getByRole('link', { name: 'Assignments for Riya Das' }).click();
  await expect(page.getByText('Not given', { exact: true })).toBeVisible();
  await page
    .getByRole('button', { name: 'Edit timings at Main Branch' })
    .click();
  const timings = page.getByRole('dialog', { name: 'Timings at Main Branch' });
  await timings
    .getByLabel('Copy hours from')
    .selectOption({ label: 'Branch opening hours' });
  await timings.getByLabel('Monday, slot 1 closes').fill('09:00');
  await timings.getByRole('button', { name: 'Save changes' }).click();
  await expect(timings.getByText(/^Monday: Closing time/)).toBeVisible();
  await timings.getByLabel('Monday, slot 1 closes').fill('14:00');
  await timings
    .getByRole('button', { name: 'Use Monday’s hours Tuesday to Saturday' })
    .click();
  await timings.getByRole('button', { name: 'Save changes' }).click();
  await expect(timings).toBeHidden();
  await expect(
    page.getByText('Mon–Sat: 10:00 AM–2:00 PM', { exact: true }),
  ).toBeVisible();

  await page.goto(`${dashboard}/branches`);
  await page
    .getByRole('row', { name: /Main Branch/ })
    .getByRole('button', { name: 'Edit' })
    .click();
  const branch = page.getByRole('dialog', { name: 'Edit branch' });
  const maps = branch.getByLabel('Google Maps link', { exact: true });
  await maps.fill('https://example.test/maps');
  await branch.getByLabel('Saturday, slot 1 closes').fill('15:00');
  await branch.getByRole('button', { name: 'Save changes' }).click();
  await expect(branch.getByText(/^Paste a Google Maps link/)).toBeVisible();
  await maps.fill('https://maps.app.goo.gl/AbC123');
  await branch.getByRole('button', { name: 'Save changes' }).click();
  await expect(branch).toBeHidden();

  await page.goto('/c/demo-smile-care-dental');
  await page.getByRole('link', { name: 'Fees and doctors' }).first().click();
  await expect(
    page.getByRole('heading', { name: 'Fees and doctors' }),
  ).toBeVisible();
  // The demo queue is not open to online booking.
  await expect(page.getByRole('button', { name: 'Print' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Join the queue' })).toHaveCount(
    0,
  );
  await page.getByRole('link', { name: 'मराठी', exact: true }).click();
  await expect(page).toHaveURL(/\/c\/demo-smile-care-dental\/rates\?lang=mr$/);
  await expect(
    page.getByRole('heading', { name: 'शुल्क आणि डॉक्टर' }),
  ).toBeVisible();
  const fee = page.getByRole('listitem').filter({ hasText: 'दंत तपासणी' });
  await expect(fee).toContainText('₹350.50');
  await expect(fee).toContainText('प्रति भेट');
  const doctor = page.getByRole('listitem').filter({ hasText: 'डॉ. रिया दास' });
  await expect(doctor).toContainText('Dental Council of India');
  await expect(doctor).toContainText('सोम–शनि: 10:00 AM–2:00 PM');
  await expect(doctor).not.toContainText('बंद');
  await expect(
    page.getByText('10:00 AM–3:00 PM', { exact: true }),
  ).toBeVisible();
  await expect(page.getByText('बंद', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'नकाशावर पहा' })).toHaveAttribute(
    'href',
    'https://maps.app.goo.gl/AbC123',
  );
  // Doctor photos stay hidden until the clinic turns them on.
  await expect(doctor.locator('img')).toHaveCount(0);
  const rates = page.url();
  await page.goto(`${dashboard}/settings?tab=branding`);
  const photos = page.getByRole('switch', {
    name: 'Show doctor photos on public pages',
  });
  await photos.click();
  await expect(
    page.getByText('Doctor photos are now shown to patients'),
  ).toBeVisible();
  await expect(photos).toBeChecked();
  await page.goto(rates);
  await expect
    .poll(() => doctor.locator('img').evaluate((image) => image.naturalWidth))
    .toBe(1);
});
