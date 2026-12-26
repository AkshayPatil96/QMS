import { env } from 'node:process';
import { expect, test } from '@playwright/test';

const api = 'http://127.0.0.1:4300/api/v1';
// Browsers send every *.localhost name to this computer.
const cityCare = 'http://city-care.localhost:3300';
const smileCare = 'http://smile-care.localhost:3300';
const day = (offset) =>
  new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

test('a clinic site shows its pages in every language', async ({ page }) => {
  const open = async (address) => {
    const response = await page.goto(address);
    return response.status();
  };
  const title = page.getByRole('heading', { level: 1 });
  const menu = page.getByRole('navigation', { name: 'Menu' });

  expect(await open(cityCare)).toBe(200);
  await expect(page).toHaveTitle('City Care Clinic, Sample City');
  await expect(title).toHaveText('City Care Clinic');
  await expect(
    page.getByRole('heading', { name: /day timings$/ }),
  ).toBeVisible();
  await expect(page.locator('meta[name=robots]')).toHaveAttribute(
    'content',
    /noindex/,
  );
  const facts = JSON.parse(
    await page.locator('script[type="application/ld+json"]').textContent(),
  );
  expect(facts['@graph'][0]).toMatchObject({
    '@type': 'MedicalClinic',
    name: 'City Care Clinic',
  });

  // A common problem names its service, and its fee is the one set now.
  const fever = page.getByRole('listitem').filter({ hasText: 'Fever' });
  await expect(fever).toContainText('General Consultation ₹500–₹600');
  await expect(page.getByText(/call 108/)).toBeVisible();

  await menu.getByRole('link', { name: 'Services and fees' }).click();
  await expect(title).toHaveText('Services and fees');
  await expect(
    page.getByRole('listitem').filter({ hasText: 'General Consultation' }),
  ).toContainText('₹500');

  await menu.getByRole('link', { name: 'Doctors', exact: true }).click();
  await page.getByRole('main').getByRole('link', { name: 'Mira Shah' }).click();
  await expect(page).toHaveURL(`${cityCare}/doctors/mira-shah`);
  await expect(title).toHaveText('Mira Shah');
  await expect(page.getByText('MMC-DEMO-1001')).toBeVisible();
  // This doctor's own fee, not the clinic's.
  await expect(page.getByRole('main')).toContainText('₹600');

  // Another language keeps the same page.
  await page.getByRole('link', { name: 'मराठी' }).click();
  await expect(page).toHaveURL(`${cityCare}/mr/doctors/mira-shah`);
  await expect(page.locator('html')).toHaveAttribute('lang', 'mr');
  await expect(title).toHaveText('मीरा शहा');

  await page.setViewportSize({ width: 375, height: 800 });
  await page.getByText('मेनू', { exact: true }).click();
  await page.getByRole('link', { name: 'प्रश्नोत्तरे' }).click();
  await page.getByText('सोबत काय आणावे?').click();
  await expect(page.getByText('जुनी औषधचिठ्ठी')).toBeVisible();

  // Our app is not on a clinic's address, and the site is not on ours.
  for (const path of ['/login', '/admin', '/site/city-care.localhost/en'])
    expect(await open(cityCare + path), path).toBe(404);
  await expect(title).toHaveText('Page not found');
  expect(await open('/site/city-care.localhost/en')).toBe(404);
  expect(await open('/no-such-page')).toBe(404);
  await expect(
    page.getByRole('link', { name: 'Go to your workspace' }),
  ).toBeVisible();
  expect(await open('http://no-clinic.localhost:3300')).toBe(404);
  await expect(title).toHaveText('This website is not available');
});

test('a home page site has one page and shows only contacts when paused', async ({
  page,
  baseURL,
}) => {
  const admin = async (method, path, data) => {
    const response = await page.request.fetch(`${api}/${path}`, {
      method,
      data,
      headers: { Origin: baseURL },
    });
    expect(response.ok(), `${method} ${path}: ${response.status()}`).toBe(true);
    return response.text().then((body) => body && JSON.parse(body));
  };
  const main = page.getByRole('main');

  await page.goto(`${smileCare}/about`);
  await expect(page).toHaveURL(`${smileCare}/`);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Smile Care Dental Clinic',
  );
  await expect(page.getByRole('navigation', { name: 'Menu' })).toHaveCount(0);
  await expect(main).toContainText('₹');
  await page.getByRole('link', { name: 'Privacy' }).click();
  await expect(page).toHaveURL(`${smileCare}/privacy`);

  await admin('POST', 'auth/login', {
    email: env.SEED_ADMIN_EMAIL.trim(),
    password: env.SEED_ADMIN_PASSWORD,
  });
  const { items } = await admin('GET', 'admin/organizations?search=Smile+Care');
  const plan = `admin/organizations/${items[0].id}/subscription`;
  const paidUntil = async (activeUntil) => {
    const { updatedAt } = await admin('GET', plan);
    await admin('PUT', plan, {
      features: [
        { feature: 'TOKENS', pricePaise: 0 },
        { feature: 'WEBSITE', websiteTier: 'HOME', pricePaise: 0 },
      ],
      activeUntil,
      updatedAt,
    });
  };
  await paidUntil(day(-30));
  try {
    await page.goto(`${smileCare}/mr/privacy`);
    await expect(page).toHaveURL(`${smileCare}/`);
    await expect(main).toContainText('Sample City');
    await expect(main).not.toContainText('₹');
    await expect(main).not.toContainText(/paused|payment/i);
  } finally {
    await paidUntil(null);
  }
  await page.reload();
  await expect(main).toContainText('₹');
});
